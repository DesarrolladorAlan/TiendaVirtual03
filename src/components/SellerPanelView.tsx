import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  ArrowRightLeft,
  BarChart3,
  BellRing,
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileCheck2,
  FilePlus2,
  FileText,
  HandCoins,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  Menu,
  Package,
  PackagePlus,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  Trash2,
  Truck,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  DEFAULT_PAYMENT_METHODS,
  formatPEN,
  formatSunatCorrelativo,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PRODUCT_UNITS_META,
  STORE_CATEGORIES,
  SUNAT_COMP_LABELS,
  SUNAT_DOC_LABELS,
  SUNAT_RECEIPT_LABELS,
  type EmisorConfig,
  type GuiaRemision,
  type NotaCredito,
  type Order,
  type OrderStatus,
  type PaymentMethod,
  type PaymentMethodConfig,
  type Product,
  type ProductUnitCode,
  type StoreLocal,
  type StoreStats,
  type SunatSeries,
  type UbigeoEntry,
  type UserRole,
} from '../types';
import { SafeImage } from './SafeImage';
import { SunatDocumentModal, type SunatModalDocument } from './SunatDocumentModal';
import { SunatGuiasNotasTab } from './SunatGuiasNotasTab';
import { ErpModulesTabs, type ErpSectionId } from './ErpModulesTabs';
import { AnalyticsDashboardTab } from './AnalyticsDashboardTab';
import { ReclamacionesAdminTab } from './ReclamacionesAdminTab';
import { CashRegisterTab } from './CashRegisterTab';

interface SellerPanelViewProps {
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  products: Product[];
  onProductsChanged: () => void;
  onOpenTracking: (code: string) => void;
  onEmisorChanged?: (emisor: EmisorConfig) => void;
}

const STUDIO_PRESETS = [
  {
    label: 'Audífonos Studio',
    url: '/src/assets/images/product_wireless_headphones_1797557707750.jpg',
  },
  {
    label: 'Reloj Titanio',
    url: '/src/assets/images/product_smartwatch_titanium_1797557708611.jpg',
  },
  {
    label: 'Cafetera Espresso',
    url: '/src/assets/images/product_espresso_machine_1797557709481.jpg',
  },
  {
    label: 'Teclado Mecánico',
    url: '/src/assets/images/product_mechanical_keyboard_1797557710254.jpg',
  },
  {
    label: 'Mochila Cuero',
    url: '/src/assets/images/product_leather_backpack_1797557708249.jpg',
  },
];

const ALL_STATUSES: OrderStatus[] = [
  'confirmado',
  'preparando',
  'en_transito',
  'en_reparto',
  'entregado',
];

