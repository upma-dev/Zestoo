import { API_BASE_URL, ENV_CONFIG } from '../config/env';
import {
  AdminDashboardData,
  AiNotification,
  AppRole,
  AuthSession,
  CartEntry,
  CatalogItem,
  DeliverySettings,
  DeliveryTransaction,
  DeliveryWalletSummary,
  OrderRecord,
  ParsedVoiceOrder,
  PartnerAction,
  PaymentMethod,
  PlatformSettings,
  RestaurantFinanceSummary,
  RestaurantSettings,
  RestaurantWithdrawal,
  SavedAddress,
  WalletTransaction,
} from '../types';
import { parseVoiceOrder } from '../modules/Food/utils/voiceParser';

export { API_BASE_URL, ENV_CONFIG };

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(id);
  }
}

export async function registerAccountViaApi(payload: {
  role: AppRole;
  name: string;
  phone?: string;
  password: string;
  email?: string;
  storeName?: string;
  cuisine?: string;
  address?: string;
  vehicleType?: string;
  vehicleNumber?: string;
  city?: string;
}): Promise<{ session?: AuthSession; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as AuthSession & { error?: string };
    if (!res.ok) return { error: data.error || 'Registration failed' };
    return { session: { account: data.account, token: data.token } };
  } catch {
    return { error: 'Cannot reach backend server. Make sure Backend is running.' };
  }
}

export async function loginAccountViaApi(payload: {
  role: AppRole;
  phone?: string;
  email?: string;
  password: string;
}): Promise<{ session?: AuthSession; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as AuthSession & { error?: string };
    if (!res.ok) return { error: data.error || 'Login failed' };
    return { session: { account: data.account, token: data.token } };
  } catch {
    return { error: 'Cannot reach backend server. Make sure Backend is running.' };
  }
}

export async function checkBackendHealth(): Promise<{ ok: boolean; geminiConfigured: boolean }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/health`, {}, 2500);
    if (!res.ok) return { ok: false, geminiConfigured: false };
    const data = (await res.json()) as { ok?: boolean; geminiConfigured?: boolean };
    return {
      ok: Boolean(data.ok),
      geminiConfigured: Boolean(data.geminiConfigured),
    };
  } catch {
    return { ok: false, geminiConfigured: false };
  }
}

// ---------- USER APP APIs ----------

export async function fetchPublicFoodConfigFromApi(): Promise<{
  settings?: Partial<PlatformSettings>;
  restaurantOnline?: boolean;
} | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/user/config`);
    if (!res.ok) return null;
    return (await res.json()) as {
      settings?: Partial<PlatformSettings>;
      restaurantOnline?: boolean;
    };
  } catch {
    return null;
  }
}

export async function fetchCatalogFromApi(): Promise<CatalogItem[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/user/catalog`);
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: CatalogItem[] };
    return Array.isArray(data.items) ? data.items : null;
  } catch {
    return null;
  }
}

export async function fetchCatalogItemFromApi(id: string): Promise<CatalogItem | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/user/catalog/${encodeURIComponent(id)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { item?: CatalogItem };
    return data.item || null;
  } catch {
    return null;
  }
}

export async function fetchAddressesFromApi(): Promise<SavedAddress[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/user/addresses`);
    if (!res.ok) return null;
    const data = (await res.json()) as { addresses?: SavedAddress[] };
    return Array.isArray(data.addresses) ? data.addresses : null;
  } catch {
    return null;
  }
}

export async function addAddressViaApi(payload: {
  label: string;
  detail: string;
  landmark?: string;
}): Promise<{ addresses?: SavedAddress[]; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/user/addresses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { addresses?: SavedAddress[]; error?: string };
    if (!res.ok) return { error: data.error || 'Could not save address' };
    return { addresses: data.addresses };
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function deleteAddressViaApi(id: string): Promise<SavedAddress[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/user/addresses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { addresses?: SavedAddress[] };
    return Array.isArray(data.addresses) ? data.addresses : null;
  } catch {
    return null;
  }
}

