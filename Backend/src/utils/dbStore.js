import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import { MongoClient } from 'mongodb';
import { ENV } from '../config/env.js';
import { generateAiOrderNotification } from '../services/aiNotificationService.js';

export function hashPassword(password) {
  return crypto.createHash('sha256').update(String(password)).digest('hex');
}

export const SEEDED_ACCOUNTS = [
  {
    id: 'usr-demo-1',
    role: 'user',
    name: 'Ananya Sharma',
    phone: '9876543210',
    email: 'ananya@zestoo.in',
    passwordHash: hashPassword('123456'),
    otpRequired: false,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'rst-demo-1',
    role: 'restaurant',
    name: 'Rajesh Khanna',
    storeName: 'Zestoo Oven Kitchen',
    cuisine: 'Pizza • Biryani • Combos',
    address: 'Shop 14, Sector 62 Food Plaza, Noida',
    phone: '9811122233',
    passwordHash: hashPassword('123456'),
    otpRequired: false,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'dlv-demo-1',
    role: 'delivery',
    name: 'Aarav Sharma',
    phone: '9811033210',
    vehicleType: 'Electric Scooter',
    vehicleNumber: 'DL 8S ZT 2091',
    city: 'Noida • Sector 62',
    passwordHash: hashPassword('123456'),
    otpRequired: false,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'adm-demo-1',
    role: 'admin',
    name: 'Vikramaditya Rao',
    phone: '9800000000',
    email: 'admin@gmail.com',
    city: 'Noida • HQ Command',
    passwordHash: hashPassword('admin123'),
    otpRequired: false,
    createdAt: new Date().toISOString(),
  },
];

const DEFAULT_PLATFORM_SETTINGS = {
  commissionPercent: 10,
  deliveryFee: ENV.DELIVERY_FEE,
  freeDeliveryMinAmount: ENV.FREE_DELIVERY_MIN_AMOUNT,
  riderPayPercent: 12,
  riderMinPay: 35,
  taxPercent: 5,
  autoAssignCaptain: true,
  maintenanceMode: false,
  promoTag: 'FLAT 50% OFF • Free Delivery ₹199+',
  heroHeadline: 'Fresh food in 20 mins — tap or speak!',
};

const DEFAULT_ZONES = [
  {
    id: 'zn-sec62',
    name: 'Noida Sector 62 & 63 Hub',
    city: 'Noida',
    country: 'India',
    unit: 'kilometer',
    radiusKm: 6,
    extraFee: 0,
    isActive: true,
    coordinates: [
      { latitude: 28.636, longitude: 77.352 },
      { latitude: 28.636, longitude: 77.382 },
      { latitude: 28.614, longitude: 77.382 },
      { latitude: 28.614, longitude: 77.352 },
    ],
  },
  {
    id: 'zn-indirapuram',
    name: 'Indirapuram Food Plaza',
    city: 'Ghaziabad',
    country: 'India',
    unit: 'kilometer',
    radiusKm: 5,
    extraFee: 10,
    isActive: true,
    coordinates: [
      { latitude: 28.656, longitude: 77.355 },
      { latitude: 28.656, longitude: 77.384 },
      { latitude: 28.638, longitude: 77.384 },
      { latitude: 28.638, longitude: 77.355 },
    ],
  },
  {
    id: 'zn-sec18',
    name: 'Sector 18 & 29 Market',
    city: 'Noida',
    country: 'India',
    unit: 'kilometer',
    radiusKm: 5,
    extraFee: 0,
    isActive: true,
    coordinates: [
      { latitude: 28.582, longitude: 77.314 },
      { latitude: 28.582, longitude: 77.342 },
      { latitude: 28.562, longitude: 77.342 },
      { latitude: 28.562, longitude: 77.314 },
    ],
  },
];

const DEFAULT_CATEGORIES = [
  { id: 'cat-food', slug: 'food', name: 'Meals & Dishes', isActive: true },
  { id: 'cat-grocery', slug: 'grocery', name: 'Fresh & Drinks', isActive: true },
];

