import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Download,
  Edit,
  FileCheck,
  FileText,
  IndianRupee,
  Info,
  LifeBuoy,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Percent,
  Plus,
  Receipt,
  Search,
  Settings,
  Star,
  Store,
  Truck,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import {
  AuthAccount,
  CatalogItem,
  RestaurantFinanceSummary,
  RestaurantSettings,
} from '../../../../types';
import {
  addRestaurantMenuItemViaApi,
  fetchRestaurantFinanceFromApi,
  fetchRestaurantMenuFromApi,
  requestRestaurantWithdrawViaApi,
  updateRestaurantMenuItemViaApi,
  updateRestaurantStatusViaApi,
} from '../../../../services/api';

/* =========================================================
 * TAB 2: INVENTORY (Eqosy HubMenu Structure)
 * ========================================================= */
interface InventoryTabProps {
  account: AuthAccount;
  onToast: (msg: string) => void;
  onCatalogSynced?: (items: CatalogItem[]) => void;
}

export const RestaurantInventoryTab: React.FC<InventoryTabProps> = ({
  account,
  onToast,
  onCatalogSynced,
}) => {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<'all' | 'out-of-stock' | 'recommended' | 'veg'>('all');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [showAddModal, setShowAddModal] = useState(false);

  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('249');
  const [newCategory, setNewCategory] = useState<'food' | 'grocery'>('food');
  const [newCuisine, setNewCuisine] = useState('Chef Special • Hot');
  const [newDesc, setNewDesc] = useState('Freshly prepared signature dish.');
  const [newVeg, setNewVeg] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchRestaurantMenuFromApi()
      .then((res) => {
        if (res) setItems(res);
      })
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(
    () => ({
      all: items.length,
      outOfStock: items.filter((i) => i.isAvailable === false).length,
      recommended: items.filter((i) => i.bestseller).length,
      veg: items.filter((i) => i.veg).length,
    }),
    [items]
  );

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (quickFilter === 'out-of-stock' && item.isAvailable !== false) return false;
      if (quickFilter === 'recommended' && !item.bestseller) return false;
      if (quickFilter === 'veg' && !item.veg) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !item.name.toLowerCase().includes(q) &&
          !item.cuisineTag.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [items, quickFilter, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, CatalogItem[]>();
    for (const item of filtered) {
      const key =
        item.category === 'food' ? 'Restaurant Food Menu' : 'Fresh & Beverages';
      map.set(key, [...(map.get(key) || []), item]);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const handleToggleAvailable = async (item: CatalogItem) => {
    const nextVal = item.isAvailable === false;
    const updated = await updateRestaurantMenuItemViaApi(item.id, { isAvailable: nextVal });
    if (updated) {
      setItems(updated);
      onCatalogSynced?.(updated);
      onToast(`${item.name} marked ${nextVal ? 'In Stock' : 'Out of Stock'}`);
    }
  };

  const handleToggleBestseller = async (item: CatalogItem) => {
    const updated = await updateRestaurantMenuItemViaApi(item.id, {
      bestseller: !item.bestseller,
    });
    if (updated) {
      setItems(updated);
      onCatalogSynced?.(updated);
      onToast(`${item.name} updated`);
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !Number(newPrice)) return;
    setSaving(true);
    try {
      const updated = await addRestaurantMenuItemViaApi({
        name: newName,
        price: Number(newPrice),
        category: newCategory,
        storeName: account.storeName || 'Zestoo Oven Kitchen',
        cuisineTag: newCuisine,
        description: newDesc,
        veg: newVeg,
        eta: '20 mins',
      });
      if (updated) {
        setItems(updated);
        onCatalogSynced?.(updated);
        setShowAddModal(false);
        setNewName('');
        onToast('New menu item added & live on User App!');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] pb-28">
      {/* Sticky Top Header (Eqosy HubMenu style) */}
      <div className="sticky top-0 z-40 border-b border-slate-200 bg-white px-4 py-3.5 shadow-2xs">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-black text-slate-900">
              Menu & Inventory
            </h1>
            <p className="text-[11px] font-medium text-slate-500">
              {account.storeName || 'Zestoo Oven Kitchen'} • {items.length} items live
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F46E5] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Dish
          </button>
        </div>

        {/* Search & Quick Filter Pills */}
        <div className="mx-auto mt-3 max-w-4xl space-y-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes, categories or tags..."
              className="w-full bg-transparent text-xs text-slate-900 outline-none"
            />
          </div>

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
            {[
              { id: 'all', label: `All (${counts.all})` },
              { id: 'out-of-stock', label: `Out of stock (${counts.outOfStock})` },
              { id: 'recommended', label: `Recommended (${counts.recommended})` },
              { id: 'veg', label: `Pure Veg (${counts.veg})` },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() =>
                  setQuickFilter(chip.id as 'all' | 'out-of-stock' | 'recommended' | 'veg')
                }
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                  quickFilter === chip.id
                    ? 'border-[#4F46E5] bg-[#4F46E5] text-white'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category Accordions */}
      <div className="mx-auto max-w-4xl space-y-4 px-4 pt-4">
        {loading ? (
          <div className="rounded-2xl bg-white p-8 text-center text-xs text-slate-500">
            Loading inventory...
          </div>
        ) : grouped.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
            No menu items match this filter.
          </div>
        ) : (
          grouped.map(([groupName, groupItems]) => {
            const collapsed = Boolean(collapsedGroups[groupName]);
            return (
              <div
                key={groupName}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((p) => ({ ...p, [groupName]: !p[groupName] }))
                  }
                  className="flex w-full items-center justify-between bg-slate-50/80 px-4 py-3 text-left"
                >
                  <div>
                    <h2 className="font-display text-sm font-black text-slate-900">
                      {groupName} ({groupItems.length})
                    </h2>
                  </div>
                  {collapsed ? (
                    <ChevronDown className="h-4 w-4 text-slate-500" />
                  ) : (
                    <ChevronUp className="h-4 w-4 text-slate-500" />
                  )}
                </button>

                {!collapsed && (
                  <div className="divide-y divide-slate-100">
                    {groupItems.map((item) => {
                      const available = item.isAvailable !== false;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 px-4 py-3.5"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <img
                              src={item.image}
                              alt={item.name}
                              className={`h-14 w-14 shrink-0 rounded-xl object-cover ${
                                !available ? 'grayscale opacity-50' : ''
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border ${
                                    item.veg ? 'border-emerald-600' : 'border-rose-600'
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      item.veg ? 'bg-emerald-600' : 'bg-rose-600'
                                    }`}
                                  />
                                </span>
                                <p className="truncate text-sm font-bold text-slate-900">
                                  {item.name}
                                </p>
                              </div>
                              <p className="mt-0.5 text-xs font-extrabold text-slate-700">
                                ₹{item.price}{' '}
                                <span className="font-normal text-slate-400">• {item.unit}</span>
                              </p>
                              <div className="mt-1 flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleBestseller(item)}
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    item.bestseller
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {item.bestseller ? '★ Recommended' : '+ Recommend'}
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* In-Stock Toggle Switch */}
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleToggleAvailable(item)}
                              className={`relative h-7 w-12 rounded-full transition-colors ${
                                available ? 'bg-emerald-600' : 'bg-slate-300'
                              }`}
                              aria-label="Toggle availability"
                            >
                              <span
                                className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                                  available ? 'left-6' : 'left-1'
                                }`}
                              />
                            </button>
                            <span
                              className={`text-[10px] font-bold ${
                                available ? 'text-emerald-700' : 'text-rose-600'
                              }`}
                            >
                              {available ? 'In Stock' : 'Out of Stock'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Add Dish Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-black text-slate-950">
                Add New Menu Item
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-full bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddItem} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Dish Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Butter Paneer Bowl"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#4F46E5]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Price (₹)</label>
                  <input
                    type="number"
                    required
                    min={10}
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as 'food' | 'grocery')}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#4F46E5]"
                  >
                    <option value="food">Food &amp; Meals</option>
                    <option value="grocery">Fresh &amp; Drinks</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Cuisine Tag</label>
                <input
                  type="text"
                  value={newCuisine}
                  onChange={(e) => setNewCuisine(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#4F46E5]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Description</label>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#4F46E5]"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={newVeg}
                  onChange={(e) => setNewVeg(e.target.checked)}
                  className="accent-emerald-600"
                />
                Pure Veg Item
              </label>
              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-2xl bg-[#4F46E5] py-3 text-sm font-extrabold text-white shadow-md hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? 'Adding...' : 'Publish to Live Menu'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================
 * TAB 3: PAYOUTS & FINANCE (Eqosy HubFinance Structure)
 * ========================================================= */
interface FinanceTabProps {
  account: AuthAccount;
  onNavigateTab: (tab: 'orders' | 'inventory' | 'payouts' | 'explore' | 'notifications') => void;
  onToast: (msg: string) => void;
}

export const RestaurantFinanceTab: React.FC<FinanceTabProps> = ({
  account,
  onNavigateTab,
  onToast,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'payouts' | 'invoices'>('payouts');
  const [finance, setFinance] = useState<RestaurantFinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadFinance = async () => {
    setLoading(true);
    try {
      const data = await fetchRestaurantFinanceFromApi();
      if (data) setFinance(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFinance();
  }, []);

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (!amt || amt <= 0) return;
    setSubmitting(true);
    try {
      const res = await requestRestaurantWithdrawViaApi(amt);
      if (res.error) {
        onToast(res.error);
      } else {
        onToast(`₹${amt} withdrawal settled to partner bank!`);
        setShowWithdrawModal(false);
        setWithdrawAmount('');
        await loadFinance();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const downloadCsv = () => {
    if (!finance) return;
    const rows = [
      ['Order ID', 'Date', 'Items', 'Payment', 'Gross', 'Commission', 'Net Payout'],
      ...finance.orders.map((o) => [
        o.id,
        new Date(o.createdAt).toLocaleDateString('en-IN'),
        `"${o.itemsLabel}"`,
        o.paymentMethod,
        o.gross,
        o.commission,
        o.payout,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zestoo-finance-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Finance CSV report downloaded');
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] pb-28">
      {/* Eqosy HubFinance Sticky Header */}
      <div className="sticky top-0 z-40 border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <p className="truncate font-display text-lg font-black text-slate-900">
                {account.storeName || 'Zestoo Oven Kitchen'}
              </p>
              <ChevronDown className="h-4 w-4 text-slate-500" />
            </div>
            <p className="truncate text-xs text-slate-500">
              ID: {account.id.toUpperCase()} • {account.address || 'Sector 62, Noida'}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowWithdrawModal(true)}
              className="rounded-full p-2 text-slate-700 hover:bg-slate-100"
              title="Withdraw"
            >
              <Wallet className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('notifications')}
              className="rounded-full p-2 text-slate-700 hover:bg-slate-100"
            >
              <Bell className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('explore')}
              className="rounded-full p-2 text-slate-700 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Primary Pill Tabs (Payouts / Invoices & Taxes) */}
      <div className="mx-auto max-w-4xl px-4 pt-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab('payouts')}
            className={`flex-1 rounded-full px-4 py-3 text-sm font-bold transition ${
              activeSubTab === 'payouts'
                ? 'bg-[#1E1B4B] text-white shadow-sm'
                : 'border border-slate-300 bg-white text-slate-600'
            }`}
          >
            Payouts
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('invoices')}
            className={`flex-1 rounded-full px-4 py-3 text-sm font-bold transition ${
              activeSubTab === 'invoices'
                ? 'bg-[#1E1B4B] text-white shadow-sm'
                : 'border border-slate-300 bg-white text-slate-600'
            }`}
          >
            Invoices &amp; Taxes
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-4xl space-y-6 px-4 pt-5">
        {loading || !finance ? (
          <div className="rounded-2xl bg-white p-8 text-center text-xs text-slate-500">
            Loading finance &amp; payouts...
          </div>
        ) : activeSubTab === 'payouts' ? (
          <>
            {/* Current Cycle Section */}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-black text-slate-900">Current cycle</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
                    Platform Commission: {finance.commissionRate}
                  </span>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                    Net Balance: ₹{finance.availableToWithdraw}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="mb-2 flex items-baseline justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Gross Cycle Earnings</p>
                    <p className="font-display text-3xl font-black text-slate-950">
                      ₹{finance.grossEarnings}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium text-slate-500">Available to Withdraw</p>
                    <p className="font-display text-xl font-black text-emerald-600">
                      ₹{finance.availableToWithdraw}
                    </p>
                  </div>
                </div>

                <p className="mb-3 text-xs font-semibold text-slate-600">
                  {finance.totalOrders} settled {finance.totalOrders === 1 ? 'order' : 'orders'} •
                  Withdrawn: ₹{finance.totalWithdrawn}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setWithdrawAmount(String(finance.availableToWithdraw));
                    setShowWithdrawModal(true);
                  }}
                  disabled={finance.availableToWithdraw <= 0}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#4F46E5] px-4 py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Wallet className="h-5 w-5" />
                  Withdraw
                </button>
              </div>
            </div>

            {/* Withdrawal Requests */}
            <div>
              <h2 className="mb-3 font-display text-base font-black text-slate-900">
                Withdrawal requests
              </h2>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                {finance.withdrawals.length === 0 ? (
                  <p className="py-5 text-center text-xs text-slate-500">
                    No withdrawal requests yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {finance.withdrawals.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3"
                      >
                        <div>
                          <p className="text-sm font-extrabold text-slate-900">₹{w.amount}</p>
                          <p className="text-[11px] text-slate-500">
                            {new Date(w.createdAt).toLocaleString()} • {w.bankNote}
                          </p>
                        </div>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold capitalize text-emerald-700">
                          {w.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Past Cycles & Report Download */}
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
              <div>
                <h3 className="font-display text-sm font-black text-slate-900">
                  Cycle Settlement Report
                </h3>
                <p className="text-xs text-slate-500">Download order-wise payout CSV</p>
              </div>
              <button
                type="button"
                onClick={downloadCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E1B4B] px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Download className="h-4 w-4" />
                Download CSV
              </button>
            </div>
          </>
        ) : (
          /* Invoices & Taxes Tab */
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-bold text-slate-500">Gross Sales</p>
                <p className="mt-1 font-display text-lg font-black text-slate-950">
                  ₹{finance.grossEarnings}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-bold text-slate-500">Commission</p>
                <p className="mt-1 font-display text-lg font-black text-amber-600">
                  ₹{finance.totalCommission}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-bold text-slate-500">Net Earnings</p>
                <p className="mt-1 font-display text-lg font-black text-emerald-600">
                  ₹{finance.netEarnings}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h3 className="font-display text-sm font-black text-slate-900">
                  Order-Wise Tax &amp; Payout Invoices
                </h3>
                <button
                  type="button"
                  onClick={downloadCsv}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#4F46E5]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {finance.orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-extrabold text-slate-900">
                        {ord.id} • {ord.paymentMethod}
                      </p>
                      <p className="truncate text-slate-500">{ord.itemsLabel}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-black text-emerald-700">₹{ord.payout}</p>
                      <p className="text-[10px] text-slate-400">
                        Gross ₹{ord.gross} (-₹{ord.commission} fee)
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Withdraw Modal */}
      {showWithdrawModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-black text-slate-950">
                Withdraw Partner Payout
              </h3>
              <button
                type="button"
                onClick={() => setShowWithdrawModal(false)}
                className="rounded-full bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleWithdraw} className="space-y-4">
              <div className="rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
                Available Balance:{' '}
                <strong className="text-emerald-700">
                  ₹{finance?.availableToWithdraw || 0}
                </strong>
              </div>
              <input
                type="number"
                required
                min={1}
                max={finance?.availableToWithdraw || 0}
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="Enter amount (₹)"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-lg font-bold outline-none focus:border-[#4F46E5]"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-2xl bg-[#4F46E5] py-3.5 text-sm font-extrabold text-white shadow-md hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? 'Processing...' : 'Confirm Withdrawal'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================
 * TAB 4: EXPLORE MORE (Eqosy ExploreMore 3-Col Grid Structure)
 * ========================================================= */
interface ExploreTabProps {
  account: AuthAccount;
  settings: RestaurantSettings;
  onSettingsChanged: (s: RestaurantSettings) => void;
  onNavigateTab: (tab: 'orders' | 'inventory' | 'payouts' | 'explore' | 'notifications') => void;
  onNavigateUserApp: () => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

export const RestaurantExploreTab: React.FC<ExploreTabProps> = ({
  account,
  settings,
  onSettingsChanged,
  onNavigateTab,
  onNavigateUserApp,
  onLogout,
  onToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [activeSheet, setActiveSheet] = useState<string | null>(null);
  const [prepInput, setPrepInput] = useState(String(settings.defaultPrepTime));

  const sections = [
    {
      title: 'Manage outlet',
      items: [
        { id: 'outlet-info', label: 'Outlet info', icon: Info },
        { id: 'outlet-timings', label: 'Outlet timings', icon: Clock },
        { id: 'reservations', label: 'Dining bookings', icon: Calendar },
        { id: 'menu-cats', label: 'Menu items', icon: Settings, tab: 'inventory' as const },
        { id: 'coupons', label: 'Offers & Coupons', icon: FileCheck },
      ],
    },
    {
      title: 'Settings',
      items: [
        { id: 'delivery-settings', label: 'Delivery settings', icon: Truck },
        { id: 'zone-setup', label: 'Zone & Status', icon: MapPin },
      ],
    },
    {
      title: 'Orders',
      items: [
        { id: 'order-history', label: 'Order history', icon: FileText, tab: 'orders' as const },
        { id: 'complaints', label: 'Complaints', icon: Star },
        { id: 'reviews', label: 'Reviews', icon: MessageSquare },
      ],
    },
    {
      title: 'Help',
      items: [
        { id: 'support', label: 'Support', icon: LifeBuoy },
        { id: 'feedback', label: 'Share feedback', icon: Edit },
      ],
    },
    {
      title: 'Finance',
      items: [
        { id: 'sales', label: 'Sales & Earnings', icon: IndianRupee, tab: 'payouts' as const },
        { id: 'payout', label: 'Payout', icon: IndianRupee, tab: 'payouts' as const },
        { id: 'invoices', label: 'Invoices', icon: Receipt, tab: 'payouts' as const },
        { id: 'bank', label: 'Bank details', icon: Building2 },
        { id: 'commission', label: 'Commission', icon: Percent },
      ],
    },
  ];

  const filteredSections = sections
    .map((sec) => ({
      ...sec,
      items: sec.items.filter((it) =>
        it.label.toLowerCase().includes(searchQuery.trim().toLowerCase())
      ),
    }))
    .filter((sec) => sec.items.length > 0);

  const handleSavePrepAndOnline = async (patch: Partial<RestaurantSettings>) => {
    const updated = await updateRestaurantStatusViaApi(patch);
    if (updated) {
      onSettingsChanged(updated);
      onToast('Outlet settings updated');
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] pb-28">
      {/* Eqosy ExploreMore Header */}
      <div className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="rounded-xl p-2 text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="font-display text-lg font-extrabold text-slate-900">Explore</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSearch((v) => !v)}
              className="rounded-xl p-2 text-slate-700 hover:bg-slate-100"
            >
              <Search className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveSheet('outlet-info')}
              className="rounded-full bg-slate-100 p-2 text-slate-700 hover:bg-slate-200"
            >
              <UserRound className="h-5 w-5" />
            </button>
          </div>
        </div>
        {showSearch && (
          <div className="mx-auto mt-2 max-w-lg">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search restaurant settings..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none"
              autoFocus
            />
          </div>
        )}
      </div>

      <div className="mx-auto max-w-lg px-4 py-6">
        {/* Restaurant Hero Info Card */}
        <div className="mb-8 rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-black/5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px] bg-indigo-50 ring-1 ring-indigo-100">
              <Store className="h-6 w-6 text-[#4F46E5]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-display text-[17px] font-extrabold text-slate-900">
                  {account.storeName || 'Zestoo Oven Kitchen'}
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    settings.isOnline
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {settings.isOnline ? 'Online' : 'Offline'}
                </span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs font-medium text-slate-500">
                {account.address || 'Shop 14, Sector 62 Food Plaza, Noida'}
              </p>
            </div>
          </div>
        </div>

        {/* 3-Column Icon Grid Sections (Eqosy ExploreMore Exact Structure) */}
        {filteredSections.map((sec) => (
          <div key={sec.title} className="mb-7">
            <h3 className="mb-3 px-1 text-[13px] font-bold uppercase tracking-wider text-slate-400">
              {sec.title}
            </h3>
            <div className="grid grid-cols-3 gap-3">
              {sec.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if ('tab' in item && item.tab) {
                        onNavigateTab(item.tab);
                      } else {
                        setActiveSheet(item.id);
                      }
                    }}
                    className="group flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-[20px] bg-white p-3.5 shadow-2xs ring-1 ring-black/[0.04] transition hover:-translate-y-0.5 hover:bg-indigo-50/40 hover:ring-indigo-200"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-50 transition group-hover:bg-indigo-100">
                      <Icon className="h-5 w-5 text-slate-600 transition group-hover:text-[#4F46E5]" />
                    </div>
                    <span className="text-center text-[11px] font-semibold leading-tight text-slate-600 group-hover:text-[#4F46E5]">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Switch to Consumer App Card */}
        <button
          type="button"
          onClick={onNavigateUserApp}
          className="mb-3 flex w-full items-center justify-between rounded-[24px] bg-white p-4 shadow-sm ring-1 ring-black/5 hover:bg-slate-50"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-[18px] bg-indigo-50">
              <Compass className="h-5 w-5 text-[#4F46E5]" />
            </div>
            <div className="text-left">
              <p className="text-[15px] font-bold text-slate-900">Open Customer App (/)</p>
              <p className="text-xs text-slate-500">Test placing live orders &amp; voice mic</p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </button>

        {/* Logout Card */}
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-between rounded-[24px] bg-white p-4 shadow-sm ring-1 ring-black/5 hover:bg-red-50/50"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-[18px] bg-red-50">
              <LogOut className="h-5 w-5 text-red-600" />
            </div>
            <div className="text-left">
              <p className="text-[15px] font-bold text-red-600">Logout</p>
              <p className="text-xs text-red-400">Tap to sign out from this device</p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 text-red-300" />
        </button>
      </div>

      {/* Info/Settings Modal */}
      {activeSheet && (
        <div
          onClick={() => setActiveSheet(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-black capitalize text-slate-950">
                {activeSheet.replace(/-/g, ' ')}
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="rounded-full bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs text-slate-700">
              <div className="rounded-2xl bg-slate-50 p-4 space-y-2">
                <p>
                  <strong>Store Name:</strong> {account.storeName || 'Zestoo Oven Kitchen'}
                </p>
                <p>
                  <strong>Owner:</strong> {account.name} ({account.phone})
                </p>
                <p>
                  <strong>Timings:</strong> {settings.openingTime} – {settings.closingTime}
                </p>
                <p>
                  <strong>Commission Tier:</strong> {settings.commissionPercent}% standard partner fee
                </p>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-slate-200 p-3.5">
                <span className="font-bold text-slate-900">Accepting Online Orders</span>
                <button
                  type="button"
                  onClick={() => void handleSavePrepAndOnline({ isOnline: !settings.isOnline })}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
                    settings.isOnline
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {settings.isOnline ? 'Online' : 'Offline'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={prepInput}
                  onChange={(e) => setPrepInput(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold outline-none"
                  placeholder="Default prep mins"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handleSavePrepAndOnline({
                      defaultPrepTime: Number(prepInput) || 20,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-[#4F46E5] px-4 py-2 text-xs font-extrabold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Save Prep Time
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