export async function fetchWalletFromApi(): Promise<number | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/user/wallet`);
    if (!res.ok) return null;
    const data = (await res.json()) as { balance?: number };
    return typeof data.balance === 'number' ? data.balance : null;
  } catch {
    return null;
  }
}

export async function fetchWalletDetailsFromApi(): Promise<{
  balance: number;
  transactions: WalletTransaction[];
} | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/user/wallet`);
    if (!res.ok) return null;
    const data = (await res.json()) as { balance?: number; transactions?: WalletTransaction[] };
    return {
      balance: typeof data.balance === 'number' ? data.balance : 0,
      transactions: Array.isArray(data.transactions) ? data.transactions : [],
    };
  } catch {
    return null;
  }
}

export async function topUpWalletViaApi(amount: number): Promise<number | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/user/wallet/topup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { balance?: number };
    return typeof data.balance === 'number' ? data.balance : null;
  } catch {
    return null;
  }
}

export async function fetchOrdersFromApi(): Promise<OrderRecord[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/orders`);
    if (!res.ok) return null;
    const data = (await res.json()) as { orders?: OrderRecord[] };
    return Array.isArray(data.orders) ? data.orders : null;
  } catch {
    return null;
  }
}

export async function fetchOrderByIdFromApi(id: string): Promise<OrderRecord | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/orders/${encodeURIComponent(id)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { order?: OrderRecord };
    return data.order || null;
  } catch {
    return null;
  }
}

export async function createOrderViaApi(payload: {
  items: CartEntry[];
  address: SavedAddress;
  paymentMethod: PaymentMethod;
  orderedVia: 'voice' | 'manual';
  voiceTranscript?: string;
  customerName?: string;
  customerPhone?: string;
  note?: string;
  sendCutlery?: boolean;
}): Promise<{
  order: OrderRecord;
  walletBalance: number;
  notification?: AiNotification;
} | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      order: OrderRecord;
      walletBalance: number;
      notification?: AiNotification;
    };
  } catch {
    return null;
  }
}

export async function cancelOrderViaApi(
  orderId: string,
  reason = 'Cancelled by user'
): Promise<{
  order: OrderRecord;
  walletBalance: number;
  notification?: AiNotification;
} | null> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/orders/${encodeURIComponent(orderId)}/cancel`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as {
      order: OrderRecord;
      walletBalance: number;
      notification?: AiNotification;
    };
  } catch {
    return null;
  }
}

export async function sendPartnerOrderAction(
  orderId: string,
  action: PartnerAction,
  options?: {
    captainName?: string;
    captainVehicle?: string;
    prepTime?: number;
    reason?: string;
    extraMinutes?: number;
  }
): Promise<{
  order: OrderRecord;
  notification?: AiNotification;
  walletBalance?: number;
  deliverySettings?: DeliverySettings;
} | null> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/orders/${encodeURIComponent(orderId)}/action`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...(options || {}) }),
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as {
      order: OrderRecord;
      notification?: AiNotification;
      walletBalance?: number;
      deliverySettings?: DeliverySettings;
    };
  } catch {
    return null;
  }
}

export async function fetchNotificationsFromApi(): Promise<AiNotification[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/user/notifications`);
    if (!res.ok) return null;
    const data = (await res.json()) as { notifications?: AiNotification[] };
    return Array.isArray(data.notifications) ? data.notifications : null;
  } catch {
    return null;
  }
}

export async function markNotificationsReadViaApi(): Promise<void> {
  try {
    await fetchWithTimeout(`${API_BASE_URL}/food/user/notifications/read`, { method: 'POST' });
  } catch {
    // Ignore
  }
}

// ---------- RESTAURANT PARTNER APIs ----------

export async function fetchRestaurantStatusFromApi(): Promise<RestaurantSettings | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/restaurant/status`);
    if (!res.ok) return null;
    const data = (await res.json()) as { settings?: RestaurantSettings };
    return data.settings || null;
  } catch {
    return null;
  }
}

export async function updateRestaurantStatusViaApi(
  patch: Partial<RestaurantSettings>
): Promise<RestaurantSettings | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/restaurant/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { settings?: RestaurantSettings };
    return data.settings || null;
  } catch {
    return null;
  }
}

export async function fetchRestaurantMenuFromApi(): Promise<CatalogItem[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/restaurant/menu`);
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: CatalogItem[] };
    return Array.isArray(data.items) ? data.items : null;
  } catch {
    return null;
  }
}

