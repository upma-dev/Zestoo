import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bell,
  BellOff,
  Building2,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  CreditCard,
  DollarSign,
  Download,
  Eye,
  FileText,
  FolderTree,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Mic,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShoppingBag,
  Store,
  Tag,
  TrendingUp,
  Truck,
  User,
  UserCheck,
  UserCircle,
  UserCog,
  Users,
  Utensils,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminDashboardData,
  AiNotification,
  AuthAccount,
  CatalogItem,
  OrderRecord,
} from '../../../../types';
import {
  adminFetchMenuViaApi,
  adminOverrideOrderViaApi,
  fetchAdminDashboardFromApi,
  fetchOrdersFromApi,
  subscribeToOrderEvents,
} from '../../../../services/api';
import { playOrderChime } from '../../../../services/speechAndSound';
import {
  AdminCaptainsTab,
  AdminCategoriesTab,
  AdminCustomersTab,
  AdminDeliveryCommissionTab,
  AdminEarningsPayoutsTab,
  AdminMenuTab,
  AdminPosTab,
  AdminRestaurantCommissionTab,
  AdminRestaurantsTab,
  AdminSettingsTab,
  AdminZonesTab,
  EqosyPageHeader,
} from './FoodAdminTabs';
import {
  EqosyMetricCard,
  MomentumSnapshotChart,
  OrderMixDonutChart,
  OrderMixSlice,
  RevenueTrajectoryChart,
} from './EqosyDashboardCharts';

export type AdminSubRoute =
  | 'dashboard'
  | 'pos'
  | 'food-approval'
  | 'categories'
  | 'zones'
  | 'orders'
  | 'restaurants'
  | 'menu'
  | 'captains'
  | 'customers'
  | 'delivery-boy-commission'
  | 'restaurant-commission'
  | 'earnings'
  | 'payouts'
  | 'notifications'
  | 'settings';

interface FoodAdminViewProps {
  account: AuthAccount;
  orders: OrderRecord[];
  notifications: AiNotification[];
  subRoute: AdminSubRoute;
  onNavigateSubRoute: (tab: AdminSubRoute) => void;
  onNavigatePortal: (path: string) => void;
  onOrderSynced: (order: OrderRecord) => void;
  onCatalogSynced: (items: CatalogItem[]) => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

const ORDER_FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'ready', label: 'Ready' },
  { id: 'on-the-way', label: 'Food On The Way' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'voice', label: 'Voice AI' },
] as const;

const CAPTAIN_ROSTER = [
  { name: 'Aarav Sharma', phone: '+91 98110 33210', vehicle: 'Zestoo EV • DL 8S ZT 2091' },
  { name: 'Rohit Verma', phone: '+91 98714 55902', vehicle: 'Zestoo Go • HR 26 ZT 7714' },
  { name: 'Priya Nair', phone: '+91 99104 88123', vehicle: 'Zestoo Flash • UP 16 ZT 5109' },
];

