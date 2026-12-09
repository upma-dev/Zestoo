import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  MapPin,
  Mic,
  PackageCheck,
  Phone,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  XCircle,
} from 'lucide-react';
import { CartEntry, OrderRecord, OrderStage } from '../../../../types';

interface OrdersTrackerViewProps {
  orders: OrderRecord[];
  highlightedOrderId?: string | null;
  onReorder: (items: CartEntry[]) => void;
  onExploreMenu: () => void;
  onViewOrderDetail: (orderId: string) => void;
  onOpenMicOrder: () => void;
}

const STAGES: { key: OrderStage; label: string; icon: React.ReactNode }[] = [
  { key: 'confirmed', label: 'Sent', icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
  { key: 'preparing', label: 'Cooking', icon: <ChefHat className="h-3.5 w-3.5" /> },
  { key: 'captain_assigned', label: 'Ready', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  { key: 'on_the_way', label: 'On Way', icon: <Bike className="h-3.5 w-3.5" /> },
  { key: 'delivered', label: 'Delivered', icon: <PackageCheck className="h-3.5 w-3.5" /> },
];

function formatOrderTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const OrdersTrackerView: React.FC<OrdersTrackerViewProps> = ({
  orders,
  highlightedOrderId,
  onReorder,
  onExploreMenu,
  onViewOrderDetail,
  onOpenMicOrder,
}) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'delivered' | 'cancelled'>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const active = orders.filter((o) => o.stage !== 'delivered' && o.stage !== 'cancelled').length;
    const delivered = orders.filter((o) => o.stage === 'delivered').length;
    const cancelled = orders.filter((o) => o.stage === 'cancelled').length;
    return { all: orders.length, active, delivered, cancelled };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filter === 'active' && (o.stage === 'delivered' || o.stage === 'cancelled')) return false;
      if (filter === 'delivered' && o.stage !== 'delivered') return false;
      if (filter === 'cancelled' && o.stage !== 'cancelled') return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        const itemMatch = o.items.some(
          (e) =>
            e.item.name.toLowerCase().includes(q) ||
            e.item.storeName.toLowerCase().includes(q)
        );
        if (!o.id.toLowerCase().includes(q) && !itemMatch) return false;
      }
      return true;
    });
  }, [orders, filter, query]);

  const activeOrders = useMemo(
    () => filteredOrders.filter((o) => o.stage !== 'delivered' && o.stage !== 'cancelled'),
    [filteredOrders]
  );

  const pastOrders = useMemo(
    () => filteredOrders.filter((o) => o.stage === 'delivered' || o.stage === 'cancelled'),
    [filteredOrders]
  );

  if (orders.length === 0) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-[#E11D48]">
          <PackageCheck className="h-7 w-7" />
        </div>
        <h3 className="mt-3 font-display text-xl font-black text-slate-900">No Orders Yet</h3>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">
          Bolkar order karein ya menu se apni pasand ka food chunein!
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onOpenMicOrder}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-slate-950 px-5 py-3 text-xs font-extrabold text-amber-300"
          >
            <Mic className="h-4 w-4" />
            Bolkar Order Karein
          </button>
          <button
            type="button"
            onClick={onExploreMenu}
            className="rounded-2xl bg-[#E11D48] px-6 py-3 text-xs font-extrabold text-white"
          >
            Explore Food Menu
          </button>
        </div>
      </div>
    );
  }

  const renderActiveOrderCard = (order: OrderRecord) => {
    const currentStageIndex = Math.max(
      0,
      STAGES.findIndex((s) => s.key === order.stage)
    );
    const isHighlighted = highlightedOrderId === order.id;
    const storeNames = Array.from(new Set(order.items.map((e) => e.item.storeName)));

    const statusBadge =
      order.deliveryStatus === 'arriving'
        ? 'Captain Gate Par (2 mins)'
        : order.deliveryStatus === 'out_for_delivery'
        ? `On The Way (${order.etaMinutes} mins)`
        : order.restaurantStatus === 'ready'
        ? 'Food Ready • Assigning Captain'
        : order.restaurantStatus === 'accepted'
        ? `Preparing • ${order.etaMinutes} mins`
        : 'Confirming with Restaurant';

    return (
      <div
        key={order.id}
        className={`overflow-hidden rounded-2xl border bg-white shadow-xs transition sm:rounded-3xl sm:shadow-md ${
          isHighlighted ? 'border-[#E11D48] ring-2 ring-rose-200' : 'border-slate-200/80'
        }`}
      >
        {/* Top Live Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-rose-50/80 via-white to-amber-50/50 px-3.5 py-2.5 sm:px-5 sm:py-3.5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onViewOrderDetail(order.id)}
                className="font-display text-sm font-black text-slate-950 hover:text-[#E11D48]"
              >
                {order.id}
              </button>
              {order.orderedVia === 'voice' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                  <Mic className="h-2.5 w-2.5" />
                  Voice
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-extrabold text-[#E11D48]">
                <Clock className="h-3 w-3" />
                {statusBadge}
              </span>
            </div>
            <p className="flex items-center gap-1 truncate text-[11px] font-semibold text-slate-500">
              <Store className="h-3 w-3 shrink-0 text-slate-400" />
              {storeNames.join(', ')} • {formatOrderTime(order.createdAt)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-display text-base font-black text-slate-950">₹{order.total}</span>
            <button
              type="button"
              onClick={() => onViewOrderDetail(order.id)}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-950 px-3 py-1.5 text-[11px] font-extrabold text-amber-300 hover:bg-[#E11D48] hover:text-white"
            >
              Track Live
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div className="space-y-3 p-3.5 sm:space-y-4 sm:p-5">
          {order.voiceTranscript && (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-200/60 bg-amber-50/70 px-3 py-2 text-xs font-medium text-amber-950">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span className="truncate">Spoken: “{order.voiceTranscript}”</span>
            </div>
          )}

          {/* Progress Stepper with Connecting Track */}
          <div className="relative grid grid-cols-5 gap-1 pt-1">
            <div className="absolute left-[10%] right-[10%] top-[19px] h-0.5 bg-slate-200">
              <div
                className="h-full bg-[#E11D48] transition-all duration-500"
                style={{ width: `${(currentStageIndex / (STAGES.length - 1)) * 100}%` }}
              />
            </div>
            {STAGES.map((stage, idx) => {
              const completed = idx <= currentStageIndex;
              const active = idx === currentStageIndex;
              return (
                <div key={stage.key} className="relative z-10 flex flex-col items-center text-center">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition ${
                      completed
                        ? 'border-[#E11D48] bg-[#E11D48] text-white'
                        : 'border-slate-200 bg-white text-slate-400'
                    } ${active ? 'ring-4 ring-rose-100' : ''}`}
                  >
                    {stage.icon}
                  </div>
                  <span
                    className={`mt-1.5 text-[10px] font-bold sm:text-[11px] ${
                      completed ? 'text-slate-900' : 'text-slate-400'
                    }`}
                  >
                    {stage.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {order.items.map(({ item, quantity }) => (
              <div
                key={item.id}
                className="flex items-center gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/80 p-2"
              >
                <img
                  src={item.image}
                  alt={item.name}
                  className="h-11 w-11 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-slate-900">
                    {quantity} × {item.name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {item.storeName} • ₹{item.price * quantity}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-950 px-3.5 py-2.5 text-white">
            <div className="min-w-0 text-xs">
              <p className="truncate font-bold text-amber-300">
                Captain: {order.captainName} • {order.captainVehicle}
              </p>
              <p className="flex items-center gap-1 truncate text-[11px] text-slate-300">
                <MapPin className="h-3 w-3 shrink-0 text-rose-400" />
                {order.address.label}: {order.address.detail}
              </p>
            </div>
            <a
              href={`tel:${order.captainPhone}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25"
            >
              <Phone className="h-3.5 w-3.5 text-amber-300" />
              Call
            </a>
          </div>
        </div>
      </div>
    );
  };

  const renderPastOrderCard = (order: OrderRecord) => {
    const isDelivered = order.stage === 'delivered';
    const isCancelled = order.stage === 'cancelled';
    const isHighlighted = highlightedOrderId === order.id;
    const primaryItem = order.items[0]?.item;
    const storeNames = Array.from(new Set(order.items.map((e) => e.item.storeName)));

    return (
      <div
        key={order.id}
        className={`overflow-hidden rounded-2xl border bg-white p-3.5 shadow-xs transition hover:shadow-md sm:rounded-3xl sm:p-5 ${
          isHighlighted ? 'border-[#E11D48] ring-2 ring-rose-200' : 'border-slate-200/80'
        }`}
      >
        {/* Clean Restaurant & Status Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex min-w-0 items-center gap-3">
            {primaryItem && (
              <img
                src={primaryItem.image}
                alt={primaryItem.name}
                className="h-12 w-12 shrink-0 rounded-2xl bg-slate-100 object-cover"
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="truncate font-display text-sm font-black text-slate-950 sm:text-base">
                  {storeNames.join(' & ') || 'Zestoo Kitchen'}
                </h3>
                {order.orderedVia === 'voice' && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                    <Mic className="h-2.5 w-2.5" />
                    Voice
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">
                {order.id} • {formatOrderTime(order.createdAt)} • {order.address.label}
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <p className="font-display text-base font-black text-slate-950">₹{order.total}</p>
            <span
              className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                isDelivered
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-red-50 text-red-700 ring-1 ring-red-200'
              }`}
            >
              {isDelivered ? (
                <CheckCircle2 className="h-2.5 w-2.5" />
              ) : (
                <XCircle className="h-2.5 w-2.5" />
              )}
              {isDelivered ? 'Delivered' : 'Cancelled'}
            </span>
          </div>
        </div>

        {/* Concise Item Breakdown */}
        <div className="my-3 space-y-1.5">
          {order.items.map(({ item, quantity }) => (
            <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex min-w-0 items-center gap-2 text-slate-800">
                <span
                  className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border ${
                    item.veg ? 'border-emerald-600' : 'border-rose-600'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      item.veg ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  />
                </span>
                <span className="truncate font-semibold">
                  {quantity} × {item.name}
                </span>
              </div>
              <span className="shrink-0 font-bold text-slate-600">₹{item.price * quantity}</span>
            </div>
          ))}
        </div>

        {isCancelled && order.cancelReason && (
          <p className="mb-3 rounded-xl bg-red-50 px-3 py-1.5 text-[11px] font-medium text-red-700">
            Reason: {order.cancelReason}
          </p>
        )}

        {/* Clean Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <span className="text-[11px] font-semibold text-slate-500">
            Paid via <strong className="text-slate-700">{order.paymentMethod}</strong>
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onViewOrderDetail(order.id)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Receipt className="h-3.5 w-3.5 text-slate-500" />
              Details
            </button>
            <button
              type="button"
              onClick={() => onReorder(order.items)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#E11D48] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-rose-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reorder
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-3 sm:space-y-4">
      <div className="hidden items-center justify-between gap-3 sm:flex">
        <div>
          <h2 className="font-display text-xl font-black text-slate-950 sm:text-2xl">
            My Orders
          </h2>
          <p className="text-xs text-slate-500">
            Live tracking &amp; aapke pichhle delivered orders
          </p>
        </div>
        <button
          type="button"
          onClick={onExploreMenu}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Menu
        </button>
      </div>

      {/* Filter Tabs with Counts + Search */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-2.5 sm:flex-row sm:items-center sm:justify-between sm:p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: `All (${counts.all})` },
              { key: 'active', label: `Live (${counts.active})` },
              { key: 'delivered', label: `Past (${counts.delivered})` },
              { key: 'cancelled', label: `Cancelled (${counts.cancelled})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                filter === tab.key
                  ? 'bg-[#E11D48] text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 sm:max-w-xs">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search dish, restaurant or ID..."
            className="w-full bg-transparent text-xs outline-none"
          />
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
          Koi matching order nahi mila.
        </div>
      ) : (
        <div className="space-y-6">
          {activeOrders.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-sm font-black uppercase tracking-wider text-slate-800">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#E11D48]" />
                  Live Active Orders ({activeOrders.length})
                </h3>
              </div>
              <div className="space-y-3.5">{activeOrders.map(renderActiveOrderCard)}</div>
            </section>
          )}

          {pastOrders.length > 0 && (
            <section className="space-y-3">
              <h3 className="font-display text-sm font-black uppercase tracking-wider text-slate-500">
                Past Orders ({pastOrders.length})
              </h3>
              <div className="grid gap-3.5 sm:grid-cols-2">
                {pastOrders.map(renderPastOrderCard)}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
