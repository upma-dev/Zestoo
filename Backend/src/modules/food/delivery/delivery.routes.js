import { Router } from 'express';
import { ORDER_STAGES } from '../../../constants/orderStages.js';
import { broadcastEvent, broadcastOrderUpdate } from '../../../services/realtimeBus.js';
import { createOrderNotification, readDb, writeDb } from '../../../utils/dbStore.js';

export async function handleDeliveryAction(req, res) {
  const { id } = req.params;
  const { action, captainName, captainVehicle } = req.body || {};

  const db = readDb();
  const idx = db.orders.findIndex((o) => o.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const order = { ...db.orders[idx] };
  let eventType = '';

  if (action === 'captain_pickup') {
    if (captainName) order.captainName = String(captainName);
    if (captainVehicle) order.captainVehicle = String(captainVehicle);
    order.restaurantStatus = 'ready';
    order.deliveryStatus = 'out_for_delivery';
    order.stage = ORDER_STAGES.ON_THE_WAY;
    order.etaMinutes = 8;
    eventType = 'captain_out_for_delivery';
  } else if (action === 'captain_arriving') {
    order.deliveryStatus = 'arriving';
    order.stage = ORDER_STAGES.ON_THE_WAY;
    order.etaMinutes = 2;
    eventType = 'captain_arriving';
  } else if (action === 'captain_delivered') {
    order.deliveryStatus = 'delivered';
    order.stage = ORDER_STAGES.DELIVERED;
    order.etaMinutes = 0;
    eventType = 'delivered';

    // Credit captain earning & update COD cash in hand
    const riderPercent = Number(db.platformSettings?.riderPayPercent ?? 12);
    const riderMin = Number(db.platformSettings?.riderMinPay ?? 35);
    const riderEarning = Math.max(riderMin, Math.round((order.total || 200) * (riderPercent / 100)));
    db.deliverySettings.pocketBalance += riderEarning;
    const isCod = (order.paymentMethod || '').toLowerCase().includes('cash');
    if (isCod) {
      db.deliverySettings.cashInHand += Number(order.total || 0);
    }
    db.deliveryTransactions = [
      {
        id: `DLV-TX-${Date.now()}`,
        type: 'earning',
        title: `Trip ${order.id} Delivery Earning`,
        amount: riderEarning,
        createdAt: new Date().toISOString(),
        status: 'credited',
      },
      ...db.deliveryTransactions,
    ].slice(0, 50);
  } else {
    return res.status(400).json({ error: `Unsupported delivery action: ${action}` });
  }

  db.orders[idx] = order;
  const notification = await createOrderNotification(db, eventType, order);
  writeDb(db);

  broadcastOrderUpdate({ order, notification, walletBalance: db.walletBalance });

  res.json({
    order,
    notification,
    walletBalance: db.walletBalance,
    deliverySettings: db.deliverySettings,
  });
}

export function listDeliveryQueue(_req, res) {
  const db = readDb();
  const orders = db.orders.filter(
    (o) =>
      o.stage !== ORDER_STAGES.CANCELLED &&
      (o.restaurantStatus === 'accepted' ||
        o.restaurantStatus === 'ready' ||
        o.stage === ORDER_STAGES.DELIVERED)
  );
  res.json({ orders });
}

export function getDeliveryStatus(_req, res) {
  const db = readDb();
  res.json({ settings: db.deliverySettings });
}

export function updateDeliveryStatus(req, res) {
  const db = readDb();
  if (typeof req.body?.isOnline === 'boolean') {
    db.deliverySettings.isOnline = req.body.isOnline;
  }
  writeDb(db);
  broadcastEvent('delivery_status', { settings: db.deliverySettings });
  res.json({ settings: db.deliverySettings });
}

export function getDeliveryWallet(_req, res) {
  const db = readDb();
  const riderPercent = Number(db.platformSettings?.riderPayPercent ?? 12);
  const riderMin = Number(db.platformSettings?.riderMinPay ?? 35);
  const completedOrders = db.orders.filter((o) => o.stage === ORDER_STAGES.DELIVERED);
  const weeklyEarnings = completedOrders.reduce(
    (sum, o) => sum + Math.max(riderMin, Math.round((o.total || 200) * (riderPercent / 100))),
    0
  );
  const availableCashLimit = Math.max(
    0,
    (db.deliverySettings.totalCashLimit || 2500) - (db.deliverySettings.cashInHand || 0)
  );

  res.json({
    wallet: {
      ...db.deliverySettings,
      availableCashLimit,
      weeklyEarnings: Math.max(db.deliverySettings.pocketBalance, weeklyEarnings),
      completedCount: completedOrders.length,
    },
    transactions: db.deliveryTransactions,
  });
}

export function depositDeliveryCash(req, res) {
  const amount = Number(req.body?.amount || 0);
  const db = readDb();
  if (!Number.isFinite(amount) || amount <= 0 || amount > db.deliverySettings.cashInHand) {
    return res.status(400).json({
      error: `Enter deposit amount between ₹1 and ₹${db.deliverySettings.cashInHand}`,
    });
  }
  db.deliverySettings.cashInHand = Math.max(0, db.deliverySettings.cashInHand - amount);
  db.deliveryTransactions = [
    {
      id: `DLV-DEP-${Date.now()}`,
      type: 'deposit',
      title: 'Cash Limit Deposit Settled',
      amount,
      createdAt: new Date().toISOString(),
      status: 'settled',
    },
    ...db.deliveryTransactions,
  ].slice(0, 50);
  writeDb(db);
  res.json({
    wallet: {
      ...db.deliverySettings,
      availableCashLimit: Math.max(
        0,
        (db.deliverySettings.totalCashLimit || 2500) - db.deliverySettings.cashInHand
      ),
    },
    transactions: db.deliveryTransactions,
  });
}

export function withdrawDeliveryPocket(req, res) {
  const amount = Number(req.body?.amount || 0);
  const db = readDb();
  if (!Number.isFinite(amount) || amount <= 0 || amount > db.deliverySettings.pocketBalance) {
    return res.status(400).json({
      error: `Enter payout amount between ₹1 and ₹${db.deliverySettings.pocketBalance}`,
    });
  }
  db.deliverySettings.pocketBalance -= amount;
  db.deliverySettings.lastPayoutAmount = amount;
  db.deliverySettings.lastPayoutDate = new Date().toISOString();
  db.deliveryTransactions = [
    {
      id: `DLV-PAY-${Date.now()}`,
      type: 'payout',
      title: 'Instant Captain Bank Payout',
      amount,
      createdAt: new Date().toISOString(),
      status: 'approved',
    },
    ...db.deliveryTransactions,
  ].slice(0, 50);
  writeDb(db);
  res.json({
    wallet: {
      ...db.deliverySettings,
      availableCashLimit: Math.max(
        0,
        (db.deliverySettings.totalCashLimit || 2500) - db.deliverySettings.cashInHand
      ),
    },
    transactions: db.deliveryTransactions,
  });
}

export const deliveryRouter = Router();
deliveryRouter.get('/orders', listDeliveryQueue);
deliveryRouter.patch('/orders/:id/action', handleDeliveryAction);
deliveryRouter.get('/status', getDeliveryStatus);
deliveryRouter.patch('/status', updateDeliveryStatus);
deliveryRouter.get('/wallet', getDeliveryWallet);
deliveryRouter.post('/deposit', depositDeliveryCash);
deliveryRouter.post('/withdraw', withdrawDeliveryPocket);
