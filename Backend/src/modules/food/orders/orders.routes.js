import { Router } from 'express';
import {
  cancelOrderByUser,
  createOrder,
  getOrderById,
  listOrders,
  parseVoiceCommand,
  speakIndianVoiceTts,
  transcribeVoiceAudio,
} from './orders.controller.js';
import { handleRestaurantAction } from '../restaurant/restaurant.routes.js';
import { handleDeliveryAction } from '../delivery/delivery.routes.js';

export const ordersRouter = Router();

ordersRouter.get('/', listOrders);
ordersRouter.get('/voice-tts', speakIndianVoiceTts);
ordersRouter.get('/:id', getOrderById);
ordersRouter.post('/', createOrder);
ordersRouter.post('/:id/cancel', cancelOrderByUser);
ordersRouter.post('/voice-parse', parseVoiceCommand);
ordersRouter.post('/voice-transcribe', transcribeVoiceAudio);

// Unified action dispatcher routed cleanly to restaurant or delivery modules
ordersRouter.patch('/:id/action', async (req, res) => {
  const action = String(req.body?.action || '');
  if (action.startsWith('restaurant_')) {
    return handleRestaurantAction(req, res);
  }
  if (action.startsWith('captain_')) {
    return handleDeliveryAction(req, res);
  }
  return res.status(400).json({ error: `Unsupported action: ${action}` });
});
