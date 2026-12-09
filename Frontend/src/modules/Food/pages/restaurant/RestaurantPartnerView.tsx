import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  Compass,
  FileText,
  LifeBuoy,
  MapPin,
  Mic,
  Minus,
  Package,
  Phone,
  Plus,
  Printer,
  Search,
  Star,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import {
  AiNotification,
  AuthAccount,
  CatalogItem,
  OrderRecord,
  PartnerAction,
  RestaurantSettings,
} from '../../../../types';
import {
  fetchRestaurantStatusFromApi,
  updateRestaurantStatusViaApi,
} from '../../../../services/api';
import { playOrderChime, speakAnnouncement } from '../../../../services/speechAndSound';
import {
  RestaurantExploreTab,
  RestaurantFinanceTab,
  RestaurantInventoryTab,
} from './RestaurantPartnerTabs';

type RestaurantSubRoute = 'orders' | 'inventory' | 'payouts' | 'explore' | 'notifications';

interface RestaurantPartnerViewProps {
  account: AuthAccount;
  orders: OrderRecord[];
  notifications: AiNotification[];
  busyOrderId: string | null;
  subRoute: RestaurantSubRoute;
  onNavigateSubRoute: (tab: RestaurantSubRoute) => void;
  onAction: (
    orderId: string,
    action: PartnerAction,
    options?: { prepTime?: number; reason?: string; extraMinutes?: number }
  ) => Promise<void>;
  onCatalogSynced?: (items: CatalogItem[]) => void;
  onLogout: () => void;
  onNavigateUserApp: () => void;
  onToast: (msg: string) => void;
}

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'ready', label: 'Ready' },
  { id: 'out-for-delivery', label: 'Out for delivery' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'table-booking', label: 'Table Booking' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
] as const;

const REJECT_REASONS = [
  'Items currently out of stock',
  'Kitchen running at full capacity',
  'Restaurant closing soon',
  'Delivery distance too far',
  'Other operational issue',
];

