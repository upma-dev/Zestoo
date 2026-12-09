import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Bike,
  CheckCircle2,
  Clock,
  Contact,
  Home,
  Info,
  MapPin,
  Minus,
  Navigation2,
  Package,
  Phone,
  Plus,
  Target,
  User as UserIcon,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AiNotification,
  AuthAccount,
  DeliverySettings,
  OrderRecord,
  PartnerAction,
} from '../../../types';
import {
  fetchDeliveryStatusFromApi,
  updateDeliveryStatusViaApi,
} from '../../../services/api';
import {
  DeliveryHistoryTab,
  DeliveryPocketTab,
  DeliveryProfileTab,
} from './DeliveryCaptainTabs';

type DeliverySubRoute = 'feed' | 'pocket' | 'history' | 'profile' | 'notifications';

interface DeliveryCaptainViewProps {
  account: AuthAccount;
  orders: OrderRecord[];
  notifications: AiNotification[];
  busyOrderId: string | null;
  subRoute: DeliverySubRoute;
  onNavigateSubRoute: (tab: DeliverySubRoute) => void;
  onAction: (
    orderId: string,
    action: PartnerAction,
    options?: { captainName?: string; captainVehicle?: string }
  ) => Promise<void>;
  onLogout: () => void;
  onNavigateUserApp: () => void;
  onToast: (msg: string) => void;
}

