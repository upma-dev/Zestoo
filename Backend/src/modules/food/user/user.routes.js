import { Router } from 'express';
import { readDb, writeDb } from '../../../utils/dbStore.js';

export function getCatalog(req, res) {
  const { category, search, bestseller, veg, includeUnavailable } = req.query;
  const db = readDb();
  let items = [...db.catalog];

  if (includeUnavailable !== 'true') {
    items = items.filter((i) => i.isAvailable !== false);
  }
  if (category && category !== 'all') {
    items = items.filter((i) => i.category === category);
  }
  if (bestseller === 'true') {
    items = items.filter((i) => i.bestseller);
  }
  if (veg === 'true') {
    items = items.filter((i) => i.veg);
  }
  if (search && String(search).trim()) {
    const q = String(search).toLowerCase();
    items = items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.storeName.toLowerCase().includes(q) ||
        i.cuisineTag.toLowerCase().includes(q) ||
        (i.aliases || []).some((a) => a.includes(q))
    );
  }

  res.json({ items });
}

export function getCatalogItem(req, res) {
  const db = readDb();
  const item = db.catalog.find((i) => i.id === req.params.id);
  if (!item) {
    return res.status(404).json({ error: 'Menu item not found' });
  }
  res.json({ item });
}

export function getAddresses(_req, res) {
  const db = readDb();
  res.json({ addresses: db.addresses });
}

export function addAddress(req, res) {
  const { label, detail, landmark } = req.body || {};
  if (!label || !detail) {
    return res.status(400).json({ error: 'Address label and detail are required' });
  }
  const db = readDb();
  const newAddr = {
    id: `addr-${Date.now()}`,
    label: String(label).trim(),
    detail: String(detail).trim(),
    landmark: landmark ? String(landmark).trim() : '',
  };
  db.addresses = [newAddr, ...db.addresses];
  writeDb(db);
  res.status(201).json({ address: newAddr, addresses: db.addresses });
}

export function deleteAddress(req, res) {
  const db = readDb();
  if (db.addresses.length <= 1) {
    return res.status(400).json({ error: 'At least one delivery address must remain saved' });
  }
  const next = db.addresses.filter((a) => a.id !== req.params.id);
  if (next.length === db.addresses.length) {
    return res.status(404).json({ error: 'Address not found' });
  }
  db.addresses = next;
  writeDb(db);
  res.json({ addresses: db.addresses });
}

export function getWallet(_req, res) {
  const db = readDb();
  res.json({
    balance: db.walletBalance,
    transactions: db.walletTransactions,
  });
}

export function topUpWallet(req, res) {
  const amount = Number(req.body?.amount || 0);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 50000) {
    return res.status(400).json({ error: 'Invalid topup amount' });
  }
  const db = readDb();
  db.walletBalance += amount;
  db.walletTransactions = [
    {
      id: `WLT-${Date.now()}`,
      type: 'credit',
      amount,
      description: 'Wallet Top-up via UPI / Card',
      createdAt: new Date().toISOString(),
    },
    ...db.walletTransactions,
  ].slice(0, 50);
  writeDb(db);
  res.json({
    balance: db.walletBalance,
    transactions: db.walletTransactions,
  });
}

export function listNotifications(_req, res) {
  const db = readDb();
  res.json({ notifications: db.notifications });
}

export function markNotificationsRead(_req, res) {
  const db = readDb();
  db.notifications = db.notifications.map((n) => ({ ...n, read: true }));
  writeDb(db);
  res.json({ ok: true, notifications: db.notifications });
}

export function markSingleNotificationRead(req, res) {
  const db = readDb();
  db.notifications = db.notifications.map((n) =>
    n.id === req.params.id ? { ...n, read: true } : n
  );
  writeDb(db);
  res.json({ ok: true, notifications: db.notifications });
}

export function getPublicFoodConfig(_req, res) {
  const db = readDb();
  res.json({
    settings: db.platformSettings || {},
    restaurantOnline: db.restaurantSettings?.isOnline !== false,
    categories: db.categories || [],
    zones: db.zones || [],
  });
}

export const userRouter = Router();
userRouter.get('/config', getPublicFoodConfig);
userRouter.get('/catalog', getCatalog);
userRouter.get('/catalog/:id', getCatalogItem);
userRouter.get('/addresses', getAddresses);
userRouter.post('/addresses', addAddress);
userRouter.delete('/addresses/:id', deleteAddress);
userRouter.get('/wallet', getWallet);
userRouter.post('/wallet/topup', topUpWallet);
userRouter.get('/notifications', listNotifications);
userRouter.post('/notifications/read', markNotificationsRead);
userRouter.post('/notifications/:id/read', markSingleNotificationRead);
