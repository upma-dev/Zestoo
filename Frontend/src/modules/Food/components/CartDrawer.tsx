import React from 'react';
import {
  ArrowRight,
  MapPin,
  Mic,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { CartEntry, PaymentMethod, SavedAddress } from '../../../types';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartEntry[];
  addresses?: SavedAddress[];
  selectedAddress: SavedAddress;
  onSelectAddress: (addr: SavedAddress) => void;
  paymentMethod: PaymentMethod;
  onSelectPayment: (method: PaymentMethod) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onClearCart: () => void;
  onPlaceManualOrder: () => void;
  onVoiceAnnounceAndAutoOrder: () => void;
}

const PAYMENT_OPTIONS: PaymentMethod[] = ['Zestoo Wallet', 'UPI Instant', 'Cash on Delivery'];

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  addresses = [],
  selectedAddress,
  onSelectAddress,
  paymentMethod,
  onSelectPayment,
  onUpdateQty,
  onClearCart,
  onPlaceManualOrder,
  onVoiceAnnounceAndAutoOrder,
}) => {
  if (!isOpen) return null;

  const subtotal = cart.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);
  const deliveryFee = subtotal >= 199 || subtotal === 0 ? 0 : 25;
  const total = subtotal + deliveryFee;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-950">Your Zestoo Cart</h2>
              <p className="text-xs text-slate-500">
                {cart.reduce((s, e) => s + e.quantity, 0)} items • Free delivery ₹199+
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {cart.length > 0 && (
              <button
                type="button"
                onClick={onClearCart}
                title="Clear cart"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-slate-100 p-2 text-slate-600 transition hover:bg-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-50 text-amber-500">
                <ShoppingBag className="h-10 w-10" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
                Cart abhi khali hai
              </h3>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Menu se items add karein ya mic dabakar bolne se direct automatic order lagayein!
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 rounded-2xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
              >
                Explore Menu
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                {cart.map(({ item, quantity }) => (
                  <div key={item.id} className="flex items-center gap-3 p-3">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="h-14 w-14 rounded-xl bg-slate-100 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate font-display text-sm font-bold text-slate-900">
                        {item.name}
                      </h4>
                      <p className="text-xs text-slate-500">
                        ₹{item.price} • {item.eta}
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-xl bg-slate-950 p-1 text-white">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.id, -1)}
                        className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-5 text-center text-xs font-bold text-amber-300">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.id, 1)}
                        className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-amber-500" />
                  Delivery Address
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {addresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => onSelectAddress(addr)}
                      className={`rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                        selectedAddress.id === addr.id
                          ? 'border-slate-950 bg-amber-50 font-bold text-slate-950'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {addr.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-slate-600">{selectedAddress.detail}</p>
              </div>

              <div className="rounded-2xl border border-slate-200 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                  Payment Method
                </p>
                <div className="flex flex-wrap gap-2">
                  {PAYMENT_OPTIONS.map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => onSelectPayment(method)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        paymentMethod === method
                          ? 'border-slate-950 bg-slate-950 text-amber-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-2xl bg-slate-50 p-4 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Item Total</span>
                  <span className="font-semibold text-slate-900">₹{subtotal}</span>
                </div>
                <div className="flex justify-between">
                  <span>Zestoo Delivery Fee</span>
                  <span className="font-semibold text-emerald-600">
                    {deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-950">
                  <span>To Pay</span>
                  <span>₹{total}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {cart.length > 0 && (
          <div className="space-y-2 border-t border-slate-200 bg-white p-4">
            <button
              type="button"
              onClick={onVoiceAnnounceAndAutoOrder}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-900 bg-slate-950 px-4 py-2.5 text-xs font-bold text-amber-300 transition hover:bg-slate-800"
            >
              <Mic className="h-4 w-4" />
              Pehle Bataye &amp; Automatic Order Karein
            </button>
            <button
              type="button"
              onClick={onPlaceManualOrder}
              className="flex w-full items-center justify-between rounded-2xl bg-[#E11D48] px-5 py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-rose-700"
            >
              <span>Place Order • ₹{total}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
