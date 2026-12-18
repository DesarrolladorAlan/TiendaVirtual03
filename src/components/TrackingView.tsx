import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  Clock,
  MapPin,
  Package,
  Search,
  Truck,
  Wifi,
} from 'lucide-react';
import {
  formatPEN,
  formatSunatCorrelativo,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  SUNAT_COMP_LABELS,
  SUNAT_DOC_LABELS,
  SUNAT_RECEIPT_LABELS,
  type EmisorConfig,
  type Order,
  type OrderStatus,
} from '../types';
import { SafeImage } from './SafeImage';
import { SunatDocumentModal } from './SunatDocumentModal';

interface RecentOrderSummary {
  trackingCode: string;
  status: OrderStatus;
  district: string;
  total: number;
  createdAt: string;
}

interface TrackingViewProps {
  activeOrder: Order | null;
  onOrderLoaded: (order: Order) => void;
  recentOrders: RecentOrderSummary[];
  wsConnected: boolean;
  pushEnabled: boolean;
  onEnablePush: () => void;
  onOpenSellerPanel: () => void;
}

const ORDERED_STAGES: OrderStatus[] = [
  'confirmado',
  'preparando',
  'en_transito',
  'en_reparto',
  'entregado',
];

function computeRoutePoint(progress: number): { x: number; y: number } {
  // Quadratic Bezier interpolation across the SVG delivery corridor
  const t = Math.max(0, Math.min(1, progress / 100));
  const p0 = { x: 64, y: 155 };
  const p1 = { x: 270, y: 32 };
  const p2 = { x: 536, y: 120 };
  const inv = 1 - t;
  return {
    x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
    y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y,
  };
}

