import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.resolve(BACKEND_ROOT, '.env') });

export const ENV = {
  PORT: Number(process.env.PORT || 4000),
  FRONTEND_ORIGIN: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  MONGODB_URI: (process.env.MONGODB_URI || '').trim(),
  MONGODB_DB_NAME: (process.env.MONGODB_DB_NAME || 'zestoo').trim(),
  DATA_FILE: path.resolve(BACKEND_ROOT, process.env.DATA_FILE || './data/db.json'),
  DEFAULT_WALLET_BALANCE: Number(process.env.DEFAULT_WALLET_BALANCE || 2500),
  FREE_DELIVERY_MIN_AMOUNT: Number(process.env.FREE_DELIVERY_MIN_AMOUNT || 199),
  DELIVERY_FEE: Number(process.env.DELIVERY_FEE || 25),
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || '').trim(),
  GEMINI_MODEL: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
};
