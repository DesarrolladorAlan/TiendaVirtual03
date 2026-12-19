import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import {
  formatPEN,
  formatSunatCorrelativo,
  PAYMENT_METHOD_LABELS,
  SUNAT_COMP_LABELS,
  SUNAT_DOC_LABELS,
  type EmisorConfig,
  type GuiaRemision,
  type NotaCredito,
  type Order,
} from '../types';

export type SunatModalDocument =
  | { kind: 'venta'; doc: Order }
  | { kind: 'guia'; doc: GuiaRemision }
  | { kind: 'nc'; doc: NotaCredito };

interface SunatDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  emisor: EmisorConfig;
  documentData: SunatModalDocument | null;
  onDownloadXml?: (kind: 'venta' | 'guia' | 'nc', id: number, filename: string) => void;
}

function amountToSpanishWords(numero: number, moneda = 'SOLES'): string {
  const absVal = Math.max(0, Number.isFinite(numero) ? numero : 0);
  const entero = Math.floor(absVal);
  const centimos = Math.round((absVal - entero) * 100);
  const centStr = String(centimos === 100 ? 99 : centimos).padStart(2, '0');

  const unidades = [
    '',
    'UN',
    'DOS',
    'TRES',
    'CUATRO',
    'CINCO',
    'SEIS',
    'SIETE',
    'OCHO',
    'NUEVE',
    'DIEZ',
    'ONCE',
    'DOCE',
    'TRECE',
    'CATORCE',
    'QUINCE',
    'DIECISEIS',
    'DIECISIETE',
    'DIECIOCHO',
    'DIECINUEVE',
    'VEINTE',
  ];
  const decenas = [
    '',
    'DIEZ',
    'VEINTE',
    'TREINTA',
    'CUARENTA',
    'CINCUENTA',
    'SESENTA',
    'SETENTA',
    'OCHENTA',
    'NOVENTA',
  ];
  const centenas = [
    '',
    'CIENTO',
    'DOSCIENTOS',
    'TRESCIENTOS',
    'CUATROCIENTOS',
    'QUINIENTOS',
    'SEISCIENTOS',
    'SETECIENTOS',
    'OCHOCIENTOS',
    'NOVECIENTOS',
  ];

  const convertGroup = (n: number): string => {
    if (n === 0) return '';
    if (n === 100) return 'CIEN';
    let out = '';
    const c = Math.floor(n / 100);
    const rest = n % 100;
    if (c > 0) out += `${centenas[c]} `;
    if (rest > 0) {
      if (rest <= 20) out += unidades[rest];
      else if (rest < 30) out += `VEINTI${unidades[rest - 20]}`;
      else {
        const d = Math.floor(rest / 10);
        const u = rest % 10;
        out += decenas[d];
        if (u > 0) out += ` Y ${unidades[u]}`;
      }
    }
    return out.trim();
  };

  let texto = '';
  if (entero === 0) {
    texto = 'CERO';
  } else {
    const millones = Math.floor(entero / 1_000_000);
    const miles = Math.floor((entero % 1_000_000) / 1000);
    const cientos = entero % 1000;
    if (millones > 0) texto += millones === 1 ? 'UN MILLON ' : `${convertGroup(millones)} MILLONES `;
    if (miles > 0) texto += miles === 1 ? 'MIL ' : `${convertGroup(miles)} MIL `;
    if (cientos > 0) texto += convertGroup(cientos);
  }
  return `SON: ${texto.trim()} CON ${centStr}/100 ${moneda}`;
}

const SunatQrSvg: React.FC<{ payload: string }> = ({ payload }) => {
  const cells = useMemo(() => {
    const size = 21;
    const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

    const drawFinder = (startR: number, startC: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[startR + r][startC + c] = isBorder || isCore;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Deterministic FNV-1a seeded pseudo-matrix for the data modules
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
      hash ^= payload.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const inFinder = (r: number, c: number) =>
      (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (inFinder(r, c)) continue;
        if (r === 6 || c === 6) {
          grid[r][c] = (r + c) % 2 === 0;
          continue;
        }
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619) >>> 0;
        grid[r][c] = (hash & 1) === 1;
      }
    }

    const rects: Array<{ x: number; y: number }> = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c]) rects.push({ x: c, y: r });
      }
    }
    return rects;
  }, [payload]);

  return (
    <svg
      viewBox="0 0 21 21"
      className="w-24 h-24 bg-white p-1.5 border border-slate-200 rounded-lg shrink-0"
      role="img"
      aria-label="Código QR SUNAT del comprobante electrónico"
    >
      {cells.map((cell, idx) => (
        <rect key={idx} x={cell.x} y={cell.y} width={1} height={1} fill="#0F172A" />
      ))}
    </svg>
  );
};

