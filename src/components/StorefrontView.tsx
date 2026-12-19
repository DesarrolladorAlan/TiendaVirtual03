import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Truck,
} from 'lucide-react';
import {
  formatPEN,
  ORDER_STATUS_META,
  STORE_CATEGORIES,
  type OrderStatus,
  type Product,
} from '../types';
import { SafeImage } from './SafeImage';

interface RecentOrderSummary {
  trackingCode: string;
  status: OrderStatus;
  district: string;
  total: number;
  createdAt: string;
}

interface StorefrontViewProps {
  products: Product[];
  loading: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategory: string;
  onCategoryChange: (cat: string) => void;
  sortBy: string;
  onSortChange: (sort: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onTrackOrder: (code: string) => void;
  recentOrders: RecentOrderSummary[];
  unreadNotifications: number;
  pushEnabled: boolean;
  onOpenNotifications: () => void;
  onEnablePush: () => void;
  brandName?: string;
}

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  products,
  loading,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  sortBy,
  onSortChange,
  onSelectProduct,
  onQuickAdd,
  onTrackOrder,
  recentOrders,
  unreadNotifications,
  pushEnabled,
  onOpenNotifications,
  onEnablePush,
  brandName = '',
}) => {
  const [quickTrackInput, setQuickTrackInput] = useState('');

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickTrackInput.trim()) {
      onTrackOrder(quickTrackInput.trim());
    }
  };

  return (
    <div className="w-full">
      {/* SECTION 1: Editorial Storefront Hero (2-column stretched split) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-14 lg:pt-12 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between bg-white border border-slate-200/80 rounded-2xl p-7 sm:p-9">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#1D4ED8] mb-4">
                Envío asegurado 24h · Pago con Visa, Yape y Plin
              </p>
              <h1 className="font-display text-[clamp(2.15rem,3.6vw,3.25rem)] font-semibold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance]">
                Compra directa con entrega en tiempo real
              </h1>
              <p className="mt-4 text-[15px] leading-relaxed text-slate-600 max-w-md">
                Tecnología, hogar y diseño seleccionados con garantía oficial, pago instantáneo y
                rastreo GPS paso a paso hasta tu puerta.
              </p>

              {/* Direct storefront search */}
              <div className="mt-7">
                <label htmlFor="store-search" className="sr-only">
                  Buscar productos
                </label>
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    id="store-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Buscar audífonos, cafetera, reloj, teclado..."
                    className="w-full pl-10 pr-4 py-3 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
                  />
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <a
                  href="#catalogo"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Ver catálogo
                  <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={pushEnabled ? onOpenNotifications : onEnablePush}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-[#FAF9F7] hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  {pushEnabled ? (
                    <BellRing className="w-4 h-4 text-[#1D4ED8]" />
                  ) : (
                    <Bell className="w-4 h-4 text-slate-500" />
                  )}
                  <span>
                    {pushEnabled
                      ? `Alertas activas${unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}`
                      : 'Activar alertas push'}
                  </span>
                </button>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>Envío gratis desde S/ 250</span>
              <span aria-hidden="true">·</span>
              <span>Cuotas sin interés</span>
              <span aria-hidden="true">·</span>
              <span>Garantía directa</span>
            </div>
          </div>

          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-[#ECEAE4] min-h-[300px] lg:min-h-[440px]">
            <SafeImage
              src="/src/assets/images/hero_modern_commerce_1797557708516.jpg"
              alt={`Selección destacada de ${brandName || 'la tienda'}`}
              className="w-full h-full lg:h-full"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent flex flex-col justify-end p-7 sm:p-9">
              <p className="text-xs font-medium text-white/80 tracking-wide">
                Colección destacada 2026
              </p>
              <div className="mt-1 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white leading-tight max-w-md [text-wrap:balance]">
                  Diseño funcional para tu estudio y rutina diaria
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    onCategoryChange('Todos');
                    onSearchChange('');
                    onSortChange('featured');
                    const catalogEl = document.getElementById('catalogo');
                    catalogEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explorar piezas
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Featured Product Catalog */}
      <section
        id="catalogo"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-200/70 scroll-mt-20"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
              Catálogo disponible
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {products.length}{' '}
              {products.length === 1 ? 'producto listo para despacho' : 'productos listos para despacho'}
              {selectedCategory !== 'Todos' ? ` · ${selectedCategory}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-auto">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <label htmlFor="catalog-sort" className="sr-only">
                Ordenar productos
              </label>
              <select
                id="catalog-sort"
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value)}
                className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="featured">Destacados</option>
                <option value="newest">Más recientes</option>
                <option value="price_asc">Precio: menor a mayor</option>
                <option value="price_desc">Precio: mayor a menor</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              aria-label="Abrir centro de notificaciones"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Alertas</span>
              {unreadNotifications > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-semibold text-[#1D4ED8]">
                  ({unreadNotifications})
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Interactive Category Filter Segmented Control */}
        <div
          id="categorias"
          className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-8"
          role="tablist"
          aria-label="Filtrar por categoría"
        >
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/60 rounded-xl">
            {STORE_CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onCategoryChange(category)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Grid (3 columns desktop, uniform 4:3 cards) */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-200/70" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-24 bg-slate-200 rounded" />
                  <div className="h-5 w-3/4 bg-slate-200 rounded" />
                  <div className="h-4 w-1/3 bg-slate-200 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
            <p className="font-display text-lg font-semibold text-slate-900">
              No encontramos productos para esa búsqueda
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Prueba con otro término o selecciona todas las categorías.
            </p>
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onCategoryChange('Todos');
              }}
              className="mt-5 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
            >
              Mostrar todo el catálogo
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {products.map((product) => {
              const outOfStock = product.stock <= 0;
              return (
                <article
                  key={product.id}
                  className="group bg-white border border-slate-200/80 rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300"
                >
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="block w-full aspect-[4/3] bg-[#F3F1ED] overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                  >
                    <SafeImage
                      src={product.imageUrl}
                      alt={product.name}
                      position={product.imagePosition}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </button>

                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate">
                          {product.brand} · {product.category}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-600 shrink-0">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {product.rating.toFixed(1)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="mt-1.5 text-left block w-full"
                      >
                        <h3 className="font-display text-base font-semibold text-slate-900 group-hover:text-[#1D4ED8] transition-colors line-clamp-1">
                          {product.name}
                        </h3>
                      </button>

                      <p className="mt-1 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                        {product.description}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-end justify-between gap-3">
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono tabular-nums text-base font-semibold text-slate-900">
                            {formatPEN(product.price)}
                          </span>
                          {product.compareAtPrice && product.compareAtPrice > product.price && (
                            <span className="font-mono tabular-nums text-xs text-slate-400 line-through">
                              {formatPEN(product.compareAtPrice)}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {outOfStock
                            ? 'Agotado temporalmente'
                            : `${product.shippingLabel} · ${product.stock} disp.`}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => onQuickAdd(product)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-[#1D4ED8] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{outOfStock ? 'Sin stock' : 'Agregar'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 3: Real-Time Tracking Lookup & Payment Trust Band */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-slate-200/70">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-2xl p-7 sm:p-9 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-[#1D4ED8]">
                <Truck className="w-4 h-4" />
                <span>Seguimiento de envíos en vivo</span>
              </div>
              <h2 className="mt-2 font-display text-2xl font-semibold text-slate-900 tracking-tight [text-wrap:balance]">
                Rastrea tu pedido en cada punto del recorrido
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-xl">
                Cada vez que el vendedor actualiza el estado en el panel de control, tu mapa y
                línea de tiempo se actualizan al instante con notificaciones push.
              </p>

              <form onSubmit={handleTrackSubmit} className="mt-6 flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={quickTrackInput}
                  onChange={(e) => setQuickTrackInput(e.target.value)}
                  placeholder="Ingresa tu código (ej. MRV-2026-1042)"
                  className="flex-1 px-4 py-2.5 text-sm font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Rastrear ahora
                </button>
              </form>
            </div>

            {recentOrders.length > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-100">
                <p className="text-xs text-slate-500 mb-2.5">
                  Pedidos recientes disponibles para probar el rastreo en vivo:
                </p>
                <div className="flex flex-wrap gap-2">
                  {recentOrders.slice(0, 3).map((ro) => (
                    <button
                      key={ro.trackingCode}
                      type="button"
                      onClick={() => onTrackOrder(ro.trackingCode)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 text-xs bg-[#FAF9F7] hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span className="font-mono font-semibold text-slate-900">
                        {ro.trackingCode}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span>{ORDER_STATUS_META[ro.status]?.shortLabel || ro.status}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-2xl p-7 sm:p-9 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Pasarela de pagos integrada</p>
              <h3 className="mt-2 font-display text-xl font-semibold text-slate-900">
                Paga con tu método preferido
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Paga el total en línea, paga en efectivo contra entrega al recibir o combina un
                adelanto con saldo pendiente en la puerta.
              </p>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-slate-200/70">
                  <p className="font-display text-sm font-bold text-[#1A1F71]">VISA</p>
                  <p className="mt-0.5 text-xs text-slate-500">Débito y crédito</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-slate-200/70">
                  <p className="font-display text-sm font-bold text-[#742284]">Yape</p>
                  <p className="mt-0.5 text-xs text-slate-500">QR al instante</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-slate-200/70">
                  <p className="font-display text-sm font-bold text-[#00A3A1]">Plin</p>
                  <p className="mt-0.5 text-xs text-slate-500">Inmediato</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-slate-200/70">
                  <p className="font-display text-sm font-bold text-slate-900">Crédito</p>
                  <p className="mt-0.5 text-xs text-slate-500">Cuotas sin interés</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-slate-200/70">
                  <p className="font-display text-sm font-bold text-emerald-700">Efectivo</p>
                  <p className="mt-0.5 text-xs text-slate-500">Contra entrega</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-slate-200/70">
                  <p className="font-display text-sm font-bold text-[#1D4ED8]">Pago mixto</p>
                  <p className="mt-0.5 text-xs text-slate-500">Adelanto + saldo</p>
                </div>
              </div>
            </div>

            <p className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500">
              Protección al comprador · Boleta o factura electrónica inmediata
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
