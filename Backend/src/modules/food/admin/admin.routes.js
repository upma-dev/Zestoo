import { Router } from 'express';
import { CAPTAINS, ORDER_STAGES } from '../../../constants/orderStages.js';
import { broadcastEvent, broadcastOrderUpdate } from '../../../services/realtimeBus.js';
import {
  createOrderNotification,
  normalizeCatalogItem,
  readDb,
  writeDb,
} from '../../../utils/dbStore.js';

function isOrderInRange(createdAt, range) {
  if (!range || range === 'all') return true;
  const ts = new Date(createdAt).getTime();
  if (Number.isNaN(ts)) return true;
  const now = new Date();
  if (range === 'today') {
    return (
      new Date(ts).toDateString() === now.toDateString()
    );
  }
  if (range === '7d') {
    return Date.now() - ts <= 7 * 24 * 60 * 60 * 1000;
  }
  return true;
}

function calcOrderFinancials(order, settings) {
  const commissionPercent = Number(settings?.commissionPercent ?? 10);
  const riderPayPercent = Number(settings?.riderPayPercent ?? 12);
  const riderMinPay = Number(settings?.riderMinPay ?? 35);

  const subtotal = Number(order.subtotal || order.total || 0);
  const deliveryFee = Number(order.deliveryFee || 0);
  const total = Number(order.total || subtotal + deliveryFee);

  if (order.stage === ORDER_STAGES.CANCELLED) {
    return {
      subtotal,
      deliveryFee,
      total,
      commission: 0,
      riderPayout: 0,
      restaurantPayout: 0,
      netMargin: 0,
    };
  }

  const commission = Math.round((subtotal * commissionPercent) / 100);
  const riderPayout = Math.max(riderMinPay, Math.round(total * (riderPayPercent / 100)));
  const restaurantPayout = Math.max(0, subtotal - commission);
  const netMargin = commission + deliveryFee - riderPayout;

  return {
    subtotal,
    deliveryFee,
    total,
    commission,
    riderPayout,
    restaurantPayout,
    netMargin,
  };
}