export async function addRestaurantMenuItemViaApi(payload: {
  name: string;
  price: number;
  category: string;
  storeName: string;
  cuisineTag: string;
  description: string;
  veg: boolean;
  eta: string;
}): Promise<CatalogItem[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/restaurant/menu`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: CatalogItem[] };
    return Array.isArray(data.items) ? data.items : null;
  } catch {
    return null;
  }
}

export async function updateRestaurantMenuItemViaApi(
  itemId: string,
  patch: Partial<Pick<CatalogItem, 'isAvailable' | 'bestseller' | 'price' | 'name'>>
): Promise<CatalogItem[] | null> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/restaurant/menu/${encodeURIComponent(itemId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: CatalogItem[] };
    return Array.isArray(data.items) ? data.items : null;
  } catch {
    return null;
  }
}

export async function fetchRestaurantFinanceFromApi(): Promise<RestaurantFinanceSummary | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/restaurant/finance`);
    if (!res.ok) return null;
    return (await res.json()) as RestaurantFinanceSummary;
  } catch {
    return null;
  }
}

export async function requestRestaurantWithdrawViaApi(
  amount: number
): Promise<{ withdrawals?: RestaurantWithdrawal[]; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/restaurant/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    });
    const data = (await res.json()) as { withdrawals?: RestaurantWithdrawal[]; error?: string };
    if (!res.ok) return { error: data.error || 'Withdrawal failed' };
    return { withdrawals: data.withdrawals };
  } catch {
    return { error: 'Backend unreachable' };
  }
}

// ---------- DELIVERY BOY APIs ----------

export async function fetchDeliveryStatusFromApi(): Promise<DeliverySettings | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/delivery/status`);
    if (!res.ok) return null;
    const data = (await res.json()) as { settings?: DeliverySettings };
    return data.settings || null;
  } catch {
    return null;
  }
}

export async function updateDeliveryStatusViaApi(isOnline: boolean): Promise<DeliverySettings | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/delivery/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isOnline }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { settings?: DeliverySettings };
    return data.settings || null;
  } catch {
    return null;
  }
}

export async function fetchDeliveryWalletFromApi(): Promise<{
  wallet: DeliveryWalletSummary;
  transactions: DeliveryTransaction[];
} | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/delivery/wallet`);
    if (!res.ok) return null;
    return (await res.json()) as {
      wallet: DeliveryWalletSummary;
      transactions: DeliveryTransaction[];
    };
  } catch {
    return null;
  }
}

export async function depositDeliveryCashViaApi(amount: number): Promise<{
  wallet?: DeliveryWalletSummary;
  transactions?: DeliveryTransaction[];
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/delivery/deposit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    });
    const data = (await res.json()) as {
      wallet?: DeliveryWalletSummary;
      transactions?: DeliveryTransaction[];
      error?: string;
    };
    if (!res.ok) return { error: data.error || 'Deposit failed' };
    return { wallet: data.wallet, transactions: data.transactions };
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function withdrawDeliveryPocketViaApi(amount: number): Promise<{
  wallet?: DeliveryWalletSummary;
  transactions?: DeliveryTransaction[];
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/delivery/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    });
    const data = (await res.json()) as {
      wallet?: DeliveryWalletSummary;
      transactions?: DeliveryTransaction[];
      error?: string;
    };
    if (!res.ok) return { error: data.error || 'Payout failed' };
    return { wallet: data.wallet, transactions: data.transactions };
  } catch {
    return { error: 'Backend unreachable' };
  }
}

// ---------- REALTIME SSE & VOICE APIs ----------

