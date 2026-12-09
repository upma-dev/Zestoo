import React from 'react';
import {
  CheckCircle2,
  Download,
  MapPin,
  PlusCircle,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { SavedAddress } from '../../../types';

interface WalletProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  walletBalance: number;
  onTopUp: (amount: number) => void;
  addresses?: SavedAddress[];
  selectedAddress: SavedAddress;
  onSelectAddress: (addr: SavedAddress) => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export const WalletProfileModal: React.FC<WalletProfileModalProps> = ({
  isOpen,
  onClose,
  walletBalance,
  onTopUp,
  addresses = [],
  selectedAddress,
  onSelectAddress,
  canInstallPwa,
  onInstallPwa,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="animate-float-up w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between bg-slate-950 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold">Zestoo Pay &amp; App</h2>
              <p className="text-[11px] text-slate-300">Unified Wallet • Addresses • Install App</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-800 p-2 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-2xl bg-gradient-to-br from-amber-400 via-amber-300 to-yellow-400 p-4 text-slate-950 shadow-md">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Zestoo Wallet Balance
            </p>
            <div className="mt-1 flex items-center justify-between">
              <span className="font-display text-3xl font-black">₹{walletBalance}</span>
              <button
                type="button"
                onClick={() => onTopUp(500)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-extrabold text-amber-300 transition hover:bg-slate-800"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Add ₹500
              </button>
            </div>
            <p className="mt-2 text-[11px] font-semibold text-slate-800">
              Works across Food, 10m Grocery, Rides &amp; Express Parcels
            </p>
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <MapPin className="h-3.5 w-3.5 text-amber-500" />
              Saved Delivery Locations
            </p>
            <div className="space-y-2">
              {addresses.map((addr) => {
                const selected = addr.id === selectedAddress.id;
                return (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => onSelectAddress(addr)}
                    className={`flex w-full items-center justify-between rounded-2xl border p-3 text-left transition ${
                      selected
                        ? 'border-slate-950 bg-amber-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">{addr.label}</p>
                      <p className="text-xs text-slate-500">{addr.detail}</p>
                    </div>
                    {selected && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-amber-300">
                <Smartphone className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  Use as Mobile &amp; Desktop App
                </h4>
                <p className="mt-0.5 text-xs text-slate-500">
                  {canInstallPwa
                    ? 'Install Zestoo directly on your phone or computer home screen!'
                    : 'Browser menu → "Add to Home Screen" / "Install App" se mobile app ki tarah chalayein.'}
                </p>
                {canInstallPwa && (
                  <button
                    type="button"
                    onClick={onInstallPwa}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-bold text-amber-300"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Install Zestoo App
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