function buildAdminDashboardPayload(db, range = 'all') {
  const settings = db.platformSettings || {
    commissionPercent: 10,
    deliveryFee: 25,
    freeDeliveryMinAmount: 199,
    riderPayPercent: 12,
    riderMinPay: 35,
    taxPercent: 5,
    autoAssignCaptain: true,
    maintenanceMode: false,
  };

  const allOrders = Array.isArray(db.orders) ? db.orders : [];
  const rangedOrders = allOrders.filter((o) => isOrderInRange(o.createdAt, range));
  const nonCancelled = rangedOrders.filter((o) => o.stage !== ORDER_STAGES.CANCELLED);
  const deliveredOrders = rangedOrders.filter((o) => o.stage === ORDER_STAGES.DELIVERED);
  const cancelledOrders = rangedOrders.filter((o) => o.stage === ORDER_STAGES.CANCELLED);
  const activeOrders = rangedOrders.filter(
    (o) => o.stage !== ORDER_STAGES.DELIVERED && o.stage !== ORDER_STAGES.CANCELLED
  );

  let grossGmv = 0;
  let foodSubtotal = 0;
  let deliveryFeeCollected = 0;
  let platformCommission = 0;
  let riderPayouts = 0;
  let restaurantNetPayable = 0;
  let deliveredRevenue = 0;

  const paymentBreakdown = {
    wallet: { count: 0, amount: 0 },
    upi: { count: 0, amount: 0 },
    cod: { count: 0, amount: 0 },
  };

  let voiceOrdersCount = 0;
  let manualOrdersCount = 0;

  const ledger = rangedOrders.map((order) => {
    const fin = calcOrderFinancials(order, settings);
    if (order.stage !== ORDER_STAGES.CANCELLED) {
      grossGmv += fin.total;
      foodSubtotal += fin.subtotal;
      deliveryFeeCollected += fin.deliveryFee;
      platformCommission += fin.commission;
      riderPayouts += fin.riderPayout;
      restaurantNetPayable += fin.restaurantPayout;

      if (order.stage === ORDER_STAGES.DELIVERED) {
        deliveredRevenue += fin.total;
      }

      const pm = (order.paymentMethod || '').toLowerCase();
      if (pm.includes('cash') || pm.includes('cod')) {
        paymentBreakdown.cod.count += 1;
        paymentBreakdown.cod.amount += fin.total;
      } else if (pm.includes('upi')) {
        paymentBreakdown.upi.count += 1;
        paymentBreakdown.upi.amount += fin.total;
      } else {
        paymentBreakdown.wallet.count += 1;
        paymentBreakdown.wallet.amount += fin.total;
      }
    }

    if (order.orderedVia === 'voice') voiceOrdersCount += 1;
    else manualOrdersCount += 1;

    return {
      id: order.id,
      createdAt: order.createdAt,
      customerName: order.customerName || 'Ananya Sharma',
      storeName: order.items?.[0]?.item?.storeName || 'Zestoo Partner',
      itemsLabel: (order.items || []).map((e) => `${e.quantity}x ${e.item.name}`).join(', '),
      paymentMethod: order.paymentMethod,
      orderedVia: order.orderedVia || 'manual',
      stage: order.stage,
      ...fin,
    };
  });

  const netPlatformEarnings = platformCommission + deliveryFeeCollected - riderPayouts;
  const avgOrderValue = nonCancelled.length > 0 ? Math.round(grossGmv / nonCancelled.length) : 0;

  // Always compute Today's live snapshot regardless of selected range
  const todayNonCancelled = allOrders.filter(
    (o) => o.stage !== ORDER_STAGES.CANCELLED && isOrderInRange(o.createdAt, 'today')
  );
  const todayStats = todayNonCancelled.reduce(
    (acc, o) => {
      const fin = calcOrderFinancials(o, settings);
      acc.orders += 1;
      acc.gmv += fin.total;
      acc.commission += fin.commission;
      acc.net += fin.netMargin;
      return acc;
    },
    { orders: 0, gmv: 0, commission: 0, net: 0 }
  );

  // Build 7-day rolling series from allOrders
  const dailySeries = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toDateString();
    const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
    const dayOrders = allOrders.filter(
      (o) => o.stage !== ORDER_STAGES.CANCELLED && new Date(o.createdAt).toDateString() === key
    );
    const dayGmv = dayOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const dayEarning = dayOrders.reduce(
      (s, o) => s + calcOrderFinancials(o, settings).commission,
      0
    );
    dailySeries.push({
      label,
      date: d.toISOString().slice(0, 10),
      orders: dayOrders.length,
      gmv: dayGmv,
      earning: dayEarning,
    });
  }

  // Pipeline stage counts (across all orders for real-time ops monitoring)
  const pipeline = {
    pending: allOrders.filter(
      (o) => o.stage === ORDER_STAGES.CONFIRMED && (!o.restaurantStatus || o.restaurantStatus === 'pending')
    ).length,
    preparing: allOrders.filter(
      (o) => o.stage === ORDER_STAGES.PREPARING || o.restaurantStatus === 'accepted'
    ).length,
    ready: allOrders.filter(
      (o) =>
        o.stage === ORDER_STAGES.CAPTAIN_ASSIGNED ||
        (o.restaurantStatus === 'ready' &&
          o.deliveryStatus !== 'out_for_delivery' &&
          o.deliveryStatus !== 'arriving' &&
          o.stage !== ORDER_STAGES.DELIVERED &&
          o.stage !== ORDER_STAGES.CANCELLED)
    ).length,
    onTheWay: allOrders.filter(
      (o) =>
        o.stage === ORDER_STAGES.ON_THE_WAY ||
        o.deliveryStatus === 'out_for_delivery' ||
        o.deliveryStatus === 'arriving'
    ).length,
    delivered: allOrders.filter((o) => o.stage === ORDER_STAGES.DELIVERED).length,
    cancelled: allOrders.filter((o) => o.stage === ORDER_STAGES.CANCELLED).length,
  };

  // Store-wise earnings breakdown
  const storeMap = new Map();
  for (const r of db.restaurants || []) {
    storeMap.set(r.name, {
      ...r,
      id: r.id,
      name: r.name,
      cuisine: r.cuisine,
      address: r.address,
      rating: r.rating || 4.8,
      eta: r.eta || '20 mins',
      isOnline: r.isOnline !== false,
      codEnabled: r.codEnabled !== false,
      ordersCount: 0,
      grossSales: 0,
      commissionEarned: 0,
      netPayout: 0,
    });
  }
  for (const order of nonCancelled) {
    const storeName = order.items?.[0]?.item?.storeName || 'Zestoo Oven Kitchen';
    const existing = storeMap.get(storeName) || {
      id: storeName.toLowerCase().replace(/\s+/g, '-'),
      name: storeName,
      cuisine: 'Partner Kitchen',
      address: 'Noida Hub',
      rating: 4.8,
      eta: '20 mins',
      isOnline: true,
      codEnabled: true,
      ordersCount: 0,
      grossSales: 0,
      commissionEarned: 0,
      netPayout: 0,
    };
    const fin = calcOrderFinancials(order, settings);
    existing.ordersCount += 1;
    existing.grossSales += fin.subtotal;
    existing.commissionEarned += fin.commission;
    existing.netPayout += fin.restaurantPayout;
    storeMap.set(storeName, existing);
  }

  // Captain-wise breakdown
  const captainMap = new Map();
  for (const c of CAPTAINS) {
    captainMap.set(c.name, {
      name: c.name,
      phone: c.phone,
      vehicle: c.vehicle,
      activeTrips: 0,
      deliveredTrips: 0,
      totalEarnings: 0,
      codCollected: 0,
    });
  }
  for (const acc of db.accounts || []) {
    if (acc.role === 'delivery' && !captainMap.has(acc.name)) {
      captainMap.set(acc.name, {
        name: acc.name,
        phone: acc.phone,
        vehicle: `${acc.vehicleType || 'Zestoo EV'} • ${acc.vehicleNumber || 'DL 8S ZT'}`,
        activeTrips: 0,
        deliveredTrips: 0,
        totalEarnings: 0,
        codCollected: 0,
      });
    }
  }
  for (const order of nonCancelled) {
    const cName = order.captainName || 'Aarav Sharma';
    const existing = captainMap.get(cName) || {
      name: cName,
      phone: order.captainPhone || '+91 98110 33210',
      vehicle: order.captainVehicle || 'Zestoo EV',
      activeTrips: 0,
      deliveredTrips: 0,
      totalEarnings: 0,
      codCollected: 0,
    };
    const fin = calcOrderFinancials(order, settings);
    if (order.stage === ORDER_STAGES.DELIVERED) {
      existing.deliveredTrips += 1;
      existing.totalEarnings += fin.riderPayout;
      if ((order.paymentMethod || '').toLowerCase().includes('cash')) {
        existing.codCollected += fin.total;
      }
    } else {
      existing.activeTrips += 1;
    }
    captainMap.set(cName, existing);
  }

  const restaurantsList = Array.from(storeMap.values());
  const captainsList = Array.from(captainMap.values());
  const accountsList = (db.accounts || []).map(({ passwordHash: _p, ...safe }) => safe);
  const withdrawals = Array.isArray(db.restaurantWithdrawals) ? db.restaurantWithdrawals : [];

  return {
    range,
    updatedAt: new Date().toISOString(),
    settings,
    kpis: {
      totalOrders: rangedOrders.length,
      deliveredOrders: deliveredOrders.length,
      activeOrders: activeOrders.length,
      cancelledOrders: cancelledOrders.length,
      grossGmv,
      foodSubtotal,
      deliveredRevenue,
      platformCommission,
      deliveryFeeCollected,
      riderPayouts,
      restaurantNetPayable,
      netPlatformEarnings,
      avgOrderValue,
      voiceOrdersCount,
      manualOrdersCount,
      todayOrders: todayStats.orders,
      todayGmv: todayStats.gmv,
      todayCommission: todayStats.commission,
      todayNet: todayStats.net,
      userWalletBalance: Number(db.walletBalance || 0),
      deliveryPocketBalance: Number(db.deliverySettings?.pocketBalance || 0),
      deliveryCashInHand: Number(db.deliverySettings?.cashInHand || 0),
      deliveryOnline: Boolean(db.deliverySettings?.isOnline),
    },
    counts: {
      restaurants: restaurantsList.length,
      onlineRestaurants: restaurantsList.filter((r) => r.isOnline).length,
      menuItems: (db.catalog || []).length,
      availableMenuItems: (db.catalog || []).filter((i) => i.isAvailable !== false).length,
      captains: captainsList.length,
      customers: accountsList.filter((a) => a.role === 'user').length,
      pendingWithdrawals: withdrawals.filter((w) => w.status === 'pending').length,
      totalWithdrawals: withdrawals.length,
      unreadNotifications: (db.notifications || []).filter((n) => !n.read).length,
    },
    pipeline,
    paymentBreakdown,
    dailySeries,
    stores: restaurantsList,
    captains: captainsList,
    zones: Array.isArray(db.zones) ? db.zones : [],
    categories: Array.isArray(db.categories) ? db.categories : [],
    ledger,
    withdrawals,
    deliverySettings: db.deliverySettings,
    deliveryTransactions: db.deliveryTransactions || [],
    walletTransactions: db.walletTransactions || [],
    accounts: accountsList,
  };
}

