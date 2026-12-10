import cors from 'cors';
import express from 'express';
import { ENV } from './config/env.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { adminRouter } from './modules/food/admin/admin.routes.js';
import { deliveryRouter } from './modules/food/delivery/delivery.routes.js';
import {
  parseVoiceCommand,
  transcribeVoiceAudio,
} from './modules/food/orders/orders.controller.js';
import { ordersRouter } from './modules/food/orders/orders.routes.js';
import { restaurantRouter } from './modules/food/restaurant/restaurant.routes.js';
import { userRouter } from './modules/food/user/user.routes.js';
import { registerSseClient } from './services/realtimeBus.js';
import { getMongoStatus } from './utils/dbStore.js';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: [
        ENV.FRONTEND_ORIGIN,
        /^http:\/\/localhost:517\d$/,
        /^http:\/\/127\.0\.0\.1:517\d$/,
        /^http:\/\/192\.168\.\d+\.\d+:517\d$/,
      ],
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/events', registerSseClient);
  app.get('/api/health', (_req, res) => {
    const dbStatus = getMongoStatus();
    res.json({
      ok: true,
      service: 'zestoo-backend',
      port: ENV.PORT,
      freeDeliveryMinAmount: ENV.FREE_DELIVERY_MIN_AMOUNT,
      deliveryFee: ENV.DELIVERY_FEE,
      geminiConfigured: Boolean(ENV.GEMINI_API_KEY),
      ...dbStatus,
    });
  });

  // Eqosy modular API routes
  app.use('/api/auth', authRouter);
  app.use('/api/food/admin', adminRouter);
  app.use('/api/food/orders', ordersRouter);
  app.use('/api/food/restaurant', restaurantRouter);
  app.use('/api/food/delivery', deliveryRouter);
  app.use('/api/food/user', userRouter);

  // Direct convenience API mounts used by Frontend .env VITE_API_BASE_URL
  app.use('/api/orders', ordersRouter);
  app.use('/api', userRouter);
  app.post('/api/voice-parse', parseVoiceCommand);
  app.post('/api/voice-transcribe', transcribeVoiceAudio);

  return app;
}
