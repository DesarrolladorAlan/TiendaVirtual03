export type OrderStatus =
  | 'confirmado'
  | 'preparando'
  | 'en_transito'
  | 'en_reparto'
  | 'entregado';

export type PaymentMethod = 'visa' | 'credito' | 'yape' | 'plin' | 'contra_entrega';

export type PaymentMethodConfig = Record<PaymentMethod, boolean>;

export const ALL_PAYMENT_METHODS: PaymentMethod[] = [
  'visa',
  'yape',
  'plin',
  'contra_entrega',
  'credito',
];

export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig = {
  visa: true,
  yape: true,
  plin: true,
  contra_entrega: true,
  credito: true,
};

export type PaymentMode = 'full' | 'partial' | 'cod';

export type SunatDocType = '1' | '6' | '4'; // 1=DNI, 6=RUC, 4=Carnet Extranjeria
export type SunatReceiptType = '03' | '01'; // 03=Boleta, 01=Factura
export type SunatCompType = '10' | '01' | '03' | '09' | '07'; // 10=Proforma, 01=Factura, 03=Boleta, 09=Guia Remision, 07=Nota Credito
export type SunatEstado =
  | 'pendiente'
  | 'aceptada'
  | 'convertida'
  | 'rechazada'
  | 'anulada'
  | 'no_recibida';
export type DeliveryType = 'DELIVERY' | 'LOCAL';

export type ProductUnitCode = 'NIU' | 'DEC' | 'DZN' | 'CEN' | 'BX';

export const PRODUCT_UNITS_META: Record<
  ProductUnitCode,
  { code: ProductUnitCode; label: string; shortLabel: string; defaultFactor: number }
> = {
  NIU: { code: 'NIU', label: 'Unidades', shortLabel: 'UND', defaultFactor: 1 },
  DEC: { code: 'DEC', label: 'Decenas (x10)', shortLabel: 'DEC', defaultFactor: 10 },
  DZN: { code: 'DZN', label: 'Docenas (x12)', shortLabel: 'DOC', defaultFactor: 12 },
  CEN: { code: 'CEN', label: 'Cientos (x100)', shortLabel: 'CEN', defaultFactor: 100 },
  BX: { code: 'BX', label: 'Cajas', shortLabel: 'CAJ', defaultFactor: 1 },
};

export interface StoreLocal {
  id: number;
  nombre: string;
  tipo: 'ALMACEN' | 'TIENDA';
  direccion: string;
  telefono: string;
  numeroSerie: number;
}

export interface LocalSunatSeriesPreview {
  numeroSerie: number;
  factura: string;
  boleta: string;
  ncFactura: string;
  ncBoleta: string;
  guiaRemision: string;
  proforma: string;
}

export function buildLocalSunatSeries(numeroSerie: number): LocalSunatSeriesPreview {
  const n = Math.max(1, Math.min(99, Math.floor(Number(numeroSerie) || 1)));
  const pad3 = String(n).padStart(3, '0');
  const pad2 = String(n).padStart(2, '0');
  return {
    numeroSerie: n,
    factura: `F${pad3}`,
    boleta: `B${pad3}`,
    ncFactura: `FC${pad2}`,
    ncBoleta: `BC${pad2}`,
    guiaRemision: `T${pad3}`,
    proforma: `P${pad3}`,
  };
}

export interface EmisorConfig {
  id: number;
  tipodoc: string;
  ruc: string;
  razonSocial: string;
  nombreComercial: string;
  direccion: string;
  pais: string;
  departamento: string;
  provincia: string;
  distrito: string;
  ubigeo: string;
  telefono: string;
  hasApiToken?: boolean;
  hasDigitalCert?: boolean;
  certFilename?: string;
  certUploadedAt?: string | null;
  hasCertPassword?: boolean;
  yapeQrUrl?: string;
  yapePhone?: string;
  yapeHolder?: string;
  plinQrUrl?: string;
  plinPhone?: string;
  plinHolder?: string;
  logoUrl?: string;
  actividadEconomica?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  tiktokUrl?: string;
  youtubeUrl?: string;
  xUrl?: string;
  linkedinUrl?: string;
  pinterestUrl?: string;
  telegramUrl?: string;
}

