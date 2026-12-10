import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BadgePercent,
  CheckCircle2,
  Compass,
  CreditCard,
  Download,
  Edit3,
  Eye,
  Layers,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Star,
  Store,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AdminCategory,
  AdminDashboardData,
  AdminStoreSummary,
  CartEntry,
  CatalogItem,
  PlatformSettings,
} from '../../../../types';
import {
  adminAddCaptainViaApi,
  adminAddCategoryViaApi,
  adminAddMenuItemViaApi,
  adminAdjustWalletViaApi,
  adminAwardDeliveryBonusViaApi,
  adminDeleteCategoryViaApi,
  adminDeleteMenuItemViaApi,
  adminDeleteRestaurantViaApi,
  adminSettleDeliveryCodViaApi,
  adminUpdateCategoryViaApi,
  adminUpdateMenuItemViaApi,
  adminUpdateRestaurantViaApi,
  adminUpdateWithdrawalViaApi,
  createOrderViaApi,
  updateAdminPlatformSettingsViaApi,
} from '../../../../services/api';
import { EqosyZoneMapTab } from './EqosyZoneMapTab';
import { EqosyRestaurantForm } from './EqosyRestaurantForm';

/* =========================================================
 * SHARED EQOSY CLEAN STAT CARD & PAGE HEADER BAR
 * ========================================================= */