export const DeliveryCaptainView: React.FC<DeliveryCaptainViewProps> = ({
  account,
  orders,
  notifications,
  busyOrderId,
  subRoute,
  onNavigateSubRoute,
  onAction,
  onLogout,
  onNavigateUserApp,
  onToast,
}) => {
  const [settings, setSettings] = useState<DeliverySettings>({
    isOnline: true,
    pocketBalance: 1450,
    cashInHand: 420,
    totalCashLimit: 2500,
    lastPayoutAmount: 3200,
    lastPayoutDate: new Date().toISOString(),
    targetOrders: 12,
    targetBonus: 600,
  });
  const [zoom, setZoom] = useState(1);
  const [isSheetMinimized, setIsSheetMinimized] = useState(false);
  const [showEmergencySheet, setShowEmergencySheet] = useState(false);
  const [showIdCard, setShowIdCard] = useState(false);
  const [showBookGigModal, setShowBookGigModal] = useState(false);
  const [slideProgress, setSlideProgress] = useState(0);

  const sliderTrackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const captainVehicleLabel = `${account.vehicleType || 'Zestoo EV'} • ${
    account.vehicleNumber || 'DL 8S ZT 2091'
  }`;

  useEffect(() => {
    fetchDeliveryStatusFromApi().then((res) => {
      if (res) setSettings(res);
    });
  }, []);

  const handleToggleOnline = async () => {
    const next = !settings.isOnline;
    const updated = await updateDeliveryStatusViaApi(next);
    if (updated) {
      setSettings(updated);
    } else {
      setSettings((s) => ({ ...s, isOnline: next }));
    }
    onToast(next ? 'You are now Online & ready for orders' : 'You are now Offline');
  };

  const pickupQueue = orders.filter(
    (o) =>
      o.stage !== 'delivered' &&
      o.stage !== 'cancelled' &&
      (o.restaurantStatus === 'accepted' || o.restaurantStatus === 'ready') &&
      (o.deliveryStatus === 'waiting' || o.deliveryStatus === 'assigned' || !o.deliveryStatus)
  );

  const activeDeliveries = orders.filter(
    (o) =>
      o.stage !== 'delivered' &&
      o.stage !== 'cancelled' &&
      (o.deliveryStatus === 'out_for_delivery' || o.deliveryStatus === 'arriving')
  );

  const completedDeliveries = orders.filter((o) => o.stage === 'delivered');
  const activeOrder = activeDeliveries[0] || null;
  const nextPickupOrder = !activeOrder ? pickupQueue[0] || null : null;
  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const handleSlidePointer = (clientX: number) => {
    if (!sliderTrackRef.current) return;
    const rect = sliderTrackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left - 24) / (rect.width - 56)));
    setSlideProgress(ratio);
  };

  const handleSlideComplete = async (order: OrderRecord, action: PartnerAction) => {
    await onAction(order.id, action, {
      captainName: account.name,
      captainVehicle: captainVehicleLabel,
    });
    setSlideProgress(0);
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-[#F1F5F9] text-slate-900">
      {/* =========================================================
       * 1. TOP STICKY DARK HEADER (Eqosy DeliveryHomeV2 Exact Structure)
       * ========================================================= */}
      {subRoute !== 'history' && subRoute !== 'notifications' && (
        <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0F172A] px-4 py-2.5 text-white shadow-xl">
          <div className="mx-auto max-w-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigateSubRoute('profile')}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white"
                  title="Captain Profile"
                >
                  <UserIcon className="h-5 w-5" />
                </button>

                {/* Online / Offline Animated Duty Toggle Pill */}
                <button
                  type="button"
                  onClick={() => void handleToggleOnline()}
                  className={`relative flex h-8 w-[96px] items-center rounded-full p-1 transition-colors ${
                    settings.isOnline ? 'bg-[#0D9488]' : 'bg-slate-600'
                  }`}
                >
                  <span
                    className={`w-full px-2 text-[9px] font-black uppercase tracking-widest text-white ${
                      settings.isOnline ? 'text-left' : 'text-right'
                    }`}
                  >
                    {settings.isOnline ? 'Online' : 'Offline'}
                  </span>
                  <span
                    className={`absolute h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                      settings.isOnline ? 'translate-x-[62px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Right Action Icons: Emergency, ID Card, Notifications */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmergencySheet(true)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-rose-500/30 bg-rose-500/15 text-rose-400"
                  title="Emergency Help"
                >
                  <AlertTriangle className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowIdCard(true)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-indigo-400/30 bg-indigo-500/15 text-indigo-300"
                  title="Digital Captain ID Card"
                >
                  <Contact className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateSubRoute('notifications')}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white"
                  title="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-400" />
                  )}
                </button>
              </div>
            </div>

            {/* Live Status / Distance & Arrival Metric Cards on Feed Tab */}
            {subRoute === 'feed' && (
              <div className="mt-2.5">
                {activeOrder ? (
                  <div className="grid grid-cols-2 gap-3">
                    {/* Left: Distance Card */}
                    <div className="flex items-center justify-between rounded-2xl border border-rose-400/40 bg-[#E11D48] p-3 shadow-lg">
                      <div>
                        <span className="block text-[9px] font-black uppercase tracking-widest text-rose-100">
                          Distance
                        </span>
                        <div className="flex items-end gap-1">
                          <span className="font-display text-2xl font-black leading-none text-white">
                            {activeOrder.deliveryStatus === 'arriving' ? '0.3' : '1.8'}
                          </span>
                          <span className="text-[11px] font-bold text-rose-100">KM</span>
                        </div>
                      </div>
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#E11D48] shadow-md">
                        <Navigation2 className="h-4 w-4 rotate-45" />
                      </div>
                    </div>

                    {/* Right: Arrival Card */}
                    <div className="flex items-center justify-between rounded-2xl border border-teal-400/40 bg-[#0D9488] p-3 shadow-lg">
                      <div>
                        <span className="block text-[9px] font-black uppercase tracking-widest text-teal-100">
                          Arrival
                        </span>
                        <div className="flex items-end gap-1">
                          <span className="font-display text-2xl font-black leading-none text-white">
                            {activeOrder.etaMinutes || 8}
                          </span>
                          <span className="text-[11px] font-bold text-teal-100">MIN</span>
                        </div>
                      </div>
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#0D9488] shadow-md">
                        <Clock className="h-4 w-4" />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/10 p-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-full ${
                          settings.isOnline ? 'bg-teal-500/20' : 'bg-rose-500/20'
                        }`}
                      >
                        <span
                          className={`h-2.5 w-2.5 animate-pulse rounded-full ${
                            settings.isOnline ? 'bg-teal-400' : 'bg-rose-400'
                          }`}
                        />
                      </div>
                      <div>
                        <p className="text-[11px] font-black uppercase tracking-widest text-white">
                          {settings.isOnline ? 'System Online' : 'System Offline'}
                        </p>
                        <p className="text-[10px] text-slate-300">
                          {settings.isOnline
                            ? `${pickupQueue.length} order(s) in pickup queue`
                            : 'Toggle Online to accept pickups'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowBookGigModal(true)}
                      className="rounded-xl bg-amber-400 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-950"
                    >
                      Book Gig
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>
      )}

      {/* =========================================================
       * 2. SUB-ROUTE VIEWS
       * ========================================================= */}
      {subRoute === 'pocket' ? (
        <DeliveryPocketTab onToast={onToast} />
      ) : subRoute === 'history' ? (
        <DeliveryHistoryTab
          orders={orders}
          onBackFeed={() => onNavigateSubRoute('feed')}
        />
      ) : subRoute === 'profile' ? (
        <DeliveryProfileTab
          account={account}
          completedCount={completedDeliveries.length}
          onOpenHistory={() => onNavigateSubRoute('history')}
          onNavigateUserApp={onNavigateUserApp}
          onLogout={onLogout}
          onToast={onToast}
        />
      ) : subRoute === 'notifications' ? (
        <div className="min-h-screen bg-[#F1F5F9] pb-28">
          <div className="sticky top-0 z-40 flex items-center gap-3 bg-[#0F172A] px-4 py-3.5 text-white">
            <button
              type="button"
              onClick={() => onNavigateSubRoute('feed')}
              className="rounded-full bg-white/10 p-2"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="font-display text-lg font-black">Captain Alerts</h1>
          </div>
          <div className="mx-auto max-w-2xl space-y-3 px-4 pt-5">
            {notifications.length === 0 ? (
              <div className="rounded-2xl bg-white p-10 text-center text-xs text-slate-500">
                No captain alerts yet.
              </div>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="font-display text-sm font-black text-slate-900">{n.title}</p>
                  <p className="mt-1 text-xs text-slate-600">{n.spokenMessage}</p>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        /* =========================================================
         * TAB 1: FEED — INTERACTIVE LIVE ROUTE MAP + ACTION SHEETS
         * ========================================================= */
        <div className="relative flex-1 overflow-hidden pb-24">
          {/* Interactive Map Canvas */}
          <div
            className="relative h-[44vh] min-h-[290px] w-full overflow-hidden bg-slate-200"
            onClick={() => {
              if (activeOrder || nextPickupOrder) setIsSheetMinimized((m) => !m);
            }}
          >
            {/* Subtle Street Grid Background */}
            <div
              className="absolute inset-0 transition-transform duration-300"
              style={{
                transform: `scale(${zoom})`,
                backgroundImage:
                  'linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)',
                backgroundSize: '42px 42px',
              }}
            >
              {/* Route SVG Polyline */}
              <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 400">
                <path
                  d="M 90 120 Q 190 95 215 195 T 310 280"
                  fill="none"
                  stroke={activeOrder ? '#0D9488' : '#E11D48'}
                  strokeWidth="5"
                  strokeDasharray="10 6"
                  strokeLinecap="round"
                />
              </svg>

              {/* Store Pickup Pin */}
              <div className="absolute left-[18%] top-[24%] flex flex-col items-center">
                <div className="rounded-xl bg-[#0F172A] px-2.5 py-1 text-[10px] font-extrabold text-amber-300 shadow-lg">
                  {activeOrder?.items[0]?.item.storeName ||
                    nextPickupOrder?.items[0]?.item.storeName ||
                    'Zestoo Kitchen Hub'}
                </div>
                <div className="mt-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#E11D48] text-white shadow-md">
                  <Package className="h-4 w-4" />
                </div>
              </div>

              {/* Rider Marker */}
              <div className="absolute left-[48%] top-[44%] flex flex-col items-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-[#0F172A] text-amber-300 shadow-xl ring-4 ring-teal-400/40">
                  <Bike className="h-5 w-5" />
                </div>
                <span className="mt-1 rounded-full bg-white px-2 py-0.5 text-[9px] font-black text-slate-900 shadow">
                  You ({account.name.split(' ')[0]})
                </span>
              </div>

              {/* Drop Pin */}
              <div className="absolute bottom-[24%] right-[16%] flex flex-col items-center">
                <div className="rounded-xl bg-white px-2.5 py-1 text-[10px] font-extrabold text-slate-900 shadow-lg">
                  {activeOrder?.address.label || nextPickupOrder?.address.label || 'Customer Drop'}
                </div>
                <div className="mt-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#0D9488] text-white shadow-md">
                  <MapPin className="h-4 w-4" />
                </div>
              </div>
            </div>

            {/* Map Zoom & Recenter Controls (Eqosy Right-Edge Floating Controls) */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-3 top-4 z-20 flex flex-col gap-3"
            >
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
                  className="block border-b border-slate-100 p-2.5 text-slate-800 hover:bg-slate-50"
                  aria-label="Zoom in"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))))}
                  className="block p-2.5 text-slate-800 hover:bg-slate-50"
                  aria-label="Zoom out"
                >
                  <Minus className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setIsSheetMinimized(false);
                }}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-900 shadow-xl"
                title="Recenter Map"
              >
                <Target className="h-5 w-5" />
              </button>
            </div>

            {/* Minimized Restore Chip */}
            {isSheetMinimized && (activeOrder || nextPickupOrder) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsSheetMinimized(false);
                }}
                className="absolute bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-[#0F172A] px-5 py-2.5 text-xs font-extrabold text-amber-300 shadow-2xl"
              >
                Show Active Order Sheet ↑
              </button>
            )}
          </div>

          {/* =========================================================
           * BOTTOM ACTION SHEET (Active Handover Drop OR Pickup Queue)
           * ========================================================= */}
          {!isSheetMinimized && (
            <div className="relative z-30 -mt-6 mx-auto max-w-2xl rounded-t-[2rem] border-t border-slate-200 bg-white px-5 pb-6 pt-3 shadow-[0_-15px_45px_rgba(15,23,42,0.18)]">
              <button
                type="button"
                onClick={() => setIsSheetMinimized(true)}
                className="mx-auto mb-3 block h-1.5 w-12 rounded-full bg-slate-200"
                aria-label="Minimize sheet"
              />

              {activeOrder ? (
                /* EQOSY HANDOVER DROP SHEET */
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-[#E11D48] font-display text-lg font-black">
                        {(activeOrder.customerName || 'A').charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-lg font-black text-slate-950">
                            Handover Drop
                          </h3>
                          <span className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-800">
                            #{activeOrder.id}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-slate-500">
                          {activeOrder.customerName || 'Ananya Sharma'} •{' '}
                          {activeOrder.address.label}
                        </p>
                      </div>
                    </div>

                    <a
                      href={`tel:${activeOrder.customerPhone || '+919876543210'}`}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-[#0D9488]"
                    >
                      <Phone className="h-4 w-4" />
                    </a>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-xs space-y-1.5">
                    <p className="flex items-center gap-1.5 font-bold text-slate-800">
                      <MapPin className="h-3.5 w-3.5 text-[#E11D48]" />
                      {activeOrder.address.detail}
                    </p>
                    <p className="text-slate-600">
                      {activeOrder.items.map((e) => `${e.quantity}× ${e.item.name}`).join(', ')}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                        {activeOrder.paymentMethod} • ₹{activeOrder.total}
                      </span>
                      <span className="text-[11px] font-bold text-[#0D9488]">
                        {activeOrder.deliveryStatus === 'arriving'
                          ? 'At Customer Gate'
                          : 'On The Way'}
                      </span>
                    </div>
                  </div>

                  {activeOrder.deliveryStatus !== 'arriving' && (
                    <button
                      type="button"
                      disabled={busyOrderId === activeOrder.id}
                      onClick={() => void handleSlideComplete(activeOrder, 'captain_arriving')}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3 text-xs font-black text-slate-950 shadow-sm hover:bg-amber-300 disabled:opacity-50"
                    >
                      <Volume2 className="h-4 w-4" />
                      Aane Wala Hai (2 Min AI Voice Alert)
                    </button>
                  )}

                  {/* Slide to Mark Delivered */}
                  <div
                    ref={sliderTrackRef}
                    onMouseMove={(e) => {
                      if (draggingRef.current) handleSlidePointer(e.clientX);
                    }}
                    onMouseUp={() => {
                      if (draggingRef.current) {
                        draggingRef.current = false;
                        if (slideProgress >= 0.72) {
                          void handleSlideComplete(activeOrder, 'captain_delivered');
                        } else {
                          setSlideProgress(0);
                        }
                      }
                    }}
                    onMouseLeave={() => {
                      draggingRef.current = false;
                      setSlideProgress(0);
                    }}
                    className="relative h-14 select-none overflow-hidden rounded-2xl bg-[#0F172A]"
                  >
                    <div
                      className="absolute inset-y-0 left-0 bg-[#0D9488]"
                      style={{ width: `${Math.max(15, slideProgress * 100)}%` }}
                    />
                    <div
                      onClick={() => void handleSlideComplete(activeOrder, 'captain_delivered')}
                      className="relative z-10 flex h-full cursor-pointer items-center justify-center text-sm font-extrabold text-white"
                    >
                      {busyOrderId === activeOrder.id
                        ? 'Completing...'
                        : 'Slide or Tap to Mark Delivered ✓'}
                    </div>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        draggingRef.current = true;
                        handleSlidePointer(e.clientX);
                      }}
                      style={{ transform: `translateX(${slideProgress * 240}px)` }}
                      className="absolute left-2 top-2 z-20 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-lg font-black text-[#0F172A] shadow-md"
                    >
                      ›
                    </button>
                  </div>
                </div>
              ) : !settings.isOnline ? (
                <div className="py-4 text-center">
                  <p className="font-display text-base font-black text-slate-900">
                    You are currently Offline
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Go Online to see ready pickups &amp; earn per delivery.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleToggleOnline()}
                    className="mt-4 w-full rounded-2xl bg-[#0D9488] py-3.5 text-sm font-black text-white shadow-md"
                  >
                    Go Online Now
                  </button>
                </div>
              ) : nextPickupOrder ? (
                /* EQOSY NEW ORDER / PICKUP SHEET */
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-black uppercase text-[#0D9488]">
                        {nextPickupOrder.restaurantStatus === 'ready'
                          ? 'Food Ready at Kitchen'
                          : 'Restaurant Preparing'}
                      </span>
                      <h3 className="mt-1 font-display text-lg font-black text-slate-950">
                        Pickup #{nextPickupOrder.id}
                      </h3>
                    </div>
                    <div className="rounded-2xl bg-[#0F172A] px-3.5 py-2 text-right text-white">
                      <span className="block text-[9px] font-bold uppercase text-slate-400">
                        Est. Earning
                      </span>
                      <span className="font-display text-base font-black text-amber-300">
                        ₹{Math.max(35, Math.round(nextPickupOrder.total * 0.12))}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
                    <p className="font-extrabold text-slate-900">
                      Pickup: {nextPickupOrder.items[0]?.item.storeName}
                    </p>
                    <p className="text-slate-600">
                      {nextPickupOrder.items
                        .map((e) => `${e.quantity}× ${e.item.name}`)
                        .join(', ')}
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-[#E11D48]" />
                      Drop: {nextPickupOrder.address.label} ({nextPickupOrder.address.detail})
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busyOrderId === nextPickupOrder.id}
                    onClick={() => void handleSlideComplete(nextPickupOrder, 'captain_pickup')}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#E11D48] py-4 text-sm font-black text-white shadow-lg hover:bg-rose-700 disabled:opacity-50"
                  >
                    <Bike className="h-5 w-5" />
                    {busyOrderId === nextPickupOrder.id
                      ? 'Notifying Customer...'
                      : 'Pick Up & Nikal Jao (Notify User AI)'}
                  </button>
                </div>
              ) : (
                <div className="py-5 text-center">
                  <p className="font-display text-base font-black text-slate-900">
                    Waiting for new pickup orders...
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    When Restaurant (/restaurant) accepts an order, it appears here live!
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =========================================================
       * MODALS: EMERGENCY HELP, ID CARD, BOOK GIG
       * ========================================================= */}
      {showEmergencySheet && (
        <div
          onClick={() => setShowEmergencySheet(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[2rem] bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-black text-slate-950">Emergency Help</h3>
              <button
                type="button"
                onClick={() => setShowEmergencySheet(false)}
                className="rounded-full bg-slate-100 p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              {[
                { title: 'Medical Emergency', sub: 'Call 108 Ambulance', tel: '108' },
                { title: 'Police Assistance', sub: 'Call 112 Emergency', tel: '112' },
                { title: 'Zestoo Captain Helpline', sub: '24/7 Rider Safety Desk', tel: '1800123999' },
              ].map((opt) => (
                <a
                  key={opt.title}
                  href={`tel:${opt.tel}`}
                  className="flex items-center justify-between rounded-2xl bg-slate-50 p-4 hover:bg-slate-100"
                >
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">{opt.title}</p>
                    <p className="text-slate-500">{opt.sub}</p>
                  </div>
                  <Phone className="h-4 w-4 text-[#E11D48]" />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      {showIdCard && (
        <div
          onClick={() => setShowIdCard(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl"
          >
            <div className="bg-[#0F172A] p-5 text-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-widest text-amber-300">
                  Zestoo Captain ID
                </span>
                <button type="button" onClick={() => setShowIdCard(false)}>
                  <X className="h-4 w-4 text-slate-300" />
                </button>
              </div>
              <h3 className="mt-3 font-display text-xl font-black">{account.name}</h3>
              <p className="text-xs text-slate-300">{captainVehicleLabel}</p>
            </div>
            <div className="space-y-2 p-5 text-xs">
              <p>
                <strong>Partner ID:</strong> {account.id.toUpperCase()}
              </p>
              <p>
                <strong>Phone:</strong> {account.phone}
              </p>
              <p>
                <strong>City / Zone:</strong> {account.city || 'Noida • Sector 62'}
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 font-bold text-[#0D9488]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Verified Active Fleet Partner
              </div>
            </div>
          </div>
        </div>
      )}

      {showBookGigModal && (
        <div
          onClick={() => setShowBookGigModal(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-black text-slate-950">Book Gig Shift</h3>
              <button
                type="button"
                onClick={() => setShowBookGigModal(false)}
                className="rounded-full bg-slate-100 p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              {[
                '12:00 PM - 04:00 PM (Lunch Peak • +₹150 Bonus)',
                '07:00 PM - 11:00 PM (Dinner Rush • +₹250 Bonus)',
              ].map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    setShowBookGigModal(false);
                    onToast(`Booked shift: ${slot}`);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-slate-200 p-3.5 text-left font-bold text-slate-800 hover:border-[#0D9488] hover:bg-teal-50"
                >
                  <span>{slot}</span>
                  <Info className="h-4 w-4 text-[#0D9488]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
       * STICKY 4-TAB BOTTOM NAVIGATION (Eqosy BottomNavigation)
       * ========================================================= */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white px-4 py-2 shadow-lg">
        <div className="mx-auto flex max-w-md items-center justify-around">
          {[
            { id: 'feed' as const, label: 'Feed', icon: Home },
            { id: 'pocket' as const, label: 'Pocket', icon: Wallet },
            { id: 'history' as const, label: 'Trip History', icon: Clock },
            { id: 'profile' as const, label: 'Profile', icon: UserIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            const active =
              subRoute === tab.id || (subRoute === 'notifications' && tab.id === 'feed');
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigateSubRoute(tab.id)}
                className={`flex flex-col items-center gap-1 px-3 py-1 text-[10px] font-bold transition ${
                  active ? 'text-[#0F172A]' : 'text-slate-400'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'text-[#0D9488]' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