export const adminRouter = Router();

adminRouter.get('/dashboard', (req, res) => {
  const range = ['today', '7d', 'all'].includes(req.query?.range) ? req.query.range : 'all';
  const db = readDb();
  res.json(buildAdminDashboardPayload(db, range));
});

adminRouter.patch('/settings', (req, res) => {
  const db = readDb();
  const body = req.body || {};
  const next = {
    ...db.platformSettings,
    ...(typeof body.commissionPercent === 'number'
      ? { commissionPercent: Math.max(0, Math.min(50, body.commissionPercent)) }
      : {}),
    ...(typeof body.deliveryFee === 'number'
      ? { deliveryFee: Math.max(0, Math.min(200, body.deliveryFee)) }
      : {}),
    ...(typeof body.freeDeliveryMinAmount === 'number'
      ? { freeDeliveryMinAmount: Math.max(0, Math.min(2000, body.freeDeliveryMinAmount)) }
      : {}),
    ...(typeof body.riderPayPercent === 'number'
      ? { riderPayPercent: Math.max(1, Math.min(50, body.riderPayPercent)) }
      : {}),
    ...(typeof body.riderMinPay === 'number'
      ? { riderMinPay: Math.max(0, Math.min(300, body.riderMinPay)) }
      : {}),
    ...(typeof body.taxPercent === 'number'
      ? { taxPercent: Math.max(0, Math.min(28, body.taxPercent)) }
      : {}),
    ...(typeof body.autoAssignCaptain === 'boolean'
      ? { autoAssignCaptain: body.autoAssignCaptain }
      : {}),
    ...(typeof body.maintenanceMode === 'boolean'
      ? { maintenanceMode: body.maintenanceMode }
      : {}),
    ...(body.promoTag !== undefined ? { promoTag: String(body.promoTag).trim() } : {}),
    ...(body.heroHeadline !== undefined
      ? { heroHeadline: String(body.heroHeadline).trim() }
      : {}),
  };

  db.platformSettings = next;
  db.restaurantSettings = {
    ...db.restaurantSettings,
    commissionPercent: next.commissionPercent,
  };
  db.deliverySettings = {
    ...db.deliverySettings,
    ...(typeof body.targetOrders === 'number'
      ? { targetOrders: Math.max(1, Math.min(100, body.targetOrders)) }
      : {}),
    ...(typeof body.targetBonus === 'number'
      ? { targetBonus: Math.max(0, Math.min(10000, body.targetBonus)) }
      : {}),
    ...(typeof body.totalCashLimit === 'number'
      ? { totalCashLimit: Math.max(500, Math.min(50000, body.totalCashLimit)) }
      : {}),
    ...(typeof body.deliveryOnline === 'boolean'
      ? { isOnline: body.deliveryOnline }
      : {}),
  };
  writeDb(db);
  broadcastEvent('admin_update', { settings: next });
  broadcastEvent('restaurant_status', { settings: db.restaurantSettings });
  broadcastEvent('delivery_status', { settings: db.deliverySettings });
  res.json({
    settings: next,
    deliverySettings: db.deliverySettings,
    dashboard: buildAdminDashboardPayload(db, 'all'),
  });
});

