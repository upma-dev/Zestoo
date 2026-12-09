import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  MapPin,
  Mic,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { CartEntry, PaymentMethod, SavedAddress } from '../../../../types';

interface CartCheckoutPageProps {
  cart: CartEntry[];
  addresses: SavedAddress[];
  selectedAddress: SavedAddress;
  onSelectAddress: (addr: SavedAddress) => void;
  paymentMethod: PaymentMethod;
  onSelectPayment: (method: PaymentMethod) => void;
  walletBalance: number;
  onUpdateQty: (itemId: string, delta: number) => void;
  onClearCart: () => void;
  onPlaceManualOrder: (note?: string, sendCutlery?: boolean) => Promise<void>;
  onVoiceAnnounceAndAutoOrder: () => void;
  onExploreMenu: () => void;
  onManageAddresses: () => void;
}

const PAYMENT_OPTIONS: PaymentMethod[] = ['Zestoo Wallet', 'UPI Instant', 'Cash on Delivery'];

export const CartCheckoutPage: React.FC<CartCheckoutPageProps> = ({
  cart,
  addresses,
  selectedAddress,
  onSelectAddress,
  paymentMethod,
  onSelectPayment,
  walletBalance,
  onUpdateQty,
  onClearCart,
  onPlaceManualOrder,
  onVoiceAnnounceAndAutoOrder,
  onExploreMenu,
  onManageAddresses,
}) => {
  const [note, setNote] = useState('');
  const [sendCutlery, setSendCutlery] = useState(true);
  const [placing, setPlacing] = useState(false);

  const subtotal = cart.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);
  const deliveryFee = subtotal >= 199 || subtotal === 0 ? 0 : 25;
  const total = subtotal + deliveryFee;

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200/80 bg-white p-7 text-center shadow-xs sm:rounded-3xl sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-[#E11D48]">
          <ShoppingBag className="h-7 w-7" />
        </div>
        <h2 className="mt-3 font-display text-lg font-black text-slate-900 sm:text-xl">
          Your Cart is Empty
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Add dishes from menu or speak into the Mic to order automatically!
        </p>
        <button
          type="button"
          onClick={onExploreMenu}
          className="mt-4 rounded-xl bg-[#E11D48] px-5 py-2.5 text-xs font-extrabold text-white"
        >
          Browse Menu
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-3 sm:space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onExploreMenu}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Add Items
        </button>
        <button
          type="button"
          onClick={onClearCart}
          className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear
        </button>
      </div>

      <div className="grid gap-3.5 sm:gap-4 md:grid-cols-5">
        <div className="space-y-3 sm:space-y-4 md:col-span-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:rounded-3xl sm:p-4">
            <h1 className="mb-2.5 font-display text-base font-black text-slate-950 sm:text-lg">
              Cart Items ({cart.reduce((s, e) => s + e.quantity, 0)})
            </h1>
            <div className="divide-y divide-slate-100">
              {cart.map(({ item, quantity }) => (
                <div key={item.id} className="flex items-center gap-2.5 py-2.5 first:pt-0 last:pb-0">
                  <img
                    src={item.image}
                    alt={item.name}
                    className="h-12 w-12 rounded-xl object-cover sm:h-14 sm:w-14"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                      {item.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {item.storeName} • ₹{item.price}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 rounded-xl bg-slate-950 p-1 text-white">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.id, -1)}
                      className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-800"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-5 text-center text-xs font-bold text-amber-300">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.id, 1)}
                      className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-400 text-slate-950"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:rounded-3xl sm:p-4">
            <label className="block text-xs font-bold text-slate-700">
              Kitchen &amp; Delivery Instructions
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Ring doorbell once, make spicy..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs outline-none focus:border-[#E11D48]"
            />
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={sendCutlery}
                onChange={(e) => setSendCutlery(e.target.checked)}
                className="accent-[#E11D48]"
              />
              Send cutlery & tissues with order
            </label>
          </div>
        </div>

        <div className="space-y-3 sm:space-y-4 md:col-span-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:rounded-3xl sm:p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-[#E11D48]" />
                Deliver To
              </p>
              <button
                type="button"
                onClick={onManageAddresses}
                className="text-[11px] font-bold text-[#E11D48] hover:underline"
              >
                + Add / Edit
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {addresses.map((addr) => (
                <button
                  key={addr.id}
                  type="button"
                  onClick={() => onSelectAddress(addr)}
                  className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${
                    selectedAddress.id === addr.id
                      ? 'border-[#E11D48] bg-rose-50 text-[#E11D48]'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  {addr.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-600">{selectedAddress.detail}</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:rounded-3xl sm:p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                Payment
              </p>
              <span className="text-[11px] font-bold text-slate-600">
                Wallet: ₹{walletBalance}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PAYMENT_OPTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onSelectPayment(m)}
                  className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${
                    paymentMethod === m
                      ? 'border-slate-950 bg-slate-950 text-amber-300'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:rounded-3xl sm:p-4">
            <div className="flex justify-between text-xs text-slate-600">
              <span>Item Total</span>
              <span className="font-semibold text-slate-900">₹{subtotal}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-600">
              <span>Delivery Fee</span>
              <span className="font-semibold text-emerald-600">
                {deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-black text-slate-950">
              <span>To Pay</span>
              <span>₹{total}</span>
            </div>

            <button
              type="button"
              onClick={onVoiceAnnounceAndAutoOrder}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-amber-300 hover:bg-slate-800"
            >
              <Mic className="h-4 w-4" />
              Speak & Auto-Confirm
            </button>
            <button
              type="button"
              disabled={placing}
              onClick={async () => {
                setPlacing(true);
                try {
                  await onPlaceManualOrder(note, sendCutlery);
                } finally {
                  setPlacing(false);
                }
              }}
              className="flex w-full items-center justify-between rounded-2xl bg-[#E11D48] px-5 py-3.5 text-sm font-extrabold text-white shadow-md hover:bg-rose-700 disabled:opacity-50"
            >
              <span>{placing ? 'Placing Order...' : `Place Order • ₹${total}`}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
