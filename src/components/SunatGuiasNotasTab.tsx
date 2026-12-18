import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  Plus,
  RotateCcw,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  formatPEN,
  formatSunatCorrelativo,
  SUNAT_GRE_MOTIVOS,
  SUNAT_NC_MOTIVOS,
  type EmisorConfig,
  type GuiaRemision,
  type NotaCredito,
  type Order,
  type Product,
  type SunatDocType,
  type SunatSeries,
  type UbigeoEntry,
} from '../types';
import type { SunatModalDocument } from './SunatDocumentModal';

interface SunatGuiasNotasTabProps {
  adminToken: string;
  emisor: EmisorConfig;
  series: SunatSeries[];
  ubigeos: UbigeoEntry[];
  orders: Order[];
  products: Product[];
  guias: GuiaRemision[];
  notasCredito: NotaCredito[];
  initialSubMode?: 'guia' | 'nc' | 'emisor';
  prefillGuiaOrder?: Order | null;
  prefillNcOrder?: Order | null;
  onRefreshAll: () => Promise<void>;
  onEmisorUpdated: (emisor: EmisorConfig) => void;
  onOpenModal: (doc: SunatModalDocument) => void;
  onDownloadXml: (kind: 'venta' | 'guia' | 'nc', id: number, filename: string) => void;
  onFeedback: (msg: string) => void;
}

