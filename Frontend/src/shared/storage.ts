import {
  AppRole,
  AuthSession,
  CartEntry,
  OrderRecord,
  PaymentMethod,
  SavedAddress,
} from '../types';

const FALLBACK_EMPTY_ADDRESS: SavedAddress = {
  id: '',
  label: 'Select Address',
  detail: 'Add or select a delivery address',
  landmark: '',
};

const STORAGE_KEYS = {
  CART: 'eqosy_cart_v1',
  ORDERS: 'eqosy_orders_v1',
  WALLET: 'eqosy_wallet_v1',
  ADDRESS: 'eqosy_address_v1',
  PAYMENT: 'eqosy_payment_v1',
  AUTH_PREFIX: 'eqosy_auth_v1_',
};

export function loadAuthSession(role: AppRole): AuthSession | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEYS.AUTH_PREFIX}${role}`);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(role: AppRole, session: AuthSession): void {
  try {
    localStorage.setItem(`${STORAGE_KEYS.AUTH_PREFIX}${role}`, JSON.stringify(session));
  } catch {
    // Ignore
  }
}

export function clearAuthSession(role: AppRole): void {
  try {
    localStorage.removeItem(`${STORAGE_KEYS.AUTH_PREFIX}${role}`);
  } catch {
    // Ignore
  }
}

export function loadCart(): CartEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CART);
    return raw ? (JSON.parse(raw) as CartEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveCart(cart: CartEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cart));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadOrders(): OrderRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ORDERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OrderRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOrders(orders: OrderRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadWalletBalance(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.WALLET);
    return raw ? Number(raw) : 2500;
  } catch {
    return 2500;
  }
}

export function saveWalletBalance(amount: number): void {
  try {
    localStorage.setItem(STORAGE_KEYS.WALLET, String(amount));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSelectedAddress(): SavedAddress {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ADDRESS);
    return raw ? (JSON.parse(raw) as SavedAddress) : FALLBACK_EMPTY_ADDRESS;
  } catch {
    return FALLBACK_EMPTY_ADDRESS;
  }
}

export function saveSelectedAddress(addr: SavedAddress): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ADDRESS, JSON.stringify(addr));
  } catch {
    // Ignore
  }
}

export function loadPaymentMethod(): PaymentMethod {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PAYMENT) as PaymentMethod | null;
    if (!raw || raw === 'Eqosy Wallet') return 'Zestoo Wallet';
    return raw;
  } catch {
    return 'Zestoo Wallet';
  }
}

export function savePaymentMethod(method: PaymentMethod): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PAYMENT, method);
  } catch {
    // Ignore
  }
}