export const SellerPanelView: React.FC<SellerPanelViewProps> = ({
  adminToken,
  onAdminTokenChange,
  products,
  onProductsChanged,
  onOpenTracking,
  onEmisorChanged,
}) => {
  const [authStatus, setAuthStatus] = useState<{
    loading: boolean;
    needsSetup: boolean;
    envConfigured: boolean;
  }>({ loading: true, needsSetup: false, envConfigured: false });
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [userDisplayName, setUserDisplayName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  const [activeTab, setActiveTab] = useState<ErpSectionId>('pedidos');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [togglingProductId, setTogglingProductId] = useState<number | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<StoreStats | null>(null);
  const [emisor, setEmisor] = useState<EmisorConfig | null>(null);
  const [sunatSeries, setSunatSeries] = useState<SunatSeries[]>([]);
  const [ubigeos, setUbigeos] = useState<UbigeoEntry[]>([]);
  const [locales, setLocales] = useState<StoreLocal[]>([]);
  const [guias, setGuias] = useState<GuiaRemision[]>([]);
  const [notasCredito, setNotasCredito] = useState<NotaCredito[]>([]);
  const [paymentMethodsConfig, setPaymentMethodsConfig] = useState<PaymentMethodConfig>({
    ...DEFAULT_PAYMENT_METHODS,
  });
  const [savingPaymentMethod, setSavingPaymentMethod] = useState<PaymentMethod | null>(null);
  const [previewProof, setPreviewProof] = useState<{ url: string; label: string } | null>(null);
  const [modalDoc, setModalDoc] = useState<SunatModalDocument | null>(null);
  const [guiasSubMode, setGuiasSubMode] = useState<'guia' | 'nc' | 'emisor'>('guia');
  const [prefillGuiaOrder, setPrefillGuiaOrder] = useState<Order | null>(null);
  const [prefillNcOrder, setPrefillNcOrder] = useState<Order | null>(null);
  const [emittingOrderId, setEmittingOrderId] = useState<number | null>(null);
  const [facturaDrafts, setFacturaDrafts] = useState<
    Record<number, { open: boolean; ruc: string; razonSocial: string }>
  >({});
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // Product Form State
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [formName, setFormName] = useState('');
  const [formBrand, setFormBrand] = useState('');
  const [formCategory, setFormCategory] = useState('Audio');
  const [formPrice, setFormPrice] = useState('');
  const [formComparePrice, setFormComparePrice] = useState('');
  const [formStock, setFormStock] = useState('15');
  const [formUnitCode, setFormUnitCode] = useState<ProductUnitCode>('NIU');
  const [formUnitsPerPack, setFormUnitsPerPack] = useState('1');
  const [formSku, setFormSku] = useState('');
  const [formShipping, setFormShipping] = useState('Envío gratis 24h');
  const [formDescription, setFormDescription] = useState('');
  const [formVariants, setFormVariants] = useState('Estándar, Edición Especial');
  const [formSpecs, setFormSpecs] = useState('Garantía directa 12 meses\nEmpaque original sellado');
  const [formImageUrl, setFormImageUrl] = useState(STUDIO_PRESETS[0].url);
  const [formFeatured, setFormFeatured] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  // Order Status Update State
  const [orderDrafts, setOrderDrafts] = useState<
    Record<number, { status: OrderStatus; location: string; note: string; courier: string }>
  >({});
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  // Hostinger MySQL Persistence State (Superadmin only)
  const [persistenceStatus, setPersistenceStatus] = useState<{
    configured: boolean;
    connected: boolean;
    driver: 'mysql' | 'sqlite';
    hostLabel: string;
    databaseName: string;
    restoredFromMysql: boolean;
    lastSyncAt: string | null;
    lastSyncBytes: number;
    syncedFilesCount: number;
    mirroredCounts?: Record<string, number>;
    lastMirrorAt?: string | null;
    mirrorError?: string | null;
    lastError: string | null;
  } | null>(null);
  const [syncingPersistence, setSyncingPersistence] = useState(false);

  const loadPersistenceStatus = useCallback(async () => {
    if (!adminToken || userRole !== 'superadmin') return;
    try {
      const res = await fetch('/api/admin/persistence-status', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        setPersistenceStatus(await res.json());
      }
    } catch {
      // ignore transient fetch errors
    }
  }, [adminToken, userRole]);

  useEffect(() => {
    if (activeTab === 'hostinger' && userRole === 'superadmin') {
      void loadPersistenceStatus();
    }
  }, [activeTab, userRole, loadPersistenceStatus]);

  useEffect(() => {
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((data) => {
        setAuthStatus({
          loading: false,
          needsSetup: Boolean(data.needsSetup),
          envConfigured: Boolean(data.envConfigured),
        });
      })
      .catch(() => {
        setAuthStatus({ loading: false, needsSetup: false, envConfigured: false });
      });
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!adminToken) return;
    try {
      const headers = { Authorization: `Bearer ${adminToken}` };

      const applyOrdersDrafts = (ordersData: Order[]) => {
        setOrderDrafts((prev) => {
          const next = { ...prev };
          for (const o of ordersData) {
            if (!next[o.id]) {
              const currentIdx = ALL_STATUSES.indexOf(o.status);
              const suggestedStatus =
                currentIdx < ALL_STATUSES.length - 1 ? ALL_STATUSES[currentIdx + 1] : o.status;
              next[o.id] = {
                status: suggestedStatus,
                location: ORDER_STATUS_META[suggestedStatus].defaultLocation,
                note: ORDER_STATUS_META[suggestedStatus].defaultTitle,
                courier: o.courier,
              };
            }
          }
          return next;
        });
      };

      // Single consolidated request (replaces 11 simultaneous requests that can trigger Hostinger LiteSpeed 403 throttling)
      const bootRes = await fetch('/api/admin/bootstrap', { headers });
      if (bootRes.status === 401) {
        onAdminTokenChange(null);
        setUserRole(null);
        return;
      }
      if (bootRes.ok) {
        const boot = (await bootRes.json()) as {
          me?: { role: UserRole; userId?: number; displayName?: string };
          orders?: Order[];
          stats?: StoreStats;
          emisor?: EmisorConfig;
          series?: SunatSeries[];
          ubigeos?: UbigeoEntry[];
          locales?: StoreLocal[];
          guias?: GuiaRemision[];
          notasCredito?: NotaCredito[];
          products?: Product[];
          paymentMethods?: PaymentMethodConfig;
        };
        const resolvedRole: UserRole = boot.me?.role || 'vendedor';
        setUserRole(resolvedRole);
        setCurrentUserId(typeof boot.me?.userId === 'number' ? boot.me.userId : null);
        setUserDisplayName(boot.me?.displayName || resolvedRole);
        if (Array.isArray(boot.orders)) {
          setOrders(boot.orders);
          applyOrdersDrafts(boot.orders);
        }
        if (boot.stats) setStats(boot.stats);
        if (boot.emisor) setEmisor(boot.emisor);
        if (Array.isArray(boot.series)) setSunatSeries(boot.series);
        if (Array.isArray(boot.ubigeos)) setUbigeos(boot.ubigeos);
        if (Array.isArray(boot.locales)) setLocales(boot.locales);
        if (Array.isArray(boot.guias)) setGuias(boot.guias);
        if (Array.isArray(boot.notasCredito)) setNotasCredito(boot.notasCredito);
        if (Array.isArray(boot.products)) setAdminProducts(boot.products);
        if (boot.paymentMethods) setPaymentMethodsConfig(boot.paymentMethods);
        if (resolvedRole !== 'superadmin') {
          setActiveTab((prev) =>
            prev === 'hostinger' || (resolvedRole === 'vendedor' && prev === 'usuarios')
              ? 'pedidos'
              : prev
          );
          setGuiasSubMode((prev) => (prev === 'emisor' ? 'guia' : prev));
        }
        return;
      }

      // Fallback for older PHP bridge deployments (small batches of 3 instead of 11 parallel)
      const meRes = await fetch('/api/admin/me', { headers });
      if (meRes.status === 401) {
        onAdminTokenChange(null);
        setUserRole(null);
        setCurrentUserId(null);
        return;
      }
      let resolvedRole: UserRole = 'vendedor';
      if (meRes.ok) {
        const me = (await meRes.json()) as {
          role: UserRole;
          userId?: number;
          displayName?: string;
        };
        resolvedRole = me.role;
        setUserRole(me.role);
        setCurrentUserId(typeof me.userId === 'number' ? me.userId : null);
        setUserDisplayName(me.displayName || me.role);
      }

      const emisorEndpoint = resolvedRole === 'superadmin' ? '/api/admin/emisor' : '/api/emisor';
      const [ordersRes, statsRes, emisorRes] = await Promise.all([
        fetch('/api/admin/orders', { headers }),
        fetch('/api/admin/stats', { headers }),
        fetch(emisorEndpoint, resolvedRole === 'superadmin' ? { headers } : undefined),
      ]);
      if (ordersRes.status === 401 || statsRes.status === 401) {
        onAdminTokenChange(null);
        setUserRole(null);
        return;
      }
      const ordersData = (await ordersRes.json()) as Order[];
      const statsData = (await statsRes.json()) as StoreStats;
      setOrders(ordersData);
      setStats(statsData);
      applyOrdersDrafts(ordersData);
      if (emisorRes.ok) setEmisor((await emisorRes.json()) as EmisorConfig);

      const [adminProdsRes, pmRes, seriesRes] = await Promise.all([
        fetch('/api/admin/products', { headers }),
        fetch('/api/admin/payment-methods', { headers }),
        fetch('/api/admin/series', { headers }),
      ]);
      if (adminProdsRes.ok) setAdminProducts((await adminProdsRes.json()) as Product[]);
      if (pmRes.ok) setPaymentMethodsConfig((await pmRes.json()) as PaymentMethodConfig);
      if (seriesRes.ok) setSunatSeries((await seriesRes.json()) as SunatSeries[]);

      const [ubigRes, localesRes, guiasRes, ncRes] = await Promise.all([
        fetch('/api/admin/ubigeos', { headers }),
        fetch('/api/admin/locales', { headers }),
        fetch('/api/admin/guias', { headers }),
        fetch('/api/admin/notas-credito', { headers }),
      ]);
      if (ubigRes.ok) setUbigeos((await ubigRes.json()) as UbigeoEntry[]);
      if (localesRes.ok) setLocales((await localesRes.json()) as StoreLocal[]);
      if (guiasRes.ok) setGuias((await guiasRes.json()) as GuiaRemision[]);
      if (ncRes.ok) setNotasCredito((await ncRes.json()) as NotaCredito[]);

      if (resolvedRole !== 'superadmin') {
        setActiveTab((prev) =>
          prev === 'hostinger' || (resolvedRole === 'vendedor' && prev === 'usuarios')
            ? 'pedidos'
            : prev
        );
        setGuiasSubMode((prev) => (prev === 'emisor' ? 'guia' : prev));
      }
    } catch {
      // Keep existing state on transient error
    }
  }, [adminToken, onAdminTokenChange]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const id = window.setInterval(() => {
      setLockoutSeconds((prev) => {
        if (prev <= 1) {
          setAuthError('');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockoutSeconds]);

  const formatCountdown = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSeconds > 0) return;
    setAuthError('');

    if (authStatus.needsSetup) {
      if (passwordInput.trim().length < 6) {
        setAuthError('La clave debe tener al menos 6 caracteres.');
        return;
      }
      if (passwordInput !== confirmPasswordInput) {
        setAuthError('Las contraseñas no coinciden.');
        return;
      }
    }

    setAuthSubmitting(true);
    try {
      const endpoint = authStatus.needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          authStatus.needsSetup
            ? { password: passwordInput }
            : { username: usernameInput.trim(), password: passwordInput }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        const retrySec = Number(data.retryAfterSeconds || 0);
        if (res.status === 429 || retrySec > 0) {
          setLockoutSeconds(Math.max(1, retrySec || 60));
        }
        throw new Error(data.error || 'No se pudo iniciar sesión.');
      }
      setLockoutSeconds(0);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setUsernameInput('');
      setAuthStatus((prev) => ({ ...prev, needsSetup: false }));
      if (data.role) setUserRole(data.role as UserRole);
      if (typeof data.userId === 'number') setCurrentUserId(data.userId);
      else setCurrentUserId(null);
      if (data.displayName) setUserDisplayName(String(data.displayName));
      setActiveTab('pedidos');
      setGuiasSubMode('guia');
      onAdminTokenChange(data.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error de autenticación.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    setUserRole(null);
    setCurrentUserId(null);
    setUserDisplayName('');
    setAdminProducts([]);
    setActiveTab('pedidos');
    setGuiasSubMode('guia');
    onAdminTokenChange(null);
  };

  const handleToggleProductActive = async (p: Product) => {
    if (!adminToken) return;
    setTogglingProductId(p.id);
    setFeedbackMsg('');
    const nextActive = p.active === false;
    try {
      const res = await fetch(`/api/admin/products/${p.id}/toggle-active`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ active: nextActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo cambiar el estado del producto.');
      setFeedbackMsg(
        nextActive
          ? `Producto "${p.name}" reactivado y visible nuevamente en la web.`
          : `Producto "${p.name}" suspendido. Ya no aparece en la tienda web.`
      );
      await loadAdminData();
      onProductsChanged();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al suspender/reactivar producto.');
    } finally {
      setTogglingProductId(null);
    }
  };

  const handleTogglePaymentMethod = async (method: PaymentMethod) => {
    if (!adminToken) return;
    const nextValue = !paymentMethodsConfig[method];
    const nextConfig: PaymentMethodConfig = { ...paymentMethodsConfig, [method]: nextValue };
    setSavingPaymentMethod(method);
    setFeedbackMsg('');
    try {
      const res = await fetch('/api/admin/payment-methods', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(nextConfig),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar la forma de pago.');
      setPaymentMethodsConfig(data as PaymentMethodConfig);
      setFeedbackMsg(
        `${PAYMENT_METHOD_LABELS[method]} ${nextValue ? 'habilitado' : 'deshabilitado'} en la tienda web al instante.`
      );
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al cambiar forma de pago.');
    } finally {
      setSavingPaymentMethod(null);
    }
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setFormName('');
    setFormBrand(emisor?.nombreComercial || emisor?.razonSocial || '');
    setFormCategory('Audio');
    setFormPrice('');
    setFormComparePrice('');
    setFormStock('15');
    setFormUnitCode('NIU');
    setFormUnitsPerPack('1');
    setFormSku('');
    setFormShipping('Envío gratis 24h');
    setFormDescription('');
    setFormVariants('Estándar, Edición Especial');
    setFormSpecs('Garantía directa 12 meses\nEmpaque original sellado');
    setFormImageUrl(STUDIO_PRESETS[0].url);
    setFormFeatured(true);
  };

  const startEditProduct = (p: Product) => {
    const uCode: ProductUnitCode = p.unitCode || 'NIU';
    const uPack = p.unitsPerPack || PRODUCT_UNITS_META[uCode].defaultFactor || 1;
    setEditingProductId(p.id);
    setFormName(p.name);
    setFormBrand(p.brand);
    setFormCategory(p.category);
    setFormPrice(String(p.price));
    setFormComparePrice(p.compareAtPrice ? String(p.compareAtPrice) : '');
    setFormStock(String(p.stock));
    setFormUnitCode(uCode);
    setFormUnitsPerPack(String(uPack));
    setFormSku(p.sku);
    setFormShipping(p.shippingLabel);
    setFormDescription(p.description);
    setFormVariants(p.variants.join(', '));
    setFormSpecs(p.specs.join('\n'));
    setFormImageUrl(p.imageUrl);
    setFormFeatured(p.featured);
    setActiveTab('productos');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken) return;
    setUploadingImage(true);
    setFeedbackMsg('');
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al subir la imagen.');
      setFormImageUrl(data.imageUrl);
      setFeedbackMsg('Fotografía del producto cargada correctamente.');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'No se pudo subir el archivo.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setSavingProduct(true);
    setFeedbackMsg('');

    try {
      const payload = {
        sku: formSku.trim() || undefined,
        name: formName.trim(),
        brand: formBrand.trim() || emisor?.nombreComercial || emisor?.razonSocial || 'Tienda',
        category: formCategory,
        description: formDescription.trim(),
        price: Number(formPrice),
        compareAtPrice: formComparePrice.trim() ? Number(formComparePrice) : null,
        stock: Number(formStock),
        unitCode: formUnitCode,
        unitsPerPack:
          formUnitCode === 'BX'
            ? Math.max(1, Math.floor(Number(formUnitsPerPack || 12)))
            : PRODUCT_UNITS_META[formUnitCode].defaultFactor,
        imageUrl: formImageUrl.trim(),
        shippingLabel: formShipping.trim() || 'Envío gratis 24h',
        variants: formVariants
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        specs: formSpecs
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        featured: formFeatured,
      };

      const url = editingProductId ? `/api/products/${editingProductId}` : '/api/products';
      const method = editingProductId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar el producto.');

      setFeedbackMsg(
        editingProductId
          ? `Producto "${data.name}" actualizado en la tienda.`
          : `Producto "${data.name}" publicado en vivo en el catálogo.`
      );
      resetProductForm();
      onProductsChanged();
      loadAdminData();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al guardar producto.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/products/${p.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error('No se pudo eliminar el producto.');
      setFeedbackMsg(`Producto "${p.name}" eliminado del catálogo.`);
      onProductsChanged();
      loadAdminData();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al eliminar.');
    }
  };

  const handleUpdateOrderStatus = async (orderId: number) => {
    if (!adminToken) return;
    const draft = orderDrafts[orderId];
    if (!draft) return;

    setUpdatingOrderId(orderId);
    setFeedbackMsg('');
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status: draft.status,
          title: draft.note,
          location: draft.location,
          description: `${draft.note} · Actualizado desde el panel de control.`,
          courier: draft.courier,
        }),
      });
      const updated = await res.json();
      if (!res.ok) throw new Error(updated.error || 'No se pudo actualizar el envío.');
      setFeedbackMsg(
        `Envío ${updated.trackingCode} actualizado a "${ORDER_STATUS_META[updated.status as OrderStatus].label}". Notificación push enviada en tiempo real.`
      );
      await loadAdminData();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al actualizar pedido.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleDownloadHostingerSql = async () => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/admin/export-sql', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error('No se pudo generar el respaldo SQL.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'tienda_extension_db_k7m2x9.sql';
      document.body.appendChild(a);
      try {
        a.click();
      } finally {
        a.parentNode?.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setFeedbackMsg(
        'Archivo tienda_extension_db_k7m2x9.sql descargado para importar en tu BD u619026678_db_k7m2x9.'
      );
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al exportar SQL.');
    }
  };

  const handleDownloadBridgeFile = async (filename: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/hostinger-bridge/${encodeURIComponent(filename)}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error(`No se pudo descargar ${filename}.`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      try {
        a.click();
      } finally {
        a.parentNode?.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setFeedbackMsg(`Archivo ${filename} descargado para tu servidor Hostinger (PHP + MySQL).`);
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : `Error al descargar ${filename}.`);
    }
  };

  const handleDownloadHostingerZip = async () => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/admin/hostinger-package.zip', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'No se pudo generar el ZIP para Hostinger.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mercova_hostinger_public_html.zip';
      document.body.appendChild(a);
      try {
        a.click();
      } finally {
        a.parentNode?.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setFeedbackMsg(
        'Paquete mercova_hostinger_public_html.zip descargado. Súbelo y descomprímelo en public_html/ en Hostinger.'
      );
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al descargar paquete ZIP.');
    }
  };

  const handleManualPersistenceSync = async () => {
    if (!adminToken) return;
    setSyncingPersistence(true);
    try {
      const res = await fetch('/api/admin/persistence-sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (data.status) setPersistenceStatus(data.status);
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo sincronizar con MySQL de Hostinger.');
      }
      setFeedbackMsg('Base de datos sincronizada correctamente con MySQL de Hostinger.');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al sincronizar con MySQL.');
    } finally {
      setSyncingPersistence(false);
    }
  };

  const handleDownloadSqliteBackup = async () => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/admin/backup-db', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'No se pudo descargar el respaldo .db.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mercova_backup_${new Date().toISOString().slice(0, 10)}.db`;
      document.body.appendChild(a);
      try {
        a.click();
      } finally {
        a.parentNode?.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setFeedbackMsg('Respaldo completo de la base de datos (.db) descargado correctamente.');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al descargar respaldo .db.');
    }
  };

  const handleToggleVerifyPayment = async (order: Order) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/verify-payment`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ verified: !order.pagoVerificado }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar la verificación.');
      setFeedbackMsg(
        data.pagoVerificado
          ? `Pago verificado para ${order.serie}-${formatSunatCorrelativo(order.correlativo)}.`
          : `Verificación de pago removida.`
      );
      await loadAdminData();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al verificar pago.');
    }
  };

  const handleEmitSunat = async (
    order: Order,
    tipocomp: '01' | '03',
    overrideDoc?: { ruc: string; razonSocial: string }
  ) => {
    if (!adminToken) return;
    setEmittingOrderId(order.id);
    setFeedbackMsg('');
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/emit-sunat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          tipocomp,
          docType: tipocomp === '01' ? '6' : order.docType,
          docNumber: overrideDoc ? overrideDoc.ruc : order.docNumber,
          businessName: overrideDoc ? overrideDoc.razonSocial : order.businessName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo emitir el comprobante SUNAT.');
      const comp = data.comprobante as Order;
      setFacturaDrafts((prev) => ({
        ...prev,
        [order.id]: { open: false, ruc: '', razonSocial: '' },
      }));
      setFeedbackMsg(
        `${SUNAT_COMP_LABELS[comp.tipocomp]} ${comp.serie}-${formatSunatCorrelativo(comp.correlativo)} emitida con XML UBL 2.1.`
      );
      await loadAdminData();
      setModalDoc({ kind: 'venta', doc: comp });
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al emitir comprobante.');
    } finally {
      setEmittingOrderId(null);
    }
  };

  const handleDownloadXml = async (kind: 'venta' | 'guia' | 'nc', id: number, filename: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/xml/${kind}/${id}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'No se pudo descargar el XML.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || `sunat_${kind}_${id}.XML`;
      document.body.appendChild(a);
      try {
        a.click();
      } finally {
        a.parentNode?.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setFeedbackMsg(`XML UBL 2.1 (${filename}) descargado correctamente.`);
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Error al descargar XML.');
    }
  };

  // Auth Gate Screen
  if (!adminToken) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8">
          <div className="w-11 h-11 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center mb-5">
            <KeyRound className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">
            {authStatus.needsSetup
              ? 'Configura tu Panel de Vendedor'
              : 'Acceso al Panel de Control'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            {authStatus.needsSetup
              ? 'Crea tu clave privada de administrador para subir productos, actualizar envíos en vivo y exportar tu base de datos para Hostinger.'
              : 'Ingresa tu clave de administrador para gestionar el catálogo, los pedidos y las notificaciones push.'}
          </p>

          {authStatus.loading ? (
            <div className="mt-6 h-10 bg-slate-100 rounded-xl animate-pulse" />
          ) : (
            <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
              {!authStatus.needsSetup && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Usuario (opcional, solo personal ERP)
                  </label>
                  <input
                    type="text"
                    value={usernameInput}
                    disabled={lockoutSeconds > 0 || authSubmitting}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="Vacío = acceso Superadmin"
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8] disabled:opacity-60"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {authStatus.needsSetup ? 'Nueva clave maestra Superadmin' : 'Clave de acceso'}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  disabled={lockoutSeconds > 0 || authSubmitting}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  autoComplete={authStatus.needsSetup ? 'new-password' : 'current-password'}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8] disabled:opacity-60"
                />
              </div>

              {authStatus.needsSetup && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Confirmar clave
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    disabled={lockoutSeconds > 0 || authSubmitting}
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Repite tu clave"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8] disabled:opacity-60"
                  />
                </div>
              )}

              {(authError || lockoutSeconds > 0) && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl border text-xs font-medium space-y-1 ${
                    lockoutSeconds > 0
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {authError && <p>{authError}</p>}
                  {lockoutSeconds > 0 && (
                    <p className="font-mono font-semibold">
                      Acceso bloqueado por seguridad · Disponible en {formatCountdown(lockoutSeconds)}
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting || lockoutSeconds > 0}
                className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 rounded-xl transition-colors"
              >
                {lockoutSeconds > 0
                  ? `Bloqueado (${formatCountdown(lockoutSeconds)})`
                  : authSubmitting
                    ? 'Verificando...'
                    : authStatus.needsSetup
                      ? 'Guardar clave y abrir panel'
                      : 'Ingresar al panel'}
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-slate-100 flex items-start gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Contraseña cifrada con scrypt en servidor, protección anti fuerza bruta (bloqueo temporal tras 5 intentos fallidos) y sesión en memoria segura.
            </span>
          </div>
        </div>
      </div>
    );
  }

  const menuGroups: Array<{
    group: string;
    items: Array<{
      id: ErpSectionId;
      subMode?: 'guia' | 'nc' | 'emisor';
      label: string;
      badge?: number;
      icon: React.ReactNode;
    }>;
  }> = [
    {
      group: 'Resumen Ejecutivo',
      items: [
        {
          id: 'indicadores',
          label: 'Indicadores y Reportes',
          icon: <BarChart3 className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      group: 'Facturación y Ventas',
      items: [
        {
          id: 'caja',
          label: 'Apertura y Cierre de Caja',
          icon: <Wallet className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'pedidos',
          label: 'Pedidos Web y Ventas',
          badge: orders.length,
          icon: <FileCheck2 className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'pos_proforma',
          label: 'Proforma / Venta Directa',
          icon: <FilePlus2 className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'guias_notas',
          subMode: 'guia',
          label: 'Guías de Remisión (09)',
          badge: guias.length,
          icon: <Truck className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'guias_notas',
          subMode: 'nc',
          label: 'Notas de Crédito (07)',
          badge: notasCredito.length,
          icon: <RotateCcw className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'pagos_recibidos',
          label: 'Pagos Recibidos',
          icon: <HandCoins className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      group: 'Créditos y Cobranza',
      items: [
        {
          id: 'creditos_registro',
          label: 'Registro de Crédito',
          icon: <CreditCard className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'creditos_consulta',
          label: 'Pago y Consulta Créditos',
          icon: <HandCoins className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'creditos_vencimientos',
          label: 'Reporte Vencimientos',
          icon: <CalendarClock className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      group: 'Inventario y Almacén',
      items: [
        {
          id: 'productos',
          label: 'Productos',
          badge: products.length,
          icon: <Package className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'compras',
          label: 'Compras a Proveedor',
          icon: <ShoppingCart className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'stock_general',
          label: 'Stock General',
          icon: <PackagePlus className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'kardex',
          label: 'Kardex de Productos',
          icon: <Archive className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'locales',
          label: 'Locales y Sucursales',
          badge: locales.length,
          icon: <Store className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'traslados',
          label: 'Traslados entre Locales',
          icon: <ArrowRightLeft className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      group: 'Directorio Comercial',
      items: [
        {
          id: 'clientes',
          label: 'Clientes',
          icon: <Users className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'proveedores',
          label: 'Proveedores',
          icon: <Building2 className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'transportistas',
          label: 'Transportistas / Choferes',
          icon: <Truck className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      group: 'Administración',
      items: [
        ...(userRole === 'superadmin' || userRole === 'admin'
          ? [
              {
                id: 'usuarios' as ErpSectionId,
                label: 'Usuarios y Roles',
                icon: <Users className="w-4 h-4 shrink-0" />,
              },
            ]
          : []),
        {
          id: 'formas_pago',
          label: 'Formas de Pago',
          icon: <CreditCard className="w-4 h-4 shrink-0" />,
        },
        ...(userRole === 'superadmin'
          ? [
              {
                id: 'guias_notas' as ErpSectionId,
                subMode: 'emisor' as const,
                label: 'Config. Emisor y QR Yape/Plin',
                icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
              },
            ]
          : []),
        {
          id: 'reclamaciones',
          label: 'Libro de Reclamaciones',
          icon: <BookOpen className="w-4 h-4 shrink-0" />,
        },
        ...(userRole === 'superadmin'
          ? [
              {
                id: 'hostinger' as ErpSectionId,
                label: 'Base de Datos Hostinger',
                icon: <Database className="w-4 h-4 shrink-0" />,
              },
            ]
          : []),
      ],
    },
  ];

  const isSuperAdmin = userRole === 'superadmin';
  const catalogProducts = adminProducts.length > 0 ? adminProducts : products;

  const normalizedQuery = sidebarSearch.trim().toLowerCase();
  const filteredGroups = menuGroups
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (item) =>
          !normalizedQuery ||
          item.label.toLowerCase().includes(normalizedQuery) ||
          g.group.toLowerCase().includes(normalizedQuery)
      ),
    }))
    .filter((g) => g.items.length > 0);

  const selectMenuItem = (id: ErpSectionId, subMode?: 'guia' | 'nc' | 'emisor') => {
    if (subMode === 'emisor' && !isSuperAdmin) {
      return;
    }
    if (id === 'hostinger' && !isSuperAdmin) {
      return;
    }
    if (id === 'usuarios' && userRole !== 'superadmin' && userRole !== 'admin') {
      return;
    }
    setActiveTab(id);
    if (subMode) {
      setGuiasSubMode(subMode);
    }
    setMobileMenuOpen(false);
  };

  const effectiveGuiasSubMode: 'guia' | 'nc' | 'emisor' =
    !isSuperAdmin && guiasSubMode === 'emisor' ? 'guia' : guiasSubMode;

  const activeItemLabel =
    menuGroups
      .flatMap((g) => g.items)
      .find((i) => i.id === activeTab && (!i.subMode || i.subMode === effectiveGuiasSubMode))
      ?.label || 'Panel ERP SUNAT';

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 print:p-0 print:max-w-none">
      {/* Seller Panel Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 print:hidden">
        <div>
          <p className="text-xs font-medium text-[#1D4ED8]">
            Sistema ERP, Inventario y Facturación Electrónica SUNAT
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
            Panel de Control · {activeItemLabel}
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            <span>Menú ERP</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Salir</span>
          </button>
        </div>
      </div>

      <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start print:mt-0 print:block">
        {/* Left Sidebar Menu (Full ERP Options like index.php) */}
        <aside
          className={`lg:col-span-3 xl:col-span-3 bg-slate-900 text-slate-100 rounded-2xl p-4 space-y-4 lg:sticky lg:top-24 print:hidden ${
            mobileMenuOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="px-2 pt-1 pb-3 border-b border-slate-800 flex items-center justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-wide text-white uppercase truncate">
                {emisor?.nombreComercial || emisor?.razonSocial || 'Panel ERP'}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {userDisplayName || (emisor ? `${emisor.ruc}` : 'Panel')}
              </p>
            </div>
            <span
              className={`px-2 py-0.5 text-[10px] font-semibold rounded shrink-0 ${
                isSuperAdmin
                  ? 'bg-[#3B82F6]/25 text-blue-200'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {userRole === 'superadmin'
                ? 'SUPERADMIN'
                : userRole === 'admin'
                  ? 'ADMIN'
                  : 'VENDEDOR'}
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Buscar módulo..."
              aria-label="Buscar en el menú del panel"
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-800/90 text-white placeholder:text-slate-400 border border-slate-700 rounded-xl focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <nav className="space-y-4 max-h-[70vh] overflow-y-auto pr-1" aria-label="Menú del personal">
            {filteredGroups.map((group) => (
              <div key={group.group} className="space-y-1">
                <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.group}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const isActive =
                      activeTab === item.id && (!item.subMode || guiasSubMode === item.subMode);
                    return (
                      <button
                        key={`${item.id}-${item.subMode || 'default'}`}
                        type="button"
                        onClick={() => selectMenuItem(item.id, item.subMode)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors text-left ${
                          isActive
                            ? 'bg-[#1D4ED8] text-white shadow-sm'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {item.icon}
                          <span className="truncate">{item.label}</span>
                        </span>
                        {typeof item.badge === 'number' && (
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-mono rounded ${
                              isActive ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        {/* Main Workspace Content */}
        <div className="lg:col-span-9 xl:col-span-9 min-w-0 space-y-6">

      {/* KPI Summary Row (3-column tabular metrics) */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-7">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <p className="text-xs text-slate-500">Ventas acumuladas</p>
            <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {formatPEN(stats.totalRevenue)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Ticket prom. {formatPEN(stats.averageTicket)}
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <p className="text-xs text-slate-500">Proformas / Facturación SUNAT</p>
            <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {stats.emittedInvoices}{' '}
              <span className="text-sm font-normal text-slate-500">
                emitidas · {stats.pendingProformas} por emitir
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {stats.activeShipments} envíos en curso
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <p className="text-xs text-slate-500">Productos en catálogo</p>
            <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {catalogProducts.filter((p) => p.active !== false).length}
              {catalogProducts.some((p) => p.active === false) && (
                <span className="ml-2 text-xs font-medium text-amber-700">
                  ({catalogProducts.filter((p) => p.active === false).length} susp.)
                </span>
              )}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {stats.lowStockCount} con stock bajo
            </p>
          </div>
        </div>
      )}

      {feedbackMsg && (
        <div
          role="status"
          className="mb-6 px-4 py-3 rounded-xl bg-[#1D4ED8]/8 border border-[#1D4ED8]/20 text-sm text-[#1E3A8A] font-medium flex items-center justify-between gap-4"
        >
          <span>{feedbackMsg}</span>
          <button
            type="button"
            onClick={() => setFeedbackMsg('')}
            className="text-xs underline shrink-0"
          >
            Ocultar
          </button>
        </div>
      )}

      {/* TAB 1: Product Upload & Management */}
      {activeTab === 'productos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Add / Edit Product Form */}
          <form
            onSubmit={handleSaveProduct}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <PackagePlus className="w-4 h-4 text-[#1D4ED8]" />
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  {editingProductId ? 'Editar producto' : 'Subir nuevo producto'}
                </h2>
              </div>
              {editingProductId && (
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="text-xs text-slate-500 hover:text-slate-900 underline"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            {/* Image Upload & Preview */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Fotografía del producto
              </label>
              <div className="flex items-center gap-4">
                <div className="w-24 h-20 rounded-xl overflow-hidden bg-[#F3F1ED] border border-slate-200 shrink-0">
                  <SafeImage src={formImageUrl} alt={formName || 'Vista previa'} className="w-full h-full" />
                </div>
                <div className="flex-1 space-y-2">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-[#FAF9F7] hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImage ? 'Subiendo...' : 'Subir foto (JPG/PNG/WebP)'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageFileUpload}
                      className="hidden"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {STUDIO_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setFormImageUrl(preset.url)}
                        className={`px-2 py-1 text-[11px] rounded border transition-colors ${
                          formImageUrl === preset.url
                            ? 'border-[#1D4ED8] text-[#1D4ED8] bg-[#1D4ED8]/5'
                            : 'border-slate-200 text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre del producto
              </label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Ej. Parlante Portátil Acústico Pro"
                className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Marca</label>
                <input
                  type="text"
                  required
                  value={formBrand}
                  onChange={(e) => setFormBrand(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Categoría</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                >
                  {STORE_CATEGORIES.filter((c) => c !== 'Todos').map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Precio (S/)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  placeholder="299.00"
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Antes (opcional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formComparePrice}
                  onChange={(e) => setFormComparePrice(e.target.value)}
                  placeholder="359.00"
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Stock (unid. base)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={formStock}
                  onChange={(e) => setFormStock(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#FAF9F7] border border-slate-200/80">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Unidad de medida base
                </label>
                <select
                  value={formUnitCode}
                  onChange={(e) => {
                    const nextCode = e.target.value as ProductUnitCode;
                    setFormUnitCode(nextCode);
                    if (nextCode === 'BX') {
                      setFormUnitsPerPack((prev) => (Number(prev) > 1 ? prev : '12'));
                    } else {
                      setFormUnitsPerPack(String(PRODUCT_UNITS_META[nextCode].defaultFactor));
                    }
                  }}
                  aria-label="Unidad de medida del producto"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                >
                  {(Object.keys(PRODUCT_UNITS_META) as ProductUnitCode[]).map((code) => (
                    <option key={code} value={code}>
                      {PRODUCT_UNITS_META[code].label} ({code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {formUnitCode === 'BX' ? 'Cantidad por caja (unidades)' : 'Equivalencia en unidades'}
                </label>
                {formUnitCode === 'BX' ? (
                  <input
                    type="number"
                    min="1"
                    required
                    value={formUnitsPerPack}
                    onChange={(e) => setFormUnitsPerPack(e.target.value)}
                    placeholder="Ej. 24"
                    aria-label="Cantidad de unidades por caja"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#1D4ED8]/40 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                  />
                ) : (
                  <div className="px-3 py-2 text-sm font-mono text-slate-600 bg-slate-100/80 border border-slate-200 rounded-xl">
                    {PRODUCT_UNITS_META[formUnitCode].defaultFactor} unid. por{' '}
                    {PRODUCT_UNITS_META[formUnitCode].shortLabel}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Descripción</label>
              <textarea
                rows={3}
                required
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Describe materiales, beneficios principales y garantía..."
                className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Variantes (separadas por coma)
                </label>
                <input
                  type="text"
                  value={formVariants}
                  onChange={(e) => setFormVariants(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Promesa de envío
                </label>
                <input
                  type="text"
                  value={formShipping}
                  onChange={(e) => setFormShipping(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Especificaciones (una por línea)
              </label>
              <textarea
                rows={2}
                value={formSpecs}
                onChange={(e) => setFormSpecs(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={formFeatured}
                onChange={(e) => setFormFeatured(e.target.checked)}
                className="rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
              />
              <span>Destacar en la portada principal de la tienda</span>
            </label>

            <button
              type="submit"
              disabled={savingProduct}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>
                {savingProduct
                  ? 'Guardando...'
                  : editingProductId
                    ? 'Guardar cambios'
                    : 'Publicar producto en tienda'}
              </span>
            </button>
          </form>

          {/* Right: Inventory Table */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Inventario ({catalogProducts.length})
              </h2>
              <span className="text-xs text-slate-500">Sincronizado en tiempo real</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500 bg-[#FAF9F7]">
                    <th className="py-3 px-5">Producto</th>
                    <th className="py-3 px-4">Precio</th>
                    <th className="py-3 px-4">Stock / Estado</th>
                    <th className="py-3 px-5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {catalogProducts.map((p) => {
                    const isSuspended = p.active === false;
                    return (
                      <tr
                        key={p.id}
                        className={`transition-colors ${
                          isSuspended ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-12 h-10 rounded-lg overflow-hidden bg-[#F3F1ED] shrink-0 ${
                                isSuspended ? 'opacity-60 grayscale' : ''
                              }`}
                            >
                              <SafeImage
                                src={p.imageUrl}
                                alt={p.name}
                                position={p.imagePosition}
                                className="w-full h-full"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="font-semibold text-slate-900 truncate max-w-[190px]">
                                  {p.name}
                                </p>
                                {isSuspended && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-amber-100 text-amber-800 border border-amber-200 rounded shrink-0">
                                    Suspendido
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500">
                                {p.category} · <span className="font-mono">{p.sku}</span> ·{' '}
                                <span className="font-mono text-slate-700">
                                  {PRODUCT_UNITS_META[p.unitCode || 'NIU']?.label || 'Unidades'}
                                  {(p.unitCode === 'BX' || (p.unitsPerPack || 1) > 1) &&
                                    ` (x${p.unitsPerPack || 1})`}
                                </span>
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {formatPEN(p.price)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs font-mono tabular-nums font-medium ${
                              p.stock === 0
                                ? 'text-rose-600'
                                : p.stock <= 5
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {p.stock === 0 ? 'Agotado' : `${p.stock} uds.`}
                          </span>
                          <p
                            className={`text-[10px] font-medium ${
                              isSuspended ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {isSuspended ? 'Oculto en la web' : 'Visible en la web'}
                          </p>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={togglingProductId === p.id}
                              onClick={() => handleToggleProductActive(p)}
                              title={
                                isSuspended
                                  ? 'Reactivar y mostrar en la web'
                                  : 'Suspender y ocultar de la web'
                              }
                              aria-label={isSuspended ? `Reactivar ${p.name}` : `Suspender ${p.name}`}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                                isSuspended
                                  ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                                  : 'text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200'
                              }`}
                            >
                              {isSuspended ? (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Reactivar</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>Suspender</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditProduct(p)}
                              className="p-2 rounded-lg text-slate-600 hover:text-[#1D4ED8] hover:bg-slate-100 transition-colors"
                              aria-label={`Editar ${p.name}`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(p)}
                              className="p-2 rounded-lg text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              aria-label={`Eliminar ${p.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Orders, SUNAT Billing & Real-Time Shipment Dispatch */}
      {activeTab === 'pedidos' && (
        <div className="space-y-5">
          {orders.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
              <p className="text-sm font-medium text-slate-800">Aún no hay pedidos registrados.</p>
            </div>
          ) : (
            orders.map((order) => {
              const draft = orderDrafts[order.id] || {
                status: order.status,
                location: ORDER_STATUS_META[order.status].defaultLocation,
                note: ORDER_STATUS_META[order.status].defaultTitle,
                courier: order.courier,
              };
              const sunatSerieCorr = `${order.serie}-${formatSunatCorrelativo(order.correlativo)}`;
              const fDraft = facturaDrafts[order.id] || {
                open: false,
                ruc: order.docType === '6' ? order.docNumber : '',
                razonSocial: order.docType === '6' ? order.businessName : '',
              };

              return (
                <div
                  key={order.id}
                  className="bg-white border border-slate-200 rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6"
                >
                  <div className="lg:col-span-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900">
                          {order.trackingCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-mono font-bold rounded ${
                            order.tipocomp === '01'
                              ? 'bg-[#1D4ED8]/10 text-[#1D4ED8]'
                              : order.tipocomp === '03'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {order.tipocomp === '10'
                            ? `PROFORMA ${sunatSerieCorr}`
                            : order.tipocomp === '01'
                              ? `FACTURA ${sunatSerieCorr}`
                              : `BOLETA ${sunatSerieCorr}`}
                        </span>
                        {order.estadoSunat === 'convertida' && (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            · Convertida
                          </span>
                        )}
                        {order.estadoSunat === 'anulada' && (
                          <span className="px-2 py-0.5 text-[11px] font-bold bg-rose-100 text-rose-800 rounded">
                            ANULADA (NC)
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenTracking(order.trackingCode)}
                        className="text-xs font-medium text-slate-600 hover:text-[#1D4ED8] underline"
                      >
                        Ver mapa cliente
                      </button>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1">
                      <p className="font-semibold text-slate-900">
                        {order.customerName} · {order.customerPhone}
                      </p>
                      <p className="font-medium text-slate-700">
                        Comprobante solicitado: {SUNAT_RECEIPT_LABELS[order.receiptType]} ({order.receiptType}) ·{' '}
                        <span className="font-mono">
                          {SUNAT_DOC_LABELS[order.docType]} {order.docNumber}
                        </span>
                        {order.businessName && order.businessName !== order.customerName
                          ? ` · ${order.businessName}`
                          : ''}
                      </p>
                      <p>
                        {order.deliveryType === 'LOCAL' ? 'Recojo en tienda: ' : 'Delivery: '}
                        {order.shippingAddress}, {order.shippingDistrict}
                      </p>
                      <p>
                        Pago: <strong className="text-slate-800">{PAYMENT_METHOD_LABELS[order.paymentMethod]}</strong>{' '}
                        ({order.paymentDetails}) ·{' '}
                        <span className="font-mono font-semibold text-slate-900">
                          {formatPEN(order.total)}
                        </span>
                      </p>
                      {(order.operationNumber || order.paymentProofUrl) && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {order.operationNumber && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] font-semibold text-slate-800">
                              Nro. Op.: {order.operationNumber}
                            </span>
                          )}
                          {order.paymentProofUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewProof({
                                  url: order.paymentProofUrl!,
                                  label: `Comprobante ${PAYMENT_METHOD_LABELS[order.paymentMethod]} · ${order.trackingCode}${order.operationNumber ? ` (Op. ${order.operationNumber})` : ''}`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#1D4ED8]/10 hover:bg-[#1D4ED8]/15 text-[#1D4ED8] text-[11px] font-semibold transition-colors"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>Ver foto de comprobante</span>
                            </button>
                          )}
                        </div>
                      )}
                      {order.balanceDueOnDelivery > 0 && (
                        <p className="font-medium text-amber-800">
                          Adelanto: <span className="font-mono">{formatPEN(order.paidUpfront)}</span> ·
                          Cobrar contra entrega:{' '}
                          <span className="font-mono font-semibold">
                            {formatPEN(order.balanceDueOnDelivery)}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="pt-1 flex flex-wrap gap-2">
                      {order.items.map((item, idx) => (
                        <span
                          key={idx}
                          className="text-xs text-slate-600 bg-[#FAF9F7] border border-slate-200/80 rounded-lg px-2.5 py-1"
                        >
                          {item.quantity}x {item.name} ({item.variant})
                        </span>
                      ))}
                    </div>

                    {/* SUNAT Electronic Billing Controls */}
                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleVerifyPayment(order)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors ${
                            order.pagoVerificado
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{order.pagoVerificado ? 'Pago verificado' : 'Verificar pago'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setModalDoc({ kind: 'venta', doc: order })}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 bg-[#FAF9F7] hover:bg-slate-100 border border-slate-200 rounded-lg"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Ver PDF / QR</span>
                        </button>

                        {order.hasXml && (
                          <button
                            type="button"
                            onClick={() => handleDownloadXml('venta', order.id, order.xmlFilename)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#1D4ED8] bg-[#1D4ED8]/8 hover:bg-[#1D4ED8]/15 rounded-lg"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Descargar XML</span>
                          </button>
                        )}

                        {order.estadoSunat !== 'convertida' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPrefillGuiaOrder(order);
                              setGuiasSubMode('guia');
                              setActiveTab('guias_notas');
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Crear Guía (09)</span>
                          </button>
                        )}

                        {(order.tipocomp === '01' || order.tipocomp === '03') &&
                          order.estadoSunat !== 'anulada' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPrefillNcOrder(order);
                                setGuiasSubMode('nc');
                                setActiveTab('guias_notas');
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Nota Crédito (07)</span>
                            </button>
                          )}
                      </div>

                      {order.tipocomp === '10' && order.estadoSunat === 'pendiente' && (
                        <div className="p-3 rounded-xl bg-[#FAF9F7] border border-slate-200/80 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
                              <FileCheck2 className="w-3.5 h-3.5 text-[#1D4ED8]" />
                              <span>Emitir Comprobante Electrónico SUNAT desde Proforma</span>
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={emittingOrderId === order.id}
                                onClick={() => handleEmitSunat(order, '03')}
                                className="px-3 py-1.5 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 rounded-lg transition-colors"
                              >
                                Emitir Boleta (03)
                              </button>
                              <button
                                type="button"
                                disabled={emittingOrderId === order.id}
                                onClick={() => {
                                  if (order.docType === '6' && /^(10|20)\d{9}$/.test(order.docNumber)) {
                                    handleEmitSunat(order, '01');
                                  } else {
                                    setFacturaDrafts((prev) => ({
                                      ...prev,
                                      [order.id]: { ...fDraft, open: !fDraft.open },
                                    }));
                                  }
                                }}
                                className="px-3 py-1.5 text-[11px] font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 rounded-lg transition-colors"
                              >
                                Emitir Factura (01)
                              </button>
                            </div>
                          </div>

                          {fDraft.open && (
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-200">
                              <input
                                type="text"
                                maxLength={11}
                                value={fDraft.ruc}
                                onChange={(e) =>
                                  setFacturaDrafts((prev) => ({
                                    ...prev,
                                    [order.id]: { ...fDraft, ruc: e.target.value },
                                  }))
                                }
                                placeholder="RUC (11 dígitos)"
                                className="sm:col-span-4 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                              />
                              <input
                                type="text"
                                value={fDraft.razonSocial}
                                onChange={(e) =>
                                  setFacturaDrafts((prev) => ({
                                    ...prev,
                                    [order.id]: { ...fDraft, razonSocial: e.target.value },
                                  }))
                                }
                                placeholder="Razón Social"
                                className="sm:col-span-5 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                              />
                              <button
                                type="button"
                                disabled={emittingOrderId === order.id}
                                onClick={() =>
                                  handleEmitSunat(order, '01', {
                                    ruc: fDraft.ruc,
                                    razonSocial: fDraft.razonSocial,
                                  })
                                }
                                className="sm:col-span-3 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
                              >
                                Confirmar Factura
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Live Tracking Update Controls */}
                  <div className="lg:col-span-6 bg-[#FAF9F7] border border-slate-200/80 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                      <Truck className="w-4 h-4 text-[#1D4ED8]" />
                      <span>Actualizar etapa y enviar notificación push al cliente</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Nuevo estado del envío
                        </label>
                        <select
                          value={draft.status}
                          onChange={(e) => {
                            const nextStatus = e.target.value as OrderStatus;
                            setOrderDrafts((prev) => ({
                              ...prev,
                              [order.id]: {
                                ...draft,
                                status: nextStatus,
                                location: ORDER_STATUS_META[nextStatus].defaultLocation,
                                note: ORDER_STATUS_META[nextStatus].defaultTitle,
                              },
                            }));
                          }}
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                        >
                          {ALL_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {ORDER_STATUS_META[st].label} ({ORDER_STATUS_META[st].progress}%)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Ubicación actual
                        </label>
                        <input
                          type="text"
                          value={draft.location}
                          onChange={(e) =>
                            setOrderDrafts((prev) => ({
                              ...prev,
                              [order.id]: { ...draft, location: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Mensaje de actualización (visible en notificación push)
                      </label>
                      <input
                        type="text"
                        value={draft.note}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [order.id]: { ...draft, note: e.target.value },
                          }))
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={updatingOrderId === order.id}
                      onClick={() => handleUpdateOrderStatus(order.id)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 rounded-lg transition-colors"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      <span>
                        {updatingOrderId === order.id
                          ? 'Enviando actualización...'
                          : 'Publicar estado y notificar cliente'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: Guías de Remisión (09), Notas de Crédito (07) & Emisor SUNAT */}
      {activeTab === 'guias_notas' && emisor && (
        <SunatGuiasNotasTab
          adminToken={adminToken}
          emisor={emisor}
          series={sunatSeries}
          ubigeos={ubigeos}
          orders={orders}
          products={catalogProducts}
          guias={guias}
          notasCredito={notasCredito}
          initialSubMode={effectiveGuiasSubMode}
          canEditEmisor={isSuperAdmin}
          prefillGuiaOrder={prefillGuiaOrder}
          prefillNcOrder={prefillNcOrder}
          onRefreshAll={async () => {
            onProductsChanged();
            await loadAdminData();
          }}
          onEmisorUpdated={(updated) => {
            setEmisor(updated);
            onEmisorChanged?.(updated);
          }}
          onOpenModal={(doc) => setModalDoc(doc)}
          onDownloadXml={handleDownloadXml}
          onFeedback={(msg) => setFeedbackMsg(msg)}
        />
      )}

      {/* TAB 4: Hostinger MySQL Persistence + PHP Bridge — Superadmin Only */}
      {activeTab === 'hostinger' && isSuperAdmin && (
        <div className="space-y-6">
          {/* Card: Persistencia Permanente en MySQL (Hostinger Node.js + GitHub Deploy) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Persistencia Permanente en MySQL de Hostinger
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Conserva usuarios, Emisor SUNAT, QR Yape/Plin, locales, series, productos,
                    pedidos, caja y archivos subidos después de cada actualización desde GitHub.
                  </p>
                </div>
              </div>
              <div className="shrink-0">
                {persistenceStatus?.connected ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Conectado a MySQL
                  </span>
                ) : persistenceStatus?.configured ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    MySQL configurado (sin conexión)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                    Modo SQLite local (falta configurar MySQL)
                  </span>
                )}
              </div>
            </div>

            {persistenceStatus?.lastError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                <span className="font-semibold">Error de conexión MySQL:</span>{' '}
                {persistenceStatus.lastError}
              </div>
            )}

            {persistenceStatus?.mirrorError && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <span className="font-semibold">Aviso al reflejar tablas en phpMyAdmin:</span>{' '}
                {persistenceStatus.mirrorError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-5 p-4 rounded-xl bg-[#FAF9F7] border border-slate-200/80 space-y-2.5 text-xs">
                <p className="font-semibold text-slate-900">Estado de respaldo automático</p>
                <div className="flex justify-between text-slate-600">
                  <span>Motor activo:</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {persistenceStatus?.connected ? 'Hostinger MySQL + SQLite' : 'SQLite local'}
                  </span>
                </div>
                {persistenceStatus?.databaseName && (
                  <div className="flex justify-between text-slate-600">
                    <span>Base de datos:</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {persistenceStatus.databaseName}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Última sincronización:</span>
                  <span className="font-medium text-slate-900">
                    {persistenceStatus?.lastSyncAt
                      ? new Date(persistenceStatus.lastSyncAt).toLocaleString('es-PE')
                      : 'Pendiente'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tamaño BD / Archivos:</span>
                  <span className="font-mono text-slate-900">
                    {persistenceStatus?.lastSyncBytes
                      ? `${(persistenceStatus.lastSyncBytes / 1024).toFixed(1)} KB`
                      : '—'}{' '}
                    · {persistenceStatus?.syncedFilesCount ?? 0} archivo(s)
                  </span>
                </div>
                {persistenceStatus?.mirroredCounts && persistenceStatus.connected && (
                  <div className="pt-2 border-t border-slate-200/80 text-[11px] text-slate-600 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">
                        Tablas sincronizadas en phpMyAdmin:
                      </span>
                      <span className="font-mono text-[10px] text-emerald-700 font-semibold">
                        {Object.values(persistenceStatus.mirroredCounts).filter((n) => n > 0).length}/
                        {Object.keys(persistenceStatus.mirroredCounts).length} con datos
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono text-[10px] text-slate-700 max-h-36 overflow-y-auto pr-1">
                      {Object.entries(persistenceStatus.mirroredCounts)
                        .sort(([, a], [, b]) => b - a)
                        .map(([tableName, rowCount]) => (
                          <div key={tableName} className="flex items-center justify-between gap-1">
                            <span className="truncate text-slate-600">{tableName}</span>
                            <span
                              className={
                                rowCount > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'
                              }
                            >
                              {rowCount}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleManualPersistenceSync}
                    disabled={syncingPersistence}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${syncingPersistence ? 'animate-spin' : ''}`} />
                    <span>
                      {syncingPersistence ? 'Sincronizando...' : 'Sincronizar con MySQL ahora'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSqliteBackup}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descargar respaldo .db</span>
                  </button>
                </div>
              </div>

              <div className="md:col-span-7 p-4 rounded-xl bg-slate-900 text-slate-100 space-y-2.5">
                <p className="text-xs font-semibold text-white">
                  Variables requeridas en Hostinger hPanel → Node.js → Environment Variables
                </p>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Agrega estas 5 variables una sola vez en el panel de tu app Node.js en Hostinger y
                  reinicia el despliegue. Al arrancar, el servidor creará sus tablas de respaldo y
                  conservará todos los datos y archivos QR/logos/PDFs en cada actualización futura.
                </p>
                <div className="font-mono text-[11px] bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-1 text-emerald-300 overflow-x-auto">
                  <div>DB_HOST=127.0.0.1 <span className="text-slate-500"># o el host MySQL de Hostinger</span></div>
                  <div>DB_PORT=3306</div>
                  <div>DB_NAME=u619026678_db_k7m2x9 <span className="text-slate-500"># tu BD en Hostinger</span></div>
                  <div>DB_USER=tu_usuario_mysql</div>
                  <div>DB_PASSWORD=tu_clave_mysql</div>
                </div>
              </div>
            </div>
          </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-7 space-y-5">
            <div className="flex items-center gap-2.5 text-[#1D4ED8]">
              <Database className="w-5 h-5" />
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Conector PHP + MySQL para tu ERP SUNAT (u619026678_db_k7m2x9)
              </h2>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Esta tienda está mapeada columna por columna con tu base de datos{' '}
              <span className="font-mono font-semibold text-slate-800">u619026678_db_k7m2x9</span>{' '}
              en Hostinger. Los productos que ya creaste en tu ERP aparecen en la web, y cada compra
              online se guarda automáticamente en <span className="font-mono">cliente</span>,{' '}
              <span className="font-mono">venta</span> (como proforma lista para emitir Boleta 03 o
              Factura 01), <span className="font-mono">detalle</span> (con IGV 18%) y{' '}
              <span className="font-mono">venta_formas_pago</span>, descontando stock real.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-[#FAF9F7] border border-slate-200/80">
                <p className="text-xs font-semibold text-slate-900">Tablas de tu ERP conectadas</p>
                <ul className="mt-2 space-y-1 text-xs font-mono text-slate-600">
                  <li>producto (codigo, precio, stock_actual)</li>
                  <li>locales & stock_local (tiendas / recojo)</li>
                  <li>cliente (tipodoc 1/6, nrodoc, razon_social)</li>
                  <li>venta (es_proforma=1, tipo_destino, monto_pendiente)</li>
                  <li>detalle (valor_unitario, igv 18%, total)</li>
                  <li>venta_formas_pago (adelanto o pago total)</li>
                </ul>
              </div>
              <div className="p-4 rounded-xl bg-[#FAF9F7] border border-slate-200/80">
                <p className="text-xs font-semibold text-slate-900">
                  Subir por ZIP directo a Hostinger (sin Node.js)
                </p>
                <ol className="mt-2 space-y-1.5 text-xs text-slate-600 list-decimal list-inside">
                  <li>Descarga el <span className="font-semibold text-slate-900">ZIP listo para public_html</span>.</li>
                  <li>En Hostinger hPanel → Administrador de archivos → entra a <span className="font-mono">public_html/</span> y descomprime el ZIP.</li>
                  <li>Edita <span className="font-mono">config_tienda.php</span> y coloca tu clave de MySQL.</li>
                  <li>En phpMyAdmin importa el SQL en <span className="font-mono">u619026678_db_k7m2x9</span>.</li>
                </ol>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleDownloadHostingerZip}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Descargar ZIP listo para public_html</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadBridgeFile('api.php')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Descargar api.php (PDO MySQL)</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadBridgeFile('config_tienda.php')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-[#FAF9F7] hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>config_tienda.php</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadBridgeFile('tienda_extension.sql')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-[#FAF9F7] hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>tienda_extension.sql</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadBridgeFile('.htaccess')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-[#FAF9F7] hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>.htaccess</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadBridgeFile('crear_base_datos_completa.sql')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>SQL crear BD completa</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadHostingerSql}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-[#FAF9F7] hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>SQL con productos actuales</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-slate-900 text-slate-100 rounded-2xl p-6 font-mono text-xs overflow-x-auto">
            <p className="text-slate-400 mb-3">Mapeo exacto en u619026678_db_k7m2x9</p>
            <pre className="leading-relaxed text-slate-200 whitespace-pre-wrap">{`-- 1. Catálogo compartido (tabla existente)
SELECT codigo, codigointerno, nombre,
  precio, stock_actual, categoria, imagen
FROM producto WHERE estado = 1;

-- 2. Pedido Web guardado en tu ERP (venta)
INSERT INTO venta (
  idemisor, fecha_emision, codmoneda,
  op_gravadas, igv, total, codcliente,
  forma_pago, monto_pendiente,
  estado_sunat, es_proforma, tipo_destino,
  entrega_tipo, entrega_local_id, entrega_detalle
) VALUES (
  1, CURDATE(), 'PEN',
  :op_gravadas, :igv, :total, :codcliente,
  :forma_pago, :saldo_contra_entrega,
  'pendiente', 1, :boleta_03_o_factura_01,
  :DELIVERY_o_LOCAL, :local_id, :direccion
);

-- 3. Seguimiento web (sin alterar tabla venta)
CREATE TABLE IF NOT EXISTS tienda_tracking (
  id INT AUTO_INCREMENT PRIMARY KEY,
  venta_id INT NOT NULL UNIQUE,
  tracking_code VARCHAR(40) NOT NULL UNIQUE,
  status VARCHAR(30) DEFAULT 'confirmado'
);`}</pre>
          </div>
        </div>
        </div>
      )}

      {activeTab === 'reclamaciones' && (
        <ReclamacionesAdminTab
          adminToken={adminToken}
          onFeedback={(msg) => setFeedbackMsg(msg)}
        />
      )}

      {/* TAB: Formas de Pago habilitadas en la web */}
      {activeTab === 'formas_pago' && (
        <div className="max-w-3xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#1D4ED8]" />
              <span>Formas de pago habilitadas en la tienda web</span>
            </h2>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">
              Activa o desactiva qué métodos pueden elegir los clientes al comprar. Los cambios se
              aplican al instante en el carrito, en el checkout y en la validación de pedidos del
              servidor (debe quedar al menos una forma activa).
            </p>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
            {(
              [
                {
                  id: 'visa' as PaymentMethod,
                  title: 'Visa (Débito / Crédito)',
                  desc: 'Pago con tarjeta Visa en 1 pago o cuotas desde el checkout.',
                  accent: 'text-[#1A1F71]',
                },
                {
                  id: 'yape' as PaymentMethod,
                  title: 'Yape (QR / Número)',
                  desc: 'Solicita al cliente el número de operación obligatorio y foto opcional del comprobante.',
                  accent: 'text-[#742284]',
                },
                {
                  id: 'plin' as PaymentMethod,
                  title: 'Plin (QR / Número)',
                  desc: 'Solicita al cliente el número de operación obligatorio y foto opcional del comprobante.',
                  accent: 'text-[#00A3A1]',
                },
                {
                  id: 'contra_entrega' as PaymentMethod,
                  title: 'Efectivo (Contra entrega)',
                  desc: 'Permite pagar al recibir el pedido y habilita la opción de adelanto + saldo contra entrega.',
                  accent: 'text-emerald-700',
                },
                {
                  id: 'credito' as PaymentMethod,
                  title: 'Crédito (Mastercard / Amex)',
                  desc: 'Pago con tarjetas de crédito Mastercard o American Express en cuotas.',
                  accent: 'text-slate-900',
                },
              ] as const
            ).map((pm) => {
              const enabled = paymentMethodsConfig[pm.id];
              const isSaving = savingPaymentMethod === pm.id;
              return (
                <div
                  key={pm.id}
                  className="p-4 sm:p-5 flex items-center justify-between gap-4 bg-white hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className={`font-display text-sm font-bold ${pm.accent}`}>{pm.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{pm.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    disabled={isSaving}
                    onClick={() => handleTogglePaymentMethod(pm.id)}
                    className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      enabled
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {isSaving
                      ? 'Guardando...'
                      : enabled
                        ? 'Activa en la web'
                        : 'Desactivada'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'indicadores' && (
        <AnalyticsDashboardTab
          adminToken={adminToken}
          onNavigate={(section) => selectMenuItem(section)}
        />
      )}

      {activeTab === 'caja' && (
        <CashRegisterTab
          adminToken={adminToken}
          locales={locales}
          emisor={emisor}
          onFeedback={(msg) => setFeedbackMsg(msg)}
        />
      )}

      {/* ERP Operational Modules (Proforma POS, Pagos, Créditos, Compras, Stock, Kardex, Locales, Traslados, Directorio, Usuarios) */}
      {activeTab !== 'indicadores' &&
        activeTab !== 'caja' &&
        activeTab !== 'productos' &&
        activeTab !== 'pedidos' &&
        activeTab !== 'guias_notas' &&
        activeTab !== 'reclamaciones' &&
        activeTab !== 'formas_pago' &&
        activeTab !== 'hostinger' && (
          <ErpModulesTabs
            section={activeTab}
            adminToken={adminToken}
            currentUserRole={userRole || 'vendedor'}
            currentUserId={currentUserId}
            products={catalogProducts}
            orders={orders}
            locales={locales}
            emisor={emisor}
            onRefreshAll={async () => {
              onProductsChanged();
              await loadAdminData();
            }}
            onOpenDocModal={(doc) => setModalDoc(doc)}
            onFeedback={(msg) => setFeedbackMsg(msg)}
          />
        )}
        </div>
      </div>

      {emisor && (
        <SunatDocumentModal
          isOpen={Boolean(modalDoc)}
          onClose={() => setModalDoc(null)}
          emisor={emisor}
          documentData={modalDoc}
          onDownloadXml={handleDownloadXml}
        />
      )}

      {previewProof && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa de comprobante de pago"
          onClick={() => setPreviewProof(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-[#FAF9F7]">
              <p className="text-xs font-semibold text-slate-900 truncate">{previewProof.label}</p>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                aria-label="Cerrar vista previa"
                className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center">
              <img
                src={previewProof.url}
                alt={previewProof.label}
                className="max-h-[70vh] w-auto rounded-xl object-contain bg-white border border-slate-200"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
