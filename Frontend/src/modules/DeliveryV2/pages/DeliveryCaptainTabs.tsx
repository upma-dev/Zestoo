import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Briefcase,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  Gift,
  HelpCircle,
  IndianRupee,
  LayoutGrid,
  LogOut,
  Receipt,
  ShieldCheck,
  Star,
  Ticket,
  User,
  Wallet,
  X,
} from 'lucide-react';
import {
  AuthAccount,
  DeliveryTransaction,
  DeliveryWalletSummary,
  OrderRecord,
} from '../../../types';
import {
  depositDeliveryCashViaApi,
  fetchDeliveryWalletFromApi,
  withdrawDeliveryPocketViaApi,
} from '../../../services/api';

/* =========================================================
 * TAB 2: POCKET (Eqosy PocketV2 Exact Structure)
 * ========================================================= */
interface PocketTabProps {
  onToast: (msg: string) => void;
}

export const DeliveryPocketTab: React.FC<PocketTabProps> = ({ onToast }) => {
  const [wallet, setWallet] = useState<DeliveryWalletSummary>({
    isOnline: true,
    pocketBalance: 1450,
    cashInHand: 420,
    totalCashLimit: 2500,
    availableCashLimit: 2080,
    lastPayoutAmount: 3200,
    lastPayoutDate: new Date().toISOString(),
    targetOrders: 12,
    targetBonus: 600,
    weeklyEarnings: 1450,
    completedCount: 4,
  });
  const [transactions, setTransactions] = useState<DeliveryTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [showStatementModal, setShowStatementModal] = useState(false);
  const [depositAmt, setDepositAmt] = useState('');
  const [withdrawAmt, setWithdrawAmt] = useState('');
  const [busy, setBusy] = useState(false);

  const loadWallet = async () => {
    setLoading(true);
    try {
      const res = await fetchDeliveryWalletFromApi();
      if (res) {
        setWallet(res.wallet);
        setTransactions(res.transactions);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadWallet();
  }, []);

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(depositAmt);
    if (!amt || amt <= 0) return;
    setBusy(true);
    try {
      const res = await depositDeliveryCashViaApi(amt);
      if (res.error) {
        onToast(res.error);
      } else if (res.wallet) {
        setWallet(res.wallet);
        if (res.transactions) setTransactions(res.transactions);
        setShowDepositModal(false);
        setDepositAmt('');
        onToast(`₹${amt} cash limit deposit settled!`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawAmt);
    if (!amt || amt <= 0) return;
    setBusy(true);
    try {
      const res = await withdrawDeliveryPocketViaApi(amt);
      if (res.error) {
        onToast(res.error);
      } else if (res.wallet) {
        setWallet(res.wallet);
        if (res.transactions) setTransactions(res.transactions);
        setShowWithdrawModal(false);
        setWithdrawAmt('');
        onToast(`₹${amt} payout transferred to bank!`);
      }
    } finally {
      setBusy(false);
    }
  };

  const getWeekRange = () => {
    const now = new Date();
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay());
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const fmt = (d: Date) => `${d.getDate()} ${d.toLocaleString('en-US', { month: 'short' })}`;
    return `${fmt(start)} - ${fmt(end)}`;
  };

  const ordersProgress = Math.min(1, wallet.completedCount / Math.max(1, wallet.targetOrders));
  const earningsProgress = Math.min(1, wallet.weeklyEarnings / Math.max(1, wallet.targetBonus * 3));
  const circumference = 2 * Math.PI * 42;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F1F5F9]">
        <p className="text-xs font-bold text-slate-500">Loading Pocket...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] pb-28">
      {/* 1. Bank Details Status Strip */}
      <div className="flex items-center gap-3 border-b border-amber-200 bg-amber-300/90 px-4 py-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-amber-300 shadow-sm">
          <FileText className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-extrabold text-slate-950">Instant Payout Active</h3>
          <p className="truncate text-xs font-medium text-slate-800">
            Bank A/C verified • Zero-fee weekly &amp; instant transfers
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setWithdrawAmt(String(wallet.pocketBalance));
            setShowWithdrawModal(true);
          }}
          className="rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-extrabold text-amber-300"
        >
          Payout
        </button>
      </div>

      <div className="mx-auto max-w-2xl space-y-5 px-4 py-5">
        {/* 2. Weekly Earnings Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xs">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-widest text-slate-500">
            Earnings: {getWeekRange()}
          </p>
          <h2 className="font-display text-4xl font-black tracking-tight text-slate-950">
            ₹{wallet.weeklyEarnings}
          </h2>
          <p className="mt-1 text-xs font-semibold text-teal-700">
            {wallet.completedCount} trips completed this cycle
          </p>
        </div>

        {/* 3. Earnings Guarantee Dual-Ring Card (Eqosy PocketV2 Structure) */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex items-center justify-between bg-[#0F172A] p-4">
            <div>
              <h3 className="font-display text-base font-black text-white">Earnings Guarantee</h3>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Valid till Sunday
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-teal-400">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-400" />
                  Live
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/10 px-4 py-2 text-center">
              <p className="font-display text-lg font-black leading-none text-amber-300">
                ₹{wallet.targetBonus}
              </p>
              <p className="mt-0.5 text-[9px] font-bold uppercase text-slate-300">
                {wallet.targetOrders} orders bonus
              </p>
            </div>
          </div>

          <div className="flex items-center justify-around gap-6 p-6">
            {/* Orders Circle */}
            <div className="flex flex-col items-center">
              <div className="relative h-24 w-24">
                <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="#e2e8f0" strokeWidth="8" />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="#0F172A"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - ordersProgress)}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-lg font-black text-slate-950">
                    {wallet.completedCount}
                  </span>
                  <span className="text-[9px] font-bold uppercase text-slate-400">
                    of {wallet.targetOrders}
                  </span>
                </div>
              </div>
              <p className="mt-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Orders Done
              </p>
            </div>

            {/* Earnings Circle */}
            <div className="flex flex-col items-center">
              <div className="relative h-24 w-24">
                <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="#e2e8f0" strokeWidth="8" />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="#0D9488"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - earningsProgress)}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center px-2">
                  <span className="font-display text-base font-black text-slate-950">
                    ₹{wallet.weeklyEarnings}
                  </span>
                  <HelpCircle className="mt-0.5 h-3 w-3 text-slate-400" />
                </div>
              </div>
              <p className="mt-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Earned Yet
              </p>
            </div>
          </div>
        </div>

        {/* 4. Pocket Action Buttons Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <button
            type="button"
            onClick={() => {
              setWithdrawAmt(String(wallet.pocketBalance));
              setShowWithdrawModal(true);
            }}
            className="flex w-full items-center justify-between border-b border-slate-100 p-5 text-left hover:bg-slate-50"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-900">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <span className="block text-sm font-extrabold text-slate-900">Pocket balance</span>
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-400">
                  Withdrawal Hub
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-display text-base font-black text-slate-950">
                ₹{wallet.pocketBalance}
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setShowStatementModal(true)}
            className="flex w-full items-center justify-between border-b border-slate-100 p-5 text-left hover:bg-slate-50"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-900">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <span className="block text-sm font-extrabold text-slate-900">
                  Available cash limit
                </span>
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-400">
                  Cash in hand: ₹{wallet.cashInHand}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-display text-base font-black text-slate-950">
                ₹{wallet.availableCashLimit}
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </div>
          </button>

          <div className="p-4">
            <button
              type="button"
              onClick={() => {
                setDepositAmt(String(wallet.cashInHand || ''));
                setShowDepositModal(true);
              }}
              className="w-full rounded-xl bg-[#0D9488] py-3.5 text-sm font-extrabold text-white shadow-md hover:bg-teal-700"
            >
              Deposit Cash
            </button>
          </div>
        </div>

        {/* 5. 2x2 More Services Grid */}
        <div className="grid grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => setShowStatementModal(true)}
            className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs hover:bg-slate-50"
          >
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600">
              <IndianRupee className="h-5 w-5" />
            </div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Last Payout
            </p>
            <p className="mt-1 font-display text-lg font-black text-slate-950">
              ₹{wallet.lastPayoutAmount}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setShowDepositModal(true)}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs hover:bg-slate-50"
          >
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-teal-100 bg-teal-50 text-teal-600">
              <Receipt className="h-5 w-5" />
            </div>
            <p className="text-sm font-extrabold text-slate-900">Limit Settlement</p>
          </button>

          <button
            type="button"
            onClick={() => setShowStatementModal(true)}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs hover:bg-slate-50"
          >
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-rose-100 bg-rose-50 text-[#E11D48]">
              <FileText className="h-5 w-5" />
            </div>
            <p className="text-sm font-extrabold text-slate-900">Deduction List</p>
          </button>

          <button
            type="button"
            onClick={() => setShowStatementModal(true)}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs hover:bg-slate-50"
          >
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-amber-100 bg-amber-50 text-amber-600">
              <LayoutGrid className="h-5 w-5" />
            </div>
            <p className="text-sm font-extrabold text-slate-900">Pocket statement</p>
          </button>
        </div>
      </div>

      {/* Deposit Cash Bottom Sheet */}
      {showDepositModal && (
        <div
          onClick={() => setShowDepositModal(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[2rem] bg-white p-6 pb-10 shadow-2xl"
          >
            <div className="mx-auto mb-6 h-1.5 w-14 rounded-full bg-slate-200" />
            <h3 className="text-center font-display text-xl font-black text-slate-950">
              Deposit Cash
            </h3>
            <p className="mt-1 text-center text-xs font-bold uppercase tracking-wider text-slate-400">
              Cash in hand: ₹{wallet.cashInHand}
            </p>
            <form onSubmit={handleDeposit} className="mt-5 space-y-4">
              <input
                type="number"
                required
                min={1}
                max={wallet.cashInHand || 0}
                value={depositAmt}
                onChange={(e) => setDepositAmt(e.target.value)}
                placeholder="Enter amount (₹)"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-lg font-bold outline-none focus:border-[#0D9488]"
              />
              <button
                type="submit"
                disabled={busy || wallet.cashInHand <= 0}
                className="w-full rounded-2xl bg-[#0D9488] py-4 text-sm font-black text-white shadow-lg disabled:opacity-40"
              >
                {busy ? 'Processing...' : 'Proceed to Deposit'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Withdraw Payout Bottom Sheet */}
      {showWithdrawModal && (
        <div
          onClick={() => setShowWithdrawModal(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[2rem] bg-white p-6 pb-10 shadow-2xl"
          >
            <div className="mx-auto mb-6 h-1.5 w-14 rounded-full bg-slate-200" />
            <h3 className="text-center font-display text-xl font-black text-slate-950">
              Withdraw Pocket Balance
            </h3>
            <p className="mt-1 text-center text-xs font-bold text-slate-500">
              Available: ₹{wallet.pocketBalance}
            </p>
            <form onSubmit={handleWithdraw} className="mt-5 space-y-4">
              <input
                type="number"
                required
                min={1}
                max={wallet.pocketBalance}
                value={withdrawAmt}
                onChange={(e) => setWithdrawAmt(e.target.value)}
                placeholder="Enter payout amount (₹)"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-lg font-bold outline-none focus:border-[#0F172A]"
              />
              <button
                type="submit"
                disabled={busy || wallet.pocketBalance <= 0}
                className="w-full rounded-2xl bg-[#0F172A] py-4 text-sm font-black text-amber-300 shadow-lg disabled:opacity-40"
              >
                {busy ? 'Transferring...' : 'Transfer to Bank Now'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Pocket Statement Modal */}
      {showStatementModal && (
        <div
          onClick={() => setShowStatementModal(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80vh] w-full max-w-md flex-col rounded-t-[2rem] bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-black text-slate-950">Pocket Statement</h3>
              <button
                type="button"
                onClick={() => setShowStatementModal(false)}
                className="rounded-full bg-slate-100 p-2 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto">
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">{tx.title}</p>
                    <p className="text-[10px] text-slate-400">
                      {new Date(tx.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span className="font-display text-sm font-black text-teal-700">
                    ₹{tx.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================
 * TAB 3: TRIP HISTORY (Eqosy HistoryV2 Exact Structure)
 * ========================================================= */
interface HistoryTabProps {
  orders: OrderRecord[];
  onBackFeed: () => void;
}

export const DeliveryHistoryTab: React.FC<HistoryTabProps> = ({ orders, onBackFeed }) => {
  const [activeTab, setActiveTab] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [statusFilter, setStatusFilter] = useState<'ALL TRIPS' | 'Completed' | 'Active'>('ALL TRIPS');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showBonusModal, setShowBonusModal] = useState(false);

  const filteredTrips = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter === 'Completed' && o.stage !== 'delivered') return false;
      if (statusFilter === 'Active' && (o.stage === 'delivered' || o.stage === 'cancelled')) {
        return false;
      }
      return true;
    });
  }, [orders, statusFilter]);

  const metrics = useMemo(() => {
    let cod = 0;
    let earnings = 0;
    for (const o of filteredTrips) {
      if (o.stage === 'delivered') {
        earnings += Math.max(35, Math.round((o.total || 200) * 0.12));
        if (o.paymentMethod.toLowerCase().includes('cash')) {
          cod += o.total;
        }
      }
    }
    return { cod, earnings };
  }, [filteredTrips]);

  return (
    <div className="min-h-screen bg-white pb-28">
      {/* 1. Header (Eqosy HistoryV2 Dark Header) */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-[#0F172A] px-5 py-3.5 text-white">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onBackFeed}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-display text-lg font-black uppercase tracking-tight">
              Trip History
            </h1>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Your delivery milestones
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowBonusModal(true)}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-teal-400/30 bg-teal-500/15 text-teal-300"
          title="Incentive Records"
        >
          <Gift className="h-5 w-5" />
        </button>
      </div>

      {/* 2. Daily / Weekly / Monthly Tabs */}
      <div className="flex items-center gap-8 border-b border-slate-100 bg-white px-5">
        {(['daily', 'weekly', 'monthly'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setActiveTab(t)}
            className={`relative py-3.5 text-sm font-bold capitalize ${
              activeTab === t ? 'text-[#0D9488]' : 'text-slate-400'
            }`}
          >
            {t}
            {activeTab === t && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0D9488]" />
            )}
          </button>
        ))}
      </div>

      {/* 3. Filter Controls */}
      <div className="mx-auto flex max-w-2xl gap-3 px-4 py-4">
        <div className="flex flex-1 items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800">
          <span>
            {activeTab === 'daily'
              ? 'Today'
              : activeTab === 'weekly'
              ? 'This Week'
              : 'This Month'}
          </span>
          <ChevronDown className="h-4 w-4 text-slate-400" />
        </div>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'ALL TRIPS' | 'Completed' | 'Active')
          }
          className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 outline-none"
        >
          <option value="ALL TRIPS">ALL TRIPS</option>
          <option value="Completed">Completed</option>
          <option value="Active">Active</option>
        </select>
      </div>

      {/* 4. Summary Banner + Trip Cards */}
      <div className="mx-auto max-w-2xl space-y-4 px-4">
        <div className="flex items-center justify-between rounded-2xl border border-teal-100 bg-teal-50/70 p-5">
          <div>
            <p className="text-[11px] font-bold text-[#0D9488]">COD Collected</p>
            <h3 className="font-display text-xl font-black text-slate-950">₹{metrics.cod}</h3>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-bold text-[#0D9488]">Earnings</p>
            <h3 className="font-display text-xl font-black text-slate-950">
              ₹{metrics.earnings}
            </h3>
          </div>
        </div>

        {filteredTrips.length === 0 ? (
          <div className="py-16 text-center">
            <Clock className="mx-auto mb-3 h-10 w-10 text-slate-200" />
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
              No Trips Recorded
            </p>
          </div>
        ) : (
          filteredTrips.map((trip) => {
            const isCompleted = trip.stage === 'delivered';
            const isCancelled = trip.stage === 'cancelled';
            const isCod = trip.paymentMethod.toLowerCase().includes('cash');
            const payout = Math.max(35, Math.round((trip.total || 200) * 0.12));
            const basePay = 25;
            const distancePay = Math.max(10, payout - basePay);
            const open = expandedId === trip.id;

            return (
              <div
                key={trip.id}
                className="rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-sm"
              >
                <div className="mb-2 flex items-start justify-between">
                  <div>
                    <h4 className="font-display text-base font-extrabold text-slate-950">
                      {trip.id}
                    </h4>
                    <p className="text-xs font-semibold text-slate-500">
                      {trip.items[0]?.item.storeName || 'Zestoo Partner'}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">
                      {trip.items.map((e) => `${e.quantity}x ${e.item.name}`).join(', ')}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-extrabold ${
                      isCompleted
                        ? 'text-[#0D9488]'
                        : isCancelled
                        ? 'text-red-500'
                        : 'text-amber-600'
                    }`}
                  >
                    {isCompleted ? 'Completed' : isCancelled ? 'Cancelled' : 'Active'}
                  </span>
                </div>

                <div className="my-3 flex gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                      isCod ? 'bg-amber-50 text-amber-700' : 'bg-teal-50 text-[#0D9488]'
                    }`}
                  >
                    {isCod ? 'COD' : 'Online'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3">
                  <div>
                    <p className="text-[11px] font-medium text-slate-400">Time</p>
                    <p className="text-xs font-bold text-slate-900">
                      {new Date(trip.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-[11px] font-medium text-slate-400">
                      {isCod ? 'COD' : 'Paid online'}
                    </p>
                    <p className="text-xs font-bold text-slate-900">
                      {isCod ? `₹${trip.total}` : 'No cash'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] font-medium text-slate-400">Earning</p>
                    <button
                      type="button"
                      onClick={() => setExpandedId(open ? null : trip.id)}
                      className="ml-auto inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-extrabold text-slate-950"
                    >
                      ₹{payout}
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-[#0D9488] transition-transform ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {open && (
                  <div className="mt-4 rounded-2xl border border-teal-100 bg-teal-50/40 p-4 text-xs">
                    <p className="mb-2 font-bold uppercase tracking-wider text-[#0D9488]">
                      Earning Breakdown
                    </p>
                    <div className="space-y-1.5">
                      <div className="flex justify-between rounded-lg bg-white px-3 py-1.5">
                        <span className="text-slate-600">Base Pay</span>
                        <span className="font-bold text-[#0D9488]">₹{basePay}</span>
                      </div>
                      <div className="flex justify-between rounded-lg bg-white px-3 py-1.5">
                        <span className="text-slate-600">Distance Pay</span>
                        <span className="font-bold text-[#0D9488]">₹{distancePay}</span>
                      </div>
                      <div className="flex justify-between border-t border-teal-100 pt-2 font-black text-slate-950">
                        <span>Total Earned</span>
                        <span>₹{payout}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Incentive Records Drawer */}
      {showBonusModal && (
        <div
          onClick={() => setShowBonusModal(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[2rem] bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
                  <Gift className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-black text-slate-950">
                    Incentive Records
                  </h3>
                  <p className="text-xs text-slate-500">Extra bonuses credited by team</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBonusModal(false)}
                className="rounded-full bg-slate-100 p-2 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 flex items-center justify-between">
              <div>
                <p className="font-display text-lg font-black text-slate-950">₹250</p>
                <p className="text-xs text-slate-600">Weekend Peak Hour Bonus</p>
              </div>
              <span className="rounded-full bg-teal-100 px-3 py-1 text-[10px] font-bold text-[#0D9488]">
                CREDITED
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowBonusModal(false)}
              className="mt-5 w-full rounded-2xl bg-[#0F172A] py-3.5 text-sm font-extrabold text-amber-300"
            >
              Okay, Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================
 * TAB 4: PROFILE (Eqosy ProfileV2 Exact Structure)
 * ========================================================= */
interface ProfileTabProps {
  account: AuthAccount;
  completedCount: number;
  onOpenHistory: () => void;
  onNavigateUserApp: () => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

export const DeliveryProfileTab: React.FC<ProfileTabProps> = ({
  account,
  completedCount,
  onOpenHistory,
  onNavigateUserApp,
  onLogout,
  onToast,
}) => {
  const [showReviews, setShowReviews] = useState(false);

  return (
    <div className="min-h-screen bg-[#F1F5F9] pb-28">
      {/* Profile Header Block */}
      <div className="bg-white p-5 shadow-2xs">
        <div className="mx-auto flex max-w-2xl items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-2xl font-black text-slate-950">{account.name}</h2>
              <ChevronRight className="h-5 w-5 text-slate-400" />
            </div>
            <p className="mt-1 text-xs font-bold text-slate-500">
              ID: {account.id.toUpperCase()} • {account.vehicleType || 'EV Scooter'} (
              {account.vehicleNumber || 'DL 8S ZT 2091'})
            </p>
          </div>
          <div className="relative">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-slate-200 bg-slate-100 text-slate-600">
              <User className="h-8 w-8" />
            </div>
            <div className="absolute bottom-0 right-0 rounded-full border-2 border-white bg-white p-1.5 shadow-sm">
              <Briefcase className="h-3.5 w-3.5 text-slate-700" />
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-2xl space-y-4 px-4 py-5">
        {/* 2-Column Quick Cards */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onOpenHistory}
            className="flex flex-col items-center gap-2 rounded-2xl bg-white p-4 shadow-2xs hover:bg-slate-50"
          >
            <div className="rounded-full bg-slate-100 p-3">
              <Bike className="h-5 w-5 text-slate-700" />
            </div>
            <span className="text-xs font-extrabold text-slate-900">
              Trips history ({completedCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowReviews(true)}
            className="flex flex-col items-center gap-2 rounded-2xl bg-white p-4 shadow-2xs hover:bg-slate-50"
          >
            <div className="rounded-full bg-amber-50 p-3">
              <Star className="h-5 w-5 fill-amber-500 text-amber-500" />
            </div>
            <span className="text-xs font-extrabold text-slate-900">
              Ratings &amp; Reviews (4.9 ★)
            </span>
          </button>
        </div>

        {/* Share & Earn */}
        <div className="flex items-center justify-between gap-4 rounded-2xl bg-white p-4 shadow-2xs">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Share &amp; Earn ₹500</h3>
            <p className="text-xs text-slate-500">
              Invite friends to join the Zestoo delivery fleet.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onToast('Referral invite link copied!')}
            className="rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-amber-300"
          >
            Share
          </button>
        </div>

        {/* List Rows */}
        <button
          type="button"
          onClick={() => onToast('Performance score: 98% On-Time!')}
          className="flex w-full items-center justify-between rounded-2xl bg-white p-4 shadow-2xs"
        >
          <div className="flex items-center gap-3">
            <Ticket className="h-5 w-5 text-slate-700" />
            <span className="text-sm font-bold text-slate-900">Performance &amp; penalties</span>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-300" />
        </button>

        <div>
          <h3 className="mb-2 px-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
            Support &amp; App Switch
          </h3>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onToast('Support helpline: 1800-ZESTOO-99')}
              className="flex w-full items-center justify-between rounded-2xl bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center gap-3">
                <Ticket className="h-5 w-5 text-slate-700" />
                <span className="text-sm font-bold text-slate-900">Support tickets</span>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-300" />
            </button>

            <button
              type="button"
              onClick={onNavigateUserApp}
              className="flex w-full items-center justify-between rounded-2xl bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center gap-3">
                <Compass className="h-5 w-5 text-[#0D9488]" />
                <span className="text-sm font-bold text-slate-900">Open Customer App (/)</span>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-300" />
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="flex w-full items-center justify-between rounded-2xl border border-red-100 bg-white p-4 text-red-600 shadow-2xs"
            >
              <div className="flex items-center gap-3">
                <LogOut className="h-5 w-5" />
                <span className="text-sm font-bold">Logout</span>
              </div>
              <ArrowRight className="h-4 w-4 text-red-300" />
            </button>
          </div>
        </div>
      </div>

      {showReviews && (
        <div
          onClick={() => setShowReviews(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-base font-black text-slate-900">
                Captain Ratings (4.9 ★)
              </h3>
              <button
                type="button"
                onClick={() => setShowReviews(false)}
                className="rounded-full bg-slate-100 p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              “Super polite captain and delivered piping hot right on time!” — Ananya S.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