export type SocialNetworkKey =
  | 'facebookUrl'
  | 'instagramUrl'
  | 'tiktokUrl'
  | 'youtubeUrl'
  | 'xUrl'
  | 'linkedinUrl'
  | 'pinterestUrl'
  | 'telegramUrl';

export const SOCIAL_NETWORK_FIELDS: Array<{
  key: SocialNetworkKey;
  label: string;
  placeholder: string;
}> = [
  { key: 'facebookUrl', label: 'Facebook', placeholder: 'https://www.facebook.com/tutienda' },
  { key: 'instagramUrl', label: 'Instagram', placeholder: 'https://www.instagram.com/tutienda' },
  { key: 'tiktokUrl', label: 'TikTok', placeholder: 'https://www.tiktok.com/@tutienda' },
  { key: 'youtubeUrl', label: 'YouTube', placeholder: 'https://www.youtube.com/@tutienda' },
  { key: 'xUrl', label: 'X (Twitter)', placeholder: 'https://x.com/tutienda' },
  { key: 'linkedinUrl', label: 'LinkedIn', placeholder: 'https://www.linkedin.com/company/tutienda' },
  { key: 'pinterestUrl', label: 'Pinterest', placeholder: 'https://www.pinterest.com/tutienda' },
  { key: 'telegramUrl', label: 'Telegram', placeholder: 'https://t.me/tutienda' },
];

export function safeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export type LegalSectionId =
  | 'terminos'
  | 'envios_devoluciones'
  | 'privacidad'
  | 'reclamaciones';

export type ReclamacionTipo = 'RECLAMO' | 'QUEJA';
export type ReclamacionBien = 'PRODUCTO' | 'SERVICIO';
export type ReclamacionEstado = 'PENDIENTE' | 'EN_ATENCION' | 'ATENDIDO';

export interface Reclamacion {
  id: number;
  codigo: string;
  tipoDoc: SunatDocType;
  nroDoc: string;
  nombreCompleto: string;
  domicilio: string;
  telefono: string;
  email: string;
  esMenor: boolean;
  apoderado: string;
  bienTipo: ReclamacionBien;
  montoReclamado: number;
  nroPedido: string;
  descripcionBien: string;
  tipo: ReclamacionTipo;
  detalle: string;
  pedidoConsumidor: string;
  estado: ReclamacionEstado;
  respuestaProveedor: string;
  fechaRespuesta: string | null;
  createdAt: string;
}

export interface SunatSeries {
  id: number;
  tipocomp: SunatCompType;
  serie: string;
  correlativo: number;
  localId: number;
}

export interface UbigeoEntry {
  ubigeo: string;
  distrito: string;
  provincia: string;
  departamento: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  brand: string;
  category: string;
  description: string;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  imageUrl: string;
  imagePosition?: string;
  rating: number;
  reviewCount: number;
  shippingLabel: string;
  specs: string[];
  variants: string[];
  featured: boolean;
  active?: boolean;
  unitCode?: ProductUnitCode;
  unitsPerPack?: number;
  createdAt: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  variant: string;
}

export interface OrderItem {
  id?: number;
  productId: number;
  name: string;
  imageUrl: string;
  variant: string;
  unitCode?: ProductUnitCode;
  unitFactor?: number;
  baseQuantity?: number;
  unitPrice: number;
  quantity: number;
}

export interface TrackingEvent {
  id: number;
  orderId: number;
  status: OrderStatus;
  title: string;
  location: string;
  description: string;
  courier: string;
  progressPercent: number;
  timestamp: string;
}