adminRouter.get('/orders', (_req, res) => {
  const db = readDb();
  res.json({ orders: db.orders });
});

adminRouter.patch('/orders/:id/override', async (req, res) => {
  const { id } = req.params;
  const { action, captainName, captainPhone, captainVehicle, prepTime, reason } = req.body || {};
  const db = readDb();
  const idx = db.orders.findIndex((o) => o.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const order = { ...db.orders[idx] };
  let eventType = '';

  if (action === 'accept') {
    order.restaurantStatus = 'accepted';
    order.stage = ORDER_STAGES.PREPARING;
    order.etaMinutes = Number(prepTime) > 0 ? Number(prepTime) : order.etaMinutes || 18;
    eventType = 'restaurant_accepted';
  } else if (action === 'ready') {
    order.restaurantStatus = 'ready';
    order.stage = ORDER_STAGES.CAPTAIN_ASSIGNED;
    order.deliveryStatus = 'assigned';
    order.etaMinutes = 12;
    eventType = 'food_ready';
  } else if (action === 'pickup') {
    order.restaurantStatus = 'ready';
    order.deliveryStatus = 'out_for_delivery';
    order.stage = ORDER_STAGES.ON_THE_WAY;
    order.etaMinutes = 8;
    eventType = 'captain_out_for_delivery';
  } else if (action === 'arriving') {
    order.deliveryStatus = 'arriving';
    order.stage = ORDER_STAGES.ON_THE_WAY;
    order.etaMinutes = 2;
    eventType = 'captain_arriving';
  } else if (action === 'delivered') {
    const wasDelivered = order.stage === ORDER_STAGES.DELIVERED;
    order.restaurantStatus = 'ready';
    order.deliveryStatus = 'delivered';
    order.stage = ORDER_STAGES.DELIVERED;
    order.etaMinutes = 0;
    eventType = 'delivered';

    if (!wasDelivered) {
      const riderPercent = Number(db.platformSettings?.riderPayPercent ?? 12);
      const riderMin = Number(db.platformSettings?.riderMinPay ?? 35);
      const riderEarning = Math.max(
        riderMin,
        Math.round((order.total || 200) * (riderPercent / 100))
      );
      db.deliverySettings.pocketBalance += riderEarning;
      const isCod = (order.paymentMethod || '').toLowerCase().includes('cash');
      if (isCod) {
        db.deliverySettings.cashInHand += Number(order.total || 0);
      }
      db.deliveryTransactions = [
        {
          id: `DLV-TX-${Date.now()}`,
          type: 'earning',
          title: `Admin Settled Trip ${order.id}`,
          amount: riderEarning,
          createdAt: new Date().toISOString(),
          status: 'credited',
        },
        ...db.deliveryTransactions,
      ].slice(0, 50);
    }
  } else if (action === 'cancel') {
    const wasCancelled = order.stage === ORDER_STAGES.CANCELLED;
    order.restaurantStatus = 'rejected';
    order.deliveryStatus = 'cancelled';
    order.stage = ORDER_STAGES.CANCELLED;
    order.etaMinutes = 0;
    order.cancelReason = reason ? String(reason) : 'Cancelled by Eqosy Admin';
    eventType = 'restaurant_rejected';

    const isWallet =
      order.paymentMethod === 'Zestoo Wallet' || order.paymentMethod === 'Eqosy Wallet';
    if (!wasCancelled && isWallet) {
      db.walletBalance += order.total;
      db.walletTransactions = [
        {
          id: `WLT-${Date.now()}`,
          type: 'credit',
          amount: order.total,
          description: `Admin refund for order ${order.id}`,
          createdAt: new Date().toISOString(),
        },
        ...db.walletTransactions,
      ].slice(0, 50);
    }
  } else if (action === 'reassign_captain') {
    if (captainName) order.captainName = String(captainName);
    if (captainPhone) order.captainPhone = String(captainPhone);
    if (captainVehicle) order.captainVehicle = String(captainVehicle);
    if (order.deliveryStatus === 'waiting') {
      order.deliveryStatus = 'assigned';
    }
    eventType = order.stage === ORDER_STAGES.CONFIRMED ? 'order_placed' : 'food_ready';
  } else {
    return res.status(400).json({ error: `Unsupported admin override action: ${action}` });
  }

  db.orders[idx] = order;
  const notification = await createOrderNotification(db, eventType, order);
  writeDb(db);

  broadcastOrderUpdate({ order, notification, walletBalance: db.walletBalance });
  broadcastEvent('admin_update', { orderId: order.id });

  res.json({ order, notification, walletBalance: db.walletBalance });
});

// ---- Restaurants CRUD ----

adminRouter.get('/restaurants', (_req, res) => {
  const db = readDb();
  res.json({ restaurants: db.restaurants });
});

adminRouter.post('/restaurants', (req, res) => {
  const body = req.body || {};
  const {
    name,
    ownerName = 'Partner Manager',
    ownerEmail = '',
    phone = '9811100000',
    primaryContactNumber = '',
    cuisine = 'North Indian • Fast Food',
    address = 'Noida Sector 62',
    area = '',
    city = '',
    state = '',
    pincode = '',
    landmark = '',
    latitude = '',
    longitude = '',
    zoneId = '',
    pureVegRestaurant = false,
    pricingAttributes = [],
    openingTime = '09:00',
    closingTime = '23:00',
    openDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    profileImage = '',
    panNumber = '',
    nameOnPan = '',
    gstRegistered = false,
    gstNumber = '',
    gstLegalName = '',
    gstAddress = '',
    fssaiNumber = '',
    fssaiExpiry = '',
    accountNumber = '',
    ifscCode = '',
    accountType = '',
    accountHolderName = '',
    eta = '20 mins',
    rating = 4.8,
  } = body;

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Restaurant name is required' });
  }

  const db = readDb();
  const formattedAddr =
    String(address || '').trim() ||
    [area, city, state, pincode].filter(Boolean).join(', ') ||
    'Noida Sector 62';
  const newStore = {
    id: `rst-${Date.now()}`,
    name: String(name).trim(),
    ownerName: String(ownerName).trim(),
    ownerEmail: String(ownerEmail).trim(),
    phone: String(phone).trim(),
    primaryContactNumber: String(primaryContactNumber || phone).trim(),
    cuisine: String(cuisine).trim(),
    address: formattedAddr,
    area: String(area).trim(),
    city: String(city).trim(),
    state: String(state).trim(),
    pincode: String(pincode).trim(),
    landmark: String(landmark).trim(),
    latitude: latitude !== '' ? Number(latitude) : undefined,
    longitude: longitude !== '' ? Number(longitude) : undefined,
    zoneId: String(zoneId).trim(),
    pureVegRestaurant: Boolean(pureVegRestaurant),
    pricingAttributes: Array.isArray(pricingAttributes) ? pricingAttributes : [],
    openingTime: String(openingTime).trim(),
    closingTime: String(closingTime).trim(),
    openDays: Array.isArray(openDays) ? openDays : [],
    profileImage: String(profileImage).trim(),
    panNumber: String(panNumber).trim(),
    nameOnPan: String(nameOnPan).trim(),
    gstRegistered: Boolean(gstRegistered),
    gstNumber: String(gstNumber).trim(),
    gstLegalName: String(gstLegalName).trim(),
    gstAddress: String(gstAddress).trim(),
    fssaiNumber: String(fssaiNumber).trim(),
    fssaiExpiry: String(fssaiExpiry).trim(),
    accountNumber: String(accountNumber).trim(),
    ifscCode: String(ifscCode).trim(),
    accountType: String(accountType).trim(),
    accountHolderName: String(accountHolderName).trim(),
    rating: Number(rating) || 4.8,
    eta: String(eta).trim(),
    isOnline: true,
    codEnabled: true,
  };
  db.restaurants = [newStore, ...db.restaurants];
  writeDb(db);
  broadcastEvent('admin_update', { restaurants: db.restaurants });
  res.status(201).json({ restaurant: newStore, restaurants: db.restaurants });
});

