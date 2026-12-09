import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  MapPin,
  Mic,
  PackageCheck,
  Phone,
  RotateCcw,
  ShieldCheck,
  Volume2,
  XCircle,
} from 'lucide-react';
import { AiNotification, CartEntry, OrderRecord, OrderStage } from '../../../../types';
import { cancelOrderViaApi, fetchOrderByIdFromApi } from '../../../../services/api';
import { speakAnnouncement } from '../../../../services/speechAndSound';

interface OrderDetailViewProps {
  orderId: string;
  orders: OrderRecord[];
  notifications: AiNotification[];
  onOrderUpdated: (order: OrderRecord, walletBalance?: number) => void;
  onReorder: (items: CartEntry[]) => void;
  onBackToOrders: () => void;
}

const STAGES: { key: OrderStage; label: string; desc: string; icon: React.ReactNode }[] = [
  {
    key: 'confirmed',
    label: 'Order Sent',
    desc: 'Sent to restaurant kitchen',
    icon: <CheckCircle2 className="h-4 w-4" />,
  },
  {
    key: 'preparing',
    label: 'Cooking',
    desc: 'Chef is preparing your order',
    icon: <ChefHat className="h-4 w-4" />,
  },
  {
    key: 'captain_assigned',
    label: 'Food Ready',
    desc: 'Packed & waiting for captain',
    icon: <ShieldCheck className="h-4 w-4" />,
  },
  {
    key: 'on_the_way',
    label: 'On The Way',
    desc: 'Captain is riding to your drop',
    icon: <Bike className="h-4 w-4" />,
  },
  {
    key: 'delivered',
    label: 'Delivered',
    desc: 'Enjoy your Zestoo order!',
    icon: <PackageCheck className="h-4 w-4" />,
  },
];

