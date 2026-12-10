import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Bike,
  ChevronDown,
  Clock,
  Flame,
  Home,
  Leaf,
  LogOut,
  MapPin,
  Mic,
  Monitor,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Star,
  Store,
  User,
  Utensils,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import {
  MIND_STORIES,
  VOICE_EXAMPLE_PROMPTS,
} from '../modules/Food/constants/uiConstants';
import {
  AiNotification,
  AppRole,
  AuthSession,
  CartEntry,
  CatalogItem,
  OrderRecord,
  PartnerAction,
  PaymentMethod,
  SavedAddress,
  ServiceCategory,
} from '../types';
import {
  clearAuthSession,
  loadAuthSession,
  loadCart,
  loadOrders,
  loadPaymentMethod,
  loadSelectedAddress,
  loadWalletBalance,
  saveAuthSession,
  saveCart,
  saveOrders,
  savePaymentMethod,
  saveSelectedAddress,
  saveWalletBalance,
} from '../shared/storage';
import { useAppRouter } from '../shared/router';
import {
  checkBackendHealth,
  createOrderViaApi,
  ENV_CONFIG,
  fetchAddressesFromApi,
  fetchCatalogFromApi,
  fetchNotificationsFromApi,
  fetchOrdersFromApi,
  fetchPublicFoodConfigFromApi,
  fetchWalletFromApi,
  markNotificationsReadViaApi,
  sendPartnerOrderAction,
  subscribeToOrderEvents,
  topUpWalletViaApi,
} from '../services/api';
import { CatalogCard } from '../modules/Food/components/CatalogCard';
import { VoiceAutoOrderModal } from '../modules/Food/components/VoiceAutoOrderModal';
import { CartDrawer } from '../modules/Food/components/CartDrawer';
import { WalletProfileModal } from '../modules/Food/components/WalletProfileModal';
import { OrdersTrackerView } from '../modules/Food/pages/user/OrdersTrackerView';
import { OrderDetailView } from '../modules/Food/pages/user/OrderDetailView';
import { VoiceMicRouteView } from '../modules/Food/pages/user/VoiceMicRouteView';
import { CartCheckoutPage } from '../modules/Food/pages/user/CartCheckoutPage';
import { WalletAddressesPage } from '../modules/Food/pages/user/WalletAddressesPage';
import { NotificationsPage } from '../modules/Food/pages/user/NotificationsPage';
import { ItemDetailPage } from '../modules/Food/pages/user/ItemDetailPage';
import { RestaurantPartnerView } from '../modules/Food/pages/restaurant/RestaurantPartnerView';
import {
  AdminSubRoute,
  FoodAdminView,
} from '../modules/Food/pages/admin/FoodAdminView';
import { DeliveryCaptainView } from '../modules/DeliveryV2/pages/DeliveryCaptainView';
import { AuthScreen } from '../modules/auth/AuthScreen';
import { playOrderChime, speakAnnouncement } from '../services/speechAndSound';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const SERVICE_TABS: {
  id: ServiceCategory;
  label: string;
  icon: React.ReactNode;
}[] = [
  { id: 'all', label: 'All Food', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: 'food', label: 'Meals & Dishes', icon: <Utensils className="h-3.5 w-3.5" /> },
  { id: 'grocery', label: 'Fresh & Drinks', icon: <ShoppingBasket className="h-3.5 w-3.5" /> },
];

const CAPTAINS = [
  { name: 'Aarav Sharma', phone: '+91 98110 33210', vehicle: 'Zestoo EV • DL 8S ZT 2091' },
  { name: 'Rohit Verma', phone: '+91 98714 55902', vehicle: 'Zestoo Go • HR 26 ZT 7714' },
  { name: 'Priya Nair', phone: '+91 99104 88123', vehicle: 'Zestoo Flash • UP 16 ZT 5109' },
];

function resolveRoleFromPath(pathname: string): AppRole {
  const p = pathname.toLowerCase();
  if (p.startsWith('/admin')) return 'admin';
  if (p.startsWith('/restaurant')) return 'restaurant';
  if (p.startsWith('/delivery') || p.startsWith('/captain')) return 'delivery';
  return 'user';
}

function resolveAdminSubRoute(pathname: string): AdminSubRoute {
  const p = pathname.toLowerCase();
  if (p.includes('/delivery-boy-commission')) return 'delivery-boy-commission';
  if (p.includes('/restaurant-commission')) return 'restaurant-commission';
  if (p.includes('/pos')) return 'pos';
  if (p.includes('/food-approval')) return 'food-approval';
  if (p.includes('/categories')) return 'categories';
  if (p.includes('/zone-control') || p.includes('/zones')) return 'zones';
  if (p.includes('/orders')) return 'orders';
  if (p.includes('/restaurants') || p.includes('/outlets') || p.includes('/stores')) {
    return 'restaurants';
  }
  if (p.includes('/menu') || p.includes('/foods')) return 'menu';
  if (p.includes('/captains')) return 'captains';
  if (p.includes('/customers')) return 'customers';
  if (p.includes('/payouts')) return 'payouts';
  if (p.includes('/earnings') || p.includes('/finance')) return 'earnings';
  if (p.includes('/notifications')) return 'notifications';
  if (p.includes('/settings') || p.includes('/more')) return 'settings';
  return 'dashboard';
}

function resolveRestaurantSubRoute(
  pathname: string
): 'orders' | 'inventory' | 'payouts' | 'explore' | 'notifications' {
  const p = pathname.toLowerCase();
  if (p.startsWith('/restaurant/inventory') || p.startsWith('/restaurant/menu')) return 'inventory';
  if (p.startsWith('/restaurant/payouts') || p.startsWith('/restaurant/finance')) return 'payouts';
  if (p.startsWith('/restaurant/explore')) return 'explore';
  if (p.startsWith('/restaurant/notifications')) return 'notifications';
  return 'orders';
}

function resolveDeliverySubRoute(
  pathname: string
): 'feed' | 'pocket' | 'history' | 'profile' | 'notifications' {
  const p = pathname.toLowerCase();
  if (p.startsWith('/delivery/pocket') || p.startsWith('/captain/pocket')) return 'pocket';
  if (p.startsWith('/delivery/history') || p.startsWith('/captain/history')) return 'history';
  if (p.startsWith('/delivery/profile') || p.startsWith('/captain/profile')) return 'profile';
  if (p.startsWith('/delivery/notifications') || p.startsWith('/captain/notifications')) {
    return 'notifications';
  }
  return 'feed';
}