adminRouter.patch('/restaurants/:id', (req, res) => {
  const db = readDb();
  const idx = db.restaurants.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Restaurant not found' });
  }
  const current = db.restaurants[idx];
  const body = req.body || {};
  const stringFields = [
    'name',
    'ownerName',
    'ownerEmail',
    'phone',
    'primaryContactNumber',
    'cuisine',
    'address',
    'area',
    'city',
    'state',
    'pincode',
    'landmark',
    'zoneId',
    'openingTime',
    'closingTime',
    'profileImage',
    'panNumber',
    'nameOnPan',
    'gstNumber',
    'gstLegalName',
    'gstAddress',
    'fssaiNumber',
    'fssaiExpiry',
    'accountNumber',
    'ifscCode',
    'accountType',
    'accountHolderName',
    'eta',
  ];
  const patch = {};
  for (const key of stringFields) {
    if (body[key] !== undefined) patch[key] = String(body[key]).trim();
  }
  if (Array.isArray(body.pricingAttributes)) patch.pricingAttributes = body.pricingAttributes;
  if (Array.isArray(body.openDays)) patch.openDays = body.openDays;
  if (typeof body.pureVegRestaurant === 'boolean') {
    patch.pureVegRestaurant = body.pureVegRestaurant;
  }
  if (typeof body.gstRegistered === 'boolean') {
    patch.gstRegistered = body.gstRegistered;
  }
  if (body.latitude !== undefined && body.latitude !== '') {
    patch.latitude = Number(body.latitude);
  }
  if (body.longitude !== undefined && body.longitude !== '') {
    patch.longitude = Number(body.longitude);
  }

  db.restaurants[idx] = {
    ...current,
    ...patch,
    ...(typeof body.rating === 'number' && body.rating > 0 && body.rating <= 5
      ? { rating: Number(body.rating.toFixed(1)) }
      : {}),
    ...(typeof body.isOnline === 'boolean' ? { isOnline: body.isOnline } : {}),
    ...(typeof body.codEnabled === 'boolean' ? { codEnabled: body.codEnabled } : {}),
  };
  writeDb(db);
  broadcastEvent('admin_update', { restaurants: db.restaurants });
  res.json({ restaurant: db.restaurants[idx], restaurants: db.restaurants });
});