export const TrackingView: React.FC<TrackingViewProps> = ({
  activeOrder,
  onOrderLoaded,
  recentOrders,
  wsConnected,
  pushEnabled,
  onEnablePush,
  onOpenSellerPanel,
}) => {
  const [searchCode, setSearchCode] = useState(activeOrder?.trackingCode || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [emisor, setEmisor] = useState<EmisorConfig | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  useEffect(() => {
    fetch('/api/emisor')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setEmisor(data as EmisorConfig);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (activeOrder?.trackingCode) {
      setSearchCode(activeOrder.trackingCode);
    }
  }, [activeOrder?.trackingCode]);

  const fetchOrder = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se encontró el pedido.');
      }
      onOrderLoaded(data as Order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al consultar seguimiento.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchOrder(searchCode);
  };

  const currentStageIndex = activeOrder
    ? ORDERED_STAGES.indexOf(activeOrder.status)
    : -1;
  const latestEvent = activeOrder?.trackingEvents[activeOrder.trackingEvents.length - 1];
  const progressPct = latestEvent?.progressPercent ?? (activeOrder ? ORDER_STATUS_META[activeOrder.status].progress : 0);
  const courierPoint = computeRoutePoint(progressPct);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header + Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <Wifi className={`w-3.5 h-3.5 ${wsConnected ? 'text-emerald-600' : 'text-amber-600'}`} />
              {wsConnected
                ? 'Canal en tiempo real conectado'
                : 'Sincronización automática activa'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Actualizaciones push instantáneas</span>
          </div>
          <h1 className="mt-2 font-display text-3xl font-semibold text-slate-900 tracking-tight">
            Seguimiento de envío en tiempo real
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchCode}
                onChange={(e) => setSearchCode(e.target.value)}
                placeholder="Código (ej. MRV-2026-1042)"
                className="w-60 sm:w-64 pl-9 pr-3 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              {loading ? 'Buscando...' : 'Consultar'}
            </button>
          </form>

          <button
            type="button"
            onClick={onEnablePush}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            {pushEnabled ? (
              <BellRing className="w-4 h-4 text-[#1D4ED8]" />
            ) : (
              <Bell className="w-4 h-4 text-slate-500" />
            )}
            <span>{pushEnabled ? 'Notificaciones push activas' : 'Activar notificaciones push'}</span>
          </button>
        </div>
      </div>

      {/* Quick Recent Orders Bar */}
      {recentOrders.length > 0 && (
        <div className="py-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Pedidos activos:</span>
          {recentOrders.map((ro) => {
            const isSelected = activeOrder?.trackingCode === ro.trackingCode;
            return (
              <button
                key={ro.trackingCode}
                type="button"
                onClick={() => fetchOrder(ro.trackingCode)}
                className={`px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'border-[#1D4ED8] bg-[#1D4ED8]/5 text-[#1D4ED8] font-semibold'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <span className="font-mono">{ro.trackingCode}</span>
                <span className="mx-1.5 text-slate-300">·</span>
                <span>{ORDER_STATUS_META[ro.status]?.shortLabel}</span>
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {!activeOrder ? (
        <div className="mt-8 bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <Truck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Ingresa tu código de seguimiento
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
            Selecciona uno de los pedidos recientes arriba o realiza una compra desde el catálogo
            para ver el rastreo GPS en vivo.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Live Map + Progress + Timeline */}
          <div className="lg:col-span-8 space-y-6">
            {/* Status Header & Interactive Live Route Map */}
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-6 sm:p-7 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 font-mono">
                    Pedido {activeOrder.trackingCode} · {activeOrder.courier}
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-semibold text-slate-900">
                    {ORDER_STATUS_META[activeOrder.status].label}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {latestEvent?.title || 'En proceso de entrega'} —{' '}
                    <span className="font-medium text-slate-800">{latestEvent?.location}</span>
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-slate-500">Entrega estimada</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900">
                    {activeOrder.estimatedDelivery}
                  </p>
                  <p className="mt-1 font-mono tabular-nums text-xs font-semibold text-[#1D4ED8]">
                    {progressPct}% completado
                  </p>
                </div>
              </div>

              {/* Clean Architectural SVG Live Route Corridor */}
              <div className="p-6 bg-[#FAF9F7] border-b border-slate-100">
                <svg
                  viewBox="0 0 600 210"
                  className="w-full h-auto rounded-xl bg-white border border-slate-200/80"
                  role="img"
                  aria-label={`Mapa de ruta de envío al ${progressPct}% hacia ${activeOrder.shippingDistrict}`}
                >
                  {/* Subtle city map grid lines */}
                  <defs>
                    <pattern id="cityGrid" width="30" height="30" patternUnits="userSpaceOnUse">
                      <path
                        d="M 30 0 L 0 0 0 30"
                        fill="none"
                        stroke="#F1F5F9"
                        strokeWidth="1"
                      />
                    </pattern>
                  </defs>
                  <rect width="600" height="210" fill="url(#cityGrid)" />

                  {/* Subtle road blocks */}
                  <path
                    d="M 20 85 L 580 65 M 140 15 L 185 195 M 370 15 L 340 195 M 470 18 L 510 195"
                    stroke="#E2E8F0"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                    fill="none"
                  />

                  {/* Planned route path */}
                  <path
                    d="M 64 155 Q 270 32 536 120"
                    fill="none"
                    stroke="#CBD5E1"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />

                  {/* Active completed path */}
                  <path
                    d="M 64 155 Q 270 32 536 120"
                    fill="none"
                    stroke="#1D4ED8"
                    strokeWidth="4"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={`${progressPct} 100`}
                  />

                  {/* Origin pin */}
                  <circle cx="64" cy="155" r="7" fill="#0F172A" />
                  <circle cx="64" cy="155" r="3" fill="#FFFFFF" />
                  <text x="64" y="182" textAnchor="middle" className="fill-slate-600 text-[10px] font-medium">
                    Almacén Central
                  </text>

                  {/* Hub checkpoint */}
                  <circle
                    cx="290"
                    cy="89"
                    r="5.5"
                    fill={progressPct >= 50 ? '#1D4ED8' : '#CBD5E1'}
                  />
                  <text x="290" y="72" textAnchor="middle" className="fill-slate-500 text-[10px]">
                    Hub Express
                  </text>

                  {/* Destination pin */}
                  <circle
                    cx="536"
                    cy="120"
                    r="8"
                    fill={progressPct >= 100 ? '#059669' : '#FFFFFF'}
                    stroke={progressPct >= 100 ? '#059669' : '#1D4ED8'}
                    strokeWidth="3"
                  />
                  <text x="536" y="148" textAnchor="middle" className="fill-slate-800 text-[10px] font-semibold">
                    {activeOrder.shippingDistrict.slice(0, 20)}
                  </text>

                  {/* Moving Courier GPS Marker */}
                  <g transform={`translate(${courierPoint.x}, ${courierPoint.y})`}>
                    <circle r="15" fill="#1D4ED8" fillOpacity="0.16" />
                    <circle r="9" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="2.5" />
                  </g>
                </svg>

                {/* 5-Stage Progress Stepper */}
                <div className="mt-6 grid grid-cols-5 gap-2">
                  {ORDERED_STAGES.map((stage, idx) => {
                    const completed = idx <= currentStageIndex;
                    const isCurrent = idx === currentStageIndex;
                    return (
                      <div key={stage} className="flex flex-col items-start">
                        <div className="w-full flex items-center gap-1.5 mb-2">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 ${
                              completed
                                ? 'bg-[#1D4ED8] text-white'
                                : 'bg-slate-200 text-slate-500'
                            }`}
                          >
                            {completed ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                          </div>
                          {idx < ORDERED_STAGES.length - 1 && (
                            <div
                              className={`h-0.5 flex-1 ${
                                idx < currentStageIndex ? 'bg-[#1D4ED8]' : 'bg-slate-200'
                              }`}
                            />
                          )}
                        </div>
                        <span
                          className={`text-[11px] leading-tight ${
                            isCurrent
                              ? 'font-semibold text-[#1D4ED8]'
                              : completed
                                ? 'font-medium text-slate-800'
                                : 'text-slate-400'
                          }`}
                        >
                          {ORDER_STATUS_META[stage].shortLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Chronological Event Timeline */}
              <div className="p-6 sm:p-7">
                <div className="flex items-center justify-between mb-5">
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Historial de movimientos en tiempo real
                  </h3>
                  <button
                    type="button"
                    onClick={onOpenSellerPanel}
                    className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                  >
                    Actualizar desde Panel Vendedor →
                  </button>
                </div>

                <ol className="space-y-5">
                  {[...activeOrder.trackingEvents].reverse().map((ev, index) => (
                    <li key={ev.id} className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-3 h-3 rounded-full mt-1.5 shrink-0 ${
                            index === 0 ? 'bg-[#1D4ED8]' : 'bg-slate-300'
                          }`}
                        />
                        {index < activeOrder.trackingEvents.length - 1 && (
                          <div className="w-px flex-1 bg-slate-200 mt-1.5" />
                        )}
                      </div>
                      <div className="pb-1 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p
                            className={`text-sm font-semibold ${
                              index === 0 ? 'text-slate-900' : 'text-slate-700'
                            }`}
                          >
                            {ev.title}
                          </p>
                          <span className="font-mono tabular-nums text-xs text-slate-400 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {ev.timestamp}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">{ev.description}</p>
                        <p className="mt-1 text-xs text-slate-500 inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {ev.location}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>

          {/* Right Column: Order Receipt & Delivery Info */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
                Detalle del pedido
              </h3>

              <div className="space-y-3 pb-4 border-b border-slate-100">
                {activeOrder.items.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#F3F1ED] shrink-0">
                      <SafeImage src={item.imageUrl} alt={item.name} className="w-full h-full" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.variant} · Cant. {item.quantity}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                      {formatPEN(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="py-4 border-b border-slate-100 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Op. Gravada</span>
                  <span className="font-mono tabular-nums">{formatPEN(activeOrder.opGravadas)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>IGV (18%)</span>
                  <span className="font-mono tabular-nums">{formatPEN(activeOrder.igvAmount)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{activeOrder.deliveryType === 'LOCAL' ? 'Recojo en local' : 'Envío'}</span>
                  <span className="font-mono tabular-nums">
                    {activeOrder.shippingCost === 0 ? 'Gratis' : formatPEN(activeOrder.shippingCost)}
                  </span>
                </div>
                <div className="pt-2 flex justify-between text-sm font-semibold text-slate-900">
                  <span>Total del comprobante</span>
                  <span className="font-mono tabular-nums">{formatPEN(activeOrder.total)}</span>
                </div>
                {activeOrder.balanceDueOnDelivery > 0 && (
                  <div className="pt-2 mt-2 border-t border-slate-100 space-y-1">
                    <div className="flex justify-between text-slate-600">
                      <span>Pagado al confirmar</span>
                      <span className="font-mono tabular-nums text-emerald-700 font-medium">
                        {formatPEN(activeOrder.paidUpfront)}
                      </span>
                    </div>
                    <div className="flex justify-between text-amber-800 font-semibold">
                      <span>Saldo a pagar contra entrega</span>
                      <span className="font-mono tabular-nums">
                        {formatPEN(activeOrder.balanceDueOnDelivery)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 space-y-3 text-xs text-slate-600">
                <div>
                  <p className="text-slate-400 mb-0.5">Comprobante SUNAT</p>
                  <p className="font-medium text-slate-900">
                    {activeOrder.tipocomp === '10'
                      ? activeOrder.estadoSunat === 'convertida'
                        ? `Proforma ${activeOrder.serie}-${formatSunatCorrelativo(activeOrder.correlativo)} · ${SUNAT_RECEIPT_LABELS[activeOrder.receiptType]} emitida`
                        : `Proforma ${activeOrder.serie}-${formatSunatCorrelativo(activeOrder.correlativo)} (${SUNAT_RECEIPT_LABELS[activeOrder.receiptType]} en proceso)`
                      : `${SUNAT_COMP_LABELS[activeOrder.tipocomp]} ${activeOrder.serie}-${formatSunatCorrelativo(activeOrder.correlativo)}`}
                  </p>
                  <p className="font-mono text-[11px] text-slate-600">
                    {SUNAT_DOC_LABELS[activeOrder.docType]} {activeOrder.docNumber} · {activeOrder.businessName}
                  </p>
                  {emisor && (
                    <button
                      type="button"
                      onClick={() => setShowReceiptModal(true)}
                      className="mt-1.5 text-[11px] font-semibold text-[#1D4ED8] hover:underline"
                    >
                      Ver comprobante / imprimir PDF →
                    </button>
                  )}
                </div>

                <div>
                  <p className="text-slate-400 mb-0.5">Método de pago</p>
                  <p className="font-medium text-slate-900">
                    {PAYMENT_METHOD_LABELS[activeOrder.paymentMethod]}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">{activeOrder.paymentDetails}</p>
                </div>

                <div>
                  <p className="text-slate-400 mb-0.5">
                    {activeOrder.deliveryType === 'LOCAL' ? 'Recojo en tienda' : 'Destinatario'}
                  </p>
                  <p className="font-medium text-slate-900">{activeOrder.customerName}</p>
                  <p>{activeOrder.shippingAddress}</p>
                  <p>{activeOrder.shippingDistrict}</p>
                  {activeOrder.shippingReference && (
                    <p className="text-slate-500">Ref: {activeOrder.shippingReference}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-start gap-3">
              <Package className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Sincronización instantánea con el vendedor
                </p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Abre el Panel Vendedor en esta misma ventana o en otra pestaña y cambia el estado
                  de este envío para ver el avance automático y recibir la notificación push.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {emisor && activeOrder && (
        <SunatDocumentModal
          isOpen={showReceiptModal}
          onClose={() => setShowReceiptModal(false)}
          emisor={emisor}
          documentData={{ kind: 'venta', doc: activeOrder }}
        />
      )}
    </div>
  );
};