export const SunatGuiasNotasTab: React.FC<SunatGuiasNotasTabProps> = ({
  adminToken,
  emisor,
  series,
  ubigeos,
  orders,
  products,
  guias,
  notasCredito,
  initialSubMode = 'guia',
  prefillGuiaOrder,
  prefillNcOrder,
  onRefreshAll,
  onEmisorUpdated,
  onOpenModal,
  onDownloadXml,
  onFeedback,
}) => {
  const [subMode, setSubMode] = useState<'guia' | 'nc' | 'emisor'>(initialSubMode);

  useEffect(() => {
    setSubMode(initialSubMode);
  }, [initialSubMode]);

  // --- Guía de Remisión (09) State ---
  const todayStr = new Date().toISOString().slice(0, 10);
  const greSeries = series.filter((s) => s.tipocomp === '09');
  const [guiaSerieId, setGuiaSerieId] = useState<string>('');
  const [fechaTraslado, setFechaTraslado] = useState(todayStr);
  const [codmotivo, setCodmotivo] = useState('01');
  const [modalidad, setModalidad] = useState<'PRIVADO' | 'PUBLICO'>('PRIVADO');
  const [pesoTotal, setPesoTotal] = useState('2.50');
  const [unidadPeso, setUnidadPeso] = useState<'KGM' | 'TNE'>('KGM');
  const [numBultos, setNumBultos] = useState('1');
  const [tipodocDest, setTipodocDest] = useState<SunatDocType>('6');
  const [rucDest, setRucDest] = useState('');
  const [razonDest, setRazonDest] = useState('');
  const [ubigeoPartida, setUbigeoPartida] = useState(emisor.ubigeo || '150122');
  const [dirPartida, setDirPartida] = useState(emisor.direccion);
  const [ubigeoLlegada, setUbigeoLlegada] = useState('150131');
  const [dirLlegada, setDirLlegada] = useState('');
  const [docRefTipo, setDocRefTipo] = useState('');
  const [docRefSerie, setDocRefSerie] = useState('');
  const [docRefNumero, setDocRefNumero] = useState('');
  const [vehiculoPlaca, setVehiculoPlaca] = useState('ABC-123');
  const [conductorDoc, setConductorDoc] = useState('45128930');
  const [conductorNombre, setConductorNombre] = useState('Carlos Ramos Vela');
  const [conductorLicencia, setConductorLicencia] = useState('Q45128930');
  const [transpRuc, setTranspRuc] = useState('');
  const [transpRazon, setTranspRazon] = useState('');
  const [transpMtc, setTranspMtc] = useState('');
  const [guiaObs, setGuiaObs] = useState('');
  const [guiaItems, setGuiaItems] = useState<
    Array<{ codigoProducto: string; descripcion: string; cantidad: number; unidad: string }>
  >([
    {
      codigoProducto: products[0]?.sku || 'MRV-001',
      descripcion: products[0]?.name || 'Mercadería general',
      cantidad: 1,
      unidad: 'NIU',
    },
  ]);
  const [savingGuia, setSavingGuia] = useState(false);

  const applyOrderToGuia = (o: Order) => {
    setTipodocDest(o.docType);
    setRucDest(o.docNumber);
    setRazonDest(o.businessName || o.customerName);
    setDirLlegada(`${o.shippingAddress}, ${o.shippingDistrict}`);
    setUbigeoPartida(emisor.ubigeo || '150122');
    setDirPartida(emisor.direccion);
    if (o.tipocomp === '01' || o.tipocomp === '03') {
      setDocRefTipo(o.tipocomp);
      setDocRefSerie(o.serie);
      setDocRefNumero(String(o.correlativo));
    } else {
      setDocRefTipo('');
      setDocRefSerie('');
      setDocRefNumero('');
    }
    setGuiaItems(
      o.items.map((it) => ({
        codigoProducto: String(it.productId),
        descripcion: `${it.name} (${it.variant})`,
        cantidad: it.quantity,
        unidad: 'NIU',
      }))
    );
    setGuiaObs(`Despacho correspondiente al pedido web ${o.trackingCode}`);
  };

  useEffect(() => {
    if (prefillGuiaOrder) {
      applyOrderToGuia(prefillGuiaOrder);
      setSubMode('guia');
    }
  }, [prefillGuiaOrder]);

  // SUNAT rule: motivo 14 clears reference document
  useEffect(() => {
    if (codmotivo === '14') {
      setDocRefTipo('');
      setDocRefSerie('');
      setDocRefNumero('');
    }
  }, [codmotivo]);

  // --- Nota de Crédito (07) State ---
  const eligibleInvoices = orders.filter(
    (o) => (o.tipocomp === '01' || o.tipocomp === '03') && o.estadoSunat !== 'anulada'
  );
  const [ncVentaRefId, setNcVentaRefId] = useState<string>(
    prefillNcOrder ? String(prefillNcOrder.id) : eligibleInvoices[0] ? String(eligibleInvoices[0].id) : ''
  );
  const [ncMotivo, setNcMotivo] = useState('01');
  const [ncMotivoExtra, setNcMotivoExtra] = useState('');
  const [savingNc, setSavingNc] = useState(false);

  useEffect(() => {
    if (prefillNcOrder) {
      setNcVentaRefId(String(prefillNcOrder.id));
      setSubMode('nc');
    } else if (!ncVentaRefId && eligibleInvoices[0]) {
      setNcVentaRefId(String(eligibleInvoices[0].id));
    }
  }, [prefillNcOrder, orders]);

  // --- Emisor SUNAT State ---
  const [emRuc, setEmRuc] = useState(emisor.ruc);
  const [emRazon, setEmRazon] = useState(emisor.razonSocial);
  const [emComercial, setEmComercial] = useState(emisor.nombreComercial);
  const [emDir, setEmDir] = useState(emisor.direccion);
  const [emUbigeo, setEmUbigeo] = useState(emisor.ubigeo);
  const [emDistrito, setEmDistrito] = useState(emisor.distrito);
  const [emProvincia, setEmProvincia] = useState(emisor.provincia);
  const [emDepto, setEmDepto] = useState(emisor.departamento);
  const [emTel, setEmTel] = useState(emisor.telefono);
  const [savingEmisor, setSavingEmisor] = useState(false);

  const handleSubmitGuia = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGuia(true);
    onFeedback('');
    try {
      const res = await fetch('/api/admin/guias', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          idserie: guiaSerieId ? Number(guiaSerieId) : null,
          fechaTraslado,
          codmotivo,
          modalidadTransporte: modalidad,
          pesoTotal: Number(pesoTotal),
          unidadPeso,
          numBultos: numBultos ? Number(numBultos) : null,
          tipodocDestinatario: tipodocDest,
          rucDestinatario: rucDest.trim(),
          razonSocialDestinatario: razonDest.trim(),
          ubigeoPartida,
          direccionPartida: dirPartida,
          ubigeoLlegada,
          direccionLlegada: dirLlegada,
          docReferenciaTipo: docRefTipo,
          docReferenciaSerie: docRefSerie,
          docReferenciaNumero: docRefNumero ? Number(docRefNumero) : null,
          vehiculoPlaca,
          conductorTipoDoc: '1',
          conductorNroDoc: conductorDoc,
          conductorNombre,
          conductorLicencia,
          transportistaRuc: transpRuc,
          transportistaRazonSocial: transpRazon,
          transportistaRegistroMtc: transpMtc,
          observaciones: guiaObs,
          items: guiaItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo emitir la Guía de Remisión.');
      onFeedback(
        `Guía de Remisión ${data.serie}-${formatSunatCorrelativo(data.correlativo)} emitida con XML UBL 2.1.`
      );
      await onRefreshAll();
      onOpenModal({ kind: 'guia', doc: data as GuiaRemision });
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Error al emitir Guía de Remisión.');
    } finally {
      setSavingGuia(false);
    }
  };

  const handleSubmitNc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ncVentaRefId) {
      onFeedback('Selecciona una Factura (01) o Boleta (03) emitida.');
      return;
    }
    setSavingNc(true);
    onFeedback('');
    try {
      const res = await fetch('/api/admin/notas-credito', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          ventaRefId: Number(ncVentaRefId),
          codmotivo: ncMotivo,
          motivoExtra: ncMotivoExtra.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo emitir la Nota de Crédito.');
      onFeedback(
        `Nota de Crédito ${data.serie}-${formatSunatCorrelativo(data.correlativo)} emitida. Stock restaurado al inventario.`
      );
      setNcMotivoExtra('');
      await onRefreshAll();
      onOpenModal({ kind: 'nc', doc: data as NotaCredito });
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Error al emitir Nota de Crédito.');
    } finally {
      setSavingNc(false);
    }
  };

  const handleSaveEmisor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmisor(true);
    onFeedback('');
    try {
      const res = await fetch('/api/admin/emisor', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          ruc: emRuc,
          razonSocial: emRazon,
          nombreComercial: emComercial,
          direccion: emDir,
          ubigeo: emUbigeo,
          distrito: emDistrito,
          provincia: emProvincia,
          departamento: emDepto,
          telefono: emTel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al actualizar datos del emisor.');
      onEmisorUpdated(data as EmisorConfig);
      onFeedback('Datos fiscales del emisor SUNAT actualizados.');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Error al guardar emisor.');
    } finally {
      setSavingEmisor(false);
    }
  };

  const selectedNcOrder = eligibleInvoices.find((o) => String(o.id) === ncVentaRefId) || null;
  const autoNcSeries = selectedNcOrder
    ? selectedNcOrder.tipocomp === '01'
      ? 'FC01'
      : 'BC01'
    : 'FC01 / BC01';

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-4">
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setSubMode('guia')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
              subMode === 'guia' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Truck className="w-3.5 h-3.5 text-[#1D4ED8]" />
            <span>Guía de Remisión (09)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('nc')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
              subMode === 'nc' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
            <span>Nota de Crédito (07)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('emisor')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
              subMode === 'emisor' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-slate-700" />
            <span>Emisor SUNAT</span>
          </button>
        </div>

        <p className="text-xs text-slate-500">
          RUC Emisor activo: <strong className="font-mono text-slate-800">{emisor.ruc}</strong> ·{' '}
          {emisor.razonSocial}
        </p>
      </div>

      {/* SUBMODE 1: Guía de Remisión Electrónica (09) */}
      {subMode === 'guia' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <form
            onSubmit={handleSubmitGuia}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Nueva Guía de Remisión Electrónica (09)
                </h2>
                <p className="text-xs text-slate-500">
                  Formato UBL 2.1 SUNAT · Catálogo 20 · Transporte Privado o Público
                </p>
              </div>
              <select
                value=""
                onChange={(e) => {
                  const found = orders.find((o) => String(o.id) === e.target.value);
                  if (found) applyOrderToGuia(found);
                }}
                className="px-3 py-1.5 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg text-slate-700"
              >
                <option value="">Cargar datos desde pedido/factura...</option>
                {orders
                  .filter((o) => o.estadoSunat !== 'convertida')
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.serie}-{formatSunatCorrelativo(o.correlativo)} · {o.customerName}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Serie GRE
                </label>
                <select
                  value={guiaSerieId}
                  onChange={(e) => setGuiaSerieId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl"
                >
                  {greSeries.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.serie} (sig. #{s.correlativo + 1})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Fecha inicio traslado
                </label>
                <input
                  type="date"
                  required
                  value={fechaTraslado}
                  onChange={(e) => setFechaTraslado(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Motivo (Catálogo 20)
                </label>
                <select
                  value={codmotivo}
                  onChange={(e) => setCodmotivo(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                >
                  {SUNAT_GRE_MOTIVOS.map((m) => (
                    <option key={m.codigo} value={m.codigo}>
                      {m.codigo} - {m.descripcion}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Destinatario */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tipo Doc. Dest.
                </label>
                <select
                  value={tipodocDest}
                  onChange={(e) => setTipodocDest(e.target.value as SunatDocType)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                >
                  <option value="6">RUC (6)</option>
                  <option value="1">DNI (1)</option>
                  <option value="4">CE (4)</option>
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  N° Documento
                </label>
                <input
                  type="text"
                  required
                  value={rucDest}
                  onChange={(e) => setRucDest(e.target.value)}
                  placeholder="20604519821"
                  className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Razón Social / Nombre Destinatario
                </label>
                <input
                  type="text"
                  required
                  value={razonDest}
                  onChange={(e) => setRazonDest(e.target.value)}
                  placeholder="Cliente o empresa destinataria"
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            {/* Partida y Llegada con Ubigeos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-slate-200/80 space-y-2">
                <p className="text-[11px] font-semibold text-slate-800">Punto de Partida</p>
                <select
                  value={ubigeoPartida}
                  onChange={(e) => setUbigeoPartida(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  {ubigeos.map((u) => (
                    <option key={`p-${u.ubigeo}`} value={u.ubigeo}>
                      {u.ubigeo} - {u.distrito} ({u.departamento})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={dirPartida}
                  onChange={(e) => setDirPartida(e.target.value)}
                  placeholder="Dirección de partida"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-slate-200/80 space-y-2">
                <p className="text-[11px] font-semibold text-slate-800">Punto de Llegada</p>
                <select
                  value={ubigeoLlegada}
                  onChange={(e) => setUbigeoLlegada(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  {ubigeos.map((u) => (
                    <option key={`l-${u.ubigeo}`} value={u.ubigeo}>
                      {u.ubigeo} - {u.distrito} ({u.departamento})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={dirLlegada}
                  onChange={(e) => setDirLlegada(e.target.value)}
                  placeholder="Dirección exacta de llegada"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {/* Doc Referencia + Peso */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Doc. Ref Tipo
                </label>
                <select
                  disabled={codmotivo === '14'}
                  value={docRefTipo}
                  onChange={(e) => setDocRefTipo(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl disabled:opacity-50"
                >
                  <option value="">Ninguno</option>
                  <option value="01">Factura (01)</option>
                  <option value="03">Boleta (03)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Serie Ref
                </label>
                <input
                  type="text"
                  disabled={codmotivo === '14'}
                  value={docRefSerie}
                  onChange={(e) => setDocRefSerie(e.target.value)}
                  placeholder="F001"
                  className="w-full px-2.5 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  N° Ref
                </label>
                <input
                  type="number"
                  disabled={codmotivo === '14'}
                  value={docRefNumero}
                  onChange={(e) => setDocRefNumero(e.target.value)}
                  placeholder="1"
                  className="w-full px-2.5 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Peso Total ({unidadPeso})
                </label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    required
                    value={pesoTotal}
                    onChange={(e) => setPesoTotal(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl"
                  />
                  <select
                    value={unidadPeso}
                    onChange={(e) => setUnidadPeso(e.target.value as 'KGM' | 'TNE')}
                    className="px-1.5 py-2 text-[11px] bg-[#FAF9F7] border border-slate-200 rounded-xl"
                  >
                    <option value="KGM">KGM</option>
                    <option value="TNE">TNE</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  N° Bultos
                </label>
                <input
                  type="number"
                  min="1"
                  value={numBultos}
                  onChange={(e) => setNumBultos(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            {/* Modalidad Transporte Privado vs Público */}
            <div className="p-4 rounded-xl bg-[#FAF9F7] border border-slate-200/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">Modalidad de Transporte</p>
                <div className="inline-flex p-0.5 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setModalidad('PRIVADO')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                      modalidad === 'PRIVADO' ? 'bg-white text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    Privado (02)
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalidad('PUBLICO')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                      modalidad === 'PUBLICO' ? 'bg-white text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    Público (01)
                  </button>
                </div>
              </div>

              {modalidad === 'PRIVADO' ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    required
                    value={vehiculoPlaca}
                    onChange={(e) => setVehiculoPlaca(e.target.value)}
                    placeholder="Placa (ej. ABC-123)"
                    className="px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={conductorDoc}
                    onChange={(e) => setConductorDoc(e.target.value)}
                    placeholder="DNI Conductor"
                    className="px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={conductorNombre}
                    onChange={(e) => setConductorNombre(e.target.value)}
                    placeholder="Nombre completo"
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={conductorLicencia}
                    onChange={(e) => setConductorLicencia(e.target.value)}
                    placeholder="N° Licencia"
                    className="px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={transpRuc}
                    onChange={(e) => setTranspRuc(e.target.value)}
                    placeholder="RUC Transportista (11 dígitos)"
                    className="px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={transpRazon}
                    onChange={(e) => setTranspRazon(e.target.value)}
                    placeholder="Razón Social Transportista"
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={transpMtc}
                    onChange={(e) => setTranspMtc(e.target.value)}
                    placeholder="Registro MTC (opcional)"
                    className="px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              )}
            </div>

            {/* Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-900">Bienes a trasladar</p>
                <button
                  type="button"
                  onClick={() =>
                    setGuiaItems((prev) => [
                      ...prev,
                      { codigoProducto: 'ITEM', descripcion: '', cantidad: 1, unidad: 'NIU' },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar ítem</span>
                </button>
              </div>
              {guiaItems.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={it.codigoProducto}
                    onChange={(e) => {
                      const next = [...guiaItems];
                      next[idx].codigoProducto = e.target.value;
                      setGuiaItems(next);
                    }}
                    placeholder="Cód."
                    className="col-span-2 px-2.5 py-1.5 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={it.descripcion}
                    onChange={(e) => {
                      const next = [...guiaItems];
                      next[idx].descripcion = e.target.value;
                      setGuiaItems(next);
                    }}
                    placeholder="Descripción del bien"
                    className="col-span-6 px-2.5 py-1.5 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
                  />
                  <input
                    type="number"
                    min="1"
                    required
                    value={it.cantidad}
                    onChange={(e) => {
                      const next = [...guiaItems];
                      next[idx].cantidad = Number(e.target.value);
                      setGuiaItems(next);
                    }}
                    className="col-span-2 px-2.5 py-1.5 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={it.unidad}
                    onChange={(e) => {
                      const next = [...guiaItems];
                      next[idx].unidad = e.target.value;
                      setGuiaItems(next);
                    }}
                    className="col-span-1 px-2 py-1.5 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                  />
                  {guiaItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setGuiaItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 p-1.5 text-slate-400 hover:text-rose-600"
                      aria-label="Quitar ítem"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <input
              type="text"
              value={guiaObs}
              onChange={(e) => setGuiaObs(e.target.value)}
              placeholder="Observaciones adicionales (opcional)"
              className="w-full px-3.5 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
            />

            <button
              type="submit"
              disabled={savingGuia}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 rounded-xl transition-colors"
            >
              {savingGuia ? 'Generando Guía GRE...' : 'Emitir Guía de Remisión Electrónica (09)'}
            </button>
          </form>

          {/* Emitted GREs List */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Guías Emitidas ({guias.length})
              </h3>
            </div>
            {guias.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Aún no has emitido Guías de Remisión Electrónica.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {guias.map((g) => (
                  <div key={g.id} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#1D4ED8]">
                        {g.serie}-{formatSunatCorrelativo(g.correlativo)}
                      </span>
                      <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                        {g.modalidadTransporte}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900">
                      {g.razonSocialDestinatario} ({g.rucDestinatario})
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Traslado: {g.fechaTraslado} · {g.pesoTotal} {g.unidadPeso} · Motivo {g.codmotivo}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind: 'guia', doc: g })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 bg-[#FAF9F7] hover:bg-slate-100 border border-slate-200 rounded-lg"
                      >
                        <FileText className="w-3 h-3" />
                        <span>Ver PDF / QR</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadXml('guia', g.id, g.xmlFilename)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#1D4ED8] bg-[#1D4ED8]/8 hover:bg-[#1D4ED8]/15 rounded-lg"
                      >
                        <Download className="w-3 h-3" />
                        <span>XML</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBMODE 2: Nota de Crédito Electrónica (07) */}
      {subMode === 'nc' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <form
            onSubmit={handleSubmitNc}
            className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <div className="pb-3 border-b border-slate-100">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Emitir Nota de Crédito Electrónica (07)
              </h2>
              <p className="text-xs text-slate-500">
                Anula o devuelve Factura (FC01) o Boleta (BC01) y restaura el stock automáticamente.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Comprobante SUNAT a modificar
              </label>
              <select
                required
                value={ncVentaRefId}
                onChange={(e) => setNcVentaRefId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
              >
                <option value="">Selecciona Factura (01) o Boleta (03)...</option>
                {eligibleInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.tipocomp === '01' ? 'Factura' : 'Boleta'} {inv.serie}-
                    {formatSunatCorrelativo(inv.correlativo)} · {inv.businessName || inv.customerName}{' '}
                    ({formatPEN(inv.total)})
                  </option>
                ))}
              </select>
            </div>

            {selectedNcOrder && (
              <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-slate-200/80 text-xs space-y-1">
                <p>
                  Serie Nota de Crédito asignada:{' '}
                  <strong className="font-mono text-[#1D4ED8]">{autoNcSeries}</strong>
                </p>
                <p>
                  Cliente: <strong>{selectedNcOrder.businessName || selectedNcOrder.customerName}</strong>{' '}
                  (<span className="font-mono">{selectedNcOrder.docNumber}</span>)
                </p>
                <p>
                  Importe a acreditar:{' '}
                  <strong className="font-mono">{formatPEN(selectedNcOrder.total)}</strong> (incluye{' '}
                  {selectedNcOrder.items.reduce((acc, it) => acc + it.quantity, 0)} uds.)
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Motivo SUNAT (Catálogo 09)
              </label>
              <select
                value={ncMotivo}
                onChange={(e) => setNcMotivo(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
              >
                {SUNAT_NC_MOTIVOS.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.codigo} - {m.descripcion}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Sustento / Detalle adicional (opcional)
              </label>
              <input
                type="text"
                value={ncMotivoExtra}
                onChange={(e) => setNcMotivoExtra(e.target.value)}
                placeholder="Ej. Devolución solicitada por el cliente"
                className="w-full px-3.5 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
              />
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Al emitir la Nota de Crédito se devolverá el stock de los ítems al catálogo y el
              comprobante referenciado pasará a estado <strong>ANULADA</strong>.
            </div>

            <button
              type="submit"
              disabled={savingNc || !ncVentaRefId}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 rounded-xl transition-colors"
            >
              {savingNc ? 'Emitiendo Nota de Crédito...' : 'Emitir Nota de Crédito Electrónica (07)'}
            </button>
          </form>

          {/* Emitted NCs List */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Notas de Crédito Emitidas ({notasCredito.length})
              </h3>
            </div>
            {notasCredito.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Aún no hay Notas de Crédito emitidas.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {notasCredito.map((nc) => (
                  <div key={nc.id} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-rose-700">
                        {nc.serie}-{formatSunatCorrelativo(nc.correlativo)}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {formatPEN(nc.total)}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900">
                      {nc.razonSocial} ({nc.docNumber})
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Modifica a{' '}
                      <span className="font-mono">
                        {nc.serieRef}-{formatSunatCorrelativo(nc.correlativoRef)}
                      </span>{' '}
                      · Motivo {nc.codmotivo}: {nc.motivoDescripcion}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind: 'nc', doc: nc })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 bg-[#FAF9F7] hover:bg-slate-100 border border-slate-200 rounded-lg"
                      >
                        <FileText className="w-3 h-3" />
                        <span>Ver PDF / QR</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadXml('nc', nc.id, nc.xmlFilename)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#1D4ED8] bg-[#1D4ED8]/8 hover:bg-[#1D4ED8]/15 rounded-lg"
                      >
                        <Download className="w-3 h-3" />
                        <span>XML</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBMODE 3: Emisor SUNAT Config */}
      {subMode === 'emisor' && (
        <form
          onSubmit={handleSaveEmisor}
          className="max-w-2xl bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <FileCheck2 className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Datos Fiscales del Emisor SUNAT
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">RUC Emisor</label>
              <input
                type="text"
                required
                value={emRuc}
                onChange={(e) => setEmRuc(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre Comercial
              </label>
              <input
                type="text"
                value={emComercial}
                onChange={(e) => setEmComercial(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Razón Social</label>
            <input
              type="text"
              required
              value={emRazon}
              onChange={(e) => setEmRazon(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Dirección Fiscal
            </label>
            <input
              type="text"
              required
              value={emDir}
              onChange={(e) => setEmDir(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ubigeo</label>
              <input
                type="text"
                required
                maxLength={6}
                value={emUbigeo}
                onChange={(e) => setEmUbigeo(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Distrito</label>
              <input
                type="text"
                value={emDistrito}
                onChange={(e) => setEmDistrito(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Provincia</label>
              <input
                type="text"
                value={emProvincia}
                onChange={(e) => setEmProvincia(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
              <input
                type="text"
                value={emTel}
                onChange={(e) => setEmTel(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingEmisor}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{savingEmisor ? 'Guardando...' : 'Guardar configuración del emisor'}</span>
          </button>
        </form>
      )}
    </div>
  );
};
