import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  Paperclip,
  Plus,
  Printer,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Unlock,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  CAJA_METODO_PAGO_LABELS,
  formatPEN,
  formatSunatCorrelativo,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  type CajaAdjuntoTipo,
  type CajaCategoria,
  type CajaMetodoPago,
  type CajaMovimientoTipo,
  type CajaSesion,
  type CajaSesionDetalle,
  type EmisorConfig,
  type PaymentMethod,
  type StoreLocal,
} from '../types';

interface CashRegisterTabProps {
  adminToken: string;
  locales: StoreLocal[];
  emisor: EmisorConfig | null;
  onFeedback: (msg: string) => void;
}

function formatDateTimePE(raw: string | null | undefined): string {
  if (!raw) return '—';
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('es-PE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatOrderPaymentLabel(pm: string): string {
  if (Object.prototype.hasOwnProperty.call(PAYMENT_METHOD_LABELS, pm)) {
    return PAYMENT_METHOD_LABELS[pm as PaymentMethod];
  }
  return pm;
}

export const CashRegisterTab: React.FC<CashRegisterTabProps> = ({
  adminToken,
  locales,
  emisor,
  onFeedback,
}) => {
  const [loading, setLoading] = useState(true);
  const [sesiones, setSesiones] = useState<CajaSesion[]>([]);
  const [categorias, setCategorias] = useState<CajaCategoria[]>([]);
  const [selectedLocalId, setSelectedLocalId] = useState<number>(() => locales[0]?.id || 1);
  const [activeDetalle, setActiveDetalle] = useState<CajaSesionDetalle | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'movimientos' | 'pedidos' | 'metodos'>('movimientos');

  // Opening form state
  const [openingMonto, setOpeningMonto] = useState('0.00');
  const [openingNotes, setOpeningNotes] = useState('');
  const [openingSubmitting, setOpeningSubmitting] = useState(false);

  // Movement form state (Ingreso / Egreso)
  const [movTipo, setMovTipo] = useState<CajaMovimientoTipo>('EGRESO');
  const [movCatId, setMovCatId] = useState<string>('');
  const [creatingNewCat, setCreatingNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [savingCat, setSavingCat] = useState(false);
  const [movConcepto, setMovConcepto] = useState('');
  const [movMetodo, setMovMetodo] = useState<CajaMetodoPago>('efectivo');
  const [movMonto, setMovMonto] = useState('');
  const [movComprobanteRef, setMovComprobanteRef] = useState('');
  const [movAdjunto, setMovAdjunto] = useState<{
    url: string;
    nombre: string;
    tipo: CajaAdjuntoTipo;
  } | null>(null);
  const [uploadingAdjunto, setUploadingAdjunto] = useState(false);
  const [movSubmitting, setMovSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Closing form state
  const [closeMontoReal, setCloseMontoReal] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [closingSubmitting, setClosingSubmitting] = useState(false);
  const [confirmCloseStep, setConfirmCloseStep] = useState(false);

  // Detail & Print Modal state
  const [reportDetalle, setReportDetalle] = useState<CajaSesionDetalle | null>(null);
  const [loadingReportId, setLoadingReportId] = useState<number | null>(null);
  const [pendingAutoPrint, setPendingAutoPrint] = useState(false);

  // Attachment Preview Modal state
  const [previewAttachment, setPreviewAttachment] = useState<{
    url: string;
    nombre: string;
    tipo: CajaAdjuntoTipo;
  } | null>(null);

  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (locales.length > 0 && !locales.some((l) => l.id === selectedLocalId)) {
      setSelectedLocalId(locales[0].id);
    }
  }, [locales, selectedLocalId]);

  const authHeaders = useMemo(
    () => ({
      Authorization: `Bearer ${adminToken}`,
    }),
    [adminToken]
  );

  const fetchDetalleById = useCallback(
    async (id: number): Promise<CajaSesionDetalle | null> => {
      const res = await fetch(`/api/admin/caja/sesiones/${id}`, { headers: authHeaders });
      if (!res.ok) return null;
      return (await res.json()) as CajaSesionDetalle;
    },
    [authHeaders]
  );

  const loadCajaData = useCallback(async () => {
    setLoading(true);
    setLocalError('');
    try {
      const [sesRes, catRes] = await Promise.all([
        fetch('/api/admin/caja/sesiones', { headers: authHeaders }),
        fetch('/api/admin/caja/categorias', { headers: authHeaders }),
      ]);
      const sesData = sesRes.ok ? ((await sesRes.json()) as CajaSesion[]) : [];
      const catData = catRes.ok ? ((await catRes.json()) as CajaCategoria[]) : [];
      setSesiones(sesData);
      setCategorias(catData);

      const openForSelected = sesData.find(
        (s) => s.estado === 'ABIERTA' && s.localId === selectedLocalId
      );
      if (openForSelected) {
        const det = await fetchDetalleById(openForSelected.id);
        setActiveDetalle(det);
      } else {
        setActiveDetalle(null);
      }
    } catch {
      setLocalError('No se pudo cargar la información de caja.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders, fetchDetalleById, selectedLocalId]);

  useEffect(() => {
    loadCajaData();
  }, [loadCajaData]);

  // Filter categories for current movement type
  const filteredCategorias = useMemo(
    () => categorias.filter((c) => c.tipo === movTipo),
    [categorias, movTipo]
  );

  useEffect(() => {
    if (filteredCategorias.length > 0) {
      if (!filteredCategorias.some((c) => String(c.id) === movCatId)) {
        setMovCatId(String(filteredCategorias[0].id));
      }
    } else {
      setMovCatId('');
    }
  }, [filteredCategorias, movCatId]);

  // Trigger window.print() cleanly once reportDetalle is rendered
  useEffect(() => {
    if (pendingAutoPrint && reportDetalle) {
      const timer = setTimeout(() => {
        window.print();
        setPendingAutoPrint(false);
      }, 220);
      return () => clearTimeout(timer);
    }
  }, [pendingAutoPrint, reportDetalle]);

  const handleOpenCaja = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    const parsedMonto = Number(openingMonto);
    if (!Number.isFinite(parsedMonto) || parsedMonto < 0) {
      setLocalError('Ingresa un monto inicial válido (mayor o igual a S/ 0.00).');
      return;
    }
    setOpeningSubmitting(true);
    try {
      const res = await fetch('/api/admin/caja/abrir', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          localId: selectedLocalId,
          montoInicial: parsedMonto,
          observacionesApertura: openingNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo abrir la caja.');
      setActiveDetalle(data as CajaSesionDetalle);
      setOpeningMonto('0.00');
      setOpeningNotes('');
      setCloseMontoReal('');
      setConfirmCloseStep(false);
      onFeedback(`Caja ${data.codigo} abierta correctamente con ${formatPEN(data.montoInicial)}.`);
      await loadCajaData();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Error al abrir la caja.');
    } finally {
      setOpeningSubmitting(false);
    }
  };

  const handleCreateCategoryInline = async () => {
    const clean = newCatName.trim();
    if (clean.length < 2) {
      setLocalError('Escribe el nombre del nuevo tipo (mínimo 2 caracteres).');
      return;
    }
    setSavingCat(true);
    setLocalError('');
    try {
      const res = await fetch('/api/admin/caja/categorias', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: movTipo, nombre: clean }),
      });
      const created = await res.json();
      if (!res.ok) throw new Error(created.error || 'No se pudo crear el tipo.');
      setCategorias((prev) => {
        if (prev.some((c) => c.id === created.id)) return prev;
        return [...prev, created].sort((a, b) => a.nombre.localeCompare(b.nombre));
      });
      setMovCatId(String(created.id));
      setNewCatName('');
      setCreatingNewCat(false);
      onFeedback(
        `Nuevo tipo de ${movTipo === 'EGRESO' ? 'egreso' : 'ingreso'} "${created.nombre}" agregado a la lista.`
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'No se pudo crear el tipo.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleUploadAdjunto = async (file: File) => {
    setLocalError('');
    if (file.size > 8 * 1024 * 1024) {
      setLocalError('El archivo supera el límite máximo de 8 MB.');
      return;
    }
    setUploadingAdjunto(true);
    try {
      const fd = new FormData();
      fd.append('archivo', file);
      const res = await fetch('/api/admin/caja/adjunto', {
        method: 'POST',
        headers: authHeaders,
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo subir el archivo.');
      setMovAdjunto({
        url: data.url,
        nombre: data.nombre,
        tipo: data.tipo,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Error al subir adjunto.');
    } finally {
      setUploadingAdjunto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddMovimiento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDetalle) return;
    setLocalError('');

    const parsedMonto = Number(movMonto);
    if (!Number.isFinite(parsedMonto) || parsedMonto <= 0) {
      setLocalError('Ingresa un monto mayor a S/ 0.00.');
      return;
    }
    if (movConcepto.trim().length < 2) {
      setLocalError('Describe el concepto del movimiento.');
      return;
    }
    const useCustomCatName = creatingNewCat && newCatName.trim().length >= 2;
    if (!useCustomCatName && !movCatId) {
      setLocalError('Selecciona un tipo o crea uno nuevo.');
      return;
    }

    setMovSubmitting(true);
    try {
      const res = await fetch(`/api/admin/caja/sesiones/${activeDetalle.id}/movimientos`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: movTipo,
          categoriaId: useCustomCatName ? null : Number(movCatId),
          categoriaNombre: useCustomCatName ? newCatName.trim() : undefined,
          concepto: movConcepto.trim(),
          metodoPago: movMetodo,
          monto: parsedMonto,
          comprobanteRef: movComprobanteRef.trim(),
          adjuntoUrl: movAdjunto?.url || '',
          adjuntoNombre: movAdjunto?.nombre || '',
          adjuntoTipo: movAdjunto?.tipo || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo registrar el movimiento.');

      setActiveDetalle(data.sesion as CajaSesionDetalle);
      setMovConcepto('');
      setMovMonto('');
      setMovComprobanteRef('');
      setMovAdjunto(null);
      if (useCustomCatName) {
        setNewCatName('');
        setCreatingNewCat(false);
      }
      onFeedback(
        `${movTipo === 'EGRESO' ? 'Egreso' : 'Ingreso'} registrado por ${formatPEN(parsedMonto)}.`
      );
      await loadCajaData();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Error al registrar movimiento.');
    } finally {
      setMovSubmitting(false);
    }
  };

  const handleDeleteMovimiento = async (movId: number) => {
    setLocalError('');
    try {
      const res = await fetch(`/api/admin/caja/movimientos/${movId}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo eliminar el movimiento.');
      if (data.sesion) {
        setActiveDetalle(data.sesion as CajaSesionDetalle);
      }
      onFeedback('Movimiento eliminado de la caja actual.');
      await loadCajaData();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Error al eliminar movimiento.');
    }
  };

  const handleCloseCaja = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDetalle) return;
    setLocalError('');
    const parsedReal = Number(closeMontoReal);
    if (closeMontoReal.trim() === '' || !Number.isFinite(parsedReal) || parsedReal < 0) {
      setLocalError('Ingresa el monto contado real al cierre de caja.');
      return;
    }
    if (!confirmCloseStep) {
      setConfirmCloseStep(true);
      return;
    }

    setClosingSubmitting(true);
    try {
      const res = await fetch(`/api/admin/caja/sesiones/${activeDetalle.id}/cerrar`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          montoCierreReal: parsedReal,
          observacionesCierre: closeNotes.trim(),
        }),
      });
      const closed = await res.json();
      if (!res.ok) throw new Error(closed.error || 'No se pudo cerrar la caja.');
      setCloseMontoReal('');
      setCloseNotes('');
      setConfirmCloseStep(false);
      setActiveDetalle(null);
      setReportDetalle(closed as CajaSesionDetalle);
      onFeedback(`Caja ${closed.codigo} cerrada correctamente. Puedes revisar o imprimir el reporte.`);
      await loadCajaData();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Error al cerrar la caja.');
    } finally {
      setClosingSubmitting(false);
    }
  };

  const handleOpenReport = async (id: number, autoPrint = false) => {
    setLoadingReportId(id);
    setLocalError('');
    try {
      const det = await fetchDetalleById(id);
      if (!det) throw new Error('No se pudo cargar el detalle de la sesión.');
      setReportDetalle(det);
      if (autoPrint) {
        setPendingAutoPrint(true);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Error al cargar el reporte.');
    } finally {
      setLoadingReportId(null);
    }
  };

  const liveDiferencia = useMemo(() => {
    if (!activeDetalle || closeMontoReal.trim() === '') return null;
    const val = Number(closeMontoReal);
    if (!Number.isFinite(val)) return null;
    return Number((val - activeDetalle.montoEsperado).toFixed(2));
  }, [activeDetalle, closeMontoReal]);

  return (
    <div className="space-y-6">
      {/* Main interactive workspace (hidden when printing the report modal) */}
      <div className={`space-y-6 ${reportDetalle ? 'print:hidden' : ''}`}>
        {/* Top Control Bar: Local Selector & Refresh */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#1D4ED8] shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Apertura y Cierre de Caja
              </h2>
              <p className="text-xs text-slate-500">
                Control de efectivo inicial, pedidos atendidos, ingresos, egresos con sustento e impresión de arqueo.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {locales.length > 1 && (
              <select
                value={selectedLocalId}
                onChange={(e) => {
                  setSelectedLocalId(Number(e.target.value));
                  setConfirmCloseStep(false);
                }}
                aria-label="Seleccionar local"
                className="px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
              >
                {locales.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.nombre}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={loadCajaData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        {localError && (
          <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between gap-2">
            <span>{localError}</span>
            <button
              type="button"
              onClick={() => setLocalError('')}
              aria-label="Cerrar aviso"
              className="p-1 text-rose-500 hover:text-rose-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {loading && !activeDetalle && sesiones.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center justify-center gap-2 text-slate-500 text-sm">
            <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8]" />
            <span>Cargando información de caja...</span>
          </div>
        ) : !activeDetalle ? (
          /* APERTURA DE CAJA CARD */
          <form
            onSubmit={handleOpenCaja}
            className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 max-w-2xl"
          >
            <div className="flex items-start gap-3 pb-5 border-b border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                <Unlock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Abrir nueva caja — {locales.find((l) => l.id === selectedLocalId)?.nombre || 'Sede Principal'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Indica el monto inicial con el que inicia el turno. Todos los pedidos atendidos desde este momento se sumarán automáticamente como ingresos de la caja.
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Monto inicial de apertura (S/) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={openingMonto}
                  onChange={(e) => setOpeningMonto(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3.5 py-2.5 text-sm font-mono font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Efectivo base o sencillo disponible al iniciar el turno.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Observaciones de apertura (opcional)
                </label>
                <input
                  type="text"
                  value={openingNotes}
                  onChange={(e) => setOpeningNotes(e.target.value)}
                  placeholder="Ej. Turno mañana, caja revisada"
                  maxLength={400}
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end">
              <button
                type="submit"
                disabled={openingSubmitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-blue-700 disabled:opacity-60 rounded-xl transition-colors"
              >
                {openingSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Unlock className="w-4 h-4" />
                )}
                <span>Abrir Caja Ahora</span>
              </button>
            </div>
          </form>
        ) : (
          /* ACTIVE SHIFT WORKSPACE */
          <div className="space-y-6">
            {/* Active Shift Header Banner */}
            <div className="bg-slate-900 text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 rounded-md">
                    Caja Abierta
                  </span>
                  <span className="font-mono text-sm font-bold text-white">
                    {activeDetalle.codigo}
                  </span>
                  <span className="text-xs text-slate-400">· {activeDetalle.localNombre}</span>
                </div>
                <p className="text-xs text-slate-300">
                  Abierta por <strong className="text-white">{activeDetalle.usuarioApertura}</strong> el{' '}
                  {formatDateTimePE(activeDetalle.fechaApertura)}
                  {activeDetalle.observacionesApertura && (
                    <span className="text-slate-400"> — {activeDetalle.observacionesApertura}</span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenReport(activeDetalle.id, false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded-xl transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Ver Detalle</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenReport(activeDetalle.id, true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1D4ED8] hover:bg-blue-600 text-white rounded-xl transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Corte</span>
                </button>
              </div>
            </div>

            {/* 5 KPI Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Inicio de Caja
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatPEN(activeDetalle.montoInicial)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Fondo de apertura</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Pedidos Atendidos (+)
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                  {formatPEN(activeDetalle.totalIngresosPedidos)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {activeDetalle.cantidadPedidosAtendidos}{' '}
                  {activeDetalle.cantidadPedidosAtendidos === 1 ? 'pedido' : 'pedidos'} en turno
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
                  Otros Ingresos (+)
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold text-blue-700 tabular-nums">
                  {formatPEN(activeDetalle.totalIngresosManuales)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {activeDetalle.movimientos.filter((m) => m.tipo === 'INGRESO').length} registrados
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
                  Total Egresos (-)
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold text-rose-700 tabular-nums">
                  {formatPEN(activeDetalle.totalEgresos)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {activeDetalle.movimientos.filter((m) => m.tipo === 'EGRESO').length} registrados
                </p>
              </div>

              <div className="col-span-2 lg:col-span-1 bg-blue-50/70 border border-blue-200 rounded-2xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8]">
                  Saldo Esperado
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatPEN(activeDetalle.montoEsperado)}
                </p>
                <p className="mt-1 text-[11px] text-slate-600">Inicio + Ingresos - Egresos</p>
              </div>
            </div>

            {/* Operational 2-Column Grid: Left = Register Egreso/Ingreso | Right = Close Shift */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* LEFT: Movement Form */}
              <form
                onSubmit={handleAddMovimiento}
                className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      Registrar Movimiento en Caja
                    </h3>
                    <p className="text-xs text-slate-500">
                      Agrega egresos o ingresos manuales, crea nuevos tipos y adjunta imagen o PDF.
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMovTipo('EGRESO');
                        setCreatingNewCat(false);
                        setNewCatName('');
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        movTipo === 'EGRESO'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <ArrowDownCircle className="w-3.5 h-3.5" />
                      <span>Egreso</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMovTipo('INGRESO');
                        setCreatingNewCat(false);
                        setNewCatName('');
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        movTipo === 'INGRESO'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      <span>Ingreso</span>
                    </button>
                  </div>
                </div>

                {/* Category Select + Inline New Type Creator */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      Tipo de {movTipo === 'EGRESO' ? 'egreso' : 'ingreso'} *
                    </label>
                    <button
                      type="button"
                      onClick={() => setCreatingNewCat((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {creatingNewCat
                          ? 'Elegir de la lista'
                          : `Crear nuevo tipo de ${movTipo === 'EGRESO' ? 'egreso' : 'ingreso'}`}
                      </span>
                    </button>
                  </div>

                  {!creatingNewCat ? (
                    <select
                      value={movCatId}
                      onChange={(e) => setMovCatId(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                    >
                      {filteredCategorias.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.nombre}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder={
                          movTipo === 'EGRESO'
                            ? 'Ej. Pago de flete provincial, Publicidad...'
                            : 'Ej. Cobro de garantía, Reembolso...'
                        }
                        maxLength={80}
                        className="flex-1 px-3.5 py-2.5 text-sm text-slate-900 bg-blue-50/40 border border-blue-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                      />
                      <button
                        type="button"
                        onClick={handleCreateCategoryInline}
                        disabled={savingCat || newCatName.trim().length < 2}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-xl shrink-0"
                      >
                        {savingCat ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>Guardar tipo</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Amount & Method */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Monto (S/) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={movMonto}
                      onChange={(e) => setMovMonto(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3.5 py-2.5 text-sm font-mono font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Método de pago *
                    </label>
                    <select
                      value={movMetodo}
                      onChange={(e) => setMovMetodo(e.target.value as CajaMetodoPago)}
                      className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                    >
                      {(Object.keys(CAJA_METODO_PAGO_LABELS) as CajaMetodoPago[]).map((m) => (
                        <option key={m} value={m}>
                          {CAJA_METODO_PAGO_LABELS[m]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Concept & Ref */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Concepto / Detalle *
                    </label>
                    <input
                      type="text"
                      required
                      value={movConcepto}
                      onChange={(e) => setMovConcepto(e.target.value)}
                      placeholder={
                        movTipo === 'EGRESO'
                          ? 'Ej. Pago de recibo de luz marzo, compra de bolsas...'
                          : 'Ej. Aporte de cambio en billetes pequeños...'
                      }
                      maxLength={240}
                      className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      N° Doc / Recibo
                    </label>
                    <input
                      type="text"
                      value={movComprobanteRef}
                      onChange={(e) => setMovComprobanteRef(e.target.value)}
                      placeholder="Ej. F001-0045"
                      maxLength={80}
                      className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                {/* Attachment Upload (Image or PDF) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Adjuntar sustento (Imagen JPG/PNG/WebP o PDF — opcional, máx. 8 MB)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAdjunto(f);
                    }}
                    className="hidden"
                  />
                  {!movAdjunto ? (
                    <button
                      type="button"
                      disabled={uploadingAdjunto}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full px-4 py-3 border border-dashed border-slate-300 hover:border-[#1D4ED8] hover:bg-blue-50/40 rounded-xl text-xs font-medium text-slate-600 flex items-center justify-center gap-2 transition-colors"
                    >
                      {uploadingAdjunto ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
                          <span>Subiendo archivo...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4 text-[#1D4ED8]" />
                          <span>Seleccionar imagen o documento PDF</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {movAdjunto.tipo === 'pdf' ? (
                          <FileText className="w-5 h-5 text-rose-600 shrink-0" />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-[#1D4ED8] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {movAdjunto.nombre}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {movAdjunto.tipo === 'pdf' ? 'Documento PDF adjunto' : 'Imagen adjunta'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewAttachment(movAdjunto)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-[#1D4ED8] bg-white border border-slate-200 rounded-lg hover:bg-blue-50"
                        >
                          Ver
                        </button>
                        <button
                          type="button"
                          onClick={() => setMovAdjunto(null)}
                          aria-label="Quitar adjunto"
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={movSubmitting || uploadingAdjunto}
                    className={`inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white rounded-xl transition-colors disabled:opacity-60 ${
                      movTipo === 'EGRESO'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    {movSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : movTipo === 'EGRESO' ? (
                      <ArrowDownCircle className="w-4 h-4" />
                    ) : (
                      <ArrowUpCircle className="w-4 h-4" />
                    )}
                    <span>
                      {movTipo === 'EGRESO' ? 'Registrar Egreso' : 'Registrar Ingreso'}
                    </span>
                  </button>
                </div>
              </form>

              {/* RIGHT: Closing Cash Register Panel */}
              <form
                onSubmit={handleCloseCaja}
                className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      Cierre y Arqueo de Caja
                    </h3>
                    <p className="text-xs text-slate-500">
                      Ingresa el total contado al finalizar el turno para calcular el cuadre y cerrar.
                    </p>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Monto inicial (apertura)</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatPEN(activeDetalle.montoInicial)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>+ Pedidos atendidos ({activeDetalle.cantidadPedidosAtendidos})</span>
                    <span className="font-mono font-semibold">
                      {formatPEN(activeDetalle.totalIngresosPedidos)}
                    </span>
                  </div>
                  <div className="flex justify-between text-blue-700">
                    <span>+ Ingresos manuales</span>
                    <span className="font-mono font-semibold">
                      {formatPEN(activeDetalle.totalIngresosManuales)}
                    </span>
                  </div>
                  <div className="flex justify-between text-rose-700">
                    <span>- Egresos registrados</span>
                    <span className="font-mono font-semibold">
                      {formatPEN(activeDetalle.totalEgresos)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold text-slate-900">
                    <span>Saldo esperado en caja</span>
                    <span className="font-mono">{formatPEN(activeDetalle.montoEsperado)}</span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Monto real contado al cierre (S/) *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCloseMontoReal(activeDetalle.montoEsperado.toFixed(2));
                        setConfirmCloseStep(false);
                      }}
                      className="text-[11px] font-semibold text-[#1D4ED8] hover:underline"
                    >
                      Usar esperado
                    </button>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={closeMontoReal}
                    onChange={(e) => {
                      setCloseMontoReal(e.target.value);
                      setConfirmCloseStep(false);
                    }}
                    placeholder={activeDetalle.montoEsperado.toFixed(2)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                  />
                </div>

                {liveDiferencia !== null && (
                  <div
                    className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
                      liveDiferencia === 0
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : liveDiferencia > 0
                          ? 'bg-blue-50 border-blue-200 text-blue-800'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                  >
                    <span>
                      {liveDiferencia === 0
                        ? 'Caja cuadrada exacto'
                        : liveDiferencia > 0
                          ? 'Sobrante detectado'
                          : 'Faltante detectado'}
                    </span>
                    <span className="font-mono">
                      {liveDiferencia > 0 ? '+' : ''}
                      {formatPEN(liveDiferencia)}
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Observaciones de cierre (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                    placeholder="Notas del arqueo, billetes dejados, incidencias..."
                    maxLength={400}
                    className="w-full px-3.5 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                  />
                </div>

                {confirmCloseStep ? (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                    <p className="text-xs font-semibold text-amber-900">
                      ¿Confirmas el cierre definitivo de la caja {activeDetalle.codigo} con{' '}
                      <span className="font-mono">{formatPEN(Number(closeMontoReal || 0))}</span>?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={closingSubmitting}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl disabled:opacity-60"
                      >
                        {closingSubmitting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        <span>Sí, Cerrar Caja</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCloseStep(false)}
                        className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Cerrar Caja y Guardar Arqueo</span>
                  </button>
                )}
              </form>
            </div>

            {/* Active Shift Detail Tabs: Movimientos / Pedidos Atendidos / Resumen por Método */}
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 pt-4 border-b border-slate-200 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('movimientos')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                    activeSubTab === 'movimientos'
                      ? 'border-[#1D4ED8] text-[#1D4ED8]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Ingresos y Egresos ({activeDetalle.movimientos.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('pedidos')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                    activeSubTab === 'pedidos'
                      ? 'border-[#1D4ED8] text-[#1D4ED8]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Pedidos Atendidos ({activeDetalle.pedidosAtendidos.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('metodos')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                    activeSubTab === 'metodos'
                      ? 'border-[#1D4ED8] text-[#1D4ED8]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Resumen por Método</span>
                </button>
              </div>

              {activeSubTab === 'movimientos' && (
                <div className="overflow-x-auto">
                  {activeDetalle.movimientos.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Aún no hay ingresos manuales ni egresos registrados en este turno.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-3">Tipo</th>
                          <th className="px-4 py-3">Categoría / Concepto</th>
                          <th className="px-4 py-3">Método / Doc</th>
                          <th className="px-4 py-3">Adjunto</th>
                          <th className="px-4 py-3">Fecha / Usuario</th>
                          <th className="px-4 py-3 text-right">Monto</th>
                          <th className="px-4 py-3 text-right">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeDetalle.movimientos.map((mov) => (
                          <tr key={mov.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                  mov.tipo === 'INGRESO'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {mov.tipo === 'INGRESO' ? '+' : '-'} {mov.tipo}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-slate-900">{mov.categoriaNombre}</p>
                              <p className="text-slate-500">{mov.concepto}</p>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <p className="font-medium text-slate-800">
                                {CAJA_METODO_PAGO_LABELS[mov.metodoPago] || mov.metodoPago}
                              </p>
                              {mov.comprobanteRef && (
                                <p className="text-[11px] font-mono text-slate-400">
                                  {mov.comprobanteRef}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {mov.adjuntoUrl ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewAttachment({
                                      url: mov.adjuntoUrl,
                                      nombre: mov.adjuntoNombre || 'Adjunto',
                                      tipo: mov.adjuntoTipo,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-[#1D4ED8] hover:bg-blue-100 font-semibold text-[11px]"
                                >
                                  {mov.adjuntoTipo === 'pdf' ? (
                                    <FileText className="w-3.5 h-3.5" />
                                  ) : (
                                    <Paperclip className="w-3.5 h-3.5" />
                                  )}
                                  <span>{mov.adjuntoTipo === 'pdf' ? 'Ver PDF' : 'Ver Imagen'}</span>
                                </button>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                              <p>{formatDateTimePE(mov.createdAt)}</p>
                              <p className="text-[11px] text-slate-400">{mov.usuarioRegistro}</p>
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-mono font-bold whitespace-nowrap ${
                                mov.tipo === 'INGRESO' ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {mov.tipo === 'INGRESO' ? '+' : '-'} {formatPEN(mov.monto)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteMovimiento(mov.id)}
                                title="Eliminar movimiento"
                                aria-label="Eliminar movimiento"
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {activeSubTab === 'pedidos' && (
                <div className="overflow-x-auto">
                  {activeDetalle.pedidosAtendidos.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Todavía no hay pedidos atendidos registrados desde la apertura de este turno.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-3">Comprobante / Pedido</th>
                          <th className="px-4 py-3">Cliente</th>
                          <th className="px-4 py-3">Método</th>
                          <th className="px-4 py-3">Estado</th>
                          <th className="px-4 py-3">Fecha</th>
                          <th className="px-4 py-3 text-right">Ingreso Caja</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeDetalle.pedidosAtendidos.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                              {p.serie}-{formatSunatCorrelativo(p.correlativo)}
                              <span className="block text-[10px] font-normal text-slate-400">
                                {p.trackingCode}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-800">{p.customerName}</td>
                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                              {formatOrderPaymentLabel(p.paymentMethod)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-semibold text-[11px]">
                                {ORDER_STATUS_META[p.status]?.shortLabel || p.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                              {formatDateTimePE(p.createdAt)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                              + {formatPEN(p.montoCaja)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {activeSubTab === 'metodos' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">Método de Pago</th>
                        <th className="px-4 py-3 text-right">Pedidos Atendidos (+)</th>
                        <th className="px-4 py-3 text-right">Otros Ingresos (+)</th>
                        <th className="px-4 py-3 text-right">Egresos (-)</th>
                        <th className="px-4 py-3 text-right">Movimiento Neto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeDetalle.resumenMetodos.map((rm) => (
                        <tr key={rm.metodo} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-semibold text-slate-900">{rm.label}</td>
                          <td className="px-4 py-3 text-right font-mono text-emerald-700">
                            {formatPEN(rm.ingresosPedidos)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-blue-700">
                            {formatPEN(rm.ingresosManuales)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-rose-700">
                            {formatPEN(rm.egresos)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                            {formatPEN(rm.neto)}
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

        {/* HISTORIAL DE CAJAS */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Historial de Aperturas y Cierres de Caja
              </h3>
              <p className="text-xs text-slate-500">
                Consulta cualquier turno anterior para ver su detalle completo, sustento adjunto o imprimir el reporte.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {sesiones.length} {sesiones.length === 1 ? 'turno' : 'turnos'}
            </span>
          </div>

          {sesiones.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Aún no hay turnos de caja registrados. Abre tu primera caja arriba para comenzar.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Código / Local</th>
                    <th className="px-4 py-3">Apertura / Cierre</th>
                    <th className="px-4 py-3 text-right">Inicio</th>
                    <th className="px-4 py-3 text-right">Ingresos</th>
                    <th className="px-4 py-3 text-right">Egresos</th>
                    <th className="px-4 py-3 text-right">Esperado / Real</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sesiones.map((s) => {
                    const totalIngresos = Number(
                      (s.totalIngresosPedidos + s.totalIngresosManuales).toFixed(2)
                    );
                    const isBusy = loadingReportId === s.id;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-mono font-bold text-slate-900">{s.codigo}</p>
                          <p className="text-[11px] text-slate-500">{s.localNombre}</p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                          <p>
                            <span className="text-slate-400">Abr:</span>{' '}
                            {formatDateTimePE(s.fechaApertura)}
                          </p>
                          <p className="text-[11px]">
                            <span className="text-slate-400">Cie:</span>{' '}
                            {s.fechaCierre ? formatDateTimePE(s.fechaCierre) : 'En curso'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {formatPEN(s.montoInicial)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700 whitespace-nowrap">
                          + {formatPEN(totalIngresos)}
                          <span className="block text-[10px] font-normal text-slate-400">
                            {s.cantidadPedidosAtendidos} ped.
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-rose-700 whitespace-nowrap">
                          - {formatPEN(s.totalEgresos)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono whitespace-nowrap">
                          <p className="font-bold text-slate-900">{formatPEN(s.montoEsperado)}</p>
                          {s.estado === 'CERRADA' && s.montoCierreReal !== null && (
                            <p
                              className={`text-[11px] font-semibold ${
                                s.diferencia === 0
                                  ? 'text-emerald-700'
                                  : s.diferencia > 0
                                    ? 'text-blue-700'
                                    : 'text-rose-700'
                              }`}
                            >
                              Real: {formatPEN(s.montoCierreReal)} (
                              {s.diferencia > 0 ? '+' : ''}
                              {formatPEN(s.diferencia)})
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              s.estado === 'ABIERTA'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {s.estado}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleOpenReport(s.id, false)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                              <span>Detalle</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleOpenReport(s.id, true)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Imprimir</span>
                            </button>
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

      {/* DETAIL & PRINTABLE REPORT MODAL */}
      {reportDetalle && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/65 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto print:static print:bg-white print:p-0 print:overflow-visible"
          role="dialog"
          aria-modal="true"
          aria-label={`Reporte de Caja ${reportDetalle.codigo}`}
        >
          <div className="bg-white w-full max-w-4xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto print:border-none print:shadow-none print:rounded-none print:max-w-none">
            {/* Toolbar (hidden on print) */}
            <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div>
                <p className="text-[11px] text-slate-300 uppercase tracking-wider">
                  Reporte de Apertura y Cierre de Caja
                </p>
                <p className="font-mono text-sm font-semibold">
                  {reportDetalle.codigo} · {reportDetalle.localNombre} ({reportDetalle.estado})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1D4ED8] hover:bg-blue-600 text-white rounded-lg transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Reporte</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportDetalle(null)}
                  aria-label="Cerrar reporte"
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Report Body */}
            <div className="p-6 sm:p-8 space-y-6 text-slate-900 print:p-2">
              {/* Company & Shift Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div className="flex items-start gap-3">
                  {emisor?.logoUrl && (
                    <img
                      src={emisor.logoUrl}
                      alt={emisor.nombreComercial || emisor.razonSocial}
                      className="w-12 h-12 rounded-xl object-contain border border-slate-200 bg-white shrink-0"
                    />
                  )}
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      {emisor?.nombreComercial || emisor?.razonSocial || 'Reporte de Caja'}
                    </h2>
                    {emisor && (
                      <p className="text-xs text-slate-500">
                        RUC {emisor.ruc} · {emisor.direccion}
                      </p>
                    )}
                    <p className="text-xs font-semibold text-slate-700 mt-0.5">
                      Local: {reportDetalle.localNombre}
                    </p>
                  </div>
                </div>

                <div className="border border-slate-300 rounded-xl px-4 py-2.5 text-right shrink-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Arqueo de Caja
                  </p>
                  <p className="font-mono text-base font-bold text-slate-900">
                    {reportDetalle.codigo}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">
                    Estado: {reportDetalle.estado}
                  </p>
                </div>
              </div>

              {/* Shift Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div>
                  <p className="text-slate-500">
                    <strong className="text-slate-800">Apertura:</strong>{' '}
                    {formatDateTimePE(reportDetalle.fechaApertura)}
                  </p>
                  <p className="text-slate-500 mt-0.5">
                    <strong className="text-slate-800">Responsable apertura:</strong>{' '}
                    {reportDetalle.usuarioApertura}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">
                    <strong className="text-slate-800">Cierre:</strong>{' '}
                    {reportDetalle.fechaCierre
                      ? formatDateTimePE(reportDetalle.fechaCierre)
                      : 'Caja aún abierta (corte parcial)'}
                  </p>
                  <p className="text-slate-500 mt-0.5">
                    <strong className="text-slate-800">Responsable cierre:</strong>{' '}
                    {reportDetalle.usuarioCierre || '—'}
                  </p>
                </div>
              </div>

              {/* Main Accounting Totals */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="border border-slate-200 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-500">Inicio de Caja</p>
                  <p className="mt-1 font-mono text-base font-bold">
                    {formatPEN(reportDetalle.montoInicial)}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-emerald-700">
                    Pedidos Atendidos ({reportDetalle.cantidadPedidosAtendidos})
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-emerald-700">
                    + {formatPEN(reportDetalle.totalIngresosPedidos)}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-blue-700">
                    Ingresos Manuales
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-blue-700">
                    + {formatPEN(reportDetalle.totalIngresosManuales)}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-rose-700">Egresos</p>
                  <p className="mt-1 font-mono text-base font-bold text-rose-700">
                    - {formatPEN(reportDetalle.totalEgresos)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-900 text-white rounded-xl p-4 print:bg-slate-100 print:text-slate-900 print:border print:border-slate-300">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-300 print:text-slate-600">
                    Saldo Esperado en Caja
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-bold">
                    {formatPEN(reportDetalle.montoEsperado)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-300 print:text-slate-600">
                    Monto Contado al Cierre
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-bold">
                    {reportDetalle.montoCierreReal !== null
                      ? formatPEN(reportDetalle.montoCierreReal)
                      : 'Pendiente'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-300 print:text-slate-600">
                    Diferencia (Cuadre)
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-bold">
                    {reportDetalle.estado === 'CERRADA'
                      ? `${reportDetalle.diferencia > 0 ? '+' : ''}${formatPEN(reportDetalle.diferencia)}`
                      : '—'}
                  </p>
                </div>
              </div>

              {/* Payment Method Summary */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Resumen por Método de Pago
                </h4>
                <table className="w-full text-left text-xs border border-slate-200">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Método</th>
                      <th className="px-3 py-2 text-right">Pedidos (+)</th>
                      <th className="px-3 py-2 text-right">Otros Ingresos (+)</th>
                      <th className="px-3 py-2 text-right">Egresos (-)</th>
                      <th className="px-3 py-2 text-right">Neto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reportDetalle.resumenMetodos.map((rm) => (
                      <tr key={rm.metodo}>
                        <td className="px-3 py-2 font-semibold">{rm.label}</td>
                        <td className="px-3 py-2 text-right font-mono">
                          {formatPEN(rm.ingresosPedidos)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {formatPEN(rm.ingresosManuales)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {formatPEN(rm.egresos)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold">
                          {formatPEN(rm.neto)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Detailed Manual Movements (Ingresos & Egresos) */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Detalle de Ingresos Manuales y Egresos ({reportDetalle.movimientos.length})
                </h4>
                {reportDetalle.movimientos.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-slate-200 rounded-xl p-3">
                    Sin movimientos manuales registrados en este turno.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs border border-slate-200">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Tipo</th>
                        <th className="px-3 py-2">Categoría y Concepto</th>
                        <th className="px-3 py-2">Método / Ref</th>
                        <th className="px-3 py-2">Sustento</th>
                        <th className="px-3 py-2 text-right">Monto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportDetalle.movimientos.map((m) => (
                        <tr key={m.id}>
                          <td className="px-3 py-2 font-bold whitespace-nowrap">{m.tipo}</td>
                          <td className="px-3 py-2">
                            <span className="font-semibold">{m.categoriaNombre}:</span> {m.concepto}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {CAJA_METODO_PAGO_LABELS[m.metodoPago] || m.metodoPago}
                            {m.comprobanteRef ? ` · ${m.comprobanteRef}` : ''}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {m.adjuntoUrl ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewAttachment({
                                      url: m.adjuntoUrl,
                                      nombre: m.adjuntoNombre || 'Adjunto',
                                      tipo: m.adjuntoTipo,
                                    })
                                  }
                                  className="text-[#1D4ED8] font-semibold hover:underline print:hidden"
                                >
                                  {m.adjuntoTipo === 'pdf' ? 'Ver PDF' : 'Ver Imagen'}
                                </button>
                                <span className="hidden print:inline text-[11px] text-slate-600">
                                  Adjunto ({m.adjuntoTipo === 'pdf' ? 'PDF' : 'IMG'})
                                </span>
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold whitespace-nowrap">
                            {m.tipo === 'INGRESO' ? '+' : '-'} {formatPEN(m.monto)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Detailed Attended Orders */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Pedidos Atendidos en Turno ({reportDetalle.pedidosAtendidos.length})
                </h4>
                {reportDetalle.pedidosAtendidos.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-slate-200 rounded-xl p-3">
                    No se atendieron pedidos durante este turno.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs border border-slate-200">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Comprobante</th>
                        <th className="px-3 py-2">Cliente</th>
                        <th className="px-3 py-2">Método</th>
                        <th className="px-3 py-2">Fecha</th>
                        <th className="px-3 py-2 text-right">Ingreso</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportDetalle.pedidosAtendidos.map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2 font-mono font-semibold whitespace-nowrap">
                            {p.serie}-{formatSunatCorrelativo(p.correlativo)}
                          </td>
                          <td className="px-3 py-2">{p.customerName}</td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {formatOrderPaymentLabel(p.paymentMethod)}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {formatDateTimePE(p.createdAt)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold whitespace-nowrap">
                            {formatPEN(p.montoCaja)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {(reportDetalle.observacionesApertura || reportDetalle.observacionesCierre) && (
                <div className="border border-slate-200 rounded-xl p-3.5 text-xs space-y-1">
                  {reportDetalle.observacionesApertura && (
                    <p>
                      <strong>Obs. Apertura:</strong> {reportDetalle.observacionesApertura}
                    </p>
                  )}
                  {reportDetalle.observacionesCierre && (
                    <p>
                      <strong>Obs. Cierre:</strong> {reportDetalle.observacionesCierre}
                    </p>
                  )}
                </div>
              )}

              {/* Signatures for printed sheet */}
              <div className="pt-8 grid grid-cols-2 gap-10 text-center text-xs text-slate-600">
                <div className="border-t border-slate-400 pt-2">
                  <p className="font-semibold text-slate-900">
                    {reportDetalle.usuarioCierre || reportDetalle.usuarioApertura}
                  </p>
                  <p>Responsable de Caja</p>
                </div>
                <div className="border-t border-slate-400 pt-2">
                  <p className="font-semibold text-slate-900">Administración / V°B°</p>
                  <p>Conformidad de Arqueo</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* IN-APP ATTACHMENT PREVIEW MODAL (Images & PDF) */}
      {previewAttachment && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/75 backdrop-blur-[2px] p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`Vista previa de ${previewAttachment.nombre}`}
          onClick={() => setPreviewAttachment(null)}
        >
          <div
            className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
              <div className="flex items-center gap-2 min-w-0">
                {previewAttachment.tipo === 'pdf' ? (
                  <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                ) : (
                  <ImageIcon className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                )}
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {previewAttachment.nombre}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewAttachment.url}
                  download={previewAttachment.nombre}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-blue-700 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  aria-label="Cerrar vista previa"
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-100 flex-1 overflow-auto flex items-center justify-center">
              {previewAttachment.tipo === 'pdf' ? (
                <iframe
                  src={previewAttachment.url}
                  title={previewAttachment.nombre}
                  className="w-full h-[72vh] rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={previewAttachment.url}
                  alt={previewAttachment.nombre}
                  className="max-h-[75vh] w-auto rounded-xl object-contain bg-white border border-slate-200"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
