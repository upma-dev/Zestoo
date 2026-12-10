export type AppRole = 'user' | 'restaurant' | 'delivery' | 'admin';

export interface AuthAccount {
  id: string;
  role: AppRole;
  name: string;
  phone: string;
  email?: string;
  storeName?: string;
  cuisine?: string;
  address?: string;
  vehicleType?: string;
  vehicleNumber?: string;
  city?: string;
}

export interface AuthSession {
  account: AuthAccount;
  token: string;
}

export type ServiceCategory = 'all' | 'food' | 'grocery';

export type OrderStage =
  | 'confirmed'
  | 'preparing'
  | 'captain_assigned'
  | 'on_the_way'
  | 'delivered'
  | 'cancelled';

export type RestaurantStatus = 'pending' | 'accepted' | 'ready' | 'rejected';

export type DeliveryStatus =
  | 'waiting'
  | 'assigned'
  | 'out_for_delivery'
  | 'arriving'
  | 'delivered'
  | 'cancelled';

export type PartnerAction =
  | 'restaurant_accept'
  | 'restaurant_ready'
  | 'restaurant_reject'
  | 'restaurant_more_time'
  | 'captain_pickup'
  | 'captain_arriving'
  | 'captain_delivered';

export type PaymentMethod = 'Zestoo Wallet' | 'Eqosy Wallet' | 'UPI Instant' | 'Cash on Delivery';

export interface CatalogItem {
  id: string;
  name: string;
  hindiName: string;
  aliases: string[];
  category: Exclude<ServiceCategory, 'all'>;
  storeName: string;
  cuisineTag: string;
  offerTag: string;
  distance: string;
  price: number;
  originalPrice?: number;
  unit: string;
  eta: string;
  rating: number;
  veg: boolean;
  bestseller?: boolean;
  isAvailable?: boolean;
  description: string;
  image: string;
}

export interface CartEntry {
  item: CatalogItem;
  quantity: number;
}

export interface SavedAddress {
  id: string;
  label: string;
  detail: string;
  landmark?: string;
}