adminRouter.delete('/restaurants/:id', (req, res) => {
  const db = readDb();
  const next = db.restaurants.filter((r) => r.id !== req.params.id);
  if (next.length === db.restaurants.length) {
    return res.status(404).json({ error: 'Restaurant not found' });
  }
  db.restaurants = next;
  writeDb(db);
  broadcastEvent('admin_update', { restaurants: db.restaurants });
  res.json({ restaurants: db.restaurants });
});

// ---- Menu Catalog CRUD ----

adminRouter.get('/menu', (_req, res) => {
  const db = readDb();
  res.json({ items: db.catalog });
});

adminRouter.post('/menu', (req, res) => {
  const {
    name,
    price,
    category = 'food',
    storeName = 'Zestoo Oven Kitchen',
    cuisineTag = 'Specials • Fresh',
    description = 'Freshly prepared chef signature dish.',
    veg = true,
    bestseller = false,
    eta = '20 mins',
    image = '/images/paneer-tikka-pizza.jpg',
  } = req.body || {};

  if (!name || !Number(price)) {
    return res.status(400).json({ error: 'Dish name and valid price are required' });
  }

  const db = readDb();
  const cleanName = String(name).trim();
  const newItem = normalizeCatalogItem({
    id: `adm-item-${Date.now()}`,
    name: cleanName,
    hindiName: cleanName,
    aliases: [cleanName.toLowerCase()],
    category: category === 'grocery' ? 'grocery' : 'food',
    storeName: String(storeName).trim(),
    cuisineTag: String(cuisineTag).trim(),
    offerTag: 'ADMIN PICK',
    distance: '1.4 km',
    price: Number(price),
    originalPrice: Math.round(Number(price) * 1.2),
    unit: '1 Portion',
    eta: String(eta),
    rating: 4.8,
    veg: Boolean(veg),
    bestseller: Boolean(bestseller),
    description: String(description),
    image: String(image),
    isAvailable: true,
  });

  db.catalog = [newItem, ...db.catalog];
  writeDb(db);
  broadcastEvent('menu_update', { items: db.catalog });
  broadcastEvent('admin_update', { menuCount: db.catalog.length });
  res.status(201).json({ item: newItem, items: db.catalog });
});

adminRouter.patch('/menu/:id', (req, res) => {
  const db = readDb();
  const idx = db.catalog.findIndex((i) => i.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Menu item not found' });
  }
  const current = db.catalog[idx];
  const body = req.body || {};
  db.catalog[idx] = normalizeCatalogItem({
    ...current,
    ...(typeof body.isAvailable === 'boolean' ? { isAvailable: body.isAvailable } : {}),
    ...(typeof body.bestseller === 'boolean' ? { bestseller: body.bestseller } : {}),
    ...(typeof body.veg === 'boolean' ? { veg: body.veg } : {}),
    ...(typeof body.price === 'number' && body.price > 0 ? { price: body.price } : {}),
    ...(typeof body.originalPrice === 'number' && body.originalPrice > 0
      ? { originalPrice: body.originalPrice }
      : {}),
    ...(body.name ? { name: String(body.name).trim() } : {}),
    ...(body.storeName ? { storeName: String(body.storeName).trim() } : {}),
    ...(body.cuisineTag ? { cuisineTag: String(body.cuisineTag).trim() } : {}),
    ...(body.offerTag ? { offerTag: String(body.offerTag).trim() } : {}),
    ...(body.description ? { description: String(body.description).trim() } : {}),
    ...(body.eta ? { eta: String(body.eta).trim() } : {}),
    ...(body.unit ? { unit: String(body.unit).trim() } : {}),
    ...(body.image ? { image: String(body.image).trim() } : {}),
    ...(body.category ? { category: body.category === 'grocery' ? 'grocery' : 'food' } : {}),
  });
  writeDb(db);
  broadcastEvent('menu_update', { items: db.catalog });
  broadcastEvent('admin_update', { itemId: req.params.id });
  res.json({ item: db.catalog[idx], items: db.catalog });
});

