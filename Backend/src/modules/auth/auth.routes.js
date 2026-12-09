import crypto from 'node:crypto';
import { Router } from 'express';
import { hashPassword, readDb, writeDb } from '../../utils/dbStore.js';

function sanitizeAccount(account) {
  const { passwordHash: _ignored, ...safe } = account;
  return safe;
}

function issueToken(account) {
  return crypto
    .createHash('sha256')
    .update(`${account.id}:${account.role}:${Date.now()}`)
    .digest('hex');
}

export const authRouter = Router();

authRouter.post('/register', (req, res) => {
  const {
    role = 'user',
    name,
    phone,
    password,
    email,
    storeName,
    cuisine,
    address,
    vehicleType,
    vehicleNumber,
    city,
  } = req.body || {};

  if (!['user', 'restaurant', 'delivery'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  if (!name || !phone || !password) {
    return res.status(400).json({ error: 'Name, phone, and password are required' });
  }

  const cleanPhone = String(phone).replace(/\s+/g, '');
  const db = readDb();

  const exists = db.accounts.find((a) => a.role === role && a.phone === cleanPhone);
  if (exists) {
    return res.status(409).json({ error: 'Account already exists for this phone number. Please login.' });
  }

  const newAccount = {
    id: `${role.slice(0, 3)}-${Date.now()}`,
    role,
    name: String(name).trim(),
    phone: cleanPhone,
    email: email ? String(email).trim() : undefined,
    storeName: storeName ? String(storeName).trim() : undefined,
    cuisine: cuisine ? String(cuisine).trim() : undefined,
    address: address ? String(address).trim() : undefined,
    vehicleType: vehicleType ? String(vehicleType).trim() : undefined,
    vehicleNumber: vehicleNumber ? String(vehicleNumber).trim() : undefined,
    city: city ? String(city).trim() : undefined,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  db.accounts = [newAccount, ...db.accounts];
  writeDb(db);

  res.status(201).json({
    account: sanitizeAccount(newAccount),
    token: issueToken(newAccount),
  });
});

authRouter.post('/login', (req, res) => {
  const { role = 'user', phone, password } = req.body || {};
  if (!phone || !password) {
    return res.status(400).json({ error: 'Phone and password are required' });
  }

  const cleanPhone = String(phone).replace(/\s+/g, '');
  const db = readDb();

  const account = db.accounts.find((a) => a.role === role && a.phone === cleanPhone);
  if (!account) {
    return res.status(404).json({ error: 'Account not found. Please register first.' });
  }

  if (account.passwordHash !== hashPassword(password)) {
    return res.status(401).json({ error: 'Incorrect password' });
  }

  res.json({
    account: sanitizeAccount(account),
    token: issueToken(account),
  });
});