function ensureSeededAccounts(accounts) {
  const list = Array.isArray(accounts) && accounts.length > 0 ? [...accounts] : [...SEEDED_ACCOUNTS];
  for (const seeded of SEEDED_ACCOUNTS) {
    const existingIdx = list.findIndex(
      (a) => a.id === seeded.id || (a.role === seeded.role && a.phone === seeded.phone)
    );
    if (existingIdx === -1) {
      list.push(seeded);
    } else if (seeded.id === 'adm-demo-1') {
      list[existingIdx] = {
        ...list[existingIdx],
        email: seeded.email,
        passwordHash: seeded.passwordHash,
      };
    }
  }
  return list.map((a) =>
    a.id === 'rst-demo-1' ? { ...a, storeName: 'Zestoo Oven Kitchen' } : a
  );
}

const DEFAULT_RESTAURANT_SETTINGS = {
  isOnline: true,
  codEnabled: true,
  defaultPrepTime: 20,
  openingTime: '09:00 AM',
  closingTime: '11:30 PM',
  commissionPercent: 10,
};

const DEFAULT_DELIVERY_SETTINGS = {
  isOnline: true,
  pocketBalance: 1450,
  cashInHand: 420,
  totalCashLimit: 2500,
  lastPayoutAmount: 3200,
  lastPayoutDate: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
  targetOrders: 12,
  targetBonus: 600,
};

const DEFAULT_DELIVERY_TRANSACTIONS = [
  {
    id: 'DLV-TX-1',
    type: 'bonus',
    title: 'Weekend Peak Hour Bonus',
    amount: 250,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
    status: 'credited',
  },
  {
    id: 'DLV-TX-2',
    type: 'payout',
    title: 'Weekly Bank Payout Settled',
    amount: 3200,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
    status: 'approved',
  },
];

export function normalizeCatalogItem(item) {
  return {
    ...item,
    isAvailable: item.isAvailable !== false,
  };
}

export function normalizeOrderFields(order) {
  return {
    ...order,
    restaurantStatus:
      order.restaurantStatus ||
      (order.stage === 'delivered'
        ? 'ready'
        : order.stage === 'preparing'
        ? 'accepted'
        : order.stage === 'captain_assigned' || order.stage === 'on_the_way'
        ? 'ready'
        : order.stage === 'cancelled'
        ? 'rejected'
        : 'pending'),
    deliveryStatus:
      order.deliveryStatus ||
      (order.stage === 'delivered'
        ? 'delivered'
        : order.stage === 'on_the_way'
        ? 'out_for_delivery'
        : order.stage === 'captain_assigned'
        ? 'assigned'
        : order.stage === 'cancelled'
        ? 'cancelled'
        : 'waiting'),
  };
}

function buildInitialState() {
  return {
    walletBalance: ENV.DEFAULT_WALLET_BALANCE,
    walletTransactions: [
      {
        id: 'WLT-INIT-1',
        type: 'credit',
        amount: ENV.DEFAULT_WALLET_BALANCE,
        description: 'Welcome Wallet Balance',
        createdAt: new Date().toISOString(),
      },
    ],
    restaurants: [],
    catalog: [],
    addresses: [],
    orders: [],
    notifications: [],
    accounts: SEEDED_ACCOUNTS,
    zones: DEFAULT_ZONES,
    categories: DEFAULT_CATEGORIES,
    platformSettings: DEFAULT_PLATFORM_SETTINGS,
    restaurantSettings: DEFAULT_RESTAURANT_SETTINGS,
    restaurantWithdrawals: [],
    deliverySettings: DEFAULT_DELIVERY_SETTINGS,
    deliveryTransactions: DEFAULT_DELIVERY_TRANSACTIONS,
  };
}

let memoryState = null;
let mongoClient = null;
let mongoDb = null;
let mongoConnected = false;
let syncQueue = Promise.resolve();

function sanitizeFoodCatalog(items) {
  const foodOnly = (Array.isArray(items) ? items : []).filter(
    (item) => item && item.category !== 'ride' && item.category !== 'parcel'
  );
  return foodOnly.map(normalizeCatalogItem);
}

async function replaceCollection(colName, docs) {
  if (!mongoDb) return;
  const col = mongoDb.collection(colName);
  await col.deleteMany({});
  if (Array.isArray(docs) && docs.length > 0) {
    const cleanDocs = docs.map((d) => {
      const { _id: _ignore, ...rest } = d;
      return rest;
    });
    await col.insertMany(cleanDocs);
  }
}

