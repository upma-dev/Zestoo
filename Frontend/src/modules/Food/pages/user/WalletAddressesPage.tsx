import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  MapPin,
  Plus,
  PlusCircle,
  Trash2,
  Wallet,
} from 'lucide-react';
import { SavedAddress, WalletTransaction } from '../../../../types';
import {
  addAddressViaApi,
  deleteAddressViaApi,
  fetchWalletDetailsFromApi,
} from '../../../../services/api';

interface WalletAddressesPageProps {
  walletBalance: number;
  onTopUp: (amount: number) => Promise<void>;
  addresses: SavedAddress[];
  onAddressesChanged: (next: SavedAddress[]) => void;
  selectedAddress: SavedAddress;
  onSelectAddress: (addr: SavedAddress) => void;
  onBackHome: () => void;
}

export const WalletAddressesPage: React.FC<WalletAddressesPageProps> = ({
  walletBalance,
  onTopUp,
  addresses,
  onAddressesChanged,
  selectedAddress,
  onSelectAddress,
  onBackHome,
}) => {
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [label, setLabel] = useState('');
  const [detail, setDetail] = useState('');
  const [landmark, setLandmark] = useState('');
  const [savingAddr, setSavingAddr] = useState(false);
  const [error, setError] = useState('');

  const refreshWallet = async () => {
    const data = await fetchWalletDetailsFromApi();
    if (data) setTransactions(data.transactions);
  };

  useEffect(() => {
    void refreshWallet();
  }, [walletBalance]);

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !detail.trim()) return;
    setSavingAddr(true);
    setError('');
    try {
      const res = await addAddressViaApi({ label, detail, landmark });
      if (res.error) {
        setError(res.error);
      } else if (res.addresses) {
        onAddressesChanged(res.addresses);
        setLabel('');
        setDetail('');
        setLandmark('');
      }
    } finally {
      setSavingAddr(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    const updated = await deleteAddressViaApi(id);
    if (updated) {
      onAddressesChanged(updated);
      if (selectedAddress.id === id && updated[0]) {
        onSelectAddress(updated[0]);
      }
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-3.5 sm:space-y-4">
      <div className="hidden items-center justify-between sm:flex">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Menu
        </button>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
          Live Backend Sync
        </span>
      </div>

      <div className="grid gap-3.5 sm:gap-4 md:grid-cols-2">
        {/* Wallet + Transactions */}
        <div className="space-y-3 sm:space-y-4">
          <div className="rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-rose-950 p-4 text-white shadow-md sm:rounded-3xl sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  <Wallet className="h-3.5 w-3.5" />
                  Zestoo Pay Balance
                </div>
                <p className="mt-1 font-display text-3xl font-black sm:text-4xl">
                  ₹{walletBalance}
                </p>
              </div>
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                Instant Pay
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {[250, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => void onTopUp(amt)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-amber-400 px-3 py-2 text-xs font-black text-slate-950 hover:bg-amber-300"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  +₹{amt}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:rounded-3xl sm:p-4">
            <h2 className="mb-3 font-display text-base font-extrabold text-slate-950">
              Wallet Transactions
            </h2>
            {transactions.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No wallet transactions yet.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                          tx.type === 'credit'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-[#E11D48]'
                        }`}
                      >
                        {tx.type === 'credit' ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900">{tx.description}</p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(tx.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-black ${
                        tx.type === 'credit' ? 'text-emerald-700' : 'text-[#E11D48]'
                      }`}
                    >
                      {tx.type === 'credit' ? '+' : '-'}₹{tx.amount}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Saved Addresses + Add Address */}
        <div className="space-y-3 sm:space-y-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:rounded-3xl sm:p-4">
            <h2 className="mb-2.5 flex items-center gap-1.5 font-display text-sm font-extrabold text-slate-950 sm:text-base">
              <MapPin className="h-4 w-4 text-[#E11D48]" />
              Saved Addresses ({addresses.length})
            </h2>
            <div className="space-y-2">
              {addresses.map((addr) => {
                const selected = addr.id === selectedAddress.id;
                return (
                  <div
                    key={addr.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                      selected ? 'border-[#E11D48] bg-rose-50/60' : 'border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectAddress(addr)}
                      className="flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-slate-900">{addr.label}</span>
                        {selected && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                      </div>
                      <p className="text-xs text-slate-600">{addr.detail}</p>
                      {addr.landmark && (
                        <p className="text-[10px] text-slate-400">{addr.landmark}</p>
                      )}
                    </button>
                    {addresses.length > 1 && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteAddress(addr.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete address"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={handleAddAddress}
            className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:rounded-3xl sm:p-4"
          >
            <h3 className="font-display text-sm font-extrabold text-slate-950">
              Add New Address (Saved to Backend)
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Label (Home, Gym...)"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#E11D48]"
              />
              <input
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="Landmark (Optional)"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#E11D48]"
              />
            </div>
            <input
              type="text"
              required
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="Full Street / Flat / Sector Address"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#E11D48]"
            />
            {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={savingAddr}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-slate-950 px-4 py-2.5 text-xs font-extrabold text-amber-300 hover:bg-slate-800 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {savingAddr ? 'Saving...' : 'Save Address'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