adminRouter.delete('/menu/:id', (req, res) => {
  const db = readDb();
  const next = db.catalog.filter((i) => i.id !== req.params.id);
  if (next.length === db.catalog.length) {
    return res.status(404).json({ error: 'Menu item not found' });
  }
  db.catalog = next;
  writeDb(db);
  broadcastEvent('menu_update', { items: db.catalog });
  broadcastEvent('admin_update', { menuCount: db.catalog.length });
  res.json({ items: db.catalog });
});

// ---- Finance, Withdrawals, Wallet & Delivery Fleet Adjustments ----

adminRouter.patch('/withdrawals/:id', (req, res) => {
  const { status } = req.body || {};
  if (!['approved', 'rejected', 'pending'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const db = readDb();
  const idx = db.restaurantWithdrawals.findIndex((w) => w.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Withdrawal request not found' });
  }
  db.restaurantWithdrawals[idx] = {
    ...db.restaurantWithdrawals[idx],
    status,
    processedAt: new Date().toISOString(),
  };
  writeDb(db);
  broadcastEvent('admin_update', { withdrawalId: req.params.id });
  res.json({ withdrawal: db.restaurantWithdrawals[idx], withdrawals: db.restaurantWithdrawals });
});

adminRouter.post('/wallet/adjust', (req, res) => {
  const amount = Number(req.body?.amount || 0);
  const note = String(req.body?.note || 'Admin wallet credit').trim();
  if (!Number.isFinite(amount) || amount === 0) {
    return res.status(400).json({ error: 'Valid non-zero amount required' });
  }
  const db = readDb();
  db.walletBalance = Math.max(0, Number(db.walletBalance || 0) + amount);
  db.walletTransactions = [
    {
      id: `WLT-ADM-${Date.now()}`,
      type: amount >= 0 ? 'credit' : 'debit',
      amount: Math.abs(amount),
      description: note,
      createdAt: new Date().toISOString(),
    },
    ...db.walletTransactions,
  ].slice(0, 50);
  writeDb(db);
  broadcastEvent('admin_update', { walletBalance: db.walletBalance });
  res.json({ balance: db.walletBalance, transactions: db.walletTransactions });
});

adminRouter.post('/delivery/bonus', (req, res) => {
  const amount = Number(req.body?.amount || 0);
  const title = String(req.body?.title || 'Admin Performance Bonus').trim();
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Valid positive bonus amount required' });
  }
  const db = readDb();
  db.deliverySettings.pocketBalance += amount;
  db.deliveryTransactions = [
    {
      id: `DLV-BON-${Date.now()}`,
      type: 'bonus',
      title,
      amount,
      createdAt: new Date().toISOString(),
      status: 'credited',
    },
    ...db.deliveryTransactions,
  ].slice(0, 50);
  writeDb(db);
  broadcastEvent('delivery_status', { settings: db.deliverySettings });
  broadcastEvent('admin_update', { deliveryBonus: amount });
  res.json({ settings: db.deliverySettings, transactions: db.deliveryTransactions });
});

adminRouter.post('/delivery/settle-cod', (req, res) => {
  const db = readDb();
  const amount =
    req.body?.amount !== undefined
      ? Math.min(db.deliverySettings.cashInHand, Number(req.body.amount || 0))
      : db.deliverySettings.cashInHand;

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'No COD cash pending settlement' });
  }
  db.deliverySettings.cashInHand = Math.max(0, db.deliverySettings.cashInHand - amount);
  db.deliveryTransactions = [
    {
      id: `DLV-COD-${Date.now()}`,
      type: 'deposit',
      title: 'Admin COD Cash Settlement',
      amount,
      createdAt: new Date().toISOString(),
      status: 'settled',
    },
    ...db.deliveryTransactions,
  ].slice(0, 50);
  writeDb(db);
  broadcastEvent('delivery_status', { settings: db.deliverySettings });
  broadcastEvent('admin_update', { settledCod: amount });
  res.json({ settings: db.deliverySettings, transactions: db.deliveryTransactions });
});

// ---- Delivery Partners (Add Partner) ----

adminRouter.post('/captains', (req, res) => {
  const { name, phone, vehicleType = 'Zestoo EV', vehicleNumber = 'DL 8S ZT 9901', city = 'Noida' } =
    req.body || {};
  if (!name || !phone) {
    return res.status(400).json({ error: 'Partner name and phone are required' });
  }
  const db = readDb();
  const cleanPhone = String(phone).replace(/\s+/g, '');
  if (db.accounts.some((a) => a.role === 'delivery' && a.phone === cleanPhone)) {
    return res.status(409).json({ error: 'Delivery partner already exists with this phone' });
  }
  const newAcc = {
    id: `dlv-${Date.now()}`,
    role: 'delivery',
    name: String(name).trim(),
    phone: cleanPhone,
    vehicleType: String(vehicleType).trim(),
    vehicleNumber: String(vehicleNumber).trim(),
    city: String(city).trim(),
    passwordHash: db.accounts[0]?.passwordHash || '',
    otpRequired: false,
    createdAt: new Date().toISOString(),
  };
  db.accounts = [newAcc, ...db.accounts];
  writeDb(db);
  broadcastEvent('admin_update', { captainAdded: newAcc.id });
  res.status(201).json({ captain: newAcc });
});

