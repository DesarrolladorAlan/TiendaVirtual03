import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, MessageCircle, ShoppingBag } from 'lucide-react';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { LegalModal } from './components/LegalModal';
import { NotificationCenter } from './components/NotificationCenter';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SellerPanelView } from './components/SellerPanelView';
import { SocialLinksBar } from './components/SocialLinksBar';
import { StorefrontView } from './components/StorefrontView';
import { TrackingView } from './components/TrackingView';
import {
  ALL_PAYMENT_METHODS,
  DEFAULT_PAYMENT_METHODS,
  type CartItem,
  type EmisorConfig,
  type LegalSectionId,
  type Order,
  type OrderStatus,
  type PaymentMethod,
  type PaymentMethodConfig,
  type Product,
  type PushNotificationItem,
} from './types';

type AppPage = 'store' | 'tracking' | 'seller';

interface RecentOrderSummary {
  trackingCode: string;
  status: OrderStatus;
  district: string;
  total: number;
  createdAt: string;
}

export function App() {
  const [page, setPage] = useState<AppPage>('store');
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [sortBy, setSortBy] = useState('featured');

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [preferredPaymentMethod, setPreferredPaymentMethod] = useState<PaymentMethod>('visa');
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [recentOrders, setRecentOrders] = useState<RecentOrderSummary[]>([]);
  const [emisor, setEmisor] = useState<EmisorConfig | null>(null);
  const [paymentMethodsConfig, setPaymentMethodsConfig] = useState<PaymentMethodConfig>({
    ...DEFAULT_PAYMENT_METHODS,
  });
  const [legalSection, setLegalSection] = useState<LegalSectionId | null>(null);

  // Admin token strictly held in React memory (never localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  // Real-time WebSocket & Push Notification state
  const [wsConnected, setWsConnected] = useState(false);
  const [notifications, setNotifications] = useState<PushNotificationItem[]>([]);
  const [toasts, setToasts] = useState<PushNotificationItem[]>([]);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [pushEnabled, setPushEnabled] = useState<boolean>(
    typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted'
  );

  const activeOrderRef = useRef<Order | null>(null);
  activeOrderRef.current = activeOrder;

  const fetchProducts = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (selectedCategory !== 'Todos') params.set('category', selectedCategory);
      if (sortBy) params.set('sort', sortBy);

      const res = await fetch(`/api/products?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as Product[];
      setProducts(data);
    } finally {
      setLoadingProducts(false);
    }
  }, [searchQuery, selectedCategory, sortBy]);

  const fetchRecentOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/orders/recent-demo');
      if (res.ok) {
        const data = (await res.json()) as RecentOrderSummary[];
        setRecentOrders(data);
      }
    } catch {
      // Ignore transient errors
    }
  }, []);

  const didSkipInitialProductFetchRef = useRef(false);
  const [wsEligible, setWsEligible] = useState<boolean>(false);

  useEffect(() => {
    if (!didSkipInitialProductFetchRef.current) {
      didSkipInitialProductFetchRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      fetchProducts();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchProducts]);

  const fetchEmisor = useCallback(async () => {
    try {
      const res = await fetch('/api/emisor');
      if (res.ok) {
        setEmisor((await res.json()) as EmisorConfig);
      }
    } catch {
      // Ignore transient errors
    }
  }, []);

  const fetchPaymentMethods = useCallback(async () => {
    try {
      const res = await fetch('/api/payment-methods');
      if (res.ok) {
        const cfg = (await res.json()) as PaymentMethodConfig;
        setPaymentMethodsConfig(cfg);
      }
    } catch {
      // Keep current config on transient errors
    }
  }, []);

  // Single consolidated initial bootstrap (1 request instead of 5 simultaneous requests on Hostinger)
  useEffect(() => {
    let cancelled = false;
    const bootstrapStorefront = async () => {
      try {
        const res = await fetch('/api/storefront/bootstrap', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as {
            products?: Product[];
            recentOrders?: RecentOrderSummary[];
            emisor?: EmisorConfig;
            paymentMethods?: PaymentMethodConfig;
            realtimeWs?: boolean;
          };
          if (cancelled) return;
          if (Array.isArray(data.products)) setProducts(data.products);
          if (Array.isArray(data.recentOrders)) setRecentOrders(data.recentOrders);
          if (data.emisor) setEmisor(data.emisor);
          if (data.paymentMethods) setPaymentMethodsConfig(data.paymentMethods);
          setWsEligible(Boolean(data.realtimeWs));
          setLoadingProducts(false);
          return;
        }
      } catch {
        // Fall back to sequential individual fetches below (e.g. PHP bridge)
      }
      if (cancelled) return;
      await fetchProductsRef.current();
      await fetchEmisor();
      await fetchPaymentMethods();
      await fetchRecentOrdersRef.current();
    };
    bootstrapStorefront();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const brandName = (emisor?.nombreComercial || emisor?.razonSocial || '').trim();
  const whatsappHref = `https://wa.me/51950882945?text=${encodeURIComponent(
    `Hola${brandName ? ` ${brandName}` : ''}, deseo realizar una consulta sobre sus productos.`
  )}`;

  useEffect(() => {
    if (brandName) {
      document.title = `${brandName} — Tienda Virtual`;
    } else {
      document.title = 'Tienda Virtual y Panel de Gestión';
    }
  }, [brandName]);

  useEffect(() => {
    if (!paymentMethodsConfig[preferredPaymentMethod]) {
      const firstEnabled = ALL_PAYMENT_METHODS.find((m) => paymentMethodsConfig[m]);
      if (firstEnabled) setPreferredPaymentMethod(firstEnabled);
    }
  }, [paymentMethodsConfig, preferredPaymentMethod]);

  const pushIncomingNotification = useCallback((notif: Omit<PushNotificationItem, 'read'>) => {
    const item: PushNotificationItem = { ...notif, read: false };
    setNotifications((prev) => {
      if (prev.some((existing) => existing.id === item.id)) return prev;
      return [item, ...prev].slice(0, 30);
    });
    setToasts((prev) => {
      if (prev.some((existing) => existing.id === item.id)) return prev;
      return [item, ...prev].slice(0, 3);
    });

    // Fire native Browser Push Notification when permission is granted
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(item.title, {
          body: item.body,
          tag: item.id,
        });
      } catch {
        // Fallback already handled by in-app push toast
      }
    }
  }, []);

  // Auto-dismiss toasts after 7 seconds
  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = setTimeout(() => {
      setToasts((prev) => prev.slice(0, -1));
    }, 7000);
    return () => clearTimeout(timer);
  }, [toasts]);

  const fetchProductsRef = useRef(fetchProducts);
  fetchProductsRef.current = fetchProducts;
  const fetchRecentOrdersRef = useRef(fetchRecentOrders);
  fetchRecentOrdersRef.current = fetchRecentOrders;
  const pushIncomingNotificationRef = useRef(pushIncomingNotification);
  pushIncomingNotificationRef.current = pushIncomingNotification;

  // Real-time WebSocket connection (only when backend explicitly reports realtimeWs: true)
  useEffect(() => {
    if (!wsEligible) return;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;
    let everConnected = false;
    let reconnectAttempts = 0;
    const MAX_RECONNECT_ATTEMPTS = 4;

    const connect = () => {
      if (unmounted) return;
      if (typeof document !== 'undefined' && document.hidden) {
        reconnectTimer = setTimeout(connect, 10000);
        return;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setWsConnected(false);
        return;
      }

      ws.onopen = () => {
        if (!unmounted) {
          everConnected = true;
          reconnectAttempts = 0;
          setWsConnected(true);
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (
            msg.event === 'product:created' ||
            msg.event === 'product:updated' ||
            msg.event === 'product:deleted'
          ) {
            fetchProductsRef.current();
          }
          if (msg.event === 'order:created' || msg.event === 'order:updated') {
            const updatedOrder = msg.payload as Order;
            fetchRecentOrdersRef.current();
            fetchProductsRef.current();
            if (
              activeOrderRef.current &&
              activeOrderRef.current.trackingCode === updatedOrder.trackingCode
            ) {
              setActiveOrder(updatedOrder);
            }
          }
          if (msg.event === 'emisor:updated' && msg.payload) {
            setEmisor(msg.payload as EmisorConfig);
          }
          if (msg.event === 'payment_methods:updated' && msg.payload) {
            setPaymentMethodsConfig(msg.payload as PaymentMethodConfig);
          }
          if (msg.notification) {
            pushIncomingNotificationRef.current(msg.notification);
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setWsConnected(false);
        if (!everConnected) {
          return;
        }
        if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
          return;
        }
        const delayMs = Math.min(40000, 5000 * Math.pow(2, reconnectAttempts));
        reconnectAttempts += 1;
        reconnectTimer = setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        if (ws && ws.readyState !== WebSocket.CLOSED && ws.readyState !== WebSocket.CLOSING) {
          ws.close();
        }
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws && ws.readyState !== WebSocket.CLOSED && ws.readyState !== WebSocket.CLOSING) {
        ws.close();
      }
    };
  }, [wsEligible]);

  // Graceful polling fallback for PHP shared hosting (Hostinger) where WebSockets do not run
  useEffect(() => {
    if (wsConnected || page !== 'tracking' || !activeOrder?.trackingCode) return;
    const code = activeOrder.trackingCode;
    const interval = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch(`/api/orders/track/${encodeURIComponent(code)}`);
        if (!res.ok) return;
        const fresh = (await res.json()) as Order;
        setActiveOrder((prev) => {
          if (
            prev &&
            prev.trackingCode === fresh.trackingCode &&
            prev.trackingEvents.length < fresh.trackingEvents.length
          ) {
            const latest = fresh.trackingEvents[fresh.trackingEvents.length - 1];
            pushIncomingNotificationRef.current({
              id: `poll_${fresh.trackingCode}_${latest.id}`,
              title: `Envío ${fresh.trackingCode}: ${latest.title}`,
              body: latest.location,
              trackingCode: fresh.trackingCode,
              type: 'shipping',
              timestamp: latest.timestamp,
            });
          }
          return fresh;
        });
      } catch {
        // Ignore transient network errors
      }
    }, 20000);
    return () => clearInterval(interval);
  }, [wsConnected, page, activeOrder?.trackingCode]);

  const handleEnablePush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      pushIncomingNotification({
        id: `local_${Date.now()}`,
        title: 'Alertas en vivo activadas',
        body: 'Recibirás notificaciones instantáneas dentro de la tienda por cada actualización de envío.',
        type: 'shipping',
        timestamp: new Date().toISOString(),
      });
      setPushEnabled(true);
      return;
    }

    if (Notification.permission === 'granted') {
      setPushEnabled(true);
      pushIncomingNotification({
        id: `test_${Date.now()}`,
        title: 'Notificaciones push activas',
        body: 'Te avisaremos al instante cuando tu pedido cambie de estado.',
        type: 'shipping',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    let granted = false;
    try {
      const permission = await Notification.requestPermission();
      granted = permission === 'granted';
    } catch {
      granted = false;
    }
    setPushEnabled(granted);
    pushIncomingNotification({
      id: `perm_${Date.now()}`,
      title: granted ? 'Notificaciones push activadas' : 'Alertas activadas en pantalla',
      body: granted
        ? 'Tu navegador te notificará en tiempo real cada actualización de compra y envío.'
        : 'Mostraremos todas las alertas en tiempo real directamente en esta ventana.',
      type: 'shipping',
      timestamp: new Date().toISOString(),
    });
  };

  const addToCart = (product: Product, variant?: string, qty = 1) => {
    const chosenVariant = variant || product.variants[0] || 'Estándar';
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.product.id === product.id && i.variant === chosenVariant
      );
      if (idx >= 0) {
        const next = [...prev];
        const newQty = Math.min(product.stock, next[idx].quantity + qty);
        next[idx] = { ...next[idx], quantity: newQty };
        return next;
      }
      return [...prev, { product, variant: chosenVariant, quantity: Math.min(product.stock, qty) }];
    });
    setCartOpen(true);
  };

  const handleBuyNow = (product: Product, variant: string, qty: number) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id && i.variant === variant);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Math.min(product.stock, next[idx].quantity + qty) };
        return next;
      }
      return [...prev, { product, variant, quantity: Math.min(product.stock, qty) }];
    });
    setCartOpen(false);
    setCheckoutOpen(true);
  };

  const updateCartQty = (productId: number, variant: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId && item.variant === variant) {
            const nextQty = item.quantity + delta;
            return nextQty > 0
              ? { ...item, quantity: Math.min(item.product.stock, nextQty) }
              : null;
          }
          return item;
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const removeCartItem = (productId: number, variant: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.product.id === productId && item.variant === variant))
    );
  };

  const openTrackingForCode = async (code: string) => {
    setPage('tracking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(code)}`);
      if (res.ok) {
        const order = (await res.json()) as Order;
        setActiveOrder(order);
      }
    } catch {
      // Handled inside TrackingView
    }
  };

  const handleOrderCreated = (order: Order) => {
    setCheckoutOpen(false);
    setCart([]);
    setActiveOrder(order);
    setPage('tracking');
    fetchProducts();
    fetchRecentOrders();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const unreadNotifications = notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-slate-900 print:bg-white">
      {/* Strict 3-Zone Top Navigation Bar (1 row, gap-8) */}
      <header className="sticky top-0 z-40 bg-[#FAF9F7]/95 backdrop-blur-md border-b border-slate-200/80 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setPage('store');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 max-w-[200px] sm:max-w-[280px] truncate"
          >
            {brandName || 'Tienda Online'}
          </button>

          {/* Zone 2: 4 Clean Single-Line Navigation Links */}
          <nav
            className="flex items-center gap-5 sm:gap-7 text-sm font-medium text-slate-600 overflow-x-auto"
            aria-label="Navegación principal"
          >
            <button
              type="button"
              onClick={() => {
                setPage('store');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                page === 'store'
                  ? 'text-slate-900 underline underline-offset-8 decoration-[#1D4ED8] decoration-2'
                  : 'hover:text-slate-900'
              }`}
            >
              Catálogo
            </button>
            <a
              href="#categorias"
              onClick={() => setPage('store')}
              className="hidden sm:inline py-1 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Categorías
            </a>
            <button
              type="button"
              onClick={() => {
                setPage('tracking');
                if (!activeOrder && recentOrders.length > 0) {
                  openTrackingForCode(recentOrders[0].trackingCode);
                }
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                page === 'tracking'
                  ? 'text-slate-900 underline underline-offset-8 decoration-[#1D4ED8] decoration-2'
                  : 'hover:text-slate-900'
              }`}
            >
              Seguir envío
            </button>
            <button
              type="button"
              onClick={() => {
                setPage('seller');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                page === 'seller'
                  ? 'text-slate-900 underline underline-offset-8 decoration-[#1D4ED8] decoration-2'
                  : 'hover:text-slate-900'
              }`}
            >
              Panel Vendedor
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action Button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-[#1D4ED8] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Carrito</span>
              <span className="font-mono tabular-nums">({cartItemCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {page === 'store' && (
          <StorefrontView
            products={products}
            loading={loadingProducts}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onSelectProduct={setSelectedProduct}
            onQuickAdd={(p) => addToCart(p)}
            onTrackOrder={openTrackingForCode}
            recentOrders={recentOrders}
            unreadNotifications={unreadNotifications}
            pushEnabled={pushEnabled}
            onOpenNotifications={() => setNotifDrawerOpen(true)}
            onEnablePush={handleEnablePush}
            brandName={brandName}
          />
        )}

        {page === 'tracking' && (
          <TrackingView
            activeOrder={activeOrder}
            onOrderLoaded={setActiveOrder}
            recentOrders={recentOrders}
            wsConnected={wsConnected}
            pushEnabled={pushEnabled}
            onEnablePush={handleEnablePush}
            onOpenSellerPanel={() => {
              setPage('seller');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {page === 'seller' && (
          <SellerPanelView
            adminToken={adminToken}
            onAdminTokenChange={setAdminToken}
            products={products}
            onProductsChanged={fetchProducts}
            onOpenTracking={openTrackingForCode}
            onEmisorChanged={setEmisor}
          />
        )}
      </main>

      {/* Quiet Structured Footer with Mandatory Legal Sections (Perú / Indecopi) */}
      <footer className="border-t border-slate-200/80 bg-white mt-12 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 space-y-6 text-xs text-slate-500">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-4 space-y-1.5">
              <p className="font-display font-semibold text-slate-900 text-base">
                {brandName || 'Tienda Online'}
              </p>
              <p className="text-slate-600">
                {emisor?.razonSocial || 'Configura la razón social del emisor'}
                {emisor?.ruc ? (
                  <>
                    {' · RUC '}
                    <span className="font-mono">{emisor.ruc}</span>
                  </>
                ) : null}
              </p>
              {emisor?.direccion && <p className="text-slate-500">{emisor.direccion}</p>}
              {emisor?.telefono && (
                <p className="text-slate-500">Atención: {emisor.telefono}</p>
              )}
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#15803D] hover:text-[#166534] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>WhatsApp: +51 950 882 945</span>
              </a>
              <SocialLinksBar emisor={emisor} />
            </div>

            <div className="md:col-span-5 space-y-2">
              <p className="font-semibold text-slate-900">Información legal</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1.5 gap-x-4">
                <button
                  type="button"
                  onClick={() => setLegalSection('terminos')}
                  className="text-left hover:text-slate-900 transition-colors"
                >
                  Términos y condiciones
                </button>
                <button
                  type="button"
                  onClick={() => setLegalSection('envios_devoluciones')}
                  className="text-left hover:text-slate-900 transition-colors"
                >
                  Políticas de envío y devolución
                </button>
                <button
                  type="button"
                  onClick={() => setLegalSection('privacidad')}
                  className="text-left hover:text-slate-900 transition-colors"
                >
                  Política de privacidad
                </button>
                <button
                  type="button"
                  onClick={() => setPage('tracking')}
                  className="text-left hover:text-slate-900 transition-colors"
                >
                  Rastrear pedido
                </button>
              </div>
            </div>

            <div className="md:col-span-3 flex md:justify-end">
              <button
                type="button"
                onClick={() => setLegalSection('reclamaciones')}
                className="inline-flex items-center gap-2.5 px-4 py-3 rounded-xl border border-slate-300 bg-[#FAF9F7] hover:border-[#1D4ED8] hover:bg-[#1D4ED8]/5 transition-colors text-left"
              >
                <BookOpen className="w-5 h-5 text-[#1D4ED8] shrink-0" />
                <div>
                  <span className="block font-display text-xs font-bold text-slate-900">
                    Libro de Reclamaciones
                  </span>
                  <span className="block text-[10px] text-slate-500">
                    Virtual · Ley N.º 29571
                  </span>
                </div>
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <span>
              Pagos Visa, Mastercard, Yape, Plin y efectivo · Comprobantes electrónicos SUNAT
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setPage('seller')}
                className="hover:text-slate-900 transition-colors"
              >
                Panel de control
              </button>
              <span>© 2026 {brandName || 'Tienda Online'}</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Modals & Drawers */}
      {selectedProduct && (
        <ProductDetailModal
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
          onAddToCart={addToCart}
          onBuyNow={handleBuyNow}
        />
      )}

      <CartDrawer
        open={cartOpen}
        items={cart}
        enabledMethods={paymentMethodsConfig}
        selectedPaymentMethod={preferredPaymentMethod}
        onSelectPaymentMethod={setPreferredPaymentMethod}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={updateCartQty}
        onRemoveItem={removeCartItem}
        onCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      {checkoutOpen && (
        <CheckoutModal
          items={cart}
          initialPaymentMethod={preferredPaymentMethod}
          enabledMethods={paymentMethodsConfig}
          emisor={emisor}
          onOpenLegal={(sec) => {
            setLegalSection(sec);
          }}
          onClose={() => setCheckoutOpen(false)}
          onOrderCreated={handleOrderCreated}
        />
      )}

      {legalSection && (
        <LegalModal
          initialSection={legalSection}
          emisor={emisor}
          onClose={() => setLegalSection(null)}
        />
      )}

      <NotificationCenter
        drawerOpen={notifDrawerOpen}
        onCloseDrawer={() => setNotifDrawerOpen(false)}
        notifications={notifications}
        toasts={toasts}
        onDismissToast={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onSelectNotification={(n) => {
          setNotifications((prev) =>
            prev.map((item) => (item.id === n.id ? { ...item, read: true } : item))
          );
          if (n.trackingCode) {
            openTrackingForCode(n.trackingCode);
          }
        }}
        pushEnabled={pushEnabled}
        onEnablePush={handleEnablePush}
      />

      {page !== 'seller' && !cartOpen && !checkoutOpen && !legalSection && !selectedProduct && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Contactar por WhatsApp al +51 950 882 945"
          className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold shadow-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] focus-visible:ring-offset-2"
        >
          <MessageCircle className="w-5 h-5 shrink-0" />
          <span className="hidden sm:inline">WhatsApp</span>
        </a>
      )}
    </div>
  );
}

export default App;