export interface Order {
  id: number;
  trackingCode: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  receiptType: SunatReceiptType;
  docType: SunatDocType;
  docNumber: string;
  businessName: string;
  deliveryType: DeliveryType;
  pickupLocalId: number | null;
  pickupLocalName: string;
  shippingAddress: string;
  shippingDistrict: string;
  shippingUbigeo?: string;
  shippingReference: string;
  paymentMethod: PaymentMethod;
  paymentDetails: string;
  operationNumber?: string;
  paymentProofUrl?: string;
  formasPago?: SplitPaymentEntry[];
  subtotal: number;
  opGravadas: number;
  igvAmount: number;
  shippingCost: number;
  total: number;
  paidUpfront: number;
  balanceDueOnDelivery: number;
  status: OrderStatus;
  courier: string;
  estimatedDelivery: string;
  // SUNAT billing fields (Proforma '10' -> Factura '01' / Boleta '03')
  tipocomp: '10' | '01' | '03';
  serie: string;
  correlativo: number;
  estadoSunat: SunatEstado;
  pagoVerificado: boolean;
  proformaOrigenId: number | null;
  ventaConvertidaId: number | null;
  xmlFilename: string;
  hasXml: boolean;
  items: OrderItem[];
  trackingEvents: TrackingEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface SplitPaymentEntry {
  id?: number;
  metodo: PaymentMethod;
  forma: string;
  monto: number;
  nroOperacion?: string;
}

export interface GuiaRemisionItem {
  id?: number;
  item: number;
  codigoProducto: string;
  descripcion: string;
  cantidad: number;
  unidad: string;
}

export interface GuiaRemision {
  id: number;
  serie: string;
  correlativo: number;
  fechaEmision: string;
  horaEmision: string;
  fechaTraslado: string;
  codmotivo: string;
  descripcionMotivo: string;
  modalidadTransporte: 'PRIVADO' | 'PUBLICO';
  pesoTotal: number;
  unidadPeso: 'KGM' | 'TNE';
  numBultos: number | null;
  tipodocDestinatario: SunatDocType;
  rucDestinatario: string;
  razonSocialDestinatario: string;
  direccionDestinatario: string;
  ubigeoPartida: string;
  direccionPartida: string;
  ubigeoLlegada: string;
  direccionLlegada: string;
  docReferenciaTipo: string;
  docReferenciaSerie: string;
  docReferenciaNumero: number | null;
  vehiculoPlaca: string;
  conductorTipoDoc: string;
  conductorNroDoc: string;
  conductorNombre: string;
  conductorLicencia: string;
  transportistaRuc: string;
  transportistaRazonSocial: string;
  transportistaRegistroMtc: string;
  observaciones: string;
  estadoSunat: SunatEstado;
  xmlFilename: string;
  items: GuiaRemisionItem[];
  createdAt: string;
}

export interface NotaCreditoItem {
  id?: number;
  item: number;
  productId: number;
  descripcion: string;
  cantidad: number;
  valorUnitario: number;
  precioUnitario: number;
  igv: number;
  valorTotal: number;
  importeTotal: number;
  unidad: string;
}

export interface NotaCredito {
  id: number;
  serie: string;
  correlativo: number;
  fechaEmision: string;
  codmoneda: string;
  opGravadas: number;
  igv: number;
  total: number;
  docType: SunatDocType;
  docNumber: string;
  razonSocial: string;
  direccion: string;
  ventaRefId: number | null;
  tipocompRef: '01' | '03';
  serieRef: string;
  correlativoRef: number;
  codmotivo: string;
  motivoDescripcion: string;
  estadoSunat: SunatEstado;
  xmlFilename: string;
  items: NotaCreditoItem[];
  createdAt: string;
}

export interface StoreStats {
  totalRevenue: number;
  totalOrders: number;
  activeShipments: number;
  totalProducts: number;
  lowStockCount: number;
  averageTicket: number;
  pendingProformas: number;
  emittedInvoices: number;
  dbEngine: string;
  hostingerCompatible: string;
}

export interface BusinessAnalytics {
  generatedAt: string;
  sales: {
    totalRevenue: number;
    revenueToday: number;
    revenueLast7Days: number;
    revenueLast30Days: number;
    totalOrders: number;
    activeShipments: number;
    deliveredOrders: number;
    averageTicket: number;
    pendingProformas: number;
    emittedInvoices: number;
    unverifiedPayments: number;
    activeCreditsBalance: number;
    activeCreditsCount: number;
    notasCreditoCount: number;
    notasCreditoTotal: number;
    purchasesLast30Days: number;
    purchasesCount30Days: number;
  };
  inventory: {
    totalProducts: number;
    activeProducts: number;
    suspendedProducts: number;
    totalStockUnits: number;
    inventoryValue: number;
    outOfStockCount: number;
    lowStockCount: number;
    healthyStockCount: number;
  };
  dailySales: Array<{ date: string; label: string; revenue: number; orders: number }>;
  salesByPaymentMethod: Array<{ method: string; revenue: number; count: number }>;
  salesByReceiptType: Array<{ tipocomp: string; revenue: number; count: number }>;
  ordersByStatus: Array<{ status: string; count: number }>;
  topProducts: Array<{
    productId: number;
    name: string;
    sku: string;
    category: string;
    unitsSold: number;
    revenue: number;
    currentStock: number;
  }>;
  stockByCategory: Array<{ category: string; products: number; units: number; value: number }>;
  stockByLocal: Array<{ localId: number; nombre: string; tipo: string; units: number }>;
  lowStockProducts: Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    stock: number;
    price: number;
    active: boolean;
  }>;
}