// ---- Zones CRUD ----

adminRouter.get('/zones', (_req, res) => {
  const db = readDb();
  res.json({ zones: db.zones || [] });
});

adminRouter.post('/zones', (req, res) => {
  const {
    name,
    city = 'Noida',
    country = 'India',
    unit = 'kilometer',
    radiusKm = 5,
    extraFee = 0,
    coordinates = [],
  } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Zone name is required' });
  }
  const validCoords = Array.isArray(coordinates)
    ? coordinates
        .filter((c) => c && Number.isFinite(Number(c.latitude)) && Number.isFinite(Number(c.longitude)))
        .map((c) => ({ latitude: Number(c.latitude), longitude: Number(c.longitude) }))
    : [];

  const db = readDb();
  const newZone = {
    id: `zn-${Date.now()}`,
    name: String(name).trim(),
    city: String(city).trim(),
    country: String(country).trim() || 'India',
    unit: String(unit).trim() || 'kilometer',
    radiusKm: Math.max(1, Number(radiusKm) || 5),
    extraFee: Math.max(0, Number(extraFee) || 0),
    coordinates: validCoords,
    isActive: true,
  };
  db.zones = [newZone, ...(db.zones || [])];
  writeDb(db);
  broadcastEvent('admin_update', { zones: db.zones });
  res.status(201).json({ zone: newZone, zones: db.zones });
});

adminRouter.patch('/zones/:id', (req, res) => {
  const db = readDb();
  const list = Array.isArray(db.zones) ? [...db.zones] : [];
  const idx = list.findIndex((z) => z.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Zone not found' });
  const body = req.body || {};
  const validCoords = Array.isArray(body.coordinates)
    ? body.coordinates
        .filter((c) => c && Number.isFinite(Number(c.latitude)) && Number.isFinite(Number(c.longitude)))
        .map((c) => ({ latitude: Number(c.latitude), longitude: Number(c.longitude) }))
    : undefined;
  list[idx] = {
    ...list[idx],
    ...(body.name ? { name: String(body.name).trim() } : {}),
    ...(body.city !== undefined ? { city: String(body.city).trim() } : {}),
    ...(body.country ? { country: String(body.country).trim() } : {}),
    ...(body.unit ? { unit: String(body.unit).trim() } : {}),
    ...(typeof body.radiusKm === 'number' ? { radiusKm: Math.max(1, body.radiusKm) } : {}),
    ...(typeof body.extraFee === 'number' ? { extraFee: Math.max(0, body.extraFee) } : {}),
    ...(validCoords !== undefined ? { coordinates: validCoords } : {}),
    ...(typeof body.isActive === 'boolean' ? { isActive: body.isActive } : {}),
  };
  db.zones = list;
  writeDb(db);
  broadcastEvent('admin_update', { zones: db.zones });
  res.json({ zone: list[idx], zones: db.zones });
});

adminRouter.delete('/zones/:id', (req, res) => {
  const db = readDb();
  const next = (db.zones || []).filter((z) => z.id !== req.params.id);
  db.zones = next;
  writeDb(db);
  broadcastEvent('admin_update', { zones: db.zones });
  res.json({ zones: db.zones });
});

// ---- Categories CRUD ----

adminRouter.get('/categories', (_req, res) => {
  const db = readDb();
  res.json({ categories: db.categories || [] });
});

adminRouter.post('/categories', (req, res) => {
  const { name, slug = 'food', foodTypeScope = 'Both' } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Category name is required' });
  }
  const db = readDb();
  const newCat = {
    id: `cat-${Date.now()}`,
    name: String(name).trim(),
    slug: slug === 'grocery' ? 'grocery' : 'food',
    foodTypeScope: ['Veg', 'Non-Veg', 'Both'].includes(foodTypeScope) ? foodTypeScope : 'Both',
    isActive: true,
  };
  db.categories = [...(db.categories || []), newCat];
  writeDb(db);
  broadcastEvent('admin_update', { categories: db.categories });
  res.status(201).json({ category: newCat, categories: db.categories });
});

adminRouter.patch('/categories/:id', (req, res) => {
  const db = readDb();
  const list = Array.isArray(db.categories) ? [...db.categories] : [];
  const idx = list.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Category not found' });
  const body = req.body || {};
  list[idx] = {
    ...list[idx],
    ...(body.name ? { name: String(body.name).trim() } : {}),
    ...(body.slug ? { slug: body.slug === 'grocery' ? 'grocery' : 'food' } : {}),
    ...(body.foodTypeScope && ['Veg', 'Non-Veg', 'Both'].includes(body.foodTypeScope)
      ? { foodTypeScope: body.foodTypeScope }
      : {}),
    ...(typeof body.isActive === 'boolean' ? { isActive: body.isActive } : {}),
  };
  db.categories = list;
  writeDb(db);
  broadcastEvent('admin_update', { categories: db.categories });
  res.json({ category: list[idx], categories: db.categories });
});

adminRouter.delete('/categories/:id', (req, res) => {
  const db = readDb();
  db.categories = (db.categories || []).filter((c) => c.id !== req.params.id);
  writeDb(db);
  broadcastEvent('admin_update', { categories: db.categories });
  res.json({ categories: db.categories });
});