export function App() {
  const { pathname, navigate } = useAppRouter();
  const routeRole = resolveRoleFromPath(pathname);

  const [userSession, setUserSession] = useState<AuthSession | null>(() => loadAuthSession('user'));
  const [restaurantSession, setRestaurantSession] = useState<AuthSession | null>(() =>
    loadAuthSession('restaurant')
  );
  const [deliverySession, setDeliverySession] = useState<AuthSession | null>(() =>
    loadAuthSession('delivery')
  );
  const [adminSession, setAdminSession] = useState<AuthSession | null>(() =>
    loadAuthSession('admin')
  );
  const [isUserAuthModalOpen, setIsUserAuthModalOpen] = useState(false);

  const [serviceFilter, setServiceFilter] = useState<ServiceCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [bestsellersOnly, setBestsellersOnly] = useState(false);
  const [topRatedOnly, setTopRatedOnly] = useState(false);
  const [fastDeliveryOnly, setFastDeliveryOnly] = useState(false);
  const [vegMode, setVegMode] = useState(true);
  const [mobilePreviewFrame, setMobilePreviewFrame] = useState(false);

  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [backendConnected, setBackendConnected] = useState(false);
  const [promoTag, setPromoTag] = useState('FLAT 50% OFF • Free Delivery ₹199+');
  const [heroHeadline, setHeroHeadline] = useState('Fresh food in 20 mins — tap or speak!');

  const [cart, setCart] = useState<CartEntry[]>(() => loadCart());
  const [orders, setOrders] = useState<OrderRecord[]>(() => loadOrders());
  const [walletBalance, setWalletBalance] = useState<number>(() => loadWalletBalance());
  const [selectedAddress, setSelectedAddress] = useState<SavedAddress>(() => loadSelectedAddress());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() => loadPaymentMethod());

  const [notifications, setNotifications] = useState<AiNotification[]>([]);
  const [activeBannerNotification, setActiveBannerNotification] =
    useState<AiNotification | null>(null);
  const [isNotifDrawerOpen, setIsNotifDrawerOpen] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [voicePrefillItems, setVoicePrefillItems] = useState<CartEntry[] | null>(null);
  const [voicePrefillTranscript, setVoicePrefillTranscript] = useState<string>('');
  const [voiceAutoRunCommand, setVoiceAutoRunCommand] = useState<string>('');
  const [clearCartOnVoiceConfirm, setClearCartOnVoiceConfirm] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const menuSectionRef = useRef<HTMLElement | null>(null);

  // Sync category routes (/category/food, /category/grocery, etc.)
  useEffect(() => {
    const lower = pathname.toLowerCase();
    if (lower.startsWith('/category/')) {
      const cat = lower.replace('/category/', '') as ServiceCategory;
      if (['all', 'food', 'grocery'].includes(cat)) {
        setServiceFilter(cat);
      }
    }
  }, [pathname]);

  useEffect(() => saveCart(cart), [cart]);
  useEffect(() => saveOrders(orders), [orders]);
  useEffect(() => saveWalletBalance(walletBalance), [walletBalance]);
  useEffect(() => saveSelectedAddress(selectedAddress), [selectedAddress]);
  useEffect(() => savePaymentMethod(paymentMethod), [paymentMethod]);

  const triggerAiSpokenNotification = (
    notif: AiNotification,
    speakAloud: boolean,
    isVoiceOrderPlaced = false
  ) => {
    if (seenNotifIdsRef.current.has(notif.id)) return;
    seenNotifIdsRef.current.add(notif.id);

    setNotifications((prev) => {
      if (prev.some((n) => n.id === notif.id)) return prev;
      return [notif, ...prev].slice(0, 30);
    });

    setActiveBannerNotification(notif);
    if (speakAloud && !(notif.eventType === 'order_placed' && isVoiceOrderPlaced)) {
      playOrderChime();
      speakAnnouncement(notif.spokenMessage);
    }
  };

  // Sync with Backend API + SSE live push
  useEffect(() => {
    let mounted = true;
    async function syncFromBackend() {
      const health = await checkBackendHealth();
      if (!mounted) return;
      setBackendConnected(health.ok);
      if (!health.ok) return;

      const [apiCatalog, apiOrders, apiWallet, apiNotifications, apiAddresses, apiConfig] =
        await Promise.all([
          fetchCatalogFromApi(),
          fetchOrdersFromApi(),
          fetchWalletFromApi(),
          fetchNotificationsFromApi(),
          fetchAddressesFromApi(),
          fetchPublicFoodConfigFromApi(),
        ]);

      if (!mounted) return;
      if (apiCatalog && apiCatalog.length > 0) setCatalog(apiCatalog);
      if (apiOrders && apiOrders.length > 0) setOrders(apiOrders);
      if (typeof apiWallet === 'number') setWalletBalance(apiWallet);
      if (apiConfig?.settings?.promoTag) setPromoTag(apiConfig.settings.promoTag);
      if (apiConfig?.settings?.heroHeadline) setHeroHeadline(apiConfig.settings.heroHeadline);
      if (apiAddresses && apiAddresses.length > 0) {
        setAddresses(apiAddresses);
        setSelectedAddress((prev) => (prev.id ? prev : apiAddresses[0]));
      }
      if (apiNotifications) {
        for (const n of apiNotifications) {
          seenNotifIdsRef.current.add(n.id);
        }
        setNotifications(apiNotifications);
      }
    }

    syncFromBackend();

    const unsubscribe = subscribeToOrderEvents({
      onOrderUpdate: ({ order, notification, walletBalance: bal }) => {
        setBackendConnected(true);
        setOrders((prev) => {
          const idx = prev.findIndex((o) => o.id === order.id);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = order;
            return next;
          }
          return [order, ...prev];
        });
        if (typeof bal === 'number') setWalletBalance(bal);
        if (notification) {
          triggerAiSpokenNotification(
            notification,
            routeRole === 'user',
            order.orderedVia === 'voice'
          );
        }
      },
      onMenuUpdate: (items) => {
        setCatalog(items.filter((i) => i.isAvailable !== false));
      },
      onAdminUpdate: () => {
        void fetchPublicFoodConfigFromApi().then((cfg) => {
          if (cfg?.settings?.promoTag) setPromoTag(cfg.settings.promoTag);
          if (cfg?.settings?.heroHeadline) setHeroHeadline(cfg.settings.heroHeadline);
        });
      },
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [routeRole]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const filteredCatalog = useMemo(() => {
    return catalog.filter((item) => {
      if (item.isAvailable === false) return false;
      if (serviceFilter !== 'all' && item.category !== serviceFilter) return false;
      if (bestsellersOnly && !item.bestseller) return false;
      if (topRatedOnly && item.rating < 4.8) return false;
      if (vegMode && !item.veg) return false;
      if (fastDeliveryOnly) {
        const mins = parseInt(item.eta, 10);
        if (!Number.isNaN(mins) && mins > 20) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          item.name.toLowerCase().includes(q) ||
          item.storeName.toLowerCase().includes(q) ||
          item.cuisineTag.toLowerCase().includes(q) ||
          (item.aliases || []).some((a) => a.includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [
    catalog,
    serviceFilter,
    bestsellersOnly,
    topRatedOnly,
    vegMode,
    fastDeliveryOnly,
    searchQuery,
  ]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of cart) {
      map.set(entry.item.id, entry.quantity);
    }
    return map;
  }, [cart]);

  const totalCartItems = cart.reduce((s, e) => s + e.quantity, 0);
  const cartSubtotal = cart.reduce((s, e) => s + e.item.price * e.quantity, 0);
  const activeOrdersCount = orders.filter(
    (o) => o.stage !== 'delivered' && o.stage !== 'cancelled'
  ).length;
  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const handleAddToCart = (item: CatalogItem, qty = 1) => {
    setCart((prev) => {
      const idx = prev.findIndex((e) => e.item.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
        return next;
      }
      return [...prev, { item, quantity: qty }];
    });
    showToast(`Added ${item.name} to cart`);
  };

  const handleAddItemsBatch = (entries: CartEntry[]) => {
    setCart((prev) => {
      const next = [...prev];
      for (const entry of entries) {
        const idx = next.findIndex((e) => e.item.id === entry.item.id);
        if (idx >= 0) {
          next[idx] = { ...next[idx], quantity: next[idx].quantity + entry.quantity };
        } else {
          next.push({ ...entry });
        }
      }
      return next;
    });
    showToast(`${entries.length} item(s) added to cart`);
  };

  const handleUpdateQty = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((e) => (e.item.id === itemId ? { ...e, quantity: e.quantity + delta } : e))
        .filter((e) => e.quantity > 0)
    );
  };

  const createAndStoreOrder = async (
    items: CartEntry[],
    orderedVia: 'voice' | 'manual',
    transcript?: string,
    note?: string,
    sendCutlery = true
  ): Promise<OrderRecord> => {
    const apiResult = await createOrderViaApi({
      items,
      address: selectedAddress,
      paymentMethod,
      orderedVia,
      voiceTranscript: transcript,
      customerName: userSession?.account.name,
      customerPhone: userSession?.account.phone,
      note,
      sendCutlery,
    });

    if (apiResult) {
      setBackendConnected(true);
      setOrders((prev) => {
        if (prev.some((o) => o.id === apiResult.order.id)) return prev;
        return [apiResult.order, ...prev];
      });
      setWalletBalance(apiResult.walletBalance);
      if (apiResult.notification) {
        triggerAiSpokenNotification(
          apiResult.notification,
          orderedVia === 'manual',
          orderedVia === 'voice'
        );
      }
      if (orderedVia === 'manual' || clearCartOnVoiceConfirm) {
        setCart([]);
        setClearCartOnVoiceConfirm(false);
      }
      if (orderedVia === 'manual') playOrderChime();
      return apiResult.order;
    }

    const subtotal = items.reduce((s, e) => s + e.item.price * e.quantity, 0);
    const deliveryFee = subtotal >= 199 || subtotal === 0 ? 0 : 25;
    const total = subtotal + deliveryFee;
    const captain = CAPTAINS[Math.floor(Math.random() * CAPTAINS.length)];

    if (
      (paymentMethod === 'Zestoo Wallet' || paymentMethod === 'Eqosy Wallet') &&
      walletBalance >= total
    ) {
      setWalletBalance((prev) => Math.max(0, prev - total));
    }

    const newOrder: OrderRecord = {
      id: `ZST-${Math.floor(1000 + Math.random() * 9000)}`,
      createdAt: new Date().toISOString(),
      items: items.map((e) => ({ ...e })),
      subtotal,
      deliveryFee,
      total,
      address: selectedAddress,
      paymentMethod,
      stage: 'confirmed',
      restaurantStatus: 'pending',
      deliveryStatus: 'waiting',
      etaMinutes: 20,
      orderedVia,
      voiceTranscript: transcript,
      note,
      sendCutlery,
      captainName: captain.name,
      captainPhone: captain.phone,
      captainVehicle: captain.vehicle,
    };

    setOrders((prev) => [newOrder, ...prev]);
    if (orderedVia === 'manual' || clearCartOnVoiceConfirm) {
      setCart([]);
      setClearCartOnVoiceConfirm(false);
    }
    if (orderedVia === 'manual') playOrderChime();
    return newOrder;
  };

  const handlePartnerAction = async (
    orderId: string,
    action: PartnerAction,
    options?: {
      captainName?: string;
      captainVehicle?: string;
      prepTime?: number;
      reason?: string;
      extraMinutes?: number;
    }
  ) => {
    setBusyOrderId(orderId);
    try {
      const result = await sendPartnerOrderAction(orderId, action, options);
      if (result) {
        setBackendConnected(true);
        setOrders((prev) => prev.map((o) => (o.id === orderId ? result.order : o)));
        if (typeof result.walletBalance === 'number') {
          setWalletBalance(result.walletBalance);
        }
        showToast(result.notification?.title || 'Order updated!');
      } else {
        showToast('Backend offline: start backend to sync updates');
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  const openVoiceWithSampleCommand = (sample: string) => {
    setVoicePrefillItems(null);
    setVoicePrefillTranscript('');
    setVoiceAutoRunCommand(sample);
    setClearCartOnVoiceConfirm(false);
    setIsVoiceModalOpen(true);
  };

  const openVoiceAutoOrderForItem = (item: CatalogItem) => {
    setVoicePrefillItems([{ item, quantity: 1 }]);
    setVoicePrefillTranscript(`1 ${item.name} order karo`);
    setVoiceAutoRunCommand('');
    setClearCartOnVoiceConfirm(false);
    setIsVoiceModalOpen(true);
  };

  const openVoiceCheckoutFromCart = () => {
    if (cart.length === 0) return;
    setIsCartOpen(false);
    setVoicePrefillItems(cart);
    setVoicePrefillTranscript(cart.map((c) => `${c.quantity} ${c.item.name}`).join(' aur '));
    setVoiceAutoRunCommand('');
    setClearCartOnVoiceConfirm(true);
    setIsVoiceModalOpen(true);
  };

  const handleStorySelect = (storyId: string, query: string) => {
    if (activeStoryId === storyId) {
      setActiveStoryId(null);
      setSearchQuery('');
    } else {
      setActiveStoryId(storyId);
      setServiceFilter('all');
      setSearchQuery(query);
    }
  };

  const handleTopUpWallet = async (amt: number) => {
    const newBal = await topUpWalletViaApi(amt);
    if (typeof newBal === 'number') {
      setWalletBalance(newBal);
      setBackendConnected(true);
    } else {
      setWalletBalance((prev) => prev + amt);
    }
    showToast(`₹${amt} added to Zestoo Wallet`);
  };

  const handleInstallPwa = async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    setDeferredInstallPrompt(null);
  };

  // =========================================================
  // PORTAL 2: /restaurant/* (Eqosy-Structured Restaurant App)
  // =========================================================
  if (routeRole === 'restaurant') {
    if (!restaurantSession) {
      return (
        <AuthScreen
          role="restaurant"
          onAuthenticated={(session) => {
            saveAuthSession('restaurant', session);
            setRestaurantSession(session);
          }}
          onNavigateHome={() => navigate('/')}
        />
      );
    }
    const subRoute = resolveRestaurantSubRoute(pathname);
    return (
      <>
        <RestaurantPartnerView
          account={restaurantSession.account}
          orders={orders}
          notifications={notifications}
          busyOrderId={busyOrderId}
          subRoute={subRoute}
          onNavigateSubRoute={(tab) => {
            navigate(tab === 'orders' ? '/restaurant' : `/restaurant/${tab}`);
          }}
          onAction={handlePartnerAction}
          onCatalogSynced={(items) => setCatalog(items.filter((i) => i.isAvailable !== false))}
          onLogout={() => {
            clearAuthSession('restaurant');
            setRestaurantSession(null);
          }}
          onNavigateUserApp={() => navigate('/')}
          onToast={showToast}
        />
        {toastMessage && (
          <div className="fixed left-1/2 top-6 z-50 -translate-x-1/2 rounded-full bg-[#1E1B4B] px-4 py-2 text-xs font-bold text-amber-300 shadow-xl">
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  // =========================================================
  // PORTAL 3: /delivery/* (Eqosy-Structured Delivery Boy App)
  // =========================================================
  if (routeRole === 'delivery') {
    if (!deliverySession) {
      return (
        <AuthScreen
          role="delivery"
          onAuthenticated={(session) => {
            saveAuthSession('delivery', session);
            setDeliverySession(session);
          }}
          onNavigateHome={() => navigate('/')}
        />
      );
    }
    const subRoute = resolveDeliverySubRoute(pathname);
    return (
      <>
        <DeliveryCaptainView
          account={deliverySession.account}
          orders={orders}
          notifications={notifications}
          busyOrderId={busyOrderId}
          subRoute={subRoute}
          onNavigateSubRoute={(tab) => {
            navigate(tab === 'feed' ? '/delivery' : `/delivery/${tab}`);
          }}
          onAction={handlePartnerAction}
          onLogout={() => {
            clearAuthSession('delivery');
            setDeliverySession(null);
          }}
          onNavigateUserApp={() => navigate('/')}
          onToast={showToast}
        />
        {toastMessage && (
          <div className="fixed left-1/2 top-6 z-50 -translate-x-1/2 rounded-full bg-[#0F172A] px-4 py-2 text-xs font-bold text-amber-300 shadow-xl">
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  // =========================================================
  // PORTAL 4: /admin/* (Eqosy-Structured Food Admin Panel)
  // =========================================================
  if (routeRole === 'admin') {
    if (!adminSession) {
      return (
        <AuthScreen
          role="admin"
          onAuthenticated={(session) => {
            saveAuthSession('admin', session);
            setAdminSession(session);
          }}
          onNavigateHome={() => navigate('/')}
        />
      );
    }
    const subRoute = resolveAdminSubRoute(pathname);
    return (
      <>
        <FoodAdminView
          account={adminSession.account}
          orders={orders}
          notifications={notifications}
          subRoute={subRoute}
          onNavigateSubRoute={(tab) => {
            if (tab === 'dashboard') navigate('/admin/food/dashboard');
            else if (tab === 'orders') navigate('/admin/food/orders/all');
            else navigate(`/admin/food/${tab}`);
          }}
          onNavigatePortal={(path) => navigate(path)}
          onOrderSynced={(updated) => {
            setOrders((prev) => {
              const exists = prev.some((o) => o.id === updated.id);
              return exists
                ? prev.map((o) => (o.id === updated.id ? updated : o))
                : [updated, ...prev];
            });
          }}
          onCatalogSynced={(items) => setCatalog(items.filter((i) => i.isAvailable !== false))}
          onLogout={() => {
            clearAuthSession('admin');
            setAdminSession(null);
          }}
          onToast={showToast}
        />
        {toastMessage && (
          <div className="fixed left-1/2 top-6 z-50 -translate-x-1/2 rounded-full bg-[#1E1B4B] px-4 py-2 text-xs font-bold text-amber-300 shadow-xl">
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  // =========================================================
  // PORTAL 1: USER APP — ALL ROUTES CONNECTED TO BACKEND
  // =========================================================
  const lowerPath = pathname.toLowerCase();
  const isOrdersListRoute = lowerPath === '/orders';
  const orderDetailMatch = pathname.match(/^\/orders\/([^/]+)$/i);
  const itemDetailMatch = pathname.match(/^\/item\/([^/]+)$/i);
  const isMicRoute = lowerPath === '/mic' || lowerPath === '/voice';
  const isCartRoute = lowerPath === '/cart';
  const isWalletRoute = lowerPath === '/wallet' || lowerPath === '/addresses';
  const isNotificationsRoute = lowerPath === '/notifications';
  const isAuthRoute = lowerPath === '/auth' || lowerPath === '/login';
  const isHomeRoute =
    !isOrdersListRoute &&
    !orderDetailMatch &&
    !itemDetailMatch &&
    !isMicRoute &&
    !isCartRoute &&
    !isWalletRoute &&
    !isNotificationsRoute &&
    !isAuthRoute;

  if (isAuthRoute) {
    return (
      <AuthScreen
        role="user"
        onAuthenticated={(session) => {
          saveAuthSession('user', session);
          setUserSession(session);
          showToast(`Welcome back, ${session.account.name}!`);
          navigate('/');
        }}
        onNavigateHome={() => navigate('/')}
      />
    );
  }

  return (
    <div
      className={`min-h-screen bg-[#F8FAFC] transition-all ${
        mobilePreviewFrame ? 'bg-slate-900 px-4 py-6' : ''
      }`}
    >
      <div
        className={
          mobilePreviewFrame
            ? 'relative mx-auto min-h-[820px] max-w-[430px] overflow-x-hidden rounded-[2.5rem] border-[8px] border-slate-800 bg-[#F8FAFC] pb-24 shadow-2xl'
            : 'min-h-screen pb-24 md:pb-12'
        }
      >
        {/* Header: Full Hero on Home, Clean Nav Header on Sub-Routes */}
        {isHomeRoute ? (
          <div className="relative overflow-hidden rounded-b-[28px] bg-gradient-to-br from-[#E11D48] via-[#BE123C] to-[#881337] text-white shadow-xl">
            <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-amber-400/20 blur-3xl" />

            <div className="mx-auto max-w-7xl px-4 pb-4 pt-3 sm:px-6 sm:pb-6">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400 font-display text-lg font-black text-slate-950 shadow-sm"
                    title={ENV_CONFIG.appName}
                  >
                    Z
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('/wallet')}
                    className="flex min-w-0 items-center gap-1 rounded-xl px-1 py-0.5 text-left transition hover:bg-white/10"
                  >
                    <MapPin className="h-4 w-4 shrink-0 text-amber-300" />
                    <div className="min-w-0 max-w-[145px] sm:max-w-[230px]">
                      <div className="flex items-center gap-1">
                        <span className="font-display text-sm font-black text-white">
                          {selectedAddress.label}
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 text-rose-100" />
                      </div>
                      <p className="truncate text-[11px] font-medium text-rose-100/90">
                        {selectedAddress.detail}
                      </p>
                    </div>
                  </button>
                </div>

                {!mobilePreviewFrame && (
                  <div className="hidden min-w-[220px] max-w-md flex-1 items-center gap-2 rounded-2xl bg-white px-3.5 py-2 text-slate-900 shadow-md md:flex">
                    <Search className="h-4 w-4 shrink-0 text-[#E11D48]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setActiveStoryId(null);
                      }}
                      placeholder='Search "Biryani", "Paneer Pizza" or speak...'
                      className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                    />
                    <span className="h-5 w-px bg-slate-200" />
                    <button
                      type="button"
                      onClick={() => navigate('/mic')}
                      title="Open Voice Mic Route (/mic)"
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-rose-50 px-2.5 py-1 text-xs font-extrabold text-[#E11D48] transition hover:bg-[#E11D48] hover:text-white"
                    >
                      <Mic className="h-3.5 w-3.5" />
                      Speak
                    </button>
                  </div>
                )}

                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => setVegMode((v) => !v)}
                    className={`hidden items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition xl:inline-flex ${
                      vegMode ? 'bg-emerald-500 text-white' : 'bg-white/15 text-white/80'
                    }`}
                  >
                    <Leaf className="h-3.5 w-3.5" />
                    VEG
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobilePreviewFrame((v) => !v)}
                    className="hidden items-center gap-1 rounded-xl bg-white/15 px-2.5 py-2 text-xs font-bold text-white hover:bg-white/25 lg:inline-flex"
                  >
                    {mobilePreviewFrame ? (
                      <>
                        <Monitor className="h-3.5 w-3.5" />
                        Web
                      </>
                    ) : (
                      <>
                        <Smartphone className="h-3.5 w-3.5" />
                        App
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      markNotificationsReadViaApi();
                      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                      navigate('/notifications');
                    }}
                    title="AI Spoken Alerts (/notifications)"
                    className="relative inline-flex items-center justify-center rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadNotifCount > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-black text-slate-950">
                        {unreadNotifCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('/orders')}
                    className="hidden items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25 sm:inline-flex"
                  >
                    <Clock className="h-4 w-4" />
                    Orders
                    {activeOrdersCount > 0 && (
                      <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                        {activeOrdersCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('/cart')}
                    className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-amber-400 px-3 py-2 text-xs font-black text-slate-950 shadow-sm hover:bg-amber-300 sm:inline-flex"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    <span>{totalCartItems}</span>
                    {cartSubtotal > 0 && !mobilePreviewFrame && <span>• ₹{cartSubtotal}</span>}
                  </button>

                  {userSession ? (
                    <div className="flex items-center gap-1.5 rounded-full bg-white/15 py-1 pl-1 pr-2.5">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-[11px] font-black text-slate-950">
                        {userSession.account.name.charAt(0).toUpperCase()}
                      </span>
                      <span className="hidden max-w-[72px] truncate text-xs font-bold text-white sm:inline">
                        {userSession.account.name.split(' ')[0]}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          clearAuthSession('user');
                          setUserSession(null);
                        }}
                        title="Logout"
                        className="text-rose-100 hover:text-white"
                      >
                        <LogOut className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('/auth')}
                      className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-white/25"
                    >
                      <User className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Sign In</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile Floating White Search Bar */}
              <div className={`mt-3 ${mobilePreviewFrame ? 'block' : 'block md:hidden'}`}>
                <div className="flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-slate-900 shadow-lg">
                  <Search className="h-4 w-4 shrink-0 text-[#E11D48]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setActiveStoryId(null);
                    }}
                    placeholder='Search "Biryani", "Pizza" or speak...'
                    className="w-full bg-transparent text-xs font-medium text-slate-900 outline-none placeholder:text-slate-400"
                  />
                  <span className="h-4 w-px bg-slate-200" />
                  <button
                    type="button"
                    onClick={() => navigate('/mic')}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-rose-50 px-2.5 py-1 text-[11px] font-extrabold text-[#E11D48]"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Bol
                  </button>
                </div>
              </div>

              {/* Hero Banner */}
              <div className="mt-4 flex items-center justify-between gap-3 sm:mt-6 sm:gap-8">
                <div className="min-w-0 flex-1 space-y-2 sm:space-y-3">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-slate-950 shadow-xs sm:text-xs">
                    <Flame className="h-3 w-3 text-[#E11D48]" />
                    {promoTag}
                  </span>

                  <h1 className="font-display text-xl font-black leading-tight sm:text-4xl">
                    {heroHeadline}
                  </h1>

                  <p className="hidden text-sm text-rose-100/90 sm:block sm:max-w-lg">
                    Pehle AI sunayega ki kya order ho raha hai, fir 4 second mein automatic order
                    confirm!
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => navigate('/mic')}
                      className="inline-flex items-center gap-1.5 rounded-2xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 shadow-lg transition hover:bg-amber-300 active:scale-95 sm:px-5 sm:py-3 sm:text-sm"
                    >
                      <Mic className="h-3.5 w-3.5 text-[#E11D48] sm:h-4 sm:w-4" />
                      Bolkar Order Karein
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        menuSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="hidden items-center gap-1.5 rounded-2xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-bold text-white hover:bg-white/20 sm:inline-flex"
                    >
                      Explore Menu ↓
                    </button>
                  </div>
                </div>

                <div className="relative flex shrink-0 items-center pr-1 sm:pr-4">
                  <div className="h-24 w-24 overflow-hidden rounded-full border-2 border-amber-300/80 shadow-2xl sm:h-36 sm:w-36 lg:h-44 lg:w-44">
                    <img
                      src="/images/hyderabadi-biryani.jpg"
                      alt="Hyderabadi Biryani"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="-ml-8 mt-10 h-16 w-16 overflow-hidden rounded-full border-2 border-white shadow-xl sm:-ml-10 sm:mt-16 sm:h-24 sm:w-24 lg:h-28 lg:w-28">
                    <img
                      src="/images/paneer-tikka-pizza.jpg"
                      alt="Paneer Tikka Pizza"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
              </div>

              <div className="no-scrollbar mt-3.5 flex items-center gap-2 overflow-x-auto pb-0.5 sm:mt-5">
                <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                  Try:
                </span>
                {VOICE_EXAMPLE_PROMPTS.slice(0, 3).map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => openVoiceWithSampleCommand(sample)}
                    className="shrink-0 whitespace-nowrap rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white transition hover:border-amber-400 hover:bg-amber-400 hover:text-slate-950"
                  >
                    🎙️ {sample}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate(orderDetailMatch ? '/orders' : '/')}
                  aria-label="Go back"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-800 hover:bg-slate-200 sm:hidden"
                >
                  <ChevronDown className="h-4 w-4 rotate-90" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="hidden items-center gap-2 sm:flex"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E11D48] font-display text-base font-black text-amber-300">
                    Z
                  </span>
                  <span className="font-display text-lg font-black text-slate-950">zestoo</span>
                </button>
                <span className="truncate font-display text-sm font-black text-slate-950 sm:hidden">
                  {orderDetailMatch
                    ? 'Order Tracking'
                    : isOrdersListRoute
                    ? 'My Orders'
                    : isMicRoute
                    ? 'Zestoo Voice'
                    : isCartRoute
                    ? 'Checkout'
                    : isWalletRoute
                    ? 'Wallet & Addresses'
                    : isNotificationsRoute
                    ? 'Voice Alerts'
                    : itemDetailMatch
                    ? 'Dish Details'
                    : 'Zestoo'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    markNotificationsReadViaApi();
                    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                    navigate('/notifications');
                  }}
                  aria-label="Notifications"
                  className="relative flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 sm:hidden"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E11D48] px-1 text-[9px] font-black text-white">
                      {unreadNotifCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/mic')}
                  className="hidden items-center gap-1 rounded-xl bg-slate-950 px-3 py-1.5 text-xs font-extrabold text-amber-300 sm:inline-flex"
                >
                  <Mic className="h-3.5 w-3.5" />
                  Mic
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/orders')}
                  className="hidden rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 sm:inline-flex"
                >
                  Orders ({orders.length})
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="hidden rounded-xl bg-[#E11D48] px-3.5 py-1.5 text-xs font-extrabold text-white sm:inline-flex"
                >
                  Menu
                </button>
              </div>
            </div>
          </header>
        )}

        {/* Compact App-Style AI Spoken Order Notification Strip */}
        {activeBannerNotification && (
          <div className="mx-auto max-w-4xl px-3 pt-2.5 sm:px-6 sm:pt-3">
            <div className="animate-float-up flex items-center justify-between gap-2.5 rounded-2xl bg-slate-950 px-3 py-2.5 text-white shadow-lg ring-1 ring-amber-400/40">
              <button
                type="button"
                onClick={() => {
                  setHighlightedOrderId(activeBannerNotification.orderId);
                  navigate(`/orders/${activeBannerNotification.orderId}`);
                }}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
                  <Volume2 className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-xs font-black text-amber-300">
                    {activeBannerNotification.title}
                  </p>
                  <p className="line-clamp-1 text-[11px] text-slate-200">
                    {activeBannerNotification.spokenMessage}
                  </p>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => speakAnnouncement(activeBannerNotification.spokenMessage)}
                  title="Listen again"
                  className="rounded-lg bg-amber-400 px-2 py-1 text-[10px] font-black text-slate-950 hover:bg-amber-300"
                >
                  Sunein
                </button>
                <button
                  type="button"
                  onClick={() => setActiveBannerNotification(null)}
                  className="rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Routed Content */}
        <main className="mx-auto max-w-7xl px-3 py-3 sm:px-6 sm:py-5">
          {orderDetailMatch ? (
            <OrderDetailView
              orderId={decodeURIComponent(orderDetailMatch[1])}
              orders={orders}
              notifications={notifications}
              onOrderUpdated={(updated, bal) => {
                setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                if (typeof bal === 'number') setWalletBalance(bal);
                showToast(`Order ${updated.id} updated`);
              }}
              onReorder={(items) => {
                handleAddItemsBatch(items);
                navigate('/cart');
              }}
              onBackToOrders={() => navigate('/orders')}
            />
          ) : isOrdersListRoute ? (
            <OrdersTrackerView
              orders={orders}
              highlightedOrderId={highlightedOrderId}
              onReorder={(items) => {
                handleAddItemsBatch(items);
                navigate('/cart');
              }}
              onExploreMenu={() => navigate('/')}
              onViewOrderDetail={(id) => navigate(`/orders/${id}`)}
              onOpenMicOrder={() => navigate('/mic')}
            />
          ) : isMicRoute ? (
            <VoiceMicRouteView
              selectedAddress={selectedAddress}
              paymentMethod={paymentMethod}
              onAddItemsToCart={handleAddItemsBatch}
              onClearCart={() => setCart([])}
              onPlaceAutoOrder={(items, via, tr) => createAndStoreOrder(items, via, tr)}
              onViewOrder={(id) => navigate(`/orders/${id}`)}
              onBackHome={() => navigate('/')}
            />
          ) : isCartRoute ? (
            <CartCheckoutPage
              cart={cart}
              addresses={addresses}
              selectedAddress={selectedAddress}
              onSelectAddress={setSelectedAddress}
              paymentMethod={paymentMethod}
              onSelectPayment={setPaymentMethod}
              walletBalance={walletBalance}
              onUpdateQty={handleUpdateQty}
              onClearCart={() => setCart([])}
              onPlaceManualOrder={async (note, sendCutlery) => {
                const placed = await createAndStoreOrder(
                  cart,
                  'manual',
                  undefined,
                  note,
                  sendCutlery
                );
                setHighlightedOrderId(placed.id);
                navigate(`/orders/${placed.id}`);
                showToast(
                  `${placed.items.map((e) => `${e.quantity}× ${e.item.name}`).join(', ')} sent to restaurant!`
                );
              }}
              onVoiceAnnounceAndAutoOrder={openVoiceCheckoutFromCart}
              onExploreMenu={() => navigate('/')}
              onManageAddresses={() => navigate('/wallet')}
            />
          ) : isWalletRoute ? (
            <WalletAddressesPage
              walletBalance={walletBalance}
              onTopUp={handleTopUpWallet}
              addresses={addresses}
              onAddressesChanged={setAddresses}
              selectedAddress={selectedAddress}
              onSelectAddress={setSelectedAddress}
              onBackHome={() => navigate('/')}
            />
          ) : isNotificationsRoute ? (
            <NotificationsPage
              notifications={notifications}
              onMarkAllRead={() => {
                markNotificationsReadViaApi();
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
              }}
              onViewOrder={(id) => navigate(`/orders/${id}`)}
              onBackHome={() => navigate('/')}
            />
          ) : itemDetailMatch ? (
            <ItemDetailPage
              itemId={decodeURIComponent(itemDetailMatch[1])}
              catalog={catalog}
              cartQty={cartQtyMap.get(decodeURIComponent(itemDetailMatch[1])) || 0}
              onAdd={handleAddToCart}
              onUpdateQty={handleUpdateQty}
              onQuickVoiceOrder={openVoiceAutoOrderForItem}
              onBackHome={() => navigate('/')}
            />
          ) : (
            /* Home Explore Menu */
            <div className="space-y-4 sm:space-y-6">
              <section>
                <div className="mb-2.5 flex items-center justify-between sm:mb-3">
                  <h2 className="font-display text-xs font-black uppercase tracking-widest text-slate-500 sm:text-sm">
                    What&apos;s on your mind?
                  </h2>
                  {activeStoryId && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveStoryId(null);
                        setSearchQuery('');
                      }}
                      className="text-xs font-bold text-[#E11D48] hover:underline"
                    >
                      Clear selection
                    </button>
                  )}
                </div>

                <div className="no-scrollbar flex items-start gap-3 overflow-x-auto pb-1.5 sm:gap-4 sm:pb-2">
                  {MIND_STORIES.map((story) => {
                    const selected = activeStoryId === story.id;
                    return (
                      <button
                        key={story.id}
                        type="button"
                        onClick={() => handleStorySelect(story.id, story.query)}
                        className="group flex shrink-0 flex-col items-center gap-1"
                      >
                        <div
                          className={`h-14 w-14 overflow-hidden rounded-full p-0.5 transition sm:h-20 sm:w-20 ${
                            selected
                              ? 'ring-2 ring-[#E11D48] ring-offset-2'
                              : 'border border-slate-200 group-hover:ring-2 group-hover:ring-amber-400'
                          }`}
                        >
                          <img
                            src={story.image}
                            alt={story.label}
                            className="h-full w-full rounded-full object-cover transition-transform duration-300 group-hover:scale-110"
                          />
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            selected ? 'text-[#E11D48]' : 'text-slate-700'
                          }`}
                        >
                          {story.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                {SERVICE_TABS.map((tab) => {
                  const active = serviceFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setServiceFilter(tab.id);
                        navigate(tab.id === 'all' ? '/' : `/category/${tab.id}`);
                      }}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                        active
                          ? 'border-[#E11D48] bg-rose-50 text-[#E11D48] shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {tab.icon}
                      {tab.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setTopRatedOnly((v) => !v)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    topRatedOnly
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Star className="h-3.5 w-3.5 fill-current" />
                  Rating 4.8+
                </button>

                <button
                  type="button"
                  onClick={() => setFastDeliveryOnly((v) => !v)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    fastDeliveryOnly
                      ? 'border-amber-500 bg-amber-50 text-amber-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Under 20 mins
                </button>

                <button
                  type="button"
                  onClick={() => setBestsellersOnly((v) => !v)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    bestsellersOnly
                      ? 'border-[#E11D48] bg-rose-50 text-[#E11D48]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  Bestsellers
                </button>
              </section>

              <section ref={menuSectionRef}>
                <div className="mb-3 flex items-center justify-between sm:mb-4">
                  <div>
                    <h2 className="font-display text-lg font-black text-slate-950 sm:text-2xl">
                      {serviceFilter === 'all'
                        ? 'Top restaurants & stores near you'
                        : `${SERVICE_TABS.find((t) => t.id === serviceFilter)?.label} near you`}
                    </h2>
                    <p className="text-[11px] text-slate-500 sm:text-xs">
                      {backendConnected
                        ? 'Live menu • Instant restaurant & captain updates'
                        : 'Featured dishes & local express delivery'}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-200/70 px-2.5 py-1 text-[11px] font-bold text-slate-700 sm:px-3 sm:text-xs">
                    {filteredCatalog.length} places
                  </span>
                </div>

                {filteredCatalog.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center sm:rounded-3xl sm:p-10">
                    <p className="font-display text-base font-bold text-slate-900">
                      Koi item match nahi hua
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Filters reset karein ya All select karein.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setActiveStoryId(null);
                        setServiceFilter('all');
                        setBestsellersOnly(false);
                        setTopRatedOnly(false);
                        setFastDeliveryOnly(false);
                        navigate('/');
                      }}
                      className="mt-4 rounded-xl bg-[#E11D48] px-4 py-2 text-xs font-extrabold text-white"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div
                    className={`grid gap-3.5 sm:gap-5 ${
                      mobilePreviewFrame
                        ? 'grid-cols-1'
                        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                    }`}
                  >
                    {filteredCatalog.map((item) => (
                      <CatalogCard
                        key={item.id}
                        item={item}
                        quantity={cartQtyMap.get(item.id) || 0}
                        onAdd={(it) => handleAddToCart(it, 1)}
                        onUpdateQty={handleUpdateQty}
                        onQuickVoiceOrder={openVoiceAutoOrderForItem}
                        onOpenDetail={(it) => navigate(`/item/${it.id}`)}
                      />
                    ))}
                  </div>
                )}
              </section>

              <footer className="mt-10 hidden rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-500 sm:block">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E11D48] font-display text-base font-black text-amber-300">
                      Z
                    </span>
                    <div>
                      <p className="font-display text-sm font-black text-slate-950">zestoo</p>
                      <p>Hot Meals, Beverages &amp; 10-Min Fresh Kitchen</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => navigate('/orders')}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800 hover:border-[#E11D48] hover:text-[#E11D48]"
                    >
                      My Orders (/orders)
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/mic')}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800 hover:border-[#E11D48] hover:text-[#E11D48]"
                    >
                      Voice Mic (/mic)
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/restaurant')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-bold text-slate-800 hover:border-[#4F46E5] hover:text-[#4F46E5]"
                    >
                      <Store className="h-3.5 w-3.5" />
                      Restaurant Partner (/restaurant)
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/delivery')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-bold text-slate-800 hover:border-[#0D9488] hover:text-[#0D9488]"
                    >
                      <Bike className="h-3.5 w-3.5" />
                      Delivery Boy (/delivery)
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/admin')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E1B4B]/20 bg-[#1E1B4B] px-3.5 py-2 font-bold text-amber-300 shadow-xs hover:bg-slate-900"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Food Admin (/admin)
                    </button>
                  </div>
                </div>
              </footer>
            </div>
          )}
        </main>

        {/* Floating Mobile Cart Bar */}
        {isHomeRoute && totalCartItems > 0 && !isCartOpen && (
          <div
            className={`fixed inset-x-4 bottom-20 z-30 ${
              mobilePreviewFrame ? 'sticky bottom-20 mx-4' : 'md:hidden'
            }`}
          >
            <button
              type="button"
              onClick={() => navigate('/cart')}
              className="flex w-full items-center justify-between rounded-2xl bg-[#E11D48] px-4 py-3 text-white shadow-xl"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-xs font-black text-[#E11D48]">
                  {totalCartItems}
                </span>
                <div className="text-left">
                  <p className="text-xs font-extrabold">₹{cartSubtotal} • View Cart</p>
                  <p className="text-[10px] text-rose-100">Tap to checkout (/cart)</p>
                </div>
              </div>
              <span className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950">
                Checkout →
              </span>
            </button>
          </div>
        )}

        {/* Sticky Mobile Bottom Navigation (Every button linked to its Route!) */}
        <nav
          className={`fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-3 py-2 backdrop-blur-md ${
            mobilePreviewFrame ? 'sticky bottom-0 block' : 'block md:hidden'
          }`}
        >
          <div className="mx-auto flex max-w-md items-center justify-around">
            <button
              type="button"
              onClick={() => navigate('/')}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold ${
                isHomeRoute ? 'text-[#E11D48]' : 'text-slate-400'
              }`}
            >
              <Home className="h-5 w-5" />
              Home
            </button>

            <button
              type="button"
              onClick={() => navigate('/orders')}
              className={`relative flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold ${
                isOrdersListRoute || Boolean(orderDetailMatch)
                  ? 'text-[#E11D48]'
                  : 'text-slate-400'
              }`}
            >
              <Clock className="h-5 w-5" />
              Orders
              {activeOrdersCount > 0 && (
                <span className="absolute right-2 top-0.5 h-2 w-2 rounded-full bg-[#E11D48]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/mic')}
              className="-mt-6 flex h-14 w-14 flex-col items-center justify-center rounded-2xl bg-[#E11D48] text-white shadow-lg ring-4 ring-white transition active:scale-95"
              aria-label="Bolne se order karein"
            >
              <Mic className="h-6 w-6" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/cart')}
              className={`relative flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold ${
                isCartRoute ? 'text-[#E11D48]' : 'text-slate-500'
              }`}
            >
              <ShoppingBag className="h-5 w-5" />
              Cart
              {totalCartItems > 0 && (
                <span className="absolute right-2 top-0 rounded-full bg-[#E11D48] px-1.5 text-[9px] font-black text-white">
                  {totalCartItems}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/wallet')}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold ${
                isWalletRoute ? 'text-[#E11D48]' : 'text-slate-500'
              }`}
            >
              <Wallet className="h-5 w-5" />
              Wallet
            </button>
          </div>
        </nav>

        {/* Desktop Floating Voice Mic FAB */}
        {!mobilePreviewFrame && !isMicRoute && (
          <button
            type="button"
            onClick={() => navigate('/mic')}
            className="fixed bottom-6 right-6 z-40 hidden items-center gap-2.5 rounded-full bg-[#E11D48] px-5 py-3.5 text-sm font-extrabold text-white shadow-2xl ring-2 ring-amber-300/80 transition hover:-translate-y-0.5 hover:bg-rose-700 md:inline-flex"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-slate-950">
              <Mic className="h-4 w-4" />
            </span>
            Bolkar Order Karein
          </button>
        )}

        {toastMessage && (
          <div className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full bg-slate-950 px-4 py-2 text-xs font-bold text-amber-300 shadow-xl">
            {toastMessage}
          </div>
        )}

        {isUserAuthModalOpen && (
          <AuthScreen
            role="user"
            isModal
            onCloseModal={() => setIsUserAuthModalOpen(false)}
            onAuthenticated={(session) => {
              saveAuthSession('user', session);
              setUserSession(session);
              setIsUserAuthModalOpen(false);
              showToast(`Welcome back, ${session.account.name}!`);
            }}
          />
        )}

        <VoiceAutoOrderModal
          isOpen={isVoiceModalOpen}
          onClose={() => setIsVoiceModalOpen(false)}
          selectedAddress={selectedAddress}
          paymentMethod={paymentMethod}
          initialPreviewItems={voicePrefillItems}
          initialTranscript={voicePrefillTranscript}
          autoRunCommand={voiceAutoRunCommand}
          onAddItemsToCart={handleAddItemsBatch}
          onClearCart={() => setCart([])}
          onPlaceAutoOrder={createAndStoreOrder}
          onViewOrder={(orderId) => {
            setHighlightedOrderId(orderId);
            setIsVoiceModalOpen(false);
            navigate(`/orders/${orderId}`);
          }}
        />

        <CartDrawer
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          cart={cart}
          addresses={addresses}
          selectedAddress={selectedAddress}
          onSelectAddress={setSelectedAddress}
          paymentMethod={paymentMethod}
          onSelectPayment={setPaymentMethod}
          onUpdateQty={handleUpdateQty}
          onClearCart={() => setCart([])}
          onPlaceManualOrder={async () => {
            const placed = await createAndStoreOrder(cart, 'manual');
            setIsCartOpen(false);
            setHighlightedOrderId(placed.id);
            navigate(`/orders/${placed.id}`);
            showToast(
              `${placed.items.map((e) => `${e.quantity}× ${e.item.name}`).join(', ')} sent to restaurant!`
            );
          }}
          onVoiceAnnounceAndAutoOrder={openVoiceCheckoutFromCart}
        />

        <WalletProfileModal
          isOpen={isWalletOpen}
          onClose={() => setIsWalletOpen(false)}
          walletBalance={walletBalance}
          onTopUp={handleTopUpWallet}
          addresses={addresses}
          selectedAddress={selectedAddress}
          onSelectAddress={setSelectedAddress}
          canInstallPwa={Boolean(deferredInstallPrompt)}
          onInstallPwa={handleInstallPwa}
        />

        {isNotifDrawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
            <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <h3 className="font-display text-base font-extrabold text-slate-950">
                  AI Spoken Alerts
                </h3>
                <button
                  type="button"
                  onClick={() => setIsNotifDrawerOpen(false)}
                  className="rounded-full bg-slate-100 p-2 text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {notifications.map((n) => (
                  <div key={n.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="font-display text-xs font-black text-slate-950">{n.title}</p>
                    <p className="mt-1 text-xs text-slate-700">{n.spokenMessage}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
