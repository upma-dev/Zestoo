import { ENV } from '../../../config/env.js';
import { CAPTAINS, ORDER_STAGES } from '../../../constants/orderStages.js';
import { broadcastOrderUpdate } from '../../../services/realtimeBus.js';
import { createOrderNotification, readDb, writeDb } from '../../../utils/dbStore.js';
import { parseVoiceOrderBackend } from './voiceParser.service.js';
import { transcribeAudioWithGemini } from './voiceTranscribe.service.js';
import { synthesizeIndianTtsAudio } from './voiceTts.service.js';

export function listOrders(req, res) {
  const db = readDb();
  const { status } = req.query;
  let orders = db.orders;
  if (status && status !== 'all') {
    orders = orders.filter((o) => o.stage === status);
  }
  res.json({ orders });
}

export function getOrderById(req, res) {
  const db = readDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }
  res.json({ order });
}

export async function createOrder(req, res) {
  const {
    items,
    address,
    paymentMethod = 'Zestoo Wallet',
    orderedVia = 'manual',
    voiceTranscript,
    customerName,
    customerPhone,
    note,
    sendCutlery = true,
  } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Order items required' });
  }

  const db = readDb();
  const verifiedItems = [];
  for (const entry of items) {
    const catalogItem = db.catalog.find(
      (c) => c.id === entry?.item?.id || c.id === entry?.itemId
    );
    const qty = Math.max(1, Math.min(20, Number(entry?.quantity || 1)));
    if (catalogItem) {
      verifiedItems.push({ item: catalogItem, quantity: qty });
    }
  }

  if (verifiedItems.length === 0) {
    return res.status(400).json({ error: 'No valid catalog items found in order' });
  }

  const subtotal = verifiedItems.reduce((sum, e) => sum + e.item.price * e.quantity, 0);
  const freeMin = Number(db.platformSettings?.freeDeliveryMinAmount ?? ENV.FREE_DELIVERY_MIN_AMOUNT);
  const baseDeliveryFee = Number(db.platformSettings?.deliveryFee ?? ENV.DELIVERY_FEE);
  const deliveryFee = subtotal >= freeMin ? 0 : baseDeliveryFee;
  const total = subtotal + deliveryFee;
  const captain = CAPTAINS[Math.floor(Math.random() * CAPTAINS.length)];

  const isWalletPayment =
    paymentMethod === 'Zestoo Wallet' || paymentMethod === 'Eqosy Wallet';
  if (isWalletPayment && db.walletBalance >= total) {
    db.walletBalance -= total;
    db.walletTransactions = [
      {
        id: `WLT-${Date.now()}`,
        type: 'debit',
        amount: total,
        description: `Order payment`,
        createdAt: new Date().toISOString(),
      },
      ...db.walletTransactions,
    ].slice(0, 50);
  }

  const orderId = `ZST-${Math.floor(1000 + Math.random() * 9000)}`;
  if (isWalletPayment && db.walletTransactions[0]?.description === 'Order payment') {
    db.walletTransactions[0].description = `Order ${orderId} payment`;
  }

  const newOrder = {
    id: orderId,
    createdAt: new Date().toISOString(),
    items: verifiedItems,
    subtotal,
    deliveryFee,
    total,
    address: address || db.addresses[0],
    paymentMethod,
    stage: ORDER_STAGES.CONFIRMED,
    restaurantStatus: 'pending',
    deliveryStatus: 'waiting',
    etaMinutes: db.restaurantSettings?.defaultPrepTime || 20,
    orderedVia,
    voiceTranscript,
    customerName: customerName || 'Ananya Sharma',
    customerPhone: customerPhone || '+91 98765 43210',
    note: note ? String(note).trim() : '',
    sendCutlery: Boolean(sendCutlery),
    captainName: captain.name,
    captainPhone: captain.phone,
    captainVehicle: captain.vehicle,
  };

  db.orders = [newOrder, ...db.orders];
  const notification = await createOrderNotification(db, 'order_placed', newOrder);
  writeDb(db);

  broadcastOrderUpdate({ order: newOrder, notification, walletBalance: db.walletBalance });

  res.status(201).json({
    order: newOrder,
    walletBalance: db.walletBalance,
    notification,
  });
}

export async function cancelOrderByUser(req, res) {
  const db = readDb();
  const idx = db.orders.findIndex((o) => o.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Order not found' });
  }
  const order = { ...db.orders[idx] };
  if (order.stage === ORDER_STAGES.DELIVERED || order.stage === ORDER_STAGES.CANCELLED) {
    return res.status(400).json({ error: 'Order cannot be cancelled in current stage' });
  }
  if (order.deliveryStatus === 'out_for_delivery' || order.deliveryStatus === 'arriving') {
    return res.status(400).json({ error: 'Order is already out for delivery' });
  }

  order.stage = ORDER_STAGES.CANCELLED;
  order.restaurantStatus = 'rejected';
  order.deliveryStatus = 'cancelled';
  order.etaMinutes = 0;
  order.cancelReason = req.body?.reason || 'Cancelled by customer';

  const isWalletPayment =
    order.paymentMethod === 'Zestoo Wallet' || order.paymentMethod === 'Eqosy Wallet';
  if (isWalletPayment) {
    db.walletBalance += order.total;
    db.walletTransactions = [
      {
        id: `WLT-${Date.now()}`,
        type: 'credit',
        amount: order.total,
        description: `Refund for cancelled order ${order.id}`,
        createdAt: new Date().toISOString(),
      },
      ...db.walletTransactions,
    ].slice(0, 50);
  }

  db.orders[idx] = order;
  const notification = await createOrderNotification(db, 'restaurant_rejected', order);
  writeDb(db);

  broadcastOrderUpdate({ order, notification, walletBalance: db.walletBalance });
  res.json({ order, notification, walletBalance: db.walletBalance });
}

export async function parseVoiceCommand(req, res) {
  const { transcript, autoOrderMode = true, context = {} } = req.body || {};
  if (!transcript || !String(transcript).trim()) {
    return res.status(400).json({ error: 'transcript is required' });
  }
  const db = readDb();
  const parsed = parseVoiceOrderBackend(
    String(transcript),
    Boolean(autoOrderMode),
    db.catalog,
    db.restaurants,
    {
      freeDeliveryMinAmount: ENV.FREE_DELIVERY_MIN_AMOUNT,
      deliveryFee: ENV.DELIVERY_FEE,
      restaurantOnline: db.restaurantSettings?.isOnline !== false,
    },
    db.orders,
    context || {}
  );
  res.json(parsed);
}

export async function transcribeVoiceAudio(req, res) {
  const { audioBase64, mimeType = 'audio/webm', mode = 'order' } = req.body || {};
  if (!audioBase64 || !String(audioBase64).trim()) {
    return res.status(400).json({ error: 'audioBase64 is required' });
  }
  const result = await transcribeAudioWithGemini(
    String(audioBase64),
    String(mimeType),
    mode === 'confirm' ? 'confirm' : 'order'
  );
  res.json(result);
}

export async function speakIndianVoiceTts(req, res) {
  const text = String(req.query?.text || '').trim();
  const lang = String(req.query?.lang || 'hi').trim();
  if (!text) {
    return res.status(400).json({ error: 'text query param is required' });
  }
  try {
    const audioBuffer = await synthesizeIndianTtsAudio(text, lang);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    res.send(audioBuffer);
  } catch (err) {
    res.status(502).json({ error: err?.message || 'Indian TTS unavailable' });
  }
}