export function subscribeToOrderEvents(handlers: {
  onOrderUpdate: (payload: {
    order: OrderRecord;
    notification?: AiNotification;
    walletBalance?: number;
  }) => void;
  onMenuUpdate?: (items: CatalogItem[]) => void;
  onRestaurantStatus?: (settings: RestaurantSettings) => void;
  onDeliveryStatus?: (settings: DeliverySettings) => void;
  onAdminUpdate?: (payload: Record<string, unknown>) => void;
}): () => void {
  if (typeof window === 'undefined' || !('EventSource' in window)) {
    return () => {};
  }

  const es = new EventSource(`${API_BASE_URL}/events`);
  es.addEventListener('order_update', (ev) => {
    try {
      const data = JSON.parse((ev as MessageEvent).data) as {
        order: OrderRecord;
        notification?: AiNotification;
        walletBalance?: number;
      };
      handlers.onOrderUpdate(data);
    } catch {
      // Ignore
    }
  });
  es.addEventListener('menu_update', (ev) => {
    try {
      const data = JSON.parse((ev as MessageEvent).data) as { items?: CatalogItem[] };
      if (Array.isArray(data.items)) handlers.onMenuUpdate?.(data.items);
    } catch {
      // Ignore
    }
  });
  es.addEventListener('restaurant_status', (ev) => {
    try {
      const data = JSON.parse((ev as MessageEvent).data) as { settings?: RestaurantSettings };
      if (data.settings) handlers.onRestaurantStatus?.(data.settings);
    } catch {
      // Ignore
    }
  });
  es.addEventListener('delivery_status', (ev) => {
    try {
      const data = JSON.parse((ev as MessageEvent).data) as { settings?: DeliverySettings };
      if (data.settings) handlers.onDeliveryStatus?.(data.settings);
    } catch {
      // Ignore
    }
  });
  es.addEventListener('admin_update', (ev) => {
    try {
      const data = JSON.parse((ev as MessageEvent).data) as Record<string, unknown>;
      handlers.onAdminUpdate?.(data);
    } catch {
      // Ignore
    }
  });

  return () => {
    es.close();
  };
}

// ---------- FOOD ADMIN PANEL APIs ----------

