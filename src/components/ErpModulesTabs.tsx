import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRightLeft,
  Ban,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Edit3,
  FilePlus2,
  HandCoins,
  Loader2,
  Package,
  Plus,
  Search,
  ShieldAlert,
  ShoppingCart,
  Store,
  Trash2,
  Truck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  buildLocalSunatSeries,
  formatPEN,
  formatSunatCorrelativo,
  PRODUCT_UNITS_META,
  SUNAT_DOC_LABELS,
  type ClienteErp,
  type CompraErp,
  type ConductorErp,
  type CreditoErp,
  type DocumentoLookupResult,
  type EmisorConfig,
  type KardexMovimiento,
  type Order,
  type PagoRecibido,
  type PaymentMethod,
  type Product,
  type ProductUnitCode,
  type ProveedorErp,
  type StoreLocal,
  type SunatDocType,
  type TransportistaErp,
  type TrasladoErp,
  type UserRole,
  type UsuarioErp,
} from '../types';
import type { SunatModalDocument } from './SunatDocumentModal';
import { ProductIncrementalSearch } from './ProductIncrementalSearch';

export type ErpSectionId =
  | 'indicadores'
  | 'caja'
  | 'productos'
  | 'pedidos'
  | 'pos_proforma'
  | 'guias_notas'
  | 'pagos_recibidos'
  | 'creditos_registro'
  | 'creditos_consulta'
  | 'creditos_vencimientos'
  | 'compras'
  | 'stock_general'
  | 'kardex'
  | 'locales'
  | 'traslados'
  | 'clientes'
  | 'proveedores'
  | 'transportistas'
  | 'usuarios'
  | 'reclamaciones'
  | 'formas_pago'
  | 'hostinger';

interface ErpModulesProps {
  section: ErpSectionId;
  adminToken: string;
  currentUserRole?: UserRole;
  currentUserId?: number | null;
  products: Product[];
  orders: Order[];
  locales: StoreLocal[];
  emisor: EmisorConfig | null;
  onRefreshAll: () => Promise<void>;
  onOpenDocModal: (doc: SunatModalDocument) => void;
  onFeedback: (msg: string) => void;
}