async function persistStateToMongo(state) {
  if (!mongoDb) return;
  await Promise.all([
    replaceCollection('accounts', state.accounts),
    replaceCollection('restaurants', state.restaurants),
    replaceCollection('menu_items', state.catalog),
    replaceCollection('addresses', state.addresses),
    replaceCollection('orders', state.orders),
    replaceCollection('notifications', state.notifications),
    mongoDb.collection('app_state').updateOne(
      { key: 'singleton' },
      {
        $set: {
          key: 'singleton',
          walletBalance: state.walletBalance,
          walletTransactions: state.walletTransactions,
          zones: state.zones,
          categories: state.categories,
          platformSettings: state.platformSettings,
          restaurantSettings: state.restaurantSettings,
          restaurantWithdrawals: state.restaurantWithdrawals,
          deliverySettings: state.deliverySettings,
          deliveryTransactions: state.deliveryTransactions,
          updatedAt: new Date().toISOString(),
        },
      },
      { upsert: true }
    ),
  ]);
}

function writeLocalSnapshot(state) {
  try {
    const dir = path.dirname(ENV.DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(ENV.DATA_FILE, JSON.stringify(state, null, 2));
  } catch {
    // Ignore local snapshot errors
  }
}

export async function initDb() {
  const fallback = buildInitialState();

  if (ENV.MONGODB_URI) {
    try {
      // Ensure SRV lookup succeeds on Windows networks where local stub DNS refuses SRV queries
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      mongoClient = new MongoClient(ENV.MONGODB_URI, {
        serverSelectionTimeoutMS: 8000,
      });
      await mongoClient.connect();
      mongoDb = mongoClient.db(ENV.MONGODB_DB_NAME || 'zestoo');
      mongoConnected = true;

      const [
        accounts,
        restaurants,
        menuItems,
        addresses,
        orders,
        notifications,
        appStateDoc,
      ] = await Promise.all([
        mongoDb.collection('accounts').find({}, { projection: { _id: 0 } }).toArray(),
        mongoDb.collection('restaurants').find({}, { projection: { _id: 0 } }).toArray(),
        mongoDb.collection('menu_items').find({}, { projection: { _id: 0 } }).toArray(),
        mongoDb.collection('addresses').find({}, { projection: { _id: 0 } }).toArray(),
        mongoDb.collection('orders').find({}, { projection: { _id: 0 } }).toArray(),
        mongoDb.collection('notifications').find({}, { projection: { _id: 0 } }).toArray(),
        mongoDb.collection('app_state').findOne({ key: 'singleton' }, { projection: { _id: 0 } }),
      ]);

      const normalizedAccounts = ensureSeededAccounts(accounts);

      const seededRestaurants = restaurants.length > 0 ? restaurants : fallback.restaurants;
      const seededCatalog = sanitizeFoodCatalog(menuItems);
      const seededAddresses = addresses.length > 0 ? addresses : fallback.addresses;
      const seededOrders =
        orders.length > 0 ? orders.map(normalizeOrderFields) : fallback.orders;
      const mergedPlatformSettings = {
        ...DEFAULT_PLATFORM_SETTINGS,
        ...(appStateDoc?.platformSettings || {}),
      };

      memoryState = {
        walletBalance:
          typeof appStateDoc?.walletBalance === 'number'
            ? appStateDoc.walletBalance
            : fallback.walletBalance,
        walletTransactions: Array.isArray(appStateDoc?.walletTransactions)
          ? appStateDoc.walletTransactions
          : fallback.walletTransactions,
        restaurants: seededRestaurants,
        catalog: seededCatalog,
        addresses: seededAddresses,
        orders: seededOrders,
        notifications: Array.isArray(notifications) ? notifications : [],
        accounts: normalizedAccounts,
        zones: Array.isArray(appStateDoc?.zones) && appStateDoc.zones.length > 0 ? appStateDoc.zones : DEFAULT_ZONES,
        categories:
          Array.isArray(appStateDoc?.categories) && appStateDoc.categories.length > 0
            ? appStateDoc.categories
            : DEFAULT_CATEGORIES,
        platformSettings: mergedPlatformSettings,
        restaurantSettings: {
          ...DEFAULT_RESTAURANT_SETTINGS,
          ...(appStateDoc?.restaurantSettings || {}),
          commissionPercent: mergedPlatformSettings.commissionPercent,
        },
        restaurantWithdrawals: Array.isArray(appStateDoc?.restaurantWithdrawals)
          ? appStateDoc.restaurantWithdrawals
          : [],
        deliverySettings: {
          ...DEFAULT_DELIVERY_SETTINGS,
          ...(appStateDoc?.deliverySettings || {}),
        },
        deliveryTransactions: Array.isArray(appStateDoc?.deliveryTransactions)
          ? appStateDoc.deliveryTransactions
          : fallback.deliveryTransactions,
      };

      // Seed / sync MongoDB collections cleanly on startup
      await persistStateToMongo(memoryState);
      writeLocalSnapshot(memoryState);

      console.log(
        `[MongoDB] Connected to '${mongoDb.databaseName}' — seeded ${memoryState.catalog.length} food items, ${memoryState.restaurants.length} restaurants, ${memoryState.accounts.length} accounts (no OTP), ${memoryState.orders.length} orders.`
      );
      return;
    } catch (err) {
      mongoConnected = false;
      console.error('[MongoDB] Connection failed, falling back to local JSON store:', err?.message);
    }
  }

  ensureDb();
  memoryState = readDbFromFile();
  writeLocalSnapshot(memoryState);
}

function readDbFromFile() {
  ensureDb();
  const raw = fs.readFileSync(ENV.DATA_FILE, 'utf-8');
  const parsed = JSON.parse(raw);
  return {
    walletBalance:
      typeof parsed.walletBalance === 'number'
        ? parsed.walletBalance
        : ENV.DEFAULT_WALLET_BALANCE,
    walletTransactions: Array.isArray(parsed.walletTransactions)
      ? parsed.walletTransactions
      : [],
    restaurants: Array.isArray(parsed.restaurants) ? parsed.restaurants : [],
    catalog: sanitizeFoodCatalog(parsed.catalog),
    addresses: Array.isArray(parsed.addresses) ? parsed.addresses : [],
    orders: Array.isArray(parsed.orders) ? parsed.orders.map(normalizeOrderFields) : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    accounts: ensureSeededAccounts(parsed.accounts),
    zones: Array.isArray(parsed.zones) && parsed.zones.length > 0 ? parsed.zones : DEFAULT_ZONES,
    categories:
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories
        : DEFAULT_CATEGORIES,
    platformSettings: {
      ...DEFAULT_PLATFORM_SETTINGS,
      ...(parsed.platformSettings || {}),
    },
    restaurantSettings: {
      ...DEFAULT_RESTAURANT_SETTINGS,
      ...(parsed.restaurantSettings || {}),
      commissionPercent:
        parsed.platformSettings?.commissionPercent ??
        parsed.restaurantSettings?.commissionPercent ??
        DEFAULT_PLATFORM_SETTINGS.commissionPercent,
    },
    restaurantWithdrawals: Array.isArray(parsed.restaurantWithdrawals)
      ? parsed.restaurantWithdrawals
      : [],
    deliverySettings: {
      ...DEFAULT_DELIVERY_SETTINGS,
      ...(parsed.deliverySettings || {}),
    },
    deliveryTransactions: Array.isArray(parsed.deliveryTransactions)
      ? parsed.deliveryTransactions
      : [...DEFAULT_DELIVERY_TRANSACTIONS],
  };
}

export function ensureDb() {
  const dir = path.dirname(ENV.DATA_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(ENV.DATA_FILE)) {
    fs.writeFileSync(ENV.DATA_FILE, JSON.stringify(buildInitialState(), null, 2));
  }
}

export function readDb() {
  if (memoryState) return memoryState;
  memoryState = readDbFromFile();
  return memoryState;
}

export function writeDb(data) {
  memoryState = data;
  writeLocalSnapshot(data);
  if (mongoConnected && mongoDb) {
    syncQueue = syncQueue
      .then(() => persistStateToMongo(data))
      .catch((err) => {
        console.error('[MongoDB] Sync error:', err?.message);
      });
  }
}

export function getMongoStatus() {
  const state = readDb();
  return {
    mongoConnected,
    database: mongoDb ? mongoDb.databaseName : 'local-json',
    counts: {
      catalog: state.catalog.length,
      restaurants: state.restaurants.length,
      accounts: state.accounts.length,
      orders: state.orders.length,
      addresses: state.addresses.length,
    },
  };
}

export async function createOrderNotification(db, eventType, order) {
  const aiContent = await generateAiOrderNotification({ eventType, order });
  const notification = {
    id: `NTF-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    orderId: order.id,
    eventType,
    title: aiContent.title,
    spokenMessage: aiContent.spokenMessage,
    aiProvider: aiContent.aiProvider,
    createdAt: new Date().toISOString(),
    read: false,
  };
  db.notifications = [notification, ...db.notifications].slice(0, 40);
  return notification;
}