export const OrderDetailView: React.FC<OrderDetailViewProps> = ({
  orderId,
  orders,
  notifications,
  onOrderUpdated,
  onReorder,
  onBackToOrders,
}) => {
  const cached = orders.find((o) => o.id === orderId) || null;
  const [fetchedOrder, setFetchedOrder] = useState<OrderRecord | null>(cached);
  const [loading, setLoading] = useState(!cached);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (cached) {
      setFetchedOrder(cached);
    }
  }, [cached]);

  useEffect(() => {
    let active = true;
    fetchOrderByIdFromApi(orderId)
      .then((res) => {
        if (active && res) setFetchedOrder(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  if (loading && !fetchedOrder) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-12 text-center">
        <p className="text-sm font-bold text-slate-600">Loading order {orderId} from backend...</p>
      </div>
    );
  }

  if (!fetchedOrder) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-10 text-center">
        <XCircle className="mx-auto h-12 w-12 text-rose-500" />
        <h2 className="mt-3 font-display text-xl font-black text-slate-900">
          Order {orderId} not found
        </h2>
        <button
          type="button"
          onClick={onBackToOrders}
          className="mt-5 rounded-2xl bg-[#E11D48] px-5 py-2.5 text-xs font-extrabold text-white"
        >
          ← Back to My Orders
        </button>
      </div>
    );
  }

  const order = fetchedOrder;
  const currentStageIndex = STAGES.findIndex((s) => s.key === order.stage);
  const isDelivered = order.stage === 'delivered';
  const isCancelled = order.stage === 'cancelled';
  const canCancel =
    !isDelivered &&
    !isCancelled &&
    order.deliveryStatus !== 'out_for_delivery' &&
    order.deliveryStatus !== 'arriving';

  const latestNotif = notifications.find((n) => n.orderId === order.id);

  const handleCancel = async () => {
    if (!canCancel || cancelling) return;
    setCancelling(true);
    try {
      const result = await cancelOrderViaApi(order.id, 'Cancelled by customer from Order View');
      if (result) {
        setFetchedOrder(result.order);
        onOrderUpdated(result.order, result.walletBalance);
      }
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-3 sm:space-y-4">
      <div className="hidden items-center justify-between gap-3 sm:flex">
        <button
          type="button"
          onClick={onBackToOrders}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Orders
        </button>
        <span className="rounded-full bg-slate-900 px-3 py-1 text-[11px] font-black text-amber-300">
          LIVE ORDER • {order.id}
        </span>
      </div>

      {/* Sleek App Status Banner */}
      <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-rose-950 p-3.5 text-white shadow-md sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                {isCancelled
                  ? 'Cancelled'
                  : isDelivered
                  ? 'Delivered'
                  : `~${order.etaMinutes || 15} mins ETA`}
              </span>
              {order.orderedVia === 'voice' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                  <Mic className="h-2.5 w-2.5" />
                  Voice
                </span>
              )}
              <span className="text-[10px] font-semibold text-slate-400 sm:hidden">
                • {order.id}
              </span>
            </div>
            <h1 className="mt-1.5 font-display text-base font-black leading-snug sm:text-xl">
              {isCancelled
                ? 'This order was cancelled'
                : isDelivered
                ? 'Delivered safely to your doorstep'
                : order.deliveryStatus === 'arriving'
                ? `${order.captainName} gate ke paas pahunch rahe hain!`
                : order.deliveryStatus === 'out_for_delivery'
                ? `${order.captainName} order lekar nikal chuke hain`
                : order.restaurantStatus === 'ready'
                ? 'Khana pack ho gaya hai • Captain picking up'
                : order.restaurantStatus === 'accepted'
                ? 'Kitchen mein fresh taiyaar ho raha hai'
                : 'Restaurant ke confirmation ka wait ho raha hai'}
            </h1>
            <p className="mt-0.5 text-[11px] text-slate-300">
              {new Date(order.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}{' '}
              • {order.paymentMethod}
            </p>
          </div>

          <div className="shrink-0 rounded-xl bg-white/10 px-3 py-1.5 text-right">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-300">Total</p>
            <p className="font-display text-lg font-black text-amber-300 sm:text-xl">
              ₹{order.total}
            </p>
          </div>
        </div>

        {/* Compact 1-Line AI Spoken Update Strip */}
        {latestNotif && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-white/10 px-3 py-2">
            <p className="min-w-0 flex-1 truncate text-[11px] text-slate-100">
              <span className="font-bold text-amber-300">AI: </span>
              “{latestNotif.spokenMessage}”
            </p>
            <button
              type="button"
              onClick={() => speakAnnouncement(latestNotif.spokenMessage)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-300"
            >
              <Volume2 className="h-3 w-3" />
              Sunein
            </button>
          </div>
        )}
      </div>

      {/* Horizontal Connected 5-Step Progress Strip */}
      {!isCancelled && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Live Order Progress
            </h2>
            <span className="text-[11px] font-bold text-[#E11D48]">
              {STAGES[currentStageIndex]?.label}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5 sm:gap-3">
            {STAGES.map((stage, idx) => {
              const completed = idx <= currentStageIndex;
              const active = idx === currentStageIndex && !isDelivered;
              return (
                <div key={stage.key} className="flex flex-col items-center text-center">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-full sm:h-9 sm:w-9 ${
                      completed ? 'bg-[#E11D48] text-white' : 'bg-slate-100 text-slate-400'
                    } ${active ? 'ring-3 ring-rose-200' : ''}`}
                  >
                    {stage.icon}
                  </div>
                  <p
                    className={`mt-1 text-[10px] font-bold leading-tight sm:text-xs ${
                      completed ? 'text-slate-900' : 'text-slate-400'
                    }`}
                  >
                    {stage.label}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Items + Bill + Captain & Address */}
      <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-4">
          <h3 className="mb-2.5 font-display text-sm font-extrabold text-slate-950">
            Items ({order.items.reduce((s, e) => s + e.quantity, 0)})
          </h3>
          <div className="space-y-2">
            {order.items.map(({ item, quantity }) => (
              <div
                key={item.id}
                className="flex items-center gap-2.5 rounded-xl bg-slate-50 p-2"
              >
                <img
                  src={item.image}
                  alt={item.name}
                  className="h-11 w-11 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                    {quantity} × {item.name}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">{item.storeName}</p>
                </div>
                <span className="text-xs font-extrabold text-slate-900 sm:text-sm">
                  ₹{item.price * quantity}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Item Subtotal</span>
              <span className="font-semibold text-slate-900">₹{order.subtotal}</span>
            </div>
            <div className="flex justify-between">
              <span>Delivery Fee</span>
              <span className="font-semibold text-emerald-600">
                {order.deliveryFee === 0 ? 'FREE' : `₹${order.deliveryFee}`}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-1.5 text-sm font-black text-slate-950">
              <span>Grand Total</span>
              <span>₹{order.total}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-4">
          <div className="space-y-2.5">
            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-2.5 text-xs">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]" />
              <div className="min-w-0">
                <p className="font-bold text-slate-900">{order.address.label}</p>
                <p className="mt-0.5 text-[11px] text-slate-600">{order.address.detail}</p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-slate-950 px-3 py-2.5 text-white">
              <div className="flex items-center gap-2.5 text-xs">
                <Bike className="h-4 w-4 text-amber-300" />
                <div>
                  <p className="font-extrabold text-amber-300">{order.captainName}</p>
                  <p className="text-[11px] text-slate-300">{order.captainVehicle}</p>
                </div>
              </div>
              {!isDelivered && !isCancelled && (
                <a
                  href={`tel:${order.captainPhone}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-white/25"
                >
                  <Phone className="h-3 w-3 text-amber-300" />
                  Call
                </a>
              )}
            </div>

            {order.voiceTranscript && (
              <div className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
                <span className="font-bold">Voice:</span> “{order.voiceTranscript}”
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-1">
            {canCancel && (
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancel}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-extrabold text-red-700 hover:bg-red-100 disabled:opacity-50"
              >
                <Clock className="h-3.5 w-3.5" />
                {cancelling ? 'Cancelling...' : 'Cancel Order'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onReorder(order.items)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E11D48] px-3 py-2.5 text-xs font-extrabold text-white hover:bg-rose-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reorder Items
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