export function EqosyPageHeader({
  title,
  count,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  actionButton,
}: {
  title: string;
  count?: number;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  actionButton?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-sm">
      <div className="flex items-center gap-3">
        <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
          {title}
        </h2>
        {count !== undefined && (
          <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-semibold text-slate-700">
            {count}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {onSearchChange && (
          <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 focus-within:border-slate-500 focus-within:ring-2 focus-within:ring-slate-200">
            <input
              type="text"
              value={searchValue || ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-44 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 sm:w-56"
            />
            <Search className="h-4 w-4 text-slate-400" />
          </div>
        )}
        {actionButton}
      </div>
    </div>
  );
}

function EqosyCleanKpi({
  label,
  value,
  subtext,
  accentClass = 'text-neutral-900',
}: {
  label: string;
  value: string | number;
  subtext: string;
  accentClass?: string;
}) {
  return (
    <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
      <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">{label}</p>
      <p className={`mt-1.5 font-display text-2xl font-extrabold tracking-tight ${accentClass}`}>
        {value}
      </p>
      <p className="mt-1 text-[11px] font-medium text-neutral-500">{subtext}</p>
    </div>
  );
}

/* =========================================================
 * 1. RESTAURANTS CRM TABLE (ADD + FULL EDIT + DELETE + TOGGLES)
 * ========================================================= */
export const AdminRestaurantsTab: React.FC<{
  dashboard: AdminDashboardData;
  globalSearch: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ dashboard, globalSearch, onRefresh, onToast }) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showStoreForm, setShowStoreForm] = useState(false);
  const [editingStore, setEditingStore] = useState<AdminStoreSummary | null>(null);
  const [viewingStore, setViewingStore] = useState<AdminStoreSummary | null>(null);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filteredStores = useMemo(() => {
    return dashboard.stores.filter((s) => {
      if (statusFilter === 'online' && !s.isOnline) return false;
      if (statusFilter === 'offline' && s.isOnline) return false;
      if (!effectiveSearch) return true;
      return (
        s.name.toLowerCase().includes(effectiveSearch) ||
        s.cuisine.toLowerCase().includes(effectiveSearch) ||
        s.address.toLowerCase().includes(effectiveSearch)
      );
    });
  }, [dashboard.stores, statusFilter, effectiveSearch]);

  const openAddForm = () => {
    setEditingStore(null);
    setShowStoreForm(true);
  };

  const openEditForm = (store: AdminStoreSummary) => {
    setEditingStore(store);
    setShowStoreForm(true);
  };

  const handleToggleStore = async (
    store: AdminStoreSummary,
    patch: { isOnline?: boolean; codEnabled?: boolean }
  ) => {
    setBusyId(store.id);
    try {
      const res = await adminUpdateRestaurantViaApi(store.id, patch);
      if (res.error) onToast(res.error);
      else {
        await onRefresh();
        onToast(`${store.name} updated`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteStore = async (store: AdminStoreSummary) => {
    setBusyId(store.id);
    try {
      const res = await adminDeleteRestaurantViaApi(store.id);
      if (res.error) onToast(res.error);
      else {
        await onRefresh();
        onToast(`Removed ${store.name}`);
      }
    } finally {
      setBusyId(null);
    }
  };

  if (showStoreForm) {
    return (
      <EqosyRestaurantForm
        editingStore={editingStore}
        zones={dashboard.zones || []}
        onCancel={() => {
          setShowStoreForm(false);
          setEditingStore(null);
        }}
        onSaved={async () => {
          setShowStoreForm(false);
          setEditingStore(null);
          await onRefresh();
        }}
        onToast={onToast}
      />
    );
  }

  const totalRestaurantsCount = dashboard.stores.length;
  const activeRestaurantsCount = dashboard.stores.filter((s) => s.isOnline).length;
  const inactiveRestaurantsCount = totalRestaurantsCount - activeRestaurantsCount;

  return (
    <div className="space-y-5">
      <EqosyPageHeader
        title="Restaurants List"
        count={filteredStores.length}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Ex: search by Restaurant..."
        actionButton={
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {(['all', 'online', 'offline'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold capitalize transition ${
                    statusFilter === st
                      ? 'bg-[#111317] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Add Restaurant
            </button>
          </div>
        }
      />

      {/* Eqosy Restaurants Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-slate-600 mb-1">Total restaurants</p>
            <p className="text-2xl font-bold text-slate-900">{totalRestaurantsCount}</p>
          </div>
          <div className="w-12 h-12 rounded-lg bg-blue-100 flex items-center justify-center">
            <MapPin className="w-6 h-6 text-blue-600" />
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-slate-600 mb-1">Active restaurants</p>
            <p className="text-2xl font-bold text-slate-900">{activeRestaurantsCount}</p>
          </div>
          <div className="w-12 h-12 rounded-lg bg-green-100 flex items-center justify-center">
            <Store className="w-6 h-6 text-emerald-600" />
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-slate-600 mb-1">Inactive restaurants</p>
            <p className="text-2xl font-bold text-slate-900">{inactiveRestaurantsCount}</p>
          </div>
          <div className="w-12 h-12 rounded-lg bg-red-100 flex items-center justify-center">
            <X className="w-6 h-6 text-rose-600" />
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-700">
              <tr>
                <th className="px-4 py-3">
                  RESTAURANT <ArrowUpDown className="ml-1 inline h-3 w-3 text-neutral-300" />
                </th>
                <th className="px-4 py-3">LOCATION &amp; ETA</th>
                <th className="px-4 py-3 text-right">ORDERS</th>
                <th className="px-4 py-3 text-right">GROSS SALES</th>
                <th className="px-4 py-3 text-right">COMMISSION</th>
                <th className="px-4 py-3 text-right">NET PAYOUT</th>
                <th className="px-4 py-3 text-center">COD</th>
                <th className="px-4 py-3 text-center">STATUS</th>
                <th className="px-4 py-3 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredStores.map((store) => (
                <tr key={store.id} className="hover:bg-neutral-50/80">
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-neutral-900">{store.name}</p>
                    <p className="text-[11px] text-neutral-400">{store.cuisine}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="max-w-[210px] truncate text-xs text-neutral-700">
                      <MapPin className="mr-1 inline h-3 w-3 text-neutral-400" />
                      {store.address}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      {store.eta} • ★ {store.rating}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-900">
                    {store.ordersCount}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-900">
                    ₹{store.grossSales}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-emerald-600">
                    ₹{store.commissionEarned}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-900">
                    ₹{store.netPayout}
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <button
                      type="button"
                      disabled={busyId === store.id}
                      onClick={() => void handleToggleStore(store, { codEnabled: !store.codEnabled })}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                        store.codEnabled
                          ? 'border-neutral-200 bg-neutral-50 text-neutral-800'
                          : 'border-neutral-200 bg-white text-neutral-400'
                      }`}
                    >
                      {store.codEnabled ? 'ON' : 'OFF'}
                    </button>
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <button
                      type="button"
                      disabled={busyId === store.id}
                      onClick={() => void handleToggleStore(store, { isOnline: !store.isOnline })}
                      className={`text-xs font-semibold ${
                        store.isOnline ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {store.isOnline ? 'Online' : 'Offline'}
                    </button>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewingStore(store)}
                        className="rounded-lg border border-slate-200 p-1.5 text-blue-600 hover:bg-blue-50"
                        title="View Details"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditForm(store)}
                        className="rounded-lg border border-slate-200 p-1.5 text-neutral-600 hover:bg-neutral-50"
                        title="Edit Restaurant"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === store.id}
                        onClick={() => void handleDeleteStore(store)}
                        className="rounded-lg border border-neutral-200 p-1.5 text-neutral-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Eqosy Restaurant Details Modal */}
      {viewingStore && (
        <div
          onClick={() => setViewingStore(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Restaurant Details</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {viewingStore.name} • {viewingStore.cuisine}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const s = viewingStore;
                    setViewingStore(null);
                    openEditForm(s);
                  }}
                  className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  Edit Details
                </button>
                <button
                  type="button"
                  onClick={() => setViewingStore(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="grid gap-4 p-6 sm:grid-cols-2 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2">
                <p className="font-bold uppercase tracking-wider text-slate-500 text-[10px]">
                  Store &amp; Owner Info
                </p>
                <p><strong>Owner:</strong> {viewingStore.ownerName || 'Partner Manager'}</p>
                <p><strong>Phone:</strong> {viewingStore.phone || '—'}</p>
                <p><strong>Email:</strong> {viewingStore.ownerEmail || '—'}</p>
                <p><strong>Address:</strong> {viewingStore.address}</p>
                <p>
                  <strong>Timings:</strong> {viewingStore.openingTime || '09:00'} –{' '}
                  {viewingStore.closingTime || '23:00'} ({viewingStore.eta})
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2">
                <p className="font-bold uppercase tracking-wider text-slate-500 text-[10px]">
                  Compliance &amp; Financials
                </p>
                <p><strong>PAN:</strong> {viewingStore.panNumber || 'Not added'}</p>
                <p><strong>FSSAI:</strong> {viewingStore.fssaiNumber || 'Not added'}</p>
                <p><strong>GST:</strong> {viewingStore.gstRegistered ? viewingStore.gstNumber || 'Registered' : 'No'}</p>
                <p><strong>Orders:</strong> {viewingStore.ordersCount} • Gross ₹{viewingStore.grossSales}</p>
                <p><strong>Net Payout:</strong> ₹{viewingStore.netPayout}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================
 * 2. FOODS / MENU & FOOD APPROVAL CRM TABLE (ADD + FULL EDIT)
 * ========================================================= */
export const AdminMenuTab: React.FC<{
  dashboard: AdminDashboardData;
  menuItems: CatalogItem[];
  globalSearch: string;
  initialFilter?: 'all' | 'out-of-stock' | 'bestseller' | 'veg';
  title?: string;
  onRefresh: () => Promise<void>;
  onMenuUpdated: (items: CatalogItem[]) => void;
  onToast: (msg: string) => void;
}> = ({
  dashboard,
  menuItems,
  globalSearch,
  initialFilter = 'all',
  title = 'Foods',
  onRefresh,
  onMenuUpdated,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'out-of-stock' | 'bestseller' | 'veg'>(initialFilter);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState('');

  const [showDishModal, setShowDishModal] = useState(false);
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const [dishName, setDishName] = useState('');
  const [dishPrice, setDishPrice] = useState('249');
  const [dishCategory, setDishCategory] = useState<'food' | 'grocery'>('food');
  const [dishStore, setDishStore] = useState(dashboard.stores[0]?.name || 'Zestoo Oven Kitchen');
  const [dishCuisine, setDishCuisine] = useState('Chef Special • Fresh');
  const [dishOfferTag, setDishOfferTag] = useState('ADMIN PICK');
  const [dishEta, setDishEta] = useState('20 mins');
  const [dishDesc, setDishDesc] = useState('Freshly prepared signature dish.');
  const [dishImage, setDishImage] = useState('/images/paneer-tikka-pizza.jpg');
  const [dishVeg, setDishVeg] = useState(true);
  const [dishBestseller, setDishBestseller] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      if (filter === 'out-of-stock' && item.isAvailable !== false) return false;
      if (filter === 'bestseller' && !item.bestseller) return false;
      if (filter === 'veg' && !item.veg) return false;
      if (!effectiveSearch) return true;
      return (
        item.name.toLowerCase().includes(effectiveSearch) ||
        item.storeName.toLowerCase().includes(effectiveSearch) ||
        item.cuisineTag.toLowerCase().includes(effectiveSearch)
      );
    });
  }, [menuItems, filter, effectiveSearch]);

  const openAddDish = () => {
    setEditingDishId(null);
    setDishName('');
    setDishPrice('249');
    setDishCategory('food');
    setDishStore(dashboard.stores[0]?.name || 'Zestoo Oven Kitchen');
    setDishCuisine('Chef Special • Fresh');
    setDishOfferTag('ADMIN PICK');
    setDishEta('20 mins');
    setDishDesc('Freshly prepared signature dish.');
    setDishImage('/images/paneer-tikka-pizza.jpg');
    setDishVeg(true);
    setDishBestseller(true);
    setShowDishModal(true);
  };

  const openEditDish = (item: CatalogItem) => {
    setEditingDishId(item.id);
    setDishName(item.name);
    setDishPrice(String(item.price));
    setDishCategory(item.category);
    setDishStore(item.storeName);
    setDishCuisine(item.cuisineTag);
    setDishOfferTag(item.offerTag || 'SPECIAL');
    setDishEta(item.eta || '20 mins');
    setDishDesc(item.description);
    setDishImage(item.image || '/images/paneer-tikka-pizza.jpg');
    setDishVeg(item.veg);
    setDishBestseller(Boolean(item.bestseller));
    setShowDishModal(true);
  };

  const handleToggleItem = async (
    item: CatalogItem,
    patch: Partial<Pick<CatalogItem, 'isAvailable' | 'bestseller'>>
  ) => {
    setBusyId(item.id);
    try {
      const res = await adminUpdateMenuItemViaApi(item.id, patch);
      if (res.items) {
        onMenuUpdated(res.items);
        await onRefresh();
        onToast(`${item.name} updated`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePrice = async (item: CatalogItem) => {
    const val = Number(priceDraft);
    if (!Number.isFinite(val) || val <= 0) return;
    setBusyId(item.id);
    try {
      const res = await adminUpdateMenuItemViaApi(item.id, { price: val });
      if (res.items) {
        onMenuUpdated(res.items);
        setEditingPriceId(null);
        await onRefresh();
        onToast(`${item.name} price set to ₹${val}`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDish = async (item: CatalogItem) => {
    setBusyId(item.id);
    try {
      const res = await adminDeleteMenuItemViaApi(item.id);
      if (res.items) {
        onMenuUpdated(res.items);
        await onRefresh();
        onToast(`${item.name} deleted`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dishName.trim() || !Number(dishPrice)) return;
    setSaving(true);
    try {
      const res = editingDishId
        ? await adminUpdateMenuItemViaApi(editingDishId, {
            name: dishName,
            price: Number(dishPrice),
            category: dishCategory,
            storeName: dishStore,
            cuisineTag: dishCuisine,
            offerTag: dishOfferTag,
            eta: dishEta,
            description: dishDesc,
            image: dishImage,
            veg: dishVeg,
            bestseller: dishBestseller,
          })
        : await adminAddMenuItemViaApi({
            name: dishName,
            price: Number(dishPrice),
            category: dishCategory,
            storeName: dishStore,
            cuisineTag: dishCuisine,
            offerTag: dishOfferTag,
            description: dishDesc,
            image: dishImage,
            veg: dishVeg,
            bestseller: dishBestseller,
            eta: dishEta,
          });
      if (res.error) onToast(res.error);
      else if (res.items) {
        onMenuUpdated(res.items);
        setShowDishModal(false);
        await onRefresh();
        onToast(editingDishId ? 'Food item updated!' : 'Dish published to live menu!');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <EqosyPageHeader
        title={title}
        count={filteredMenu.length}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search food item..."
        actionButton={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-lg border border-neutral-200 bg-neutral-50 p-0.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'veg', label: 'Veg' },
                { id: 'bestseller', label: 'Featured' },
                { id: 'out-of-stock', label: 'Off / Pending' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setFilter(c.id as 'all' | 'out-of-stock' | 'bestseller' | 'veg')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    filter === c.id
                      ? 'bg-[#111317] text-white'
                      : 'text-neutral-500 hover:text-neutral-900'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={openAddDish}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111317] px-3.5 py-2 text-xs font-bold text-white hover:bg-neutral-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Food
            </button>
          </div>
        }
      />

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-neutral-200 bg-[#FAFAFB] text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              <tr>
                <th className="px-4 py-3">FOOD ITEM</th>
                <th className="px-4 py-3">RESTAURANT</th>
                <th className="px-4 py-3">CATEGORY</th>
                <th className="px-4 py-3">PRICE</th>
                <th className="px-4 py-3 text-center">BESTSELLER</th>
                <th className="px-4 py-3 text-center">LIVE / STOCK</th>
                <th className="px-4 py-3 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredMenu.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-neutral-400">
                    No food items in this filter.
                  </td>
                </tr>
              ) : (
                filteredMenu.map((item) => {
                  const available = item.isAvailable !== false;
                  const editing = editingPriceId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-neutral-50/80">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <img
                            src={item.image}
                            alt={item.name}
                            className={`h-10 w-10 shrink-0 rounded-lg object-cover ${
                              !available ? 'opacity-45 grayscale' : ''
                            }`}
                          />
                          <div>
                            <p className="font-semibold text-neutral-900">{item.name}</p>
                            <p className="text-[11px] text-neutral-400">{item.cuisineTag}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-neutral-700">
                        {item.storeName}
                      </td>
                      <td className="px-4 py-3.5 text-[11px] font-semibold uppercase text-neutral-500">
                        {item.category}
                      </td>
                      <td className="px-4 py-3.5">
                        {editing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              value={priceDraft}
                              onChange={(e) => setPriceDraft(e.target.value)}
                              className="w-16 rounded-lg border border-neutral-400 px-2 py-1 text-xs font-bold outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSavePrice(item)}
                              className="rounded-lg bg-[#111317] px-2 py-1 text-[10px] font-bold text-white"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPriceId(item.id);
                              setPriceDraft(String(item.price));
                            }}
                            className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
                          >
                            ₹{item.price} ✎
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => void handleToggleItem(item, { bestseller: !item.bestseller })}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            item.bestseller
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-neutral-100 text-neutral-400'
                          }`}
                        >
                          <Star className="mr-1 inline h-3 w-3" />
                          {item.bestseller ? 'Yes' : 'No'}
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleToggleItem(item, { isAvailable: !available })}
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                            available ? 'bg-emerald-600' : 'bg-neutral-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                              available ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDish(item)}
                            className="rounded-lg border border-neutral-200 p-1.5 text-neutral-600 hover:bg-neutral-50"
                            title="Edit Dish"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleDeleteDish(item)}
                            className="rounded-lg border border-neutral-200 p-1.5 text-neutral-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete Dish"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showDishModal && (
        <div
          onClick={() => setShowDishModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 sticky top-0 bg-white z-10">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {editingDishId ? 'Edit Food Item' : 'Add New Food Item'}
                </h3>
                <p className="text-xs text-slate-500">
                  Eqosy Food Catalog form — updates User &amp; Restaurant menus in real time
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDishModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveDish} className="space-y-5 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Food Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={dishName}
                    onChange={(e) => setDishName(e.target.value)}
                    placeholder="e.g., Hyderabadi Paneer Dum Biryani"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Restaurant <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={dishStore}
                    onChange={(e) => setDishStore(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium outline-none"
                  >
                    {dashboard.stores.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Category Section
                  </label>
                  <select
                    value={dishCategory}
                    onChange={(e) => setDishCategory(e.target.value as 'food' | 'grocery')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium outline-none"
                  >
                    <option value="food">Food (Meals &amp; Dishes)</option>
                    <option value="grocery">Grocery (Fresh &amp; Drinks)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Price (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={10}
                    value={dishPrice}
                    onChange={(e) => setDishPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-bold outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Preparation Time
                  </label>
                  <input
                    type="text"
                    value={dishEta}
                    onChange={(e) => setDishEta(e.target.value)}
                    placeholder="20 mins"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Cuisine Tag
                  </label>
                  <input
                    type="text"
                    value={dishCuisine}
                    onChange={(e) => setDishCuisine(e.target.value)}
                    placeholder="North Indian • Spicy"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Offer Badge
                  </label>
                  <input
                    type="text"
                    value={dishOfferTag}
                    onChange={(e) => setDishOfferTag(e.target.value)}
                    placeholder="ADMIN PICK"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Food Type &amp; Highlights
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setDishVeg(true)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                        dishVeg
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      Pure Veg
                    </button>
                    <button
                      type="button"
                      onClick={() => setDishVeg(false)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                        !dishVeg
                          ? 'border-red-600 bg-red-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      Non-Veg
                    </button>
                    <label className="ml-2 inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dishBestseller}
                        onChange={(e) => setDishBestseller(e.target.checked)}
                        className="accent-amber-500 h-4 w-4"
                      />
                      Mark as Bestseller
                    </label>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Food Image &amp; Preset Picker
                  </label>
                  <div className="flex items-center gap-3 mb-2">
                    <img
                      src={dishImage || '/images/paneer-tikka-pizza.jpg'}
                      alt="Preview"
                      className="h-14 w-14 rounded-xl border border-slate-200 object-cover shrink-0"
                    />
                    <input
                      type="text"
                      value={dishImage}
                      onChange={(e) => setDishImage(e.target.value)}
                      placeholder="/images/paneer-tikka-pizza.jpg"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Pizza', src: '/images/paneer-tikka-pizza.jpg' },
                      { label: 'Biryani', src: '/images/hyderabadi-biryani.jpg' },
                      { label: 'Burger', src: '/images/crispy-burger-combo.jpg' },
                      { label: 'Dosa', src: '/images/masala-dosa.jpg' },
                      { label: 'Momos', src: '/images/momos-platter.jpg' },
                      { label: 'Coffee', src: '/images/cold-coffee.jpg' },
                    ].map((preset) => (
                      <button
                        key={preset.src}
                        type="button"
                        onClick={() => setDishImage(preset.src)}
                        className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                          dishImage === preset.src
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={dishDesc}
                    onChange={(e) => setDishDesc(e.target.value)}
                    placeholder="Short appetizing dish description..."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowDishModal(false)}
                  className="rounded-lg border border-slate-300 px-5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingDishId ? 'Update Dish' : 'Publish to Live Menu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================
 * 3. POINT OF SALE (POS) QUICK ORDER CREATOR
 * ========================================================= */
export const AdminPosTab: React.FC<{
  menuItems: CatalogItem[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ menuItems, onRefresh, onToast }) => {
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [customerName, setCustomerName] = useState('Walk-in / Phone Customer');
  const [customerPhone, setCustomerPhone] = useState('9876543210');
  const [paymentMethod, setPaymentMethod] = useState<
    'Cash on Delivery' | 'UPI Instant' | 'Zestoo Wallet'
  >('Cash on Delivery');
  const [placing, setPlacing] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter(
      (i) =>
        i.isAvailable !== false &&
        (!q || i.name.toLowerCase().includes(q) || i.storeName.toLowerCase().includes(q))
    );
  }, [menuItems, search]);

  const addItem = (item: CatalogItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((e) => e.item.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { item, quantity: 1 }];
    });
  };

  const subtotal = cart.reduce((s, e) => s + e.item.price * e.quantity, 0);

  const handlePlacePosOrder = async () => {
    if (cart.length === 0) return;
    setPlacing(true);
    try {
      const res = await createOrderViaApi({
        items: cart,
        address: {
          id: 'addr-pos',
          label: 'POS Dispatch',
          detail: 'Sector 62 Counter / Phone Order, Noida',
        },
        paymentMethod,
        orderedVia: 'manual',
        customerName,
        customerPhone,
      });
      if (res) {
        setCart([]);
        await onRefresh();
        onToast(`POS Order #${res.order.id} created!`);
      } else {
        onToast('Failed to place POS order');
      }
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-8">
        <EqosyPageHeader
          title="Point of Sale"
          count={filtered.length}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search POS dishes..."
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => addItem(item)}
              className="flex items-center gap-3 rounded-xl border border-neutral-200/80 bg-white p-3 text-left transition hover:border-neutral-400"
            >
              <img
                src={item.image}
                alt={item.name}
                className="h-12 w-12 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-neutral-900">{item.name}</p>
                <p className="truncate text-[10px] text-neutral-400">{item.storeName}</p>
                <p className="mt-0.5 font-display text-xs font-black text-emerald-700">
                  ₹{item.price}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-neutral-200/80 bg-white p-5 lg:col-span-4">
        <div className="mb-3 flex items-center justify-between border-b border-neutral-100 pb-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-neutral-800" />
            <h3 className="font-display text-sm font-bold text-neutral-900">POS Order Cart</h3>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="text-[11px] font-semibold text-rose-600"
            >
              Clear
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Customer Name"
            className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone"
              className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs outline-none"
            />
            <select
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(
                  e.target.value as 'Cash on Delivery' | 'UPI Instant' | 'Zestoo Wallet'
                )
              }
              className="w-full rounded-xl border border-neutral-200 px-2 py-2 text-xs font-semibold outline-none"
            >
              <option value="Cash on Delivery">COD</option>
              <option value="UPI Instant">UPI Instant</option>
              <option value="Zestoo Wallet">Wallet</option>
            </select>
          </div>
        </div>

        <div className="my-4 max-h-56 space-y-2 overflow-y-auto border-y border-neutral-100 py-3">
          {cart.length === 0 ? (
            <p className="py-6 text-center text-xs text-neutral-400">
              Click any dish on the left to add to POS ticket.
            </p>
          ) : (
            cart.map((e) => (
              <div key={e.item.id} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="rounded border border-neutral-200 px-1.5 py-0.5 text-[10px] font-bold">
                    {e.quantity}x
                  </span>
                  <span className="font-medium text-neutral-800">{e.item.name}</span>
                </div>
                <span className="font-semibold text-neutral-900">₹{e.item.price * e.quantity}</span>
              </div>
            ))
          )}
        </div>

        <div className="mb-4 flex items-center justify-between text-sm font-bold text-neutral-900">
          <span>Subtotal</span>
          <span>₹{subtotal}</span>
        </div>

        <button
          type="button"
          disabled={cart.length === 0 || placing}
          onClick={() => void handlePlacePosOrder()}
          className="w-full rounded-xl bg-[#111317] py-2.5 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-40"
        >
          {placing ? 'Placing Order...' : 'Place Live Order'}
        </button>
      </div>
    </div>
  );
};

/* =========================================================
 * 4. DYNAMIC CATEGORIES CRUD VIEW
 * ========================================================= */
export const AdminCategoriesTab: React.FC<{
  dashboard: AdminDashboardData;
  menuItems: CatalogItem[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ dashboard, menuItems, onRefresh, onToast }) => {
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<AdminCategory | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState<'food' | 'grocery'>('food');
  const [foodTypeScope, setFoodTypeScope] = useState<'Both' | 'Veg' | 'Non-Veg'>('Both');
  const [status, setStatus] = useState(true);
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = dashboard.categories || [];
    if (!q) return list;
    return list.filter((c) => c.name.toLowerCase().includes(q) || c.slug.includes(q));
  }, [dashboard.categories, search]);

  const openAdd = () => {
    setEditingCat(null);
    setName('');
    setSlug('food');
    setFoodTypeScope('Both');
    setStatus(true);
    setIsModalOpen(true);
  };

  const openEdit = (cat: AdminCategory) => {
    setEditingCat(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setFoodTypeScope(cat.foodTypeScope || 'Both');
    setStatus(cat.isActive);
    setIsModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = editingCat
        ? await adminUpdateCategoryViaApi(editingCat.id, {
            name: name.trim(),
            slug,
            foodTypeScope,
            isActive: status,
          })
        : await adminAddCategoryViaApi({
            name: name.trim(),
            slug,
            foodTypeScope,
          });
      if (res.error) onToast(res.error);
      else {
        setIsModalOpen(false);
        await onRefresh();
        onToast(editingCat ? 'Category updated!' : 'Category created!');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <EqosyPageHeader
        title="Category List"
        count={categories.length}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search categories..."
        actionButton={
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Add New Category
          </button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-[13px]">
          <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-700">
            <tr>
              <th className="px-5 py-3.5">SL</th>
              <th className="px-5 py-3.5">CATEGORY</th>
              <th className="px-5 py-3.5">SECTION</th>
              <th className="px-5 py-3.5">FOOD TYPE SCOPE</th>
              <th className="px-5 py-3.5 text-right">LINKED DISHES</th>
              <th className="px-5 py-3.5 text-center">STATUS</th>
              <th className="px-5 py-3.5 text-right">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {categories.map((cat, idx) => {
              const count = menuItems.filter((i) => i.category === cat.slug).length;
              const scope = cat.foodTypeScope || 'Both';
              return (
                <tr key={cat.id} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3.5 font-medium text-slate-600">{idx + 1}</td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    <Tag className="mr-2 inline h-3.5 w-3.5 text-slate-400" />
                    {cat.name}
                  </td>
                  <td className="px-5 py-3.5 text-xs uppercase font-semibold text-slate-600">
                    {cat.slug}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        scope === 'Veg'
                          ? 'border-green-200 bg-green-50 text-green-700'
                          : scope === 'Non-Veg'
                          ? 'border-red-200 bg-red-50 text-red-700'
                          : 'border-slate-200 bg-slate-100 text-slate-700'
                      }`}
                    >
                      {scope}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold text-slate-800">{count}</td>
                  <td className="px-5 py-3.5 text-center">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminUpdateCategoryViaApi(cat.id, { isActive: !cat.isActive });
                        await onRefresh();
                        onToast(`${cat.name} updated`);
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        cat.isActive
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {cat.isActive ? 'Active' : 'Paused'}
                    </button>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(cat)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                        title="Edit Category"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminDeleteCategoryViaApi(cat.id);
                          await onRefresh();
                          onToast(`${cat.name} deleted`);
                        }}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div
          onClick={() => setIsModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-lg font-bold text-slate-900">
                {editingCat ? 'Edit Category' : 'Add New Category'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Category Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Biryani & Kebabs"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Section
                  </label>
                  <select
                    value={slug}
                    onChange={(e) => setSlug(e.target.value as 'food' | 'grocery')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none"
                  >
                    <option value="food">Food</option>
                    <option value="grocery">Grocery</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Food Type Scope
                  </label>
                  <select
                    value={foodTypeScope}
                    onChange={(e) =>
                      setFoodTypeScope(e.target.value as 'Both' | 'Veg' | 'Non-Veg')
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none"
                  >
                    <option value="Both">Both (Veg &amp; Non-Veg)</option>
                    <option value="Veg">Veg Only</option>
                    <option value="Non-Veg">Non-Veg Only</option>
                  </select>
                </div>
              </div>

              {editingCat && (
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={status}
                    onChange={(e) => setStatus(e.target.checked)}
                    className="accent-emerald-600 h-4 w-4"
                  />
                  Category Active
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingCat ? 'Update Category' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================
 * 5. DYNAMIC ZONE SETUP & ZONE ORDER CONTROL (INTERACTIVE MAP)
 * ========================================================= */
export const AdminZonesTab: React.FC<{
  dashboard: AdminDashboardData;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ dashboard, onRefresh, onToast }) => {
  return <EqosyZoneMapTab dashboard={dashboard} onRefresh={onRefresh} onToast={onToast} />;
};

/* =========================================================
 * 6. DELIVERY COMMISSION CRM (/admin/food/delivery-boy-commission)
 * ========================================================= */
export const AdminDeliveryCommissionTab: React.FC<{
  dashboard: AdminDashboardData;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ dashboard, onRefresh, onToast }) => {
  const [riderPayPercent, setRiderPayPercent] = useState(dashboard.settings.riderPayPercent);
  const [riderMinPay, setRiderMinPay] = useState(dashboard.settings.riderMinPay);
  const [deliveryFee, setDeliveryFee] = useState(dashboard.settings.deliveryFee);
  const [freeDeliveryMin, setFreeDeliveryMin] = useState(dashboard.settings.freeDeliveryMinAmount);
  const [targetOrders, setTargetOrders] = useState(dashboard.deliverySettings?.targetOrders || 12);
  const [targetBonus, setTargetBonus] = useState(dashboard.deliverySettings?.targetBonus || 600);
  const [totalCashLimit, setTotalCashLimit] = useState(
    dashboard.deliverySettings?.totalCashLimit || 2500
  );
  const [saving, setSaving] = useState(false);
  const [bonusAmt, setBonusAmt] = useState('250');

  useEffect(() => {
    setRiderPayPercent(dashboard.settings.riderPayPercent);
    setRiderMinPay(dashboard.settings.riderMinPay);
    setDeliveryFee(dashboard.settings.deliveryFee);
    setFreeDeliveryMin(dashboard.settings.freeDeliveryMinAmount);
    setTargetOrders(dashboard.deliverySettings?.targetOrders || 12);
    setTargetBonus(dashboard.deliverySettings?.targetBonus || 600);
    setTotalCashLimit(dashboard.deliverySettings?.totalCashLimit || 2500);
  }, [dashboard.settings, dashboard.deliverySettings]);

  const handleSaveCommissionRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateAdminPlatformSettingsViaApi({
        riderPayPercent,
        riderMinPay,
        deliveryFee,
        freeDeliveryMinAmount: freeDeliveryMin,
        targetOrders,
        targetBonus,
        totalCashLimit,
      });
      if (res.error) onToast(res.error);
      else {
        await onRefresh();
        onToast('Delivery Commission rules updated & live recalculated!');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <EqosyPageHeader
        title="Delivery Commission"
        count={dashboard.captains.length}
        actionButton={
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
            Live Dynamic Payouts
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <EqosyCleanKpi
          label="Partner Share Rate"
          value={`${dashboard.settings.riderPayPercent}%`}
          subtext={`Min guarantee ₹${dashboard.settings.riderMinPay}/order`}
        />
        <EqosyCleanKpi
          label="Total Partner Payouts"
          value={`₹${dashboard.kpis.riderPayouts}`}
          subtext={`Delivery fees: ₹${dashboard.kpis.deliveryFeeCollected}`}
          accentClass="text-emerald-600"
        />
        <EqosyCleanKpi
          label="Target Guarantee"
          value={`₹${dashboard.deliverySettings?.targetBonus || 600}`}
          subtext={`On ${dashboard.deliverySettings?.targetOrders || 12} trips`}
        />
        <EqosyCleanKpi
          label="COD Cash in Hand"
          value={`₹${dashboard.kpis.deliveryCashInHand}`}
          subtext={`Limit ₹${dashboard.deliverySettings?.totalCashLimit || 2500}`}
          accentClass="text-[#E11D48]"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <form
          onSubmit={handleSaveCommissionRules}
          className="rounded-xl border border-neutral-200/80 bg-white p-5 lg:col-span-8"
        >
          <div className="mb-4 flex items-center justify-between border-b border-neutral-100 pb-3">
            <div>
              <h3 className="font-display text-sm font-bold text-neutral-900">
                Delivery Partner Commission &amp; Fee Rules
              </h3>
              <p className="text-[11px] text-neutral-500">
                Updates Partner payouts, User checkout fee &amp; dynamic earnings immediately
              </p>
            </div>
            <BadgePercent className="h-4 w-4 text-neutral-400" />
          </div>

          <div className="grid gap-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                Partner Commission (%)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={riderPayPercent}
                onChange={(e) => setRiderPayPercent(Number(e.target.value))}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none focus:border-neutral-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                Min Base Pay (₹)
              </label>
              <input
                type="number"
                min={0}
                max={300}
                value={riderMinPay}
                onChange={(e) => setRiderMinPay(Number(e.target.value))}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none focus:border-neutral-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                Delivery Fee (₹)
              </label>
              <input
                type="number"
                min={0}
                max={200}
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(Number(e.target.value))}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none focus:border-neutral-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                Free Delivery Min (₹)
              </label>
              <input
                type="number"
                min={0}
                max={2000}
                value={freeDeliveryMin}
                onChange={(e) => setFreeDeliveryMin(Number(e.target.value))}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none focus:border-neutral-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                Target Orders
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={targetOrders}
                onChange={(e) => setTargetOrders(Number(e.target.value))}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none focus:border-neutral-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                Target Bonus (₹)
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={targetBonus}
                onChange={(e) => setTargetBonus(Number(e.target.value))}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none focus:border-neutral-900"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                Max COD Cash-in-Hand Limit (₹)
              </label>
              <input
                type="number"
                min={500}
                max={50000}
                value={totalCashLimit}
                onChange={(e) => setTotalCashLimit(Number(e.target.value))}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none focus:border-neutral-900"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end border-t border-neutral-100 pt-4">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Commission Rules'}
            </button>
          </div>
        </form>

        <div className="space-y-4 rounded-xl border border-neutral-200/80 bg-white p-5 lg:col-span-4">
          <div className="border-b border-neutral-100 pb-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Fleet Pocket Pool
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-neutral-900">
              ₹{dashboard.kpis.deliveryPocketBalance}
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] font-semibold text-neutral-600">
              Award Instant Bonus (₹)
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min={10}
                value={bonusAmt}
                onChange={(e) => setBonusAmt(e.target.value)}
                className="w-24 rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none"
              />
              <button
                type="button"
                onClick={async () => {
                  const amt = Number(bonusAmt);
                  if (!amt || amt <= 0) return;
                  const res = await adminAwardDeliveryBonusViaApi(amt, 'Eqosy Admin Surge Bonus');
                  if (res.error) onToast(res.error);
                  else {
                    await onRefresh();
                    onToast(`₹${amt} bonus credited!`);
                  }
                }}
                className="flex-1 rounded-xl bg-[#111317] px-3 py-2 text-xs font-bold text-white hover:bg-neutral-800"
              >
                + Credit Bonus
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-neutral-100 pt-4">
            <div>
              <p className="text-[10px] font-bold uppercase text-neutral-400">Pending COD</p>
              <p className="font-display text-lg font-extrabold text-neutral-900">
                ₹{dashboard.kpis.deliveryCashInHand}
              </p>
            </div>
            <button
              type="button"
              disabled={dashboard.kpis.deliveryCashInHand <= 0}
              onClick={async () => {
                const res = await adminSettleDeliveryCodViaApi();
                if (res.error) onToast(res.error);
                else {
                  await onRefresh();
                  onToast('COD cash settled!');
                }
              }}
              className="rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs font-bold text-neutral-900 hover:bg-neutral-100 disabled:opacity-40"
            >
              Settle COD
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="border-b border-neutral-100 px-5 py-3.5">
          <h3 className="font-display text-sm font-bold text-neutral-900">
            Delivery Partner Commission Breakdown
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-neutral-200 bg-[#FAFAFB] text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              <tr>
                <th className="px-4 py-3">PARTNER</th>
                <th className="px-4 py-3">FLEET ID</th>
                <th className="px-4 py-3 text-right">ACTIVE TRIPS</th>
                <th className="px-4 py-3 text-right">DELIVERED</th>
                <th className="px-4 py-3 text-right">COMMISSION EARNED</th>
                <th className="px-4 py-3 text-right">COD COLLECTED</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {dashboard.captains.map((cap) => (
                <tr key={cap.name} className="hover:bg-neutral-50/80">
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-neutral-900">{cap.name}</p>
                    <p className="text-[11px] text-neutral-400">{cap.phone}</p>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-neutral-600">{cap.vehicle}</td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-800">
                    {cap.activeTrips}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-900">
                    {cap.deliveredTrips}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-emerald-600">
                    ₹{cap.totalEarnings}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-800">
                    ₹{cap.codCollected}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* =========================================================
 * 7. RESTAURANT COMMISSION CRM PAGE
 * ========================================================= */
export const AdminRestaurantCommissionTab: React.FC<{
  dashboard: AdminDashboardData;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ dashboard, onRefresh, onToast }) => {
  const [commissionPercent, setCommissionPercent] = useState(dashboard.settings.commissionPercent);
  const [taxPercent, setTaxPercent] = useState(dashboard.settings.taxPercent);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCommissionPercent(dashboard.settings.commissionPercent);
    setTaxPercent(dashboard.settings.taxPercent);
  }, [dashboard.settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateAdminPlatformSettingsViaApi({ commissionPercent, taxPercent });
      if (res.error) onToast(res.error);
      else {
        await onRefresh();
        onToast(`Restaurant commission updated to ${commissionPercent}%!`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <EqosyPageHeader title="Restaurant Commission" count={dashboard.stores.length} />

      <form
        onSubmit={handleSave}
        className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-neutral-200/80 bg-white p-5"
      >
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
              Platform Commission (%)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              value={commissionPercent}
              onChange={(e) => setCommissionPercent(Number(e.target.value))}
              className="w-40 rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none focus:border-neutral-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
              GST / Tax (%)
            </label>
            <input
              type="number"
              min={0}
              max={28}
              value={taxPercent}
              onChange={(e) => setTaxPercent(Number(e.target.value))}
              className="w-32 rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none focus:border-neutral-900"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {saving ? 'Saving...' : 'Update Rate'}
        </button>
      </form>

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-neutral-200 bg-[#FAFAFB] text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              <tr>
                <th className="px-4 py-3">RESTAURANT</th>
                <th className="px-4 py-3 text-right">ORDERS</th>
                <th className="px-4 py-3 text-right">GROSS SALES</th>
                <th className="px-4 py-3 text-right">RATE</th>
                <th className="px-4 py-3 text-right">COMMISSION EARNED</th>
                <th className="px-4 py-3 text-right">NET PAYOUT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {dashboard.stores.map((st) => (
                <tr key={st.id} className="hover:bg-neutral-50/80">
                  <td className="px-4 py-3.5 font-semibold text-neutral-900">{st.name}</td>
                  <td className="px-4 py-3.5 text-right text-neutral-700">{st.ordersCount}</td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-900">
                    ₹{st.grossSales}
                  </td>
                  <td className="px-4 py-3.5 text-right text-neutral-600">
                    {dashboard.settings.commissionPercent}%
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-emerald-600">
                    ₹{st.commissionEarned}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-900">
                    ₹{st.netPayout}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* =========================================================
 * 8. DYNAMIC EARNINGS, PAYOUTS & ORDER LEDGER CRM
 * ========================================================= */
export const AdminEarningsPayoutsTab: React.FC<{
  dashboard: AdminDashboardData;
  range: 'today' | '7d' | 'all';
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ dashboard, range, onRefresh, onToast }) => {
  const totalPayments =
    dashboard.paymentBreakdown.wallet.amount +
    dashboard.paymentBreakdown.upi.amount +
    dashboard.paymentBreakdown.cod.amount;

  const downloadCsv = () => {
    const rows = [
      [
        'Order ID',
        'Date',
        'Store',
        'Items',
        'Payment',
        'Stage',
        'Subtotal',
        'Delivery Fee',
        'Gross Total',
        'Platform Commission',
        'Rider Payout',
        'Net Margin',
      ],
      ...dashboard.ledger.map((row) => [
        row.id,
        new Date(row.createdAt).toLocaleString('en-IN'),
        `"${row.storeName}"`,
        `"${row.itemsLabel}"`,
        row.paymentMethod,
        row.stage,
        row.subtotal,
        row.deliveryFee,
        row.total,
        row.commission,
        row.riderPayout,
        row.netMargin,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eqosy-food-admin-ledger-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Ledger CSV exported');
  };

  return (
    <div className="space-y-4">
      <EqosyPageHeader
        title="Dynamic Earnings & Ledger"
        count={dashboard.ledger.length}
        actionButton={
          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#111317] px-3.5 py-2 text-xs font-bold text-white hover:bg-neutral-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <EqosyCleanKpi
          label={`Gross GMV (${range.toUpperCase()})`}
          value={`₹${dashboard.kpis.grossGmv}`}
          subtext={`${dashboard.kpis.totalOrders} orders • Avg ₹${dashboard.kpis.avgOrderValue}`}
        />
        <EqosyCleanKpi
          label={`Commission (${dashboard.settings.commissionPercent}%)`}
          value={`₹${dashboard.kpis.platformCommission}`}
          subtext="Platform fee earned"
          accentClass="text-emerald-600"
        />
        <EqosyCleanKpi
          label="Delivery Fees"
          value={`₹${dashboard.kpis.deliveryFeeCollected}`}
          subtext="Collected on checkout"
        />
        <EqosyCleanKpi
          label="Partner Payouts"
          value={`₹${dashboard.kpis.riderPayouts}`}
          subtext="Delivery partner share"
        />
        <EqosyCleanKpi
          label="Store Payable"
          value={`₹${dashboard.kpis.restaurantNetPayable}`}
          subtext="Net after commission"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-neutral-200/80 bg-white p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-neutral-900">
              Payment Method Split
            </h3>
            <span className="text-xs font-semibold text-neutral-500">₹{totalPayments}</span>
          </div>
          <div className="space-y-3">
            {[
              {
                label: 'Zestoo / Eqosy Wallet',
                ...dashboard.paymentBreakdown.wallet,
                barClass: 'bg-[#111317]',
              },
              {
                label: 'UPI Instant',
                ...dashboard.paymentBreakdown.upi,
                barClass: 'bg-indigo-600',
              },
              {
                label: 'Cash on Delivery (COD)',
                ...dashboard.paymentBreakdown.cod,
                barClass: 'bg-emerald-600',
              },
            ].map((pm) => {
              const pct = totalPayments > 0 ? Math.round((pm.amount / totalPayments) * 100) : 0;
              return (
                <div key={pm.label}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-neutral-700">
                      {pm.label} ({pm.count})
                    </span>
                    <span className="font-bold text-neutral-900">
                      ₹{pm.amount} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                    <div className={`h-full rounded-full ${pm.barClass}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200/80 bg-white p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-neutral-900">
              Restaurant Withdrawal Requests ({dashboard.withdrawals.length})
            </h3>
            <span className="text-xs font-semibold text-neutral-500">
              {dashboard.counts.pendingWithdrawals} pending
            </span>
          </div>
          {dashboard.withdrawals.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-neutral-200 bg-[#FAFAFB] py-6 text-center">
              <CreditCard className="h-5 w-5 text-neutral-400" />
              <p className="mt-1.5 text-xs font-semibold text-neutral-600">
                No withdrawal requests yet
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {dashboard.withdrawals.map((w) => (
                <div
                  key={w.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-neutral-900">₹{w.amount}</p>
                    <p className="text-[11px] text-neutral-400">
                      {new Date(w.createdAt).toLocaleString()} • {w.bankNote}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold capitalize text-neutral-600">
                      {w.status}
                    </span>
                    {w.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminUpdateWithdrawalViaApi(w.id, 'approved');
                          await onRefresh();
                          onToast(`Withdrawal ${w.id} approved`);
                        }}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white"
                      >
                        Approve
                      </button>
                    )}
                    {w.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminUpdateWithdrawalViaApi(w.id, 'rejected');
                          await onRefresh();
                          onToast(`Withdrawal ${w.id} rejected`);
                        }}
                        className="rounded-lg border border-neutral-200 px-2.5 py-1 text-[10px] font-bold text-rose-600"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-neutral-200 bg-[#FAFAFB] text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              <tr>
                <th className="px-4 py-3">ORDER ID</th>
                <th className="px-4 py-3">RESTAURANT &amp; ITEMS</th>
                <th className="px-4 py-3">PAYMENT</th>
                <th className="px-4 py-3">STATUS</th>
                <th className="px-4 py-3 text-right">TOTAL</th>
                <th className="px-4 py-3 text-right">COMMISSION</th>
                <th className="px-4 py-3 text-right">PARTNER PAY</th>
                <th className="px-4 py-3 text-right">NET MARGIN</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {dashboard.ledger.map((row) => (
                <tr key={row.id} className="hover:bg-neutral-50/80">
                  <td className="px-4 py-3.5 font-semibold text-neutral-900">#{row.id}</td>
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-neutral-900">{row.storeName}</p>
                    <p className="max-w-[240px] truncate text-[11px] text-neutral-400">
                      {row.itemsLabel}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-neutral-600">{row.paymentMethod}</td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`text-xs font-semibold capitalize ${
                        row.stage === 'cancelled'
                          ? 'text-rose-600'
                          : row.stage === 'delivered'
                          ? 'text-emerald-600'
                          : 'text-neutral-700'
                      }`}
                    >
                      {row.stage.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-900">
                    ₹{row.total}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-emerald-600">
                    ₹{row.commission}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-700">
                    ₹{row.riderPayout}
                  </td>
                  <td
                    className={`px-4 py-3.5 text-right font-semibold ${
                      row.netMargin >= 0 ? 'text-neutral-900' : 'text-rose-600'
                    }`}
                  >
                    ₹{row.netMargin}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* =========================================================
 * 9. CUSTOMERS & WALLETS CRM
 * ========================================================= */
export const AdminCustomersTab: React.FC<{
  dashboard: AdminDashboardData;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ dashboard, onRefresh, onToast }) => {
  const [walletAmt, setWalletAmt] = useState('500');
  const [note, setNote] = useState('Admin Promotional Credit');

  return (
    <div className="space-y-4">
      <EqosyPageHeader
        title="Customers & Wallets"
        count={dashboard.accounts.length}
        actionButton={
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs font-bold text-neutral-800">
              Wallet Pool: ₹{dashboard.kpis.userWalletBalance}
            </span>
            <input
              type="number"
              value={walletAmt}
              onChange={(e) => setWalletAmt(e.target.value)}
              className="w-20 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-bold outline-none"
            />
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-36 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs outline-none"
              placeholder="Note"
            />
            <button
              type="button"
              onClick={async () => {
                const amt = Number(walletAmt);
                if (!amt) return;
                const res = await adminAdjustWalletViaApi(amt, note || 'Admin Adjustment');
                if (res.error) onToast(res.error);
                else {
                  await onRefresh();
                  onToast(`Wallet adjusted by ₹${amt}`);
                }
              }}
              className="rounded-lg bg-[#111317] px-3 py-1.5 text-xs font-bold text-white hover:bg-neutral-800"
            >
              + Credit Wallet
            </button>
          </div>
        }
      />

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-neutral-200 bg-[#FAFAFB] text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              <tr>
                <th className="px-4 py-3">NAME</th>
                <th className="px-4 py-3">PHONE</th>
                <th className="px-4 py-3">EMAIL / STORE / ID</th>
                <th className="px-4 py-3">ROLE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {dashboard.accounts.map((acc) => (
                <tr key={acc.id} className="hover:bg-neutral-50/80">
                  <td className="px-4 py-3.5 font-semibold text-neutral-900">{acc.name}</td>
                  <td className="px-4 py-3.5 text-neutral-600">{acc.phone}</td>
                  <td className="px-4 py-3.5 text-xs text-neutral-500">
                    {acc.email || acc.storeName || acc.vehicleNumber || '—'}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
                      {acc.role}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* =========================================================
 * 10. FOOD SETTINGS & LIVE APP CONFIG (NO GLOBAL/TAXI/BIKE)
 * ========================================================= */
export const AdminSettingsTab: React.FC<{
  dashboard: AdminDashboardData;
  onRefresh: () => Promise<void>;
  onNavigatePortal: (path: string) => void;
  onToast: (msg: string) => void;
}> = ({ dashboard, onRefresh, onNavigatePortal, onToast }) => {
  const [draft, setDraft] = useState<PlatformSettings>(dashboard.settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(dashboard.settings);
  }, [dashboard.settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateAdminPlatformSettingsViaApi(draft);
      if (res.error) onToast(res.error);
      else {
        await onRefresh();
        onToast('Food settings & live User App banner updated!');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <EqosyPageHeader title="Food Settings" />
      <div className="grid gap-4 lg:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-neutral-200/80 bg-white p-5 lg:col-span-7"
        >
          <h3 className="mb-4 font-display text-sm font-bold text-neutral-900">
            Dynamic Food Rules &amp; Live User App Banner
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                User App Promo Tag (Live on /)
              </label>
              <input
                type="text"
                value={draft.promoTag || ''}
                onChange={(e) => setDraft((d) => ({ ...d, promoTag: e.target.value }))}
                placeholder="FLAT 50% OFF • Free Delivery ₹199+"
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-semibold outline-none focus:border-neutral-900"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                User App Hero Headline (Live on /)
              </label>
              <input
                type="text"
                value={draft.heroHeadline || ''}
                onChange={(e) => setDraft((d) => ({ ...d, heroHeadline: e.target.value }))}
                placeholder="Fresh food in 20 mins — tap or speak!"
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-semibold outline-none focus:border-neutral-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                Restaurant Commission (%)
              </label>
              <input
                type="number"
                value={draft.commissionPercent}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, commissionPercent: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                Delivery Fee (₹)
              </label>
              <input
                type="number"
                value={draft.deliveryFee}
                onChange={(e) => setDraft((d) => ({ ...d, deliveryFee: Number(e.target.value) }))}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                Free Delivery Min (₹)
              </label>
              <input
                type="number"
                value={draft.freeDeliveryMinAmount}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, freeDeliveryMinAmount: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-neutral-600">
                Partner Share (%)
              </label>
              <input
                type="number"
                value={draft.riderPayPercent}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, riderPayPercent: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-bold outline-none"
              />
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-neutral-100 pt-4 text-xs font-semibold text-neutral-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.autoAssignCaptain}
                onChange={(e) => setDraft((d) => ({ ...d, autoAssignCaptain: e.target.checked }))}
                className="accent-neutral-900"
              />
              Auto-assign nearest Delivery Partner on checkout
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.maintenanceMode}
                onChange={(e) => setDraft((d) => ({ ...d, maintenanceMode: e.target.checked }))}
                className="accent-rose-600"
              />
              Maintenance Mode Banner
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Food Settings'}
          </button>
        </form>

        <div className="space-y-3 rounded-xl border border-neutral-200/80 bg-white p-5 lg:col-span-5">
          <h3 className="font-display text-sm font-bold text-neutral-900">
            Connected Food Portals
          </h3>
          {[
            { title: 'Customer Food App (/)', desc: 'Voice ordering & tracking', path: '/', icon: Compass },
            { title: 'Restaurant Partner (/restaurant)', desc: 'Orders, KOT & payouts', path: '/restaurant', icon: Layers },
            { title: 'Delivery Partner (/delivery)', desc: 'Route map & pocket', path: '/delivery', icon: UserCheck },
          ].map((p) => {
            const Icon = p.icon;
            return (
              <button
                key={p.path}
                type="button"
                onClick={() => onNavigatePortal(p.path)}
                className="flex w-full items-center gap-3 rounded-xl border border-neutral-200 p-3 text-left transition hover:border-neutral-400 hover:bg-neutral-50"
              >
                <Icon className="h-4 w-4 text-neutral-700" />
                <div>
                  <p className="text-xs font-bold text-neutral-900">{p.title}</p>
                  <p className="text-[11px] text-neutral-400">{p.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* =========================================================
 * 11. DELIVERY PARTNERS FLEET CRM (WITH ADD PARTNER MODAL)
 * ========================================================= */
export const AdminCaptainsTab: React.FC<{
  dashboard: AdminDashboardData;
  onRefresh: () => Promise<void>;
  onNavigateCommission: () => void;
  onToast: (msg: string) => void;
}> = ({ dashboard, onRefresh, onNavigateCommission, onToast }) => {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleType, setVehicleType] = useState('Electric Scooter');
  const [vehicleNumber, setVehicleNumber] = useState('DL 8S ZT 4021');
  const [city, setCity] = useState('Noida • Sector 62');
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    setSaving(true);
    try {
      const res = await adminAddCaptainViaApi({ name, phone, vehicleType, vehicleNumber, city });
      if (res.error) onToast(res.error);
      else {
        setShowAdd(false);
        setName('');
        setPhone('');
        await onRefresh();
        onToast('Delivery Partner onboarded!');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <EqosyPageHeader
        title="Delivery Partners"
        count={dashboard.captains.length}
        actionButton={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-3 py-1.5 text-xs font-bold text-white hover:bg-neutral-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Partner
            </button>
            <button
              type="button"
              onClick={onNavigateCommission}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-bold text-neutral-800 hover:bg-neutral-50"
            >
              <BadgePercent className="h-3.5 w-3.5" />
              Commission Rules →
            </button>
          </div>
        }
      />

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-neutral-200 bg-[#FAFAFB] text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              <tr>
                <th className="px-4 py-3">PARTNER</th>
                <th className="px-4 py-3">PHONE</th>
                <th className="px-4 py-3">FLEET ID</th>
                <th className="px-4 py-3 text-right">ACTIVE</th>
                <th className="px-4 py-3 text-right">DELIVERED</th>
                <th className="px-4 py-3 text-right">EARNINGS</th>
                <th className="px-4 py-3 text-right">COD COLLECTED</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {dashboard.captains.map((c) => (
                <tr key={c.name} className="hover:bg-neutral-50/80">
                  <td className="px-4 py-3.5 font-semibold text-neutral-900">{c.name}</td>
                  <td className="px-4 py-3.5 text-neutral-600">{c.phone}</td>
                  <td className="px-4 py-3.5 text-xs text-neutral-500">{c.vehicle}</td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-800">
                    {c.activeTrips}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-900">
                    {c.deliveredTrips}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-emerald-600">
                    ₹{c.totalEarnings}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-neutral-800">
                    ₹{c.codCollected}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div
          onClick={() => setShowAdd(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Add New Deliveryman</h3>
                <p className="text-xs text-slate-500">
                  Eqosy Delivery Partner onboarding form
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-5 p-6">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-3">1. General info</h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Partner Full Name"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      City / Zone <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Noida • Sector 62"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-3">2. Vehicle info</h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Vehicle Type
                    </label>
                    <select
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                    >
                      <option value="Electric Scooter">Electric Scooter</option>
                      <option value="Motorcycle">Motorcycle</option>
                      <option value="Bicycle">Bicycle</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Vehicle Number
                    </label>
                    <input
                      type="text"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      placeholder="DL 8S ZT 4021"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-3">3. Account info</h4>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Phone Number <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center">
                  <span className="rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-600">
                    +91
                  </span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile number"
                    className="flex-1 rounded-r-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-lg border border-slate-300 px-5 py-2 text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Submitting...' : 'Submit Partner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