function formatInr(amount: number, decimals = 0) {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function maskEmail(email?: string, fallbackPhone?: string) {
  if (email && email.includes('@')) {
    const [local, domain] = email.split('@');
    return `${local[0] || 'a'}${'*'.repeat(Math.min(Math.max(local.length - 1, 1), 5))}@${domain}`;
  }
  return fallbackPhone || 'admin@zestoo.in';
}

function getInitials(name?: string) {
  if (!name) return 'AD';
  const parts = name.trim().split(/\s+/);
  return parts
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function getAdminOrderStageKey(order: OrderRecord) {
  if (order.stage === 'cancelled' || order.restaurantStatus === 'rejected') return 'cancelled';
  if (order.stage === 'delivered') return 'delivered';
  if (
    order.stage === 'on_the_way' ||
    order.deliveryStatus === 'out_for_delivery' ||
    order.deliveryStatus === 'arriving'
  ) {
    return 'on-the-way';
  }
  if (order.stage === 'captain_assigned' || order.restaurantStatus === 'ready') return 'ready';
  if (order.stage === 'preparing' || order.restaurantStatus === 'accepted') return 'preparing';
  return 'pending';
}

function getOrderStatusBadge(order: OrderRecord): { label: string; badgeClass: string } {
  const key = getAdminOrderStageKey(order);
  switch (key) {
    case 'delivered':
      return { label: 'Delivered', badgeClass: 'bg-emerald-100 text-emerald-700' };
    case 'on-the-way':
      return { label: 'Food On The Way', badgeClass: 'bg-yellow-100 text-yellow-700' };
    case 'ready':
      return { label: 'Ready for Pickup', badgeClass: 'bg-green-100 text-green-700' };
    case 'preparing':
      return { label: 'Processing', badgeClass: 'bg-orange-100 text-orange-700' };
    case 'cancelled':
      return { label: 'Canceled', badgeClass: 'bg-rose-100 text-rose-700' };
    default:
      return { label: 'Pending', badgeClass: 'bg-blue-100 text-blue-700' };
  }
}

function getOrderTimePresentation(order: OrderRecord): {
  primary: string;
  secondary: string;
  tone: 'emerald' | 'rose' | 'amber' | 'neutral';
} {
  const stage = getAdminOrderStageKey(order);
  if (stage === 'cancelled') {
    return {
      primary: order.cancelReason || 'Order cancelled',
      secondary: `Payment ${order.paymentMethod} • refunded`,
      tone: 'rose',
    };
  }
  if (stage === 'delivered') {
    return {
      primary: 'Delivered ✓',
      secondary: `Completed via ${order.captainName}`,
      tone: 'emerald',
    };
  }
  if (stage === 'on-the-way') {
    return {
      primary: `Arriving in ${order.etaMinutes || 8} min`,
      secondary: `${order.captainName} • on the way`,
      tone: 'emerald',
    };
  }
  if (stage === 'ready') {
    return {
      primary: 'Food Ready • Pickup',
      secondary: `Assigned to ${order.captainName}`,
      tone: 'emerald',
    };
  }
  if (stage === 'preparing') {
    return {
      primary: `Prep ${order.etaMinutes || 20} min`,
      secondary: 'Accepted • cooking now',
      tone: 'emerald',
    };
  }
  return {
    primary: 'Awaiting Kitchen',
    secondary: 'New order • pending accept',
    tone: 'amber',
  };
}

export const FoodAdminView: React.FC<FoodAdminViewProps> = ({
  account,
  orders: parentOrders,
  notifications,
  subRoute,
  onNavigateSubRoute,
  onNavigatePortal,
  onOrderSynced,
  onCatalogSynced,
  onLogout,
  onToast,
}) => {
  const [range, setRange] = useState<'today' | '7d' | 'all'>('all');
  const [selectedZone, setSelectedZone] = useState<string>('all');
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [adminOrders, setAdminOrders] = useState<OrderRecord[]>(parentOrders);
  const [menuItems, setMenuItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({
    admin: false,
    foods: false,
    categories: false,
    restaurants: false,
    orders: true,
    deliveryman: false,
    reports: false,
  });

  const [globalSearch, setGlobalSearch] = useState('');
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [activeNotifTab, setActiveNotifTab] = useState<'all' | 'orders' | 'approvals' | 'withdrawals'>('all');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] =
    useState<(typeof ORDER_FILTER_TABS)[number]['id']>('all');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [reassignTarget, setReassignTarget] = useState<OrderRecord | null>(null);

  const modalSearchInputRef = useRef<HTMLInputElement | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  // Ctrl+K opens Eqosy Universal Search Modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchModalOpen(false);
        setNotifPopoverOpen(false);
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (searchModalOpen) {
      const t = setTimeout(() => modalSearchInputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [searchModalOpen]);

  // Close popovers when clicking outside
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifPopoverOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('eqosy_admin_recent_searches');
      if (saved) setRecentSearches(JSON.parse(saved));
    } catch {
      // Ignore storage read errors
    }
  }, []);

  useEffect(() => {
    setAdminOrders(parentOrders);
  }, [parentOrders]);

  useEffect(() => {
    if (subRoute === 'orders' && typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase();
      if (p.endsWith('/orders/all') || p.endsWith('/orders')) {
        setOrderFilter('all');
      }
    }
  }, [subRoute]);

  const loadAllAdminData = useCallback(
    async (selectedRange: 'today' | '7d' | 'all' = range) => {
      const [dash, items, freshOrders] = await Promise.all([
        fetchAdminDashboardFromApi(selectedRange),
        adminFetchMenuViaApi(),
        fetchOrdersFromApi(),
      ]);
      if (dash) setDashboard(dash);
      if (items) setMenuItems(items);
      if (freshOrders) setAdminOrders(freshOrders);
      setLoading(false);
    },
    [range]
  );

  useEffect(() => {
    void loadAllAdminData(range);
  }, [range, loadAllAdminData]);

  useEffect(() => {
    const unsub = subscribeToOrderEvents({
      onOrderUpdate: (payload) => {
        if (payload?.order?.stage === 'confirmed') {
          try {
            playOrderChime();
          } catch {
            // Ignore autoplay restriction
          }
          onToast(`New pending order #${payload.order.id}`);
        }
        void loadAllAdminData(range);
      },
      onMenuUpdate: (items) => {
        setMenuItems(items);
        void loadAllAdminData(range);
      },
      onRestaurantStatus: () => void loadAllAdminData(range),
      onDeliveryStatus: () => void loadAllAdminData(range),
      onAdminUpdate: () => void loadAllAdminData(range),
    });
    return () => unsub();
  }, [range, loadAllAdminData, onToast]);

  const handleOverride = async (
    orderId: string,
    action:
      | 'accept'
      | 'ready'
      | 'pickup'
      | 'arriving'
      | 'delivered'
      | 'cancel'
      | 'reassign_captain',
    extra?: { captainName?: string; captainPhone?: string; captainVehicle?: string; reason?: string }
  ) => {
    setBusyOrderId(orderId);
    try {
      const res = await adminOverrideOrderViaApi(orderId, { action, ...(extra || {}) });
      if (res.error) {
        onToast(res.error);
      } else if (res.order) {
        onOrderSynced(res.order);
        await loadAllAdminData(range);
        onToast(`Order #${orderId} updated (${action.replace('_', ' ')})`);
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = (orderSearch || globalSearch).trim().toLowerCase();
    return adminOrders.filter((o) => {
      if (q) {
        const match =
          o.id.toLowerCase().includes(q) ||
          (o.customerName || '').toLowerCase().includes(q) ||
          (o.customerPhone || '').toLowerCase().includes(q) ||
          o.items.some(
            (e) =>
              e.item.name.toLowerCase().includes(q) ||
              e.item.storeName.toLowerCase().includes(q)
          );
        if (!match) return false;
      }
      if (orderFilter === 'all') return true;
      if (orderFilter === 'voice') return o.orderedVia === 'voice';
      return getAdminOrderStageKey(o) === orderFilter;
    });
  }, [adminOrders, orderFilter, orderSearch, globalSearch]);

  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const pendingWithdrawalsCount = dashboard?.counts.pendingWithdrawals || 0;
  const pendingOrdersCount = dashboard?.pipeline.pending || 0;
  const activeOrdersCount = dashboard?.kpis.activeOrders || 0;
  const offlineStoresCount = useMemo(
    () => (dashboard?.stores || []).filter((s) => !s.isOnline).length,
    [dashboard]
  );
  const outOfStockCount = useMemo(
    () => menuItems.filter((i) => i.isAvailable === false).length,
    [menuItems]
  );
  const totalBellCount =
    unreadNotifCount + pendingWithdrawalsCount + outOfStockCount + pendingOrdersCount;

  // Universal Search results across Orders, Restaurants, Products, Customers, Categories
  const universalResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];

    const results: {
      type: 'Order' | 'Restaurant' | 'Product' | 'User' | 'Category';
      title: string;
      description: string;
      action: () => void;
    }[] = [];

    adminOrders
      .filter(
        (o) =>
          o.id.toLowerCase().includes(q) ||
          (o.customerName || '').toLowerCase().includes(q) ||
          (o.customerPhone || '').includes(q)
      )
      .slice(0, 4)
      .forEach((o) => {
        results.push({
          type: 'Order',
          title: `Order #${o.id}`,
          description: `${o.customerName || 'Customer'} • ₹${o.total} • ${getOrderStatusBadge(o).label}`,
          action: () => {
            setSelectedOrder(o);
            onNavigateSubRoute('orders');
          },
        });
      });

    (dashboard?.stores || [])
      .filter((s) => s.name.toLowerCase().includes(q) || s.cuisine.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((s) => {
        results.push({
          type: 'Restaurant',
          title: s.name,
          description: `${s.cuisine} • ${s.isOnline ? 'Online' : 'Offline'}`,
          action: () => onNavigateSubRoute('restaurants'),
        });
      });

    menuItems
      .filter((m) => m.name.toLowerCase().includes(q) || m.storeName.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((m) => {
        results.push({
          type: 'Product',
          title: m.name,
          description: `${m.storeName} • ₹${m.price}`,
          action: () => onNavigateSubRoute('menu'),
        });
      });

    (dashboard?.accounts || [])
      .filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          (a.phone || '').includes(q) ||
          (a.email || '').toLowerCase().includes(q)
      )
      .slice(0, 3)
      .forEach((a) => {
        results.push({
          type: 'User',
          title: a.name,
          description: `${a.role.toUpperCase()} • ${a.phone}`,
          action: () => onNavigateSubRoute('customers'),
        });
      });

    (dashboard?.categories || [])
      .filter((c) => c.name.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((c) => {
        results.push({
          type: 'Category',
          title: c.name,
          description: `Slug: ${c.slug}`,
          action: () => onNavigateSubRoute('categories'),
        });
      });

    return results;
  }, [globalSearch, adminOrders, dashboard, menuItems, onNavigateSubRoute]);

  const groupedSearchResults = useMemo(() => {
    const groups: Record<string, typeof universalResults> = {};
    universalResults.forEach((r) => {
      if (!groups[r.type]) groups[r.type] = [];
      groups[r.type].push(r);
    });
    return groups;
  }, [universalResults]);

  const handleSearchResultPick = (item: (typeof universalResults)[number]) => {
    const updated = [item.title, ...recentSearches.filter((s) => s !== item.title)].slice(0, 5);
    setRecentSearches(updated);
    try {
      localStorage.setItem('eqosy_admin_recent_searches', JSON.stringify(updated));
    } catch {
      // Ignore storage write errors
    }
    setSearchModalOpen(false);
    item.action();
  };

  // Notifications popover feed combining real AI notifications, pending withdrawals & out-of-stock approvals
  const popoverTasks = useMemo(() => {
    const list: {
      id: string;
      category: 'orders' | 'approvals' | 'withdrawals';
      badge: string;
      badgeStyle: string;
      title: string;
      message: string;
      timeLabel: string;
      onOpen: () => void;
    }[] = [];

    if (pendingOrdersCount > 0) {
      list.push({
        id: 'task-pending-orders',
        category: 'orders',
        badge: 'PENDING ORDER',
        badgeStyle: 'bg-red-50 text-red-700 border border-red-200 font-black',
        title: `${pendingOrdersCount} Pending Order(s) Awaiting Accept`,
        message: 'Tap to inspect and accept/dispatch pending orders in real time.',
        timeLabel: 'Live',
        onOpen: () => {
          setOrderFilter('pending');
          onNavigateSubRoute('orders');
        },
      });
    }

    if (outOfStockCount > 0) {
      list.push({
        id: 'task-food-approval',
        category: 'approvals',
        badge: 'FOOD',
        badgeStyle: 'bg-amber-50 text-amber-800 border border-amber-200',
        title: `${outOfStockCount} Dish(es) Marked Unavailable`,
        message: 'Review Food Approval queue to toggle availability live.',
        timeLabel: 'Action needed',
        onOpen: () => onNavigateSubRoute('food-approval'),
      });
    }

    if (pendingWithdrawalsCount > 0) {
      list.push({
        id: 'task-withdrawals',
        category: 'withdrawals',
        badge: 'WITHDRAWAL',
        badgeStyle: 'bg-green-50 text-green-700 border border-green-200',
        title: `${pendingWithdrawalsCount} Pending Store Payout Request(s)`,
        message: 'Approve or settle partner payout requests in ledger.',
        timeLabel: 'Pending',
        onOpen: () => onNavigateSubRoute('payouts'),
      });
    }

    notifications.slice(0, 12).forEach((n) => {
      list.push({
        id: n.id,
        category: 'orders',
        badge: n.eventType?.toUpperCase() || 'ORDER',
        badgeStyle: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        title: n.title,
        message: n.spokenMessage,
        timeLabel: new Date(n.createdAt).toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        onOpen: () => onNavigateSubRoute('orders'),
      });
    });

    if (activeNotifTab === 'all') return list;
    return list.filter((t) => t.category === activeNotifTab);
  }, [notifications, outOfStockCount, pendingWithdrawalsCount, activeNotifTab, onNavigateSubRoute]);

  // Live signals feed for AdminHome Operations Command
  const liveSignals = useMemo(() => {
    const items: {
      type: 'order_pending' | 'order_delivered' | 'order_cancelled' | 'restaurant' | 'delivery';
      title: string;
      detail: string;
      time: string;
      onClick: () => void;
    }[] = [];

    adminOrders.slice(0, 6).forEach((o) => {
      const st = getAdminOrderStageKey(o);
      const t = new Date(o.createdAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      if (st === 'delivered') {
        items.push({
          type: 'order_delivered',
          title: `Order #${o.id} Delivered`,
          detail: `${o.customerName || 'Customer'} • ₹${o.total} via ${o.captainName}`,
          time: t,
          onClick: () => setSelectedOrder(o),
        });
      } else if (st === 'cancelled') {
        items.push({
          type: 'order_cancelled',
          title: `Order #${o.id} Cancelled`,
          detail: o.cancelReason || `${o.paymentMethod} • ₹${o.total}`,
          time: t,
          onClick: () => setSelectedOrder(o),
        });
      } else {
        items.push({
          type: 'order_pending',
          title: `Order #${o.id} • ${getOrderStatusBadge(o).label}`,
          detail: `${o.items[0]?.item.storeName || 'Kitchen'} → ${o.customerName || 'Customer'} (₹${o.total})`,
          time: t,
          onClick: () => setSelectedOrder(o),
        });
      }
    });

    (dashboard?.stores || []).slice(0, 2).forEach((s) => {
      items.push({
        type: 'restaurant',
        title: `${s.name} (${s.isOnline ? 'Online' : 'Offline'})`,
        detail: `${s.ordersCount} orders • Net payout ₹${s.netPayout}`,
        time: s.eta,
        onClick: () => onNavigateSubRoute('restaurants'),
      });
    });

    if (dashboard) {
      items.push({
        type: 'delivery',
        title: `Fleet Status (${dashboard.counts.captains} Partners)`,
        detail: `COD in hand ₹${dashboard.kpis.deliveryCashInHand} • Pocket ₹${dashboard.kpis.deliveryPocketBalance}`,
        time: dashboard.kpis.deliveryOnline ? 'Live' : 'Offline',
        onClick: () => onNavigateSubRoute('captains'),
      });
    }

    return items;
  }, [adminOrders, dashboard, onNavigateSubRoute]);

  // Order mix slices for Donut Chart & Order States card
  const orderMixSlices: OrderMixSlice[] = useMemo(() => {
    const p = dashboard?.pipeline;
    const inProgress = (p?.preparing || 0) + (p?.ready || 0) + (p?.onTheWay || 0);
    return [
      { label: 'Delivered', value: p?.delivered || 0, color: '#0ea5e9', filterId: 'delivered' },
      { label: 'Cancelled', value: p?.cancelled || 0, color: '#ef4444', filterId: 'cancelled' },
      { label: 'In Progress', value: inProgress, color: '#f59e0b', filterId: 'preparing' },
      { label: 'Pending', value: p?.pending || 0, color: '#10b981', filterId: 'pending' },
    ];
  }, [dashboard]);

  const handleSelectRoute = (tab: AdminSubRoute) => {
    onNavigateSubRoute(tab);
    setMobileDrawerOpen(false);
  };

  const toggleExpand = (key: string) => {
    setExpandedMenus((prev) => {
      const isOpen = Boolean(prev[key]);
      if (isOpen) return { ...prev, [key]: false };
      const next: Record<string, boolean> = {};
      Object.keys(prev).forEach((k) => {
        next[k] = false;
      });
      next[key] = true;
      return next;
    });
  };

  const matchesSidebarSearch = (label: string) => {
    const q = sidebarSearch.trim().toLowerCase();
    return !q || label.toLowerCase().includes(q);
  };

  const handleExportOrdersCsv = () => {
    const headers = ['Order ID', 'Date', 'Customer', 'Phone', 'Restaurant', 'Items', 'Status', 'Payment', 'Total'];
    const rows = filteredOrders.map((o) => [
      o.id,
      new Date(o.createdAt).toLocaleString('en-IN'),
      o.customerName || 'Ananya Sharma',
      o.customerPhone || '9876543210',
      o.items[0]?.item.storeName || 'Zestoo Oven Kitchen',
      o.items.map((i) => `${i.quantity}x ${i.item.name}`).join('; '),
      getOrderStatusBadge(o).label,
      o.paymentMethod,
      String(o.total),
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zestoo-orders-${orderFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Exported ${filteredOrders.length} orders to CSV`);
  };

  const SidebarBadge = ({
    count,
    isActive,
    pulse = true,
  }: {
    count: number;
    isActive?: boolean;
    pulse?: boolean;
  }) => {
    if (!count || count <= 0) return null;
    return (
      <span
        className={`ml-auto shrink-0 inline-flex min-w-[1.25rem] h-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-black tracking-tight text-white shadow-sm ${
          pulse ? 'animate-pulse' : ''
        } ${
          isActive
            ? 'bg-red-600 ring-1 ring-white/25'
            : 'bg-red-500 shadow-red-500/40'
        }`}
      >
        {count > 99 ? '99+' : count}
      </span>
    );
  };

  const SectionHeaderWithPending = ({
    label,
    pendingCount = 0,
    isCollapsed = false,
  }: {
    label: string;
    pendingCount?: number;
    isCollapsed?: boolean;
  }) => {
    if (isCollapsed) return null;
    return (
      <div className="mt-4 pt-3 border-t border-neutral-800/60 px-3 py-1 flex items-center justify-between gap-2">
        <span className="text-neutral-400 font-bold text-xs uppercase tracking-wider truncate">
          {label}
        </span>
        {pendingCount > 0 && (
          <span
            title={`${pendingCount} pending`}
            className="shrink-0 inline-flex min-w-[1.25rem] h-4 items-center justify-center rounded-full bg-red-600 px-1.5 text-[9px] font-black text-white shadow-sm shadow-red-600/40 animate-pulse"
          >
            {pendingCount > 99 ? '99+' : pendingCount}
          </span>
        )}
      </div>
    );
  };

  const renderSidebar = (isMobile = false) => {
    const collapsed = !isMobile && sidebarCollapsed;
    const navLinkClass = (active: boolean) =>
      `flex w-full items-center gap-2.5 px-3 py-2 rounded-lg transition-all duration-200 text-left text-sm ${
        active
          ? 'bg-white/10 text-white border border-white/15 font-semibold'
          : 'text-neutral-300 border border-transparent hover:bg-white/5 hover:text-white font-medium'
      } ${collapsed ? 'justify-center px-2' : ''}`;

    const subItemClass = (active: boolean) =>
      `flex w-full items-center gap-2 px-3 py-1.5 rounded-md transition-all duration-200 text-sm text-left ${
        active
          ? 'bg-white/10 text-white font-semibold'
          : 'text-neutral-300 hover:bg-white/5 hover:text-white font-normal'
      }`;

    return (
      <div className="flex h-full flex-col bg-neutral-950 text-neutral-200 select-none">
        {/* Eqosy Dark Header */}
        <div className="shrink-0 px-3 py-3 border-b border-neutral-800/60 bg-neutral-900">
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => handleSelectRoute('dashboard')}
              className={`flex items-center gap-2.5 ${collapsed ? 'mx-auto' : ''}`}
            >
              <img
                src="/images/app-icon.png"
                alt="Eqosy"
                className="h-9 w-9 shrink-0 rounded-lg border border-white/15 object-cover"
              />
              {!collapsed && (
                <div className="text-left">
                  <span className="font-display text-base font-black tracking-tight text-white block leading-none">
                    eqosy
                  </span>
                  <span className="text-[10px] font-semibold text-neutral-400">
                    Zestoo Food Ops
                  </span>
                </div>
              )}
            </button>

            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="rounded-lg p-1.5 text-neutral-300 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            ) : (
              !collapsed && (
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(true)}
                  className="rounded-lg p-1.5 text-neutral-300 hover:bg-white/5 hover:text-white transition-all"
                  title="Collapse sidebar"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )
            )}
          </div>

          {collapsed && !isMobile && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="w-full flex items-center justify-center rounded-lg p-1.5 text-neutral-300 hover:bg-white/5 hover:text-white mb-1"
              title="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}

          {!collapsed && (
            <>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-neutral-300 uppercase tracking-wider text-left">
                  Admin Panel
                </h2>
                <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white border border-white/10">
                  FOOD
                </span>
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 w-4 h-4" />
                <input
                  type="text"
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder="Search Menu..."
                  className="w-full pl-9 pr-8 py-2 bg-neutral-900 border border-neutral-800 rounded-lg text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                />
                {sidebarSearch && (
                  <button
                    type="button"
                    onClick={() => setSidebarSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Scrollable Eqosy Sidebar Menu */}
        <nav className="no-scrollbar flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-1.5">
          {/* Admin Management Expandable */}
          {matchesSidebarSearch('Admin Management Admins Settings Accounts') && (
            <div>
              <button
                type="button"
                onClick={() =>
                  collapsed ? handleSelectRoute('settings') : toggleExpand('admin')
                }
                className={navLinkClass(false)}
                title={collapsed ? 'Admin Management' : undefined}
              >
                <UserCog className="w-4 h-4 shrink-0 text-neutral-300" />
                {!collapsed && (
                  <>
                    <span className="font-medium truncate flex-1">Admin Management</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-neutral-300 transition-transform duration-200 ${
                        expandedMenus.admin ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </>
                )}
              </button>
              {!collapsed && expandedMenus.admin && (
                <div className="ml-5 mt-1 space-y-1 pl-3">
                  <button
                    type="button"
                    onClick={() => handleSelectRoute('customers')}
                    className={subItemClass(subRoute === 'customers')}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        subRoute === 'customers' ? 'bg-white scale-125' : 'bg-neutral-400'
                      }`}
                    />
                    <span className="truncate">Admins &amp; Accounts</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectRoute('settings')}
                    className={subItemClass(subRoute === 'settings')}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        subRoute === 'settings' ? 'bg-white scale-125' : 'bg-neutral-400'
                      }`}
                    />
                    <span className="truncate">Business Setup</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {matchesSidebarSearch('Dashboard') && (
            <button
              type="button"
              onClick={() => handleSelectRoute('dashboard')}
              className={navLinkClass(subRoute === 'dashboard')}
              title={collapsed ? 'Dashboard' : undefined}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">Dashboard</span>}
            </button>
          )}

          {matchesSidebarSearch('Point of Sale POS') && (
            <button
              type="button"
              onClick={() => handleSelectRoute('pos')}
              className={navLinkClass(subRoute === 'pos')}
              title={collapsed ? 'Point of Sale' : undefined}
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">Point of Sale</span>}
            </button>
          )}

          {/* FOOD MANAGEMENT */}
          <SectionHeaderWithPending
            label="FOOD MANAGEMENT"
            pendingCount={outOfStockCount}
            isCollapsed={collapsed}
          />

          {matchesSidebarSearch('Food Approval') && (
            <button
              type="button"
              onClick={() => handleSelectRoute('food-approval')}
              className={`${navLinkClass(subRoute === 'food-approval')} relative`}
              title={collapsed ? 'Food Approval' : undefined}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {collapsed && outOfStockCount > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-neutral-950 animate-pulse" />
              )}
              {!collapsed && (
                <div className="flex-1 flex items-center justify-between overflow-hidden">
                  <span className="truncate font-semibold">Food Approval</span>
                  <SidebarBadge count={outOfStockCount} isActive={subRoute === 'food-approval'} />
                </div>
              )}
            </button>
          )}

          {matchesSidebarSearch('Foods Restaurant Foods List Menu') && (
            <div>
              <button
                type="button"
                onClick={() =>
                  collapsed ? handleSelectRoute('menu') : toggleExpand('foods')
                }
                className={`${navLinkClass(subRoute === 'menu')} relative`}
                title={collapsed ? 'Foods' : undefined}
              >
                <Utensils className="w-4 h-4 shrink-0" />
                {collapsed && outOfStockCount > 0 && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-neutral-950 animate-pulse" />
                )}
                {!collapsed && (
                  <>
                    <span className="truncate font-semibold flex-1">Foods</span>
                    <SidebarBadge count={outOfStockCount} isActive={subRoute === 'menu'} />
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-neutral-300 transition-transform duration-200 ${
                        expandedMenus.foods ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </>
                )}
              </button>
              {!collapsed && expandedMenus.foods && (
                <div className="ml-5 mt-1 space-y-1 pl-3">
                  <button
                    type="button"
                    onClick={() => handleSelectRoute('menu')}
                    className={subItemClass(subRoute === 'menu')}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        subRoute === 'menu' ? 'bg-white scale-125' : 'bg-neutral-400'
                      }`}
                    />
                    <span className="truncate">Restaurant Foods List</span>
                    <span className="ml-auto text-[10px] font-bold text-neutral-400">
                      {menuItems.length}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {matchesSidebarSearch('Categories Category') && (
            <button
              type="button"
              onClick={() => handleSelectRoute('categories')}
              className={navLinkClass(subRoute === 'categories')}
              title={collapsed ? 'Categories' : undefined}
            >
              <FolderTree className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate font-semibold">Categories</span>}
            </button>
          )}

          {/* RESTAURANT MANAGEMENT */}
          <SectionHeaderWithPending
            label="RESTAURANT MANAGEMENT"
            pendingCount={offlineStoresCount}
            isCollapsed={collapsed}
          />

          {matchesSidebarSearch('Zone Setup Zone Order Control') && (
            <button
              type="button"
              onClick={() => handleSelectRoute('zones')}
              className={navLinkClass(subRoute === 'zones')}
              title={collapsed ? 'Zone Setup' : undefined}
            >
              <MapPin className="w-4 h-4 shrink-0" />
              {!collapsed && (
                <div className="flex-1 flex items-center justify-between overflow-hidden">
                  <span className="truncate font-semibold">Zone Setup (Map)</span>
                  <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-neutral-200">
                    {dashboard?.zones.length || 0}
                  </span>
                </div>
              )}
            </button>
          )}

          {matchesSidebarSearch('Restaurants Commission List') && (
            <div>
              <button
                type="button"
                onClick={() =>
                  collapsed ? handleSelectRoute('restaurants') : toggleExpand('restaurants')
                }
                className={`${navLinkClass(
                  subRoute === 'restaurants' || subRoute === 'restaurant-commission'
                )} relative`}
                title={collapsed ? 'Restaurants' : undefined}
              >
                <Store className="w-4 h-4 shrink-0" />
                {collapsed && offlineStoresCount > 0 && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-neutral-950 animate-pulse" />
                )}
                {!collapsed && (
                  <>
                    <span className="truncate font-semibold flex-1">Restaurants</span>
                    <SidebarBadge
                      count={offlineStoresCount}
                      isActive={subRoute === 'restaurants'}
                    />
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-neutral-300 transition-transform duration-200 ${
                        expandedMenus.restaurants ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </>
                )}
              </button>
              {!collapsed && expandedMenus.restaurants && (
                <div className="ml-5 mt-1 space-y-1 pl-3">
                  <button
                    type="button"
                    onClick={() => handleSelectRoute('restaurants')}
                    className={subItemClass(subRoute === 'restaurants')}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        subRoute === 'restaurants' ? 'bg-white scale-125' : 'bg-neutral-400'
                      }`}
                    />
                    <span className="truncate">Restaurants List</span>
                    <span className="ml-auto text-[10px] font-bold text-neutral-400">
                      {dashboard?.counts.restaurants || 0}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectRoute('restaurant-commission')}
                    className={subItemClass(subRoute === 'restaurant-commission')}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        subRoute === 'restaurant-commission'
                          ? 'bg-white scale-125'
                          : 'bg-neutral-400'
                      }`}
                    />
                    <span className="truncate">Restaurant Commission</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ORDER MANAGEMENT */}
          <SectionHeaderWithPending
            label="ORDER MANAGEMENT"
            pendingCount={pendingOrdersCount}
            isCollapsed={collapsed}
          />

          {matchesSidebarSearch('Orders All Pending Preparing Ready Delivered Cancelled Voice') && (
            <div>
              <button
                type="button"
                onClick={() =>
                  collapsed ? handleSelectRoute('orders') : toggleExpand('orders')
                }
                className={`${navLinkClass(subRoute === 'orders')} relative`}
                title={collapsed ? 'Orders' : undefined}
              >
                <FileText className="w-4 h-4 shrink-0" />
                {collapsed && activeOrdersCount > 0 && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-neutral-950 animate-pulse" />
                )}
                {!collapsed && (
                  <>
                    <span className="truncate font-semibold flex-1">Orders</span>
                    <SidebarBadge
                      count={pendingOrdersCount > 0 ? pendingOrdersCount : activeOrdersCount}
                      isActive={subRoute === 'orders'}
                    />
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-neutral-300 transition-transform duration-200 ${
                        expandedMenus.orders ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </>
                )}
              </button>
              {!collapsed && expandedMenus.orders && (
                <div className="ml-5 mt-1 space-y-1 pl-3">
                  {ORDER_FILTER_TABS.map((st) => {
                    const active = subRoute === 'orders' && orderFilter === st.id;
                    const countMap: Record<string, number> = {
                      all: dashboard?.kpis.totalOrders || 0,
                      pending: dashboard?.pipeline.pending || 0,
                      preparing: dashboard?.pipeline.preparing || 0,
                      ready: dashboard?.pipeline.ready || 0,
                      'on-the-way': dashboard?.pipeline.onTheWay || 0,
                      delivered: dashboard?.pipeline.delivered || 0,
                      cancelled: dashboard?.pipeline.cancelled || 0,
                      voice: dashboard?.kpis.voiceOrdersCount || 0,
                    };
                    const c = countMap[st.id] || 0;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setOrderFilter(st.id);
                          handleSelectRoute('orders');
                        }}
                        className={subItemClass(active)}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            active ? 'bg-white scale-125' : 'bg-neutral-400'
                          }`}
                        />
                        <span className="truncate">{st.label}</span>
                        {c > 0 && (
                          <span
                            className={`ml-auto rounded-full px-1.5 py-0.5 text-[9px] font-black ${
                              st.id === 'pending'
                                ? 'bg-red-500 text-white animate-pulse'
                                : active
                                ? 'bg-white/20 text-white'
                                : 'bg-white/10 text-neutral-300'
                            }`}
                          >
                            {c}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* CUSTOMER MANAGEMENT */}
          <SectionHeaderWithPending
            label="CUSTOMER MANAGEMENT"
            pendingCount={unreadNotifCount}
            isCollapsed={collapsed}
          />

          {matchesSidebarSearch('Customers Wallets') && (
            <button
              type="button"
              onClick={() => handleSelectRoute('customers')}
              className={navLinkClass(subRoute === 'customers')}
              title={collapsed ? 'Customers' : undefined}
            >
              <Users className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate font-semibold">Customers</span>}
            </button>
          )}

          {matchesSidebarSearch('Notifications AI Alerts') && (
            <button
              type="button"
              onClick={() => handleSelectRoute('notifications')}
              className={`${navLinkClass(subRoute === 'notifications')} relative`}
              title={collapsed ? 'Notifications' : undefined}
            >
              <Bell className="w-4 h-4 shrink-0" />
              {collapsed && unreadNotifCount > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-neutral-950 animate-pulse" />
              )}
              {!collapsed && (
                <div className="flex-1 flex items-center justify-between overflow-hidden">
                  <span className="truncate font-semibold">Admin Notifications</span>
                  <SidebarBadge count={unreadNotifCount} isActive={subRoute === 'notifications'} />
                </div>
              )}
            </button>
          )}

          {/* DELIVERYMAN MANAGEMENT */}
          <SectionHeaderWithPending label="DELIVERYMAN MANAGEMENT" isCollapsed={collapsed} />

          {matchesSidebarSearch('Deliveryman List Captains Commission Cash Limit') && (
            <div>
              <button
                type="button"
                onClick={() =>
                  collapsed ? handleSelectRoute('captains') : toggleExpand('deliveryman')
                }
                className={navLinkClass(
                  subRoute === 'captains' || subRoute === 'delivery-boy-commission'
                )}
                title={collapsed ? 'Deliveryman' : undefined}
              >
                <Truck className="w-4 h-4 shrink-0" />
                {!collapsed && (
                  <>
                    <span className="truncate font-semibold flex-1">Deliveryman</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-neutral-300 transition-transform duration-200 ${
                        expandedMenus.deliveryman ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </>
                )}
              </button>
              {!collapsed && expandedMenus.deliveryman && (
                <div className="ml-5 mt-1 space-y-1 pl-3">
                  <button
                    type="button"
                    onClick={() => handleSelectRoute('captains')}
                    className={subItemClass(subRoute === 'captains')}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        subRoute === 'captains' ? 'bg-white scale-125' : 'bg-neutral-400'
                      }`}
                    />
                    <span className="truncate">Deliveryman List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectRoute('delivery-boy-commission')}
                    className={subItemClass(subRoute === 'delivery-boy-commission')}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        subRoute === 'delivery-boy-commission'
                          ? 'bg-white scale-125'
                          : 'bg-neutral-400'
                      }`}
                    />
                    <span className="truncate">Delivery Commission</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {matchesSidebarSearch('Delivery Cash Limit Fee') && (
            <button
              type="button"
              onClick={() => handleSelectRoute('delivery-boy-commission')}
              className={navLinkClass(subRoute === 'delivery-boy-commission')}
              title={collapsed ? 'Delivery & Platform Fee' : undefined}
            >
              <IndianRupee className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate font-semibold">Delivery &amp; Fee</span>}
            </button>
          )}

          {/* REPORT & TRANSACTION MANAGEMENT */}
          <SectionHeaderWithPending
            label="TRANSACTION MANAGEMENT"
            pendingCount={pendingWithdrawalsCount}
            isCollapsed={collapsed}
          />

          {matchesSidebarSearch('Transaction Report Dynamic Earnings') && (
            <button
              type="button"
              onClick={() => handleSelectRoute('earnings')}
              className={navLinkClass(subRoute === 'earnings')}
              title={collapsed ? 'Transaction Report' : undefined}
            >
              <TrendingUp className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate font-semibold">Transaction Report</span>}
            </button>
          )}

          {matchesSidebarSearch('Restaurant Withdraws Payouts') && (
            <button
              type="button"
              onClick={() => handleSelectRoute('payouts')}
              className={navLinkClass(subRoute === 'payouts')}
              title={collapsed ? 'Restaurant Withdraws' : undefined}
            >
              <Wallet className="w-4 h-4 shrink-0" />
              {!collapsed && (
                <div className="flex-1 flex items-center justify-between overflow-hidden">
                  <span className="truncate font-semibold">Restaurant Withdraws</span>
                  <SidebarBadge
                    count={pendingWithdrawalsCount}
                    isActive={subRoute === 'payouts'}
                  />
                </div>
              )}
            </button>
          )}

          {matchesSidebarSearch('Business Setup Food Settings') && (
            <button
              type="button"
              onClick={() => handleSelectRoute('settings')}
              className={navLinkClass(subRoute === 'settings')}
              title={collapsed ? 'Food Settings' : undefined}
            >
              <Settings className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate font-semibold">Food Settings</span>}
            </button>
          )}
        </nav>

        {/* Footer */}
        {!collapsed && (
          <div className="border-t border-neutral-800/60 bg-neutral-900/70 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-2.5 py-2 border border-white/5">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">{account.name}</p>
                <p className="truncate text-[10px] text-neutral-400">
                  {maskEmail(account.email, account.phone)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onNavigatePortal('/')}
                  title="Open User App"
                  className="rounded-md p-1.5 text-neutral-300 hover:bg-white/10 hover:text-white"
                >
                  <Compass className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Logout Admin"
                  className="rounded-md p-1.5 text-neutral-300 hover:bg-rose-500/20 hover:text-rose-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (loading && !dashboard) {
    return (
      <div className="min-h-screen bg-neutral-100 p-6 space-y-6">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/60">
          <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-orange-400 via-rose-500 to-amber-400 animate-pulse" />
        </div>
        <div className="flex items-center justify-between rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="space-y-2">
            <div className="h-6 w-48 rounded-lg bg-slate-200/80 animate-pulse" />
            <div className="h-4 w-72 rounded-lg bg-slate-100 animate-pulse" />
          </div>
          <div className="h-10 w-32 rounded-xl bg-slate-200/80 animate-pulse" />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm space-y-3"
            >
              <div className="h-4 w-24 rounded bg-slate-100 animate-pulse" />
              <div className="h-8 w-16 rounded-lg bg-slate-200/80 animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const periodLabel =
    range === 'all' ? 'Overall' : range === 'today' ? "Today's" : 'Last 7 days';

  const taxEstimate = Math.round(
    ((dashboard?.kpis.foodSubtotal || 0) * (dashboard?.settings.taxPercent ?? 5)) / 100
  );
  const totalRevenueHelper = [
    `Comm: ${formatInr(dashboard?.kpis.platformCommission || 0)}`,
    `Delivery: ${formatInr(dashboard?.kpis.deliveryFeeCollected || 0)}`,
    `Rider: -${formatInr(dashboard?.kpis.riderPayouts || 0)}`,
  ].join(' • ');

  return (
    <div className="flex h-screen bg-neutral-200 text-neutral-900 overflow-hidden">
      {/* Left Eqosy Dark Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-neutral-800/60 transition-all duration-300 lg:block h-screen ${
          sidebarCollapsed ? 'w-20' : 'w-72'
        }`}
      >
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div
          onClick={() => setMobileDrawerOpen(false)}
          className="fixed inset-0 z-50 flex bg-gray-900/50 lg:hidden"
        >
          <div onClick={(e) => e.stopPropagation()} className="h-full w-72 shadow-2xl">
            {renderSidebar(true)}
          </div>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex-1 flex min-h-0 flex-col min-w-0">
        {/* Eqosy Top Navbar */}
        <header className="sticky top-0 z-40 bg-white border-b border-neutral-200 shadow-sm shrink-0">
          <div className="flex items-center justify-between px-4 lg:px-6 py-3 gap-4">
            {/* Left: Mobile Menu + Brand */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden p-2 rounded-md text-neutral-700 hover:bg-neutral-100 hover:text-black transition-colors"
                aria-label="Toggle menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2.5">
                <span className="font-display text-lg font-black tracking-tight text-neutral-900 lg:hidden">
                  eqosy
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Live MongoDB
                </span>
              </div>
            </div>

            {/* Center: Eqosy Pill Search Button (Ctrl+K) */}
            <div className="flex-1 flex justify-center max-w-md mx-2 sm:mx-6">
              <button
                type="button"
                onClick={() => setSearchModalOpen(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-neutral-100 text-neutral-600 cursor-pointer hover:bg-neutral-200 transition-colors w-full border border-neutral-200"
              >
                <Search className="w-4 h-4 text-neutral-700" />
                <span className="text-sm flex-1 text-left text-neutral-700 truncate">
                  {globalSearch ? `Searching: ${globalSearch}` : 'Search'}
                </span>
                <span className="hidden sm:inline-block text-xs px-2 py-0.5 rounded bg-white text-neutral-600 border border-neutral-200">
                  Ctrl+K
                </span>
              </button>
            </div>

            {/* Right: Refresh + Bell Popover + Admin Profile Dropdown */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void loadAllAdminData(range);
                  onToast('Live dashboard synced');
                }}
                className="h-10 w-10 rounded-full border border-neutral-200 bg-neutral-50 text-neutral-700 flex items-center justify-center hover:bg-neutral-100 transition-colors"
                title="Refresh live data"
              >
                <RefreshCw className="w-4 h-4" />
              </button>

              {/* Bell Notifications Popover */}
              <div ref={notifRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifPopoverOpen((v) => !v);
                    setProfileMenuOpen(false);
                  }}
                  className="relative h-10 w-10 rounded-full border border-neutral-200 bg-neutral-50 text-neutral-700 flex items-center justify-center hover:bg-neutral-100 transition-colors"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {totalBellCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[20px] h-5 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center px-1.5 shadow-md">
                      {totalBellCount > 99 ? '99+' : totalBellCount}
                    </span>
                  )}
                </button>

                {notifPopoverOpen && (
                  <div className="absolute right-0 mt-2 w-[360px] sm:w-[410px] border border-neutral-200 bg-white shadow-2xl rounded-3xl overflow-hidden z-50">
                    <div className="px-5 py-3.5 border-b border-neutral-100 flex items-center justify-between bg-slate-50/70">
                      <div>
                        <p className="text-sm font-black text-slate-900">
                          Notifications &amp; Pending Tasks
                        </p>
                        <p className="text-[11px] font-medium text-slate-500">
                          Orders, approvals &amp; partner payouts
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifPopoverOpen(false);
                          handleSelectRoute('notifications');
                        }}
                        className="text-xs font-bold text-emerald-600 hover:text-emerald-700"
                      >
                        View all
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 px-3 py-2 border-b border-neutral-100 bg-white overflow-x-auto no-scrollbar">
                      {(
                        [
                          { id: 'all', label: 'All', count: popoverTasks.length },
                          { id: 'orders', label: 'Orders', count: notifications.length },
                          { id: 'approvals', label: 'Approvals', count: outOfStockCount },
                          {
                            id: 'withdrawals',
                            label: 'Withdrawals',
                            count: pendingWithdrawalsCount,
                          },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveNotifTab(tab.id)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                            activeNotifTab === tab.id
                              ? 'bg-slate-900 text-white shadow-sm'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <span>{tab.label}</span>
                          {tab.count > 0 && (
                            <span
                              className={`px-1.5 rounded-full text-[9px] font-black ${
                                activeNotifTab === tab.id
                                  ? 'bg-white/20 text-white'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {tab.count}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>

                    <div className="max-h-[340px] overflow-y-auto p-3 space-y-2">
                      {popoverTasks.length === 0 ? (
                        <div className="px-6 py-10 text-center flex flex-col items-center gap-2">
                          <BellOff className="w-8 h-8 text-neutral-300" />
                          <p className="text-xs font-bold text-neutral-500">
                            No notifications in {activeNotifTab}
                          </p>
                        </div>
                      ) : (
                        popoverTasks.slice(0, 8).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setNotifPopoverOpen(false);
                              item.onOpen();
                            }}
                            className="w-full rounded-2xl border border-slate-100 bg-white hover:border-emerald-200 hover:bg-slate-50/80 p-3 text-left transition-all"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-black text-slate-900">
                                  {item.title}
                                </p>
                                <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                                  {item.message}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${item.badgeStyle}`}
                              >
                                {item.badge}
                              </span>
                            </div>
                            <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-slate-400">
                              <span className="text-emerald-600">Tap to inspect →</span>
                              <span>{item.timeLabel}</span>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Admin Profile Dropdown */}
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen((v) => !v);
                    setNotifPopoverOpen(false);
                  }}
                  className="flex items-center gap-2 pl-3 border-l border-neutral-200 cursor-pointer hover:bg-neutral-100 rounded-md px-2 py-1 transition-colors text-left"
                >
                  <div className="h-8 w-8 rounded-full bg-neutral-900 text-white flex items-center justify-center text-xs font-bold">
                    {getInitials(account.name)}
                  </div>
                  <div className="hidden md:block">
                    <p className="text-sm font-medium text-neutral-900 leading-tight">
                      {account.name || 'Admin User'}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {maskEmail(account.email, account.phone)}
                    </p>
                  </div>
                  <ChevronDown className="w-4 h-4 text-neutral-700 hidden md:block" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white border border-neutral-200 rounded-xl shadow-lg z-50 overflow-hidden">
                    <div className="p-4 border-b border-neutral-200 flex items-center gap-3">
                      <div className="w-11 h-11 rounded-full bg-neutral-100 flex items-center justify-center border border-neutral-300 font-semibold text-neutral-700">
                        {getInitials(account.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-900 truncate">
                          {account.name}
                        </p>
                        <p className="text-xs text-neutral-500 truncate">
                          {maskEmail(account.email, account.phone)}
                        </p>
                      </div>
                    </div>
                    <div className="p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          handleSelectRoute('settings');
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-neutral-800 rounded-lg hover:bg-neutral-100"
                      >
                        <Settings className="w-4 h-4" />
                        <span>Business Settings</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onNavigatePortal('/');
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-neutral-800 rounded-lg hover:bg-neutral-100"
                      >
                        <Compass className="w-4 h-4" />
                        <span>Open Customer App</span>
                      </button>
                      <div className="my-1 border-t border-neutral-200" />
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 rounded-lg hover:bg-red-50"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable Page Canvas (bg-neutral-100 matching Eqosy AdminLayout) */}
        <main className="flex-1 min-h-0 w-full max-w-full overflow-x-hidden overflow-y-auto bg-neutral-100 p-4 lg:p-6">
          {subRoute === 'pos' ? (
            <AdminPosTab
              menuItems={menuItems}
              onRefresh={() => loadAllAdminData(range)}
              onToast={onToast}
            />
          ) : subRoute === 'food-approval' && dashboard ? (
            <AdminMenuTab
              dashboard={dashboard}
              menuItems={menuItems}
              globalSearch={globalSearch}
              initialFilter="out-of-stock"
              title="Food Approval Queue"
              onRefresh={() => loadAllAdminData(range)}
              onMenuUpdated={(items) => {
                setMenuItems(items);
                onCatalogSynced(items);
              }}
              onToast={onToast}
            />
          ) : subRoute === 'categories' && dashboard ? (
            <AdminCategoriesTab
              dashboard={dashboard}
              menuItems={menuItems}
              onRefresh={() => loadAllAdminData(range)}
              onToast={onToast}
            />
          ) : subRoute === 'zones' && dashboard ? (
            <AdminZonesTab
              dashboard={dashboard}
              onRefresh={() => loadAllAdminData(range)}
              onToast={onToast}
            />
          ) : subRoute === 'restaurants' && dashboard ? (
            <AdminRestaurantsTab
              dashboard={dashboard}
              globalSearch={globalSearch}
              onRefresh={() => loadAllAdminData(range)}
              onToast={onToast}
            />
          ) : subRoute === 'menu' && dashboard ? (
            <AdminMenuTab
              dashboard={dashboard}
              menuItems={menuItems}
              globalSearch={globalSearch}
              onRefresh={() => loadAllAdminData(range)}
              onMenuUpdated={(items) => {
                setMenuItems(items);
                onCatalogSynced(items);
              }}
              onToast={onToast}
            />
          ) : subRoute === 'captains' && dashboard ? (
            <AdminCaptainsTab
              dashboard={dashboard}
              onRefresh={() => loadAllAdminData(range)}
              onNavigateCommission={() => handleSelectRoute('delivery-boy-commission')}
              onToast={onToast}
            />
          ) : subRoute === 'delivery-boy-commission' && dashboard ? (
            <AdminDeliveryCommissionTab
              dashboard={dashboard}
              onRefresh={() => loadAllAdminData(range)}
              onToast={onToast}
            />
          ) : subRoute === 'restaurant-commission' && dashboard ? (
            <AdminRestaurantCommissionTab
              dashboard={dashboard}
              onRefresh={() => loadAllAdminData(range)}
              onToast={onToast}
            />
          ) : (subRoute === 'earnings' || subRoute === 'payouts') && dashboard ? (
            <AdminEarningsPayoutsTab
              dashboard={dashboard}
              range={range}
              onRefresh={() => loadAllAdminData(range)}
              onToast={onToast}
            />
          ) : subRoute === 'customers' && dashboard ? (
            <AdminCustomersTab
              dashboard={dashboard}
              onRefresh={() => loadAllAdminData(range)}
              onToast={onToast}
            />
          ) : subRoute === 'settings' && dashboard ? (
            <AdminSettingsTab
              dashboard={dashboard}
              onRefresh={() => loadAllAdminData(range)}
              onNavigatePortal={onNavigatePortal}
              onToast={onToast}
            />
          ) : subRoute === 'notifications' ? (
            <div className="space-y-4">
              <EqosyPageHeader title="Admin Notifications" count={notifications.length} />
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {notifications.length === 0 ? (
                  <p className="p-12 text-center text-sm text-slate-500">No alerts yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className="flex items-start justify-between gap-4 px-6 py-4 hover:bg-slate-50"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                          <p className="mt-0.5 text-xs text-slate-600">{n.spokenMessage}</p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                          {n.orderId}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : subRoute === 'orders' ? (
            /* =========================================================
             * EQOSY ORDERS PAGE (OrdersTopbar.jsx + OrdersTable.jsx)
             * ========================================================= */
            <div className="space-y-5">
              {/* OrdersTopbar */}
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 lg:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-center gap-3">
                    <h1 className="text-xl lg:text-2xl font-bold text-slate-900 flex items-center gap-2.5">
                      <span>
                        {ORDER_FILTER_TABS.find((t) => t.id === orderFilter)?.label || 'All'} Orders
                      </span>
                      <span className="px-3 py-0.5 rounded-full text-sm font-semibold bg-slate-100 text-slate-700">
                        {filteredOrders.length}
                      </span>
                    </h1>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 sm:flex-initial">
                      <input
                        type="text"
                        placeholder="Search your order..."
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        className="pl-4 pr-10 py-2.5 w-full sm:w-72 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-slate-400"
                      />
                      <Search className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2" />
                    </div>

                    <select
                      value={orderFilter}
                      onChange={(e) =>
                        setOrderFilter(e.target.value as (typeof ORDER_FILTER_TABS)[number]['id'])
                      }
                      className="px-3.5 py-2.5 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-800 outline-none"
                    >
                      {ORDER_FILTER_TABS.map((tab) => (
                        <option key={tab.id} value={tab.id}>
                          {tab.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={handleExportOrdersCsv}
                      className="px-4 py-2.5 text-sm font-bold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 flex items-center gap-2 transition-all"
                    >
                      <Download className="w-4 h-4" />
                      <span>Export</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* OrdersTable */}
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden w-full">
                {filteredOrders.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20">
                    <div className="w-24 h-24 bg-slate-100 rounded-2xl flex items-center justify-center mb-4">
                      <Package className="w-10 h-10 text-slate-400" />
                    </div>
                    <p className="text-lg font-semibold text-slate-700 mb-1">No Data Found</p>
                    <p className="text-sm text-slate-500">
                      There are no orders matching your criteria
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-full text-left">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          <th className="px-5 py-4 text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                            SL
                          </th>
                          <th className="px-5 py-4 text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                            Order ID
                          </th>
                          <th className="px-5 py-4 text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                            Customer Information
                          </th>
                          <th className="px-5 py-4 text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                            Restaurant
                          </th>
                          <th className="px-5 py-4 text-[10px] font-bold text-slate-700 uppercase tracking-wider min-w-[220px]">
                            Food Items
                          </th>
                          <th className="px-5 py-4 text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                            Order Status
                          </th>
                          <th className="px-5 py-4 text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                            Restaurant Time
                          </th>
                          <th className="px-5 py-4 text-right text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                            Total Amount
                          </th>
                          <th className="px-5 py-4 text-right text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {filteredOrders.map((order, idx) => {
                          const stageKey = getAdminOrderStageKey(order);
                          const statusBadge = getOrderStatusBadge(order);
                          const timeInfo = getOrderTimePresentation(order);
                          const busy = busyOrderId === order.id;
                          return (
                            <tr key={order.id} className="align-top hover:bg-slate-50/80 transition-colors">
                              <td className="px-5 py-4 font-medium text-slate-600">{idx + 1}</td>
                              <td className="px-5 py-4 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setSelectedOrder(order)}
                                  className="text-xs font-bold text-slate-900 hover:text-blue-600 hover:underline"
                                >
                                  #{order.id}
                                </button>
                                <p className="mt-0.5 text-[11px] text-slate-400">
                                  {new Date(order.createdAt).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </p>
                                {order.orderedVia === 'voice' && (
                                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                    <Mic className="h-2.5 w-2.5" />
                                    Voice AI
                                  </span>
                                )}
                              </td>

                              <td className="px-5 py-4">
                                <p className="font-semibold text-slate-900">
                                  {order.customerName || 'Ananya Sharma'}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {order.customerPhone || '9876543210'}
                                </p>
                              </td>

                              <td className="px-5 py-4 font-medium text-slate-800">
                                {order.items[0]?.item.storeName || 'Zestoo Oven Kitchen'}
                              </td>

                              <td className="px-5 py-4">
                                <div className="space-y-1.5">
                                  {order.items.map((entry) => (
                                    <div
                                      key={entry.item.id}
                                      className="flex items-center justify-between gap-3"
                                    >
                                      <div className="flex items-center gap-2">
                                        <span className="inline-flex h-5 min-w-6 items-center justify-center rounded border border-slate-200 bg-slate-50 px-1 text-[11px] font-bold text-slate-800">
                                          {entry.quantity}x
                                        </span>
                                        <span className="text-xs font-medium text-slate-800">
                                          {entry.item.name}
                                        </span>
                                      </div>
                                      <span className="text-xs text-slate-500">
                                        ₹{entry.item.price}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </td>

                              <td className="px-5 py-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadge.badgeClass}`}
                                >
                                  {statusBadge.label}
                                </span>
                              </td>

                              <td className="px-5 py-4">
                                <p
                                  className={`text-xs font-semibold ${
                                    timeInfo.tone === 'emerald'
                                      ? 'text-emerald-600'
                                      : timeInfo.tone === 'rose'
                                      ? 'text-rose-600'
                                      : 'text-amber-600'
                                  }`}
                                >
                                  {timeInfo.primary}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-400">
                                  {timeInfo.secondary}
                                </p>
                              </td>

                              <td className="px-5 py-4 text-right whitespace-nowrap">
                                <p className="font-bold text-slate-900">₹{order.total}</p>
                                <p className="mt-0.5 text-[11px] font-medium text-emerald-600">
                                  {order.paymentMethod}
                                </p>
                              </td>

                              <td className="px-5 py-4 text-right">
                                <div className="inline-flex flex-wrap justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedOrder(order)}
                                    className="rounded-lg border border-slate-200 p-1.5 text-blue-600 hover:bg-blue-50"
                                    title="View Order Details"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </button>
                                  {stageKey !== 'delivered' && stageKey !== 'cancelled' && (
                                    <>
                                      {stageKey === 'pending' && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => void handleOverride(order.id, 'accept')}
                                          className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                                        >
                                          Accept
                                        </button>
                                      )}
                                      {(stageKey === 'pending' || stageKey === 'preparing') && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => void handleOverride(order.id, 'ready')}
                                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                        >
                                          Ready
                                        </button>
                                      )}
                                      {(stageKey === 'ready' || stageKey === 'preparing') && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => void handleOverride(order.id, 'pickup')}
                                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                        >
                                          Dispatch
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handleOverride(order.id, 'delivered')}
                                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                      >
                                        Deliver
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => setReassignTarget(order)}
                                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                      >
                                        Captain
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          void handleOverride(order.id, 'cancel', {
                                            reason: 'Cancelled by Food Admin',
                                          })
                                        }
                                        className="rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                                      >
                                        Cancel
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* =========================================================
             * EQOSY OPERATIONS COMMAND DASHBOARD (AdminHome.jsx)
             * ========================================================= */
            dashboard && (
              <div className="relative overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-[0_30px_120px_-60px_rgba(0,0,0,0.28)]">
                {/* Gradient Header matching Eqosy AdminHome.jsx */}
                <div className="flex flex-col gap-4 border-b border-neutral-200 bg-gradient-to-br from-white via-neutral-50 to-neutral-100 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">
                      Admin Overview
                    </p>
                    <h1 className="text-2xl font-semibold text-neutral-900">
                      Operations Command
                    </h1>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={selectedZone}
                      onChange={(e) => setSelectedZone(e.target.value)}
                      className="min-w-[160px] rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-500"
                    >
                      <option value="all">All zones</option>
                      {dashboard.zones.map((zone) => (
                        <option key={zone.id} value={zone.id}>
                          {zone.name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={range}
                      onChange={(e) => setRange(e.target.value as 'today' | '7d' | 'all')}
                      className="min-w-[140px] rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-500"
                    >
                      <option value="all">Overall</option>
                      <option value="today">Today</option>
                      <option value="7d">Last 7 days</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-6 px-6 py-6">
                  {/* 16 Pastel-Tinted Eqosy Metric Cards */}
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <EqosyMetricCard
                      title="Gross revenue"
                      value={formatInr(dashboard.kpis.grossGmv)}
                      helper={`${periodLabel} transaction volume`}
                      icon={<ShoppingBag className="h-5 w-5 text-emerald-600" />}
                      accent="bg-emerald-200/40"
                      onClick={() => handleSelectRoute('earnings')}
                    />
                    <EqosyMetricCard
                      title="Commission earned"
                      value={formatInr(dashboard.kpis.platformCommission)}
                      helper={`${dashboard.settings.commissionPercent}% restaurant cut`}
                      icon={<TrendingUp className="h-5 w-5 text-indigo-600" />}
                      accent="bg-indigo-200/40"
                      onClick={() => handleSelectRoute('restaurant-commission')}
                    />
                    <EqosyMetricCard
                      title="Orders processed"
                      value={dashboard.kpis.activeOrders.toLocaleString('en-IN')}
                      helper="Orders currently in progress"
                      icon={<Activity className="h-5 w-5 text-amber-600" />}
                      accent="bg-amber-200/40"
                      onClick={() => {
                        setOrderFilter('preparing');
                        handleSelectRoute('orders');
                      }}
                    />
                    <EqosyMetricCard
                      title="Avg order value"
                      value={formatInr(dashboard.kpis.avgOrderValue)}
                      helper={`${dashboard.kpis.totalOrders} total orders (${periodLabel})`}
                      icon={<CreditCard className="h-5 w-5 text-purple-600" />}
                      accent="bg-purple-200/40"
                      onClick={() => handleSelectRoute('orders')}
                    />
                    <EqosyMetricCard
                      title="Delivery fee"
                      value={formatInr(dashboard.kpis.deliveryFeeCollected)}
                      helper={`Collected delivery fees (${periodLabel})`}
                      icon={<Truck className="h-5 w-5 text-blue-600" />}
                      accent="bg-blue-200/40"
                      onClick={() => handleSelectRoute('delivery-boy-commission')}
                    />
                    <EqosyMetricCard
                      title={`Tax / GST (${dashboard.settings.taxPercent}%)`}
                      value={formatInr(taxEstimate)}
                      helper={`Estimated tax on ${formatInr(dashboard.kpis.foodSubtotal)}`}
                      icon={<Receipt className="h-5 w-5 text-orange-600" />}
                      accent="bg-orange-200/40"
                      onClick={() => handleSelectRoute('settings')}
                    />
                    <EqosyMetricCard
                      title="Platform Total"
                      value={formatInr(dashboard.kpis.netPlatformEarnings, 2)}
                      helper={totalRevenueHelper}
                      icon={<DollarSign className="h-5 w-5 text-green-600" />}
                      accent="bg-green-200/40"
                      onClick={() => handleSelectRoute('earnings')}
                    />
                    <EqosyMetricCard
                      title="Total restaurants"
                      value={dashboard.counts.restaurants.toLocaleString('en-IN')}
                      helper={`${dashboard.counts.onlineRestaurants} currently online`}
                      icon={<Store className="h-5 w-5 text-blue-600" />}
                      accent="bg-blue-200/40"
                      onClick={() => handleSelectRoute('restaurants')}
                    />
                    <EqosyMetricCard
                      title="Pending payouts"
                      value={dashboard.counts.pendingWithdrawals.toLocaleString('en-IN')}
                      helper="Restaurant withdrawals awaiting action"
                      icon={<UserCheck className="h-5 w-5 text-orange-600" />}
                      accent="bg-orange-200/40"
                      onClick={() => handleSelectRoute('payouts')}
                    />
                    <EqosyMetricCard
                      title="Total delivery boy"
                      value={dashboard.counts.captains.toLocaleString('en-IN')}
                      helper={`Rider payouts: ${formatInr(dashboard.kpis.riderPayouts)}`}
                      icon={<Truck className="h-5 w-5 text-indigo-600" />}
                      accent="bg-indigo-200/40"
                      onClick={() => handleSelectRoute('captains')}
                    />
                    <EqosyMetricCard
                      title="Delivery COD in hand"
                      value={formatInr(dashboard.kpis.deliveryCashInHand)}
                      helper={`Pocket balance: ${formatInr(dashboard.kpis.deliveryPocketBalance)}`}
                      icon={<Clock className="h-5 w-5 text-yellow-600" />}
                      accent="bg-yellow-200/40"
                      onClick={() => handleSelectRoute('delivery-boy-commission')}
                    />
                    <EqosyMetricCard
                      title="Total foods"
                      value={dashboard.counts.menuItems.toLocaleString('en-IN')}
                      helper={`${dashboard.counts.availableMenuItems} live on menu`}
                      icon={<Package className="h-5 w-5 text-purple-600" />}
                      accent="bg-purple-200/40"
                      onClick={() => handleSelectRoute('menu')}
                    />
                    <EqosyMetricCard
                      title="Out of stock queue"
                      value={outOfStockCount.toLocaleString('en-IN')}
                      helper="Items paused in Food Approval"
                      icon={<Plus className="h-5 w-5 text-pink-600" />}
                      accent="bg-pink-200/40"
                      onClick={() => handleSelectRoute('food-approval')}
                    />
                    <EqosyMetricCard
                      title="Total customers"
                      value={dashboard.counts.customers.toLocaleString('en-IN')}
                      helper={`User wallet: ${formatInr(dashboard.kpis.userWalletBalance)}`}
                      icon={<UserCircle className="h-5 w-5 text-cyan-600" />}
                      accent="bg-cyan-200/40"
                      onClick={() => handleSelectRoute('customers')}
                    />
                    <EqosyMetricCard
                      title="Pending orders"
                      value={dashboard.pipeline.pending.toLocaleString('en-IN')}
                      helper="Orders awaiting restaurant accept"
                      icon={<Clock className="h-5 w-5 text-red-600" />}
                      accent="bg-red-200/40"
                      onClick={() => {
                        setOrderFilter('pending');
                        handleSelectRoute('orders');
                      }}
                    />
                    <EqosyMetricCard
                      title="Completed orders"
                      value={dashboard.pipeline.delivered.toLocaleString('en-IN')}
                      helper="Successfully delivered"
                      icon={<CheckCircle className="h-5 w-5 text-emerald-600" />}
                      accent="bg-emerald-200/40"
                      onClick={() => {
                        setOrderFilter('delivered');
                        handleSelectRoute('orders');
                      }}
                    />
                  </div>

                  {/* Row 2: Revenue trajectory (2 cols) + Order mix Donut (1 col) */}
                  <div className="grid gap-4 lg:grid-cols-3">
                    <div className="lg:col-span-2 min-w-0 rounded-2xl border border-neutral-200 bg-white">
                      <div className="flex flex-col gap-1 border-b border-neutral-200 px-5 py-4">
                        <h3 className="text-lg font-semibold text-neutral-900">
                          Revenue trajectory
                        </h3>
                        <p className="text-sm text-neutral-500">
                          Commission and gross revenue with daily order volume
                        </p>
                      </div>
                      <div className="p-5">
                        <RevenueTrajectoryChart data={dashboard.dailySeries} />
                      </div>
                    </div>

                    <div className="min-w-0 rounded-2xl border border-neutral-200 bg-white">
                      <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
                        <div>
                          <h3 className="text-lg font-semibold text-neutral-900">Order mix</h3>
                          <p className="text-sm text-neutral-500">Distribution by state</p>
                        </div>
                        <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700">
                          {orderMixSlices.reduce((s, o) => s + o.value, 0)} orders
                        </span>
                      </div>
                      <div className="p-5">
                        <OrderMixDonutChart
                          slices={orderMixSlices}
                          onSelectFilter={(filterId) => {
                            setOrderFilter(filterId);
                            handleSelectRoute('orders');
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Momentum snapshot + Live signals + Order states */}
                  <div className="grid gap-4 lg:grid-cols-3">
                    <div className="min-w-0 rounded-2xl border border-neutral-200 bg-white">
                      <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
                        <h3 className="text-lg font-semibold text-neutral-900">
                          Momentum snapshot
                        </h3>
                        <span className="text-xs text-neutral-500">
                          Summary: {dashboard.kpis.totalOrders} Orders
                        </span>
                      </div>
                      <div className="p-5">
                        <MomentumSnapshotChart data={dashboard.dailySeries} />
                      </div>
                    </div>

                    <div className="min-w-0 rounded-2xl border border-neutral-200 bg-white">
                      <div className="border-b border-neutral-200 px-5 py-4">
                        <h3 className="text-lg font-semibold text-neutral-900">Live signals</h3>
                        <p className="text-sm text-neutral-500">Ops notes and service health</p>
                      </div>
                      <div className="space-y-3 p-4 h-[300px] overflow-y-auto">
                        {liveSignals.length === 0 ? (
                          <div className="flex flex-col items-center justify-center h-full py-10 text-neutral-400">
                            <Activity className="h-10 w-10 mb-2 opacity-20" />
                            <p className="text-sm">No recent signals</p>
                          </div>
                        ) : (
                          liveSignals.map((sig, idx) => {
                            const bgClass =
                              sig.type === 'order_pending'
                                ? 'bg-amber-50'
                                : sig.type === 'order_delivered'
                                ? 'bg-emerald-50'
                                : sig.type === 'order_cancelled'
                                ? 'bg-red-50'
                                : sig.type === 'restaurant'
                                ? 'bg-blue-50'
                                : 'bg-purple-50';

                            const iconEl =
                              sig.type === 'order_pending' ? (
                                <Clock className="h-4 w-4 text-amber-600" />
                              ) : sig.type === 'order_delivered' ? (
                                <CheckCircle className="h-4 w-4 text-emerald-600" />
                              ) : sig.type === 'order_cancelled' ? (
                                <XCircle className="h-4 w-4 text-red-600" />
                              ) : sig.type === 'restaurant' ? (
                                <Store className="h-4 w-4 text-blue-600" />
                              ) : (
                                <Truck className="h-4 w-4 text-purple-600" />
                              );

                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={sig.onClick}
                                className={`w-full text-left flex items-start gap-3 rounded-xl border border-neutral-200 ${bgClass} px-3 py-3 hover:border-neutral-300 transition-all`}
                              >
                                <div className="mt-0.5 shrink-0">{iconEl}</div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-sm font-semibold text-neutral-900 truncate">
                                      {sig.title}
                                    </p>
                                    <span className="text-[10px] text-neutral-400 whitespace-nowrap">
                                      {sig.time}
                                    </span>
                                  </div>
                                  <p className="text-xs text-neutral-600 truncate">{sig.detail}</p>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    <div className="min-w-0 rounded-2xl border border-neutral-200 bg-white">
                      <div className="border-b border-neutral-200 px-5 py-4">
                        <h3 className="text-lg font-semibold text-neutral-900">Order states</h3>
                        <p className="text-sm text-neutral-500">Quick glance by status</p>
                      </div>
                      <div className="grid gap-3 p-4">
                        {orderMixSlices.map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => {
                              setOrderFilter(item.filterId);
                              handleSelectRoute('orders');
                            }}
                            className="flex items-center justify-between rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-3 cursor-pointer hover:bg-neutral-100 transition-colors group text-left"
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-semibold transition-transform group-hover:scale-110"
                                style={{ background: `${item.color}1A`, color: item.color }}
                              >
                                {item.label.slice(0, 2).toUpperCase()}
                              </span>
                              <div>
                                <p className="text-sm text-neutral-900 group-hover:font-medium">
                                  {item.label}
                                </p>
                                <p className="text-xs text-neutral-500">
                                  Tracked in {periodLabel.toLowerCase()}
                                </p>
                              </div>
                            </div>
                            <p className="text-sm font-semibold text-neutral-900">{item.value}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )
          )}
        </main>
      </div>

      {/* Eqosy Universal Search Modal (Ctrl+K) */}
      {searchModalOpen && (
        <div
          onClick={() => setSearchModalOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <h3 className="text-lg font-semibold text-neutral-900">Universal Search</h3>
              <button
                type="button"
                onClick={() => setSearchModalOpen(false)}
                className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6">
              <div className="relative mb-5">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-400" />
                <input
                  ref={modalSearchInputRef}
                  type="text"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Search orders, users, restaurants, products..."
                  className="w-full rounded-xl border border-neutral-300 bg-white pl-11 pr-10 py-3 text-sm text-neutral-900 placeholder:text-neutral-500 focus:border-black focus:outline-none"
                />
                {globalSearch && (
                  <button
                    type="button"
                    onClick={() => setGlobalSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {globalSearch.trim() === '' ? (
                <div className="space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    Quick Actions
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { icon: Package, label: 'Orders', tab: 'orders' as AdminSubRoute },
                      { icon: Users, label: 'Customers', tab: 'customers' as AdminSubRoute },
                      { icon: Utensils, label: 'Products & Menu', tab: 'menu' as AdminSubRoute },
                      { icon: FileText, label: 'Transaction Report', tab: 'earnings' as AdminSubRoute },
                    ].map((act) => (
                      <button
                        key={act.label}
                        type="button"
                        onClick={() => {
                          setSearchModalOpen(false);
                          handleSelectRoute(act.tab);
                        }}
                        className="flex items-center gap-3 p-4 rounded-xl border border-neutral-200 bg-white hover:border-neutral-300 hover:bg-neutral-50 transition-all text-left"
                      >
                        <div className="p-2 rounded-lg bg-black text-white">
                          <act.icon className="w-4 h-4" />
                        </div>
                        <span className="text-sm font-medium text-neutral-900">{act.label}</span>
                      </button>
                    ))}
                  </div>

                  {recentSearches.length > 0 && (
                    <div className="pt-4 border-t border-neutral-200">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs text-neutral-500">Recent Searches</p>
                        <button
                          type="button"
                          onClick={() => {
                            setRecentSearches([]);
                            localStorage.removeItem('eqosy_admin_recent_searches');
                          }}
                          className="text-[11px] text-red-500 hover:underline"
                        >
                          Clear All
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {recentSearches.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => setGlobalSearch(term)}
                            className="px-3 py-1 text-xs bg-neutral-100 hover:bg-neutral-200 rounded-full text-neutral-700"
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : universalResults.length === 0 ? (
                <div className="text-center py-10">
                  <AlertCircle className="w-10 h-10 text-neutral-300 mx-auto mb-2" />
                  <p className="text-sm text-neutral-500">
                    No results found for "{globalSearch}"
                  </p>
                </div>
              ) : (
                <div className="space-y-4 max-h-80 overflow-y-auto">
                  <p className="text-xs text-neutral-500">
                    {universalResults.length} result{universalResults.length !== 1 ? 's' : ''} found
                  </p>
                  {Object.entries(groupedSearchResults).map(([type, items]) => (
                    <div key={type}>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                          {type}s
                        </span>
                        <div className="h-px flex-1 bg-neutral-100" />
                      </div>
                      <div className="space-y-1.5">
                        {items.map((res, i) => (
                          <button
                            key={`${type}-${i}`}
                            type="button"
                            onClick={() => handleSearchResultPick(res)}
                            className="w-full flex items-center gap-3 p-3 rounded-xl border border-neutral-100 hover:border-neutral-200 hover:bg-neutral-50 transition-all text-left group"
                          >
                            <div className="w-9 h-9 rounded-lg bg-neutral-100 flex items-center justify-center text-neutral-600 group-hover:bg-white group-hover:text-black">
                              {res.type === 'Order' && <Package className="w-4 h-4" />}
                              {res.type === 'User' && <User className="w-4 h-4" />}
                              {res.type === 'Restaurant' && <Building2 className="w-4 h-4" />}
                              {res.type === 'Product' && <Utensils className="w-4 h-4" />}
                              {res.type === 'Category' && <Tag className="w-4 h-4" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-neutral-900 truncate">
                                {res.title}
                              </p>
                              <p className="text-xs text-neutral-500 truncate">{res.description}</p>
                            </div>
                            <ArrowRight className="w-4 h-4 text-neutral-300 group-hover:text-black" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div
          onClick={() => setSelectedOrder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-neutral-900">
                  Order #{selectedOrder.id}
                </h3>
                <p className="text-xs text-neutral-500">
                  {selectedOrder.customerName || 'Ananya Sharma'} •{' '}
                  {selectedOrder.customerPhone || '9876543210'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              {selectedOrder.voiceTranscript && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
                  <strong>Voice Transcript:</strong> “{selectedOrder.voiceTranscript}”
                </div>
              )}
              <div className="space-y-2 rounded-xl border border-neutral-200 p-3">
                {selectedOrder.items.map((e) => (
                  <div key={e.item.id} className="flex justify-between">
                    <span className="font-medium text-neutral-800">
                      {e.quantity}x {e.item.name}
                    </span>
                    <span className="font-semibold text-neutral-900">
                      ₹{e.item.price * e.quantity}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-neutral-100 pt-2 font-bold text-neutral-900">
                  <span>Total ({selectedOrder.paymentMethod})</span>
                  <span>₹{selectedOrder.total}</span>
                </div>
              </div>
              <p className="text-neutral-500">
                <strong>Address:</strong> {selectedOrder.address.detail}
              </p>
              <p className="text-neutral-500">
                <strong>Captain:</strong> {selectedOrder.captainName} ({selectedOrder.captainVehicle})
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Reassign Captain Modal */}
      {reassignTarget && (
        <div
          onClick={() => setReassignTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
              <h3 className="font-display text-base font-bold text-neutral-900">
                Assign Captain • #{reassignTarget.id}
              </h3>
              <button
                type="button"
                onClick={() => setReassignTarget(null)}
                className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 p-5">
              {CAPTAIN_ROSTER.map((cap) => (
                <button
                  key={cap.name}
                  type="button"
                  onClick={() => {
                    void handleOverride(reassignTarget.id, 'reassign_captain', {
                      captainName: cap.name,
                      captainPhone: cap.phone,
                      captainVehicle: cap.vehicle,
                    });
                    setReassignTarget(null);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-neutral-200 p-3 text-left hover:bg-neutral-50"
                >
                  <div>
                    <p className="text-xs font-bold text-neutral-900">{cap.name}</p>
                    <p className="text-[11px] text-neutral-400">{cap.vehicle}</p>
                  </div>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