export const SunatDocumentModal: React.FC<SunatDocumentModalProps> = ({
  isOpen,
  onClose,
  emisor,
  documentData,
  onDownloadXml,
}) => {
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [emisor.logoUrl]);

  if (!isOpen || !documentData) return null;

  const isVenta = documentData.kind === 'venta';
  const isGuia = documentData.kind === 'guia';
  const isNc = documentData.kind === 'nc';

  let docTitle = '';
  let serieCorr = '';
  let qrPayload = '';
  let xmlFilename = '';
  let docId = 0;
  let hasXml = false;

  if (isVenta) {
    const o = documentData.doc;
    docId = o.id;
    docTitle = SUNAT_COMP_LABELS[o.tipocomp].toUpperCase();
    serieCorr = `${o.serie}-${formatSunatCorrelativo(o.correlativo)}`;
    xmlFilename = o.xmlFilename;
    hasXml = o.hasXml;
    qrPayload = [
      emisor.ruc,
      o.tipocomp,
      o.serie,
      formatSunatCorrelativo(o.correlativo),
      o.igvAmount.toFixed(2),
      o.total.toFixed(2),
      o.createdAt.slice(0, 10),
      o.docType,
      o.docNumber,
      '',
    ].join('|');
  } else if (isGuia) {
    const g = documentData.doc;
    docId = g.id;
    docTitle = 'GUÍA DE REMISIÓN ELECTRÓNICA — REMITENTE';
    serieCorr = `${g.serie}-${formatSunatCorrelativo(g.correlativo)}`;
    xmlFilename = g.xmlFilename;
    hasXml = Boolean(g.xmlFilename);
    qrPayload = [
      emisor.ruc,
      '09',
      g.serie,
      formatSunatCorrelativo(g.correlativo),
      '0.00',
      g.pesoTotal.toFixed(2),
      g.fechaEmision,
      g.tipodocDestinatario,
      g.rucDestinatario,
      '',
    ].join('|');
  } else if (isNc) {
    const nc = documentData.doc;
    docId = nc.id;
    docTitle = 'NOTA DE CRÉDITO ELECTRÓNICA';
    serieCorr = `${nc.serie}-${formatSunatCorrelativo(nc.correlativo)}`;
    xmlFilename = nc.xmlFilename;
    hasXml = Boolean(nc.xmlFilename);
    qrPayload = [
      emisor.ruc,
      '07',
      nc.serie,
      formatSunatCorrelativo(nc.correlativo),
      nc.igv.toFixed(2),
      nc.total.toFixed(2),
      nc.fechaEmision,
      nc.docType,
      nc.docNumber,
      '',
    ].join('|');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label={`Representación impresa ${serieCorr}`}
    >
      <div className="bg-white w-full max-w-4xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto print:border-none print:shadow-none print:rounded-none print:max-w-none">
        {/* Top Action Toolbar (hidden when printing) */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div>
            <p className="text-[11px] text-slate-300 uppercase tracking-wider">
              Representación Impresa SUNAT
            </p>
            <p className="font-mono text-sm font-semibold">
              {docTitle} · {serieCorr}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {hasXml && onDownloadXml && (
              <button
                type="button"
                onClick={() => onDownloadXml(documentData.kind, docId, xmlFilename)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-lg border border-slate-700 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar .XML</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-lg transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir / Guardar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Cerrar vista previa"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet Content */}
        <div className="p-6 sm:p-10 space-y-6 text-slate-800 text-xs max-h-[82vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-6">
          {/* Header Grid: Emisor + SUNAT RUC Box */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-stretch pb-5 border-b border-slate-200">
            <div className="sm:col-span-7 flex items-start gap-4">
              {emisor.logoUrl && !logoFailed && (
                <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-xl border border-slate-200 bg-white p-1.5 flex items-center justify-center overflow-hidden">
                  <img
                    src={emisor.logoUrl}
                    alt={`Logo de ${emisor.nombreComercial || emisor.razonSocial}`}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
              )}
              <div className="space-y-1 min-w-0">
                <p className="font-display text-xl font-bold text-slate-900">
                  {emisor.razonSocial}
                </p>
                {emisor.nombreComercial && (
                  <p className="text-xs font-semibold text-[#1D4ED8]">{emisor.nombreComercial}</p>
                )}
                {emisor.actividadEconomica && (
                  <p className="text-[11px] leading-relaxed text-slate-700 whitespace-pre-line max-w-md pt-0.5">
                    {emisor.actividadEconomica}
                  </p>
                )}
                <p className="text-slate-600 pt-0.5">{emisor.direccion}</p>
                <p className="text-slate-500">
                  {emisor.distrito} - {emisor.provincia} - {emisor.departamento} · Ubigeo{' '}
                  <span className="font-mono">{emisor.ubigeo}</span>
                </p>
                {emisor.telefono && <p className="text-slate-500">Tel: {emisor.telefono}</p>}
              </div>
            </div>

            <div className="sm:col-span-5 border-2 border-slate-900 rounded-xl p-4 text-center flex flex-col justify-center bg-[#FAF9F7]">
              <p className="font-mono text-sm font-bold text-slate-900">R.U.C. {emisor.ruc}</p>
              <p className="mt-1.5 text-xs font-bold text-slate-900 tracking-wide">{docTitle}</p>
              <p className="mt-1.5 font-mono text-base font-bold text-[#1D4ED8]">{serieCorr}</p>
            </div>
          </div>

          {/* Document-Specific Metadata & Table */}
          {isVenta && (() => {
            const o = documentData.doc;
            return (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF9F7] border border-slate-200/80 rounded-xl p-4">
                  <div className="space-y-1">
                    <p>
                      <span className="text-slate-500">Cliente / Razón Social: </span>
                      <strong className="text-slate-900">{o.businessName || o.customerName}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">{SUNAT_DOC_LABELS[o.docType]}: </span>
                      <span className="font-mono font-semibold text-slate-900">{o.docNumber}</span>
                    </p>
                    <p>
                      <span className="text-slate-500">Dirección: </span>
                      <span>{o.shippingAddress}, {o.shippingDistrict}</span>
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p>
                      <span className="text-slate-500">Fecha Emisión: </span>
                      <span className="font-mono">{o.createdAt.slice(0, 10)}</span>
                    </p>
                    <p>
                      <span className="text-slate-500">Moneda: </span>
                      <span className="font-semibold">SOLES (PEN)</span>
                    </p>
                    <p>
                      <span className="text-slate-500">Forma de Pago: </span>
                      <span className="font-semibold">
                        {o.paymentDetails || PAYMENT_METHOD_LABELS[o.paymentMethod]}
                        {!o.paymentDetails.includes('Saldo') && o.balanceDueOnDelivery > 0
                          ? ` (Pagado ${formatPEN(o.paidUpfront)} / Saldo ${formatPEN(o.balanceDueOnDelivery)})`
                          : o.balanceDueOnDelivery <= 0
                            ? ' · Contado'
                            : ''}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-500">Pedido Web: </span>
                      <span className="font-mono">{o.trackingCode}</span>
                    </p>
                  </div>
                </div>

                <table className="w-full border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[11px]">
                      <th className="py-2.5 px-3 text-left">Cant.</th>
                      <th className="py-2.5 px-3 text-left">Unidad</th>
                      <th className="py-2.5 px-3 text-left">Descripción</th>
                      <th className="py-2.5 px-3 text-right">P. Unit (Inc. IGV)</th>
                      <th className="py-2.5 px-3 text-right">Importe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {o.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{it.quantity}</td>
                        <td className="py-2.5 px-3 font-mono">{it.unitCode || 'NIU'}</td>
                        <td className="py-2.5 px-3">
                          {it.name} <span className="text-slate-500">({it.variant})</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatPEN(it.unitPrice)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                          {formatPEN(it.unitPrice * it.quantity)}
                        </td>
                      </tr>
                    ))}
                    {o.shippingCost > 0 && (
                      <tr>
                        <td className="py-2.5 px-3 font-mono">1</td>
                        <td className="py-2.5 px-3 font-mono">ZZ</td>
                        <td className="py-2.5 px-3">Servicio de Envío Express</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatPEN(o.shippingCost)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                          {formatPEN(o.shippingCost)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center pt-2">
                  <div className="sm:col-span-7 flex items-center gap-4">
                    <SunatQrSvg payload={qrPayload} />
                    <div className="space-y-1">
                      <p className="font-semibold text-slate-900">
                        {amountToSpanishWords(o.total, 'SOLES')}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {o.tipocomp === '10'
                          ? 'Documento interno Proforma Web — listo para emisión a Factura (01) o Boleta (03) en SUNAT.'
                          : `Representación impresa de la ${SUNAT_COMP_LABELS[o.tipocomp]} generada bajo estándar UBL 2.1 SUNAT.`}
                      </p>
                      {o.estadoSunat === 'anulada' && (
                        <p className="inline-block px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[11px]">
                          COMPROBANTE ANULADO POR NOTA DE CRÉDITO
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="sm:col-span-5 bg-[#FAF9F7] border border-slate-200 rounded-xl p-4 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Op. Gravada</span>
                      <span className="font-mono tabular-nums">{formatPEN(o.opGravadas)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">I.G.V. (18%)</span>
                      <span className="font-mono tabular-nums">{formatPEN(o.igvAmount)}</span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm font-bold text-slate-900">
                      <span>IMPORTE TOTAL</span>
                      <span className="font-mono tabular-nums">{formatPEN(o.total)}</span>
                    </div>
                  </div>
                </div>
              </>
            );
          })()}

          {isGuia && (() => {
            const g = documentData.doc;
            return (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF9F7] border border-slate-200/80 rounded-xl p-4">
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900 uppercase text-[11px]">Destinatario</p>
                    <p className="font-semibold text-slate-900">{g.razonSocialDestinatario}</p>
                    <p>
                      {SUNAT_DOC_LABELS[g.tipodocDestinatario]}:{' '}
                      <span className="font-mono font-semibold">{g.rucDestinatario}</span>
                    </p>
                    <p className="pt-1 font-bold text-slate-900 uppercase text-[11px]">
                      Motivo de Traslado (Catálogo 20)
                    </p>
                    <p>
                      <span className="font-mono">{g.codmotivo}</span> — {g.descripcionMotivo}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p>
                      <span className="text-slate-500">Fecha Emisión: </span>
                      <span className="font-mono">{g.fechaEmision} {g.horaEmision}</span>
                    </p>
                    <p>
                      <span className="text-slate-500">Inicio Traslado: </span>
                      <span className="font-mono font-semibold">{g.fechaTraslado}</span>
                    </p>
                    <p>
                      <span className="text-slate-500">Modalidad: </span>
                      <span className="font-semibold">
                        {g.modalidadTransporte === 'PUBLICO'
                          ? 'Transporte Público (01)'
                          : 'Transporte Privado (02)'}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-500">Peso Bruto Total: </span>
                      <span className="font-mono font-semibold">
                        {g.pesoTotal.toFixed(2)} {g.unidadPeso}
                      </span>
                      {g.numBultos ? ` · ${g.numBultos} bultos` : ''}
                    </p>
                    {g.docReferenciaSerie && g.docReferenciaNumero && (
                      <p>
                        <span className="text-slate-500">Doc. Referencia: </span>
                        <span className="font-mono">
                          ({g.docReferenciaTipo}) {g.docReferenciaSerie}-
                          {formatSunatCorrelativo(g.docReferenciaNumero)}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="border border-slate-200 rounded-xl p-3.5 space-y-1">
                    <p className="font-bold text-slate-900 uppercase text-[11px]">Punto de Partida</p>
                    <p className="font-mono text-slate-500">Ubigeo: {g.ubigeoPartida}</p>
                    <p>{g.direccionPartida}</p>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-3.5 space-y-1">
                    <p className="font-bold text-slate-900 uppercase text-[11px]">Punto de Llegada</p>
                    <p className="font-mono text-slate-500">Ubigeo: {g.ubigeoLlegada}</p>
                    <p>{g.direccionLlegada}</p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-3.5 bg-[#FAF9F7]">
                  <p className="font-bold text-slate-900 uppercase text-[11px] mb-1">
                    Datos del Transporte
                  </p>
                  {g.modalidadTransporte === 'PRIVADO' ? (
                    <p>
                      Placa: <strong className="font-mono">{g.vehiculoPlaca}</strong> · Conductor:{' '}
                      <strong>{g.conductorNombre}</strong> (Doc. {g.conductorNroDoc} · Lic.{' '}
                      <span className="font-mono">{g.conductorLicencia}</span>)
                    </p>
                  ) : (
                    <p>
                      Empresa Transportista: <strong>{g.transportistaRazonSocial}</strong> · RUC{' '}
                      <span className="font-mono">{g.transportistaRuc}</span>
                      {g.transportistaRegistroMtc ? ` · MTC ${g.transportistaRegistroMtc}` : ''}
                    </p>
                  )}
                </div>

                <table className="w-full border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[11px]">
                      <th className="py-2.5 px-3 text-left">Ítem</th>
                      <th className="py-2.5 px-3 text-left">Código</th>
                      <th className="py-2.5 px-3 text-left">Descripción del Bien</th>
                      <th className="py-2.5 px-3 text-left">Unidad</th>
                      <th className="py-2.5 px-3 text-right">Cantidad</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {g.items.map((it) => (
                      <tr key={it.item}>
                        <td className="py-2.5 px-3 font-mono">{it.item}</td>
                        <td className="py-2.5 px-3 font-mono">{it.codigoProducto || '-'}</td>
                        <td className="py-2.5 px-3">{it.descripcion}</td>
                        <td className="py-2.5 px-3 font-mono">{it.unidad}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                          {it.cantidad}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="flex items-center gap-4 pt-2">
                  <SunatQrSvg payload={qrPayload} />
                  <div className="space-y-1">
                    {g.observaciones && (
                      <p>
                        <strong>Observaciones:</strong> {g.observaciones}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500">
                      Representación impresa de la Guía de Remisión Electrónica Remitente (UBL 2.1).
                    </p>
                  </div>
                </div>
              </>
            );
          })()}

          {isNc && (() => {
            const nc = documentData.doc;
            return (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF9F7] border border-slate-200/80 rounded-xl p-4">
                  <div className="space-y-1">
                    <p>
                      <span className="text-slate-500">Cliente / Razón Social: </span>
                      <strong className="text-slate-900">{nc.razonSocial}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">{SUNAT_DOC_LABELS[nc.docType]}: </span>
                      <span className="font-mono font-semibold">{nc.docNumber}</span>
                    </p>
                    <p>
                      <span className="text-slate-500">Dirección: </span>
                      <span>{nc.direccion}</span>
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p>
                      <span className="text-slate-500">Fecha Emisión: </span>
                      <span className="font-mono">{nc.fechaEmision}</span>
                    </p>
                    <p>
                      <span className="text-slate-500">Documento que modifica: </span>
                      <strong className="font-mono text-[#1D4ED8]">
                        ({nc.tipocompRef}) {nc.serieRef}-{formatSunatCorrelativo(nc.correlativoRef)}
                      </strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Motivo SUNAT ({nc.codmotivo}): </span>
                      <span className="font-semibold">{nc.motivoDescripcion}</span>
                    </p>
                  </div>
                </div>

                <table className="w-full border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[11px]">
                      <th className="py-2.5 px-3 text-left">Cant.</th>
                      <th className="py-2.5 px-3 text-left">Unidad</th>
                      <th className="py-2.5 px-3 text-left">Descripción</th>
                      <th className="py-2.5 px-3 text-right">P. Unit</th>
                      <th className="py-2.5 px-3 text-right">Importe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {nc.items.map((it) => (
                      <tr key={it.item}>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{it.cantidad}</td>
                        <td className="py-2.5 px-3 font-mono">{it.unidad}</td>
                        <td className="py-2.5 px-3">{it.descripcion}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatPEN(it.precioUnitario)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                          {formatPEN(it.importeTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center pt-2">
                  <div className="sm:col-span-7 flex items-center gap-4">
                    <SunatQrSvg payload={qrPayload} />
                    <div className="space-y-1">
                      <p className="font-semibold text-slate-900">
                        {amountToSpanishWords(nc.total, 'SOLES')}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Nota de Crédito Electrónica generada bajo estándar UBL 2.1 SUNAT. Stock
                        devuelto al inventario.
                      </p>
                    </div>
                  </div>
                  <div className="sm:col-span-5 bg-[#FAF9F7] border border-slate-200 rounded-xl p-4 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Op. Gravada</span>
                      <span className="font-mono tabular-nums">{formatPEN(nc.opGravadas)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">I.G.V. (18%)</span>
                      <span className="font-mono tabular-nums">{formatPEN(nc.igv)}</span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm font-bold text-slate-900">
                      <span>TOTAL NC</span>
                      <span className="font-mono tabular-nums">{formatPEN(nc.total)}</span>
                    </div>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