export interface PushNotificationItem {
  id: string;
  title: string;
  body: string;
  trackingCode?: string;
  type: 'order' | 'shipping' | 'catalog';
  timestamp: string;
  read: boolean;
}

export interface DocumentoLookupResult {
  found: boolean;
  source: 'local' | 'json.pe' | 'apis.net.pe' | 'none';
  tipodoc: SunatDocType;
  nrodoc: string;
  nombreCompleto: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  razonSocial: string;
  direccion: string;
  ubigeo: string;
  departamento: string;
  provincia: string;
  distrito: string;
  estado?: string;
  condicion?: string;
}

export interface ClienteErp {
  id: number;
  tipodoc: SunatDocType;
  nrodoc: string;
  razonSocial: string;
  direccion: string;
  ubigeo: string;
  telefono: string;
  email: string;
  createdAt: string;
}

export interface ProveedorErp {
  id: number;
  tipodoc: string;
  ruc: string;
  razonSocial: string;
  direccion: string;
  telefono: string;
  email: string;
  createdAt: string;
}

export interface TransportistaErp {
  id: number;
  ruc: string;
  razonSocial: string;
  registroMtc: string;
  telefono: string;
  createdAt: string;
}

export interface ConductorErp {
  id: number;
  tipoDoc: string;
  nroDoc: string;
  nombre: string;
  licencia: string;
  placa: string;
}

export interface CompraDetalleItem {
  id?: number;
  productId: number;
  productName: string;
  sku: string;
  cantidad: number;
  precioConIgv: number;
  precioSinIgv: number;
  igv: number;
  total: number;
}

export interface CompraErp {
  id: number;
  tipoDocumento: string;
  serie: string;
  numero: string;
  fechaEmision: string;
  proveedorId: number | null;
  proveedorNombre: string;
  proveedorDoc: string;
  localId: number;
  localNombre: string;
  moneda: string;
  totalGravadas: number;
  igv: number;
  total: number;
  observaciones: string;
  items: CompraDetalleItem[];
  createdAt: string;
}

export interface KardexMovimiento {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  localId: number;
  localNombre: string;
  fecha: string;
  tipoMovimiento: 'ENTRADA' | 'SALIDA';
  origen: 'COMPRA' | 'VENTA' | 'NOTA_CREDITO' | 'TRASLADO_INGRESO' | 'TRASLADO_SALIDA' | 'AJUSTE';
  documentoRef: string;
  detalle: string;
  cantidad: number;
  costoUnitario: number;
  saldoPosterior: number;
}

export interface PagoRecibido {
  id: number;
  orderId: number | null;
  comprobanteRef: string;
  fechaPago: string;
  clienteNombre: string;
  clienteDoc: string;
  monto: number;
  moneda: string;
  tipo: 'CONTADO' | 'ADELANTO' | 'CREDITO_INICIAL' | 'CUOTA_CREDITO';
  metodoPago: string;
  comprobantePago: string;
  observacion: string;
  creditoId: number | null;
  cuotaId: number | null;
  estado: 'registrado' | 'anulado';
}

