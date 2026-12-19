import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  RefreshCw,
} from 'lucide-react';
import {
  formatPEN,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  SUNAT_COMP_LABELS,
  type BusinessAnalytics,
  type OrderStatus,
  type PaymentMethod,
  type SunatCompType,
} from '../types';

interface AnalyticsDashboardTabProps {
  adminToken: string;
  onNavigate: (section: 'productos' | 'pedidos' | 'creditos_vencimientos') => void;
}

type DashboardViewFilter = 'todo' | 'ventas' | 'inventario';

export const AnalyticsDashboardTab: React.FC<AnalyticsDashboardTabProps> = ({
  adminToken,
  onNavigate,
}) => {
  const [data, setData] = useState<BusinessAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewFilter, setViewFilter] = useState<DashboardViewFilter>('todo');
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);

  const loadAnalytics = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/analytics', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'No se pudieron cargar los indicadores.');
      }
      setData(json as BusinessAnalytics);
      setSelectedDayIdx(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al consultar indicadores.');
    } finally {
      setLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-label="Cargando indicadores">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <div
              key={k}
              className="h-28 bg-white border border-slate-200 rounded-2xl p-5 animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
        <AlertTriangle className="w-6 h-6 text-rose-600 mx-auto" />
        <p className="text-sm font-semibold text-slate-900">{error}</p>
        <button
          type="button"
          onClick={loadAnalytics}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Reintentar</span>
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { sales, inventory, dailySales } = data;
  const maxDailyRevenue = Math.max(...dailySales.map((d) => d.revenue), 1);
  const totalPmRevenue = data.salesByPaymentMethod.reduce((acc, r) => acc + r.revenue, 0);
  const totalReceiptRevenue = data.salesByReceiptType.reduce((acc, r) => acc + r.revenue, 0);
  const totalStatusOrders = data.ordersByStatus.reduce((acc, r) => acc + r.count, 0);
  const maxCatValue = Math.max(...data.stockByCategory.map((c) => c.value), 1);
  const maxLocalUnits = Math.max(...data.stockByLocal.map((l) => l.units), 1);

  const activeDay =
    selectedDayIdx !== null
      ? dailySales[selectedDayIdx]
      : dailySales.reduce(
          (best, cur) => (cur.revenue >= best.revenue ? cur : best),
          dailySales[dailySales.length - 1]
        );

  const alertCount = inventory.outOfStockCount + inventory.lowStockCount;

  const formatPaymentLabel = (method: string): string =>
    PAYMENT_METHOD_LABELS[method as PaymentMethod] || method;

  const formatReceiptLabel = (tipocomp: string): string =>
    SUNAT_COMP_LABELS[tipocomp as SunatCompType] || `Tipo ${tipocomp}`;

  const formatStatusLabel = (status: string): string =>
    ORDER_STATUS_META[status as OrderStatus]?.label || status;

  return (
    <div className="space-y-6">
      {/* Header & View Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#1D4ED8]" />
            <span>Indicadores de Ventas e Inventario</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Resumen operativo en tiempo real
            <span aria-hidden="true"> · </span>
            Actualizado{' '}
            <span className="font-mono tabular-nums">
              {new Date(data.generatedAt).toLocaleTimeString('es-PE', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl" role="tablist">
            {(
              [
                { id: 'todo', label: 'Todo' },
                { id: 'ventas', label: 'Ventas' },
                { id: 'inventario', label: 'Inventario' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={viewFilter === opt.id}
                onClick={() => setViewFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  viewFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadAnalytics}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
          <p className="text-xs font-medium text-slate-500">Ventas acumuladas</p>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatPEN(sales.totalRevenue)}
          </p>
          <p className="text-xs text-slate-500">
            <span className="font-mono tabular-nums">{sales.totalOrders}</span> pedidos
            <span aria-hidden="true"> · </span>
            Ticket prom.{' '}
            <span className="font-mono tabular-nums font-medium text-slate-700">
              {formatPEN(sales.averageTicket)}
            </span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
          <p className="text-xs font-medium text-slate-500">Ventas últimos 30 días</p>
          <p className="font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums">
            {formatPEN(sales.revenueLast30Days)}
          </p>
          <p className="text-xs text-slate-500">
            Hoy <span className="font-mono tabular-nums text-slate-700">{formatPEN(sales.revenueToday)}</span>
            <span aria-hidden="true"> · </span>
            7 días{' '}
            <span className="font-mono tabular-nums text-slate-700">
              {formatPEN(sales.revenueLast7Days)}
            </span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
          <p className="text-xs font-medium text-slate-500">Valorización del inventario</p>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatPEN(inventory.inventoryValue)}
          </p>
          <p className="text-xs text-slate-500">
            <span className="font-mono tabular-nums">{inventory.totalStockUnits}</span> unidades
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">{inventory.activeProducts}</span> activos
            {inventory.suspendedProducts > 0
              ? ` · ${inventory.suspendedProducts} suspendidos`
              : ''}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Alertas de stock</p>
            <button
              type="button"
              onClick={() => onNavigate('productos')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Ver</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <p
            className={`font-mono text-2xl font-bold tabular-nums ${
              alertCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {alertCount}
          </p>
          <p className="text-xs text-slate-500">
            <span className="font-mono tabular-nums text-rose-700 font-medium">
              {inventory.outOfStockCount}
            </span>{' '}
            agotados
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums text-amber-700 font-medium">
              {inventory.lowStockCount}
            </span>{' '}
            stock bajo (≤ 5)
          </p>
        </div>
      </div>

      {/* Operational Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl px-5 py-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-y-4 gap-x-6 divide-slate-100 lg:divide-x">
        <div>
          <p className="text-[11px] text-slate-500">Proformas por emitir</p>
          <p className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
            {sales.pendingProformas}
          </p>
        </div>
        <div className="lg:pl-6">
          <p className="text-[11px] text-slate-500">Comprobantes emitidos</p>
          <p className="mt-0.5 font-mono text-base font-bold text-emerald-700 tabular-nums">
            {sales.emittedInvoices}
          </p>
        </div>
        <div className="lg:pl-6">
          <p className="text-[11px] text-slate-500">Envíos en curso</p>
          <p className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
            {sales.activeShipments}
          </p>
        </div>
        <div className="lg:pl-6">
          <p className="text-[11px] text-slate-500">Pagos por verificar</p>
          <p
            className={`mt-0.5 font-mono text-base font-bold tabular-nums ${
              sales.unverifiedPayments > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {sales.unverifiedPayments}
          </p>
        </div>
        <div className="lg:pl-6">
          <p className="text-[11px] text-slate-500">Compras (30 días)</p>
          <p className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
            {formatPEN(sales.purchasesLast30Days)}
          </p>
        </div>
        <div className="lg:pl-6">
          <button
            type="button"
            onClick={() => onNavigate('creditos_vencimientos')}
            className="text-left group"
          >
            <p className="text-[11px] text-slate-500 group-hover:text-[#1D4ED8] transition-colors">
              Créditos por cobrar ({sales.activeCreditsCount})
            </p>
            <p className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
              {formatPEN(sales.activeCreditsBalance)}
            </p>
          </button>
        </div>
      </div>

      {/* SALES SECTION */}
      {(viewFilter === 'todo' || viewFilter === 'ventas') && (
        <div className="space-y-6">
          {/* 14-day Sales Trend Chart */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Evolución de ventas (últimos 14 días)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pasa el cursor o haz clic sobre una barra para ver el detalle diario.
                </p>
              </div>
              {activeDay && (
                <div className="text-left sm:text-right">
                  <p className="text-[11px] text-slate-500">
                    {selectedDayIdx !== null ? 'Día seleccionado' : 'Mejor día'} ·{' '}
                    <span className="font-mono">{activeDay.date}</span>
                  </p>
                  <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatPEN(activeDay.revenue)}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      ({activeDay.orders} pedido{activeDay.orders === 1 ? '' : 's'})
                    </span>
                  </p>
                </div>
              )}
            </div>

            <div className="pt-2">
              <div className="h-48 flex items-end gap-1.5 sm:gap-2.5 border-b border-slate-200 pb-2">
                {dailySales.map((day, idx) => {
                  const pct =
                    day.revenue > 0 ? Math.max(8, Math.round((day.revenue / maxDailyRevenue) * 100)) : 2;
                  const isActive =
                    selectedDayIdx === idx ||
                    (selectedDayIdx === null && activeDay?.date === day.date && day.revenue > 0);
                  const barY = 100 - pct;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onMouseEnter={() => setSelectedDayIdx(idx)}
                      onFocus={() => setSelectedDayIdx(idx)}
                      onClick={() => setSelectedDayIdx(idx)}
                      aria-label={`${day.date}: ${formatPEN(day.revenue)}, ${day.orders} pedidos`}
                      className="flex-1 h-full flex flex-col justify-end items-center group focus:outline-none"
                    >
                      <svg
                        viewBox="0 0 24 100"
                        preserveAspectRatio="none"
                        className="w-full max-w-10 h-full overflow-visible"
                        aria-hidden="true"
                      >
                        <rect
                          x={0}
                          y={barY}
                          width={24}
                          height={pct}
                          rx={3}
                          className={`transition-colors ${
                            day.revenue === 0
                              ? 'fill-slate-100 group-hover:fill-slate-200'
                              : isActive
                                ? 'fill-[#1D4ED8]'
                                : 'fill-slate-300 group-hover:fill-[#1D4ED8]/70'
                          }`}
                        />
                      </svg>
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5 sm:gap-2.5 pt-2">
                {dailySales.map((day, idx) => (
                  <span
                    key={day.date}
                    className={`flex-1 text-center font-mono text-[10px] tabular-nums truncate ${
                      selectedDayIdx === idx ? 'text-[#1D4ED8] font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {idx % 2 === 0 || dailySales.length <= 7 || selectedDayIdx === idx
                      ? day.label
                      : ''}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Breakdown Row: Payment Method + Receipt Type + Order Status */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Ventas por forma de pago
              </h3>
              {data.salesByPaymentMethod.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">Aún no hay ventas registradas.</p>
              ) : (
                <div className="space-y-3.5">
                  {data.salesByPaymentMethod.map((row) => {
                    const share = totalPmRevenue > 0 ? Math.round((row.revenue / totalPmRevenue) * 100) : 0;
                    return (
                      <div key={row.method} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-800 truncate">
                            {formatPaymentLabel(row.method)}
                          </span>
                          <span className="font-mono tabular-nums text-slate-900 font-semibold shrink-0">
                            {formatPEN(row.revenue)}
                          </span>
                        </div>
                        <svg
                          viewBox="0 0 100 6"
                          preserveAspectRatio="none"
                          className="w-full h-2 rounded-full overflow-hidden"
                          aria-hidden="true"
                        >
                          <rect x={0} y={0} width={100} height={6} className="fill-slate-100" />
                          <rect
                            x={0}
                            y={0}
                            width={Math.max(4, share)}
                            height={6}
                            rx={3}
                            className="fill-[#1D4ED8]"
                          />
                        </svg>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {row.count} pedido{row.count === 1 ? '' : 's'} · {share}%
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Comprobantes emitidos
              </h3>
              {data.salesByReceiptType.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">Sin comprobantes registrados.</p>
              ) : (
                <div className="space-y-3.5">
                  {data.salesByReceiptType.map((row) => {
                    const share =
                      totalReceiptRevenue > 0 ? Math.round((row.revenue / totalReceiptRevenue) * 100) : 0;
                    return (
                      <div key={row.tipocomp} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-800 truncate">
                            {formatReceiptLabel(row.tipocomp)}
                          </span>
                          <span className="font-mono tabular-nums text-slate-900 font-semibold shrink-0">
                            {formatPEN(row.revenue)}
                          </span>
                        </div>
                        <svg
                          viewBox="0 0 100 6"
                          preserveAspectRatio="none"
                          className="w-full h-2 rounded-full overflow-hidden"
                          aria-hidden="true"
                        >
                          <rect x={0} y={0} width={100} height={6} className="fill-slate-100" />
                          <rect
                            x={0}
                            y={0}
                            width={Math.max(4, share)}
                            height={6}
                            rx={3}
                            className="fill-slate-800"
                          />
                        </svg>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {row.count} doc. · {share}%
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
              {sales.notasCreditoCount > 0 && (
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    Notas de crédito ({sales.notasCreditoCount})
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-rose-700">
                    -{formatPEN(sales.notasCreditoTotal)}
                  </span>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Estado de pedidos
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('pedidos')}
                  className="text-[11px] font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                >
                  Ir a pedidos
                </button>
              </div>
              {data.ordersByStatus.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">Sin pedidos activos.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.ordersByStatus.map((row) => {
                    const share =
                      totalStatusOrders > 0 ? Math.round((row.count / totalStatusOrders) * 100) : 0;
                    return (
                      <div key={row.status} className="py-2.5 flex items-center justify-between gap-3">
                        <span className="text-xs text-slate-700">{formatStatusLabel(row.status)}</span>
                        <span className="font-mono text-xs tabular-nums text-slate-900">
                          <strong>{row.count}</strong>{' '}
                          <span className="text-slate-400">({share}%)</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Top Products Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Productos más vendidos
              </h3>
              <span className="text-xs text-slate-500">Top {data.topProducts.length}</span>
            </div>
            {data.topProducts.length === 0 ? (
              <p className="text-xs text-slate-500 p-6">
                Todavía no hay ventas suficientes para generar el ranking de productos.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#FAF9F7] text-slate-500 border-b border-slate-200">
                      <th className="py-3 px-6 text-left font-medium">Producto</th>
                      <th className="py-3 px-4 text-left font-medium">Categoría</th>
                      <th className="py-3 px-4 text-right font-medium">Unidades</th>
                      <th className="py-3 px-4 text-right font-medium">Ingresos</th>
                      <th className="py-3 px-6 text-right font-medium">Stock actual</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.topProducts.map((p) => (
                      <tr key={p.productId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-6">
                          <p className="font-medium text-slate-900">{p.name}</p>
                          <p className="font-mono text-[11px] text-slate-400">{p.sku}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{p.category}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                          {p.unitsSold}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatPEN(p.revenue)}
                        </td>
                        <td
                          className={`py-3 px-6 text-right font-mono tabular-nums font-semibold ${
                            p.currentStock <= 0
                              ? 'text-rose-700'
                              : p.currentStock <= 5
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {p.currentStock}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* INVENTORY SECTION */}
      {(viewFilter === 'todo' || viewFilter === 'inventario') && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Stock by Category */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Inventario por categoría
                </h3>
                <span className="text-xs text-slate-500">
                  Saludable: {inventory.healthyStockCount} · Bajo: {inventory.lowStockCount} ·
                  Agotado: {inventory.outOfStockCount}
                </span>
              </div>
              {data.stockByCategory.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">Sin productos registrados.</p>
              ) : (
                <div className="space-y-3.5">
                  {data.stockByCategory.map((cat) => {
                    const widthPct = Math.max(4, Math.round((cat.value / maxCatValue) * 100));
                    return (
                      <div key={cat.category} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-800">{cat.category}</span>
                          <span className="font-mono tabular-nums text-slate-900 font-semibold">
                            {formatPEN(cat.value)}
                          </span>
                        </div>
                        <svg
                          viewBox="0 0 100 6"
                          preserveAspectRatio="none"
                          className="w-full h-2 rounded-full overflow-hidden"
                          aria-hidden="true"
                        >
                          <rect x={0} y={0} width={100} height={6} className="fill-slate-100" />
                          <rect
                            x={0}
                            y={0}
                            width={widthPct}
                            height={6}
                            rx={3}
                            className="fill-slate-900"
                          />
                        </svg>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {cat.products} SKU{cat.products === 1 ? '' : 's'} · {cat.units} unid.
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Stock by Local */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Stock por local / almacén
              </h3>
              {data.stockByLocal.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">Sin locales activos.</p>
              ) : (
                <div className="space-y-3.5">
                  {data.stockByLocal.map((loc) => {
                    const pct =
                      loc.units > 0 ? Math.max(4, Math.round((loc.units / maxLocalUnits) * 100)) : 2;
                    return (
                      <div key={loc.localId} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-800 truncate">{loc.nombre}</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                            {loc.units} unid.
                          </span>
                        </div>
                        <svg
                          viewBox="0 0 100 6"
                          preserveAspectRatio="none"
                          className="w-full h-2 rounded-full overflow-hidden"
                          aria-hidden="true"
                        >
                          <rect x={0} y={0} width={100} height={6} className="fill-slate-100" />
                          <rect
                            x={0}
                            y={0}
                            width={pct}
                            height={6}
                            rx={3}
                            className="fill-emerald-600"
                          />
                        </svg>
                        <p className="text-[11px] text-slate-500">{loc.tipo}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Low Stock / Out of Stock Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Productos por reponer (stock ≤ 5)
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('productos')}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
              >
                Gestionar productos
              </button>
            </div>
            {data.lowStockProducts.length === 0 ? (
              <p className="text-xs text-emerald-700 p-6">
                Todo tu inventario tiene existencias saludables (más de 5 unidades por producto).
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#FAF9F7] text-slate-500 border-b border-slate-200">
                      <th className="py-3 px-6 text-left font-medium">Producto</th>
                      <th className="py-3 px-4 text-left font-medium">Categoría</th>
                      <th className="py-3 px-4 text-left font-medium">Estado</th>
                      <th className="py-3 px-4 text-right font-medium">Precio</th>
                      <th className="py-3 px-6 text-right font-medium">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.lowStockProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-6">
                          <p className="font-medium text-slate-900">{p.name}</p>
                          <p className="font-mono text-[11px] text-slate-400">{p.sku}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{p.category}</td>
                        <td className="py-3 px-4 text-slate-600">
                          {p.active ? 'Activo' : 'Suspendido'}
                          {' · '}
                          {p.stock <= 0 ? (
                            <span className="text-rose-700 font-semibold">Agotado</span>
                          ) : (
                            <span className="text-amber-700 font-semibold">Stock bajo</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                          {formatPEN(p.price)}
                        </td>
                        <td
                          className={`py-3 px-6 text-right font-mono tabular-nums font-bold ${
                            p.stock <= 0 ? 'text-rose-700' : 'text-amber-700'
                          }`}
                        >
                          {p.stock}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