function PackingChecklist({ order }: { order: OrderRecord }) {
  const storageKey = `zestoo_packed_${order.id}`;
  const [packed, setPacked] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      return [];
    }
  });

  const toggle = (idx: number) => {
    setPacked((prev) => {
      const next = prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx];
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-bold text-slate-700">Packing Checklist</p>
        <span
          className={`text-[11px] font-bold ${
            packed.length === order.items.length ? 'text-emerald-600' : 'text-amber-600'
          }`}
        >
          {packed.length}/{order.items.length} packed
        </span>
      </div>
      <ul className="space-y-1.5">
        {order.items.map((entry, idx) => {
          const isPacked = packed.includes(idx);
          return (
            <li key={entry.item.id}>
              <button
                type="button"
                onClick={() => toggle(idx)}
                className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition ${
                  isPacked ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    isPacked
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {isPacked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
                <span
                  className={`text-xs ${
                    isPacked ? 'text-slate-500 line-through' : 'font-semibold text-slate-800'
                  }`}
                >
                  {entry.quantity}x {entry.item.name}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function getNormalizedOrderTab(order: OrderRecord) {
  if (order.stage === 'cancelled' || order.restaurantStatus === 'rejected') return 'cancelled';
  if (order.stage === 'delivered') return 'completed';
  if (order.deliveryStatus === 'out_for_delivery' || order.deliveryStatus === 'arriving') {
    return 'out-for-delivery';
  }
  if (order.restaurantStatus === 'ready') return 'ready';
  if (order.restaurantStatus === 'accepted' || order.stage === 'preparing') return 'preparing';
  return 'pending';
}

export const RestaurantPartnerView: React.FC<RestaurantPartnerViewProps> = ({
  account,
  orders,
  notifications,
  busyOrderId,
  subRoute,
  onNavigateSubRoute,
  onAction,
  onCatalogSynced,
  onLogout,
  onNavigateUserApp,
  onToast,
}) => {
  const [settings, setSettings] = useState<RestaurantSettings>({
    isOnline: true,
    codEnabled: true,
    defaultPrepTime: 20,
    openingTime: '09:00 AM',
    closingTime: '11:30 PM',
    commissionPercent: 10,
  });
  const [activeFilter, setActiveFilter] =
    useState<(typeof FILTER_TABS)[number]['id']>('all');
  const [isSearchActive, setIsSearchActive] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [showReviewsModal, setShowReviewsModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [respondOrder, setRespondOrder] = useState<OrderRecord | null>(null);
  const [prepTime, setPrepTime] = useState(20);
  const [slideProgress, setSlideProgress] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [cancelOrderTarget, setCancelOrderTarget] = useState<OrderRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const sliderTrackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const seenPendingIdsRef = useRef<Set<string>>(new Set());
  const ordersInitializedRef = useRef(false);

  useEffect(() => {
    const pendingOrders = orders.filter(
      (o) =>
        o.stage !== 'delivered' &&
        o.stage !== 'cancelled' &&
        (!o.restaurantStatus || o.restaurantStatus === 'pending')
    );

    if (!ordersInitializedRef.current) {
      ordersInitializedRef.current = true;
      for (const o of pendingOrders) seenPendingIdsRef.current.add(o.id);
      return;
    }

    for (const o of pendingOrders) {
      if (!seenPendingIdsRef.current.has(o.id)) {
        seenPendingIdsRef.current.add(o.id);
        if (!isMuted) {
          const itemNames = o.items.map((e) => `${e.quantity} ${e.item.name}`).join(' aur ');
          playOrderChime();
          speakAnnouncement(`Naya order aaya hai: ${itemNames}. Total ${o.total} rupaye.`);
        }
      }
    }
  }, [orders, isMuted]);

  useEffect(() => {
    fetchRestaurantStatusFromApi().then((res) => {
      if (res) {
        setSettings(res);
        setPrepTime(res.defaultPrepTime || 20);
      }
    });
  }, []);

  const handleToggleOnline = async () => {
    const next = !settings.isOnline;
    const updated = await updateRestaurantStatusViaApi({ isOnline: next });
    if (updated) {
      setSettings(updated);
      onToast(next ? 'Kitchen is now Online!' : 'Kitchen is now Offline');
    } else {
      setSettings((s) => ({ ...s, isOnline: next }));
    }
  };

  const handleToggleCod = async () => {
    const next = !settings.codEnabled;
    const updated = await updateRestaurantStatusViaApi({ codEnabled: next });
    if (updated) {
      setSettings(updated);
      onToast(next ? 'Cash on Delivery Enabled' : 'Cash on Delivery Disabled');
    } else {
      setSettings((s) => ({ ...s, codEnabled: next }));
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (searchValue.trim()) {
        const q = searchValue.toLowerCase();
        const matchId = o.id.toLowerCase().includes(q);
        const matchItem = o.items.some((e) => e.item.name.toLowerCase().includes(q));
        if (!matchId && !matchItem) return false;
      }
      if (activeFilter === 'all') return true;
      if (activeFilter === 'scheduled' || activeFilter === 'table-booking') return false;
      return getNormalizedOrderTab(o) === activeFilter;
    });
  }, [orders, activeFilter, searchValue]);

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const printThermalKot = (order: OrderRecord) => {
    onToast(`KOT / Bill sent to printer for ${order.id}`);
  };

  const handleSlidePointer = (clientX: number) => {
    if (!sliderTrackRef.current) return;
    const rect = sliderTrackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left - 24) / (rect.width - 56)));
    setSlideProgress(ratio);
  };

  const handleSlideEnd = async () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (slideProgress >= 0.72 && respondOrder) {
      await onAction(respondOrder.id, 'restaurant_accept', { prepTime });
      setRespondOrder(null);
      setSlideProgress(0);
    } else {
      setSlideProgress(0);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9]">
      {subRoute === 'inventory' ? (
        <RestaurantInventoryTab
          account={account}
          onToast={onToast}
          onCatalogSynced={onCatalogSynced}
        />
      ) : subRoute === 'payouts' ? (
        <RestaurantFinanceTab
          account={account}
          onNavigateTab={onNavigateSubRoute}
          onToast={onToast}
        />
      ) : subRoute === 'explore' ? (
        <RestaurantExploreTab
          account={account}
          settings={settings}
          onSettingsChanged={setSettings}
          onNavigateTab={onNavigateSubRoute}
          onNavigateUserApp={onNavigateUserApp}
          onLogout={onLogout}
          onToast={onToast}
        />
      ) : subRoute === 'notifications' ? (
        <div className="min-h-screen bg-[#F1F5F9] pb-28">
          <div className="sticky top-0 z-40 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3.5">
            <button
              type="button"
              onClick={() => onNavigateSubRoute('orders')}
              className="rounded-xl p-2 text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="font-display text-lg font-black text-slate-900">
              Kitchen Alerts &amp; Updates
            </h1>
          </div>
          <div className="mx-auto max-w-2xl space-y-3 px-4 pt-5">
            {notifications.length === 0 ? (
              <div className="rounded-2xl bg-white p-10 text-center text-xs text-slate-500">
                No kitchen alerts yet.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-black text-slate-900">
                      {n.title}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">{n.orderId}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{n.spokenMessage}</p>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        /* =========================================================
         * TAB 1: ORDERS CONSOLE (Eqosy OrdersMain Exact Structure)
         * ========================================================= */
        <div className="flex min-h-screen flex-col pb-28">
          {/* 1. Sticky RestaurantNavbar */}
          <div className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
            {isSearchActive ? (
              <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  placeholder="Search by order ID or dish name..."
                  className="flex-1 text-sm text-slate-900 outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsSearchActive(false);
                    setSearchValue('');
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1E1B4B] text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1E1B4B] font-display text-sm font-black text-amber-300 shadow-xs">
                    Z
                  </div>
                  <div className="min-w-0">
                    <h1 className="truncate font-display text-[14px] font-extrabold leading-none text-slate-900">
                      {account.storeName || 'Zestoo Oven Kitchen'}
                    </h1>
                    <div className="mt-1 flex items-center gap-1 opacity-75">
                      <MapPin className="h-2.5 w-2.5 shrink-0 text-slate-400" />
                      <p className="truncate text-[10px] font-medium text-slate-500">
                        {account.address || 'Shop 14, Sector 62 Food Plaza, Noida'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {/* Online / Offline Pill Button */}
                  <button
                    type="button"
                    onClick={() => void handleToggleOnline()}
                    className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 transition ${
                      settings.isOnline
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        settings.isOnline ? 'animate-pulse bg-emerald-500' : 'bg-slate-400'
                      }`}
                    />
                    <span className="text-xs font-extrabold">
                      {settings.isOnline ? 'Online' : 'Offline'}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsSearchActive(true)}
                    className="rounded-full p-2 text-slate-600 hover:bg-slate-100"
                    aria-label="Search orders"
                  >
                    <Search className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateSubRoute('notifications')}
                    className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100"
                    aria-label="Notifications"
                  >
                    <Bell className="h-5 w-5" />
                    {unreadNotifCount > 0 && (
                      <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border border-white bg-[#E11D48]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowReviewsModal(true)}
                    className="rounded-full p-2 text-amber-500 hover:bg-amber-50"
                    title="Customer Ratings & Reviews"
                  >
                    <Star className="h-5 w-5 fill-amber-400" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 2. CodToggleCard */}
          <div className="mx-auto mt-3 w-full max-w-4xl px-4">
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
              <div>
                <p className="text-xs font-extrabold text-slate-900">Cash on Delivery (COD)</p>
                <p className="text-[11px] text-slate-500">
                  {settings.codEnabled
                    ? 'Accepting Cash & Online orders from Zestoo users'
                    : 'Only Wallet & UPI Prepaid orders accepted'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleCod()}
                className={`relative h-7 w-12 rounded-full transition-colors ${
                  settings.codEnabled ? 'bg-[#4F46E5]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                    settings.codEnabled ? 'left-6' : 'left-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* 3. Sticky Horizontal Filter Bar */}
          <div className="sticky top-[57px] z-30 mt-3 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
            <div className="no-scrollbar mx-auto flex max-w-4xl gap-2 overflow-x-auto px-4 py-3">
              {FILTER_TABS.map((tab) => {
                const isActive = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilter(tab.id)}
                    className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-[13px] font-bold transition ${
                      isActive
                        ? 'bg-[#1E1B4B] text-white shadow-md'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Floating Support Pill (Eqosy OrdersMain layout) */}
          <button
            type="button"
            onClick={() => onNavigateSubRoute('explore')}
            className="fixed bottom-24 right-3 z-30 inline-flex items-center gap-1.5 rounded-xl bg-[#1E1B4B] px-3.5 py-2 text-xs font-bold text-amber-300 shadow-lg"
          >
            <LifeBuoy className="h-4 w-4" />
            Support
          </button>

          {/* 5. Orders Feed (Eqosy OrderCard Exact Structure) */}
          <div className="mx-auto w-full max-w-4xl flex-1 space-y-3 px-4 pt-4">
            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <p className="font-display text-base font-bold text-slate-800">
                  No orders in “{FILTER_TABS.find((t) => t.id === activeFilter)?.label}”
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Place an order on User App (/) or switch filter tabs above.
                </p>
              </div>
            ) : (
              filteredOrders.map((order) => {
                const tabStatus = getNormalizedOrderTab(order);
                const isPending = tabStatus === 'pending';
                const isPreparing = tabStatus === 'preparing';
                const isReady = tabStatus === 'ready';
                const isOut = tabStatus === 'out-for-delivery';
                const isDone = tabStatus === 'completed';
                const isCancelled = tabStatus === 'cancelled';
                const busy = busyOrderId === order.id;

                const statusLabel = isCancelled
                  ? 'Cancelled'
                  : isDone
                  ? 'Delivered'
                  : isOut
                  ? 'Out For Delivery'
                  : isReady
                  ? 'Ready'
                  : isPreparing
                  ? 'Preparing'
                  : 'New Pending';

                const hasPartnerAssigned = Boolean(
                  order.captainName && !isCancelled && (isPreparing || isReady || isOut || isDone)
                );

                return (
                  <div
                    key={order.id}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                  >
                    {/* Header Strip */}
                    <div className="flex items-center justify-between gap-2 px-3.5 pb-2 pt-3">
                      <div className="flex min-w-0 items-center gap-2">
                        {isPreparing && (
                          <button
                            type="button"
                            onClick={() => setCancelOrderTarget(order)}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600 hover:bg-red-100"
                            title="Cancel Order"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <p className="truncate font-display text-sm font-extrabold text-slate-900">
                          Order #{order.id}
                        </p>
                        {order.orderedVia === 'voice' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            <Mic className="h-3 w-3" />
                            Voice
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                            isReady
                              ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                              : isPreparing
                              ? 'border-amber-400 bg-amber-50 text-amber-800'
                              : isOut
                              ? 'border-indigo-400 bg-indigo-50 text-indigo-700'
                              : isDone
                              ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                              : isCancelled
                              ? 'border-red-300 bg-red-50 text-red-700'
                              : 'border-rose-400 bg-rose-50 text-[#E11D48]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isReady || isDone
                                ? 'bg-emerald-500'
                                : isPreparing
                                ? 'bg-amber-500'
                                : isOut
                                ? 'bg-indigo-500'
                                : isCancelled
                                ? 'bg-red-500'
                                : 'animate-pulse bg-[#E11D48]'
                            }`}
                          />
                          {statusLabel}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(order.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    {/* Contacts Block: Customer + Delivery Partner */}
                    <div className="mx-3.5 mb-3 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
                      <div className="flex items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-700">
                            Customer
                          </p>
                          <p className="truncate text-xs font-bold text-slate-900">
                            {order.customerName || 'Ananya Sharma'} • {order.address.label}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {order.address.detail}
                          </p>
                        </div>
                        <a
                          href={`tel:${order.customerPhone || '+919876543210'}`}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600"
                          title="Call Customer"
                        >
                          <Phone className="h-4 w-4" />
                        </a>
                      </div>

                      <div className="flex items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-extrabold uppercase tracking-wide text-indigo-700">
                            Delivery Partner
                          </p>
                          {hasPartnerAssigned ? (
                            <>
                              <p className="truncate text-xs font-bold text-slate-900">
                                {order.captainName}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {order.captainVehicle}
                              </p>
                            </>
                          ) : !isCancelled && !isDone ? (
                            <p className="truncate text-xs font-bold text-amber-600">
                              Finding Partner...
                            </p>
                          ) : (
                            <p className="text-xs text-slate-400">—</p>
                          )}
                        </div>
                        {hasPartnerAssigned && (
                          <a
                            href={`tel:${order.captainPhone}`}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-200 bg-indigo-50 text-indigo-600"
                            title="Call Delivery Partner"
                          >
                            <Phone className="h-4 w-4" />
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Body: Photo + Items Summary (Click for Packing Checklist Sheet) */}
                    <div
                      onClick={() => setSelectedOrder(order)}
                      className="flex cursor-pointer items-center gap-3 px-3.5 pb-3"
                    >
                      <img
                        src={order.items[0]?.item.image}
                        alt={order.items[0]?.item.name}
                        className="h-16 w-16 shrink-0 rounded-xl bg-slate-100 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-xs font-bold leading-snug text-slate-800">
                          {order.items.map((e) => `${e.quantity}x ${e.item.name}`).join(', ')}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Home Delivery • ₹{order.total} ({order.paymentMethod})
                        </p>
                      </div>
                    </div>

                    {/* Footer Action Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                      <div className="flex items-center gap-2">
                        {(isPending || isPreparing || isReady) && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold ${
                              hasPartnerAssigned
                                ? 'border-emerald-300 bg-emerald-100 text-emerald-700'
                                : 'border-amber-300 bg-amber-100 text-amber-800'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                hasPartnerAssigned ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                            />
                            {hasPartnerAssigned ? 'Assigned' : 'Not Assigned'}
                          </span>
                        )}
                        {(isPreparing || isReady) && (
                          <button
                            type="button"
                            onClick={() => setSelectedOrder(order)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                          >
                            Checklist
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {isPending && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setPrepTime(settings.defaultPrepTime || 20);
                                setSlideProgress(0);
                                setRespondOrder(order);
                              }}
                              className="h-8 rounded-lg bg-[#4F46E5] px-3 text-[11px] font-extrabold text-white shadow-xs hover:bg-indigo-700"
                            >
                              Respond
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void onAction(order.id, 'restaurant_accept', {
                                  prepTime: settings.defaultPrepTime || 20,
                                })
                              }
                              className="h-8 rounded-lg bg-emerald-600 px-3 text-[11px] font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {busy ? 'Accepting...' : 'Accept'}
                            </button>
                          </>
                        )}

                        {isPreparing && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void onAction(order.id, 'restaurant_more_time', {
                                  extraMinutes: 5,
                                })
                              }
                              className="h-8 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800"
                            >
                              +5m Time
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onAction(order.id, 'restaurant_ready')}
                              className="h-8 rounded-lg bg-emerald-600 px-3 text-[11px] font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {busy ? 'Marking...' : 'Mark Ready'}
                            </button>
                          </>
                        )}

                        {!isCancelled && (
                          <button
                            type="button"
                            onClick={() => printThermalKot(order)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                            title="Print KOT / Bill"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* =========================================================
       * NEW ORDER POPUP (Eqosy Slide-to-Accept Structure)
       * ========================================================= */}
      {respondOrder && (
        <div
          onClick={() => setRespondOrder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h3 className="font-display text-base font-black text-slate-950">
                  Order #{respondOrder.id}
                </h3>
                <p className="text-xs text-slate-500">
                  {account.storeName || 'Zestoo Oven Kitchen'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => printThermalKot(respondOrder)}
                  className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                >
                  <Printer className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                >
                  {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setRespondOrder(null)}
                  className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {/* Customer strip */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Customer
                  </p>
                  <p className="truncate text-sm font-bold text-slate-900">
                    {respondOrder.customerName || 'Ananya Sharma'}
                  </p>
                  <p className="truncate text-xs text-slate-600">
                    {respondOrder.address.label} • {respondOrder.address.detail}
                  </p>
                </div>
                <a
                  href={`tel:${respondOrder.customerPhone || '+919876543210'}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"
                >
                  <Phone className="h-4 w-4" />
                </a>
              </div>

              {/* Items */}
              <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                {respondOrder.items.map(({ item, quantity }) => (
                  <div key={item.id} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          item.veg ? 'bg-emerald-500' : 'bg-red-500'
                        }`}
                      />
                      <span className="font-semibold text-slate-900">
                        {quantity} × {item.name}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-slate-700">
                      ₹{item.price * quantity}
                    </span>
                  </div>
                ))}
              </div>

              {respondOrder.note && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <strong>Instructions:</strong> {respondOrder.note}
                </div>
              )}

              {/* Total & Payment */}
              <div className="space-y-2 border-y border-slate-200 py-3 text-sm">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>Total bill</span>
                  <span>₹{respondOrder.total}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Payment</span>
                  <span
                    className={`font-bold ${
                      respondOrder.paymentMethod.toLowerCase().includes('cash')
                        ? 'text-amber-600'
                        : 'text-emerald-600'
                    }`}
                  >
                    {respondOrder.paymentMethod}
                  </span>
                </div>
              </div>

              {/* Prep time stepper */}
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-700">Preparation time</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPrepTime((p) => Math.max(5, p - 2))}
                    className="rounded-full bg-slate-100 p-2 text-slate-700 hover:bg-slate-200"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="min-w-[68px] text-center text-sm font-extrabold text-slate-900">
                    {prepTime} mins
                  </span>
                  <button
                    type="button"
                    onClick={() => setPrepTime((p) => Math.min(60, p + 2))}
                    className="rounded-full bg-slate-100 p-2 text-slate-700 hover:bg-slate-200"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Footer Actions: Slide to Accept + Reject */}
            <div className="space-y-2.5 border-t border-slate-200 bg-white p-4">
              <div
                ref={sliderTrackRef}
                onMouseMove={(e) => {
                  if (draggingRef.current) handleSlidePointer(e.clientX);
                }}
                onMouseUp={() => void handleSlideEnd()}
                onMouseLeave={() => void handleSlideEnd()}
                onTouchMove={(e) => {
                  if (draggingRef.current) handleSlidePointer(e.touches[0].clientX);
                }}
                onTouchEnd={() => void handleSlideEnd()}
                className="relative h-14 select-none overflow-hidden rounded-2xl bg-[#1E1B4B]"
              >
                <div
                  className="absolute inset-y-0 left-0 bg-[#4F46E5] transition-all"
                  style={{ width: `${Math.max(15, slideProgress * 100)}%` }}
                />
                <div
                  onClick={() => {
                    void onAction(respondOrder.id, 'restaurant_accept', { prepTime }).then(() => {
                      setRespondOrder(null);
                    });
                  }}
                  className="relative z-10 flex h-full cursor-pointer items-center justify-center text-sm font-extrabold text-white"
                >
                  Slide or Tap to Accept ({prepTime}m) →
                </div>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    draggingRef.current = true;
                    handleSlidePointer(e.clientX);
                  }}
                  onTouchStart={(e) => {
                    draggingRef.current = true;
                    handleSlidePointer(e.touches[0].clientX);
                  }}
                  style={{
                    transform: `translateX(${slideProgress * 240}px)`,
                  }}
                  className="absolute left-2 top-2 z-20 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-lg font-black text-[#1E1B4B] shadow-md"
                >
                  ›
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowRejectModal(true)}
                className="w-full rounded-xl border-2 border-red-500 bg-white py-2.5 text-xs font-extrabold text-red-600 hover:bg-red-50"
              >
                Reject Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {showRejectModal && respondOrder && (
        <div
          onClick={() => setShowRejectModal(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
          >
            <h3 className="font-display text-lg font-black text-slate-900">
              Reject Order #{respondOrder.id}
            </h3>
            <p className="mt-1 text-xs text-slate-500">Select a reason for rejecting this order</p>
            <div className="my-4 space-y-2">
              {REJECT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRejectReason(r)}
                  className={`w-full rounded-xl border-2 px-3.5 py-2.5 text-left text-xs font-bold ${
                    rejectReason === r
                      ? 'border-[#1E1B4B] bg-indigo-50 text-[#1E1B4B]'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!rejectReason}
                onClick={() => {
                  void onAction(respondOrder.id, 'restaurant_reject', {
                    reason: rejectReason,
                  }).then(() => {
                    setShowRejectModal(false);
                    setRespondOrder(null);
                    setRejectReason('');
                  });
                }}
                className="flex-1 rounded-xl bg-[#1E1B4B] py-2.5 text-xs font-extrabold text-white disabled:opacity-40"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Preparing Order Modal */}
      {cancelOrderTarget && (
        <div
          onClick={() => setCancelOrderTarget(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
          >
            <h3 className="font-display text-lg font-black text-slate-900">
              Cancel Order #{cancelOrderTarget.id}
            </h3>
            <div className="my-4 space-y-2">
              {REJECT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setCancelReason(r)}
                  className={`w-full rounded-xl border-2 px-3.5 py-2.5 text-left text-xs font-bold ${
                    cancelReason === r
                      ? 'border-red-500 bg-red-50 text-red-700'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCancelOrderTarget(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold"
              >
                Keep Order
              </button>
              <button
                type="button"
                disabled={!cancelReason}
                onClick={() => {
                  void onAction(cancelOrderTarget.id, 'restaurant_reject', {
                    reason: cancelReason,
                  }).then(() => {
                    setCancelOrderTarget(null);
                    setCancelReason('');
                  });
                }}
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-xs font-extrabold text-white disabled:opacity-40"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Details Bottom Sheet (with Packing Checklist) */}
      {selectedOrder && (
        <div
          onClick={() => setSelectedOrder(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-24 shadow-2xl"
          >
            <div className="mb-3 flex justify-center">
              <div className="h-1 w-10 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-start justify-between">
              <div>
                <p className="font-display text-base font-black text-slate-900">
                  Order #{selectedOrder.id}
                </p>
                <p className="text-xs text-slate-500">
                  {selectedOrder.customerName || 'Ananya Sharma'} • {selectedOrder.address.label}
                </p>
              </div>
              <span className="rounded-full border border-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-slate-900">
                ₹{selectedOrder.total}
              </span>
            </div>

            <div className="my-4 border-t border-slate-100" />
            <PackingChecklist order={selectedOrder} />

            <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
              <span>ETA: {selectedOrder.etaMinutes || 20} mins</span>
              <span>Payment: {selectedOrder.paymentMethod}</span>
            </div>

            <button
              type="button"
              onClick={() => setSelectedOrder(null)}
              className="mt-5 w-full rounded-xl bg-[#1E1B4B] py-2.5 text-sm font-bold text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Ratings & Reviews Modal */}
      {showReviewsModal && (
        <div
          onClick={() => setShowReviewsModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                  <Star className="h-5 w-5 fill-amber-500" />
                </div>
                <div>
                  <h3 className="font-display text-base font-black text-slate-900">
                    Restaurant Ratings
                  </h3>
                  <p className="text-xs text-slate-500">
                    {account.storeName || 'Zestoo Oven Kitchen'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReviewsModal(false)}
                className="rounded-full bg-slate-100 p-2 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mb-4 flex items-center justify-between rounded-2xl border border-amber-100 bg-amber-50 p-4">
              <div>
                <span className="text-[10px] font-bold uppercase text-amber-800">
                  Average Rating
                </span>
                <p className="font-display text-3xl font-black text-slate-900">4.8</p>
              </div>
              <span className="text-xs font-bold text-slate-600">Based on recent orders</span>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="rounded-2xl border border-slate-100 p-3">
                <p className="font-bold text-slate-900">Ananya S. • ★ 5.0</p>
                <p className="mt-1 text-slate-600">
                  “Hot delivery and super fast voice order packing!”
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 p-3">
                <p className="font-bold text-slate-900">Rohan M. • ★ 4.7</p>
                <p className="mt-1 text-slate-600">“Fresh food and neat packaging.”</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
       * FLOATING 4-TAB BOTTOM NAVIGATION (Eqosy BottomNavOrders)
       * ========================================================= */}
      <div className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-3">
        <div className="mx-auto w-full max-w-md">
          <div className="rounded-[24px] border border-white/10 bg-[#1E1B4B]/95 px-2 py-2 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-around gap-1">
              {[
                { id: 'orders' as const, label: 'Orders', icon: FileText },
                { id: 'inventory' as const, label: 'Inventory', icon: Package },
                { id: 'payouts' as const, label: 'Payouts', icon: Wallet },
                { id: 'explore' as const, label: 'Explore', icon: Compass },
              ].map((tab) => {
                const Icon = tab.icon;
                const active =
                  subRoute === tab.id || (subRoute === 'notifications' && tab.id === 'orders');
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onNavigateSubRoute(tab.id)}
                    className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl py-2 transition ${
                      active ? 'bg-white/15 text-amber-300' : 'text-white/50 hover:text-white/80'
                    }`}
                  >
                    <Icon className="h-[19px] w-[19px]" />
                    <span className="text-[10px] font-bold">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