export const ErpModulesTabs: React.FC<ErpModulesProps> = ({
  section,
  adminToken,
  currentUserRole = 'vendedor',
  currentUserId = null,
  products,
  orders,
  locales,
  onRefreshAll,
  onOpenDocModal,
  onFeedback,
}) => {
  const [clientes, setClientes] = useState<ClienteErp[]>([]);
  const [proveedores, setProveedores] = useState<ProveedorErp[]>([]);
  const [transportistas, setTransportistas] = useState<TransportistaErp[]>([]);
  const [conductores, setConductores] = useState<ConductorErp[]>([]);
  const [compras, setCompras] = useState<CompraErp[]>([]);
  const [kardex, setKardex] = useState<KardexMovimiento[]>([]);
  const [pagos, setPagos] = useState<PagoRecibido[]>([]);
  const [creditos, setCreditos] = useState<CreditoErp[]>([]);
  const [traslados, setTraslados] = useState<TrasladoErp[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioErp[]>([]);
  const [loading, setLoading] = useState(false);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    }),
    [adminToken]
  );

  const loadSectionData = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const fetchJson = async <T,>(url: string): Promise<T | null> => {
        const res = await fetch(url, { headers: { Authorization: `Bearer ${adminToken}` } });
        return res.ok ? ((await res.json()) as T) : null;
      };

      if (section === 'clientes' || section === 'pos_proforma') {
        const data = await fetchJson<ClienteErp[]>('/api/admin/clientes');
        if (data) setClientes(data);
      }
      if (section === 'proveedores' || section === 'compras') {
        const data = await fetchJson<ProveedorErp[]>('/api/admin/proveedores');
        if (data) setProveedores(data);
      }
      if (section === 'transportistas') {
        const [t, c] = await Promise.all([
          fetchJson<TransportistaErp[]>('/api/admin/transportistas'),
          fetchJson<ConductorErp[]>('/api/admin/conductores'),
        ]);
        if (t) setTransportistas(t);
        if (c) setConductores(c);
      }
      if (section === 'compras') {
        const data = await fetchJson<CompraErp[]>('/api/admin/compras');
        if (data) setCompras(data);
      }
      if (section === 'kardex') {
        const data = await fetchJson<KardexMovimiento[]>('/api/admin/kardex');
        if (data) setKardex(data);
      }
      if (section === 'pagos_recibidos') {
        const data = await fetchJson<PagoRecibido[]>('/api/admin/pagos-recibidos');
        if (data) setPagos(data);
      }
      if (
        section === 'creditos_registro' ||
        section === 'creditos_consulta' ||
        section === 'creditos_vencimientos'
      ) {
        const data = await fetchJson<CreditoErp[]>('/api/admin/creditos');
        if (data) setCreditos(data);
      }
      if (section === 'traslados') {
        const data = await fetchJson<TrasladoErp[]>('/api/admin/traslados');
        if (data) setTraslados(data);
      }
      if (section === 'usuarios') {
        if (currentUserRole === 'vendedor') {
          setUsuarios([]);
          return;
        }
        const data = await fetchJson<UsuarioErp[]>('/api/admin/usuarios');
        if (data) setUsuarios(data);
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken, section, currentUserRole]);

  useEffect(() => {
    loadSectionData();
  }, [loadSectionData]);

  // -------------------------------------------------------------------------
  // 1. POS / Nueva Proforma, Boleta o Factura Directa
  // -------------------------------------------------------------------------
  const [posComp, setPosComp] = useState<'10' | '03' | '01'>('10');
  const [posDocType, setPosDocType] = useState<SunatDocType>('1');
  const [posDocNumber, setPosDocNumber] = useState('');
  const [posName, setPosName] = useState('');
  const [posDireccion, setPosDireccion] = useState('');
  const [posUbigeo, setPosUbigeo] = useState('');
  const [posLocalId, setPosLocalId] = useState<number>(locales[0]?.id || 1);
  const [posFormaPago, setPosFormaPago] = useState<'Contado' | 'Credito'>('Contado');
  const [posPagos, setPosPagos] = useState<
    Array<{ id: number; metodo: PaymentMethod; monto: string; nroOperacion: string }>
  >([{ id: 1, metodo: 'contra_entrega', monto: '', nroOperacion: '' }]);
  const [posPagosManual, setPosPagosManual] = useState(false);
  const [posCuotas, setPosCuotas] = useState('3');
  const [posFrecuencia, setPosFrecuencia] = useState<'semanal' | 'quincenal' | 'mensual'>('mensual');
  const [posItems, setPosItems] = useState<
    Array<{
      rowId: string;
      productId: number;
      quantity: number;
      unitCode: ProductUnitCode;
      unitFactor: number;
      unitPrice: number;
    }>
  >([]);
  const [posSelProd, setPosSelProd] = useState<number>(products[0]?.id || 0);
  const [posSelQty, setPosSelQty] = useState('1');
  const [posLookupBusy, setPosLookupBusy] = useState(false);

  const addPosProductRow = (prod: Product, qtyToAdd: number) => {
    const qty = Math.max(1, Math.floor(qtyToAdd || 1));
    const defaultUnit: ProductUnitCode = prod.unitCode || 'NIU';
    const defaultFactor =
      defaultUnit === 'BX'
        ? Math.max(1, prod.unitsPerPack || 12)
        : PRODUCT_UNITS_META[defaultUnit].defaultFactor;
    const defaultPrice = Number(prod.price.toFixed(2));

    setPosItems((prev) => {
      const idx = prev.findIndex((x) => x.productId === prod.id && x.unitCode === defaultUnit);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + qty };
        return copy;
      }
      return [
        ...prev,
        {
          rowId: `${prod.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: prod.id,
          quantity: qty,
          unitCode: defaultUnit,
          unitFactor: defaultFactor,
          unitPrice: defaultPrice,
        },
      ];
    });
  };

  const posTotalAmount = posItems.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0);

  // Mantener sincronizado el monto único cuando el usuario aún no personalizó pagos parciales
  useEffect(() => {
    if (!posPagosManual && posPagos.length === 1 && posFormaPago === 'Contado') {
      const nextVal = posTotalAmount > 0 ? posTotalAmount.toFixed(2) : '';
      setPosPagos((prev) =>
        prev.length === 1 && prev[0].monto !== nextVal ? [{ ...prev[0], monto: nextVal }] : prev
      );
    }
  }, [posTotalAmount, posPagosManual, posPagos.length, posFormaPago]);

  const handlePosDocLookup = async (overrideType?: SunatDocType, overrideNum?: string) => {
    const t = overrideType || posDocType;
    const n = (overrideNum || posDocNumber).trim();
    if (n.length < 8) return;
    setPosLookupBusy(true);
    try {
      const res = await fetch('/api/consulta-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipodoc: t, nrodoc: n }),
      });
      const data = (await res.json()) as DocumentoLookupResult;
      if (data.found) {
        setPosName(data.nombreCompleto || data.razonSocial);
        if (data.direccion) setPosDireccion(data.direccion);
        if (data.ubigeo) setPosUbigeo(data.ubigeo);
        onFeedback(`Datos cargados desde ${data.source}: ${data.nombreCompleto || data.razonSocial}`);
      } else {
        onFeedback('No se encontraron datos automáticos; ingresa manualmente.');
      }
    } finally {
      setPosLookupBusy(false);
    }
  };

  const handleCreateStaffSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (posItems.length === 0) {
      onFeedback('Agrega al menos un producto al comprobante.');
      return;
    }
    const formasPagoPayload = posPagos
      .map((fp) => ({
        metodo: fp.metodo,
        monto: Number(fp.monto || 0),
        nroOperacion: fp.nroOperacion.trim(),
      }))
      .filter((fp) => fp.monto > 0);

    const sumPagos = formasPagoPayload.reduce((acc, fp) => acc + fp.monto, 0);
    if (sumPagos - posTotalAmount > 0.01) {
      onFeedback(
        `La suma de los pagos (${formatPEN(sumPagos)}) no puede superar el total (${formatPEN(posTotalAmount)}).`
      );
      return;
    }

    const res = await fetch('/api/admin/staff-sales', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        tipocomp: posComp,
        docType: posDocType,
        docNumber: posDocNumber,
        businessName: posName,
        direccion: posDireccion,
        ubigeo: posUbigeo,
        localId: posLocalId,
        formaPago: posFormaPago,
        metodoPago: formasPagoPayload[0]?.metodo || 'contra_entrega',
        formasPago: formasPagoPayload,
        cuotas: Number(posCuotas || 1),
        frecuencia: posFrecuencia,
        cuotaInicial: sumPagos,
        items: posItems.map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
          unitCode: it.unitCode,
          unitFactor: it.unitFactor,
          unitPrice: it.unitPrice,
        })),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al emitir documento.');
      return;
    }
    setPosItems([]);
    setPosDocNumber('');
    setPosName('');
    setPosDireccion('');
    setPosUbigeo('');
    setPosPagos([{ id: Date.now(), metodo: 'contra_entrega', monto: '', nroOperacion: '' }]);
    setPosPagosManual(false);
    await onRefreshAll();
    onOpenDocModal({ kind: 'venta', doc: data as Order });
    onFeedback(`Documento ${data.serie}-${formatSunatCorrelativo(data.correlativo)} emitido.`);
  };

  // -------------------------------------------------------------------------
  // 2. Pagos Recibidos State
  // -------------------------------------------------------------------------
  const [pagoFilter, setPagoFilter] = useState('');
  const [pagoOrderId, setPagoOrderId] = useState<string>('');
  const [pagoMonto, setPagoMonto] = useState('');
  const [pagoMetodo, setPagoMetodo] = useState('Efectivo');
  const [pagoObs, setPagoObs] = useState('');

  const handleAddPago = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/pagos-recibidos', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        orderId: Number(pagoOrderId),
        monto: Number(pagoMonto),
        metodoPago: pagoMetodo,
        observacion: pagoObs,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al registrar cobro.');
      return;
    }
    setPagoMonto('');
    setPagoObs('');
    await Promise.all([loadSectionData(), onRefreshAll()]);
    onFeedback('Cobro registrado y saldo del pedido actualizado.');
  };

  // -------------------------------------------------------------------------
  // 3. Créditos State
  // -------------------------------------------------------------------------
  const [credOrderId, setCredOrderId] = useState('');
  const [credInicial, setCredInicial] = useState('0');
  const [credCuotas, setCredCuotas] = useState('3');
  const [credFreq, setCredFreq] = useState<'semanal' | 'quincenal' | 'mensual'>('mensual');

  const handleCreateCredito = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/creditos', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        orderId: Number(credOrderId),
        cuotaInicial: Number(credInicial || 0),
        numCuotas: Number(credCuotas || 1),
        frecuencia: credFreq,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al registrar crédito.');
      return;
    }
    await loadSectionData();
    onFeedback(`Crédito #${data.id} generado con ${data.numCuotas} cuotas.`);
  };

  const handlePayCuota = async (creditoId: number, cuotaId: number, monto: number) => {
    const res = await fetch(`/api/admin/creditos/${creditoId}/pagar`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ cuotaId, monto, metodoPago: 'Efectivo' }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al pagar cuota.');
      return;
    }
    await loadSectionData();
    onFeedback(`Cuota abonada al crédito #${creditoId}.`);
  };

  // -------------------------------------------------------------------------
  // 4. Compras State
  // -------------------------------------------------------------------------
  const [compTipoDoc, setCompTipoDoc] = useState('Factura');
  const [compSerie, setCompSerie] = useState('F001');
  const [compNumero, setCompNumero] = useState('');
  const [compProvId, setCompProvId] = useState('');
  const [compLocalId, setCompLocalId] = useState<number>(locales[0]?.id || 1);
  const [compItems, setCompItems] = useState<
    Array<{ productId: number; cantidad: number; precioConIgv: number }>
  >([]);
  const [compProdId, setCompProdId] = useState<number>(products[0]?.id || 0);
  const [compQty, setCompQty] = useState('5');
  const [compPrice, setCompPrice] = useState('120');

  const handleCreateCompra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (compItems.length === 0) {
      onFeedback('Agrega al menos un producto a la compra.');
      return;
    }
    const res = await fetch('/api/admin/compras', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        tipoDocumento: compTipoDoc,
        serie: compSerie,
        numero: compNumero || '0001',
        fechaEmision: new Date().toISOString().slice(0, 10),
        proveedorId: compProvId ? Number(compProvId) : null,
        localId: compLocalId,
        items: compItems,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al registrar compra.');
      return;
    }
    setCompItems([]);
    setCompNumero('');
    await Promise.all([loadSectionData(), onRefreshAll()]);
    onFeedback(`Compra #${data.id} registrada. Stock y Kardex actualizados.`);
  };

  // -------------------------------------------------------------------------
  // 5. Kardex / Stock Filter
  // -------------------------------------------------------------------------
  const [kardexProdFilter, setKardexProdFilter] = useState<string>('0');
  const [stockSearch, setStockSearch] = useState('');

  // -------------------------------------------------------------------------
  // 6. Locales & Traslados State
  // -------------------------------------------------------------------------
  const getNextAvailableLocalSerie = (): string => {
    const used = new Set(locales.map((l) => Number(l.numeroSerie || 1)));
    let candidate = 1;
    while (used.has(candidate) && candidate < 99) candidate += 1;
    return String(candidate);
  };

  const [editingLocalId, setEditingLocalId] = useState<number | null>(null);
  const [locNombre, setLocNombre] = useState('');
  const [locTipo, setLocTipo] = useState<'TIENDA' | 'ALMACEN'>('TIENDA');
  const [locDireccion, setLocDireccion] = useState('');
  const [locTelefono, setLocTelefono] = useState('');
  const [locNumeroSerie, setLocNumeroSerie] = useState<string>(() => {
    const used = new Set(locales.map((l) => Number(l.numeroSerie || 1)));
    let candidate = 1;
    while (used.has(candidate) && candidate < 99) candidate += 1;
    return String(candidate);
  });
  const [savingLocal, setSavingLocal] = useState(false);

  const resetLocalForm = (nextSerieOverride?: string) => {
    setEditingLocalId(null);
    setLocNombre('');
    setLocTipo('TIENDA');
    setLocDireccion('');
    setLocTelefono('');
    setLocNumeroSerie(nextSerieOverride ?? getNextAvailableLocalSerie());
  };

  const startEditLocal = (l: StoreLocal) => {
    setEditingLocalId(l.id);
    setLocNombre(l.nombre);
    setLocTipo(l.tipo);
    setLocDireccion(l.direccion);
    setLocTelefono(l.telefono || '');
    setLocNumeroSerie(String(l.numeroSerie || 1));
  };

  const handleSaveLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSerie = Number.parseInt(locNumeroSerie, 10);
    if (!Number.isInteger(parsedSerie) || parsedSerie < 1 || parsedSerie > 99) {
      onFeedback('Ingresa un número de serie válido entre 1 y 99.');
      return;
    }
    setSavingLocal(true);
    try {
      const isEditing = editingLocalId !== null;
      const url = isEditing ? `/api/admin/locales/${editingLocalId}` : '/api/admin/locales';
      const res = await fetch(url, {
        method: isEditing ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          nombre: locNombre,
          tipo: locTipo,
          direccion: locDireccion,
          telefono: locTelefono,
          numeroSerie: parsedSerie,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback(data.error || (isEditing ? 'Error al actualizar local.' : 'Error al crear local.'));
        return;
      }
      const preview = buildLocalSunatSeries(data.numeroSerie || parsedSerie);
      resetLocalForm(String(Math.min(99, parsedSerie + 1)));
      await onRefreshAll();
      onFeedback(
        isEditing
          ? `Local "${data.nombre}" actualizado. Series activas: ${preview.factura}, ${preview.boleta}, ${preview.ncFactura}, ${preview.ncBoleta}, ${preview.guiaRemision}.`
          : `Local "${data.nombre}" creado con series ${preview.factura}, ${preview.boleta}, ${preview.ncFactura}, ${preview.ncBoleta}, ${preview.guiaRemision}.`
      );
    } finally {
      setSavingLocal(false);
    }
  };

  const [trOrigen, setTrOrigen] = useState<number>(locales[0]?.id || 1);
  const [trDestino, setTrDestino] = useState<number>(locales[1]?.id || locales[0]?.id || 2);
  const [trObs, setTrObs] = useState('');
  const [trProdId, setTrProdId] = useState<number>(products[0]?.id || 0);
  const [trQty, setTrQty] = useState('1');
  const [trItems, setTrItems] = useState<Array<{ productId: number; cantidad: number }>>([]);

  const handleCreateTraslado = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/traslados', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        fecha: new Date().toISOString().slice(0, 10),
        origenLocalId: trOrigen,
        destinoLocalId: trDestino,
        observaciones: trObs,
        items: trItems,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al registrar traslado.');
      return;
    }
    setTrItems([]);
    setTrObs('');
    await loadSectionData();
    onFeedback(`Traslado TR-${String(data.id).padStart(6, '0')} registrado en Kardex.`);
  };

  // -------------------------------------------------------------------------
  // 7. Clientes, Proveedores, Transportistas, Usuarios State
  // -------------------------------------------------------------------------
  const [cliTipodoc, setCliTipodoc] = useState<SunatDocType>('1');
  const [cliNrodoc, setCliNrodoc] = useState('');
  const [cliNombre, setCliNombre] = useState('');
  const [cliDir, setCliDir] = useState('');
  const [cliUbigeo, setCliUbigeo] = useState('');
  const [cliTel, setCliTel] = useState('');
  const [cliEmail, setCliEmail] = useState('');

  const handleLookupCliente = async () => {
    const res = await fetch('/api/consulta-documento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipodoc: cliTipodoc, nrodoc: cliNrodoc }),
    });
    const d = (await res.json()) as DocumentoLookupResult;
    if (d.found) {
      setCliNombre(d.nombreCompleto || d.razonSocial);
      if (d.direccion) setCliDir(d.direccion);
      if (d.ubigeo) setCliUbigeo(d.ubigeo);
      onFeedback(`Datos RENIEC/SUNAT cargados (${d.source}).`);
    } else {
      onFeedback('Documento no encontrado en el padrón.');
    }
  };

  const handleSaveCliente = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/clientes', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        tipodoc: cliTipodoc,
        nrodoc: cliNrodoc,
        razonSocial: cliNombre,
        direccion: cliDir,
        ubigeo: cliUbigeo,
        telefono: cliTel,
        email: cliEmail,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al guardar cliente.');
      return;
    }
    setCliNrodoc('');
    setCliNombre('');
    setCliDir('');
    setCliUbigeo('');
    setCliTel('');
    setCliEmail('');
    await loadSectionData();
    onFeedback(`Cliente ${data.razonSocial} guardado.`);
  };

  const [provRuc, setProvRuc] = useState('');
  const [provNombre, setProvNombre] = useState('');
  const [provDir, setProvDir] = useState('');
  const [provTel, setProvTel] = useState('');

  const handleLookupProvRuc = async () => {
    const res = await fetch('/api/consulta-documento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipodoc: '6', nrodoc: provRuc }),
    });
    const d = (await res.json()) as DocumentoLookupResult;
    if (d.found) {
      setProvNombre(d.razonSocial || d.nombreCompleto);
      if (d.direccion) setProvDir(d.direccion);
      onFeedback('RUC de proveedor consultado en SUNAT.');
    }
  };

  const handleSaveProveedor = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/proveedores', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        ruc: provRuc,
        razonSocial: provNombre,
        direccion: provDir,
        telefono: provTel,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al guardar proveedor.');
      return;
    }
    setProvRuc('');
    setProvNombre('');
    setProvDir('');
    setProvTel('');
    await loadSectionData();
    onFeedback(`Proveedor ${data.razonSocial} guardado.`);
  };

  const [trpRuc, setTrpRuc] = useState('');
  const [trpNombre, setTrpNombre] = useState('');
  const [trpMtc, setTrpMtc] = useState('');
  const [condDni, setCondDni] = useState('');
  const [condNombre, setCondNombre] = useState('');
  const [condLic, setCondLic] = useState('');
  const [condPlaca, setCondPlaca] = useState('');

  const handleSaveTransportista = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/transportistas', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ ruc: trpRuc, razonSocial: trpNombre, registroMtc: trpMtc }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al guardar transportista.');
      return;
    }
    setTrpRuc('');
    setTrpNombre('');
    setTrpMtc('');
    await loadSectionData();
    onFeedback(`Transportista ${data.razonSocial} guardado.`);
  };

  const handleSaveConductor = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/conductores', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        nroDoc: condDni,
        nombre: condNombre,
        licencia: condLic,
        placa: condPlaca,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback(data.error || 'Error al guardar conductor.');
      return;
    }
    setCondDni('');
    setCondNombre('');
    setCondLic('');
    setCondPlaca('');
    await loadSectionData();
    onFeedback(`Conductor ${data.nombre} guardado.`);
  };

  const [editingUsuarioId, setEditingUsuarioId] = useState<number | null>(null);
  const [usrNombre, setUsrNombre] = useState('');
  const [usrUsuario, setUsrUsuario] = useState('');
  const [usrEmail, setUsrEmail] = useState('');
  const [usrPassword, setUsrPassword] = useState('');
  const [usrRol, setUsrRol] = useState<UserRole>('vendedor');
  const [usrLocalId, setUsrLocalId] = useState<number>(locales[0]?.id || 1);
  const [usrActivo, setUsrActivo] = useState<boolean>(true);
  const [savingUsuario, setSavingUsuario] = useState(false);

  const resetUsuarioForm = () => {
    setEditingUsuarioId(null);
    setUsrNombre('');
    setUsrUsuario('');
    setUsrEmail('');
    setUsrPassword('');
    setUsrRol('vendedor');
    setUsrLocalId(locales[0]?.id || 1);
    setUsrActivo(true);
  };

  const startEditUsuario = (u: UsuarioErp) => {
    setEditingUsuarioId(u.id);
    setUsrNombre(u.nombre);
    setUsrUsuario(u.usuario);
    setUsrEmail(u.email || '');
    setUsrPassword('');
    setUsrRol(u.rol);
    setUsrLocalId(u.localId || locales[0]?.id || 1);
    setUsrActivo(u.activo);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveUsuario = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUsuario(true);
    try {
      const isEditing = editingUsuarioId !== null;
      const endpoint = isEditing
        ? `/api/admin/usuarios/${editingUsuarioId}`
        : '/api/admin/usuarios';
      const method = isEditing ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: authHeaders(),
        body: JSON.stringify({
          nombre: usrNombre,
          usuario: usrUsuario,
          email: usrEmail,
          password: usrPassword.trim() || undefined,
          rol: usrRol,
          localId: usrLocalId,
          ...(isEditing ? { activo: usrActivo } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback(data.error || (isEditing ? 'Error al editar usuario.' : 'Error al crear usuario.'));
        return;
      }
      resetUsuarioForm();
      await loadSectionData();
      onFeedback(
        isEditing
          ? `Usuario @${data.usuario} actualizado correctamente.`
          : `Usuario @${data.usuario} (${data.rol}) creado.`
      );
    } finally {
      setSavingUsuario(false);
    }
  };

  const handleToggleSuspendUsuario = async (u: UsuarioErp) => {
    const nextActivo = !u.activo;
    const res = await fetch(`/api/admin/usuarios/${u.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ activo: nextActivo }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      onFeedback(data.error || 'No se pudo actualizar el estado del usuario.');
      return;
    }
    if (editingUsuarioId === u.id) {
      setUsrActivo(nextActivo);
    }
    await loadSectionData();
    onFeedback(
      nextActivo
        ? `Usuario @${u.usuario} reactivado.`
        : `Usuario @${u.usuario} suspendido. Su sesión activa fue revocada.`
    );
  };

  // =========================================================================
  // RENDERERS BY SECTION
  // =========================================================================

  if (section === 'pos_proforma') {
    const posTotal = posTotalAmount;
    const totalPagado = Number(
      posPagos.reduce((acc, fp) => acc + Math.max(0, Number(fp.monto || 0)), 0).toFixed(2)
    );
    const saldoPendiente = Number(Math.max(0, posTotal - totalPagado).toFixed(2));
    const excesoPago = totalPagado - posTotal > 0.01;

    return (
      <div className="space-y-6">
        <form
          onSubmit={handleCreateStaffSale}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <FilePlus2 className="w-4 h-4 text-[#1D4ED8]" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Emisión directa (Proforma, Boleta o Factura de mostrador)
              </h2>
            </div>
            <div className="inline-flex p-1 bg-slate-100 rounded-xl">
              {(
                [
                  { id: '10', label: 'Proforma (10)' },
                  { id: '03', label: 'Boleta (03)' },
                  { id: '01', label: 'Factura (01)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPosComp(opt.id);
                    if (opt.id === '01') setPosDocType('6');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                    posComp === opt.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipo Doc.</label>
              <select
                value={posDocType}
                onChange={(e) => setPosDocType(e.target.value as SunatDocType)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                <option value="1">DNI (1)</option>
                <option value="6">RUC (6)</option>
                <option value="4">CE (4)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Nro. Documento (RENIEC/SUNAT)
              </label>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={posDocNumber}
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^0-9A-Za-z]/g, '');
                    setPosDocNumber(v);
                    if (
                      (posDocType === '1' && /^\d{8}$/.test(v)) ||
                      (posDocType === '6' && /^(10|20)\d{9}$/.test(v))
                    ) {
                      handlePosDocLookup(posDocType, v);
                    }
                  }}
                  placeholder={posDocType === '6' ? '20604519821' : '40986913'}
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => handlePosDocLookup()}
                  disabled={posLookupBusy}
                  className="px-2.5 py-2 bg-slate-900 text-white rounded-lg text-xs inline-flex items-center"
                >
                  {posLookupBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Nombre / Razón Social
              </label>
              <input
                type="text"
                required
                value={posName}
                onChange={(e) => setPosName(e.target.value)}
                placeholder="Se autocompleta al escribir DNI o RUC"
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Dirección</label>
              <input
                type="text"
                value={posDireccion}
                onChange={(e) => setPosDireccion(e.target.value)}
                placeholder="Av. / Jr. / Calle"
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Ubigeo</label>
              <input
                type="text"
                value={posUbigeo}
                onChange={(e) => setPosUbigeo(e.target.value)}
                placeholder="150122"
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Local</label>
              <select
                value={posLocalId}
                onChange={(e) => setPosLocalId(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                {locales.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-900">Detalle de productos</p>
              <span className="text-[11px] text-slate-500">
                Búsqueda incremental por código (SKU) o nombre ({products.length} en catálogo)
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <ProductIncrementalSearch
                products={products}
                selectedProductId={posSelProd || products[0]?.id || 0}
                onSelect={(p) => setPosSelProd(p.id)}
                onQuickAdd={(p) => {
                  addPosProductRow(p, Number(posSelQty || 1));
                }}
                placeholder="Escribe código SKU o nombre del producto..."
              />
              <input
                type="number"
                min="1"
                value={posSelQty}
                onChange={(e) => setPosSelQty(e.target.value)}
                aria-label="Cantidad de producto"
                className="w-20 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={() => {
                  const pid = posSelProd || products[0]?.id;
                  const target = products.find((p) => p.id === pid);
                  if (!target) return;
                  addPosProductRow(target, Number(posSelQty || 1));
                }}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-slate-900 hover:bg-[#1D4ED8] text-white rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar
              </button>
            </div>

            {posItems.length > 0 && (
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="text-left px-3 py-2">Código / Producto</th>
                      <th className="text-left px-3 py-2">Unidad de medida</th>
                      <th className="text-right px-3 py-2">Cant.</th>
                      <th className="text-right px-3 py-2">P. Unit</th>
                      <th className="text-right px-3 py-2">Subtotal</th>
                      <th className="px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {posItems.map((it) => {
                      const prod = products.find((p) => p.id === it.productId);
                      if (!prod) return null;
                      const prodBaseFactor = Math.max(1, prod.unitsPerPack || 1);
                      const baseEq = it.quantity * it.unitFactor;
                      const exceedsStock = baseEq > prod.stock;
                      return (
                        <tr key={it.rowId}>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            <span className="font-mono text-[11px] text-slate-500 mr-2">
                              {prod.sku}
                            </span>
                            {prod.name}
                            <p className="text-[10px] text-slate-500 font-normal">
                              Stock disp.: {prod.stock} unid. base
                            </p>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-1.5">
                              <select
                                value={it.unitCode}
                                onChange={(e) => {
                                  const nextCode = e.target.value as ProductUnitCode;
                                  const nextFactor =
                                    nextCode === 'BX'
                                      ? prod.unitCode === 'BX'
                                        ? Math.max(1, prod.unitsPerPack || 12)
                                        : 12
                                      : PRODUCT_UNITS_META[nextCode].defaultFactor;
                                  const nextPrice = Number(
                                    ((prod.price / prodBaseFactor) * nextFactor).toFixed(2)
                                  );
                                  setPosItems((prev) =>
                                    prev.map((x) =>
                                      x.rowId === it.rowId
                                        ? {
                                            ...x,
                                            unitCode: nextCode,
                                            unitFactor: nextFactor,
                                            unitPrice: nextPrice,
                                          }
                                        : x
                                    )
                                  );
                                }}
                                aria-label={`Unidad de medida para ${prod.name}`}
                                className="px-2 py-1 text-xs bg-[#FAF9F7] border border-slate-200 rounded-md"
                              >
                                <option value="NIU">Unidades (x1)</option>
                                <option value="DEC">Decenas (x10)</option>
                                <option value="DZN">Docenas (x12)</option>
                                <option value="CEN">Cientos (x100)</option>
                                <option value="BX">Cajas (x{it.unitCode === 'BX' ? it.unitFactor : prod.unitCode === 'BX' ? prod.unitsPerPack || 12 : 12})</option>
                              </select>
                              {it.unitCode === 'BX' && (
                                <input
                                  type="number"
                                  min="1"
                                  value={it.unitFactor}
                                  onChange={(e) => {
                                    const nextFactor = Math.max(1, Number(e.target.value || 1));
                                    const nextPrice = Number(
                                      ((prod.price / prodBaseFactor) * nextFactor).toFixed(2)
                                    );
                                    setPosItems((prev) =>
                                      prev.map((x) =>
                                        x.rowId === it.rowId
                                          ? { ...x, unitFactor: nextFactor, unitPrice: nextPrice }
                                          : x
                                      )
                                    );
                                  }}
                                  title="Unidades por caja"
                                  aria-label={`Unidades por caja para ${prod.name}`}
                                  className="w-14 px-1.5 py-1 text-right font-mono text-xs bg-white border border-[#1D4ED8]/40 rounded-md"
                                />
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              min="1"
                              value={it.quantity}
                              onChange={(e) => {
                                const nextQty = Math.max(1, Number(e.target.value || 1));
                                setPosItems((prev) =>
                                  prev.map((x) =>
                                    x.rowId === it.rowId ? { ...x, quantity: nextQty } : x
                                  )
                                );
                              }}
                              aria-label={`Cantidad para ${prod.name}`}
                              className="w-16 px-2 py-1 text-right font-mono bg-[#FAF9F7] border border-slate-200 rounded-md"
                            />
                            <p
                              className={`text-[10px] font-mono mt-0.5 ${
                                exceedsStock ? 'text-rose-600 font-semibold' : 'text-slate-500'
                              }`}
                            >
                              = {baseEq} unid.{exceedsStock ? ' (Excede)' : ''}
                            </p>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              value={it.unitPrice}
                              onChange={(e) => {
                                const nextP = Math.max(0.01, Number(e.target.value || 0));
                                setPosItems((prev) =>
                                  prev.map((x) =>
                                    x.rowId === it.rowId ? { ...x, unitPrice: nextP } : x
                                  )
                                );
                              }}
                              aria-label={`Precio unitario para ${prod.name}`}
                              className="w-24 px-2 py-1 text-right font-mono bg-[#FAF9F7] border border-slate-200 rounded-md"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold whitespace-nowrap">
                            {formatPEN(it.unitPrice * it.quantity)}
                          </td>
                          <td className="px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setPosItems((prev) => prev.filter((x) => x.rowId !== it.rowId))
                              }
                              className="text-rose-600 hover:underline"
                            >
                              Quitar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Formas de pago (uno o varios métodos) y saldo pendiente
                </p>
                <p className="text-[11px] text-slate-500">
                  Ejemplo: S/ 579 en Efectivo + S/ 1,000 con Yape y el resto queda como saldo por cobrar.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={posFormaPago}
                  onChange={(e) => {
                    const nextMode = e.target.value as 'Contado' | 'Credito';
                    setPosFormaPago(nextMode);
                    if (nextMode === 'Credito') setPosPagosManual(true);
                  }}
                  aria-label="Condición de venta"
                  className="px-3 py-1.5 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg font-medium"
                >
                  <option value="Contado">Contado / Pago parcial</option>
                  <option value="Credito">Crédito en cuotas</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setPosPagosManual(true);
                    setPosPagos((prev) => [
                      ...prev,
                      {
                        id: Date.now() + Math.random(),
                        metodo: prev.some((x) => x.metodo === 'yape') ? 'plin' : 'yape',
                        monto: '',
                        nroOperacion: '',
                      },
                    ]);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-[#1D4ED8]/10 hover:bg-[#1D4ED8]/15 rounded-lg transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir forma de pago</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {posPagos.map((fp, idx) => (
                <div
                  key={fp.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-[#FAF9F7] border border-slate-200/80"
                >
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                      Método #{idx + 1}
                    </label>
                    <select
                      value={fp.metodo}
                      onChange={(e) => {
                        const val = e.target.value as PaymentMethod;
                        setPosPagos((prev) =>
                          prev.map((row) => (row.id === fp.id ? { ...row, metodo: val } : row))
                        );
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="contra_entrega">Efectivo</option>
                      <option value="yape">Yape</option>
                      <option value="plin">Plin</option>
                      <option value="visa">Visa (Tarjeta)</option>
                      <option value="credito">Mastercard / Amex</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                      Monto (S/)
                    </label>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={fp.monto}
                        onChange={(e) => {
                          setPosPagosManual(true);
                          const val = e.target.value;
                          setPosPagos((prev) =>
                            prev.map((row) => (row.id === fp.id ? { ...row, monto: val } : row))
                          );
                        }}
                        placeholder="0.00"
                        className="w-full min-w-0 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                      />
                      {saldoPendiente > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPosPagosManual(true);
                            const current = Number(fp.monto || 0);
                            const filled = Number((current + saldoPendiente).toFixed(2));
                            setPosPagos((prev) =>
                              prev.map((row) =>
                                row.id === fp.id ? { ...row, monto: filled.toFixed(2) } : row
                              )
                            );
                          }}
                          title="Completar con el saldo pendiente"
                          className="px-2 py-1 text-[10px] font-semibold bg-white border border-slate-200 hover:border-[#1D4ED8] text-slate-700 rounded-lg shrink-0"
                        >
                          Saldo
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                      N.º operación / Referencia (opcional)
                    </label>
                    <input
                      type="text"
                      value={fp.nroOperacion}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPosPagos((prev) =>
                          prev.map((row) => (row.id === fp.id ? { ...row, nroOperacion: val } : row))
                        );
                      }}
                      placeholder="Ej. OP-489120 o Caja 1"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-2 flex justify-end pt-3 sm:pt-0">
                    {posPagos.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPosPagosManual(true);
                          setPosPagos((prev) => prev.filter((row) => row.id !== fp.id));
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Quitar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setPosPagosManual(true);
                          setPosPagos([{ ...fp, monto: '0' }]);
                        }}
                        className="text-[11px] text-slate-500 hover:text-slate-800 underline"
                      >
                        Dejar todo saldo
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {posFormaPago === 'Credito' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    N.º de cuotas para el saldo ({formatPEN(saldoPendiente)})
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={posCuotas}
                    onChange={(e) => setPosCuotas(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Frecuencia de cuotas
                  </label>
                  <select
                    value={posFrecuencia}
                    onChange={(e) =>
                      setPosFrecuencia(e.target.value as 'semanal' | 'quincenal' | 'mensual')
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="semanal">Semanal</option>
                    <option value="quincenal">Quincenal</option>
                    <option value="mensual">Mensual</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span>
                Total con IGV:{' '}
                <strong className="font-mono text-base text-slate-900">{formatPEN(posTotal)}</strong>
              </span>
              <span>
                Pagado hoy:{' '}
                <strong className="font-mono text-sm text-emerald-700">
                  {formatPEN(totalPagado)}
                </strong>
              </span>
              {excesoPago ? (
                <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  Excede el total en {formatPEN(totalPagado - posTotal)}
                </span>
              ) : saldoPendiente > 0 ? (
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-semibold font-mono">
                  Saldo pendiente: {formatPEN(saldoPendiente)}
                </span>
              ) : posTotal > 0 ? (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                  Cancelado al 100%
                </span>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={excesoPago}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 rounded-xl inline-flex items-center gap-2 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Emitir {posComp === '10' ? 'Proforma' : posComp === '01' ? 'Factura' : 'Boleta'}</span>
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (section === 'pagos_recibidos') {
    const filteredPagos = pagos.filter((p) => {
      const q = pagoFilter.trim().toLowerCase();
      if (!q) return true;
      return (
        p.clienteNombre.toLowerCase().includes(q) ||
        p.clienteDoc.toLowerCase().includes(q) ||
        p.comprobanteRef.toLowerCase().includes(q)
      );
    });
    const pendingOrders = orders.filter((o) => o.balanceDueOnDelivery > 0 && o.estadoSunat !== 'convertida');

    return (
      <div className="space-y-6">
        <form
          onSubmit={handleAddPago}
          className="bg-white border border-slate-200 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
        >
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Registrar cobro a pedido / comprobante
            </label>
            <select
              required
              value={pagoOrderId}
              onChange={(e) => {
                setPagoOrderId(e.target.value);
                const found = orders.find((o) => o.id === Number(e.target.value));
                if (found && found.balanceDueOnDelivery > 0) {
                  setPagoMonto(found.balanceDueOnDelivery.toFixed(2));
                }
              }}
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            >
              <option value="">Selecciona pedido o comprobante...</option>
              {(pendingOrders.length > 0 ? pendingOrders : orders).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.serie}-{formatSunatCorrelativo(o.correlativo)} · {o.businessName || o.customerName} (Saldo:{' '}
                  {formatPEN(o.balanceDueOnDelivery)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Monto (S/)</label>
            <input
              type="number"
              step="0.01"
              required
              value={pagoMonto}
              onChange={(e) => setPagoMonto(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Método</label>
            <select
              value={pagoMetodo}
              onChange={(e) => setPagoMetodo(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            >
              <option value="Efectivo">Efectivo</option>
              <option value="Yape">Yape</option>
              <option value="Plin">Plin</option>
              <option value="Visa">Visa / Tarjeta</option>
              <option value="Transferencia">Transferencia</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg inline-flex items-center justify-center gap-1.5"
          >
            <HandCoins className="w-3.5 h-3.5" />
            Registrar pago
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Historial de Pagos Recibidos ({filteredPagos.length})
            </h2>
            <input
              type="text"
              value={pagoFilter}
              onChange={(e) => setPagoFilter(e.target.value)}
              placeholder="Filtrar por cliente, DNI/RUC o serie..."
              className="px-3 py-1.5 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg w-64"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="text-left px-3 py-2">Fecha</th>
                  <th className="text-left px-3 py-2">Comprobante</th>
                  <th className="text-left px-3 py-2">Cliente</th>
                  <th className="text-left px-3 py-2">Tipo</th>
                  <th className="text-left px-3 py-2">Método</th>
                  <th className="text-right px-3 py-2">Monto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPagos.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-mono text-slate-500">
                      {new Date(p.fechaPago).toLocaleDateString('es-PE')}
                    </td>
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                      {p.comprobanteRef || '-'}
                    </td>
                    <td className="px-3 py-2">
                      {p.clienteNombre}{' '}
                      <span className="font-mono text-slate-400">{p.clienteDoc}</span>
                    </td>
                    <td className="px-3 py-2">{p.tipo}</td>
                    <td className="px-3 py-2">{p.metodoPago}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-700">
                      {formatPEN(p.monto)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (
    section === 'creditos_registro' ||
    section === 'creditos_consulta' ||
    section === 'creditos_vencimientos'
  ) {
    const today = new Date().toISOString().slice(0, 10);
    const dueRows = creditos.flatMap((c) =>
      c.cuotas
        .filter((q) => q.estado !== 'pagada' && q.estado !== 'anulada')
        .map((q) => ({ credito: c, cuota: q }))
    );

    return (
      <div className="space-y-6">
        {section === 'creditos_registro' && (
          <form
            onSubmit={handleCreateCredito}
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <CreditCard className="w-4 h-4 text-[#1D4ED8]" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Registrar Crédito y Cronograma de Cuotas
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Comprobante / Pedido
                </label>
                <select
                  required
                  value={credOrderId}
                  onChange={(e) => setCredOrderId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
                >
                  <option value="">Selecciona pedido o factura...</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.serie}-{formatSunatCorrelativo(o.correlativo)} · {o.businessName || o.customerName} (
                      {formatPEN(o.total)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Cuota inicial (S/)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={credInicial}
                  onChange={(e) => setCredInicial(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Cuotas</label>
                  <input
                    type="number"
                    min="1"
                    max="36"
                    value={credCuotas}
                    onChange={(e) => setCredCuotas(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Frecuencia
                  </label>
                  <select
                    value={credFreq}
                    onChange={(e) =>
                      setCredFreq(e.target.value as 'semanal' | 'quincenal' | 'mensual')
                    }
                    className="w-full px-2 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
                  >
                    <option value="semanal">Semanal</option>
                    <option value="quincenal">Quincenal</option>
                    <option value="mensual">Mensual</option>
                  </select>
                </div>
              </div>
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
            >
              Generar crédito y cuotas
            </button>
          </form>
        )}

        {section === 'creditos_vencimientos' ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-amber-600" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Reporte de Vencimientos de Cuotas ({dueRows.length})
              </h2>
            </div>
            {dueRows.length === 0 ? (
              <p className="text-xs text-slate-500">No hay cuotas pendientes de vencimiento.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="text-left px-3 py-2">Vencimiento</th>
                      <th className="text-left px-3 py-2">Cliente</th>
                      <th className="text-left px-3 py-2">Comprobante</th>
                      <th className="text-center px-3 py-2">Cuota</th>
                      <th className="text-right px-3 py-2">Saldo</th>
                      <th className="text-right px-3 py-2">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dueRows.map(({ credito, cuota }) => {
                      const vencida = cuota.fechaVencimiento < today;
                      return (
                        <tr key={cuota.id}>
                          <td className="px-3 py-2 font-mono">
                            <span className={vencida ? 'text-rose-600 font-semibold' : 'text-slate-700'}>
                              {cuota.fechaVencimiento} {vencida ? '(Vencida)' : ''}
                            </span>
                          </td>
                          <td className="px-3 py-2">{credito.clienteNombre}</td>
                          <td className="px-3 py-2 font-mono">{credito.comprobanteRef}</td>
                          <td className="px-3 py-2 text-center font-mono">
                            #{cuota.numero}/{credito.numCuotas}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">
                            {formatPEN(cuota.saldoRestante)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                handlePayCuota(credito.id, cuota.id, cuota.saldoRestante)
                              }
                              className="px-2.5 py-1 bg-emerald-700 text-white rounded-md text-[11px] font-medium"
                            >
                              Cobrar cuota
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Créditos Activos y Pagos ({creditos.length})
            </h2>
            {creditos.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aún no hay créditos registrados. Crea uno desde "Registro de Crédito" o emitiendo una venta a crédito.
              </p>
            ) : (
              <div className="space-y-4">
                {creditos.map((c) => (
                  <div key={c.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-slate-900">
                          Crédito #{c.id} · {c.comprobanteRef}
                        </span>
                        <span className="mx-2 text-slate-300">·</span>
                        <span className="text-xs font-medium text-slate-700">{c.clienteNombre}</span>
                      </div>
                      <div className="text-xs font-mono">
                        Total: {formatPEN(c.montoTotal)} · Saldo:{' '}
                        <strong className={c.saldoPendiente > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                          {formatPEN(c.saldoPendiente)}
                        </strong>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {c.cuotas.map((q) => (
                        <div
                          key={q.id}
                          className="p-2.5 rounded-lg bg-[#FAF9F7] border border-slate-200 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-800">
                              Cuota #{q.numero} · {q.fechaVencimiento}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {q.estado === 'pagada'
                                ? 'Pagada'
                                : `Pendiente: ${formatPEN(q.saldoRestante)}`}
                            </p>
                          </div>
                          {q.estado !== 'pagada' && (
                            <button
                              type="button"
                              onClick={() => handlePayCuota(c.id, q.id, q.saldoRestante)}
                              className="px-2.5 py-1 bg-slate-900 text-white rounded-md text-[11px] font-medium"
                            >
                              Pagar
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (section === 'compras') {
    return (
      <div className="space-y-6">
        <form
          onSubmit={handleCreateCompra}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <ShoppingCart className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Registrar Compra / Ingreso de Mercadería
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipo Doc.</label>
              <select
                value={compTipoDoc}
                onChange={(e) => setCompTipoDoc(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                <option value="Factura">Factura</option>
                <option value="Boleta">Boleta</option>
                <option value="Guia">Guía</option>
                <option value="StockInicial">Stock Inicial</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Serie</label>
              <input
                type="text"
                value={compSerie}
                onChange={(e) => setCompSerie(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Número</label>
              <input
                type="text"
                value={compNumero}
                onChange={(e) => setCompNumero(e.target.value)}
                placeholder="000451"
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Proveedor</label>
              <select
                value={compProvId}
                onChange={(e) => setCompProvId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                <option value="">General / Stock inicial</option>
                {proveedores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.ruc} · {p.razonSocial}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Almacén destino
              </label>
              <select
                value={compLocalId}
                onChange={(e) => setCompLocalId(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                {locales.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <ProductIncrementalSearch
              products={products}
              selectedProductId={compProdId || products[0]?.id || 0}
              onSelect={(p) => setCompProdId(p.id)}
              placeholder="Buscar producto por SKU o nombre..."
            />
            <input
              type="number"
              min="1"
              value={compQty}
              onChange={(e) => setCompQty(e.target.value)}
              placeholder="Cant."
              className="w-20 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              step="0.01"
              value={compPrice}
              onChange={(e) => setCompPrice(e.target.value)}
              placeholder="Costo unit."
              className="w-28 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <button
              type="button"
              onClick={() => {
                const pid = compProdId || products[0]?.id;
                if (!pid) return;
                setCompItems((prev) => [
                  ...prev,
                  {
                    productId: pid,
                    cantidad: Math.max(1, Number(compQty || 1)),
                    precioConIgv: Math.max(0.1, Number(compPrice || 1)),
                  },
                ]);
              }}
              className="px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg"
            >
              + Añadir ítem
            </button>
          </div>

          {compItems.length > 0 && (
            <div className="space-y-1 text-xs bg-[#FAF9F7] p-3 rounded-xl border border-slate-200">
              {compItems.map((it, idx) => {
                const prod = products.find((p) => p.id === it.productId);
                return (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {prod?.name} × {it.cantidad} unid. ({formatPEN(it.precioConIgv)} c/u)
                    </span>
                    <button
                      type="button"
                      onClick={() => setCompItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-600"
                    >
                      Quitar
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <button
            type="submit"
            className="px-4 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
          >
            Guardar compra e ingresar stock
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 mb-3">
            Historial de Compras ({compras.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="text-left px-3 py-2">Fecha</th>
                  <th className="text-left px-3 py-2">Documento</th>
                  <th className="text-left px-3 py-2">Proveedor</th>
                  <th className="text-left px-3 py-2">Local</th>
                  <th className="text-right px-3 py-2">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {compras.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2 font-mono">{c.fechaEmision}</td>
                    <td className="px-3 py-2 font-mono">
                      {c.tipoDocumento} {c.serie}-{c.numero}
                    </td>
                    <td className="px-3 py-2">{c.proveedorNombre}</td>
                    <td className="px-3 py-2">{c.localNombre}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold">
                      {formatPEN(c.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'stock_general') {
    const filtered = products.filter(
      (p) =>
        !stockSearch.trim() ||
        p.name.toLowerCase().includes(stockSearch.toLowerCase()) ||
        p.sku.toLowerCase().includes(stockSearch.toLowerCase())
    );
    const totalUnids = filtered.reduce((a, p) => a + p.stock, 0);
    const valorInventario = filtered.reduce((a, p) => a + p.stock * p.price, 0);

    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Reporte de Stock General
            </h2>
            <p className="text-xs text-slate-500">
              Total unidades: <strong className="font-mono text-slate-900">{totalUnids}</strong> · Valorizado:{' '}
              <strong className="font-mono text-slate-900">{formatPEN(valorInventario)}</strong>
            </p>
          </div>
          <input
            type="text"
            value={stockSearch}
            onChange={(e) => setStockSearch(e.target.value)}
            placeholder="Buscar SKU o producto..."
            className="px-3 py-1.5 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg w-60"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-3 py-2">SKU</th>
                <th className="text-left px-3 py-2">Producto</th>
                <th className="text-left px-3 py-2">Categoría</th>
                <th className="text-right px-3 py-2">Precio</th>
                <th className="text-right px-3 py-2">Stock</th>
                <th className="text-right px-3 py-2">Valorizado</th>
                <th className="text-center px-3 py-2">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2 font-mono">{p.sku}</td>
                  <td className="px-3 py-2 font-medium text-slate-900">{p.name}</td>
                  <td className="px-3 py-2 text-slate-500">{p.category}</td>
                  <td className="px-3 py-2 text-right font-mono">{formatPEN(p.price)}</td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">{p.stock}</td>
                  <td className="px-3 py-2 text-right font-mono">
                    {formatPEN(p.price * p.stock)}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {p.stock <= 5 ? (
                      <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                        <AlertTriangle className="w-3 h-3" /> Stock bajo
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-medium">Óptimo</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'kardex') {
    const pid = Number(kardexProdFilter);
    const rows = pid > 0 ? kardex.filter((k) => k.productId === pid) : kardex;

    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Kardex de Productos ({rows.length} movimientos)
            </h2>
          </div>
          <select
            value={kardexProdFilter}
            onChange={(e) => setKardexProdFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          >
            <option value="0">Todos los productos</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} · {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left px-3 py-2">Fecha</th>
                <th className="text-left px-3 py-2">Producto</th>
                <th className="text-left px-3 py-2">Movimiento</th>
                <th className="text-left px-3 py-2">Documento</th>
                <th className="text-left px-3 py-2">Local / Detalle</th>
                <th className="text-right px-3 py-2">Cant.</th>
                <th className="text-right px-3 py-2">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((k) => (
                <tr key={k.id}>
                  <td className="px-3 py-2 font-mono text-slate-500">
                    {new Date(k.fecha).toLocaleString('es-PE', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </td>
                  <td className="px-3 py-2 font-medium text-slate-900">{k.productName}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`font-semibold ${
                        k.tipoMovimiento === 'ENTRADA' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {k.tipoMovimiento} ({k.origen})
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono">{k.documentoRef}</td>
                  <td className="px-3 py-2 text-slate-600">
                    {k.localNombre} · {k.detalle}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">{k.cantidad}</td>
                  <td className="px-3 py-2 text-right font-mono">{k.saldoPosterior}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'locales') {
    const canManageLocales = currentUserRole === 'superadmin' || currentUserRole === 'admin';
    const parsedPreviewSerie = Math.max(1, Math.min(99, Number.parseInt(locNumeroSerie, 10) || 1));
    const formSeriesPreview = buildLocalSunatSeries(parsedPreviewSerie);

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveLocal}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-[#1D4ED8]" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {editingLocalId !== null ? 'Editar Local o Almacén' : 'Nuevo Local o Almacén'}
              </h2>
            </div>
            {editingLocalId !== null && (
              <button
                type="button"
                onClick={() => resetLocalForm()}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar</span>
              </button>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nombre</label>
            <input
              type="text"
              required
              disabled={!canManageLocales}
              value={locNombre}
              onChange={(e) => setLocNombre(e.target.value)}
              placeholder="Ej. Sucursal San Isidro"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg disabled:opacity-60"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
              <select
                value={locTipo}
                disabled={!canManageLocales}
                onChange={(e) => setLocTipo(e.target.value as 'TIENDA' | 'ALMACEN')}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg disabled:opacity-60"
              >
                <option value="TIENDA">TIENDA (Punto de venta / recojo)</option>
                <option value="ALMACEN">ALMACÉN</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                N° de Serie SUNAT (1–99) *
              </label>
              <input
                type="number"
                min={1}
                max={99}
                step={1}
                required
                disabled={!canManageLocales}
                value={locNumeroSerie}
                onChange={(e) => setLocNumeroSerie(e.target.value)}
                placeholder="1"
                className="w-full px-3 py-2 text-xs font-mono font-semibold text-slate-900 bg-[#FAF9F7] border border-slate-200 rounded-lg disabled:opacity-60"
              />
            </div>
          </div>

          {/* Live SUNAT Series Preview Box */}
          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80 space-y-2">
            <p className="text-[11px] font-semibold text-[#1D4ED8]">
              Series de comprobantes para Serie N° {formSeriesPreview.numeroSerie}:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px]">
              <div className="bg-white border border-blue-100 rounded-lg px-2 py-1">
                <span className="text-slate-500 block text-[10px]">Factura</span>
                <span className="font-mono font-bold text-slate-900">{formSeriesPreview.factura}</span>
              </div>
              <div className="bg-white border border-blue-100 rounded-lg px-2 py-1">
                <span className="text-slate-500 block text-[10px]">Boleta</span>
                <span className="font-mono font-bold text-slate-900">{formSeriesPreview.boleta}</span>
              </div>
              <div className="bg-white border border-blue-100 rounded-lg px-2 py-1">
                <span className="text-slate-500 block text-[10px]">NC Factura</span>
                <span className="font-mono font-bold text-slate-900">{formSeriesPreview.ncFactura}</span>
              </div>
              <div className="bg-white border border-blue-100 rounded-lg px-2 py-1">
                <span className="text-slate-500 block text-[10px]">NC Boleta</span>
                <span className="font-mono font-bold text-slate-900">{formSeriesPreview.ncBoleta}</span>
              </div>
              <div className="bg-white border border-blue-100 rounded-lg px-2 py-1 col-span-2 sm:col-span-2">
                <span className="text-slate-500 block text-[10px]">Guía Remisión Remitente</span>
                <span className="font-mono font-bold text-slate-900">
                  {formSeriesPreview.guiaRemision}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Dirección</label>
            <input
              type="text"
              required
              disabled={!canManageLocales}
              value={locDireccion}
              onChange={(e) => setLocDireccion(e.target.value)}
              placeholder="Av. Javier Prado Este 1420"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
            <input
              type="text"
              disabled={!canManageLocales}
              value={locTelefono}
              onChange={(e) => setLocTelefono(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg disabled:opacity-60"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={!canManageLocales || savingLocal}
              className="flex-1 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-blue-700 disabled:opacity-60 rounded-xl transition-colors"
            >
              {savingLocal
                ? 'Guardando...'
                : editingLocalId !== null
                  ? 'Guardar cambios'
                  : 'Guardar local'}
            </button>
            {editingLocalId !== null && (
              <button
                type="button"
                onClick={() => resetLocalForm()}
                className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Locales Activos ({locales.length})
          </h3>
          {locales.map((l) => {
            const s = buildLocalSunatSeries(l.numeroSerie || 1);
            const isEditingThis = editingLocalId === l.id;
            return (
              <div
                key={l.id}
                className={`p-4 border rounded-xl flex items-start justify-between gap-3 transition-colors ${
                  isEditingThis
                    ? 'border-[#1D4ED8] bg-blue-50/30'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {l.nombre}{' '}
                      <span className="text-[11px] font-mono text-[#1D4ED8]">({l.tipo})</span>
                    </p>
                    <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-slate-900 text-white rounded-md">
                      Serie {s.numeroSerie}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {l.direccion} {l.telefono ? `· Tel. ${l.telefono}` : ''}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 rounded">
                      Fact: {s.factura}
                    </span>
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 rounded">
                      Bol: {s.boleta}
                    </span>
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 rounded">
                      NC-F: {s.ncFactura}
                    </span>
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 rounded">
                      NC-B: {s.ncBoleta}
                    </span>
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 rounded">
                      GRE: {s.guiaRemision}
                    </span>
                  </div>
                </div>
                {canManageLocales && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditLocal(l)}
                      title="Editar local y serie SUNAT"
                      aria-label={`Editar ${l.nombre}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50 rounded-lg border border-blue-200/80 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    {l.id > 2 && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/admin/locales/${l.id}`, {
                            method: 'DELETE',
                            headers: authHeaders(),
                          });
                          if (!res.ok) {
                            const err = await res.json().catch(() => ({}));
                            onFeedback(err.error || 'No se pudo eliminar el local.');
                            return;
                          }
                          if (editingLocalId === l.id) {
                            resetLocalForm();
                          }
                          await onRefreshAll();
                          onFeedback(`Local "${l.nombre}" eliminado.`);
                        }}
                        title="Eliminar local"
                        aria-label={`Eliminar ${l.nombre}`}
                        className="text-rose-600 p-1.5 hover:bg-rose-50 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (section === 'traslados') {
    return (
      <div className="space-y-6">
        <form
          onSubmit={handleCreateTraslado}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <ArrowRightLeft className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Nuevo Traslado entre Locales
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Origen</label>
              <select
                value={trOrigen}
                onChange={(e) => setTrOrigen(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                {locales.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Destino</label>
              <select
                value={trDestino}
                onChange={(e) => setTrDestino(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                {locales.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Observaciones
              </label>
              <input
                type="text"
                value={trObs}
                onChange={(e) => setTrObs(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <ProductIncrementalSearch
              products={products}
              selectedProductId={trProdId || products[0]?.id || 0}
              onSelect={(p) => setTrProdId(p.id)}
              onQuickAdd={(p) => {
                setTrItems((prev) => [
                  ...prev,
                  { productId: p.id, cantidad: Math.max(1, Number(trQty || 1)) },
                ]);
              }}
              placeholder="Buscar producto por SKU o nombre..."
            />
            <input
              type="number"
              min="1"
              value={trQty}
              onChange={(e) => setTrQty(e.target.value)}
              className="w-20 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <button
              type="button"
              onClick={() => {
                const pid = trProdId || products[0]?.id;
                if (!pid) return;
                setTrItems((prev) => [
                  ...prev,
                  { productId: pid, cantidad: Math.max(1, Number(trQty || 1)) },
                ]);
              }}
              className="px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg"
            >
              + Añadir ítem
            </button>
          </div>
          {trItems.length > 0 && (
            <div className="text-xs space-y-1 bg-[#FAF9F7] p-3 rounded-xl">
              {trItems.map((it, idx) => (
                <div key={idx} className="flex justify-between">
                  <span>
                    {products.find((p) => p.id === it.productId)?.name} × {it.cantidad}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTrItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-rose-600"
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          )}
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
          >
            Registrar traslado
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Historial de Traslados ({traslados.length})
          </h3>
          {traslados.map((t) => (
            <div
              key={t.id}
              className="p-3 border border-slate-200 rounded-xl flex items-center justify-between text-xs"
            >
              <div>
                <span className="font-mono font-bold">TR-{String(t.id).padStart(6, '0')}</span> ·{' '}
                {t.origenNombre} → {t.destinoNombre} ({t.items.length} ítems) ·{' '}
                <span className={t.estado === 'ACTIVO' ? 'text-emerald-700' : 'text-rose-600'}>
                  {t.estado}
                </span>
              </div>
              {t.estado === 'ACTIVO' && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/admin/traslados/${t.id}/anular`, {
                      method: 'PATCH',
                      headers: authHeaders(),
                    });
                    await loadSectionData();
                  }}
                  className="text-rose-600 hover:underline"
                >
                  Anular
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'clientes') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveCliente}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-3"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Users className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Registrar / Actualizar Cliente
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipo</label>
              <select
                value={cliTipodoc}
                onChange={(e) => setCliTipodoc(e.target.value as SunatDocType)}
                className="w-full px-2 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              >
                <option value="1">DNI</option>
                <option value="6">RUC</option>
                <option value="4">CE</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Documento (API RENIEC/SUNAT)
              </label>
              <div className="flex gap-1">
                <input
                  type="text"
                  required
                  value={cliNrodoc}
                  onChange={(e) => setCliNrodoc(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleLookupCliente}
                  className="px-2.5 py-2 bg-slate-900 text-white rounded-lg text-xs"
                  title="Consultar API"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
          <input
            type="text"
            required
            value={cliNombre}
            onChange={(e) => setCliNombre(e.target.value)}
            placeholder="Nombre completo o Razón Social"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <input
            type="text"
            value={cliDir}
            onChange={(e) => setCliDir(e.target.value)}
            placeholder="Dirección fiscal o entrega"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={cliUbigeo}
              onChange={(e) => setCliUbigeo(e.target.value)}
              placeholder="Ubigeo (6 dígitos)"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={cliTel}
              onChange={(e) => setCliTel(e.target.value)}
              placeholder="Teléfono"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
          </div>
          <input
            type="email"
            value={cliEmail}
            onChange={(e) => setCliEmail(e.target.value)}
            placeholder="Correo electrónico"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <button
            type="submit"
            className="w-full py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
          >
            Guardar cliente
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Directorio de Clientes ({clientes.length})
          </h3>
          <div className="space-y-2 max-h-[480px] overflow-y-auto">
            {clientes.map((c) => (
              <div
                key={c.id}
                className="p-3 border border-slate-200 rounded-xl flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {c.razonSocial}{' '}
                    <span className="font-mono text-slate-500">
                      ({SUNAT_DOC_LABELS[c.tipodoc]} {c.nrodoc})
                    </span>
                  </p>
                  <p className="text-slate-500">
                    {c.direccion || 'Sin dirección'}{' '}
                    {c.ubigeo ? `· Ubigeo ${c.ubigeo}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/admin/clientes/${c.id}`, {
                      method: 'DELETE',
                      headers: authHeaders(),
                    });
                    await loadSectionData();
                  }}
                  className="text-rose-600 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'proveedores') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveProveedor}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-3"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Building2 className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">Nuevo Proveedor</h2>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              required
              value={provRuc}
              onChange={(e) => setProvRuc(e.target.value)}
              placeholder="RUC (11 dígitos)"
              className="flex-1 px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <button
              type="button"
              onClick={handleLookupProvRuc}
              className="px-2.5 py-2 bg-slate-900 text-white rounded-lg text-xs"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            type="text"
            required
            value={provNombre}
            onChange={(e) => setProvNombre(e.target.value)}
            placeholder="Razón Social"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <input
            type="text"
            value={provDir}
            onChange={(e) => setProvDir(e.target.value)}
            placeholder="Dirección"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <input
            type="text"
            value={provTel}
            onChange={(e) => setProvTel(e.target.value)}
            placeholder="Teléfono"
            className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
          />
          <button
            type="submit"
            className="w-full py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-xl"
          >
            Guardar proveedor
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Proveedores ({proveedores.length})
          </h3>
          {proveedores.map((p) => (
            <div
              key={p.id}
              className="p-3 border border-slate-200 rounded-xl flex items-center justify-between text-xs"
            >
              <div>
                <p className="font-semibold text-slate-900">{p.razonSocial}</p>
                <p className="font-mono text-slate-500">
                  RUC {p.ruc} · {p.direccion}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await fetch(`/api/admin/proveedores/${p.id}`, {
                    method: 'DELETE',
                    headers: authHeaders(),
                  });
                  await loadSectionData();
                }}
                className="text-rose-600 p-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'transportistas') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Truck className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Empresas Transportistas (GRE Pública)
            </h2>
          </div>
          <form onSubmit={handleSaveTransportista} className="space-y-2.5">
            <input
              type="text"
              required
              value={trpRuc}
              onChange={(e) => setTrpRuc(e.target.value)}
              placeholder="RUC transportista (11 dígitos)"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              required
              value={trpNombre}
              onChange={(e) => setTrpNombre(e.target.value)}
              placeholder="Razón Social"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={trpMtc}
              onChange={(e) => setTrpMtc(e.target.value)}
              placeholder="Registro MTC"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg"
            >
              Guardar transportista
            </button>
          </form>
          <div className="space-y-2">
            {transportistas.map((t) => (
              <div key={t.id} className="p-2.5 border border-slate-200 rounded-lg text-xs">
                <p className="font-semibold">{t.razonSocial}</p>
                <p className="font-mono text-slate-500">
                  RUC {t.ruc} · {t.registroMtc}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Package className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Conductores y Vehículos (GRE Privada)
            </h2>
          </div>
          <form onSubmit={handleSaveConductor} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={condDni}
                onChange={(e) => setCondDni(e.target.value)}
                placeholder="DNI Conductor"
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                required
                value={condLic}
                onChange={(e) => setCondLic(e.target.value)}
                placeholder="Licencia (ej. Q44829103)"
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={condNombre}
                onChange={(e) => setCondNombre(e.target.value)}
                placeholder="Nombre completo"
                className="col-span-2 w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={condPlaca}
                onChange={(e) => setCondPlaca(e.target.value)}
                placeholder="Placa"
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
            >
              Guardar conductor
            </button>
          </form>
          <div className="space-y-2">
            {conductores.map((c) => (
              <div key={c.id} className="p-2.5 border border-slate-200 rounded-lg text-xs">
                <p className="font-semibold">{c.nombre}</p>
                <p className="font-mono text-slate-500">
                  DNI {c.nroDoc} · Lic. {c.licencia} · Placa {c.placa || 'N/A'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'usuarios') {
    if (currentUserRole === 'vendedor') {
      return (
        <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center max-w-lg mx-auto space-y-2">
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <h2 className="font-display text-lg font-semibold text-slate-900">Acceso restringido</h2>
          <p className="text-xs text-slate-600">
            El rol <strong>Vendedor</strong> no tiene permisos para acceder al formulario ni a la gestión de usuarios.
          </p>
        </div>
      );
    }

    const visibleUsuarios =
      currentUserRole === 'superadmin'
        ? usuarios
        : usuarios.filter((u) => u.rol !== 'superadmin');
    const isEditingSelf = editingUsuarioId !== null && currentUserId === editingUsuarioId;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveUsuario}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              {editingUsuarioId !== null ? (
                <Edit3 className="w-4 h-4 text-[#1D4ED8]" />
              ) : (
                <UserPlus className="w-4 h-4 text-[#1D4ED8]" />
              )}
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {editingUsuarioId !== null
                  ? 'Editar Usuario del Personal'
                  : 'Crear Usuario del Personal'}
              </h2>
            </div>
            {editingUsuarioId !== null && (
              <button
                type="button"
                onClick={resetUsuarioForm}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <X className="w-3.5 h-3.5" />
                Cancelar
              </button>
            )}
          </div>

          {editingUsuarioId !== null && (
            <div className="px-3 py-2 rounded-lg bg-[#1D4ED8]/5 border border-[#1D4ED8]/20 text-[11px] text-[#1D4ED8]">
              Editando cuenta <span className="font-mono font-semibold">@{usrUsuario}</span>. Deja la contraseña vacía si no deseas cambiarla.
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Nombre completo
            </label>
            <input
              type="text"
              required
              value={usrNombre}
              onChange={(e) => setUsrNombre(e.target.value)}
              placeholder="Ej. María Torres"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Usuario de acceso
            </label>
            <input
              type="text"
              required
              value={usrUsuario}
              onChange={(e) => setUsrUsuario(e.target.value)}
              placeholder="ej. cajero_lima"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Correo corporativo
            </label>
            <input
              type="email"
              value={usrEmail}
              onChange={(e) => setUsrEmail(e.target.value)}
              placeholder="correo@empresa.pe"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              {editingUsuarioId !== null
                ? 'Nueva contraseña (opcional)'
                : 'Contraseña de acceso'}
            </label>
            <input
              type="password"
              minLength={6}
              value={usrPassword}
              onChange={(e) => setUsrPassword(e.target.value)}
              placeholder={
                editingUsuarioId !== null
                  ? 'Dejar vacío para conservar la clave actual'
                  : 'Contraseña de acceso (mín. 6 caracteres)'
              }
              autoComplete="new-password"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Rol</label>
              <select
                value={usrRol}
                disabled={isEditingSelf}
                onChange={(e) => setUsrRol(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg disabled:opacity-60"
              >
                <option value="vendedor">Vendedor</option>
                <option value="admin">Administrador</option>
                {currentUserRole === 'superadmin' && (
                  <option value="superadmin">Superadmin</option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Local asignado
              </label>
              {usrRol === 'superadmin' ? (
                <div className="px-3 py-2 text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-medium">
                  Todos los locales
                </div>
              ) : (
                <select
                  value={usrLocalId}
                  onChange={(e) => setUsrLocalId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg"
                >
                  {locales.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nombre}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {editingUsuarioId !== null && !isEditingSelf && (
            <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#FAF9F7] border border-slate-200 text-xs text-slate-700 cursor-pointer">
              <span>Estado de la cuenta</span>
              <span className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={usrActivo}
                  onChange={(e) => setUsrActivo(e.target.checked)}
                  className="rounded border-slate-300 text-[#1D4ED8]"
                />
                {usrActivo ? 'Activo' : 'Suspendido'}
              </span>
            </label>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={savingUsuario}
              className="flex-1 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 rounded-xl transition-colors"
            >
              {savingUsuario
                ? 'Guardando...'
                : editingUsuarioId !== null
                  ? 'Guardar cambios'
                  : 'Crear usuario'}
            </button>
            {editingUsuarioId !== null && (
              <button
                type="button"
                onClick={resetUsuarioForm}
                className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Gestión de Personal ({visibleUsuarios.length})
            </h3>
            <span className="text-[11px] text-slate-500">
              {currentUserRole === 'superadmin'
                ? 'Vista Superadmin: todos los usuarios y locales'
                : 'Vista Administrador: personal sin cuentas Superadmin'}
            </span>
          </div>

          {visibleUsuarios.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No hay usuarios registrados para mostrar.
            </p>
          ) : (
            visibleUsuarios.map((u) => {
              const roleLabel =
                u.rol === 'superadmin'
                  ? 'Superadmin'
                  : u.rol === 'admin'
                    ? 'Administrador'
                    : 'Vendedor';
              const canManage = u.rol !== 'superadmin' || currentUserRole === 'superadmin';
              const isSelf = currentUserId !== null && u.id === currentUserId;
              const isEditingThis = editingUsuarioId === u.id;

              return (
                <div
                  key={u.id}
                  className={`p-3.5 border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors ${
                    isEditingThis
                      ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                      : u.activo
                        ? 'border-slate-200 bg-white'
                        : 'border-rose-200 bg-rose-50/40'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-900 truncate">{u.nombre}</p>
                      <span className="font-mono text-[#1D4ED8]">@{u.usuario}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                          u.activo
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-100 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {u.activo ? 'Activo' : 'Suspendido'}
                      </span>
                    </div>
                    <p className="text-slate-500">
                      Rol:{' '}
                      <strong
                        className={u.rol === 'superadmin' ? 'text-[#1D4ED8]' : 'text-slate-700'}
                      >
                        {roleLabel}
                      </strong>{' '}
                      · Local:{' '}
                      <span className="text-slate-700">
                        {u.rol === 'superadmin' ? 'Todos los locales' : u.localNombre}
                      </span>
                      {u.email ? ` · ${u.email}` : ''}
                    </p>
                  </div>

                  {canManage ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditUsuario(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Editar
                      </button>
                      {isSelf ? (
                        <span className="px-2.5 py-1.5 rounded-lg font-medium bg-slate-100 text-slate-500">
                          Tu sesión
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleSuspendUsuario(u)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                            u.activo
                              ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {u.activo ? (
                            <>
                              <Ban className="w-3.5 h-3.5" />
                              Suspender
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Reactivar
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="px-3 py-1 rounded-lg font-medium bg-slate-100 text-slate-500">
                      Protegido
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    return <div className="p-6 text-xs text-slate-500">Cargando módulo...</div>;
  }
  return null;
};