export interface CuotaCreditoErp {
  id: number;
  creditoId: number;
  numero: number;
  fechaVencimiento: string;
  monto: number;
  saldoRestante: number;
  estado: 'pendiente' | 'pagada' | 'amortizada' | 'anulada';
}

export interface CreditoErp {
  id: number;
  orderId: number;
  comprobanteRef: string;
  clienteNombre: string;
  clienteDoc: string;
  fechaCredito: string;
  montoTotal: number;
  cuotaInicial: number;
  saldoPendiente: number;
  moneda: string;
  frecuencia: 'semanal' | 'quincenal' | 'mensual';
  numCuotas: number;
  estado: 'activo' | 'pagado' | 'anulado';
  cuotas: CuotaCreditoErp[];
}

export interface TrasladoDetalleItem {
  id?: number;
  productId: number;
  productName: string;
  sku: string;
  cantidad: number;
}

export interface TrasladoErp {
  id: number;
  fecha: string;
  origenLocalId: number;
  origenNombre: string;
  destinoLocalId: number;
  destinoNombre: string;
  usuarioNombre: string;
  observaciones: string;
  estado: 'ACTIVO' | 'ANULADO';
  items: TrasladoDetalleItem[];
  createdAt: string;
}

export type UserRole = 'superadmin' | 'admin' | 'vendedor';

export interface UsuarioErp {
  id: number;
  nombre: string;
  usuario: string;
  email: string;
  rol: UserRole;
  localId: number;
  localNombre: string;
  activo: boolean;
  createdAt: string;
}

export type CajaMovimientoTipo = 'INGRESO' | 'EGRESO';
export type CajaMetodoPago = 'efectivo' | 'yape' | 'plin' | 'visa' | 'transferencia' | 'otro';
export type CajaAdjuntoTipo = 'image' | 'pdf' | '';

export const CAJA_METODO_PAGO_LABELS: Record<CajaMetodoPago, string> = {
  efectivo: 'Efectivo',
  yape: 'Yape',
  plin: 'Plin',
  visa: 'Tarjeta (Visa / Crédito)',
  transferencia: 'Transferencia Bancaria',
  otro: 'Otro',
};

export interface CajaCategoria {
  id: number;
  tipo: CajaMovimientoTipo;
  nombre: string;
}

export interface CajaMovimiento {
  id: number;
  cajaId: number;
  tipo: CajaMovimientoTipo;
  categoriaId: number | null;
  categoriaNombre: string;
  concepto: string;
  metodoPago: CajaMetodoPago;
  monto: number;
  comprobanteRef: string;
  adjuntoUrl: string;
  adjuntoNombre: string;
  adjuntoTipo: CajaAdjuntoTipo;
  usuarioRegistro: string;
  createdAt: string;
}

export interface CajaPedidoIngreso {
  id: number;
  trackingCode: string;
  serie: string;
  correlativo: number;
  customerName: string;
  paymentMethod: string;
  status: OrderStatus;
  pagoVerificado: boolean;
  total: number;
  montoCaja: number;
  createdAt: string;
}

export interface CajaMetodoResumen {
  metodo: CajaMetodoPago;
  label: string;
  ingresosPedidos: number;
  ingresosManuales: number;
  egresos: number;
  neto: number;
}

export interface CajaSesion {
  id: number;
  codigo: string;
  localId: number;
  localNombre: string;
  usuarioApertura: string;
  usuarioCierre: string;
  fechaApertura: string;
  fechaCierre: string | null;
  montoInicial: number;
  totalIngresosPedidos: number;
  cantidadPedidosAtendidos: number;
  totalIngresosManuales: number;
  totalEgresos: number;
  montoEsperado: number;
  montoCierreReal: number | null;
  diferencia: number;
  estado: 'ABIERTA' | 'CERRADA';
  observacionesApertura: string;
  observacionesCierre: string;
  createdAt: string;
}