export interface OrderRecord {
  id: string;
  createdAt: string;
  items: CartEntry[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  address: SavedAddress;
  paymentMethod: PaymentMethod;
  stage: OrderStage;
  restaurantStatus?: RestaurantStatus;
  deliveryStatus?: DeliveryStatus;
  etaMinutes: number;
  orderedVia: 'voice' | 'manual';
  voiceTranscript?: string;
  customerName?: string;
  customerPhone?: string;
  note?: string;
  sendCutlery?: boolean;
  cancelReason?: string;
  captainName: string;
  captainPhone: string;
  captainVehicle: string;
}

export interface AiNotification {
  id: string;
  orderId: string;
  eventType: string;
  title: string;
  spokenMessage: string;
  aiProvider: 'gemini' | 'eqosy-ai' | 'zestoo-ai';
  createdAt: string;
  read: boolean;
}

export interface WalletTransaction {
  id: string;
  type: 'credit' | 'debit';
  amount: number;
  description: string;
  createdAt: string;
}

export interface RestaurantSettings {
  isOnline: boolean;
  codEnabled: boolean;
  defaultPrepTime: number;
  openingTime: string;
  closingTime: string;
  commissionPercent: number;
}

export interface RestaurantWithdrawal {
  id: string;
  amount: number;
  status: 'approved' | 'pending' | 'rejected';
  createdAt: string;
  processedAt?: string;
  bankNote?: string;
}

export interface RestaurantFinanceSummary {
  commissionRate: string;
  grossEarnings: number;
  totalCommission: number;
  netEarnings: number;
  totalWithdrawn: number;
  availableToWithdraw: number;
  totalOrders: number;
  withdrawals: RestaurantWithdrawal[];
  orders: {
    id: string;
    createdAt: string;
    itemsCount: number;
    itemsLabel: string;
    paymentMethod: string;
    stage: OrderStage;
    gross: number;
    commission: number;
    payout: number;
  }[];
}

export interface DeliverySettings {
  isOnline: boolean;
  pocketBalance: number;
  cashInHand: number;
  totalCashLimit: number;
  lastPayoutAmount: number;
  lastPayoutDate: string;
  targetOrders: number;
  targetBonus: number;
}

export interface DeliveryWalletSummary extends DeliverySettings {
  availableCashLimit: number;
  weeklyEarnings: number;
  completedCount: number;
}

export interface DeliveryTransaction {
  id: string;
  type: 'earning' | 'bonus' | 'deposit' | 'payout';
  title: string;
  amount: number;
  createdAt: string;
  status: string;
}

export interface ParsedVoiceOrder {
  rawTranscript: string;
  intent:
    | 'order'
    | 'add_only'
    | 'clear_cart'
    | 'greeting'
    | 'status'
    | 'menu'
    | 'qa'
    | 'stop'
    | 'unknown'
    | 'unavailable';
  matchedItems: CartEntry[];
  unmatchedTokens: string[];
  unavailableReasons?: string[];
  subtotal?: number;
  deliveryFee?: number;
  totalPayable?: number;
  etaMinutes?: number;
  storeNames?: string[];
  spokenSummary: string;
  destinationHint?: string;
}

export interface PlatformSettings {
  commissionPercent: number;
  deliveryFee: number;
  freeDeliveryMinAmount: number;
  riderPayPercent: number;
  riderMinPay: number;
  taxPercent: number;
  autoAssignCaptain: boolean;
  maintenanceMode: boolean;
  promoTag?: string;
  heroHeadline?: string;
}

export interface ZoneCoordinate {
  latitude: number;
  longitude: number;
}

export interface AdminZone {
  id: string;
  name: string;
  city: string;
  country?: string;
  unit?: string;
  radiusKm: number;
  extraFee: number;
  isActive: boolean;
  coordinates?: ZoneCoordinate[];
}

export interface AdminCategory {
  id: string;
  slug: 'food' | 'grocery';
  name: string;
  foodTypeScope?: 'Both' | 'Veg' | 'Non-Veg';
  isActive: boolean;
}

export interface AdminStoreSummary {
  id: string;
  name: string;
  ownerName?: string;
  ownerEmail?: string;
  phone?: string;
  primaryContactNumber?: string;
  cuisine: string;
  address: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  landmark?: string;
  latitude?: number;
  longitude?: number;
  zoneId?: string;
  pureVegRestaurant?: boolean;
  pricingAttributes?: string[];
  openingTime?: string;
  closingTime?: string;
  openDays?: string[];
  profileImage?: string;
  panNumber?: string;
  nameOnPan?: string;
  gstRegistered?: boolean;
  gstNumber?: string;
  gstLegalName?: string;
  gstAddress?: string;
  fssaiNumber?: string;
  fssaiExpiry?: string;
  accountNumber?: string;
  ifscCode?: string;
  accountType?: string;
  accountHolderName?: string;
  rating: number;
  eta: string;
  isOnline: boolean;
  codEnabled: boolean;
  ordersCount: number;
  grossSales: number;
  commissionEarned: number;
  netPayout: number;
}

export interface AdminCaptainSummary {
  name: string;
  phone: string;
  vehicle: string;
  activeTrips: number;
  deliveredTrips: number;
  totalEarnings: number;
  codCollected: number;
}

export interface AdminLedgerRow {
  id: string;
  createdAt: string;
  customerName: string;
  storeName: string;
  itemsLabel: string;
  paymentMethod: string;
  orderedVia: 'voice' | 'manual';
  stage: OrderStage;
  subtotal: number;
  deliveryFee: number;
  total: number;
  commission: number;
  riderPayout: number;
  restaurantPayout: number;
  netMargin: number;
}

export interface AdminDashboardData {
  range: 'today' | '7d' | 'all';
  updatedAt: string;
  settings: PlatformSettings;
  kpis: {
    totalOrders: number;
    deliveredOrders: number;
    activeOrders: number;
    cancelledOrders: number;
    grossGmv: number;
    foodSubtotal: number;
    deliveredRevenue: number;
    platformCommission: number;
    deliveryFeeCollected: number;
    riderPayouts: number;
    restaurantNetPayable: number;
    netPlatformEarnings: number;
    avgOrderValue: number;
    voiceOrdersCount: number;
    manualOrdersCount: number;
    todayOrders: number;
    todayGmv: number;
    todayCommission: number;
    todayNet: number;
    userWalletBalance: number;
    deliveryPocketBalance: number;
    deliveryCashInHand: number;
    deliveryOnline: boolean;
  };
  counts: {
    restaurants: number;
    onlineRestaurants: number;
    menuItems: number;
    availableMenuItems: number;
    captains: number;
    customers: number;
    pendingWithdrawals: number;
    totalWithdrawals: number;
    unreadNotifications: number;
  };
  pipeline: {
    pending: number;
    preparing: number;
    ready: number;
    onTheWay: number;
    delivered: number;
    cancelled: number;
  };
  paymentBreakdown: {
    wallet: { count: number; amount: number };
    upi: { count: number; amount: number };
    cod: { count: number; amount: number };
  };
  dailySeries: {
    label: string;
    date: string;
    orders: number;
    gmv: number;
    earning: number;
  }[];
  stores: AdminStoreSummary[];
  captains: AdminCaptainSummary[];
  zones: AdminZone[];
  categories: AdminCategory[];
  ledger: AdminLedgerRow[];
  withdrawals: RestaurantWithdrawal[];
  deliverySettings: DeliverySettings;
  deliveryTransactions: DeliveryTransaction[];
  walletTransactions: WalletTransaction[];
  accounts: AuthAccount[];
}
