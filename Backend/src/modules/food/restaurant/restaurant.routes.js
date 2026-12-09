import { Router } from 'express';
import { ORDER_STAGES } from '../../../constants/orderStages.js';
import { broadcastEvent, broadcastOrderUpdate } from '../../../services/realtimeBus.js';
import {
  createOrderNotification,
  normalizeCatalogItem,
  readDb,
  writeDb,
} from '../../../utils/dbStore.js';

export async function handleRestaurantAction(req, res) {
  const { id } = req.params;
  const { action, prepTime, reason, extraMinutes } = req.body || {};

  const db = readDb();
  const idx = db.orders.findIndex((o) => o.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const order = { ...db.orders[idx] };
  let eventType = '';

  if (action === 'restaurant_accept') {
    order.restaurantStatus = 'accepted';
    order.stage = ORDER_STAGES.PREPARING;
    order.etaMinutes = Number(prepTime) > 0 ? Number(prepTime) : 16;
    eventType = 'restaurant_accepted';
  } else if (action === 'restaurant_ready') {
    order.restaurantStatus = 'ready';
    order.stage = ORDER_STAGES.CAPTAIN_ASSIGNED;
    order.deliveryStatus = 'assigned';
    order.etaMinutes = 12;
    eventType = 'food_ready';
  } else if (action === 'restaurant_more_time') {
    order.etaMinutes = (order.etaMinutes || 15) + (Number(extraMinutes) || 5);
    eventType = 'restaurant_accepted';
  } else if (action === 'restaurant_reject') {
    order.restaurantStatus = 'rejected';
    order.stage = ORDER_STAGES.CANCELLED;
    order.deliveryStatus = 'cancelled';
    order.etaMinutes = 0;
    order.cancelReason = reason ? String(reason) : 'Rejected by restaurant';
    const isWallet =
      order.paymentMethod === 'Zestoo Wallet' || order.paymentMethod === 'Eqosy Wallet';
    if (isWallet) {
      db.walletBalance += order.total;
      db.walletTransactions = [
        {
          id: `WLT-${Date.now()}`,
          type: 'credit',
          amount: order.total,
          description: `Refund for order ${order.id}`,
          createdAt: new Date().toISOString(),
        },
        ...db.walletTransactions,
      ].slice(0, 50);
    }
    eventType = 'restaurant_rejected';
  } else {
    return res.status(400).json({ error: `Unsupported restaurant action: ${action}` });
  }

  db.orders[idx] = order;
  const notification = await createOrderNotification(db, eventType, order);
  writeDb(db);

  broadcastOrderUpdate({ order, notification, walletBalance: db.walletBalance });

  res.json({ order, notification, walletBalance: db.walletBalance });
}

export function listRestaurantQueue(_req, res) {
  const db = readDb();
  res.json({ orders: db.orders });
}

export function getRestaurantStatus(_req, res) {
  const db = readDb();
  res.json({ settings: db.restaurantSettings });
}

export function updateRestaurantStatus(req, res) {
  const db = readDb();
  db.restaurantSettings = {
    ...db.restaurantSettings,
    ...(typeof req.body?.isOnline === 'boolean' ? { isOnline: req.body.isOnline } : {}),
    ...(typeof req.body?.codEnabled === 'boolean' ? { codEnabled: req.body.codEnabled } : {}),
    ...(typeof req.body?.defaultPrepTime === 'number'
      ? { defaultPrepTime: Math.max(5, Math.min(90, req.body.defaultPrepTime)) }
      : {}),
    ...(req.body?.openingTime ? { openingTime: String(req.body.openingTime) } : {}),
    ...(req.body?.closingTime ? { closingTime: String(req.body.closingTime) } : {}),
  };
  writeDb(db);
  broadcastEvent('restaurant_status', { settings: db.restaurantSettings });
  res.json({ settings: db.restaurantSettings });
}

export function listRestaurantMenu(_req, res) {
  const db = readDb();
  res.json({ items: db.catalog });
}

export function addRestaurantMenuItem(req, res) {
  const {
    name,
    price,
    category = 'food',
    storeName = 'Zestoo Oven Kitchen',
    cuisineTag = 'Specials • Fresh',
    description = 'Freshly prepared chef signature dish.',
    veg = true,
    eta = '20 mins',
    image = '/images/paneer-tikka-pizza.jpg',
  } = req.body || {};

  if (!name || !Number(price)) {
    return res.status(400).json({ error: 'Item name and valid price are required' });
  }

  const db = readDb();
  const cleanName = String(name).trim();
  const newItem = normalizeCatalogItem({
    id: `custom-${Date.now()}`,
    name: cleanName,
    hindiName: cleanName,
    aliases: [cleanName.toLowerCase()],
    category: ['food', 'grocery', 'ride', 'parcel'].includes(category) ? category : 'food',
    storeName: String(storeName).trim(),
    cuisineTag: String(cuisineTag).trim(),
    offerTag: 'NEW ON ZESTOO',
    distance: '1.2 km',
    price: Number(price),
    originalPrice: Math.round(Number(price) * 1.2),
    unit: '1 Portion',
    eta: String(eta),
    rating: 4.8,
    veg: Boolean(veg),
    bestseller: false,
    description: String(description),
    image: String(image),
    isAvailable: true,
  });

  db.catalog = [newItem, ...db.catalog];
  writeDb(db);
  broadcastEvent('menu_update', { items: db.catalog });
  res.status(201).json({ item: newItem, items: db.catalog });
}

export function updateRestaurantMenuItem(req, res) {
  const db = readDb();
  const idx = db.catalog.findIndex((i) => i.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Menu item not found' });
  }
  const current = db.catalog[idx];
  db.catalog[idx] = normalizeCatalogItem({
    ...current,
    ...(typeof req.body?.isAvailable === 'boolean' ? { isAvailable: req.body.isAvailable } : {}),
    ...(typeof req.body?.bestseller === 'boolean' ? { bestseller: req.body.bestseller } : {}),
    ...(typeof req.body?.price === 'number' && req.body.price > 0
      ? { price: req.body.price }
      : {}),
    ...(req.body?.name ? { name: String(req.body.name).trim() } : {}),
  });
  writeDb(db);
  broadcastEvent('menu_update', { items: db.catalog });
  res.json({ item: db.catalog[idx], items: db.catalog });
}

export function getRestaurantFinance(_req, res) {
  const db = readDb();
  const commissionRate = db.restaurantSettings?.commissionPercent || 10;
  const settledOrders = db.orders.filter((o) => o.stage !== ORDER_STAGES.CANCELLED);
  const grossEarnings = settledOrders.reduce((s, o) => s + Number(o.subtotal || o.total || 0), 0);
  const totalCommission = Math.round((grossEarnings * commissionRate) / 100);
  const netEarnings = Math.max(0, grossEarnings - totalCommission);
  const totalWithdrawn = db.restaurantWithdrawals
    .filter((w) => w.status !== 'rejected')
    .reduce((s, w) => s + Number(w.amount || 0), 0);
  const availableToWithdraw = Math.max(0, netEarnings - totalWithdrawn);

  res.json({
    commissionRate: `${commissionRate}%`,
    grossEarnings,
    totalCommission,
    netEarnings,
    totalWithdrawn,
    availableToWithdraw,
    totalOrders: settledOrders.length,
    withdrawals: db.restaurantWithdrawals,
    orders: settledOrders.map((o) => {
      const gross = Number(o.subtotal || o.total || 0);
      const comm = Math.round((gross * commissionRate) / 100);
      return {
        id: o.id,
        createdAt: o.createdAt,
        itemsCount: o.items.reduce((s, e) => s + e.quantity, 0),
        itemsLabel: o.items.map((e) => `${e.quantity}x ${e.item.name}`).join(', '),
        paymentMethod: o.paymentMethod,
        stage: o.stage,
        gross,
        commission: comm,
        payout: Math.max(0, gross - comm),
      };
    }),
  });
}

export function requestRestaurantWithdrawal(req, res) {
  const amount = Number(req.body?.amount || 0);
  const db = readDb();
  const commissionRate = db.restaurantSettings?.commissionPercent || 10;
  const settledOrders = db.orders.filter((o) => o.stage !== ORDER_STAGES.CANCELLED);
  const grossEarnings = settledOrders.reduce((s, o) => s + Number(o.subtotal || o.total || 0), 0);
  const netEarnings = Math.max(0, grossEarnings - Math.round((grossEarnings * commissionRate) / 100));
  const totalWithdrawn = db.restaurantWithdrawals
    .filter((w) => w.status !== 'rejected')
    .reduce((s, w) => s + Number(w.amount || 0), 0);
  const available = Math.max(0, netEarnings - totalWithdrawn);

  if (!Number.isFinite(amount) || amount <= 0 || amount > available) {
    return res.status(400).json({ error: `Enter an amount between ₹1 and ₹${available}` });
  }

  const withdrawal = {
    id: `WDL-${Date.now()}`,
    amount,
    status: 'approved',
    createdAt: new Date().toISOString(),
    processedAt: new Date().toISOString(),
    bankNote: 'Settled to linked Partner Bank A/C',
  };
  db.restaurantWithdrawals = [withdrawal, ...db.restaurantWithdrawals];
  writeDb(db);
  res.status(201).json({ withdrawal, withdrawals: db.restaurantWithdrawals });
}

export function listRestaurants(_req, res) {
  const db = readDb();
  res.json({ restaurants: db.restaurants });
}

export const restaurantRouter = Router();
restaurantRouter.get('/list', listRestaurants);
restaurantRouter.get('/orders', listRestaurantQueue);
restaurantRouter.patch('/orders/:id/action', handleRestaurantAction);
restaurantRouter.get('/status', getRestaurantStatus);
restaurantRouter.patch('/status', updateRestaurantStatus);
restaurantRouter.get('/menu', listRestaurantMenu);
restaurantRouter.post('/menu', addRestaurantMenuItem);
restaurantRouter.patch('/menu/:id', updateRestaurantMenuItem);
restaurantRouter.get('/finance', getRestaurantFinance);
restaurantRouter.post('/withdraw', requestRestaurantWithdrawal);
