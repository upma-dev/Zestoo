export type AppRole = 'user' | 'restaurant' | 'delivery';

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