export async function fetchAdminDashboardFromApi(
  range: 'today' | '7d' | 'all' = 'all'
): Promise<AdminDashboardData | null> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/admin/dashboard?range=${encodeURIComponent(range)}`
    );
    if (!res.ok) return null;
    return (await res.json()) as AdminDashboardData;
  } catch {
    return null;
  }
}

export async function updateAdminPlatformSettingsViaApi(
  patch: Partial<PlatformSettings> & {
    targetOrders?: number;
    targetBonus?: number;
    totalCashLimit?: number;
    deliveryOnline?: boolean;
  }
): Promise<{ settings?: PlatformSettings; dashboard?: AdminDashboardData; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/admin/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as {
      settings?: PlatformSettings;
      dashboard?: AdminDashboardData;
      error?: string;
    };
    if (!res.ok) return { error: data.error || 'Failed to save platform settings' };
    return data;
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminOverrideOrderViaApi(
  orderId: string,
  payload: {
    action:
      | 'accept'
      | 'ready'
      | 'pickup'
      | 'arriving'
      | 'delivered'
      | 'cancel'
      | 'reassign_captain';
    captainName?: string;
    captainPhone?: string;
    captainVehicle?: string;
    prepTime?: number;
    reason?: string;
  }
): Promise<{ order?: OrderRecord; error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/admin/orders/${encodeURIComponent(orderId)}/override`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as { order?: OrderRecord; error?: string };
    if (!res.ok) return { error: data.error || 'Order override failed' };
    return data;
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminAddRestaurantViaApi(
  payload: Record<string, unknown>
): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/admin/restaurants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Failed to add restaurant' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminUpdateRestaurantViaApi(
  id: string,
  patch: Record<string, unknown>
): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/admin/restaurants/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }
    );
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Failed to update restaurant' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminDeleteRestaurantViaApi(id: string): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/admin/restaurants/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Failed to delete restaurant' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminFetchMenuViaApi(): Promise<CatalogItem[] | null> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/admin/menu`);
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: CatalogItem[] };
    return Array.isArray(data.items) ? data.items : null;
  } catch {
    return null;
  }
}

export async function adminAddMenuItemViaApi(payload: {
  name: string;
  price: number;
  originalPrice?: number;
  category: 'food' | 'grocery';
  storeName: string;
  cuisineTag: string;
  offerTag?: string;
  description: string;
  veg: boolean;
  bestseller?: boolean;
  eta?: string;
  image?: string;
}): Promise<{ items?: CatalogItem[]; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/admin/menu`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { items?: CatalogItem[]; error?: string };
    if (!res.ok) return { error: data.error || 'Failed to add menu item' };
    return { items: data.items };
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminUpdateMenuItemViaApi(
  id: string,
  patch: Partial<
    Pick<
      CatalogItem,
      | 'isAvailable'
      | 'bestseller'
      | 'veg'
      | 'price'
      | 'originalPrice'
      | 'name'
      | 'storeName'
      | 'category'
      | 'cuisineTag'
      | 'offerTag'
      | 'description'
      | 'eta'
      | 'unit'
      | 'image'
    >
  >
): Promise<{ items?: CatalogItem[]; error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/admin/menu/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }
    );
    const data = (await res.json()) as { items?: CatalogItem[]; error?: string };
    if (!res.ok) return { error: data.error || 'Failed to update menu item' };
    return { items: data.items };
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminDeleteMenuItemViaApi(
  id: string
): Promise<{ items?: CatalogItem[]; error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/admin/menu/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    const data = (await res.json()) as { items?: CatalogItem[]; error?: string };
    if (!res.ok) return { error: data.error || 'Failed to delete item' };
    return { items: data.items };
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminUpdateWithdrawalViaApi(
  id: string,
  status: 'approved' | 'rejected' | 'pending'
): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/admin/withdrawals/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      }
    );
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Failed to update withdrawal' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminAdjustWalletViaApi(
  amount: number,
  note: string
): Promise<{ balance?: number; error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/admin/wallet/adjust`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, note }),
    });
    const data = (await res.json()) as { balance?: number; error?: string };
    if (!res.ok) return { error: data.error || 'Wallet adjustment failed' };
    return { balance: data.balance };
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminAwardDeliveryBonusViaApi(
  amount: number,
  title: string
): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/admin/delivery/bonus`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, title }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Bonus failed' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminSettleDeliveryCodViaApi(
  amount?: number
): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/admin/delivery/settle-cod`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(amount !== undefined ? { amount } : {}),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'COD settlement failed' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminAddCaptainViaApi(payload: {
  name: string;
  phone: string;
  vehicleType?: string;
  vehicleNumber?: string;
  city?: string;
}): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/admin/captains`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Failed to add delivery partner' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminAddZoneViaApi(payload: {
  name: string;
  city?: string;
  country?: string;
  unit?: string;
  radiusKm?: number;
  extraFee?: number;
  coordinates?: { latitude: number; longitude: number }[];
}): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/admin/zones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Failed to create zone' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminUpdateZoneViaApi(
  id: string,
  patch: Record<string, unknown>
): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/admin/zones/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }
    );
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Failed to update zone' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminDeleteZoneViaApi(id: string): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/admin/zones/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Failed to delete zone' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminAddCategoryViaApi(payload: {
  name: string;
  slug: 'food' | 'grocery';
  foodTypeScope?: 'Both' | 'Veg' | 'Non-Veg';
}): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/admin/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Failed to add category' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminUpdateCategoryViaApi(
  id: string,
  patch: Record<string, unknown>
): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/admin/categories/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }
    );
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Failed to update category' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function adminDeleteCategoryViaApi(id: string): Promise<{ error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/admin/categories/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { error: data.error || 'Failed to delete category' };
    return {};
  } catch {
    return { error: 'Backend unreachable' };
  }
}

export async function parseVoiceOrderViaApi(
  transcript: string,
  autoOrderMode: boolean,
  context?: {
    pendingItems?: CartEntry[];
    selectedAddress?: SavedAddress;
    paymentMethod?: PaymentMethod;
  }
): Promise<ParsedVoiceOrder> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/food/orders/voice-parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript, autoOrderMode, context }),
    });
    if (res.ok) {
      return (await res.json()) as ParsedVoiceOrder;
    }
  } catch {
    // Graceful local fallback
  }
  return parseVoiceOrder(transcript, autoOrderMode);
}

export async function transcribeVoiceAudioViaApi(
  audioBase64: string,
  mimeType = 'audio/webm',
  mode: 'order' | 'confirm' = 'order'
): Promise<{ transcript: string; needsApiKey?: boolean; provider?: string; error?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/food/orders/voice-transcribe`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64, mimeType, mode }),
      },
      25000
    );
    if (res.ok) {
      return (await res.json()) as {
        transcript: string;
        needsApiKey?: boolean;
        provider?: string;
        error?: string;
      };
    }
  } catch {
    // Ignore
  }
  return {
    transcript: '',
    error: 'Could not reach backend transcription service.',
  };
}