export interface CajaSesionDetalle extends CajaSesion {
  movimientos: CajaMovimiento[];
  pedidosAtendidos: CajaPedidoIngreso[];
  resumenMetodos: CajaMetodoResumen[];
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; shortLabel: string; progress: number; defaultTitle: string; defaultLocation: string }
> = {
  confirmado: {
    label: 'Pedido confirmado',
    shortLabel: 'Confirmado',
    progress: 15,
    defaultTitle: 'Pago verificado y pedido registrado',
    defaultLocation: 'Sede Principal — Lima',
  },
  preparando: {
    label: 'Preparando paquete',
    shortLabel: 'Empacando',
    progress: 38,
    defaultTitle: 'Control de calidad y embalaje sellado',
    defaultLocation: 'Almacén Central — Surquillo, Lima',
  },
  en_transito: {
    label: 'En tránsito',
    shortLabel: 'En tránsito',
    progress: 65,
    defaultTitle: 'Despachado hacia estación de distribución',
    defaultLocation: 'Hub Logístico Express — Callao / Lima',
  },
  en_reparto: {
    label: 'En reparto local',
    shortLabel: 'En reparto',
    progress: 88,
    defaultTitle: 'El repartidor está en camino a tu dirección',
    defaultLocation: 'Unidad GPS en ruta hacia tu distrito',
  },
  entregado: {
    label: 'Entregado',
    shortLabel: 'Entregado',
    progress: 100,
    defaultTitle: 'Pedido entregado con conformidad digital',
    defaultLocation: 'Dirección de destino',
  },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  visa: 'Visa Débito / Crédito',
  credito: 'Tarjeta de Crédito (Mastercard / Amex)',
  yape: 'Yape',
  plin: 'Plin',
  contra_entrega: 'Efectivo / Contra entrega',
};

export const SUNAT_DOC_LABELS: Record<SunatDocType, string> = {
  '1': 'DNI',
  '6': 'RUC',
  '4': 'Carnet de Extranjería',
};

export const SUNAT_RECEIPT_LABELS: Record<SunatReceiptType, string> = {
  '03': 'Boleta Electrónica',
  '01': 'Factura Electrónica',
};

export const SUNAT_COMP_LABELS: Record<SunatCompType, string> = {
  '10': 'Proforma Web',
  '01': 'Factura Electrónica',
  '03': 'Boleta de Venta Electrónica',
  '09': 'Guía de Remisión Electrónica',
  '07': 'Nota de Crédito Electrónica',
};

// Catálogo 09 SUNAT: Motivos de Nota de Crédito
export const SUNAT_NC_MOTIVOS: Array<{ codigo: string; descripcion: string }> = [
  { codigo: '01', descripcion: 'Anulación de la operación' },
  { codigo: '02', descripcion: 'Anulación por error en el RUC' },
  { codigo: '03', descripcion: 'Corrección por error en la descripción' },
  { codigo: '04', descripcion: 'Descuento global' },
  { codigo: '05', descripcion: 'Descuento por ítem' },
  { codigo: '06', descripcion: 'Devolución total' },
  { codigo: '07', descripcion: 'Devolución por ítem' },
  { codigo: '09', descripcion: 'Disminución en el valor' },
];

// Catálogo 20 SUNAT: Motivos de Traslado (Guía de Remisión)
export const SUNAT_GRE_MOTIVOS: Array<{ codigo: string; descripcion: string }> = [
  { codigo: '01', descripcion: 'Venta' },
  { codigo: '02', descripcion: 'Compra' },
  { codigo: '04', descripcion: 'Traslado entre establecimientos de la misma empresa' },
  { codigo: '14', descripcion: 'Venta sujeta a confirmación del comprador' },
  { codigo: '18', descripcion: 'Traslado emisor itinerante CP' },
  { codigo: '13', descripcion: 'Otros' },
];

export const STORE_CATEGORIES = [
  'Todos',
  'Audio',
  'Wearables',
  'Café y Hogar',
  'Computación',
  'Accesorios',
  'Iluminación',
] as const;

export function formatPEN(amount: number): string {
  return `S/ ${amount.toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSunatCorrelativo(n: number): string {
  return String(Math.max(1, n)).padStart(8, '0');
}
