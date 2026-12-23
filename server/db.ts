import { openSqliteDatabase } from './sqliteAdapter.ts';
import fs from 'fs';
import path from 'path';
import type {
  BusinessAnalytics,
  CajaAdjuntoTipo,
  CajaCategoria,
  CajaMetodoPago,
  CajaMetodoResumen,
  CajaMovimiento,
  CajaMovimientoTipo,
  CajaPedidoIngreso,
  CajaSesion,
  CajaSesionDetalle,
  ClienteErp,
  CompraDetalleItem,
  CompraErp,
  ConductorErp,
  CreditoErp,
  CuotaCreditoErp,
  DeliveryType,
  EmisorConfig,
  GuiaRemision,
  GuiaRemisionItem,
  KardexMovimiento,
  NotaCredito,
  NotaCreditoItem,
  Order,
  OrderItem,
  OrderStatus,
  PagoRecibido,
  PaymentMethod,
  PaymentMethodConfig,
  Product,
  ProductUnitCode,
  ProveedorErp,
  Reclamacion,
  ReclamacionBien,
  ReclamacionEstado,
  ReclamacionTipo,
  StoreLocal,
  StoreStats,
  SunatCompType,
  SunatDocType,
  SunatEstado,
  SunatReceiptType,
  SunatSeries,
  TrackingEvent,
  TransportistaErp,
  TrasladoErp,
  UbigeoEntry,
  UserRole,
  UsuarioErp,
} from '../src/types.ts';
import {
  ALL_PAYMENT_METHODS,
  buildLocalSunatSeries,
  CAJA_METODO_PAGO_LABELS,
  DEFAULT_PAYMENT_METHODS,
  PRODUCT_UNITS_META,
  SUNAT_GRE_MOTIVOS,
  SUNAT_NC_MOTIVOS,
} from '../src/types.ts';
import {
  buildCreditNoteXml,
  buildDespatchAdviceXml,
  buildInvoiceXml,
  padCorrelativo,
  type SunatVentaDetalleXmlItem,
} from './sunat.ts';

import {
  mysqlPersistence,
  resolveStoragePaths,
  type RelationalMirrorSnapshot,
} from './mysqlPersistence.ts';

const storagePaths = resolveStoragePaths();
export const DATA_DIR = storagePaths.DATA_DIR;
export const DB_PATH = storagePaths.DB_PATH;
export const CERTS_DIR = storagePaths.CERTS_DIR;
export const UPLOADS_DIR = storagePaths.UPLOADS_DIR;

// Restore persisted SQLite snapshot + uploaded files/certs from Hostinger MySQL BEFORE SQLite opens DB_PATH
await mysqlPersistence.initAndRestore();

const db = openSqliteDatabase(DB_PATH);
try {
  // When Hostinger MySQL persistence is active, DELETE journal mode commits directly into mercova.db
  // so every snapshot sync is immediately self-contained without sidecar -wal files.
  db.pragma(mysqlPersistence.isConfigured() ? 'journal_mode = DELETE' : 'journal_mode = WAL');
} catch (err) {
  console.warn('SQLite journal mode preference unavailable, falling back to DELETE:', err);
  try {
    db.pragma('journal_mode = DELETE');
  } catch {
    // Keep default journal mode if pragma is restricted
  }
}
db.pragma('foreign_keys = ON');

export function checkpointDatabase(): void {
  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    // Safe no-op when journal_mode is DELETE or pragma is restricted
  }
}

// Initialize relational schema aligned with Hostinger MySQL u619026678_db_k7m2x9
db.exec(`
  CREATE TABLE IF NOT EXISTS locales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    tipo TEXT NOT NULL DEFAULT 'TIENDA',
    direccion TEXT NOT NULL,
    telefono TEXT NOT NULL DEFAULT '',
    numero_serie INTEGER NOT NULL DEFAULT 1,
    estado INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS emisor_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    tipodoc TEXT NOT NULL DEFAULT '6',
    ruc TEXT NOT NULL,
    razon_social TEXT NOT NULL,
    nombre_comercial TEXT NOT NULL DEFAULT '',
    direccion TEXT NOT NULL,
    pais TEXT NOT NULL DEFAULT 'PE',
    departamento TEXT NOT NULL DEFAULT 'LIMA',
    provincia TEXT NOT NULL DEFAULT 'LIMA',
    distrito TEXT NOT NULL DEFAULT 'MIRAFLORES',
    ubigeo TEXT NOT NULL DEFAULT '150122',
    telefono TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS sunat_series (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipocomp TEXT NOT NULL,
    serie TEXT NOT NULL,
    correlativo INTEGER NOT NULL DEFAULT 0,
    local_id INTEGER NOT NULL DEFAULT 1,
    UNIQUE(tipocomp, serie)
  );

  CREATE TABLE IF NOT EXISTS ubigeos (
    ubigeo TEXT PRIMARY KEY,
    distrito TEXT NOT NULL,
    provincia TEXT NOT NULL,
    departamento TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    brand TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    price REAL NOT NULL,
    compare_at_price REAL,
    stock INTEGER NOT NULL DEFAULT 0,
    image_url TEXT NOT NULL,
    image_position TEXT DEFAULT 'center',
    rating REAL NOT NULL DEFAULT 4.9,
    review_count INTEGER NOT NULL DEFAULT 0,
    shipping_label TEXT NOT NULL DEFAULT 'Envío gratis 24h',
    specs_json TEXT NOT NULL,
    variants_json TEXT NOT NULL,
    featured INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tracking_code TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    receipt_type TEXT NOT NULL DEFAULT '03',
    doc_type TEXT NOT NULL DEFAULT '1',
    doc_number TEXT NOT NULL DEFAULT '',
    business_name TEXT NOT NULL DEFAULT '',
    delivery_type TEXT NOT NULL DEFAULT 'DELIVERY',
    pickup_local_id INTEGER,
    pickup_local_name TEXT NOT NULL DEFAULT '',
    shipping_address TEXT NOT NULL,
    shipping_district TEXT NOT NULL,
    shipping_reference TEXT DEFAULT '',
    payment_method TEXT NOT NULL,
    payment_details TEXT NOT NULL,
    subtotal REAL NOT NULL,
    op_gravadas REAL NOT NULL DEFAULT 0,
    igv_amount REAL NOT NULL DEFAULT 0,
    shipping_cost REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL,
    paid_upfront REAL NOT NULL DEFAULT 0,
    balance_due REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'confirmado',
    courier TEXT NOT NULL DEFAULT 'Mercova Express',
    estimated_delivery TEXT NOT NULL,
    tipocomp TEXT NOT NULL DEFAULT '10',
    serie TEXT NOT NULL DEFAULT 'P001',
    correlativo INTEGER NOT NULL DEFAULT 1,
    estado_sunat TEXT NOT NULL DEFAULT 'pendiente',
    pago_verificado INTEGER NOT NULL DEFAULT 0,
    proforma_origen_id INTEGER,
    venta_convertida_id INTEGER,
    xml_filename TEXT NOT NULL DEFAULT '',
    xml_content TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    image_url TEXT NOT NULL,
    variant TEXT NOT NULL,
    unit_price REAL NOT NULL,
    quantity INTEGER NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS tracking_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    title TEXT NOT NULL,
    location TEXT NOT NULL,
    description TEXT NOT NULL,
    courier TEXT NOT NULL,
    progress_percent INTEGER NOT NULL DEFAULT 15,
    timestamp TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS guias_remision (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    serie TEXT NOT NULL,
    correlativo INTEGER NOT NULL,
    fecha_emision TEXT NOT NULL,
    hora_emision TEXT NOT NULL,
    fecha_traslado TEXT NOT NULL,
    codmotivo TEXT NOT NULL,
    descripcion_motivo TEXT NOT NULL,
    modalidad_transporte TEXT NOT NULL DEFAULT 'PRIVADO',
    peso_total REAL NOT NULL,
    unidad_peso TEXT NOT NULL DEFAULT 'KGM',
    num_bultos INTEGER,
    tipodoc_destinatario TEXT NOT NULL DEFAULT '6',
    ruc_destinatario TEXT NOT NULL,
    razon_social_destinatario TEXT NOT NULL,
    direccion_destinatario TEXT NOT NULL DEFAULT '',
    ubigeo_partida TEXT NOT NULL,
    direccion_partida TEXT NOT NULL,
    ubigeo_llegada TEXT NOT NULL,
    direccion_llegada TEXT NOT NULL,
    doc_referencia_tipo TEXT NOT NULL DEFAULT '',
    doc_referencia_serie TEXT NOT NULL DEFAULT '',
    doc_referencia_numero INTEGER,
    vehiculo_placa TEXT NOT NULL DEFAULT '',
    conductor_tipo_doc TEXT NOT NULL DEFAULT '1',
    conductor_nro_doc TEXT NOT NULL DEFAULT '',
    conductor_nombre TEXT NOT NULL DEFAULT '',
    conductor_licencia TEXT NOT NULL DEFAULT '',
    transportista_ruc TEXT NOT NULL DEFAULT '',
    transportista_razon_social TEXT NOT NULL DEFAULT '',
    transportista_registro_mtc TEXT NOT NULL DEFAULT '',
    observaciones TEXT NOT NULL DEFAULT '',
    estado_sunat TEXT NOT NULL DEFAULT 'aceptada',
    xml_filename TEXT NOT NULL DEFAULT '',
    xml_content TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS guia_remision_detalle (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guia_id INTEGER NOT NULL,
    item INTEGER NOT NULL,
    codigo_producto TEXT NOT NULL DEFAULT '',
    descripcion TEXT NOT NULL,
    cantidad REAL NOT NULL,
    unidad TEXT NOT NULL DEFAULT 'NIU',
    FOREIGN KEY (guia_id) REFERENCES guias_remision(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notas_credito (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    serie TEXT NOT NULL,
    correlativo INTEGER NOT NULL,
    fecha_emision TEXT NOT NULL,
    codmoneda TEXT NOT NULL DEFAULT 'PEN',
    op_gravadas REAL NOT NULL,
    igv REAL NOT NULL,
    total REAL NOT NULL,
    doc_type TEXT NOT NULL,
    doc_number TEXT NOT NULL,
    razon_social TEXT NOT NULL,
    direccion TEXT NOT NULL,
    venta_ref_id INTEGER,
    tipocomp_ref TEXT NOT NULL,
    serie_ref TEXT NOT NULL,
    correlativo_ref INTEGER NOT NULL,
    codmotivo TEXT NOT NULL,
    motivo_descripcion TEXT NOT NULL,
    estado_sunat TEXT NOT NULL DEFAULT 'aceptada',
    xml_filename TEXT NOT NULL DEFAULT '',
    xml_content TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS nota_credito_detalle (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nota_id INTEGER NOT NULL,
    item INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    descripcion TEXT NOT NULL,
    cantidad REAL NOT NULL,
    valor_unitario REAL NOT NULL,
    precio_unitario REAL NOT NULL,
    igv REAL NOT NULL,
    valor_total REAL NOT NULL,
    importe_total REAL NOT NULL,
    unidad TEXT NOT NULL DEFAULT 'NIU',
    FOREIGN KEY (nota_id) REFERENCES notas_credito(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS venta_formas_pago (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    forma TEXT NOT NULL,
    monto REAL NOT NULL,
    nro_operacion TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipodoc TEXT NOT NULL DEFAULT '1',
    nrodoc TEXT NOT NULL UNIQUE,
    razon_social TEXT NOT NULL,
    direccion TEXT NOT NULL DEFAULT '',
    ubigeo TEXT NOT NULL DEFAULT '',
    telefono TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS proveedores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipodoc TEXT NOT NULL DEFAULT '6',
    ruc TEXT NOT NULL UNIQUE,
    razon_social TEXT NOT NULL,
    direccion TEXT NOT NULL DEFAULT '',
    telefono TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS transportistas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ruc TEXT NOT NULL UNIQUE,
    razon_social TEXT NOT NULL,
    registro_mtc TEXT NOT NULL DEFAULT '',
    telefono TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS conductores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo_doc TEXT NOT NULL DEFAULT '1',
    nro_doc TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    licencia TEXT NOT NULL,
    placa TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS compras (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo_documento TEXT NOT NULL,
    serie TEXT NOT NULL DEFAULT '',
    numero TEXT NOT NULL DEFAULT '',
    fecha_emision TEXT NOT NULL,
    proveedor_id INTEGER,
    proveedor_nombre TEXT NOT NULL,
    proveedor_doc TEXT NOT NULL DEFAULT '',
    local_id INTEGER NOT NULL DEFAULT 1,
    moneda TEXT NOT NULL DEFAULT 'PEN',
    total_gravadas REAL NOT NULL DEFAULT 0,
    igv REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL DEFAULT 0,
    observaciones TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS compra_detalle (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    compra_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    sku TEXT NOT NULL DEFAULT '',
    cantidad REAL NOT NULL,
    precio_con_igv REAL NOT NULL,
    precio_sin_igv REAL NOT NULL,
    igv REAL NOT NULL,
    total REAL NOT NULL,
    FOREIGN KEY (compra_id) REFERENCES compras(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS kardex_movimientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    local_id INTEGER NOT NULL DEFAULT 1,
    fecha TEXT NOT NULL DEFAULT (datetime('now')),
    tipo_movimiento TEXT NOT NULL,
    origen TEXT NOT NULL,
    documento_ref TEXT NOT NULL,
    detalle TEXT NOT NULL DEFAULT '',
    cantidad REAL NOT NULL,
    costo_unitario REAL NOT NULL DEFAULT 0,
    saldo_posterior REAL NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS pagos_recibidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER,
    comprobante_ref TEXT NOT NULL DEFAULT '',
    fecha_pago TEXT NOT NULL DEFAULT (datetime('now')),
    cliente_nombre TEXT NOT NULL,
    cliente_doc TEXT NOT NULL DEFAULT '',
    monto REAL NOT NULL,
    moneda TEXT NOT NULL DEFAULT 'PEN',
    tipo TEXT NOT NULL DEFAULT 'CONTADO',
    metodo_pago TEXT NOT NULL DEFAULT 'Efectivo',
    comprobante_pago TEXT NOT NULL DEFAULT '',
    observacion TEXT NOT NULL DEFAULT '',
    credito_id INTEGER,
    cuota_id INTEGER,
    estado TEXT NOT NULL DEFAULT 'registrado'
  );

  CREATE TABLE IF NOT EXISTS creditos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    comprobante_ref TEXT NOT NULL,
    cliente_nombre TEXT NOT NULL,
    cliente_doc TEXT NOT NULL DEFAULT '',
    fecha_credito TEXT NOT NULL,
    monto_total REAL NOT NULL,
    cuota_inicial REAL NOT NULL DEFAULT 0,
    saldo_pendiente REAL NOT NULL,
    moneda TEXT NOT NULL DEFAULT 'PEN',
    frecuencia TEXT NOT NULL DEFAULT 'mensual',
    num_cuotas INTEGER NOT NULL DEFAULT 1,
    estado TEXT NOT NULL DEFAULT 'activo',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cuota_credito (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    credito_id INTEGER NOT NULL,
    numero INTEGER NOT NULL,
    fecha_vencimiento TEXT NOT NULL,
    monto REAL NOT NULL,
    saldo_restante REAL NOT NULL,
    estado TEXT NOT NULL DEFAULT 'pendiente',
    FOREIGN KEY (credito_id) REFERENCES creditos(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS traslados (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha TEXT NOT NULL,
    origen_local_id INTEGER NOT NULL,
    destino_local_id INTEGER NOT NULL,
    usuario_nombre TEXT NOT NULL DEFAULT 'Administrador',
    observaciones TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'ACTIVO',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS traslado_detalle (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    traslado_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    sku TEXT NOT NULL DEFAULT '',
    cantidad REAL NOT NULL,
    FOREIGN KEY (traslado_id) REFERENCES traslados(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS usuarios_erp (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    usuario TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL DEFAULT '',
    rol TEXT NOT NULL DEFAULT 'vendedor',
    local_id INTEGER NOT NULL DEFAULT 1,
    activo INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Safe migrations for existing SQLite databases
const localCols = db.prepare('PRAGMA table_info(locales)').all() as Array<{ name: string }>;
if (!localCols.some((c) => c.name === 'numero_serie')) {
  db.exec('ALTER TABLE locales ADD COLUMN numero_serie INTEGER NOT NULL DEFAULT 1');
}

const emisorCols = db.prepare('PRAGMA table_info(emisor_config)').all() as Array<{ name: string }>;
const emisorColNames = new Set(emisorCols.map((c) => c.name));
const missingEmisorCols: Array<[string, string]> = [
  ['jsonpe_token', "TEXT NOT NULL DEFAULT ''"],
  ['cert_filename', "TEXT NOT NULL DEFAULT ''"],
  ['cert_storage_path', "TEXT NOT NULL DEFAULT ''"],
  ['cert_password', "TEXT NOT NULL DEFAULT ''"],
  ['cert_uploaded_at', 'TEXT'],
  ['yape_qr_url', "TEXT NOT NULL DEFAULT ''"],
  ['yape_phone', "TEXT NOT NULL DEFAULT ''"],
  ['yape_holder', "TEXT NOT NULL DEFAULT ''"],
  ['plin_qr_url', "TEXT NOT NULL DEFAULT ''"],
  ['plin_phone', "TEXT NOT NULL DEFAULT ''"],
  ['plin_holder', "TEXT NOT NULL DEFAULT ''"],
  ['logo_url', "TEXT NOT NULL DEFAULT ''"],
  ['actividad_economica', "TEXT NOT NULL DEFAULT ''"],
  ['facebook_url', "TEXT NOT NULL DEFAULT ''"],
  ['instagram_url', "TEXT NOT NULL DEFAULT ''"],
  ['tiktok_url', "TEXT NOT NULL DEFAULT ''"],
  ['youtube_url', "TEXT NOT NULL DEFAULT ''"],
  ['x_url', "TEXT NOT NULL DEFAULT ''"],
  ['linkedin_url', "TEXT NOT NULL DEFAULT ''"],
  ['pinterest_url', "TEXT NOT NULL DEFAULT ''"],
  ['telegram_url', "TEXT NOT NULL DEFAULT ''"],
];
for (const [col, def] of missingEmisorCols) {
  if (!emisorColNames.has(col)) {
    db.exec(`ALTER TABLE emisor_config ADD COLUMN ${col} ${def}`);
  }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS reclamaciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    tipo_doc TEXT NOT NULL DEFAULT '1',
    nro_doc TEXT NOT NULL,
    nombre_completo TEXT NOT NULL,
    domicilio TEXT NOT NULL,
    telefono TEXT NOT NULL,
    email TEXT NOT NULL,
    es_menor INTEGER NOT NULL DEFAULT 0,
    apoderado TEXT NOT NULL DEFAULT '',
    bien_tipo TEXT NOT NULL DEFAULT 'PRODUCTO',
    monto_reclamado REAL NOT NULL DEFAULT 0,
    nro_pedido TEXT NOT NULL DEFAULT '',
    descripcion_bien TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'RECLAMO',
    detalle TEXT NOT NULL,
    pedido_consumidor TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'PENDIENTE',
    respuesta_proveedor TEXT NOT NULL DEFAULT '',
    fecha_respuesta TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS auth_rate_limits (
    scope_key TEXT PRIMARY KEY,
    failed_count INTEGER NOT NULL DEFAULT 0,
    first_failed_at INTEGER NOT NULL DEFAULT 0,
    last_failed_at INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0,
    lockout_level INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS caja_categorias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo TEXT NOT NULL,
    nombre TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(tipo, nombre)
  );

  CREATE TABLE IF NOT EXISTS caja_sesiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    local_id INTEGER NOT NULL DEFAULT 1,
    usuario_apertura TEXT NOT NULL DEFAULT 'Administrador',
    usuario_cierre TEXT NOT NULL DEFAULT '',
    fecha_apertura TEXT NOT NULL DEFAULT (datetime('now')),
    fecha_cierre TEXT,
    monto_inicial REAL NOT NULL DEFAULT 0,
    total_ingresos_pedidos REAL NOT NULL DEFAULT 0,
    cantidad_pedidos_atendidos INTEGER NOT NULL DEFAULT 0,
    total_ingresos_manuales REAL NOT NULL DEFAULT 0,
    total_egresos REAL NOT NULL DEFAULT 0,
    monto_esperado REAL NOT NULL DEFAULT 0,
    monto_cierre_real REAL,
    diferencia REAL NOT NULL DEFAULT 0,
    estado TEXT NOT NULL DEFAULT 'ABIERTA',
    observaciones_apertura TEXT NOT NULL DEFAULT '',
    observaciones_cierre TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS caja_movimientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    caja_id INTEGER NOT NULL,
    tipo TEXT NOT NULL,
    categoria_id INTEGER,
    categoria_nombre TEXT NOT NULL,
    concepto TEXT NOT NULL,
    metodo_pago TEXT NOT NULL DEFAULT 'efectivo',
    monto REAL NOT NULL,
    comprobante_ref TEXT NOT NULL DEFAULT '',
    adjunto_url TEXT NOT NULL DEFAULT '',
    adjunto_nombre TEXT NOT NULL DEFAULT '',
    adjunto_tipo TEXT NOT NULL DEFAULT '',
    usuario_registro TEXT NOT NULL DEFAULT 'Administrador',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (caja_id) REFERENCES caja_sesiones(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_caja_sesiones_local_estado ON caja_sesiones(local_id, estado);
  CREATE INDEX IF NOT EXISTS idx_caja_movimientos_caja_id ON caja_movimientos(caja_id);
`);

const cajaCatCountRow = db.prepare('SELECT COUNT(*) as c FROM caja_categorias').get() as { c: number };
if (Number(cajaCatCountRow?.c || 0) === 0) {
  const insCat = db.prepare('INSERT OR IGNORE INTO caja_categorias (tipo, nombre) VALUES (?, ?)');
  const defaultEgresos = [
    'Pago a proveedores',
    'Servicios (luz, agua, internet)',
    'Movilidad / Delivery',
    'Compra de insumos',
    'Alquiler',
    'Pago de personal / Adelantos',
    'Mantenimiento y limpieza',
    'Gastos varios',
  ];
  const defaultIngresos = [
    'Aporte de efectivo a caja',
    'Cobranza de crédito / deuda',
    'Venta sin comprobante / otros',
    'Devolución de proveedor',
    'Ingreso extraordinario',
  ];
  for (const name of defaultEgresos) {
    insCat.run('EGRESO', name);
  }
  for (const name of defaultIngresos) {
    insCat.run('INGRESO', name);
  }
}

const prodCols = db.prepare('PRAGMA table_info(products)').all() as Array<{ name: string }>;
const prodColNames = new Set(prodCols.map((c) => c.name));
if (!prodColNames.has('unit_code')) {
  db.exec("ALTER TABLE products ADD COLUMN unit_code TEXT NOT NULL DEFAULT 'NIU'");
}
if (!prodColNames.has('units_per_pack')) {
  db.exec('ALTER TABLE products ADD COLUMN units_per_pack INTEGER NOT NULL DEFAULT 1');
}
if (!prodColNames.has('active')) {
  db.exec('ALTER TABLE products ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
}

const usuarioCols = db.prepare('PRAGMA table_info(usuarios_erp)').all() as Array<{ name: string }>;
if (!usuarioCols.some((c) => c.name === 'password_hash')) {
  db.exec("ALTER TABLE usuarios_erp ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''");
}

const orderItemCols = db.prepare('PRAGMA table_info(order_items)').all() as Array<{ name: string }>;
const orderItemColNames = new Set(orderItemCols.map((c) => c.name));
if (!orderItemColNames.has('unit_code')) {
  db.exec("ALTER TABLE order_items ADD COLUMN unit_code TEXT NOT NULL DEFAULT 'NIU'");
}
if (!orderItemColNames.has('unit_factor')) {
  db.exec('ALTER TABLE order_items ADD COLUMN unit_factor INTEGER NOT NULL DEFAULT 1');
}
if (!orderItemColNames.has('base_quantity')) {
  db.exec('ALTER TABLE order_items ADD COLUMN base_quantity INTEGER NOT NULL DEFAULT 1');
}

const orderCols = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
const colNames = new Set(orderCols.map((c) => c.name));
const missingOrderCols: Array<[string, string]> = [
  ['paid_upfront', 'REAL NOT NULL DEFAULT 0'],
  ['balance_due', 'REAL NOT NULL DEFAULT 0'],
  ['receipt_type', "TEXT NOT NULL DEFAULT '03'"],
  ['doc_type', "TEXT NOT NULL DEFAULT '1'"],
  ['doc_number', "TEXT NOT NULL DEFAULT ''"],
  ['business_name', "TEXT NOT NULL DEFAULT ''"],
  ['delivery_type', "TEXT NOT NULL DEFAULT 'DELIVERY'"],
  ['pickup_local_id', 'INTEGER'],
  ['pickup_local_name', "TEXT NOT NULL DEFAULT ''"],
  ['shipping_ubigeo', "TEXT NOT NULL DEFAULT ''"],
  ['op_gravadas', 'REAL NOT NULL DEFAULT 0'],
  ['igv_amount', 'REAL NOT NULL DEFAULT 0'],
  ['tipocomp', "TEXT NOT NULL DEFAULT '10'"],
  ['serie', "TEXT NOT NULL DEFAULT 'P001'"],
  ['correlativo', 'INTEGER NOT NULL DEFAULT 1'],
  ['estado_sunat', "TEXT NOT NULL DEFAULT 'pendiente'"],
  ['pago_verificado', 'INTEGER NOT NULL DEFAULT 0'],
  ['proforma_origen_id', 'INTEGER'],
  ['venta_convertida_id', 'INTEGER'],
  ['xml_filename', "TEXT NOT NULL DEFAULT ''"],
  ['xml_content', "TEXT NOT NULL DEFAULT ''"],
  ['payment_operation_number', "TEXT NOT NULL DEFAULT ''"],
  ['payment_proof_url', "TEXT NOT NULL DEFAULT ''"],
];
for (const [col, def] of missingOrderCols) {
  if (!colNames.has(col)) {
    db.exec(`ALTER TABLE orders ADD COLUMN ${col} ${def}`);
  }
}
db.exec(
  "UPDATE orders SET paid_upfront = total, balance_due = 0 WHERE paid_upfront = 0 AND balance_due = 0 AND total > 0 AND payment_method != 'contra_entrega'"
);
db.exec(
  'UPDATE orders SET op_gravadas = ROUND(total / 1.18, 2), igv_amount = ROUND(total - (total / 1.18), 2) WHERE op_gravadas = 0 AND total > 0'
);

function mapEmisorRow(row: Record<string, unknown>): EmisorConfig {
  return {
    id: Number(row.id),
    tipodoc: String(row.tipodoc || '6'),
    ruc: String(row.ruc),
    razonSocial: String(row.razon_social),
    nombreComercial: String(row.nombre_comercial || ''),
    direccion: String(row.direccion),
    pais: String(row.pais || 'PE'),
    departamento: String(row.departamento || ''),
    provincia: String(row.provincia || ''),
    distrito: String(row.distrito || ''),
    ubigeo: String(row.ubigeo || '150122'),
    telefono: String(row.telefono || ''),
    hasApiToken: Boolean(String(row.jsonpe_token || '').trim() || process.env.JSONPE_API_TOKEN),
    hasDigitalCert: Boolean(String(row.cert_storage_path || '').trim()),
    certFilename: String(row.cert_filename || ''),
    certUploadedAt: row.cert_uploaded_at ? String(row.cert_uploaded_at) : null,
    hasCertPassword: Boolean(String(row.cert_password || '').trim()),
    yapeQrUrl: String(row.yape_qr_url || ''),
    yapePhone: String(row.yape_phone || ''),
    yapeHolder: String(row.yape_holder || ''),
    plinQrUrl: String(row.plin_qr_url || ''),
    plinPhone: String(row.plin_phone || ''),
    plinHolder: String(row.plin_holder || ''),
    logoUrl: String(row.logo_url || ''),
    actividadEconomica: String(row.actividad_economica || ''),
    facebookUrl: String(row.facebook_url || ''),
    instagramUrl: String(row.instagram_url || ''),
    tiktokUrl: String(row.tiktok_url || ''),
    youtubeUrl: String(row.youtube_url || ''),
    xUrl: String(row.x_url || ''),
    linkedinUrl: String(row.linkedin_url || ''),
    pinterestUrl: String(row.pinterest_url || ''),
    telegramUrl: String(row.telegram_url || ''),
  };
}

function mapReclamacionRow(row: Record<string, unknown>): Reclamacion {
  return {
    id: Number(row.id),
    codigo: String(row.codigo),
    tipoDoc: (String(row.tipo_doc || '1') as SunatDocType),
    nroDoc: String(row.nro_doc),
    nombreCompleto: String(row.nombre_completo),
    domicilio: String(row.domicilio),
    telefono: String(row.telefono),
    email: String(row.email),
    esMenor: Boolean(row.es_menor),
    apoderado: String(row.apoderado || ''),
    bienTipo: (row.bien_tipo === 'SERVICIO' ? 'SERVICIO' : 'PRODUCTO') as ReclamacionBien,
    montoReclamado: Number(row.monto_reclamado || 0),
    nroPedido: String(row.nro_pedido || ''),
    descripcionBien: String(row.descripcion_bien),
    tipo: (row.tipo === 'QUEJA' ? 'QUEJA' : 'RECLAMO') as ReclamacionTipo,
    detalle: String(row.detalle),
    pedidoConsumidor: String(row.pedido_consumidor),
    estado: (['PENDIENTE', 'EN_ATENCION', 'ATENDIDO'].includes(String(row.estado))
      ? String(row.estado)
      : 'PENDIENTE') as ReclamacionEstado,
    respuestaProveedor: String(row.respuesta_proveedor || ''),
    fechaRespuesta: row.fecha_respuesta ? String(row.fecha_respuesta) : null,
    createdAt: String(row.created_at),
  };
}

function mapProductRow(row: Record<string, unknown>): Product {
  const rawUnit = String(row.unit_code || 'NIU');
  const unitCode: ProductUnitCode = ['NIU', 'DEC', 'DZN', 'CEN', 'BX'].includes(rawUnit)
    ? (rawUnit as ProductUnitCode)
    : 'NIU';
  const unitsPerPack = Math.max(1, Number(row.units_per_pack || PRODUCT_UNITS_META[unitCode].defaultFactor));
  return {
    id: Number(row.id),
    sku: String(row.sku),
    name: String(row.name),
    brand: String(row.brand),
    category: String(row.category),
    description: String(row.description),
    price: Number(row.price),
    compareAtPrice: row.compare_at_price != null ? Number(row.compare_at_price) : null,
    stock: Number(row.stock),
    imageUrl: String(row.image_url),
    imagePosition: row.image_position ? String(row.image_position) : 'center',
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    shippingLabel: String(row.shipping_label),
    specs: JSON.parse(String(row.specs_json || '[]')) as string[],
    variants: JSON.parse(String(row.variants_json || '[]')) as string[],
    featured: Boolean(row.featured),
    active: row.active === undefined || row.active === null ? true : Boolean(row.active),
    unitCode,
    unitsPerPack,
    createdAt: String(row.created_at),
  };
}

function mapOrderRow(row: Record<string, unknown>): Order {
  const orderId = Number(row.id);
  const itemRows = db
    .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Record<string, unknown>[];
  const eventRows = db
    .prepare('SELECT * FROM tracking_events WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Record<string, unknown>[];

  const items: OrderItem[] = itemRows.map((ir) => {
    const rawUnit = String(ir.unit_code || 'NIU');
    const unitCode: ProductUnitCode = ['NIU', 'DEC', 'DZN', 'CEN', 'BX'].includes(rawUnit)
      ? (rawUnit as ProductUnitCode)
      : 'NIU';
    const unitFactor = Math.max(1, Number(ir.unit_factor || 1));
    const qty = Number(ir.quantity);
    return {
      id: Number(ir.id),
      productId: Number(ir.product_id),
      name: String(ir.name),
      imageUrl: String(ir.image_url),
      variant: String(ir.variant),
      unitCode,
      unitFactor,
      baseQuantity: Number(ir.base_quantity || qty * unitFactor),
      unitPrice: Number(ir.unit_price),
      quantity: qty,
    };
  });

  const trackingEvents: TrackingEvent[] = eventRows.map((er) => ({
    id: Number(er.id),
    orderId: Number(er.order_id),
    status: String(er.status) as OrderStatus,
    title: String(er.title),
    location: String(er.location),
    description: String(er.description),
    courier: String(er.courier),
    progressPercent: Number(er.progress_percent),
    timestamp: String(er.timestamp),
  }));

  const total = Number(row.total);
  const opGravadas =
    row.op_gravadas && Number(row.op_gravadas) > 0
      ? Number(row.op_gravadas)
      : Number((total / 1.18).toFixed(2));
  const igvAmount =
    row.igv_amount && Number(row.igv_amount) > 0
      ? Number(row.igv_amount)
      : Number((total - opGravadas).toFixed(2));

  const xmlFilename = String(row.xml_filename || '');
  const xmlContent = String(row.xml_content || '');

  const formaRows = db
    .prepare('SELECT id, forma, monto, nro_operacion FROM venta_formas_pago WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Record<string, unknown>[];

  const formasPago = formaRows.map((fr) => {
    const f = String(fr.forma || 'contra_entrega');
    const metodo: PaymentMethod = ['visa', 'credito', 'yape', 'plin', 'contra_entrega'].includes(f)
      ? (f as PaymentMethod)
      : 'contra_entrega';
    return {
      id: Number(fr.id),
      metodo,
      forma: f,
      monto: Number(fr.monto),
      nroOperacion: String(fr.nro_operacion || ''),
    };
  });

  return {
    id: orderId,
    trackingCode: String(row.tracking_code),
    customerName: String(row.customer_name),
    customerEmail: String(row.customer_email),
    customerPhone: String(row.customer_phone),
    receiptType: String(row.receipt_type || '03') as SunatReceiptType,
    docType: String(row.doc_type || '1') as SunatDocType,
    docNumber: String(row.doc_number || ''),
    businessName: String(row.business_name || row.customer_name),
    deliveryType: String(row.delivery_type || 'DELIVERY') as DeliveryType,
    pickupLocalId: row.pickup_local_id != null ? Number(row.pickup_local_id) : null,
    pickupLocalName: String(row.pickup_local_name || ''),
    shippingAddress: String(row.shipping_address),
    shippingDistrict: String(row.shipping_district),
    shippingUbigeo: String(row.shipping_ubigeo || ''),
    shippingReference: String(row.shipping_reference || ''),
    paymentMethod: String(row.payment_method) as PaymentMethod,
    paymentDetails: String(row.payment_details),
    operationNumber: String(row.payment_operation_number || ''),
    paymentProofUrl: String(row.payment_proof_url || ''),
    formasPago,
    subtotal: Number(row.subtotal),
    opGravadas,
    igvAmount,
    shippingCost: Number(row.shipping_cost),
    total,
    paidUpfront: row.paid_upfront != null ? Number(row.paid_upfront) : total,
    balanceDueOnDelivery: row.balance_due != null ? Number(row.balance_due) : 0,
    status: String(row.status) as OrderStatus,
    courier: String(row.courier),
    estimatedDelivery: String(row.estimated_delivery),
    tipocomp: (['10', '01', '03'].includes(String(row.tipocomp))
      ? String(row.tipocomp)
      : '10') as '10' | '01' | '03',
    serie: String(row.serie || 'P001'),
    correlativo: Number(row.correlativo || orderId),
    estadoSunat: String(row.estado_sunat || 'pendiente') as SunatEstado,
    pagoVerificado: Boolean(row.pago_verificado),
    proformaOrigenId: row.proforma_origen_id != null ? Number(row.proforma_origen_id) : null,
    ventaConvertidaId: row.venta_convertida_id != null ? Number(row.venta_convertida_id) : null,
    xmlFilename,
    hasXml: xmlFilename.length > 0 && xmlContent.length > 0,
    items,
    trackingEvents,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapGuiaRow(row: Record<string, unknown>): GuiaRemision {
  const guiaId = Number(row.id);
  const itemRows = db
    .prepare('SELECT * FROM guia_remision_detalle WHERE guia_id = ? ORDER BY item ASC')
    .all(guiaId) as Record<string, unknown>[];

  const items: GuiaRemisionItem[] = itemRows.map((ir) => ({
    id: Number(ir.id),
    item: Number(ir.item),
    codigoProducto: String(ir.codigo_producto || ''),
    descripcion: String(ir.descripcion),
    cantidad: Number(ir.cantidad),
    unidad: String(ir.unidad || 'NIU'),
  }));

  return {
    id: guiaId,
    serie: String(row.serie),
    correlativo: Number(row.correlativo),
    fechaEmision: String(row.fecha_emision),
    horaEmision: String(row.hora_emision),
    fechaTraslado: String(row.fecha_traslado),
    codmotivo: String(row.codmotivo),
    descripcionMotivo: String(row.descripcion_motivo),
    modalidadTransporte: String(row.modalidad_transporte) as 'PRIVADO' | 'PUBLICO',
    pesoTotal: Number(row.peso_total),
    unidadPeso: String(row.unidad_peso || 'KGM') as 'KGM' | 'TNE',
    numBultos: row.num_bultos != null ? Number(row.num_bultos) : null,
    tipodocDestinatario: String(row.tipodoc_destinatario || '6') as SunatDocType,
    rucDestinatario: String(row.ruc_destinatario),
    razonSocialDestinatario: String(row.razon_social_destinatario),
    direccionDestinatario: String(row.direccion_destinatario || ''),
    ubigeoPartida: String(row.ubigeo_partida),
    direccionPartida: String(row.direccion_partida),
    ubigeoLlegada: String(row.ubigeo_llegada),
    direccionLlegada: String(row.direccion_llegada),
    docReferenciaTipo: String(row.doc_referencia_tipo || ''),
    docReferenciaSerie: String(row.doc_referencia_serie || ''),
    docReferenciaNumero:
      row.doc_referencia_numero != null ? Number(row.doc_referencia_numero) : null,
    vehiculoPlaca: String(row.vehiculo_placa || ''),
    conductorTipoDoc: String(row.conductor_tipo_doc || '1'),
    conductorNroDoc: String(row.conductor_nro_doc || ''),
    conductorNombre: String(row.conductor_nombre || ''),
    conductorLicencia: String(row.conductor_licencia || ''),
    transportistaRuc: String(row.transportista_ruc || ''),
    transportistaRazonSocial: String(row.transportista_razon_social || ''),
    transportistaRegistroMtc: String(row.transportista_registro_mtc || ''),
    observaciones: String(row.observaciones || ''),
    estadoSunat: String(row.estado_sunat || 'aceptada') as SunatEstado,
    xmlFilename: String(row.xml_filename || ''),
    items,
    createdAt: String(row.created_at),
  };
}

function mapNotaCreditoRow(row: Record<string, unknown>): NotaCredito {
  const notaId = Number(row.id);
  const itemRows = db
    .prepare('SELECT * FROM nota_credito_detalle WHERE nota_id = ? ORDER BY item ASC')
    .all(notaId) as Record<string, unknown>[];

  const items: NotaCreditoItem[] = itemRows.map((ir) => ({
    id: Number(ir.id),
    item: Number(ir.item),
    productId: Number(ir.product_id),
    descripcion: String(ir.descripcion),
    cantidad: Number(ir.cantidad),
    valorUnitario: Number(ir.valor_unitario),
    precioUnitario: Number(ir.precio_unitario),
    igv: Number(ir.igv),
    valorTotal: Number(ir.valor_total),
    importeTotal: Number(ir.importe_total),
    unidad: String(ir.unidad || 'NIU'),
  }));

  return {
    id: notaId,
    serie: String(row.serie),
    correlativo: Number(row.correlativo),
    fechaEmision: String(row.fecha_emision),
    codmoneda: String(row.codmoneda || 'PEN'),
    opGravadas: Number(row.op_gravadas),
    igv: Number(row.igv),
    total: Number(row.total),
    docType: String(row.doc_type) as SunatDocType,
    docNumber: String(row.doc_number),
    razonSocial: String(row.razon_social),
    direccion: String(row.direccion),
    ventaRefId: row.venta_ref_id != null ? Number(row.venta_ref_id) : null,
    tipocompRef: String(row.tipocomp_ref) as '01' | '03',
    serieRef: String(row.serie_ref),
    correlativoRef: Number(row.correlativo_ref),
    codmotivo: String(row.codmotivo),
    motivoDescripcion: String(row.motivo_descripcion),
    estadoSunat: String(row.estado_sunat || 'aceptada') as SunatEstado,
    xmlFilename: String(row.xml_filename || ''),
    items,
    createdAt: String(row.created_at),
  };
}

function buildOrderXmlItems(order: Order): SunatVentaDetalleXmlItem[] {
  const lines: SunatVentaDetalleXmlItem[] = order.items.map((it, idx) => {
    const qty = it.quantity;
    const precioUnit = Number(it.unitPrice.toFixed(2));
    const valorUnit = Number((precioUnit / 1.18).toFixed(2));
    const impLine = Number((precioUnit * qty).toFixed(2));
    const valLine = Number((impLine / 1.18).toFixed(2));
    const igvLine = Number((impLine - valLine).toFixed(2));
    return {
      item: idx + 1,
      codigo: String(it.productId),
      descripcion: `${it.name} (${it.variant})`,
      cantidad: qty,
      unidad: it.unitCode || 'NIU',
      valorUnitario: valorUnit,
      precioUnitario: precioUnit,
      igv: igvLine,
      valorTotal: valLine,
      porcentajeIgv: 18,
    };
  });

  if (order.shippingCost > 0) {
    const shipTotal = Number(order.shippingCost.toFixed(2));
    const shipVal = Number((shipTotal / 1.18).toFixed(2));
    const shipIgv = Number((shipTotal - shipVal).toFixed(2));
    lines.push({
      item: lines.length + 1,
      codigo: 'ENVIO',
      descripcion: 'Servicio de Envío Express',
      cantidad: 1,
      unidad: 'ZZ',
      valorUnitario: shipVal,
      precioUnitario: shipTotal,
      igv: shipIgv,
      valorTotal: shipVal,
      porcentajeIgv: 18,
    });
  }
  return lines;
}

function seedInitialData(): void {
  const emisorCount = db.prepare('SELECT COUNT(*) as count FROM emisor_config').get() as {
    count: number;
  };
  if (emisorCount.count === 0) {
    db.prepare(
      `INSERT INTO emisor_config (
        id, tipodoc, ruc, razon_social, nombre_comercial, direccion, pais,
        departamento, provincia, distrito, ubigeo, telefono
      ) VALUES (1, '6', ?, ?, ?, ?, 'PE', ?, ?, ?, ?, ?)`
    ).run(
      '20604519821',
      'MERCOVA COMERCIAL S.A.C.',
      'MERCOVA PERÚ',
      'Av. José Larco 1150, Miraflores, Lima',
      'LIMA',
      'LIMA',
      'MIRAFLORES',
      '150122',
      '(01) 445-8920'
    );
  }

  const localCount = db.prepare('SELECT COUNT(*) as count FROM locales').get() as {
    count: number;
  };
  if (localCount.count === 0) {
    const insertLocal = db.prepare(
      'INSERT INTO locales (nombre, tipo, direccion, telefono, numero_serie, estado) VALUES (?, ?, ?, ?, ?, 1)'
    );
    insertLocal.run(
      'Tienda Principal — Miraflores',
      'TIENDA',
      'Av. José Larco 1150, Miraflores, Lima',
      '(01) 445-8920',
      1
    );
    insertLocal.run(
      'Sucursal Centro Comercial — San Isidro',
      'TIENDA',
      'Av. Javier Prado Este 1420, San Isidro, Lima',
      '(01) 421-3340',
      2
    );
    insertLocal.run(
      'Almacén Central — Surquillo',
      'ALMACEN',
      'Av. Tomás Marsano 890, Surquillo, Lima',
      '(01) 271-5510',
      3
    );
  }

  const seriesCount = db.prepare('SELECT COUNT(*) as count FROM sunat_series').get() as {
    count: number;
  };
  if (seriesCount.count === 0) {
    const insSerie = db.prepare(
      'INSERT INTO sunat_series (tipocomp, serie, correlativo, local_id) VALUES (?, ?, ?, ?)'
    );
    const seedSeries: Array<[string, string, number, number]> = [
      ['10', 'P001', 0, 1],
      ['01', 'F001', 0, 1],
      ['03', 'B001', 0, 1],
      ['09', 'T001', 0, 1],
      ['07', 'FC01', 0, 1],
      ['07', 'BC01', 0, 1],
      ['10', 'P002', 0, 2],
      ['01', 'F002', 0, 2],
      ['03', 'B002', 0, 2],
      ['09', 'T002', 0, 2],
      ['07', 'FC02', 0, 2],
      ['07', 'BC02', 0, 2],
    ];
    for (const row of seedSeries) {
      insSerie.run(...row);
    }
  }

  const ubigeoCount = db.prepare('SELECT COUNT(*) as count FROM ubigeos').get() as {
    count: number;
  };
  if (ubigeoCount.count === 0) {
    const insUbi = db.prepare(
      'INSERT INTO ubigeos (ubigeo, distrito, provincia, departamento) VALUES (?, ?, ?, ?)'
    );
    const commonUbigeos: Array<[string, string, string, string]> = [
      ['150101', 'LIMA', 'LIMA', 'LIMA'],
      ['150103', 'ATE', 'LIMA', 'LIMA'],
      ['150104', 'BARRANCO', 'LIMA', 'LIMA'],
      ['150105', 'BREÑA', 'LIMA', 'LIMA'],
      ['150108', 'CHORRILLOS', 'LIMA', 'LIMA'],
      ['150110', 'COMAS', 'LIMA', 'LIMA'],
      ['150112', 'INDEPENDENCIA', 'LIMA', 'LIMA'],
      ['150113', 'JESÚS MARÍA', 'LIMA', 'LIMA'],
      ['150114', 'LA MOLINA', 'LIMA', 'LIMA'],
      ['150115', 'LA VICTORIA', 'LIMA', 'LIMA'],
      ['150116', 'LINCE', 'LIMA', 'LIMA'],
      ['150117', 'LOS OLIVOS', 'LIMA', 'LIMA'],
      ['150120', 'MAGDALENA DEL MAR', 'LIMA', 'LIMA'],
      ['150121', 'PUEBLO LIBRE', 'LIMA', 'LIMA'],
      ['150122', 'MIRAFLORES', 'LIMA', 'LIMA'],
      ['150130', 'SAN BORJA', 'LIMA', 'LIMA'],
      ['150131', 'SAN ISIDRO', 'LIMA', 'LIMA'],
      ['150132', 'SAN JUAN DE LURIGANCHO', 'LIMA', 'LIMA'],
      ['150133', 'SAN JUAN DE MIRAFLORES', 'LIMA', 'LIMA'],
      ['150134', 'SAN LUIS', 'LIMA', 'LIMA'],
      ['150135', 'SAN MARTÍN DE PORRES', 'LIMA', 'LIMA'],
      ['150136', 'SAN MIGUEL', 'LIMA', 'LIMA'],
      ['150140', 'SANTIAGO DE SURCO', 'LIMA', 'LIMA'],
      ['150141', 'SURQUILLO', 'LIMA', 'LIMA'],
      ['150142', 'VILLA EL SALVADOR', 'LIMA', 'LIMA'],
      ['070101', 'CALLAO', 'CALLAO', 'CALLAO'],
      ['070102', 'BELLAVISTA', 'CALLAO', 'CALLAO'],
      ['040101', 'AREQUIPA', 'AREQUIPA', 'AREQUIPA'],
      ['040129', 'YANAHUARA', 'AREQUIPA', 'AREQUIPA'],
      ['130101', 'TRUJILLO', 'TRUJILLO', 'LA LIBERTAD'],
      ['080101', 'CUSCO', 'CUSCO', 'CUSCO'],
      ['140101', 'CHICLAYO', 'CHICLAYO', 'LAMBAYEQUE'],
      ['200101', 'PIURA', 'PIURA', 'PIURA'],
      ['120101', 'HUANCAYO', 'HUANCAYO', 'JUNÍN'],
    ];
    for (const u of commonUbigeos) {
      insUbi.run(...u);
    }
  }

  const productCount = db.prepare('SELECT COUNT(*) as count FROM products').get() as {
    count: number;
  };
  if (productCount.count === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (
        sku, name, brand, category, description, price, compare_at_price,
        stock, image_url, image_position, rating, review_count, shipping_label,
        specs_json, variants_json, featured
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const initialProducts = [
      {
        sku: 'MRV-AUD-001',
        name: 'Audífonos Studio ANC Pro',
        brand: 'Kora Acoustic',
        category: 'Audio',
        description:
          'Cancelación activa híbrida de 48 dB con transductores de 40 mm, bisagras de aluminio cepillado y hasta 45 horas de reproducción continua con carga rápida USB-C.',
        price: 899.0,
        compareAtPrice: 1099.0,
        stock: 24,
        imageUrl: '/src/assets/images/product_wireless_headphones_1797557707750.jpg',
        imagePosition: 'center',
        rating: 4.9,
        reviewCount: 318,
        shippingLabel: 'Envío gratis hoy',
        specs: [
          'Cancelación activa adaptativa (ANC)',
          '45 h de batería · Carga rápida 10 min = 5 h',
          'Bluetooth 5.4 multipunto + audio Hi-Res',
          'Almohadillas de espuma viscoelástica',
        ],
        variants: ['Obsidiana Mate', 'Titanio Plata'],
        featured: 1,
      },
      {
        sku: 'MRV-WRB-002',
        name: 'Reloj Inteligente Apex Titanio',
        brand: 'Veloce Labs',
        category: 'Wearables',
        description:
          'Caja en titanio grado 5 con cristal de zafiro, GPS multibanda de alta precisión, monitoreo biométrico avanzado y resistencia al agua 5 ATM.',
        price: 1249.0,
        compareAtPrice: 1450.0,
        stock: 16,
        imageUrl: '/src/assets/images/product_smartwatch_titanium_1797557708611.jpg',
        imagePosition: 'center',
        rating: 4.9,
        reviewCount: 204,
        shippingLabel: 'Envío gratis 24h',
        specs: [
          'Caja de titanio 44 mm y cristal de zafiro',
          'GPS doble banda + sensor SpO2 y ECG',
          'Autonomía de hasta 7 días en uso mixto',
          'Compatible con iOS y Android',
        ],
        variants: ['44mm Grafito', '44mm Arena'],
        featured: 1,
      },
      {
        sku: 'MRV-CAF-003',
        name: 'Cafetera Espresso Barista Aura',
        brand: 'Aura Roasters',
        category: 'Café y Hogar',
        description:
          'Caldera térmica PID de calentamiento en 30 segundos, bomba italiana de 15 bares, manómetro frontal analógico y portafiltro profesional de 58 mm con mango de nogal.',
        price: 2190.0,
        compareAtPrice: 2490.0,
        stock: 9,
        imageUrl: '/src/assets/images/product_espresso_machine_1797557709481.jpg',
        imagePosition: 'center',
        rating: 5.0,
        reviewCount: 142,
        shippingLabel: 'Envío asegurado gratis',
        specs: [
          'Control térmico PID de precisión',
          'Portafiltro comercial 58 mm en nogal',
          'Lanza de vapor profesional para microespuma',
          'Garantía directa de 2 años en Perú',
        ],
        variants: ['Blanco Mate + Nogal', 'Acero Cepillado'],
        featured: 1,
      },
      {
        sku: 'MRV-CMP-004',
        name: 'Teclado Mecánico Verve 75% Aluminio',
        brand: 'Verve Gear',
        category: 'Computación',
        description:
          'Chasis CNC de aluminio anodizado con montaje gasket, perilla metálica programable, switches táctiles lubricados de fábrica y conectividad tri-modo inalámbrica.',
        price: 549.0,
        compareAtPrice: 649.0,
        stock: 31,
        imageUrl: '/src/assets/images/product_mechanical_keyboard_1797557710254.jpg',
        imagePosition: 'center',
        rating: 4.8,
        reviewCount: 276,
        shippingLabel: 'Envío gratis 24h',
        specs: [
          'Formato compacto 75% con perilla rotatoria',
          'Aluminio CNC + sistema Hot-Swap 5 pines',
          'Tri-modo: Bluetooth 5.3, 2.4 GHz y USB-C',
          'Batería 4000 mAh con keycaps PBT',
        ],
        variants: ['Switch Táctil Silencioso', 'Switch Lineal Suave'],
        featured: 1,
      },
      {
        sku: 'MRV-ACC-005',
        name: 'Mochila Ejecutiva Cuero Urbanism',
        brand: 'Urbanism Studio',
        category: 'Accesorios',
        description:
          'Confeccionada en cuero vacuno grano completo resistente a salpicaduras, compartimento acolchado para laptop de hasta 16 pulgadas y bolsillo oculto con cierre impermeable.',
        price: 469.0,
        compareAtPrice: 540.0,
        stock: 19,
        imageUrl: '/src/assets/images/product_leather_backpack_1797557708249.jpg',
        imagePosition: 'center',
        rating: 4.9,
        reviewCount: 189,
        shippingLabel: 'Envío gratis 24h',
        specs: [
          'Cuero grano completo color carbón mate',
          'Compartimento independiente laptop 16"',
          'Bolsillo lateral magnético para termo',
          'Banda trasera adaptable a maleta de viaje',
        ],
        variants: ['Carbón Mate (20L)', 'Carbón Mate (24L)'],
        featured: 1,
      },
      {
        sku: 'MRV-ILU-006',
        name: 'Lámpara Arquitectónica LED Mono',
        brand: 'Nordic Form',
        category: 'Iluminación',
        description:
          'Brazo articulado de aluminio extruido con iluminación asimétrica libre de reflejos en pantalla, CRI 97+ de fidelidad cromática y atenuación táctil progresiva.',
        price: 389.0,
        compareAtPrice: 449.0,
        stock: 22,
        imageUrl: '/src/assets/images/hero_modern_commerce_1797557708516.jpg',
        imagePosition: 'left',
        rating: 4.8,
        reviewCount: 95,
        shippingLabel: 'Envío gratis 24h',
        specs: [
          'Índice de reproducción cromática CRI 97+',
          'Temperatura regulable 2700K – 5500K',
          'Base ponderada de acero con cable trenzado',
          'Vida útil LED estimada de 50,000 horas',
        ],
        variants: ['Negro Arquitectónico', 'Aluminio Anodizado'],
        featured: 0,
      },
    ];

    const seedProductsTx = db.transaction(() => {
      for (const p of initialProducts) {
        insertProduct.run(
          p.sku,
          p.name,
          p.brand,
          p.category,
          p.description,
          p.price,
          p.compareAtPrice,
          p.stock,
          p.imageUrl,
          p.imagePosition,
          p.rating,
          p.reviewCount,
          p.shippingLabel,
          JSON.stringify(p.specs),
          JSON.stringify(p.variants),
          p.featured
        );
      }
    });
    seedProductsTx();
  }

  const orderCount = db.prepare('SELECT COUNT(*) as count FROM orders').get() as { count: number };
  const emisor = mapEmisorRow(
    db.prepare('SELECT * FROM emisor_config WHERE id = 1').get() as Record<string, unknown>
  );

  if (orderCount.count === 0) {
    const seedOrdersTx = db.transaction(() => {
      const insertOrder = db.prepare(`
        INSERT INTO orders (
          tracking_code, customer_name, customer_email, customer_phone,
          receipt_type, doc_type, doc_number, business_name,
          delivery_type, pickup_local_id, pickup_local_name,
          shipping_address, shipping_district, shipping_reference,
          payment_method, payment_details, subtotal, op_gravadas, igv_amount, shipping_cost, total,
          paid_upfront, balance_due,
          status, courier, estimated_delivery,
          tipocomp, serie, correlativo, estado_sunat, pago_verificado,
          xml_filename, xml_content, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const insertItem = db.prepare(`
        INSERT INTO order_items (order_id, product_id, name, image_url, variant, unit_price, quantity)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const insertTracking = db.prepare(`
        INSERT INTO tracking_events (order_id, status, title, location, description, courier, progress_percent, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      // Order 1: Proforma Web P001-1 (Boleta DNI solicitada, lista para emitir Boleta/Factura desde panel)
      const o1Grav = Number((1448.0 / 1.18).toFixed(2));
      const o1Igv = Number((1448.0 - o1Grav).toFixed(2));
      const o1 = insertOrder.run(
        'MRV-2026-1042',
        'Camila Mendoza Ríos',
        'camila.mendoza@correo.pe',
        '+51 987 441 209',
        '03',
        '1',
        '46821904',
        'Camila Mendoza Ríos',
        'DELIVERY',
        null,
        '',
        'Av. Pardo y Aliaga 640, Dpto. 902',
        'San Isidro, Lima',
        'Frente al parque El Olivar, portería 24h',
        'yape',
        'Yape verificado · Cód. 492817',
        1448.0,
        o1Grav,
        o1Igv,
        0,
        1448.0,
        1448.0,
        0,
        'en_transito',
        'Mercova Express GPS',
        'Hoy entre 16:00 y 19:00',
        '10',
        'P001',
        1,
        'pendiente',
        1,
        '',
        '',
        '2026-12-17 09:15:00',
        '2026-12-17 14:40:00'
      );
      const orderId1 = Number(o1.lastInsertRowid);
      insertItem.run(
        orderId1,
        1,
        'Audífonos Studio ANC Pro',
        '/src/assets/images/product_wireless_headphones_1797557707750.jpg',
        'Obsidiana Mate',
        899.0,
        1
      );
      insertItem.run(
        orderId1,
        4,
        'Teclado Mecánico Verve 75% Aluminio',
        '/src/assets/images/product_mechanical_keyboard_1797557710254.jpg',
        'Switch Táctil Silencioso',
        549.0,
        1
      );
      insertTracking.run(
        orderId1,
        'confirmado',
        'Proforma Web P001-00000001 registrada · Yape verificado',
        'Plataforma Mercova — Lima',
        'Pedido validado y registrado como Proforma SUNAT (Boleta 03 solicitada).',
        'Mercova Express GPS',
        15,
        '2026-12-17 09:15:00'
      );
      insertTracking.run(
        orderId1,
        'preparando',
        'Control de calidad y embalaje sellado',
        'Almacén Central — Surquillo, Lima',
        'Productos inspeccionados con sello de seguridad y guía generada.',
        'Mercova Express GPS',
        38,
        '2026-12-17 11:20:00'
      );
      insertTracking.run(
        orderId1,
        'en_transito',
        'Despachado hacia hub de reparto San Isidro',
        'Hub Logístico Express — Av. Javier Prado',
        'Unidad en ruta hacia el centro de distribución de tu distrito.',
        'Mercova Express GPS',
        65,
        '2026-12-17 14:40:00'
      );

      // Order 2: Factura Electrónica F001-1 ya emitida con XML UBL 2.1
      const o2Grav = Number((1249.0 / 1.18).toFixed(2));
      const o2Igv = Number((1249.0 - o2Grav).toFixed(2));
      const f2XmlName = `${emisor.ruc}-01-F001-00000001.XML`;
      const f2XmlContent = buildInvoiceXml(
        emisor,
        {
          tipodoc: '6',
          nrodoc: '20604519821',
          razonSocial: 'INVERSIONES ANDINA LABS S.A.C.',
          direccion: 'Calle Los Laureles 215, Oficina 401',
        },
        {
          tipocomp: '01',
          serie: 'F001',
          correlativo: 1,
          fechaEmision: '2026-12-16',
          horaEmision: '10:05:00',
          opGravadas: o2Grav,
          igv: o2Igv,
          total: 1249.0,
          formaPagoTipo: 'Contado',
        },
        [
          {
            item: 1,
            codigo: '2',
            descripcion: 'Reloj Inteligente Apex Titanio (44mm Grafito)',
            cantidad: 1,
            unidad: 'NIU',
            valorUnitario: o2Grav,
            precioUnitario: 1249.0,
            igv: o2Igv,
            valorTotal: o2Grav,
            porcentajeIgv: 18,
          },
        ]
      );

      const o2 = insertOrder.run(
        'MRV-2026-1039',
        'Diego Paredes Chávez',
        'diego.paredes@empresa.pe',
        '+51 945 210 883',
        '01',
        '6',
        '20604519821',
        'INVERSIONES ANDINA LABS S.A.C.',
        'DELIVERY',
        null,
        '',
        'Calle Los Laureles 215, Oficina 401',
        'Miraflores, Lima',
        'A dos cuadras del óvalo Gutiérrez',
        'visa',
        'Visa •••• 4242 · 3 cuotas sin interés',
        1249.0,
        o2Grav,
        o2Igv,
        0,
        1249.0,
        1249.0,
        0,
        'entregado',
        'Mercova Express GPS',
        'Entregado el 16 Dic',
        '01',
        'F001',
        1,
        'aceptada',
        1,
        f2XmlName,
        f2XmlContent,
        '2026-12-16 10:05:00',
        '2026-12-16 17:22:00'
      );
      const orderId2 = Number(o2.lastInsertRowid);
      insertItem.run(
        orderId2,
        2,
        'Reloj Inteligente Apex Titanio',
        '/src/assets/images/product_smartwatch_titanium_1797557708611.jpg',
        '44mm Grafito',
        1249.0,
        1
      );
      insertTracking.run(
        orderId2,
        'confirmado',
        'Factura Electrónica F001-00000001 emitida y aceptada',
        'Plataforma Mercova — Lima',
        'Autorización bancaria completada · Factura 01 asignada a RUC 20604519821.',
        'Mercova Express GPS',
        15,
        '2026-12-16 10:05:00'
      );
      insertTracking.run(
        orderId2,
        'en_reparto',
        'Repartidor en camino a Miraflores',
        'Av. Pardo — Miraflores, Lima',
        'Tu pedido está a menos de 15 minutos de tu dirección.',
        'Mercova Express GPS',
        88,
        '2026-12-16 16:45:00'
      );
      insertTracking.run(
        orderId2,
        'entregado',
        'Entregado en recepción con firma digital',
        'Calle Los Laureles 215 — Miraflores',
        'Recibido conforme por Diego Paredes.',
        'Mercova Express GPS',
        100,
        '2026-12-16 17:22:00'
      );

      db.prepare("UPDATE sunat_series SET correlativo = 1 WHERE tipocomp = '10' AND serie = 'P001'").run();
      db.prepare("UPDATE sunat_series SET correlativo = 1 WHERE tipocomp = '01' AND serie = 'F001'").run();
    });
    seedOrdersTx();
  } else {
    // Sync correlativos for pre-existing DBs migrated from older versions
    const maxP = db
      .prepare("SELECT COALESCE(MAX(correlativo), 0) as m FROM orders WHERE tipocomp = '10'")
      .get() as { m: number };
    db.prepare(
      "UPDATE sunat_series SET correlativo = MAX(correlativo, ?) WHERE tipocomp = '10' AND serie = 'P001'"
    ).run(maxP.m);

    // Ensure Order 2 with receipt_type '01' and empty xml gets clean SUNAT F001 if still unmigrated
    const legacyRows = db
      .prepare("SELECT * FROM orders WHERE xml_content = '' AND tipocomp = '10'")
      .all() as Record<string, unknown>[];
    legacyRows.forEach((lr, idx) => {
      db.prepare('UPDATE orders SET correlativo = ? WHERE id = ? AND correlativo = 1').run(
        idx + 1,
        Number(lr.id)
      );
    });
    db.prepare(
      "UPDATE sunat_series SET correlativo = MAX(correlativo, ?) WHERE tipocomp = '10' AND serie = 'P001'"
    ).run(legacyRows.length);
  }

  // Seed initial ERP staff directory, proveedores, transportistas, conductores, clientes & pagos if empty
  const provCnt = db.prepare('SELECT COUNT(*) as c FROM proveedores').get() as { c: number };
  if (provCnt.c === 0) {
    db.prepare(
      `INSERT INTO proveedores (tipodoc, ruc, razon_social, direccion, telefono, email)
       VALUES ('6', '20512849011', 'IMPORTADORA TECNOLÓGICA DEL PERÚ S.A.C.', 'Av. Argentina 2410, Cercado de Lima', '01-4289100', 'compras@importadoratech.pe')`
    ).run();
  }
  const transpCnt = db.prepare('SELECT COUNT(*) as c FROM transportistas').get() as { c: number };
  if (transpCnt.c === 0) {
    db.prepare(
      `INSERT INTO transportistas (ruc, razon_social, registro_mtc, telefono)
       VALUES ('20601948271', 'EXPRESO LOGÍSTICO LIMA EXPRESS S.A.C.', 'MTC-15048291', '01-5554020')`
    ).run();
  }
  const condCnt = db.prepare('SELECT COUNT(*) as c FROM conductores').get() as { c: number };
  if (condCnt.c === 0) {
    db.prepare(
      `INSERT INTO conductores (tipo_doc, nro_doc, nombre, licencia, placa)
       VALUES ('1', '44829103', 'CARLOS ALBERTO MENDOZA QUISPE', 'Q44829103', 'B4X-812')`
    ).run();
  }
  const usrCnt = db.prepare('SELECT COUNT(*) as c FROM usuarios_erp').get() as { c: number };
  if (usrCnt.c === 0) {
    db.prepare(
      `INSERT INTO usuarios_erp (nombre, usuario, email, rol, local_id, activo)
       VALUES
       ('Administrador General', 'admin', 'admin@mercova.pe', 'admin', 1, 1),
       ('Vendedor Tienda Miraflores', 'vendedor1', 'ventas@mercova.pe', 'vendedor', 2, 1)`
    ).run();
  }
  const cliCnt = db.prepare('SELECT COUNT(*) as c FROM clientes').get() as { c: number };
  if (cliCnt.c === 0) {
    db.prepare(
      `INSERT OR IGNORE INTO clientes (tipodoc, nrodoc, razon_social, direccion, ubigeo, telefono, email)
       SELECT doc_type, doc_number, COALESCE(NULLIF(business_name, ''), customer_name), shipping_address, COALESCE(shipping_ubigeo, ''), customer_phone, customer_email
       FROM orders WHERE doc_number != '' GROUP BY doc_number`
    ).run();
  }
  const pagoCnt = db.prepare('SELECT COUNT(*) as c FROM pagos_recibidos').get() as { c: number };
  if (pagoCnt.c === 0) {
    db.prepare(
      `INSERT INTO pagos_recibidos (order_id, comprobante_ref, fecha_pago, cliente_nombre, cliente_doc, monto, moneda, tipo, metodo_pago, comprobante_pago, observacion)
       SELECT id, serie || '-' || printf('%08d', correlativo), created_at, COALESCE(NULLIF(business_name, ''), customer_name), doc_number, paid_upfront, 'PEN',
         CASE WHEN balance_due > 0 THEN 'ADELANTO' ELSE 'CONTADO' END,
         payment_method, payment_details, 'Pago inicial pedido ' || tracking_code
       FROM orders WHERE paid_upfront > 0`
    ).run();
  }
}

seedInitialData();

function getMaxIssuedCorrelativo(tipocomp: SunatCompType, serie: string): number {
  if (tipocomp === '09') {
    const row = db
      .prepare('SELECT COALESCE(MAX(correlativo), 0) as max_c FROM guias_remision WHERE serie = ?')
      .get(serie) as { max_c: number } | undefined;
    return Number(row?.max_c || 0);
  }
  if (tipocomp === '07') {
    const row = db
      .prepare('SELECT COALESCE(MAX(correlativo), 0) as max_c FROM notas_credito WHERE serie = ?')
      .get(serie) as { max_c: number } | undefined;
    return Number(row?.max_c || 0);
  }
  const row = db
    .prepare(
      'SELECT COALESCE(MAX(correlativo), 0) as max_c FROM orders WHERE tipocomp = ? AND serie = ?'
    )
    .get(tipocomp, serie) as { max_c: number } | undefined;
  return Number(row?.max_c || 0);
}

function syncLocalSunatSeries(localId: number, numeroSerie: number): void {
  const s = buildLocalSunatSeries(numeroSerie);
  const desired: Array<[SunatCompType, string]> = [
    ['10', s.proforma],
    ['01', s.factura],
    ['03', s.boleta],
    ['07', s.ncFactura],
    ['07', s.ncBoleta],
    ['09', s.guiaRemision],
  ];

  // Remove stale series attached to this local that no longer match the target numeroSerie
  const desiredKeySet = new Set(desired.map(([tc, ser]) => `${tc}:${ser}`));
  const currentForLocal = db
    .prepare('SELECT id, tipocomp, serie FROM sunat_series WHERE local_id = ?')
    .all(localId) as Array<{ id: number; tipocomp: string; serie: string }>;
  for (const row of currentForLocal) {
    if (!desiredKeySet.has(`${row.tipocomp}:${row.serie}`)) {
      db.prepare('DELETE FROM sunat_series WHERE id = ?').run(row.id);
    }
  }

  for (const [tipocomp, serie] of desired) {
    const maxDocCorr = getMaxIssuedCorrelativo(tipocomp, serie);
    const existing = db
      .prepare('SELECT id, correlativo, local_id FROM sunat_series WHERE tipocomp = ? AND serie = ?')
      .get(tipocomp, serie) as { id: number; correlativo: number; local_id: number } | undefined;
    if (existing) {
      const nextCorr = Math.max(Number(existing.correlativo || 0), maxDocCorr);
      db.prepare('UPDATE sunat_series SET local_id = ?, correlativo = ? WHERE id = ?').run(
        localId,
        nextCorr,
        existing.id
      );
    } else {
      db.prepare(
        'INSERT INTO sunat_series (tipocomp, serie, correlativo, local_id) VALUES (?, ?, ?, ?)'
      ).run(tipocomp, serie, maxDocCorr, localId);
    }
  }
}

function ensureAllLocalesHaveSeries(): void {
  const activeLocales = db
    .prepare('SELECT id, numero_serie FROM locales WHERE estado = 1 ORDER BY id ASC')
    .all() as Array<{ id: number; numero_serie: number }>;
  const usedNums = new Set<number>();
  for (const loc of activeLocales) {
    let num = Math.max(1, Math.min(99, Number(loc.numero_serie || 1)));
    while (usedNums.has(num) && num < 99) {
      num += 1;
    }
    usedNums.add(num);
    if (num !== Number(loc.numero_serie)) {
      db.prepare('UPDATE locales SET numero_serie = ? WHERE id = ?').run(num, loc.id);
    }
    syncLocalSunatSeries(loc.id, num);
  }
}

ensureAllLocalesHaveSeries();

export function getRelationalMirrorSnapshot(): RelationalMirrorSnapshot {
  const localesRows = db
    .prepare('SELECT id, nombre, tipo, direccion, telefono, numero_serie, estado FROM locales ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const emisorRow = db
    .prepare('SELECT * FROM emisor_config WHERE id = 1')
    .get() as Record<string, unknown> | undefined;
  const usuariosRows = db
    .prepare(
      'SELECT id, usuario, password_hash, nombre, email, rol, local_id, activo FROM usuarios_erp ORDER BY id ASC'
    )
    .all() as Array<Record<string, unknown>>;
  const seriesRows = db
    .prepare('SELECT id, tipocomp, serie, correlativo, local_id FROM sunat_series ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const ubigeosRows = db
    .prepare('SELECT ubigeo, departamento, provincia, distrito FROM ubigeos ORDER BY ubigeo ASC')
    .all() as Array<Record<string, unknown>>;
  const productsRows = db
    .prepare('SELECT * FROM products ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const clientesRows = db
    .prepare(
      'SELECT id, tipodoc, nrodoc, razon_social, direccion, ubigeo, telefono, email FROM clientes ORDER BY id ASC'
    )
    .all() as Array<Record<string, unknown>>;
  const proveedoresRows = db
    .prepare(
      'SELECT id, tipodoc, ruc, razon_social, direccion, telefono, email FROM proveedores ORDER BY id ASC'
    )
    .all() as Array<Record<string, unknown>>;
  const transportistasRows = db
    .prepare('SELECT id, ruc, razon_social, registro_mtc, telefono FROM transportistas ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const conductoresRows = db
    .prepare('SELECT id, tipo_doc, nro_doc, nombre, licencia, placa FROM conductores ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const settingsRows = db
    .prepare('SELECT setting_key, setting_value FROM settings ORDER BY setting_key ASC')
    .all() as Array<Record<string, unknown>>;
  const ordersRows = db
    .prepare('SELECT * FROM orders ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const orderItemsRows = db
    .prepare('SELECT * FROM order_items ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const ventaFormasRows = db
    .prepare('SELECT * FROM venta_formas_pago ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const trackingEventsRows = db
    .prepare('SELECT * FROM tracking_events ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const creditosRows = db
    .prepare('SELECT * FROM creditos ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const cuotasRows = db
    .prepare('SELECT * FROM cuota_credito ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const pagosRows = db
    .prepare('SELECT * FROM pagos_recibidos ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const comprasRows = db
    .prepare('SELECT * FROM compras ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const compraDetalleRows = db
    .prepare('SELECT * FROM compra_detalle ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const kardexRows = db
    .prepare('SELECT * FROM kardex_movimientos ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const trasladosRows = db
    .prepare('SELECT * FROM traslados ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const trasladoDetalleRows = db
    .prepare('SELECT * FROM traslado_detalle ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const guiasRows = db
    .prepare('SELECT * FROM guias_remision ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const guiaDetalleRows = db
    .prepare('SELECT * FROM guia_remision_detalle ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const notasCreditoRows = db
    .prepare('SELECT * FROM notas_credito ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const notaCreditoDetalleRows = db
    .prepare('SELECT * FROM nota_credito_detalle ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const reclamacionesRows = db
    .prepare('SELECT * FROM reclamaciones ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const loginIntentosRows = db
    .prepare('SELECT scope_key, failed_count, locked_until FROM auth_rate_limits')
    .all() as Array<Record<string, unknown>>;
  const cajaCatRows = db
    .prepare('SELECT id, tipo, nombre FROM caja_categorias ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const cajaSesionesRows = db
    .prepare('SELECT * FROM caja_sesiones ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const cajaMovRows = db
    .prepare('SELECT * FROM caja_movimientos ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;

  return {
    locales: localesRows.map((r) => ({
      id: Number(r.id),
      nombre: String(r.nombre || ''),
      tipo: String(r.tipo || 'TIENDA'),
      direccion: String(r.direccion || ''),
      telefono: String(r.telefono || ''),
      numeroSerie: Number(r.numero_serie || 1),
      estado: Number(r.estado ?? 1),
    })),
    emisor: emisorRow
      ? {
          tipodoc: String(emisorRow.tipodoc || '6'),
          ruc: String(emisorRow.ruc || ''),
          razonSocial: String(emisorRow.razon_social || ''),
          nombreComercial: String(emisorRow.nombre_comercial || ''),
          direccion: String(emisorRow.direccion || ''),
          pais: String(emisorRow.pais || 'PE'),
          departamento: String(emisorRow.departamento || 'LIMA'),
          provincia: String(emisorRow.provincia || 'LIMA'),
          distrito: String(emisorRow.distrito || 'LIMA'),
          ubigeo: String(emisorRow.ubigeo || '150101'),
          telefono: String(emisorRow.telefono || ''),
          actividadEconomica: String(emisorRow.actividad_economica || ''),
          yapePhone: String(emisorRow.yape_phone || ''),
          yapeHolder: String(emisorRow.yape_holder || ''),
          plinPhone: String(emisorRow.plin_phone || ''),
          plinHolder: String(emisorRow.plin_holder || ''),
          yapeQrUrl: String(emisorRow.yape_qr_url || ''),
          plinQrUrl: String(emisorRow.plin_qr_url || ''),
          logoUrl: String(emisorRow.logo_url || ''),
        }
      : null,
    usuarios: usuariosRows.map((r) => ({
      id: Number(r.id),
      username: String(r.usuario || ''),
      passwordHash: String(r.password_hash || ''),
      nombre: String(r.nombre || ''),
      email: String(r.email || ''),
      rol: String(r.rol || 'vendedor'),
      localId: r.local_id != null ? Number(r.local_id) : null,
      estado: Number(r.activo ?? 1),
    })),
    series: seriesRows.map((r) => ({
      id: Number(r.id),
      tipocomp: String(r.tipocomp || '03'),
      serie: String(r.serie || ''),
      correlativo: Number(r.correlativo || 0),
      localId: r.local_id != null ? Number(r.local_id) : null,
    })),
    ubigeos: ubigeosRows.map((r) => ({
      ubigeo: String(r.ubigeo || ''),
      departamento: String(r.departamento || ''),
      provincia: String(r.provincia || ''),
      distrito: String(r.distrito || ''),
    })),
    productos: productsRows.map((r) => ({
      id: Number(r.id),
      sku: String(r.sku || ''),
      nombre: String(r.name || ''),
      brand: String(r.brand || 'Mercova'),
      compareAtPrice: r.compare_at_price != null ? Number(r.compare_at_price) : null,
      precio: Number(r.price || 0),
      unidad: String(r.unit_code || 'NIU'),
      cantidadPresentacion: Number(r.units_per_pack || 1),
      stockActual: Number(r.stock || 0),
      descripcion: String(r.description || ''),
      categoria: String(r.category || ''),
      imagen: String(r.image_url || ''),
      shippingLabel: String(r.shipping_label || 'Envío gratis 24h'),
      specsJson: String(r.specs_json || '[]'),
      variantsJson: String(r.variants_json || '[]'),
      featured: Number(r.featured ?? 0),
      estado: Number(r.active ?? 1),
    })),
    clientes: clientesRows.map((r) => ({
      id: Number(r.id),
      tipodoc: String(r.tipodoc || '1'),
      nrodoc: String(r.nrodoc || ''),
      razonSocial: String(r.razon_social || ''),
      direccion: String(r.direccion || ''),
      ubigeo: String(r.ubigeo || ''),
      telefono: String(r.telefono || ''),
      email: String(r.email || ''),
    })),
    proveedores: proveedoresRows.map((r) => ({
      id: Number(r.id),
      tipodoc: String(r.tipodoc || '6'),
      documento: String(r.ruc || ''),
      nombre: String(r.razon_social || ''),
      direccion: String(r.direccion || ''),
      telefono: String(r.telefono || ''),
      email: String(r.email || ''),
    })),
    transportistas: transportistasRows.map((r) => ({
      id: Number(r.id),
      ruc: String(r.ruc || ''),
      razonSocial: String(r.razon_social || ''),
      registroMtc: String(r.registro_mtc || ''),
      telefono: String(r.telefono || ''),
    })),
    conductores: conductoresRows.map((r) => ({
      id: Number(r.id),
      tipoDoc: String(r.tipo_doc || '1'),
      nroDoc: String(r.nro_doc || ''),
      nombre: String(r.nombre || ''),
      licencia: String(r.licencia || ''),
      placa: String(r.placa || ''),
    })),
    settings: settingsRows.map((r) => ({
      key: String(r.setting_key || ''),
      value: String(r.setting_value || ''),
    })),
    orders: ordersRows.map((r) => ({
      id: Number(r.id),
      trackingCode: String(r.tracking_code || ''),
      customerName: String(r.customer_name || ''),
      docType: String(r.doc_type || '1'),
      docNumber: String(r.doc_number || ''),
      receiptType: String(r.receipt_type || '03'),
      deliveryType: String(r.delivery_type || 'DELIVERY'),
      pickupLocalId: r.pickup_local_id != null ? Number(r.pickup_local_id) : null,
      shippingAddress: String(r.shipping_address || ''),
      shippingDistrict: String(r.shipping_district || ''),
      shippingReference: String(r.shipping_reference || ''),
      paymentMethod: String(r.payment_method || 'contra_entrega'),
      paymentDetails: String(r.payment_details || ''),
      shippingCost: Number(r.shipping_cost || 0),
      opGravadas: Number(r.op_gravadas || 0),
      igvAmount: Number(r.igv_amount || 0),
      total: Number(r.total || 0),
      paidUpfront: Number(r.paid_upfront || 0),
      balanceDue: Number(r.balance_due || 0),
      status: String(r.status || 'confirmado'),
      courier: String(r.courier || 'Mercova Express'),
      estimatedDelivery: String(r.estimated_delivery || ''),
      tipocomp: String(r.tipocomp || '10'),
      serie: String(r.serie || 'P001'),
      correlativo: Number(r.correlativo || r.id || 1),
      estadoSunat: String(r.estado_sunat || 'pendiente'),
      pagoVerificado: Number(r.pago_verificado || 0),
      proformaOrigenId: r.proforma_origen_id != null ? Number(r.proforma_origen_id) : null,
      ventaConvertidaId: r.venta_convertida_id != null ? Number(r.venta_convertida_id) : null,
      xmlFilename: String(r.xml_filename || ''),
      xmlContent: String(r.xml_content || ''),
      createdAt: String(r.created_at || ''),
      updatedAt: String(r.updated_at || ''),
    })),
    orderItems: orderItemsRows.map((r) => ({
      id: Number(r.id),
      orderId: Number(r.order_id),
      productId: Number(r.product_id),
      unitPrice: Number(r.unit_price || 0),
      quantity: Number(r.quantity || 1),
      unitCode: String(r.unit_code || 'NIU'),
      unitFactor: Number(r.unit_factor || 1),
      baseQuantity: Number(r.base_quantity || r.quantity || 1),
    })),
    ventaFormasPago: ventaFormasRows.map((r) => ({
      id: Number(r.id),
      orderId: Number(r.order_id),
      forma: String(r.forma || 'Efectivo'),
      monto: Number(r.monto || 0),
      nroOperacion: String(r.nro_operacion || ''),
    })),
    trackingEvents: trackingEventsRows.map((r) => ({
      id: Number(r.id),
      orderId: Number(r.order_id),
      status: String(r.status || 'confirmado'),
      title: String(r.title || ''),
      location: String(r.location || ''),
      description: String(r.description || ''),
      courier: String(r.courier || ''),
      progressPercent: Number(r.progress_percent || 15),
      timestamp: String(r.timestamp || ''),
    })),
    creditos: creditosRows.map((r) => ({
      id: Number(r.id),
      orderId: Number(r.order_id),
      fechaCredito: String(r.fecha_credito || ''),
      montoTotal: Number(r.monto_total || 0),
      cuotaInicial: Number(r.cuota_inicial || 0),
      saldoPendiente: Number(r.saldo_pendiente || 0),
      moneda: String(r.moneda || 'PEN'),
      frecuencia: String(r.frecuencia || 'mensual'),
      numCuotas: Number(r.num_cuotas || 1),
      estado: String(r.estado || 'activo'),
    })),
    cuotasCredito: cuotasRows.map((r) => ({
      id: Number(r.id),
      creditoId: Number(r.credito_id),
      numero: Number(r.numero || 1),
      fechaVencimiento: String(r.fecha_vencimiento || ''),
      monto: Number(r.monto || 0),
      saldoRestante: Number(r.saldo_restante || 0),
      estado: String(r.estado || 'pendiente'),
    })),
    pagosRecibidos: pagosRows.map((r) => ({
      id: Number(r.id),
      orderId: r.order_id != null ? Number(r.order_id) : null,
      creditoId: r.credito_id != null ? Number(r.credito_id) : null,
      cuotaId: r.cuota_id != null ? Number(r.cuota_id) : null,
      fechaPago: String(r.fecha_pago || ''),
      monto: Number(r.monto || 0),
      tipo: String(r.tipo || 'CONTADO'),
      metodoPago: String(r.metodo_pago || 'Efectivo'),
      comprobanteRef: String(r.comprobante_ref || ''),
      clienteNombre: String(r.cliente_nombre || ''),
      clienteDoc: String(r.cliente_doc || ''),
      moneda: String(r.moneda || 'PEN'),
      observacion: String(r.observacion || ''),
      estado: String(r.estado || 'activo'),
    })),
    compras: comprasRows.map((r) => ({
      id: Number(r.id),
      tipoDocumento: String(r.tipo_documento || 'FACTURA'),
      serie: String(r.serie || ''),
      numero: String(r.numero || ''),
      fechaEmision: String(r.fecha_emision || ''),
      proveedorId: r.proveedor_id != null ? Number(r.proveedor_id) : null,
      proveedorNombre: String(r.proveedor_nombre || ''),
      proveedorDoc: String(r.proveedor_doc || ''),
      localId: Number(r.local_id || 1),
      moneda: String(r.moneda || 'PEN'),
      totalGravadas: Number(r.total_gravadas || 0),
      igv: Number(r.igv || 0),
      total: Number(r.total || 0),
      observaciones: String(r.observaciones || ''),
    })),
    compraDetalle: compraDetalleRows.map((r) => ({
      id: Number(r.id),
      compraId: Number(r.compra_id),
      productId: Number(r.product_id),
      cantidad: Number(r.cantidad || 0),
      precioSinIgv: Number(r.precio_sin_igv || 0),
      precioConIgv: Number(r.precio_con_igv || 0),
      igv: Number(r.igv || 0),
      total: Number(r.total || 0),
    })),
    kardex: kardexRows.map((r) => ({
      id: Number(r.id),
      productId: Number(r.product_id),
      localId: Number(r.local_id || 1),
      tipoMovimiento: String(r.tipo_movimiento || 'ENTRADA'),
      origen: String(r.origen || 'SISTEMA'),
      documentoRef: String(r.documento_ref || ''),
      detalle: String(r.detalle || ''),
      cantidad: Number(r.cantidad || 0),
      costoUnitario: Number(r.costo_unitario || 0),
      saldoPosterior: Number(r.saldo_posterior || 0),
    })),
    traslados: trasladosRows.map((r) => ({
      id: Number(r.id),
      fecha: String(r.fecha || ''),
      origenLocalId: Number(r.origen_local_id),
      destinoLocalId: Number(r.destino_local_id),
      observaciones: String(r.observaciones || ''),
      estado: String(r.estado || 'ACTIVO'),
    })),
    trasladoDetalle: trasladoDetalleRows.map((r) => ({
      id: Number(r.id),
      trasladoId: Number(r.traslado_id),
      productId: Number(r.product_id),
      cantidad: Number(r.cantidad || 0),
    })),
    guias: guiasRows.map((r) => ({
      id: Number(r.id),
      serie: String(r.serie || 'T001'),
      correlativo: Number(r.correlativo || 1),
      fechaEmision: String(r.fecha_emision || ''),
      horaEmision: String(r.hora_emision || '00:00:00'),
      fechaTraslado: String(r.fecha_traslado || ''),
      codmotivo: String(r.codmotivo || '01'),
      descripcionMotivo: String(r.descripcion_motivo || ''),
      modalidadTransporte: String(r.modalidad_transporte || 'PRIVADO'),
      pesoTotal: Number(r.peso_total || 1),
      unidadPeso: String(r.unidad_peso || 'KGM'),
      numBultos: r.num_bultos != null ? Number(r.num_bultos) : null,
      tipodocDestinatario: String(r.tipodoc_destinatario || '6'),
      rucDestinatario: String(r.ruc_destinatario || ''),
      razonSocialDestinatario: String(r.razon_social_destinatario || ''),
      ubigeoPartida: String(r.ubigeo_partida || '150101'),
      direccionPartida: String(r.direccion_partida || ''),
      ubigeoLlegada: String(r.ubigeo_llegada || '150101'),
      direccionLlegada: String(r.direccion_llegada || ''),
      docReferenciaTipo: String(r.doc_referencia_tipo || ''),
      docReferenciaSerie: String(r.doc_referencia_serie || ''),
      docReferenciaNumero: r.doc_referencia_numero != null ? Number(r.doc_referencia_numero) : null,
      transportistaRuc: String(r.transportista_ruc || ''),
      transportistaRazonSocial: String(r.transportista_razon_social || ''),
      vehiculoPlaca: String(r.vehiculo_placa || ''),
      conductorTipoDoc: String(r.conductor_tipo_doc || '1'),
      conductorNroDoc: String(r.conductor_nro_doc || ''),
      conductorNombre: String(r.conductor_nombre || ''),
      conductorLicencia: String(r.conductor_licencia || ''),
      estadoSunat: String(r.estado_sunat || 'aceptada'),
      xmlFilename: String(r.xml_filename || ''),
      xmlContent: String(r.xml_content || ''),
    })),
    guiaDetalle: guiaDetalleRows.map((r) => ({
      id: Number(r.id),
      guiaId: Number(r.guia_id),
      item: Number(r.item || 1),
      codigoProducto: String(r.codigo_producto || ''),
      descripcion: String(r.descripcion || ''),
      cantidad: Number(r.cantidad || 1),
      unidad: String(r.unidad || 'NIU'),
    })),
    notasCredito: notasCreditoRows.map((r) => ({
      id: Number(r.id),
      serie: String(r.serie || 'FC01'),
      correlativo: Number(r.correlativo || 1),
      fechaEmision: String(r.fecha_emision || ''),
      codmoneda: String(r.codmoneda || 'PEN'),
      opGravadas: Number(r.op_gravadas || 0),
      igv: Number(r.igv || 0),
      total: Number(r.total || 0),
      docNumber: String(r.doc_number || ''),
      tipocompRef: String(r.tipocomp_ref || '03'),
      serieRef: String(r.serie_ref || 'B001'),
      correlativoRef: Number(r.correlativo_ref || 1),
      codmotivo: String(r.codmotivo || '01'),
      xmlFilename: String(r.xml_filename || ''),
    })),
    notaCreditoDetalle: notaCreditoDetalleRows.map((r) => ({
      id: Number(r.id),
      notaId: Number(r.nota_id),
      item: Number(r.item || 1),
      productId: Number(r.product_id),
      cantidad: Number(r.cantidad || 1),
      valorUnitario: Number(r.valor_unitario || 0),
      precioUnitario: Number(r.precio_unitario || 0),
      igv: Number(r.igv || 0),
      valorTotal: Number(r.valor_total || 0),
      importeTotal: Number(r.importe_total || 0),
      unidad: String(r.unidad || 'NIU'),
    })),
    reclamaciones: reclamacionesRows.map((r) => ({
      id: Number(r.id),
      codigo: String(r.codigo || ''),
      tipoDoc: String(r.tipo_doc || '1'),
      nroDoc: String(r.nro_doc || ''),
      nombreCompleto: String(r.nombre_completo || ''),
      domicilio: String(r.domicilio || ''),
      telefono: String(r.telefono || ''),
      email: String(r.email || ''),
      esMenor: Number(r.es_menor || 0),
      apoderado: String(r.apoderado || ''),
      bienTipo: String(r.bien_tipo || 'PRODUCTO'),
      montoReclamado: Number(r.monto_reclamado || 0),
      nroPedido: String(r.nro_pedido || ''),
      descripcionBien: String(r.descripcion_bien || ''),
      tipo: String(r.tipo || 'RECLAMO'),
      detalle: String(r.detalle || ''),
      pedidoConsumidor: String(r.pedido_consumidor || ''),
      estado: String(r.estado || 'PENDIENTE'),
      respuestaProveedor: String(r.respuesta_proveedor || ''),
      fechaRespuesta: r.fecha_respuesta ? String(r.fecha_respuesta) : null,
      createdAt: String(r.created_at || ''),
    })),
    loginIntentos: loginIntentosRows.map((r) => ({
      scopeKey: String(r.scope_key || ''),
      failedCount: Number(r.failed_count || 0),
      lockedUntil: Number(r.locked_until || 0),
    })),
    cajaCategorias: cajaCatRows.map((r) => ({
      id: Number(r.id),
      tipo: String(r.tipo || 'EGRESO'),
      nombre: String(r.nombre || ''),
    })),
    cajaSesiones: cajaSesionesRows.map((r) => ({
      id: Number(r.id),
      codigo: String(r.codigo || ''),
      localId: Number(r.local_id || 1),
      usuarioApertura: String(r.usuario_apertura || ''),
      usuarioCierre: String(r.usuario_cierre || ''),
      fechaApertura: String(r.fecha_apertura || ''),
      fechaCierre: r.fecha_cierre ? String(r.fecha_cierre) : null,
      montoInicial: Number(r.monto_inicial || 0),
      totalIngresosPedidos: Number(r.total_ingresos_pedidos || 0),
      cantidadPedidosAtendidos: Number(r.cantidad_pedidos_atendidos || 0),
      totalIngresosManuales: Number(r.total_ingresos_manuales || 0),
      totalEgresos: Number(r.total_egresos || 0),
      montoEsperado: Number(r.monto_esperado || 0),
      montoCierreReal: r.monto_cierre_real != null ? Number(r.monto_cierre_real) : null,
      diferencia: Number(r.diferencia || 0),
      estado: String(r.estado || 'ABIERTA'),
      observacionesApertura: String(r.observaciones_apertura || ''),
      observacionesCierre: String(r.observaciones_cierre || ''),
    })),
    cajaMovimientos: cajaMovRows.map((r) => ({
      id: Number(r.id),
      cajaId: Number(r.caja_id || 0),
      tipo: String(r.tipo || 'INGRESO'),
      categoriaNombre: String(r.categoria_nombre || ''),
      concepto: String(r.concepto || ''),
      metodoPago: String(r.metodo_pago || 'efectivo'),
      monto: Number(r.monto || 0),
      comprobanteRef: String(r.comprobante_ref || ''),
      adjuntoUrl: String(r.adjunto_url || ''),
      adjuntoNombre: String(r.adjunto_nombre || ''),
      adjuntoTipo: String(r.adjunto_tipo || ''),
      usuarioRegistro: String(r.usuario_registro || ''),
      createdAt: String(r.created_at || ''),
    })),
  };
}

mysqlPersistence.setRelationalMirrorProvider(getRelationalMirrorSnapshot);

// Background sync on startup: uploads initial snapshot if fresh DB, and mirrors all relational tables into phpMyAdmin
if (mysqlPersistence.isConnected()) {
  if (!mysqlPersistence.hasRestoredSnapshot()) {
    setTimeout(() => {
      void mysqlPersistence.syncDatabaseFromDisk(checkpointDatabase, { force: true });
    }, 200).unref();
  } else {
    setTimeout(() => {
      void mysqlPersistence.syncRelationalMirrorOnly();
    }, 300).unref();
  }
}

function allocateNextCorrelativo(
  tipocomp: SunatCompType,
  preferredSeriesId?: number | null,
  seriesPrefix?: string,
  localId?: number | null
): SunatSeries {
  let row: Record<string, unknown> | undefined;
  if (preferredSeriesId) {
    row = db
      .prepare('SELECT * FROM sunat_series WHERE id = ? AND tipocomp = ?')
      .get(preferredSeriesId, tipocomp) as Record<string, unknown> | undefined;
  }
  if (!row && localId) {
    const locRow = db
      .prepare('SELECT id, numero_serie FROM locales WHERE id = ? AND estado = 1')
      .get(localId) as { id: number; numero_serie: number } | undefined;
    if (locRow) {
      if (seriesPrefix) {
        row = db
          .prepare(
            'SELECT * FROM sunat_series WHERE tipocomp = ? AND local_id = ? AND serie LIKE ? ORDER BY id ASC LIMIT 1'
          )
          .get(tipocomp, locRow.id, `${seriesPrefix}%`) as Record<string, unknown> | undefined;
      } else {
        row = db
          .prepare('SELECT * FROM sunat_series WHERE tipocomp = ? AND local_id = ? ORDER BY id ASC LIMIT 1')
          .get(tipocomp, locRow.id) as Record<string, unknown> | undefined;
      }
      if (!row) {
        syncLocalSunatSeries(locRow.id, Number(locRow.numero_serie || 1));
        row = seriesPrefix
          ? (db
              .prepare(
                'SELECT * FROM sunat_series WHERE tipocomp = ? AND local_id = ? AND serie LIKE ? ORDER BY id ASC LIMIT 1'
              )
              .get(tipocomp, locRow.id, `${seriesPrefix}%`) as Record<string, unknown> | undefined)
          : (db
              .prepare(
                'SELECT * FROM sunat_series WHERE tipocomp = ? AND local_id = ? ORDER BY id ASC LIMIT 1'
              )
              .get(tipocomp, locRow.id) as Record<string, unknown> | undefined);
      }
    }
  }
  if (!row && seriesPrefix) {
    row = db
      .prepare(
        'SELECT * FROM sunat_series WHERE tipocomp = ? AND serie LIKE ? ORDER BY local_id ASC, id ASC LIMIT 1'
      )
      .get(tipocomp, `${seriesPrefix}%`) as Record<string, unknown> | undefined;
  }
  if (!row) {
    row = db
      .prepare('SELECT * FROM sunat_series WHERE tipocomp = ? ORDER BY local_id ASC, id ASC LIMIT 1')
      .get(tipocomp) as Record<string, unknown> | undefined;
  }
  if (!row) {
    throw new Error(`No hay serie SUNAT configurada para el tipo de comprobante ${tipocomp}.`);
  }
  const nextCorr = Number(row.correlativo) + 1;
  db.prepare('UPDATE sunat_series SET correlativo = ? WHERE id = ?').run(nextCorr, Number(row.id));
  return {
    id: Number(row.id),
    tipocomp: String(row.tipocomp) as SunatCompType,
    serie: String(row.serie),
    correlativo: nextCorr,
    localId: Number(row.local_id),
  };
}

export const storeDb = {
  getSetting(key: string): string | null {
    const row = db
      .prepare('SELECT setting_value FROM settings WHERE setting_key = ?')
      .get(key) as { setting_value: string } | undefined;
    return row ? row.setting_value : null;
  },

  setSetting(key: string, value: string): void {
    db.prepare(
      `INSERT INTO settings (setting_key, setting_value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = datetime('now')`
    ).run(key, value);
  },

  checkLoginRateLimit(keys: string[]): {
    blocked: boolean;
    retryAfterSeconds: number;
    lockoutLevel: number;
  } {
    const now = Date.now();
    const selectStmt = db.prepare(
      'SELECT locked_until, lockout_level FROM auth_rate_limits WHERE scope_key = ?'
    );
    let maxLockedUntil = 0;
    let maxLevel = 0;
    for (const rawKey of keys) {
      const scopeKey = String(rawKey || '').trim().slice(0, 120);
      if (!scopeKey) continue;
      const row = selectStmt.get(scopeKey) as
        | { locked_until: number; lockout_level: number }
        | undefined;
      if (row && Number(row.locked_until) > now) {
        if (Number(row.locked_until) > maxLockedUntil) {
          maxLockedUntil = Number(row.locked_until);
        }
        if (Number(row.lockout_level) > maxLevel) {
          maxLevel = Number(row.lockout_level);
        }
      }
    }
    if (maxLockedUntil > now) {
      return {
        blocked: true,
        retryAfterSeconds: Math.max(1, Math.ceil((maxLockedUntil - now) / 1000)),
        lockoutLevel: maxLevel,
      };
    }
    return { blocked: false, retryAfterSeconds: 0, lockoutLevel: 0 };
  },

  recordLoginFailure(
    keys: string[],
    maxAttempts = 5
  ): {
    locked: boolean;
    retryAfterSeconds: number;
    remainingAttempts: number;
    failedCount: number;
  } {
    const now = Date.now();
    const WINDOW_MS = 15 * 60 * 1000;
    const LEVEL_RESET_MS = 24 * 60 * 60 * 1000;
    const LOCKOUT_DURATIONS_SEC = [15 * 60, 30 * 60, 60 * 60];

    const selectStmt = db.prepare(
      'SELECT failed_count, first_failed_at, last_failed_at, locked_until, lockout_level FROM auth_rate_limits WHERE scope_key = ?'
    );
    const upsertStmt = db.prepare(
      `INSERT INTO auth_rate_limits (scope_key, failed_count, first_failed_at, last_failed_at, locked_until, lockout_level)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(scope_key) DO UPDATE SET
         failed_count = excluded.failed_count,
         first_failed_at = excluded.first_failed_at,
         last_failed_at = excluded.last_failed_at,
         locked_until = excluded.locked_until,
         lockout_level = excluded.lockout_level`
    );

    let worstFailedCount = 0;
    let worstRetryAfter = 0;
    let isLocked = false;

    const uniqueKeys = Array.from(
      new Set(keys.map((k) => String(k || '').trim().slice(0, 120)).filter(Boolean))
    );

    for (const scopeKey of uniqueKeys) {
      const existing = selectStmt.get(scopeKey) as
        | {
            failed_count: number;
            first_failed_at: number;
            last_failed_at: number;
            locked_until: number;
            lockout_level: number;
          }
        | undefined;

      let failedCount = 1;
      let firstFailedAt = now;
      let lockoutLevel = 0;
      let lockedUntil = 0;

      if (existing) {
        const prevLevel =
          now - Number(existing.last_failed_at || 0) <= LEVEL_RESET_MS
            ? Number(existing.lockout_level || 0)
            : 0;
        const lockWasActiveAndExpired =
          Number(existing.locked_until || 0) > 0 && Number(existing.locked_until) <= now;
        const withinWindow = now - Number(existing.first_failed_at || 0) <= WINDOW_MS;

        if (Number(existing.locked_until || 0) > now) {
          failedCount = Number(existing.failed_count || maxAttempts);
          firstFailedAt = Number(existing.first_failed_at || now);
          lockoutLevel = prevLevel;
          lockedUntil = Number(existing.locked_until);
        } else if (withinWindow && !lockWasActiveAndExpired) {
          failedCount = Number(existing.failed_count || 0) + 1;
          firstFailedAt = Number(existing.first_failed_at || now);
          lockoutLevel = prevLevel;
        } else {
          failedCount = 1;
          firstFailedAt = now;
          lockoutLevel = prevLevel;
        }
      }

      if (lockedUntil <= now && failedCount >= maxAttempts) {
        lockoutLevel = Math.min(LOCKOUT_DURATIONS_SEC.length, lockoutLevel + 1);
        const lockSec = LOCKOUT_DURATIONS_SEC[lockoutLevel - 1] ?? 60 * 60;
        lockedUntil = now + lockSec * 1000;
      }

      upsertStmt.run(scopeKey, failedCount, firstFailedAt, now, lockedUntil, lockoutLevel);

      if (failedCount > worstFailedCount) worstFailedCount = failedCount;
      if (lockedUntil > now) {
        isLocked = true;
        const sec = Math.max(1, Math.ceil((lockedUntil - now) / 1000));
        if (sec > worstRetryAfter) worstRetryAfter = sec;
      }
    }

    return {
      locked: isLocked,
      retryAfterSeconds: worstRetryAfter,
      remainingAttempts: isLocked ? 0 : Math.max(0, maxAttempts - worstFailedCount),
      failedCount: worstFailedCount,
    };
  },

  clearLoginFailures(keys: string[]): void {
    const deleteStmt = db.prepare('DELETE FROM auth_rate_limits WHERE scope_key = ?');
    for (const rawKey of keys) {
      const scopeKey = String(rawKey || '').trim().slice(0, 120);
      if (!scopeKey) continue;
      deleteStmt.run(scopeKey);
    }
    // Prune expired records older than 24h to keep the table compact
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    db.prepare('DELETE FROM auth_rate_limits WHERE last_failed_at < ? AND locked_until < ?').run(
      cutoff,
      Date.now()
    );
  },

  getPaymentMethodsConfig(): PaymentMethodConfig {
    const raw = this.getSetting('enabled_payment_methods');
    if (!raw) return { ...DEFAULT_PAYMENT_METHODS };
    try {
      const parsed = JSON.parse(raw) as Partial<PaymentMethodConfig>;
      const config: PaymentMethodConfig = {
        visa: parsed.visa !== undefined ? Boolean(parsed.visa) : true,
        yape: parsed.yape !== undefined ? Boolean(parsed.yape) : true,
        plin: parsed.plin !== undefined ? Boolean(parsed.plin) : true,
        contra_entrega: parsed.contra_entrega !== undefined ? Boolean(parsed.contra_entrega) : true,
        credito: parsed.credito !== undefined ? Boolean(parsed.credito) : true,
      };
      if (!ALL_PAYMENT_METHODS.some((m) => config[m])) {
        return { ...DEFAULT_PAYMENT_METHODS };
      }
      return config;
    } catch {
      return { ...DEFAULT_PAYMENT_METHODS };
    }
  },

  updatePaymentMethodsConfig(input: Partial<PaymentMethodConfig>): PaymentMethodConfig {
    const current = this.getPaymentMethodsConfig();
    const next: PaymentMethodConfig = {
      visa: input.visa !== undefined ? Boolean(input.visa) : current.visa,
      yape: input.yape !== undefined ? Boolean(input.yape) : current.yape,
      plin: input.plin !== undefined ? Boolean(input.plin) : current.plin,
      contra_entrega:
        input.contra_entrega !== undefined ? Boolean(input.contra_entrega) : current.contra_entrega,
      credito: input.credito !== undefined ? Boolean(input.credito) : current.credito,
    };
    if (!ALL_PAYMENT_METHODS.some((m) => next[m])) {
      throw new Error('Debes mantener al menos una forma de pago habilitada en la web.');
    }
    this.setSetting('enabled_payment_methods', JSON.stringify(next));
    return next;
  },

  getEmisor(): EmisorConfig {
    const row = db.prepare('SELECT * FROM emisor_config WHERE id = 1').get() as Record<
      string,
      unknown
    >;
    return mapEmisorRow(row);
  },

  getJsonPeToken(): string {
    const envTok = (process.env.JSONPE_API_TOKEN || '').trim();
    if (envTok) return envTok;
    const row = db
      .prepare('SELECT jsonpe_token FROM emisor_config WHERE id = 1')
      .get() as { jsonpe_token?: string } | undefined;
    return String(row?.jsonpe_token || '').trim();
  },

  updateEmisor(
    payload: Partial<Omit<EmisorConfig, 'id'>> & { jsonpeToken?: string }
  ): EmisorConfig {
    const current = this.getEmisor();
    const ruc = (payload.ruc ?? current.ruc).replace(/\s+/g, '').trim();
    if (!/^(10|20)\d{9}$/.test(ruc)) {
      throw new Error('El RUC del emisor debe tener 11 dígitos válidos (10... o 20...).');
    }
    const razonSocial = (payload.razonSocial ?? current.razonSocial).trim();
    const direccion = (payload.direccion ?? current.direccion).trim();
    const ubigeo = (payload.ubigeo ?? current.ubigeo).trim();
    if (!razonSocial || !direccion || !/^\d{6}$/.test(ubigeo)) {
      throw new Error('Completa Razón Social, Dirección y Ubigeo (6 dígitos) del emisor.');
    }

    const actividadEconomica = (payload.actividadEconomica ?? current.actividadEconomica ?? '')
      .trim()
      .slice(0, 500);

    const cleanSocial = (next?: string, prev?: string) => (next ?? prev ?? '').trim().slice(0, 300);

    db.prepare(
      `UPDATE emisor_config SET
        ruc = ?, razon_social = ?, nombre_comercial = ?, direccion = ?,
        departamento = ?, provincia = ?, distrito = ?, ubigeo = ?, telefono = ?,
        yape_qr_url = ?, yape_phone = ?, yape_holder = ?,
        plin_qr_url = ?, plin_phone = ?, plin_holder = ?,
        logo_url = ?, actividad_economica = ?,
        facebook_url = ?, instagram_url = ?, tiktok_url = ?, youtube_url = ?,
        x_url = ?, linkedin_url = ?, pinterest_url = ?, telegram_url = ?
       WHERE id = 1`
    ).run(
      ruc,
      razonSocial,
      (payload.nombreComercial ?? current.nombreComercial).trim(),
      direccion,
      (payload.departamento ?? current.departamento).trim().toUpperCase(),
      (payload.provincia ?? current.provincia).trim().toUpperCase(),
      (payload.distrito ?? current.distrito).trim().toUpperCase(),
      ubigeo,
      (payload.telefono ?? current.telefono).trim(),
      (payload.yapeQrUrl ?? current.yapeQrUrl ?? '').trim(),
      (payload.yapePhone ?? current.yapePhone ?? '').trim(),
      (payload.yapeHolder ?? current.yapeHolder ?? '').trim(),
      (payload.plinQrUrl ?? current.plinQrUrl ?? '').trim(),
      (payload.plinPhone ?? current.plinPhone ?? '').trim(),
      (payload.plinHolder ?? current.plinHolder ?? '').trim(),
      (payload.logoUrl ?? current.logoUrl ?? '').trim(),
      actividadEconomica,
      cleanSocial(payload.facebookUrl, current.facebookUrl),
      cleanSocial(payload.instagramUrl, current.instagramUrl),
      cleanSocial(payload.tiktokUrl, current.tiktokUrl),
      cleanSocial(payload.youtubeUrl, current.youtubeUrl),
      cleanSocial(payload.xUrl, current.xUrl),
      cleanSocial(payload.linkedinUrl, current.linkedinUrl),
      cleanSocial(payload.pinterestUrl, current.pinterestUrl),
      cleanSocial(payload.telegramUrl, current.telegramUrl)
    );

    if (typeof payload.jsonpeToken === 'string') {
      db.prepare('UPDATE emisor_config SET jsonpe_token = ? WHERE id = 1').run(
        payload.jsonpeToken.trim()
      );
    }
    return this.getEmisor();
  },

  getDigitalCertStorage(): { filename: string; storagePath: string; uploadedAt: string | null } {
    const row = db
      .prepare('SELECT cert_filename, cert_storage_path, cert_uploaded_at FROM emisor_config WHERE id = 1')
      .get() as
      | { cert_filename?: string; cert_storage_path?: string; cert_uploaded_at?: string | null }
      | undefined;
    const rawStoragePath = String(row?.cert_storage_path || '').trim();
    const resolvedStoragePath = rawStoragePath
      ? path.join(CERTS_DIR, path.basename(rawStoragePath))
      : '';
    return {
      filename: String(row?.cert_filename || ''),
      storagePath: resolvedStoragePath,
      uploadedAt: row?.cert_uploaded_at ? String(row.cert_uploaded_at) : null,
    };
  },

  setDigitalCert(input: { filename: string; storagePath: string; password: string }): EmisorConfig {
    const cleanPassword = input.password.trim();
    if (!cleanPassword) {
      throw new Error('La clave del certificado digital es obligatoria para firmar comprobantes electrónicos.');
    }
    db.prepare(
      `UPDATE emisor_config
       SET cert_filename = ?, cert_storage_path = ?, cert_password = ?, cert_uploaded_at = datetime('now')
       WHERE id = 1`
    ).run(input.filename, input.storagePath, cleanPassword);
    return this.getEmisor();
  },

  updateDigitalCertPassword(password: string): EmisorConfig {
    const cleanPassword = password.trim();
    if (!cleanPassword) {
      throw new Error('Ingresa la nueva clave del certificado digital.');
    }
    const existing = this.getDigitalCertStorage();
    if (!existing.storagePath) {
      throw new Error('Primero adjunta un archivo de certificado digital (.pfx o .p12).');
    }
    db.prepare('UPDATE emisor_config SET cert_password = ? WHERE id = 1').run(cleanPassword);
    return this.getEmisor();
  },

  clearDigitalCert(): EmisorConfig {
    db.prepare(
      `UPDATE emisor_config
       SET cert_filename = '', cert_storage_path = '', cert_password = '', cert_uploaded_at = NULL
       WHERE id = 1`
    ).run();
    return this.getEmisor();
  },

  listSeries(tipocomp?: SunatCompType): SunatSeries[] {
    const rows = tipocomp
      ? (db
          .prepare('SELECT * FROM sunat_series WHERE tipocomp = ? ORDER BY local_id ASC, id ASC')
          .all(tipocomp) as Record<string, unknown>[])
      : (db
          .prepare('SELECT * FROM sunat_series ORDER BY tipocomp ASC, local_id ASC, id ASC')
          .all() as Record<string, unknown>[]);
    return rows.map((r) => ({
      id: Number(r.id),
      tipocomp: String(r.tipocomp) as SunatCompType,
      serie: String(r.serie),
      correlativo: Number(r.correlativo),
      localId: Number(r.local_id),
    }));
  },

  searchUbigeos(q?: string): UbigeoEntry[] {
    const query = (q || '').trim();
    const rows = query
      ? (db
          .prepare(
            `SELECT * FROM ubigeos
             WHERE ubigeo LIKE ? OR distrito LIKE ? OR provincia LIKE ? OR departamento LIKE ?
             ORDER BY ubigeo ASC LIMIT 25`
          )
          .all(`%${query}%`, `%${query}%`, `%${query}%`, `%${query}%`) as Record<string, unknown>[])
      : (db.prepare('SELECT * FROM ubigeos ORDER BY ubigeo ASC LIMIT 35').all() as Record<
          string,
          unknown
        >[]);
    return rows.map((r) => ({
      ubigeo: String(r.ubigeo),
      distrito: String(r.distrito),
      provincia: String(r.provincia),
      departamento: String(r.departamento),
    }));
  },

  listLocales(): StoreLocal[] {
    const rows = db
      .prepare(
        'SELECT id, nombre, tipo, direccion, telefono, numero_serie FROM locales WHERE estado = 1 ORDER BY id ASC'
      )
      .all() as Record<string, unknown>[];
    return rows.map((r) => ({
      id: Number(r.id),
      nombre: String(r.nombre),
      tipo: String(r.tipo) as 'ALMACEN' | 'TIENDA',
      direccion: String(r.direccion),
      telefono: String(r.telefono || ''),
      numeroSerie: Number(r.numero_serie || 1),
    }));
  },

  getLocalById(id: number): StoreLocal | null {
    const r = db
      .prepare(
        'SELECT id, nombre, tipo, direccion, telefono, numero_serie FROM locales WHERE id = ? AND estado = 1'
      )
      .get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: Number(r.id),
      nombre: String(r.nombre),
      tipo: String(r.tipo) as 'ALMACEN' | 'TIENDA',
      direccion: String(r.direccion),
      telefono: String(r.telefono || ''),
      numeroSerie: Number(r.numero_serie || 1),
    };
  },

  listProducts(filters?: {
    q?: string;
    category?: string;
    sort?: string;
    includeSuspended?: boolean;
  }): Product[] {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (!filters?.includeSuspended) {
      clauses.push('active = 1');
    }
    if (filters?.category && filters.category !== 'Todos') {
      clauses.push('category = ?');
      params.push(filters.category);
    }
    if (filters?.q && filters.q.trim().length > 0) {
      const pattern = `%${filters.q.trim()}%`;
      clauses.push(
        '(name LIKE ? OR brand LIKE ? OR category LIKE ? OR description LIKE ? OR sku LIKE ?)'
      );
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    let orderBy = 'featured DESC, id DESC';
    if (filters?.sort === 'price_asc') orderBy = 'price ASC';
    if (filters?.sort === 'price_desc') orderBy = 'price DESC';
    if (filters?.sort === 'newest') orderBy = 'id DESC';

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM products ${whereSql} ORDER BY ${orderBy}`)
      .all(...params) as Record<string, unknown>[];
    return rows.map(mapProductRow);
  },

  getProductById(id: number): Product | null {
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? mapProductRow(row) : null;
  },

  createProduct(data: {
    sku: string;
    name: string;
    brand: string;
    category: string;
    description: string;
    price: number;
    compareAtPrice: number | null;
    stock: number;
    imageUrl: string;
    shippingLabel: string;
    specs: string[];
    variants: string[];
    featured: boolean;
    unitCode?: ProductUnitCode;
    unitsPerPack?: number;
  }): Product {
    const unitCode: ProductUnitCode = data.unitCode && ['NIU', 'DEC', 'DZN', 'CEN', 'BX'].includes(data.unitCode)
      ? data.unitCode
      : 'NIU';
    const unitsPerPack =
      unitCode === 'BX'
        ? Math.max(1, Math.floor(Number(data.unitsPerPack || 1)))
        : PRODUCT_UNITS_META[unitCode].defaultFactor;

    const result = db
      .prepare(
        `INSERT INTO products (
          sku, name, brand, category, description, price, compare_at_price,
          stock, image_url, image_position, rating, review_count, shipping_label,
          specs_json, variants_json, featured, unit_code, units_per_pack
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'center', 5.0, 1, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.sku,
        data.name,
        data.brand,
        data.category,
        data.description,
        data.price,
        data.compareAtPrice,
        data.stock,
        data.imageUrl,
        data.shippingLabel,
        JSON.stringify(data.specs),
        JSON.stringify(data.variants),
        data.featured ? 1 : 0,
        unitCode,
        unitsPerPack
      );
    return this.getProductById(Number(result.lastInsertRowid))!;
  },

  updateProduct(
    id: number,
    data: Partial<{
      sku: string;
      name: string;
      brand: string;
      category: string;
      description: string;
      price: number;
      compareAtPrice: number | null;
      stock: number;
      imageUrl: string;
      shippingLabel: string;
      specs: string[];
      variants: string[];
      featured: boolean;
      active: boolean;
      unitCode: ProductUnitCode;
      unitsPerPack: number;
    }>
  ): Product | null {
    const existing = this.getProductById(id);
    if (!existing) return null;

    const nextUnitCode: ProductUnitCode =
      data.unitCode && ['NIU', 'DEC', 'DZN', 'CEN', 'BX'].includes(data.unitCode)
        ? data.unitCode
        : existing.unitCode || 'NIU';
    const nextUnitsPerPack =
      nextUnitCode === 'BX'
        ? Math.max(1, Math.floor(Number(data.unitsPerPack ?? existing.unitsPerPack ?? 1)))
        : PRODUCT_UNITS_META[nextUnitCode].defaultFactor;

    const nextActive = data.active !== undefined ? Boolean(data.active) : existing.active !== false;

    db.prepare(
      `UPDATE products SET
        sku = ?, name = ?, brand = ?, category = ?, description = ?,
        price = ?, compare_at_price = ?, stock = ?, image_url = ?,
        shipping_label = ?, specs_json = ?, variants_json = ?, featured = ?, active = ?,
        unit_code = ?, units_per_pack = ?
       WHERE id = ?`
    ).run(
      data.sku ?? existing.sku,
      data.name ?? existing.name,
      data.brand ?? existing.brand,
      data.category ?? existing.category,
      data.description ?? existing.description,
      data.price ?? existing.price,
      data.compareAtPrice !== undefined ? data.compareAtPrice : existing.compareAtPrice,
      data.stock ?? existing.stock,
      data.imageUrl ?? existing.imageUrl,
      data.shippingLabel ?? existing.shippingLabel,
      JSON.stringify(data.specs ?? existing.specs),
      JSON.stringify(data.variants ?? existing.variants),
      data.featured !== undefined ? (data.featured ? 1 : 0) : existing.featured ? 1 : 0,
      nextActive ? 1 : 0,
      nextUnitCode,
      nextUnitsPerPack,
      id
    );

    return this.getProductById(id);
  },

  deleteProduct(id: number): boolean {
    const res = db.prepare('DELETE FROM products WHERE id = ?').run(id);
    return res.changes > 0;
  },

  createOrder(input: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    receiptType: SunatReceiptType;
    docType: SunatDocType;
    docNumber: string;
    businessName: string;
    deliveryType: DeliveryType;
    pickupLocalId: number | null;
    shippingAddress: string;
    shippingDistrict: string;
    shippingUbigeo?: string;
    shippingReference: string;
    paymentMethod: PaymentMethod;
    paymentDetails: string;
    operationNumber?: string;
    paymentProofUrl?: string;
    paymentMode?: 'full' | 'partial' | 'cod';
    upfrontAmount?: number;
    items: Array<{ productId: number; variant: string; quantity: number }>;
  }): Order {
    const createTx = db.transaction(() => {
      let subtotal = 0;
      const verifiedItems: Array<{
        productId: number;
        name: string;
        imageUrl: string;
        variant: string;
        unitPrice: number;
        quantity: number;
      }> = [];

      for (const reqItem of input.items) {
        const product = this.getProductById(reqItem.productId);
        if (!product) {
          throw new Error(`Producto #${reqItem.productId} no encontrado.`);
        }
        const qty = Math.max(1, Math.floor(reqItem.quantity));
        if (product.stock < qty) {
          throw new Error(
            `Stock insuficiente para ${product.name} (disponible: ${product.stock}).`
          );
        }
        subtotal += product.price * qty;
        verifiedItems.push({
          productId: product.id,
          name: product.name,
          imageUrl: product.imageUrl,
          variant: reqItem.variant || product.variants[0] || 'Estándar',
          unitPrice: product.price,
          quantity: qty,
        });
      }

      let resolvedAddress = input.shippingAddress;
      let resolvedDistrict = input.shippingDistrict;
      let pickupLocalName = '';
      if (input.deliveryType === 'LOCAL') {
        const local = input.pickupLocalId ? this.getLocalById(input.pickupLocalId) : null;
        if (!local) {
          throw new Error('Selecciona una tienda válida para el recojo en local.');
        }
        pickupLocalName = local.nombre;
        resolvedAddress = `Recojo en ${local.nombre} (${local.direccion})`;
        resolvedDistrict = 'Recojo en tienda';
      }

      const shippingCost = input.deliveryType === 'LOCAL' || subtotal >= 250 ? 0 : 18.0;
      const total = Number((subtotal + shippingCost).toFixed(2));
      const opGravadas = Number((total / 1.18).toFixed(2));
      const igvAmount = Number((total - opGravadas).toFixed(2));

      let paidUpfront = total;
      let balanceDue = 0;

      if (input.paymentMethod === 'contra_entrega' || input.paymentMode === 'cod') {
        paidUpfront = 0;
        balanceDue = total;
      } else if (input.paymentMode === 'partial') {
        const requested = Number(input.upfrontAmount);
        if (!Number.isFinite(requested) || requested < 10 || requested >= total) {
          throw new Error(
            `El adelanto inicial debe ser al menos S/ 10.00 y menor al total (S/ ${total.toFixed(2)}).`
          );
        }
        paidUpfront = Number(requested.toFixed(2));
        balanceDue = Number((total - paidUpfront).toFixed(2));
      }

      // Allocate SUNAT Proforma series & correlativo (tipocomp = '10', e.g. P001 / P002)
      const profSerie = allocateNextCorrelativo('10', null, 'P', input.pickupLocalId ?? null);
      const pagoVerificado =
        input.paymentMethod === 'visa' || input.paymentMethod === 'credito' ? 1 : 0;

      const randomNum = Math.floor(1000 + Math.random() * 8999);
      const trackingCode = `MRV-2026-${randomNum}`;
      const emisorName =
        this.getEmisor().nombreComercial || this.getEmisor().razonSocial || 'Tienda';
      const courier =
        input.deliveryType === 'LOCAL' ? `Recojo en ${pickupLocalName}` : `${emisorName} Express GPS`;
      const estimatedDelivery =
        input.deliveryType === 'LOCAL'
          ? 'Listo para recoger en 2 horas'
          : 'Mañana entre 10:00 y 18:00';

      const orderRes = db
        .prepare(
          `INSERT INTO orders (
            tracking_code, customer_name, customer_email, customer_phone,
            receipt_type, doc_type, doc_number, business_name,
            delivery_type, pickup_local_id, pickup_local_name,
            shipping_address, shipping_district, shipping_ubigeo, shipping_reference,
            payment_method, payment_details, payment_operation_number, payment_proof_url,
            subtotal, op_gravadas, igv_amount, shipping_cost, total,
            paid_upfront, balance_due,
            status, courier, estimated_delivery,
            tipocomp, serie, correlativo, estado_sunat, pago_verificado
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmado', ?, ?, '10', ?, ?, 'pendiente', ?)`
        )
        .run(
          trackingCode,
          input.customerName,
          input.customerEmail,
          input.customerPhone,
          input.receiptType,
          input.docType,
          input.docNumber,
          input.businessName,
          input.deliveryType,
          input.pickupLocalId,
          pickupLocalName,
          resolvedAddress,
          resolvedDistrict,
          (input.shippingUbigeo || '').trim(),
          input.shippingReference,
          input.paymentMethod,
          input.paymentDetails,
          (input.operationNumber || '').trim().slice(0, 40),
          (input.paymentProofUrl || '').trim().slice(0, 260),
          Number(subtotal.toFixed(2)),
          opGravadas,
          igvAmount,
          shippingCost,
          total,
          paidUpfront,
          balanceDue,
          courier,
          estimatedDelivery,
          profSerie.serie,
          profSerie.correlativo,
          pagoVerificado
        );

      const orderId = Number(orderRes.lastInsertRowid);

      const insertItem = db.prepare(
        `INSERT INTO order_items (order_id, product_id, name, image_url, variant, unit_price, quantity)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      const decrementStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
      const insertKardex = db.prepare(
        `INSERT INTO kardex_movimientos (product_id, local_id, tipo_movimiento, origen, documento_ref, detalle, cantidad, costo_unitario, saldo_posterior)
         VALUES (?, ?, 'SALIDA', 'VENTA', ?, ?, ?, ?, ?)`
      );

      for (const vi of verifiedItems) {
        insertItem.run(
          orderId,
          vi.productId,
          vi.name,
          vi.imageUrl,
          vi.variant,
          vi.unitPrice,
          vi.quantity
        );
        decrementStock.run(vi.quantity, vi.productId);
        const updatedProd = db.prepare('SELECT stock FROM products WHERE id = ?').get(vi.productId) as
          | { stock: number }
          | undefined;
        insertKardex.run(
          vi.productId,
          input.pickupLocalId || 1,
          `${profSerie.serie}-${padCorrelativo(profSerie.correlativo)}`,
          `Pedido web ${trackingCode} · ${input.businessName || input.customerName}`,
          vi.quantity,
          vi.unitPrice,
          Number(updatedProd?.stock || 0)
        );
      }

      // Register/update cliente in ERP directory
      if (input.docNumber.trim()) {
        db.prepare(
          `INSERT INTO clientes (tipodoc, nrodoc, razon_social, direccion, ubigeo, telefono, email)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(nrodoc) DO UPDATE SET
             razon_social = COALESCE(NULLIF(excluded.razon_social, ''), clientes.razon_social),
             direccion = COALESCE(NULLIF(excluded.direccion, ''), clientes.direccion),
             ubigeo = COALESCE(NULLIF(excluded.ubigeo, ''), clientes.ubigeo),
             telefono = COALESCE(NULLIF(excluded.telefono, ''), clientes.telefono),
             email = COALESCE(NULLIF(excluded.email, ''), clientes.email)`
        ).run(
          input.docType,
          input.docNumber.trim(),
          (input.businessName || input.customerName).trim(),
          resolvedAddress,
          (input.shippingUbigeo || '').trim(),
          input.customerPhone,
          input.customerEmail
        );
      }

      // Record initial payment in pagos_recibidos if paidUpfront > 0
      if (paidUpfront > 0) {
        db.prepare(
          `INSERT INTO pagos_recibidos (order_id, comprobante_ref, cliente_nombre, cliente_doc, monto, moneda, tipo, metodo_pago, comprobante_pago, observacion)
           VALUES (?, ?, ?, ?, ?, 'PEN', ?, ?, ?, ?)`
        ).run(
          orderId,
          `${profSerie.serie}-${padCorrelativo(profSerie.correlativo)}`,
          input.businessName || input.customerName,
          input.docNumber.trim(),
          paidUpfront,
          balanceDue > 0 ? 'ADELANTO' : 'CONTADO',
          input.paymentMethod,
          input.paymentDetails,
          `Pedido web ${trackingCode}`
        );
      }

      const sunatDesc =
        input.receiptType === '01'
          ? `Factura 01 solicitada · RUC ${input.docNumber}`
          : `Boleta 03 solicitada · Doc. ${input.docNumber}`;

      const paymentLabel =
        input.paymentMethod === 'contra_entrega'
          ? `Proforma ${profSerie.serie}-${padCorrelativo(profSerie.correlativo)} · Contra entrega (S/ ${balanceDue.toFixed(2)})`
          : balanceDue > 0
            ? `Proforma ${profSerie.serie}-${padCorrelativo(profSerie.correlativo)} · Adelanto S/ ${paidUpfront.toFixed(2)} · Saldo S/ ${balanceDue.toFixed(2)}`
            : `Proforma ${profSerie.serie}-${padCorrelativo(profSerie.correlativo)} · Pago verificado`;

      db.prepare(
        `INSERT INTO tracking_events (order_id, status, title, location, description, courier, progress_percent)
         VALUES (?, 'confirmado', ?, ?, ?, ?, 15)`
      ).run(
        orderId,
        paymentLabel,
        `Centro de Pedidos ${emisorName} — Lima`,
        `Pedido ${trackingCode} registrado como Proforma SUNAT (${sunatDesc}). ${
          input.deliveryType === 'LOCAL'
            ? `Preparando para recojo en ${pickupLocalName}.`
            : `Preparando despacho hacia ${resolvedDistrict}.`
        }`,
        courier
      );

      return orderId;
    });

    const newOrderId = createTx();
    return this.getOrderById(newOrderId)!;
  },

  verifyOrderPayment(orderId: number, verified: boolean): Order | null {
    const existing = this.getOrderById(orderId);
    if (!existing) return null;
    db.prepare("UPDATE orders SET pago_verificado = ?, updated_at = datetime('now') WHERE id = ?").run(
      verified ? 1 : 0,
      orderId
    );
    return this.getOrderById(orderId);
  },

  emitComprobanteFromProforma(
    proformaId: number,
    input: {
      tipocomp: '01' | '03';
      idserie?: number | null;
      docType?: SunatDocType;
      docNumber?: string;
      businessName?: string;
    }
  ): { proforma: Order; comprobante: Order } {
    const tx = db.transaction(() => {
      const proforma = this.getOrderById(proformaId);
      if (!proforma) {
        throw new Error('Proforma no encontrada.');
      }
      if (proforma.tipocomp !== '10') {
        throw new Error('Este documento ya es un comprobante electrónico emitido.');
      }
      if (proforma.ventaConvertidaId || proforma.estadoSunat === 'convertida') {
        throw new Error('Esta Proforma ya fue convertida en comprobante SUNAT.');
      }

      const targetTipocomp = input.tipocomp;
      const docNumber = (input.docNumber ?? proforma.docNumber).replace(/\s+/g, '').trim();
      const docType = (
        input.docType ?? (targetTipocomp === '01' ? '6' : proforma.docType)
      ) as SunatDocType;
      const businessName = (
        input.businessName ??
        proforma.businessName ??
        proforma.customerName
      ).trim();

      if (targetTipocomp === '01') {
        if (docType !== '6' || !/^(10|20)\d{9}$/.test(docNumber)) {
          throw new Error(
            'Para emitir Factura Electrónica (01) se requiere RUC válido de 11 dígitos (10... o 20...).'
          );
        }
        if (!businessName) {
          throw new Error('Ingresa la Razón Social del cliente para emitir Factura (01).');
        }
      } else if (!docNumber || docNumber.length < 8) {
        throw new Error('Para emitir Boleta Electrónica (03) ingresa un DNI o documento válido.');
      }

      const allocated = allocateNextCorrelativo(
        targetTipocomp,
        input.idserie ?? null,
        undefined,
        proforma.pickupLocalId ?? null
      );
      const emisor = this.getEmisor();
      const now = new Date();
      const fechaEmision = now.toISOString().slice(0, 10);
      const horaEmision = now.toISOString().slice(11, 19);

      const xmlFilename = `${emisor.ruc}-${targetTipocomp}-${allocated.serie}-${padCorrelativo(allocated.correlativo)}.XML`;
      const xmlItems = buildOrderXmlItems(proforma);
      const xmlContent = buildInvoiceXml(
        emisor,
        {
          tipodoc: docType,
          nrodoc: docNumber,
          razonSocial: businessName,
          direccion: proforma.shippingAddress || 'Lima',
        },
        {
          tipocomp: targetTipocomp,
          serie: allocated.serie,
          correlativo: allocated.correlativo,
          fechaEmision,
          horaEmision,
          moneda: 'PEN',
          opGravadas: proforma.opGravadas,
          igv: proforma.igvAmount,
          total: proforma.total,
          formaPagoTipo: proforma.balanceDueOnDelivery > 0 ? 'Credito' : 'Contado',
          montoPendiente: proforma.balanceDueOnDelivery,
        },
        xmlItems
      );

      const newTrackingCode = `${allocated.serie}-${padCorrelativo(allocated.correlativo)}`;
      const res = db
        .prepare(
          `INSERT INTO orders (
            tracking_code, customer_name, customer_email, customer_phone,
            receipt_type, doc_type, doc_number, business_name,
            delivery_type, pickup_local_id, pickup_local_name,
            shipping_address, shipping_district, shipping_reference,
            payment_method, payment_details, subtotal, op_gravadas, igv_amount, shipping_cost, total,
            paid_upfront, balance_due,
            status, courier, estimated_delivery,
            tipocomp, serie, correlativo, estado_sunat, pago_verificado,
            proforma_origen_id, xml_filename, xml_content
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aceptada', 1, ?, ?, ?)`
        )
        .run(
          newTrackingCode,
          proforma.customerName,
          proforma.customerEmail,
          proforma.customerPhone,
          targetTipocomp,
          docType,
          docNumber,
          businessName,
          proforma.deliveryType,
          proforma.pickupLocalId,
          proforma.pickupLocalName,
          proforma.shippingAddress,
          proforma.shippingDistrict,
          proforma.shippingReference,
          proforma.paymentMethod,
          proforma.paymentDetails,
          proforma.subtotal,
          proforma.opGravadas,
          proforma.igvAmount,
          proforma.shippingCost,
          proforma.total,
          proforma.paidUpfront,
          proforma.balanceDueOnDelivery,
          proforma.status,
          proforma.courier,
          proforma.estimatedDelivery,
          targetTipocomp,
          allocated.serie,
          allocated.correlativo,
          proformaId,
          xmlFilename,
          xmlContent
        );

      const comprobanteId = Number(res.lastInsertRowid);

      const insertItem = db.prepare(
        `INSERT INTO order_items (order_id, product_id, name, image_url, variant, unit_code, unit_factor, base_quantity, unit_price, quantity)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const it of proforma.items) {
        const uCode = it.unitCode || 'NIU';
        const uFactor = Math.max(1, it.unitFactor || 1);
        insertItem.run(
          comprobanteId,
          it.productId,
          it.name,
          it.imageUrl,
          it.variant,
          uCode,
          uFactor,
          it.baseQuantity || it.quantity * uFactor,
          it.unitPrice,
          it.quantity
        );
      }

      const compLabel =
        targetTipocomp === '01' ? 'Factura Electrónica' : 'Boleta de Venta Electrónica';
      const compCode = `${allocated.serie}-${padCorrelativo(allocated.correlativo)}`;

      // Copy existing tracking history + SUNAT emission event to comprobante
      const insEv = db.prepare(
        `INSERT INTO tracking_events (order_id, status, title, location, description, courier, progress_percent, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const ev of proforma.trackingEvents) {
        insEv.run(
          comprobanteId,
          ev.status,
          ev.title,
          ev.location,
          ev.description,
          ev.courier,
          ev.progressPercent,
          ev.timestamp
        );
      }
      const latestProgress =
        proforma.trackingEvents[proforma.trackingEvents.length - 1]?.progressPercent ?? 15;
      insEv.run(
        comprobanteId,
        proforma.status,
        `${compLabel} ${compCode} emitida (SUNAT UBL 2.1)`,
        `Facturación Electrónica ${emisor.nombreComercial || emisor.razonSocial || 'Tienda'}`,
        `Comprobante generado desde Proforma ${proforma.serie}-${padCorrelativo(proforma.correlativo)}.`,
        proforma.courier,
        latestProgress,
        now.toISOString().replace('T', ' ').slice(0, 19)
      );

      // Mark Proforma as converted & append event on Proforma too so customer tracking sees it
      db.prepare(
        `UPDATE orders SET
          estado_sunat = 'convertida',
          venta_convertida_id = ?,
          pago_verificado = 1,
          receipt_type = ?,
          doc_type = ?,
          doc_number = ?,
          business_name = ?,
          updated_at = datetime('now')
         WHERE id = ?`
      ).run(comprobanteId, targetTipocomp, docType, docNumber, businessName, proformaId);

      insEv.run(
        proformaId,
        proforma.status,
        `${compLabel} ${compCode} emitida`,
        `Facturación Electrónica ${emisor.nombreComercial || emisor.razonSocial || 'Tienda'}`,
        `Tu Proforma ${proforma.serie}-${padCorrelativo(proforma.correlativo)} fue convertida a ${compLabel} ${compCode}.`,
        proforma.courier,
        latestProgress,
        now.toISOString().replace('T', ' ').slice(0, 19)
      );

      return { proformaId, comprobanteId };
    });

    const ids = tx();
    return {
      proforma: this.getOrderById(ids.proformaId)!,
      comprobante: this.getOrderById(ids.comprobanteId)!,
    };
  },

  getOrderById(id: number): Order | null {
    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? mapOrderRow(row) : null;
  },

  getOrderByTrackingCode(code: string): Order | null {
    const row = db
      .prepare('SELECT * FROM orders WHERE UPPER(tracking_code) = UPPER(?)')
      .get(code.trim()) as Record<string, unknown> | undefined;
    return row ? mapOrderRow(row) : null;
  },

  listOrders(): Order[] {
    const rows = db.prepare('SELECT * FROM orders ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map(mapOrderRow);
  },

  listRecentTrackingSummaries(): Array<{
    trackingCode: string;
    status: OrderStatus;
    district: string;
    total: number;
    createdAt: string;
  }> {
    const rows = db
      .prepare(
        "SELECT tracking_code, status, shipping_district, total, created_at FROM orders WHERE tipocomp = '10' OR proforma_origen_id IS NULL ORDER BY id DESC LIMIT 5"
      )
      .all() as Record<string, unknown>[];
    return rows.map((r) => ({
      trackingCode: String(r.tracking_code),
      status: String(r.status) as OrderStatus,
      district: String(r.shipping_district),
      total: Number(r.total),
      createdAt: String(r.created_at),
    }));
  },

  updateOrderStatus(
    orderId: number,
    payload: {
      status: OrderStatus;
      title: string;
      location: string;
      description: string;
      courier: string;
      progressPercent: number;
    }
  ): Order | null {
    const existing = this.getOrderById(orderId);
    if (!existing) return null;

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE orders SET status = ?, courier = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(payload.status, payload.courier || existing.courier, orderId);

      db.prepare(
        `INSERT INTO tracking_events (order_id, status, title, location, description, courier, progress_percent)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        orderId,
        payload.status,
        payload.title,
        payload.location,
        payload.description,
        payload.courier || existing.courier,
        payload.progressPercent
      );

      // Sync linked proforma/comprobante if applicable
      const linkedId = existing.ventaConvertidaId || existing.proformaOrigenId;
      if (linkedId) {
        db.prepare(
          `UPDATE orders SET status = ?, courier = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(payload.status, payload.courier || existing.courier, linkedId);
        db.prepare(
          `INSERT INTO tracking_events (order_id, status, title, location, description, courier, progress_percent)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
          linkedId,
          payload.status,
          payload.title,
          payload.location,
          payload.description,
          payload.courier || existing.courier,
          payload.progressPercent
        );
      }
    });

    tx();
    return this.getOrderById(orderId);
  },

  // ---------------------------------------------------------------------------
  // Guías de Remisión Electrónica (09)
  // ---------------------------------------------------------------------------
  listGuias(): GuiaRemision[] {
    const rows = db.prepare('SELECT * FROM guias_remision ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map(mapGuiaRow);
  },

  getGuiaById(id: number): GuiaRemision | null {
    const row = db.prepare('SELECT * FROM guias_remision WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? mapGuiaRow(row) : null;
  },

  createGuiaRemision(input: {
    idserie?: number | null;
    localId?: number | null;
    fechaTraslado: string;
    codmotivo: string;
    modalidadTransporte: 'PRIVADO' | 'PUBLICO';
    pesoTotal: number;
    unidadPeso: 'KGM' | 'TNE';
    numBultos?: number | null;
    tipodocDestinatario: SunatDocType;
    rucDestinatario: string;
    razonSocialDestinatario: string;
    direccionDestinatario?: string;
    ubigeoPartida: string;
    direccionPartida: string;
    ubigeoLlegada: string;
    direccionLlegada: string;
    docReferenciaTipo?: string;
    docReferenciaSerie?: string;
    docReferenciaNumero?: number | null;
    vehiculoPlaca?: string;
    conductorTipoDoc?: string;
    conductorNroDoc?: string;
    conductorNombre?: string;
    conductorLicencia?: string;
    transportistaRuc?: string;
    transportistaRazonSocial?: string;
    transportistaRegistroMtc?: string;
    observaciones?: string;
    items: Array<{
      codigoProducto?: string;
      descripcion: string;
      cantidad: number;
      unidad?: string;
    }>;
  }): GuiaRemision {
    const tx = db.transaction(() => {
      if (!input.fechaTraslado) {
        throw new Error('Ingresa la fecha de inicio de traslado.');
      }
      if (!input.rucDestinatario || !input.razonSocialDestinatario) {
        throw new Error('Completa el documento y Razón Social/Nombre del destinatario.');
      }
      if (!/^\d{6}$/.test(input.ubigeoPartida) || !input.direccionPartida.trim()) {
        throw new Error('Ingresa un Ubigeo de partida válido (6 dígitos) y dirección.');
      }
      if (!/^\d{6}$/.test(input.ubigeoLlegada) || !input.direccionLlegada.trim()) {
        throw new Error('Ingresa un Ubigeo de llegada válido (6 dígitos) y dirección.');
      }
      if (!Number.isFinite(input.pesoTotal) || input.pesoTotal <= 0) {
        throw new Error('El peso bruto total debe ser mayor a 0.');
      }
      if (!Array.isArray(input.items) || input.items.length === 0) {
        throw new Error('Agrega al menos un bien a trasladar en la Guía de Remisión.');
      }

      const motivoObj = SUNAT_GRE_MOTIVOS.find((m) => m.codigo === input.codmotivo);
      if (!motivoObj) {
        throw new Error('Motivo de traslado SUNAT (Catálogo 20) inválido.');
      }

      // SUNAT regla: motivo 14 limpia documento de referencia
      let docRefTipo = (input.docReferenciaTipo || '').trim();
      let docRefSerie = (input.docReferenciaSerie || '').trim().toUpperCase();
      let docRefNum = input.docReferenciaNumero ?? null;
      if (input.codmotivo === '14') {
        docRefTipo = '';
        docRefSerie = '';
        docRefNum = null;
      }

      const modalidad = input.modalidadTransporte === 'PUBLICO' ? 'PUBLICO' : 'PRIVADO';
      let vehiculoPlaca = (input.vehiculoPlaca || '').trim().toUpperCase();
      let conductorTipoDoc = (input.conductorTipoDoc || '1').trim();
      let conductorNroDoc = (input.conductorNroDoc || '').trim();
      let conductorNombre = (input.conductorNombre || '').trim();
      let conductorLicencia = (input.conductorLicencia || '').trim().toUpperCase();
      let transportistaRuc = (input.transportistaRuc || '').trim();
      let transportistaRazon = (input.transportistaRazonSocial || '').trim();
      let transportistaMtc = (input.transportistaRegistroMtc || '').trim();

      if (modalidad === 'PRIVADO') {
        if (!vehiculoPlaca || !conductorNroDoc || !conductorNombre || !conductorLicencia) {
          throw new Error(
            'Para Transporte Privado (02) completa placa, DNI/doc, nombre y licencia del conductor.'
          );
        }
        transportistaRuc = '';
        transportistaRazon = '';
        transportistaMtc = '';
      } else {
        if (!/^(10|20)\d{9}$/.test(transportistaRuc) || !transportistaRazon) {
          throw new Error(
            'Para Transporte Público (01) ingresa el RUC (11 dígitos) y Razón Social de la empresa transportista.'
          );
        }
        vehiculoPlaca = '';
        conductorNroDoc = '';
        conductorNombre = '';
        conductorLicencia = '';
      }

      const allocated = allocateNextCorrelativo('09', input.idserie ?? null, 'T', input.localId ?? null);
      const emisor = this.getEmisor();
      const now = new Date();
      const fechaEmision = now.toISOString().slice(0, 10);
      const horaEmision = now.toISOString().slice(11, 19);

      const detalleNorm: GuiaRemisionItem[] = input.items.map((it, idx) => ({
        item: idx + 1,
        codigoProducto: String(it.codigoProducto || idx + 1),
        descripcion: String(it.descripcion || '').trim(),
        cantidad: Math.max(0.01, Number(it.cantidad || 1)),
        unidad: String(it.unidad || 'NIU'),
      }));

      const xmlFilename = `${emisor.ruc}-09-${allocated.serie}-${padCorrelativo(allocated.correlativo)}.XML`;
      const xmlContent = buildDespatchAdviceXml(
        emisor,
        {
          serie: allocated.serie,
          correlativo: allocated.correlativo,
          fechaEmision,
          horaEmision,
          fechaTraslado: input.fechaTraslado,
          codmotivo: input.codmotivo,
          descripcionMotivo: motivoObj.descripcion,
          modalidadTransporte: modalidad,
          pesoTotal: input.pesoTotal,
          unidadPeso: input.unidadPeso === 'TNE' ? 'TNE' : 'KGM',
          numBultos: input.numBultos ?? null,
          tipodocDestinatario: input.tipodocDestinatario,
          rucDestinatario: input.rucDestinatario.trim(),
          razonSocialDestinatario: input.razonSocialDestinatario.trim(),
          ubigeoPartida: input.ubigeoPartida.trim(),
          direccionPartida: input.direccionPartida.trim(),
          ubigeoLlegada: input.ubigeoLlegada.trim(),
          direccionLlegada: input.direccionLlegada.trim(),
          vehiculoPlaca,
          conductorTipoDoc,
          conductorNroDoc,
          conductorNombre,
          conductorLicencia,
          transportistaRuc,
          transportistaRazonSocial: transportistaRazon,
          observaciones: (input.observaciones || '').trim(),
        },
        detalleNorm
      );

      const res = db
        .prepare(
          `INSERT INTO guias_remision (
            serie, correlativo, fecha_emision, hora_emision, fecha_traslado,
            codmotivo, descripcion_motivo, modalidad_transporte, peso_total, unidad_peso, num_bultos,
            tipodoc_destinatario, ruc_destinatario, razon_social_destinatario, direccion_destinatario,
            ubigeo_partida, direccion_partida, ubigeo_llegada, direccion_llegada,
            doc_referencia_tipo, doc_referencia_serie, doc_referencia_numero,
            vehiculo_placa, conductor_tipo_doc, conductor_nro_doc, conductor_nombre, conductor_licencia,
            transportista_ruc, transportista_razon_social, transportista_registro_mtc,
            observaciones, estado_sunat, xml_filename, xml_content
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aceptada', ?, ?)`
        )
        .run(
          allocated.serie,
          allocated.correlativo,
          fechaEmision,
          horaEmision,
          input.fechaTraslado,
          input.codmotivo,
          motivoObj.descripcion,
          modalidad,
          Number(input.pesoTotal),
          input.unidadPeso === 'TNE' ? 'TNE' : 'KGM',
          input.numBultos ?? null,
          input.tipodocDestinatario,
          input.rucDestinatario.trim(),
          input.razonSocialDestinatario.trim(),
          (input.direccionDestinatario || input.direccionLlegada).trim(),
          input.ubigeoPartida.trim(),
          input.direccionPartida.trim(),
          input.ubigeoLlegada.trim(),
          input.direccionLlegada.trim(),
          docRefTipo,
          docRefSerie,
          docRefNum,
          vehiculoPlaca,
          conductorTipoDoc,
          conductorNroDoc,
          conductorNombre,
          conductorLicencia,
          transportistaRuc,
          transportistaRazon,
          transportistaMtc,
          (input.observaciones || '').trim(),
          xmlFilename,
          xmlContent
        );

      const guiaId = Number(res.lastInsertRowid);
      const insDet = db.prepare(
        `INSERT INTO guia_remision_detalle (guia_id, item, codigo_producto, descripcion, cantidad, unidad)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const d of detalleNorm) {
        insDet.run(guiaId, d.item, d.codigoProducto, d.descripcion, d.cantidad, d.unidad);
      }
      return guiaId;
    });

    const id = tx();
    return this.getGuiaById(id)!;
  },

  // ---------------------------------------------------------------------------
  // Notas de Crédito Electrónica (07)
  // ---------------------------------------------------------------------------
  listNotasCredito(): NotaCredito[] {
    const rows = db.prepare('SELECT * FROM notas_credito ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map(mapNotaCreditoRow);
  },

  getNotaCreditoById(id: number): NotaCredito | null {
    const row = db.prepare('SELECT * FROM notas_credito WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? mapNotaCreditoRow(row) : null;
  },

  createNotaCredito(input: { ventaRefId: number; codmotivo: string; motivoExtra?: string }): NotaCredito {
    const tx = db.transaction(() => {
      const refOrder = this.getOrderById(input.ventaRefId);
      if (!refOrder) {
        throw new Error('Comprobante de referencia no encontrado.');
      }
      if (refOrder.tipocomp !== '01' && refOrder.tipocomp !== '03') {
        throw new Error(
          'Solo se puede emitir Nota de Crédito sobre una Factura (01) o Boleta (03) emitida.'
        );
      }
      if (refOrder.estadoSunat === 'anulada') {
        throw new Error(
          `El comprobante ${refOrder.serie}-${padCorrelativo(refOrder.correlativo)} ya fue anulado mediante Nota de Crédito.`
        );
      }

      const motivoObj = SUNAT_NC_MOTIVOS.find((m) => m.codigo === input.codmotivo);
      if (!motivoObj) {
        throw new Error('Motivo de Nota de Crédito (Catálogo 09) inválido.');
      }

      const seriesPrefix = refOrder.tipocomp === '01' ? 'FC' : 'BC';
      const refSeriesDigits = refOrder.serie.replace(/^[A-Z]+/, '');
      const refSeriesNum = Number.parseInt(refSeriesDigits, 10);
      const exactNcPrefix =
        Number.isInteger(refSeriesNum) && refSeriesNum >= 1 && refSeriesNum <= 99
          ? `${seriesPrefix}${String(refSeriesNum).padStart(2, '0')}`
          : seriesPrefix;
      const refSeriesRow = db
        .prepare('SELECT local_id FROM sunat_series WHERE tipocomp = ? AND serie = ?')
        .get(refOrder.tipocomp, refOrder.serie) as { local_id: number } | undefined;
      const refLocalId = refSeriesRow?.local_id ?? refOrder.pickupLocalId ?? null;
      const allocated = allocateNextCorrelativo('07', null, exactNcPrefix, refLocalId);
      const emisor = this.getEmisor();
      const fechaEmision = new Date().toISOString().slice(0, 10);
      const motivoDesc = input.motivoExtra?.trim()
        ? `${motivoObj.descripcion} — ${input.motivoExtra.trim()}`
        : motivoObj.descripcion;

      const detalleItems: NotaCreditoItem[] = refOrder.items.map((it, idx) => {
        const precioUnit = Number(it.unitPrice.toFixed(2));
        const valorUnit = Number((precioUnit / 1.18).toFixed(2));
        const impLine = Number((precioUnit * it.quantity).toFixed(2));
        const valLine = Number((impLine / 1.18).toFixed(2));
        const igvLine = Number((impLine - valLine).toFixed(2));
        return {
          item: idx + 1,
          productId: it.productId,
          descripcion: `${it.name} (${it.variant})`,
          cantidad: it.quantity,
          valorUnitario: valorUnit,
          precioUnitario: precioUnit,
          igv: igvLine,
          valorTotal: valLine,
          importeTotal: impLine,
          unidad: 'NIU',
        };
      });

      const xmlFilename = `${emisor.ruc}-07-${allocated.serie}-${padCorrelativo(allocated.correlativo)}.XML`;
      const xmlContent = buildCreditNoteXml(
        emisor,
        {
          tipodoc: refOrder.docType,
          nrodoc: refOrder.docNumber,
          razonSocial: refOrder.businessName || refOrder.customerName,
          direccion: refOrder.shippingAddress || 'Lima',
        },
        {
          serie: allocated.serie,
          correlativo: allocated.correlativo,
          fechaEmision,
          moneda: 'PEN',
          serieRef: refOrder.serie,
          correlativoRef: refOrder.correlativo,
          tipodocRef: refOrder.tipocomp,
          codmotivo: input.codmotivo,
          motivoDescripcion: motivoDesc,
          opGravadas: refOrder.opGravadas,
          igv: refOrder.igvAmount,
          total: refOrder.total,
        },
        detalleItems
      );

      const res = db
        .prepare(
          `INSERT INTO notas_credito (
            serie, correlativo, fecha_emision, codmoneda, op_gravadas, igv, total,
            doc_type, doc_number, razon_social, direccion,
            venta_ref_id, tipocomp_ref, serie_ref, correlativo_ref,
            codmotivo, motivo_descripcion, estado_sunat, xml_filename, xml_content
          ) VALUES (?, ?, ?, 'PEN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aceptada', ?, ?)`
        )
        .run(
          allocated.serie,
          allocated.correlativo,
          fechaEmision,
          refOrder.opGravadas,
          refOrder.igvAmount,
          refOrder.total,
          refOrder.docType,
          refOrder.docNumber,
          refOrder.businessName || refOrder.customerName,
          refOrder.shippingAddress || 'Lima',
          refOrder.id,
          refOrder.tipocomp,
          refOrder.serie,
          refOrder.correlativo,
          input.codmotivo,
          motivoDesc,
          xmlFilename,
          xmlContent
        );

      const notaId = Number(res.lastInsertRowid);
      const insDet = db.prepare(
        `INSERT INTO nota_credito_detalle (
          nota_id, item, product_id, descripcion, cantidad, valor_unitario, precio_unitario,
          igv, valor_total, importe_total, unidad
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const restoreStock = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');

      for (const d of detalleItems) {
        insDet.run(
          notaId,
          d.item,
          d.productId,
          d.descripcion,
          d.cantidad,
          d.valorUnitario,
          d.precioUnitario,
          d.igv,
          d.valorTotal,
          d.importeTotal,
          d.unidad
        );
        restoreStock.run(d.cantidad, d.productId);
      }

      // Mark referenced invoice as anulada
      db.prepare("UPDATE orders SET estado_sunat = 'anulada', updated_at = datetime('now') WHERE id = ?").run(
        refOrder.id
      );

      return notaId;
    });

    const id = tx();
    return this.getNotaCreditoById(id)!;
  },

  getXmlDocument(
    kind: 'venta' | 'guia' | 'nc',
    id: number
  ): { filename: string; content: string } | null {
    const table =
      kind === 'venta'
        ? 'orders'
        : kind === 'guia'
          ? 'guias_remision'
          : 'notas_credito';
    const row = db
      .prepare(`SELECT xml_filename, xml_content FROM ${table} WHERE id = ?`)
      .get(id) as { xml_filename: string; xml_content: string } | undefined;
    if (!row || !row.xml_filename || !row.xml_content) return null;
    return { filename: row.xml_filename, content: row.xml_content };
  },

  getStats(): StoreStats {
    const revRow = db
      .prepare(
        "SELECT COALESCE(SUM(total), 0) as rev, COUNT(*) as cnt FROM orders WHERE estado_sunat NOT IN ('convertida', 'anulada')"
      )
      .get() as { rev: number; cnt: number };
    const activeRow = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM orders WHERE status != 'entregado' AND estado_sunat != 'convertida'"
      )
      .get() as { cnt: number };
    const prodRow = db
      .prepare(
        'SELECT COUNT(*) as cnt, SUM(CASE WHEN stock <= 5 THEN 1 ELSE 0 END) as low_stock FROM products'
      )
      .get() as { cnt: number; low_stock: number | null };
    const profRow = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM orders WHERE tipocomp = '10' AND estado_sunat = 'pendiente'"
      )
      .get() as { cnt: number };
    const invRow = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM orders WHERE tipocomp IN ('01', '03') AND estado_sunat = 'aceptada'"
      )
      .get() as { cnt: number };

    const totalOrders = Number(revRow.cnt || 0);
    const totalRevenue = Number(revRow.rev || 0);

    return {
      totalRevenue,
      totalOrders,
      activeShipments: Number(activeRow.cnt || 0),
      totalProducts: Number(prodRow.cnt || 0),
      lowStockCount: Number(prodRow.low_stock || 0),
      averageTicket: totalOrders > 0 ? totalRevenue / totalOrders : 0,
      pendingProformas: Number(profRow.cnt || 0),
      emittedInvoices: Number(invRow.cnt || 0),
      dbEngine: 'SQLite (Local) / MySQL u619026678_db_k7m2x9 (Hostinger)',
      hostingerCompatible: 'Compatible 1:1 con tu ERP PHP + MySQL SUNAT',
    };
  },

  getBusinessAnalytics(): BusinessAnalytics {
    const baseStats = this.getStats();

    const periodRow = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN date(created_at) = date('now', 'localtime') THEN total ELSE 0 END), 0) AS rev_today,
          COALESCE(SUM(CASE WHEN date(created_at) >= date('now', 'localtime', '-6 days') THEN total ELSE 0 END), 0) AS rev_7d,
          COALESCE(SUM(CASE WHEN date(created_at) >= date('now', 'localtime', '-29 days') THEN total ELSE 0 END), 0) AS rev_30d,
          COALESCE(SUM(CASE WHEN status = 'entregado' THEN 1 ELSE 0 END), 0) AS delivered_cnt,
          COALESCE(SUM(CASE WHEN pago_verificado = 0 AND payment_method IN ('yape', 'plin') THEN 1 ELSE 0 END), 0) AS unverified_payments
         FROM orders
         WHERE estado_sunat NOT IN ('convertida', 'anulada')`
      )
      .get() as {
      rev_today: number;
      rev_7d: number;
      rev_30d: number;
      delivered_cnt: number;
      unverified_payments: number;
    };

    const dailyRows = db
      .prepare(
        `SELECT date(created_at) AS d, COALESCE(SUM(total), 0) AS rev, COUNT(*) AS cnt
         FROM orders
         WHERE estado_sunat NOT IN ('convertida', 'anulada')
           AND date(created_at) >= date('now', 'localtime', '-13 days')
         GROUP BY date(created_at)
         ORDER BY d ASC`
      )
      .all() as Array<{ d: string; rev: number; cnt: number }>;

    const dailyMap = new Map(dailyRows.map((r) => [r.d, { rev: Number(r.rev || 0), cnt: Number(r.cnt || 0) }]));
    const dailySales: BusinessAnalytics['dailySales'] = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const yyyy = dt.getFullYear();
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const dd = String(dt.getDate()).padStart(2, '0');
      const iso = `${yyyy}-${mm}-${dd}`;
      const hit = dailyMap.get(iso);
      dailySales.push({
        date: iso,
        label: `${dd}/${mm}`,
        revenue: hit ? hit.rev : 0,
        orders: hit ? hit.cnt : 0,
      });
    }

    const pmRows = db
      .prepare(
        `SELECT payment_method, COALESCE(SUM(total), 0) AS rev, COUNT(*) AS cnt
         FROM orders
         WHERE estado_sunat NOT IN ('convertida', 'anulada')
         GROUP BY payment_method
         ORDER BY rev DESC`
      )
      .all() as Array<{ payment_method: string; rev: number; cnt: number }>;

    const receiptRows = db
      .prepare(
        `SELECT tipocomp, COALESCE(SUM(total), 0) AS rev, COUNT(*) AS cnt
         FROM orders
         WHERE estado_sunat NOT IN ('convertida', 'anulada')
         GROUP BY tipocomp
         ORDER BY rev DESC`
      )
      .all() as Array<{ tipocomp: string; rev: number; cnt: number }>;

    const statusRows = db
      .prepare(
        `SELECT status, COUNT(*) AS cnt
         FROM orders
         WHERE estado_sunat NOT IN ('convertida', 'anulada')
         GROUP BY status`
      )
      .all() as Array<{ status: string; cnt: number }>;

    const topProductRows = db
      .prepare(
        `SELECT
          oi.product_id,
          COALESCE(p.name, oi.name) AS name,
          COALESCE(p.sku, '-') AS sku,
          COALESCE(p.category, 'Otros') AS category,
          COALESCE(SUM(oi.quantity), 0) AS units_sold,
          COALESCE(SUM(oi.unit_price * oi.quantity), 0) AS revenue,
          COALESCE(p.stock, 0) AS current_stock
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE o.estado_sunat NOT IN ('convertida', 'anulada')
         GROUP BY oi.product_id
         ORDER BY revenue DESC, units_sold DESC
         LIMIT 6`
      )
      .all() as Array<{
      product_id: number;
      name: string;
      sku: string;
      category: string;
      units_sold: number;
      revenue: number;
      current_stock: number;
    }>;

    const invRow = db
      .prepare(
        `SELECT
          COUNT(*) AS total_products,
          SUM(CASE WHEN COALESCE(active, 1) = 1 THEN 1 ELSE 0 END) AS active_products,
          SUM(CASE WHEN COALESCE(active, 1) = 0 THEN 1 ELSE 0 END) AS suspended_products,
          COALESCE(SUM(stock), 0) AS total_units,
          COALESCE(SUM(CASE WHEN COALESCE(active, 1) = 1 THEN stock * price ELSE 0 END), 0) AS inv_value,
          SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END) AS out_of_stock,
          SUM(CASE WHEN stock > 0 AND stock <= 5 THEN 1 ELSE 0 END) AS low_stock,
          SUM(CASE WHEN stock > 5 THEN 1 ELSE 0 END) AS healthy_stock
         FROM products`
      )
      .get() as {
      total_products: number;
      active_products: number | null;
      suspended_products: number | null;
      total_units: number;
      inv_value: number;
      out_of_stock: number | null;
      low_stock: number | null;
      healthy_stock: number | null;
    };

    const catRows = db
      .prepare(
        `SELECT
          category,
          COUNT(*) AS products,
          COALESCE(SUM(stock), 0) AS units,
          COALESCE(SUM(stock * price), 0) AS value
         FROM products
         GROUP BY category
         ORDER BY value DESC, units DESC`
      )
      .all() as Array<{ category: string; products: number; units: number; value: number }>;

    const localRows = db
      .prepare(
        `SELECT
          l.id AS local_id,
          l.nombre,
          l.tipo,
          COALESCE(SUM(CASE WHEN km.tipo_movimiento = 'ENTRADA' THEN km.cantidad WHEN km.tipo_movimiento = 'SALIDA' THEN -km.cantidad ELSE 0 END), 0) AS net_units,
          COUNT(km.id) AS move_count
         FROM locales l
         LEFT JOIN kardex_movimientos km ON km.local_id = l.id
         WHERE l.estado = 1
         GROUP BY l.id
         ORDER BY l.id ASC`
      )
      .all() as Array<{ local_id: number; nombre: string; tipo: string; net_units: number; move_count: number }>;

    const totalKardexMoves = localRows.reduce((acc, r) => acc + Number(r.move_count || 0), 0);
    const totalProdUnits = Number(invRow.total_units || 0);

    const lowStockRows = db
      .prepare(
        `SELECT id, sku, name, category, stock, price, COALESCE(active, 1) AS active
         FROM products
         WHERE stock <= 5
         ORDER BY stock ASC, name ASC
         LIMIT 10`
      )
      .all() as Array<{
      id: number;
      sku: string;
      name: string;
      category: string;
      stock: number;
      price: number;
      active: number;
    }>;

    const comprasRow = db
      .prepare(
        `SELECT COALESCE(SUM(total), 0) AS total_30d, COUNT(*) AS cnt
         FROM compras
         WHERE date(created_at) >= date('now', 'localtime', '-29 days')`
      )
      .get() as { total_30d: number; cnt: number } | undefined;

    const ncRow = db
      .prepare(
        `SELECT COALESCE(SUM(total), 0) AS total_amt, COUNT(*) AS cnt
         FROM notas_credito`
      )
      .get() as { total_amt: number; cnt: number } | undefined;

    const creditRow = db
      .prepare(
        `SELECT COALESCE(SUM(saldo_pendiente), 0) AS saldo, COUNT(*) AS cnt
         FROM creditos
         WHERE estado = 'activo'`
      )
      .get() as { saldo: number; cnt: number } | undefined;

    return {
      generatedAt: new Date().toISOString(),
      sales: {
        totalRevenue: baseStats.totalRevenue,
        revenueToday: Number(periodRow.rev_today || 0),
        revenueLast7Days: Number(periodRow.rev_7d || 0),
        revenueLast30Days: Number(periodRow.rev_30d || 0),
        totalOrders: baseStats.totalOrders,
        activeShipments: baseStats.activeShipments,
        deliveredOrders: Number(periodRow.delivered_cnt || 0),
        averageTicket: baseStats.averageTicket,
        pendingProformas: baseStats.pendingProformas,
        emittedInvoices: baseStats.emittedInvoices,
        unverifiedPayments: Number(periodRow.unverified_payments || 0),
        activeCreditsBalance: Number(creditRow?.saldo || 0),
        activeCreditsCount: Number(creditRow?.cnt || 0),
        notasCreditoCount: Number(ncRow?.cnt || 0),
        notasCreditoTotal: Number(ncRow?.total_amt || 0),
        purchasesLast30Days: Number(comprasRow?.total_30d || 0),
        purchasesCount30Days: Number(comprasRow?.cnt || 0),
      },
      inventory: {
        totalProducts: Number(invRow.total_products || 0),
        activeProducts: Number(invRow.active_products || 0),
        suspendedProducts: Number(invRow.suspended_products || 0),
        totalStockUnits: Number(invRow.total_units || 0),
        inventoryValue: Number(invRow.inv_value || 0),
        outOfStockCount: Number(invRow.out_of_stock || 0),
        lowStockCount: Number(invRow.low_stock || 0),
        healthyStockCount: Number(invRow.healthy_stock || 0),
      },
      dailySales,
      salesByPaymentMethod: pmRows.map((r) => ({
        method: String(r.payment_method),
        revenue: Number(r.rev || 0),
        count: Number(r.cnt || 0),
      })),
      salesByReceiptType: receiptRows.map((r) => ({
        tipocomp: String(r.tipocomp),
        revenue: Number(r.rev || 0),
        count: Number(r.cnt || 0),
      })),
      ordersByStatus: statusRows.map((r) => ({
        status: String(r.status),
        count: Number(r.cnt || 0),
      })),
      topProducts: topProductRows.map((r) => ({
        productId: Number(r.product_id),
        name: String(r.name),
        sku: String(r.sku),
        category: String(r.category),
        unitsSold: Number(r.units_sold || 0),
        revenue: Number(r.revenue || 0),
        currentStock: Number(r.current_stock || 0),
      })),
      stockByCategory: catRows.map((r) => ({
        category: String(r.category),
        products: Number(r.products || 0),
        units: Number(r.units || 0),
        value: Number(r.value || 0),
      })),
      stockByLocal: localRows.map((r, idx) => ({
        localId: Number(r.local_id),
        nombre: String(r.nombre),
        tipo: String(r.tipo),
        units:
          totalKardexMoves > 0
            ? Math.max(0, Number(r.net_units || 0))
            : idx === 0
              ? totalProdUnits
              : 0,
      })),
      lowStockProducts: lowStockRows.map((r) => ({
        id: Number(r.id),
        sku: String(r.sku),
        name: String(r.name),
        category: String(r.category),
        stock: Number(r.stock || 0),
        price: Number(r.price || 0),
        active: Boolean(r.active),
      })),
    };
  },

  generateHostingerSqlDump(): string {
    const extPath = path.resolve(process.cwd(), 'hostinger_php_bridge', 'tienda_extension.sql');
    const extSql = fs.existsSync(extPath) ? fs.readFileSync(extPath, 'utf8') : '';

    const esc = (val: string | number | null | undefined): string => {
      if (val === null || val === undefined) return 'NULL';
      if (typeof val === 'number') return String(val);
      return `'${String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
    };

    const lines: string[] = [
      '-- ============================================================================',
      '-- SCRIPT DE INTEGRACION CON TU BASE DE DATOS SUNAT: u619026678_db_k7m2x9',
      `-- Generado: ${new Date().toISOString()}`,
      '-- ============================================================================',
      extSql,
      '',
      '-- Sincronización opcional de productos iniciales en tabla `producto` (solo si faltan)',
      'SET FOREIGN_KEY_CHECKS = 0;',
      '',
    ];

    const products = this.listProducts();
    for (const p of products) {
      const uCode = p.unitCode || 'NIU';
      const uPack = Math.max(1, p.unitsPerPack || 1);
      lines.push(
        `INSERT INTO \`producto\` (\`codigointerno\`, \`nombre\`, \`precio\`, \`tipo_precio\`, \`precio_incluye_igv\`, \`codigoafectacion\`, \`unidad\`, \`cantidad_presentacion\`, \`requiere_serie\`, \`stock_actual\`, \`descripcion\`, \`categoria\`, \`stock_minimo\`, \`imagen\`, \`estado\`) VALUES (${esc(p.sku)}, ${esc(p.name)}, ${p.price.toFixed(2)}, '01', 1, '10', ${esc(uCode)}, ${uPack}, 0, ${p.stock.toFixed(2)}, ${esc(p.description)}, ${esc(p.category)}, 2, ${esc(p.imageUrl)}, 1) ON DUPLICATE KEY UPDATE \`nombre\`=VALUES(\`nombre\`), \`precio\`=VALUES(\`precio\`), \`unidad\`=VALUES(\`unidad\`), \`cantidad_presentacion\`=VALUES(\`cantidad_presentacion\`), \`stock_actual\`=VALUES(\`stock_actual\`), \`imagen\`=VALUES(\`imagen\`);`
      );
    }

    lines.push('', 'SET FOREIGN_KEY_CHECKS = 1;', '');
    return lines.join('\n');
  },

  // ---------------------------------------------------------------------------
  // ERP Staff Modules (Parity with FE NEXTISI PHP ERP)
  // ---------------------------------------------------------------------------
  createStaffSale(input: {
    tipocomp: '10' | '01' | '03';
    docType: SunatDocType;
    docNumber: string;
    businessName: string;
    direccion: string;
    ubigeo?: string;
    telefono?: string;
    email?: string;
    localId: number;
    formaPago: 'Contado' | 'Credito';
    metodoPago: PaymentMethod;
    formasPago?: Array<{ metodo: PaymentMethod; monto: number; nroOperacion?: string }>;
    cuotas?: number;
    frecuencia?: 'semanal' | 'quincenal' | 'mensual';
    cuotaInicial?: number;
    items: Array<{
      productId: number;
      quantity: number;
      unitCode?: ProductUnitCode;
      unitFactor?: number;
      unitPrice?: number;
    }>;
  }): Order {
    const tx = db.transaction(() => {
      if (!input.items || input.items.length === 0) {
        throw new Error('Agrega al menos un producto al comprobante.');
      }
      const docNumber = input.docNumber.replace(/\s+/g, '').trim();
      const businessName = input.businessName.trim();
      if (input.tipocomp === '01' && (!/^(10|20)\d{9}$/.test(docNumber) || !businessName)) {
        throw new Error('Para Factura (01) ingresa RUC de 11 dígitos y Razón Social.');
      }
      if (input.tipocomp === '03' && docNumber.length < 8) {
        throw new Error('Para Boleta (03) ingresa un DNI o documento válido.');
      }

      let total = 0;
      const verifiedItems: Array<{
        productId: number;
        name: string;
        imageUrl: string;
        variant: string;
        unitCode: ProductUnitCode;
        unitFactor: number;
        baseQuantity: number;
        unitPrice: number;
        quantity: number;
      }> = [];

      for (const reqItem of input.items) {
        const prod = this.getProductById(reqItem.productId);
        if (!prod) throw new Error(`Producto #${reqItem.productId} no encontrado.`);
        const qty = Math.max(1, Math.floor(reqItem.quantity));
        const unitCode: ProductUnitCode =
          reqItem.unitCode && ['NIU', 'DEC', 'DZN', 'CEN', 'BX'].includes(reqItem.unitCode)
            ? reqItem.unitCode
            : prod.unitCode || 'NIU';
        const prodFactorBase = Math.max(1, prod.unitsPerPack || 1);
        const unitFactor =
          unitCode === 'BX'
            ? Math.max(1, Math.floor(Number(reqItem.unitFactor || (prod.unitCode === 'BX' ? prodFactorBase : 12))))
            : PRODUCT_UNITS_META[unitCode].defaultFactor;
        const baseQuantity = qty * unitFactor;
        if (prod.stock < baseQuantity) {
          throw new Error(
            `Stock insuficiente para ${prod.name}: requiere ${baseQuantity} unid. (${qty} x ${PRODUCT_UNITS_META[unitCode].label} x${unitFactor}), disponible ${prod.stock} unid.`
          );
        }
        const computedUnitPrice = Number(((prod.price / prodFactorBase) * unitFactor).toFixed(2));
        const unitPrice =
          reqItem.unitPrice && reqItem.unitPrice > 0 ? Number(reqItem.unitPrice) : computedUnitPrice;
        total += unitPrice * qty;
        const unitLabelText =
          unitFactor > 1
            ? `${PRODUCT_UNITS_META[unitCode].label} (x${unitFactor})`
            : PRODUCT_UNITS_META[unitCode].label;
        verifiedItems.push({
          productId: prod.id,
          name: prod.name,
          imageUrl: prod.imageUrl,
          variant: unitLabelText,
          unitCode,
          unitFactor,
          baseQuantity,
          unitPrice,
          quantity: qty,
        });
      }

      total = Number(total.toFixed(2));
      const opGravadas = Number((total / 1.18).toFixed(2));
      const igvAmount = Number((total - opGravadas).toFixed(2));
      const local = this.getLocalById(input.localId) || this.listLocales()[0];
      const allocated = allocateNextCorrelativo(input.tipocomp, null, undefined, local?.id ?? null);
      const emisor = this.getEmisor();
      const now = new Date();
      const fechaEmision = now.toISOString().slice(0, 10);
      const horaEmision = now.toISOString().slice(11, 19);

      const methodLabels: Record<PaymentMethod, string> = {
        contra_entrega: 'Efectivo',
        yape: 'Yape',
        plin: 'Plin',
        visa: 'Visa',
        credito: 'Tarjeta Crédito',
      };

      const splitPayments = (input.formasPago || [])
        .map((fp) => ({
          metodo: fp.metodo,
          monto: Number(Number(fp.monto || 0).toFixed(2)),
          nroOperacion: (fp.nroOperacion || '').trim(),
        }))
        .filter((fp) => fp.monto > 0);

      let cuotaInicial = 0;
      if (splitPayments.length > 0) {
        cuotaInicial = Number(
          splitPayments.reduce((acc, fp) => acc + fp.monto, 0).toFixed(2)
        );
        if (cuotaInicial - total > 0.01) {
          throw new Error(
            `La suma de los pagos (S/ ${cuotaInicial.toFixed(2)}) no puede superar el total (S/ ${total.toFixed(2)}).`
          );
        }
        cuotaInicial = Math.min(total, cuotaInicial);
      } else if (input.formaPago === 'Credito') {
        cuotaInicial = Math.min(total, Math.max(0, Number(input.cuotaInicial || 0)));
        if (cuotaInicial > 0) {
          splitPayments.push({ metodo: input.metodoPago, monto: cuotaInicial, nroOperacion: '' });
        }
      } else {
        cuotaInicial = total;
        splitPayments.push({ metodo: input.metodoPago, monto: total, nroOperacion: '' });
      }

      const balanceDue = Number(Math.max(0, total - cuotaInicial).toFixed(2));
      const primaryMethod: PaymentMethod = splitPayments[0]?.metodo || input.metodoPago;
      const effectiveFormaPago: 'Contado' | 'Credito' =
        balanceDue > 0 || input.formaPago === 'Credito' ? 'Credito' : 'Contado';

      const splitSummary =
        splitPayments.length > 0
          ? splitPayments
              .map(
                (fp) =>
                  `${methodLabels[fp.metodo]} S/ ${fp.monto.toFixed(2)}${fp.nroOperacion ? ` (${fp.nroOperacion})` : ''}`
              )
              .join(' + ')
          : 'Sin adelanto';
      const paymentDetailsText =
        balanceDue > 0
          ? `${splitSummary} · Saldo pendiente: S/ ${balanceDue.toFixed(2)}`
          : splitSummary;

      let xmlFilename = '';
      let xmlContent = '';
      if (input.tipocomp === '01' || input.tipocomp === '03') {
        const invoiceTipocomp: '01' | '03' = input.tipocomp;
        xmlFilename = `${emisor.ruc}-${invoiceTipocomp}-${allocated.serie}-${padCorrelativo(allocated.correlativo)}.XML`;
        const xmlItems: SunatVentaDetalleXmlItem[] = verifiedItems.map((it, idx) => {
          const valorUnit = Number((it.unitPrice / 1.18).toFixed(4));
          const importeTotal = Number((it.unitPrice * it.quantity).toFixed(2));
          const valorTotal = Number((importeTotal / 1.18).toFixed(2));
          const igv = Number((importeTotal - valorTotal).toFixed(2));
          return {
            item: idx + 1,
            codigo: `PROD-${String(it.productId).padStart(4, '0')}`,
            descripcion: `${it.name} (${it.variant})`,
            cantidad: it.quantity,
            unidad: it.unitCode,
            valorUnitario: valorUnit,
            precioUnitario: it.unitPrice,
            igv,
            valorTotal,
            porcentajeIgv: 18,
          };
        });
        xmlContent = buildInvoiceXml(
          emisor,
          {
            tipodoc: input.docType,
            nrodoc: docNumber || '00000000',
            razonSocial: businessName || 'CLIENTE VARIOS',
            direccion: input.direccion || 'Lima',
          },
          {
            tipocomp: invoiceTipocomp,
            serie: allocated.serie,
            correlativo: allocated.correlativo,
            fechaEmision,
            horaEmision,
            moneda: 'PEN',
            opGravadas,
            igv: igvAmount,
            total,
            formaPagoTipo: effectiveFormaPago,
            montoPendiente: balanceDue,
          },
          xmlItems
        );
      }

      const trackingCode = `${allocated.serie}-${padCorrelativo(allocated.correlativo)}`;

      const orderRes = db
        .prepare(
          `INSERT INTO orders (
            tracking_code, customer_name, customer_email, customer_phone,
            receipt_type, doc_type, doc_number, business_name,
            delivery_type, pickup_local_id, pickup_local_name,
            shipping_address, shipping_district, shipping_ubigeo, shipping_reference,
            payment_method, payment_details, subtotal, op_gravadas, igv_amount, shipping_cost, total,
            paid_upfront, balance_due, status, courier, estimated_delivery,
            tipocomp, serie, correlativo, estado_sunat, pago_verificado,
            xml_filename, xml_content
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'LOCAL', ?, ?, ?, 'Venta en tienda', ?, 'Emisión directa personal', ?, ?, ?, ?, ?, 0, ?, ?, ?, 'entregado', ?, 'Entregado en tienda', ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          trackingCode,
          businessName || 'Cliente Tienda',
          (input.email || '').trim(),
          (input.telefono || '').trim(),
          input.tipocomp === '01' ? '01' : '03',
          input.docType,
          docNumber,
          businessName || 'Cliente Tienda',
          local?.id || 1,
          local?.nombre || 'Tienda Principal',
          input.direccion || local?.direccion || 'Lima',
          (input.ubigeo || '').trim(),
          primaryMethod,
          paymentDetailsText,
          total,
          opGravadas,
          igvAmount,
          total,
          cuotaInicial,
          balanceDue,
          local?.nombre || 'Tienda Principal',
          input.tipocomp,
          allocated.serie,
          allocated.correlativo,
          (input.tipocomp === '01' || input.tipocomp === '03') ? 'aceptada' : 'pendiente',
          balanceDue <= 0 ? 1 : 0,
          xmlFilename,
          xmlContent
        );

      const orderId = Number(orderRes.lastInsertRowid);
      const insItem = db.prepare(
        `INSERT INTO order_items (order_id, product_id, name, image_url, variant, unit_code, unit_factor, base_quantity, unit_price, quantity)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const decStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
      const insKardex = db.prepare(
        `INSERT INTO kardex_movimientos (product_id, local_id, tipo_movimiento, origen, documento_ref, detalle, cantidad, costo_unitario, saldo_posterior)
         VALUES (?, ?, 'SALIDA', 'VENTA', ?, ?, ?, ?, ?)`
      );

      for (const vi of verifiedItems) {
        insItem.run(
          orderId,
          vi.productId,
          vi.name,
          vi.imageUrl,
          vi.variant,
          vi.unitCode,
          vi.unitFactor,
          vi.baseQuantity,
          vi.unitPrice,
          vi.quantity
        );
        decStock.run(vi.baseQuantity, vi.productId);
        const stRow = db.prepare('SELECT stock FROM products WHERE id = ?').get(vi.productId) as
          | { stock: number }
          | undefined;
        insKardex.run(
          vi.productId,
          local?.id || 1,
          trackingCode,
          `Venta mostrador ${trackingCode} · ${vi.quantity} x ${vi.variant} (${vi.baseQuantity} unid.)`,
          vi.baseQuantity,
          Number((vi.unitPrice / vi.unitFactor).toFixed(2)),
          Number(stRow?.stock || 0)
        );
      }

      db.prepare(
        `INSERT INTO tracking_events (order_id, status, title, location, description, courier, progress_percent)
         VALUES (?, 'entregado', ?, ?, ?, ?, 100)`
      ).run(
        orderId,
        `${input.tipocomp === '10' ? 'Proforma' : input.tipocomp === '01' ? 'Factura' : 'Boleta'} ${trackingCode} emitida`,
        local?.nombre || this.getEmisor().nombreComercial || this.getEmisor().razonSocial || 'Tienda',
        `Emitida por personal de tienda (${input.formaPago}).`,
        local?.nombre || this.getEmisor().nombreComercial || this.getEmisor().razonSocial || 'Tienda'
      );

      if (docNumber) {
        db.prepare(
          `INSERT INTO clientes (tipodoc, nrodoc, razon_social, direccion, ubigeo, telefono, email)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(nrodoc) DO UPDATE SET
             razon_social = COALESCE(NULLIF(excluded.razon_social, ''), clientes.razon_social),
             direccion = COALESCE(NULLIF(excluded.direccion, ''), clientes.direccion),
             ubigeo = COALESCE(NULLIF(excluded.ubigeo, ''), clientes.ubigeo)`
        ).run(
          input.docType,
          docNumber,
          businessName || 'Cliente Tienda',
          input.direccion || '',
          (input.ubigeo || '').trim(),
          (input.telefono || '').trim(),
          (input.email || '').trim()
        );
      }

      const insForma = db.prepare(
        `INSERT INTO venta_formas_pago (order_id, forma, monto, nro_operacion) VALUES (?, ?, ?, ?)`
      );
      const insPagoRec = db.prepare(
        `INSERT INTO pagos_recibidos (order_id, comprobante_ref, cliente_nombre, cliente_doc, monto, moneda, tipo, metodo_pago, comprobante_pago, observacion)
         VALUES (?, ?, ?, ?, ?, 'PEN', ?, ?, ?, ?)`
      );
      for (const fp of splitPayments) {
        insForma.run(orderId, fp.metodo, fp.monto, fp.nroOperacion);
        insPagoRec.run(
          orderId,
          trackingCode,
          businessName || 'Cliente Tienda',
          docNumber,
          fp.monto,
          balanceDue > 0 ? (input.formaPago === 'Credito' ? 'CREDITO_INICIAL' : 'ADELANTO') : 'CONTADO',
          methodLabels[fp.metodo],
          fp.nroOperacion || trackingCode,
          `Emisión directa ${trackingCode}`
        );
      }

      if (input.formaPago === 'Credito' && balanceDue > 0) {
        const numCuotas = Math.max(1, Math.floor(input.cuotas || 1));
        const freq = input.frecuencia || 'mensual';
        const credRes = db
          .prepare(
            `INSERT INTO creditos (order_id, comprobante_ref, cliente_nombre, cliente_doc, fecha_credito, monto_total, cuota_inicial, saldo_pendiente, moneda, frecuencia, num_cuotas, estado)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PEN', ?, ?, 'activo')`
          )
          .run(
            orderId,
            trackingCode,
            businessName || 'Cliente Tienda',
            docNumber,
            fechaEmision,
            total,
            cuotaInicial,
            balanceDue,
            freq,
            numCuotas
          );
        const credId = Number(credRes.lastInsertRowid);
        const baseCuota = Number((balanceDue / numCuotas).toFixed(2));
        const insCuota = db.prepare(
          `INSERT INTO cuota_credito (credito_id, numero, fecha_vencimiento, monto, saldo_restante, estado)
           VALUES (?, ?, ?, ?, ?, 'pendiente')`
        );
        for (let i = 1; i <= numCuotas; i++) {
          const d = new Date(now);
          if (freq === 'semanal') d.setDate(d.getDate() + 7 * i);
          else if (freq === 'quincenal') d.setDate(d.getDate() + 15 * i);
          else d.setMonth(d.getMonth() + i);
          const monto =
            i === numCuotas
              ? Number((balanceDue - baseCuota * (numCuotas - 1)).toFixed(2))
              : baseCuota;
          insCuota.run(credId, i, d.toISOString().slice(0, 10), monto, monto);
        }
      }

      return orderId;
    });

    const id = tx();
    return this.getOrderById(id)!;
  },

  findClienteByDoc(tipodoc: string, nrodoc: string): ClienteErp | null {
    const clean = nrodoc.trim();
    const row = db
      .prepare('SELECT * FROM clientes WHERE nrodoc = ? AND tipodoc = ? LIMIT 1')
      .get(clean, tipodoc) as Record<string, unknown> | undefined;
    const fallback =
      row ||
      (db.prepare('SELECT * FROM clientes WHERE nrodoc = ? LIMIT 1').get(clean) as
        | Record<string, unknown>
        | undefined);
    if (!fallback) return null;
    return {
      id: Number(fallback.id),
      tipodoc: String(fallback.tipodoc) as SunatDocType,
      nrodoc: String(fallback.nrodoc),
      razonSocial: String(fallback.razon_social),
      direccion: String(fallback.direccion || ''),
      ubigeo: String(fallback.ubigeo || ''),
      telefono: String(fallback.telefono || ''),
      email: String(fallback.email || ''),
      createdAt: String(fallback.created_at),
    };
  },

  listClientes(q?: string): ClienteErp[] {
    const query = (q || '').trim();
    const rows = query
      ? (db
          .prepare(
            'SELECT * FROM clientes WHERE nrodoc LIKE ? OR razon_social LIKE ? ORDER BY id DESC LIMIT 100'
          )
          .all(`%${query}%`, `%${query}%`) as Record<string, unknown>[])
      : (db.prepare('SELECT * FROM clientes ORDER BY id DESC LIMIT 100').all() as Record<
          string,
          unknown
        >[]);
    return rows.map((r) => ({
      id: Number(r.id),
      tipodoc: String(r.tipodoc) as SunatDocType,
      nrodoc: String(r.nrodoc),
      razonSocial: String(r.razon_social),
      direccion: String(r.direccion || ''),
      ubigeo: String(r.ubigeo || ''),
      telefono: String(r.telefono || ''),
      email: String(r.email || ''),
      createdAt: String(r.created_at),
    }));
  },

  upsertCliente(input: {
    id?: number;
    tipodoc: SunatDocType;
    nrodoc: string;
    razonSocial: string;
    direccion?: string;
    ubigeo?: string;
    telefono?: string;
    email?: string;
  }): ClienteErp {
    const nrodoc = input.nrodoc.trim();
    const razonSocial = input.razonSocial.trim();
    if (!nrodoc || !razonSocial) {
      throw new Error('Documento y Razón Social / Nombre son obligatorios.');
    }
    if (input.id) {
      db.prepare(
        `UPDATE clientes SET tipodoc = ?, nrodoc = ?, razon_social = ?, direccion = ?, ubigeo = ?, telefono = ?, email = ?
         WHERE id = ?`
      ).run(
        input.tipodoc,
        nrodoc,
        razonSocial,
        (input.direccion || '').trim(),
        (input.ubigeo || '').trim(),
        (input.telefono || '').trim(),
        (input.email || '').trim(),
        input.id
      );
      return this.findClienteByDoc(input.tipodoc, nrodoc)!;
    }
    db.prepare(
      `INSERT INTO clientes (tipodoc, nrodoc, razon_social, direccion, ubigeo, telefono, email)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(nrodoc) DO UPDATE SET
         tipodoc = excluded.tipodoc,
         razon_social = excluded.razon_social,
         direccion = excluded.direccion,
         ubigeo = excluded.ubigeo,
         telefono = excluded.telefono,
         email = excluded.email`
    ).run(
      input.tipodoc,
      nrodoc,
      razonSocial,
      (input.direccion || '').trim(),
      (input.ubigeo || '').trim(),
      (input.telefono || '').trim(),
      (input.email || '').trim()
    );
    return this.findClienteByDoc(input.tipodoc, nrodoc)!;
  },

  deleteCliente(id: number): boolean {
    return db.prepare('DELETE FROM clientes WHERE id = ?').run(id).changes > 0;
  },

  listProveedores(): ProveedorErp[] {
    const rows = db.prepare('SELECT * FROM proveedores ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map((r) => ({
      id: Number(r.id),
      tipodoc: String(r.tipodoc || '6'),
      ruc: String(r.ruc),
      razonSocial: String(r.razon_social),
      direccion: String(r.direccion || ''),
      telefono: String(r.telefono || ''),
      email: String(r.email || ''),
      createdAt: String(r.created_at),
    }));
  },

  upsertProveedor(input: {
    ruc: string;
    razonSocial: string;
    direccion?: string;
    telefono?: string;
    email?: string;
  }): ProveedorErp {
    const ruc = input.ruc.trim();
    const razonSocial = input.razonSocial.trim();
    if (!/^\d{8,11}$/.test(ruc) || !razonSocial) {
      throw new Error('RUC/Doc válido y Razón Social del proveedor son obligatorios.');
    }
    db.prepare(
      `INSERT INTO proveedores (tipodoc, ruc, razon_social, direccion, telefono, email)
       VALUES ('6', ?, ?, ?, ?, ?)
       ON CONFLICT(ruc) DO UPDATE SET
         razon_social = excluded.razon_social,
         direccion = excluded.direccion,
         telefono = excluded.telefono,
         email = excluded.email`
    ).run(
      ruc,
      razonSocial,
      (input.direccion || '').trim(),
      (input.telefono || '').trim(),
      (input.email || '').trim()
    );
    return this.listProveedores().find((p) => p.ruc === ruc)!;
  },

  deleteProveedor(id: number): boolean {
    return db.prepare('DELETE FROM proveedores WHERE id = ?').run(id).changes > 0;
  },

  listTransportistas(): TransportistaErp[] {
    const rows = db.prepare('SELECT * FROM transportistas ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map((r) => ({
      id: Number(r.id),
      ruc: String(r.ruc),
      razonSocial: String(r.razon_social),
      registroMtc: String(r.registro_mtc || ''),
      telefono: String(r.telefono || ''),
      createdAt: String(r.created_at),
    }));
  },

  upsertTransportista(input: {
    ruc: string;
    razonSocial: string;
    registroMtc?: string;
    telefono?: string;
  }): TransportistaErp {
    const ruc = input.ruc.trim();
    const razonSocial = input.razonSocial.trim();
    if (!/^(10|20)\d{9}$/.test(ruc) || !razonSocial) {
      throw new Error('RUC de 11 dígitos y Razón Social son obligatorios.');
    }
    db.prepare(
      `INSERT INTO transportistas (ruc, razon_social, registro_mtc, telefono)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(ruc) DO UPDATE SET
         razon_social = excluded.razon_social,
         registro_mtc = excluded.registro_mtc,
         telefono = excluded.telefono`
    ).run(ruc, razonSocial, (input.registroMtc || '').trim(), (input.telefono || '').trim());
    return this.listTransportistas().find((t) => t.ruc === ruc)!;
  },

  deleteTransportista(id: number): boolean {
    return db.prepare('DELETE FROM transportistas WHERE id = ?').run(id).changes > 0;
  },

  listConductores(): ConductorErp[] {
    const rows = db.prepare('SELECT * FROM conductores ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map((r) => ({
      id: Number(r.id),
      tipoDoc: String(r.tipo_doc || '1'),
      nroDoc: String(r.nro_doc),
      nombre: String(r.nombre),
      licencia: String(r.licencia),
      placa: String(r.placa || ''),
    }));
  },

  upsertConductor(input: {
    nroDoc: string;
    nombre: string;
    licencia: string;
    placa?: string;
  }): ConductorErp {
    const nroDoc = input.nroDoc.trim();
    const nombre = input.nombre.trim();
    const licencia = input.licencia.trim();
    if (!nroDoc || !nombre || !licencia) {
      throw new Error('Documento, nombre y licencia del conductor son obligatorios.');
    }
    db.prepare(
      `INSERT INTO conductores (tipo_doc, nro_doc, nombre, licencia, placa)
       VALUES ('1', ?, ?, ?, ?)
       ON CONFLICT(nro_doc) DO UPDATE SET
         nombre = excluded.nombre,
         licencia = excluded.licencia,
         placa = excluded.placa`
    ).run(nroDoc, nombre, licencia, (input.placa || '').trim().toUpperCase());
    return this.listConductores().find((c) => c.nroDoc === nroDoc)!;
  },

  deleteConductor(id: number): boolean {
    return db.prepare('DELETE FROM conductores WHERE id = ?').run(id).changes > 0;
  },

  createLocal(input: {
    nombre: string;
    tipo: 'ALMACEN' | 'TIENDA';
    direccion: string;
    telefono?: string;
    numeroSerie?: number;
  }): StoreLocal {
    const nombre = input.nombre.trim().slice(0, 120);
    const direccion = input.direccion.trim().slice(0, 220);
    const telefono = (input.telefono || '').trim().slice(0, 40);
    if (!nombre || !direccion) throw new Error('Nombre y dirección del local son obligatorios.');

    const rawSerie = Number(input.numeroSerie);
    if (!Number.isInteger(rawSerie) || rawSerie < 1 || rawSerie > 99) {
      throw new Error('El número de serie debe ser un número entero entre 1 y 99.');
    }

    const tx = db.transaction(() => {
      const dupName = db
        .prepare('SELECT id FROM locales WHERE LOWER(nombre) = LOWER(?) AND estado = 1')
        .get(nombre) as { id: number } | undefined;
      if (dupName) {
        throw new Error(`Ya existe un local activo con el nombre "${nombre}".`);
      }
      const dupSerie = db
        .prepare('SELECT nombre FROM locales WHERE numero_serie = ? AND estado = 1')
        .get(rawSerie) as { nombre: string } | undefined;
      if (dupSerie) {
        throw new Error(
          `El número de serie ${rawSerie} ya está asignado al local "${dupSerie.nombre}". Elige otro número.`
        );
      }

      const res = db
        .prepare(
          `INSERT INTO locales (nombre, tipo, direccion, telefono, numero_serie, estado)
           VALUES (?, ?, ?, ?, ?, 1)`
        )
        .run(nombre, input.tipo, direccion, telefono, rawSerie);
      const newId = Number(res.lastInsertRowid);
      syncLocalSunatSeries(newId, rawSerie);
      return newId;
    });

    const newId = tx();
    return this.getLocalById(newId)!;
  },

  updateLocal(
    id: number,
    input: {
      nombre: string;
      tipo: 'ALMACEN' | 'TIENDA';
      direccion: string;
      telefono?: string;
      numeroSerie: number;
    }
  ): StoreLocal {
    const nombre = input.nombre.trim().slice(0, 120);
    const direccion = input.direccion.trim().slice(0, 220);
    const telefono = (input.telefono || '').trim().slice(0, 40);
    if (!nombre || !direccion) throw new Error('Nombre y dirección del local son obligatorios.');

    const rawSerie = Number(input.numeroSerie);
    if (!Number.isInteger(rawSerie) || rawSerie < 1 || rawSerie > 99) {
      throw new Error('El número de serie debe ser un número entero entre 1 y 99.');
    }

    const tx = db.transaction(() => {
      const existing = db
        .prepare('SELECT id FROM locales WHERE id = ? AND estado = 1')
        .get(id) as { id: number } | undefined;
      if (!existing) {
        throw new Error('Local no encontrado.');
      }
      const dupName = db
        .prepare('SELECT id FROM locales WHERE LOWER(nombre) = LOWER(?) AND id != ? AND estado = 1')
        .get(nombre, id) as { id: number } | undefined;
      if (dupName) {
        throw new Error(`Ya existe otro local activo con el nombre "${nombre}".`);
      }
      const dupSerie = db
        .prepare('SELECT nombre FROM locales WHERE numero_serie = ? AND id != ? AND estado = 1')
        .get(rawSerie, id) as { nombre: string } | undefined;
      if (dupSerie) {
        throw new Error(
          `El número de serie ${rawSerie} ya está asignado al local "${dupSerie.nombre}". Elige otro número.`
        );
      }

      db.prepare(
        `UPDATE locales
         SET nombre = ?, tipo = ?, direccion = ?, telefono = ?, numero_serie = ?
         WHERE id = ?`
      ).run(nombre, input.tipo, direccion, telefono, rawSerie, id);

      syncLocalSunatSeries(id, rawSerie);
    });

    tx();
    return this.getLocalById(id)!;
  },

  deleteLocal(id: number): boolean {
    if (id <= 2) throw new Error('Los locales principales base no se pueden eliminar.');
    const tx = db.transaction(() => {
      const changes = db.prepare('UPDATE locales SET estado = 0 WHERE id = ?').run(id).changes;
      if (changes > 0) {
        db.prepare('DELETE FROM sunat_series WHERE local_id = ?').run(id);
      }
      return changes > 0;
    });
    return tx();
  },

  listCompras(): CompraErp[] {
    const rows = db.prepare('SELECT * FROM compras ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    const locales = this.listLocales();
    const localMap = new Map(locales.map((l) => [l.id, l.nombre]));
    return rows.map((r) => {
      const compraId = Number(r.id);
      const detRows = db
        .prepare('SELECT * FROM compra_detalle WHERE compra_id = ? ORDER BY id ASC')
        .all(compraId) as Record<string, unknown>[];
      const items: CompraDetalleItem[] = detRows.map((d) => ({
        id: Number(d.id),
        productId: Number(d.product_id),
        productName: String(d.product_name),
        sku: String(d.sku),
        cantidad: Number(d.cantidad),
        precioConIgv: Number(d.precio_con_igv),
        precioSinIgv: Number(d.precio_sin_igv),
        igv: Number(d.igv),
        total: Number(d.total),
      }));
      return {
        id: compraId,
        tipoDocumento: String(r.tipo_documento),
        serie: String(r.serie || ''),
        numero: String(r.numero || ''),
        fechaEmision: String(r.fecha_emision),
        proveedorId: r.proveedor_id != null ? Number(r.proveedor_id) : null,
        proveedorNombre: String(r.proveedor_nombre),
        proveedorDoc: String(r.proveedor_doc || ''),
        localId: Number(r.local_id || 1),
        localNombre: localMap.get(Number(r.local_id || 1)) || 'Almacén Central',
        moneda: String(r.moneda || 'PEN'),
        totalGravadas: Number(r.total_gravadas),
        igv: Number(r.igv),
        total: Number(r.total),
        observaciones: String(r.observaciones || ''),
        items,
        createdAt: String(r.created_at),
      };
    });
  },

  createCompra(input: {
    tipoDocumento: string;
    serie: string;
    numero: string;
    fechaEmision: string;
    proveedorId: number | null;
    localId: number;
    observaciones?: string;
    items: Array<{ productId: number; cantidad: number; precioConIgv: number }>;
  }): CompraErp {
    const tx = db.transaction(() => {
      if (!input.items || input.items.length === 0) {
        throw new Error('Agrega al menos un producto a la compra.');
      }
      const prov = input.proveedorId
        ? this.listProveedores().find((p) => p.id === input.proveedorId)
        : null;
      const provNombre = prov?.razonSocial || 'PROVEEDOR GENERAL / STOCK INICIAL';
      const provDoc = prov?.ruc || '';

      let total = 0;
      const detList: Array<{
        productId: number;
        productName: string;
        sku: string;
        cantidad: number;
        precioConIgv: number;
        precioSinIgv: number;
        igv: number;
        total: number;
      }> = [];

      for (const it of input.items) {
        const prod = this.getProductById(it.productId);
        if (!prod) throw new Error(`Producto #${it.productId} no existe.`);
        const qty = Math.max(1, Number(it.cantidad));
        const pCon = Math.max(0.01, Number(it.precioConIgv));
        const itemTotal = Number((qty * pCon).toFixed(2));
        const pSin = Number((pCon / 1.18).toFixed(4));
        const itemVal = Number((itemTotal / 1.18).toFixed(2));
        const itemIgv = Number((itemTotal - itemVal).toFixed(2));
        total += itemTotal;
        detList.push({
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          cantidad: qty,
          precioConIgv: pCon,
          precioSinIgv: pSin,
          igv: itemIgv,
          total: itemTotal,
        });
      }

      total = Number(total.toFixed(2));
      const totalGravadas = Number((total / 1.18).toFixed(2));
      const igvTotal = Number((total - totalGravadas).toFixed(2));

      const res = db
        .prepare(
          `INSERT INTO compras (tipo_documento, serie, numero, fecha_emision, proveedor_id, proveedor_nombre, proveedor_doc, local_id, moneda, total_gravadas, igv, total, observaciones)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PEN', ?, ?, ?, ?)`
        )
        .run(
          input.tipoDocumento,
          input.serie.trim().toUpperCase(),
          input.numero.trim(),
          input.fechaEmision || new Date().toISOString().slice(0, 10),
          prov?.id ?? null,
          provNombre,
          provDoc,
          input.localId || 1,
          totalGravadas,
          igvTotal,
          total,
          (input.observaciones || '').trim()
        );

      const compraId = Number(res.lastInsertRowid);
      const insDet = db.prepare(
        `INSERT INTO compra_detalle (compra_id, product_id, product_name, sku, cantidad, precio_con_igv, precio_sin_igv, igv, total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const incStock = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
      const insKardex = db.prepare(
        `INSERT INTO kardex_movimientos (product_id, local_id, tipo_movimiento, origen, documento_ref, detalle, cantidad, costo_unitario, saldo_posterior)
         VALUES (?, ?, 'ENTRADA', 'COMPRA', ?, ?, ?, ?, ?)`
      );

      const docRef = `${input.tipoDocumento} ${input.serie}-${input.numero}`.trim();
      for (const d of detList) {
        insDet.run(
          compraId,
          d.productId,
          d.productName,
          d.sku,
          d.cantidad,
          d.precioConIgv,
          d.precioSinIgv,
          d.igv,
          d.total
        );
        incStock.run(d.cantidad, d.productId);
        const stRow = db.prepare('SELECT stock FROM products WHERE id = ?').get(d.productId) as
          | { stock: number }
          | undefined;
        insKardex.run(
          d.productId,
          input.localId || 1,
          docRef,
          `Compra a ${provNombre}`,
          d.cantidad,
          d.precioConIgv,
          Number(stRow?.stock || 0)
        );
      }

      return compraId;
    });

    const id = tx();
    return this.listCompras().find((c) => c.id === id)!;
  },

  listKardex(productId?: number): KardexMovimiento[] {
    const sql = productId
      ? `SELECT k.*, p.sku, p.name as product_name, COALESCE(l.nombre, 'Almacén Central') as local_nombre
         FROM kardex_movimientos k
         JOIN products p ON p.id = k.product_id
         LEFT JOIN locales l ON l.id = k.local_id
         WHERE k.product_id = ?
         ORDER BY k.id DESC LIMIT 200`
      : `SELECT k.*, p.sku, p.name as product_name, COALESCE(l.nombre, 'Almacén Central') as local_nombre
         FROM kardex_movimientos k
         JOIN products p ON p.id = k.product_id
         LEFT JOIN locales l ON l.id = k.local_id
         ORDER BY k.id DESC LIMIT 200`;
    const rows = (productId ? db.prepare(sql).all(productId) : db.prepare(sql).all()) as Record<
      string,
      unknown
    >[];
    return rows.map((r) => ({
      id: Number(r.id),
      productId: Number(r.product_id),
      sku: String(r.sku),
      productName: String(r.product_name),
      localId: Number(r.local_id || 1),
      localNombre: String(r.local_nombre),
      fecha: String(r.fecha),
      tipoMovimiento: String(r.tipo_movimiento) as 'ENTRADA' | 'SALIDA',
      origen: String(r.origen) as KardexMovimiento['origen'],
      documentoRef: String(r.documento_ref),
      detalle: String(r.detalle || ''),
      cantidad: Number(r.cantidad),
      costoUnitario: Number(r.costo_unitario),
      saldoPosterior: Number(r.saldo_posterior),
    }));
  },

  listPagosRecibidos(): PagoRecibido[] {
    const rows = db.prepare('SELECT * FROM pagos_recibidos ORDER BY id DESC LIMIT 200').all() as Record<
      string,
      unknown
    >[];
    return rows.map((r) => ({
      id: Number(r.id),
      orderId: r.order_id != null ? Number(r.order_id) : null,
      comprobanteRef: String(r.comprobante_ref || ''),
      fechaPago: String(r.fecha_pago),
      clienteNombre: String(r.cliente_nombre),
      clienteDoc: String(r.cliente_doc || ''),
      monto: Number(r.monto),
      moneda: String(r.moneda || 'PEN'),
      tipo: String(r.tipo || 'CONTADO') as PagoRecibido['tipo'],
      metodoPago: String(r.metodo_pago || 'Efectivo'),
      comprobantePago: String(r.comprobante_pago || ''),
      observacion: String(r.observacion || ''),
      creditoId: r.credito_id != null ? Number(r.credito_id) : null,
      cuotaId: r.cuota_id != null ? Number(r.cuota_id) : null,
      estado: String(r.estado || 'registrado') as 'registrado' | 'anulado',
    }));
  },

  createPagoRecibido(input: {
    orderId: number;
    monto: number;
    metodoPago: string;
    comprobantePago?: string;
    observacion?: string;
  }): PagoRecibido {
    const tx = db.transaction(() => {
      const order = this.getOrderById(input.orderId);
      if (!order) throw new Error('Venta o pedido no encontrado.');
      const monto = Number(input.monto);
      if (!Number.isFinite(monto) || monto <= 0) throw new Error('Ingresa un monto válido.');

      const newPaid = Number((order.paidUpfront + monto).toFixed(2));
      const newBalance = Number(Math.max(0, order.total - newPaid).toFixed(2));
      db.prepare(
        `UPDATE orders SET paid_upfront = ?, balance_due = ?, pago_verificado = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(newPaid, newBalance, newBalance <= 0.01 ? 1 : order.pagoVerificado ? 1 : 0, order.id);

      const res = db
        .prepare(
          `INSERT INTO pagos_recibidos (order_id, comprobante_ref, cliente_nombre, cliente_doc, monto, moneda, tipo, metodo_pago, comprobante_pago, observacion)
           VALUES (?, ?, ?, ?, ?, 'PEN', 'CONTADO', ?, ?, ?)`
        )
        .run(
          order.id,
          `${order.serie}-${padCorrelativo(order.correlativo)}`,
          order.businessName || order.customerName,
          order.docNumber,
          monto,
          input.metodoPago || 'Efectivo',
          (input.comprobantePago || '').trim(),
          (input.observacion || '').trim() || `Cobro registrado para ${order.trackingCode}`
        );
      return Number(res.lastInsertRowid);
    });
    const id = tx();
    return this.listPagosRecibidos().find((p) => p.id === id)!;
  },

  listCreditos(): CreditoErp[] {
    const rows = db.prepare('SELECT * FROM creditos ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map((r) => {
      const creditoId = Number(r.id);
      const qRows = db
        .prepare('SELECT * FROM cuota_credito WHERE credito_id = ? ORDER BY numero ASC')
        .all(creditoId) as Record<string, unknown>[];
      const cuotas: CuotaCreditoErp[] = qRows.map((q) => ({
        id: Number(q.id),
        creditoId,
        numero: Number(q.numero),
        fechaVencimiento: String(q.fecha_vencimiento),
        monto: Number(q.monto),
        saldoRestante: Number(q.saldo_restante),
        estado: String(q.estado) as CuotaCreditoErp['estado'],
      }));
      return {
        id: creditoId,
        orderId: Number(r.order_id),
        comprobanteRef: String(r.comprobante_ref),
        clienteNombre: String(r.cliente_nombre),
        clienteDoc: String(r.cliente_doc || ''),
        fechaCredito: String(r.fecha_credito),
        montoTotal: Number(r.monto_total),
        cuotaInicial: Number(r.cuota_inicial),
        saldoPendiente: Number(r.saldo_pendiente),
        moneda: String(r.moneda || 'PEN'),
        frecuencia: String(r.frecuencia) as CreditoErp['frecuencia'],
        numCuotas: Number(r.num_cuotas),
        estado: String(r.estado) as CreditoErp['estado'],
        cuotas,
      };
    });
  },

  createCredito(input: {
    orderId: number;
    cuotaInicial: number;
    numCuotas: number;
    frecuencia: 'semanal' | 'quincenal' | 'mensual';
  }): CreditoErp {
    const tx = db.transaction(() => {
      const order = this.getOrderById(input.orderId);
      if (!order) throw new Error('Pedido o comprobante no encontrado.');
      const cuotaInicial = Math.max(0, Number(input.cuotaInicial || 0));
      if (cuotaInicial >= order.total) {
        throw new Error('La cuota inicial debe ser menor al total del comprobante.');
      }
      const numCuotas = Math.max(1, Math.min(36, Math.floor(input.numCuotas || 1)));
      const saldoPendiente = Number((order.total - cuotaInicial).toFixed(2));
      const now = new Date();
      const compRef = `${order.serie}-${padCorrelativo(order.correlativo)}`;

      const credRes = db
        .prepare(
          `INSERT INTO creditos (order_id, comprobante_ref, cliente_nombre, cliente_doc, fecha_credito, monto_total, cuota_inicial, saldo_pendiente, moneda, frecuencia, num_cuotas, estado)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PEN', ?, ?, 'activo')`
        )
        .run(
          order.id,
          compRef,
          order.businessName || order.customerName,
          order.docNumber,
          now.toISOString().slice(0, 10),
          order.total,
          cuotaInicial,
          saldoPendiente,
          input.frecuencia,
          numCuotas
        );
      const credId = Number(credRes.lastInsertRowid);
      const baseCuota = Number((saldoPendiente / numCuotas).toFixed(2));
      const insCuota = db.prepare(
        `INSERT INTO cuota_credito (credito_id, numero, fecha_vencimiento, monto, saldo_restante, estado)
         VALUES (?, ?, ?, ?, ?, 'pendiente')`
      );
      for (let i = 1; i <= numCuotas; i++) {
        const d = new Date(now);
        if (input.frecuencia === 'semanal') d.setDate(d.getDate() + 7 * i);
        else if (input.frecuencia === 'quincenal') d.setDate(d.getDate() + 15 * i);
        else d.setMonth(d.getMonth() + i);
        const monto =
          i === numCuotas
            ? Number((saldoPendiente - baseCuota * (numCuotas - 1)).toFixed(2))
            : baseCuota;
        insCuota.run(credId, i, d.toISOString().slice(0, 10), monto, monto);
      }

      if (cuotaInicial > 0) {
        db.prepare(
          `INSERT INTO pagos_recibidos (order_id, comprobante_ref, cliente_nombre, cliente_doc, monto, moneda, tipo, metodo_pago, comprobante_pago, observacion, credito_id)
           VALUES (?, ?, ?, ?, ?, 'PEN', 'CREDITO_INICIAL', 'Efectivo', ?, 'Cuota inicial de crédito', ?)`
        ).run(
          order.id,
          compRef,
          order.businessName || order.customerName,
          order.docNumber,
          cuotaInicial,
          compRef,
          credId
        );
      }
      return credId;
    });
    const id = tx();
    return this.listCreditos().find((c) => c.id === id)!;
  },

  payCuotaCredito(
    creditoId: number,
    cuotaId: number,
    montoPago: number,
    metodoPago: string
  ): CreditoErp {
    const tx = db.transaction(() => {
      const cred = db.prepare('SELECT * FROM creditos WHERE id = ?').get(creditoId) as
        | Record<string, unknown>
        | undefined;
      if (!cred) throw new Error('Crédito no encontrado.');
      const cuota = db
        .prepare('SELECT * FROM cuota_credito WHERE id = ? AND credito_id = ?')
        .get(cuotaId, creditoId) as Record<string, unknown> | undefined;
      if (!cuota) throw new Error('Cuota no encontrada.');
      const saldoCuota = Number(cuota.saldo_restante);
      const pago = Math.min(saldoCuota, Math.max(0.01, Number(montoPago)));
      const nuevoSaldoCuota = Number((saldoCuota - pago).toFixed(2));
      const estadoCuota = nuevoSaldoCuota <= 0.01 ? 'pagada' : 'amortizada';

      db.prepare('UPDATE cuota_credito SET saldo_restante = ?, estado = ? WHERE id = ?').run(
        nuevoSaldoCuota <= 0.01 ? 0 : nuevoSaldoCuota,
        estadoCuota,
        cuotaId
      );

      const sumRow = db
        .prepare(
          "SELECT COALESCE(SUM(saldo_restante), 0) as s FROM cuota_credito WHERE credito_id = ? AND estado != 'anulada'"
        )
        .get(creditoId) as { s: number };
      const nuevoSaldoCred = Number(sumRow.s.toFixed(2));
      const estadoCred = nuevoSaldoCred <= 0.01 ? 'pagado' : 'activo';
      db.prepare('UPDATE creditos SET saldo_pendiente = ?, estado = ? WHERE id = ?').run(
        nuevoSaldoCred <= 0.01 ? 0 : nuevoSaldoCred,
        estadoCred,
        creditoId
      );

      db.prepare(
        `INSERT INTO pagos_recibidos (order_id, comprobante_ref, cliente_nombre, cliente_doc, monto, moneda, tipo, metodo_pago, comprobante_pago, observacion, credito_id, cuota_id)
         VALUES (?, ?, ?, ?, ?, 'PEN', 'CUOTA_CREDITO', ?, ?, ?, ?, ?)`
      ).run(
        Number(cred.order_id),
        String(cred.comprobante_ref),
        String(cred.cliente_nombre),
        String(cred.cliente_doc || ''),
        pago,
        metodoPago || 'Efectivo',
        `Cuota #${cuota.numero}`,
        `Pago de cuota #${cuota.numero} - ${cred.comprobante_ref}`,
        creditoId,
        cuotaId
      );
    });
    tx();
    return this.listCreditos().find((c) => c.id === creditoId)!;
  },

  listTraslados(): TrasladoErp[] {
    const rows = db.prepare('SELECT * FROM traslados ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];
    const locales = this.listLocales();
    const localMap = new Map(locales.map((l) => [l.id, l.nombre]));
    return rows.map((r) => {
      const id = Number(r.id);
      const items = (
        db
          .prepare('SELECT * FROM traslado_detalle WHERE traslado_id = ? ORDER BY id ASC')
          .all(id) as Record<string, unknown>[]
      ).map((d) => ({
        id: Number(d.id),
        productId: Number(d.product_id),
        productName: String(d.product_name),
        sku: String(d.sku),
        cantidad: Number(d.cantidad),
      }));
      return {
        id,
        fecha: String(r.fecha),
        origenLocalId: Number(r.origen_local_id),
        origenNombre: localMap.get(Number(r.origen_local_id)) || `Local #${r.origen_local_id}`,
        destinoLocalId: Number(r.destino_local_id),
        destinoNombre: localMap.get(Number(r.destino_local_id)) || `Local #${r.destino_local_id}`,
        usuarioNombre: String(r.usuario_nombre || 'Administrador'),
        observaciones: String(r.observaciones || ''),
        estado: String(r.estado || 'ACTIVO') as 'ACTIVO' | 'ANULADO',
        items,
        createdAt: String(r.created_at),
      };
    });
  },

  createTraslado(input: {
    fecha: string;
    origenLocalId: number;
    destinoLocalId: number;
    observaciones?: string;
    items: Array<{ productId: number; cantidad: number }>;
  }): TrasladoErp {
    const tx = db.transaction(() => {
      if (input.origenLocalId === input.destinoLocalId) {
        throw new Error('El local de origen y destino deben ser diferentes.');
      }
      if (!input.items || input.items.length === 0) {
        throw new Error('Agrega al menos un producto para trasladar.');
      }
      const res = db
        .prepare(
          `INSERT INTO traslados (fecha, origen_local_id, destino_local_id, usuario_nombre, observaciones, estado)
           VALUES (?, ?, ?, 'Administrador', ?, 'ACTIVO')`
        )
        .run(
          input.fecha || new Date().toISOString().slice(0, 10),
          input.origenLocalId,
          input.destinoLocalId,
          (input.observaciones || '').trim()
        );
      const trId = Number(res.lastInsertRowid);
      const trCode = `TR-${String(trId).padStart(6, '0')}`;
      const insDet = db.prepare(
        'INSERT INTO traslado_detalle (traslado_id, product_id, product_name, sku, cantidad) VALUES (?, ?, ?, ?, ?)'
      );
      const insKardex = db.prepare(
        `INSERT INTO kardex_movimientos (product_id, local_id, tipo_movimiento, origen, documento_ref, detalle, cantidad, costo_unitario, saldo_posterior)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const it of input.items) {
        const prod = this.getProductById(it.productId);
        if (!prod) throw new Error(`Producto #${it.productId} no encontrado.`);
        const qty = Math.max(1, Number(it.cantidad));
        insDet.run(trId, prod.id, prod.name, prod.sku, qty);
        insKardex.run(
          prod.id,
          input.origenLocalId,
          'SALIDA',
          'TRASLADO_SALIDA',
          trCode,
          `Traslado hacia local #${input.destinoLocalId}`,
          qty,
          prod.price,
          prod.stock
        );
        insKardex.run(
          prod.id,
          input.destinoLocalId,
          'ENTRADA',
          'TRASLADO_INGRESO',
          trCode,
          `Ingreso desde local #${input.origenLocalId}`,
          qty,
          prod.price,
          prod.stock
        );
      }
      return trId;
    });
    const id = tx();
    return this.listTraslados().find((t) => t.id === id)!;
  },

  anularTraslado(id: number): TrasladoErp | null {
    db.prepare("UPDATE traslados SET estado = 'ANULADO' WHERE id = ?").run(id);
    return this.listTraslados().find((t) => t.id === id) || null;
  },

  listUsuariosErp(options?: { includeSuperadmin?: boolean }): UsuarioErp[] {
    const includeSuperadmin = options?.includeSuperadmin !== false;
    const rows = (
      includeSuperadmin
        ? db.prepare('SELECT * FROM usuarios_erp ORDER BY id ASC').all()
        : db.prepare("SELECT * FROM usuarios_erp WHERE rol != 'superadmin' ORDER BY id ASC").all()
    ) as Record<string, unknown>[];
    const locales = this.listLocales();
    const localMap = new Map(locales.map((l) => [l.id, l.nombre]));
    return rows.map((r) => {
      const rawRol = String(r.rol || 'vendedor');
      const rol: UserRole =
        rawRol === 'superadmin' || rawRol === 'admin' || rawRol === 'vendedor'
          ? rawRol
          : 'vendedor';
      const localId = Number(r.local_id || 1);
      return {
        id: Number(r.id),
        nombre: String(r.nombre),
        usuario: String(r.usuario),
        email: String(r.email || ''),
        rol,
        localId,
        localNombre:
          rol === 'superadmin'
            ? 'Todos los locales'
            : localMap.get(localId) || 'Local Principal',
        activo: Boolean(r.activo),
        createdAt: String(r.created_at),
      };
    });
  },

  getUsuarioAuthByUsername(usuario: string): {
    id: number;
    nombre: string;
    usuario: string;
    rol: UserRole;
    localId: number;
    activo: boolean;
    passwordHash: string;
  } | null {
    const normalized = usuario.trim().toLowerCase();
    if (!normalized) return null;
    const row = db
      .prepare(
        'SELECT id, nombre, usuario, rol, local_id, activo, password_hash FROM usuarios_erp WHERE usuario = ?'
      )
      .get(normalized) as Record<string, unknown> | undefined;
    if (!row) return null;
    const rawRol = String(row.rol || 'vendedor');
    const rol: UserRole =
      rawRol === 'superadmin' || rawRol === 'admin' || rawRol === 'vendedor'
        ? rawRol
        : 'vendedor';
    return {
      id: Number(row.id),
      nombre: String(row.nombre),
      usuario: String(row.usuario),
      rol,
      localId: Number(row.local_id || 1),
      activo: Boolean(row.activo),
      passwordHash: String(row.password_hash || ''),
    };
  },

  getUsuarioErpById(id: number): UsuarioErp | null {
    return this.listUsuariosErp({ includeSuperadmin: true }).find((u) => u.id === id) || null;
  },

  createUsuarioErp(input: {
    nombre: string;
    usuario: string;
    email?: string;
    rol: UserRole;
    localId: number;
    passwordHash?: string;
  }): UsuarioErp {
    const nombre = input.nombre.trim();
    const usuario = input.usuario.trim().toLowerCase();
    if (!nombre || !usuario) throw new Error('Nombre y usuario son obligatorios.');
    if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) {
      throw new Error('El usuario debe tener entre 3 y 40 caracteres (letras, números, punto, guión).');
    }
    const existing = db.prepare('SELECT id FROM usuarios_erp WHERE usuario = ?').get(usuario);
    if (existing) {
      throw new Error(`El usuario "@${usuario}" ya existe. Elige otro nombre de usuario.`);
    }
    const locales = this.listLocales();
    const validLocalId = locales.some((l) => l.id === Number(input.localId))
      ? Number(input.localId)
      : locales[0]?.id || 1;
    const res = db
      .prepare(
        `INSERT INTO usuarios_erp (nombre, usuario, email, rol, local_id, activo, password_hash)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      )
      .run(
        nombre,
        usuario,
        (input.email || '').trim(),
        input.rol,
        validLocalId,
        input.passwordHash || ''
      );
    const id = Number(res.lastInsertRowid);
    return this.getUsuarioErpById(id)!;
  },

  updateUsuarioErp(
    id: number,
    input: {
      nombre: string;
      usuario: string;
      email?: string;
      rol: UserRole;
      localId: number;
      activo?: boolean;
      passwordHash?: string;
    }
  ): UsuarioErp {
    const current = this.getUsuarioErpById(id);
    if (!current) {
      throw new Error('Usuario no encontrado.');
    }
    const nombre = input.nombre.trim();
    const usuario = input.usuario.trim().toLowerCase();
    if (!nombre || !usuario) throw new Error('Nombre y usuario son obligatorios.');
    if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) {
      throw new Error('El usuario debe tener entre 3 y 40 caracteres (letras, números, punto, guión).');
    }
    const duplicate = db
      .prepare('SELECT id FROM usuarios_erp WHERE usuario = ? AND id != ?')
      .get(usuario, id);
    if (duplicate) {
      throw new Error(`El usuario "@${usuario}" ya está registrado en otra cuenta.`);
    }
    const locales = this.listLocales();
    const validLocalId = locales.some((l) => l.id === Number(input.localId))
      ? Number(input.localId)
      : current.localId || locales[0]?.id || 1;
    const nextActivo = input.activo !== undefined ? (input.activo ? 1 : 0) : current.activo ? 1 : 0;

    if (input.passwordHash && input.passwordHash.length > 0) {
      db.prepare(
        `UPDATE usuarios_erp
         SET nombre = ?, usuario = ?, email = ?, rol = ?, local_id = ?, activo = ?, password_hash = ?
         WHERE id = ?`
      ).run(
        nombre,
        usuario,
        (input.email || '').trim(),
        input.rol,
        validLocalId,
        nextActivo,
        input.passwordHash,
        id
      );
    } else {
      db.prepare(
        `UPDATE usuarios_erp
         SET nombre = ?, usuario = ?, email = ?, rol = ?, local_id = ?, activo = ?
         WHERE id = ?`
      ).run(
        nombre,
        usuario,
        (input.email || '').trim(),
        input.rol,
        validLocalId,
        nextActivo,
        id
      );
    }
    return this.getUsuarioErpById(id)!;
  },

  updateUsuarioPassword(id: number, passwordHash: string): UsuarioErp | null {
    db.prepare('UPDATE usuarios_erp SET password_hash = ? WHERE id = ?').run(passwordHash, id);
    return this.getUsuarioErpById(id);
  },

  toggleUsuarioErp(id: number, activo: boolean): UsuarioErp | null {
    db.prepare('UPDATE usuarios_erp SET activo = ? WHERE id = ?').run(activo ? 1 : 0, id);
    return this.getUsuarioErpById(id);
  },

  listReclamaciones(): Reclamacion[] {
    const rows = db
      .prepare('SELECT * FROM reclamaciones ORDER BY id DESC LIMIT 200')
      .all() as Record<string, unknown>[];
    return rows.map(mapReclamacionRow);
  },

  createReclamacion(input: {
    tipoDoc: SunatDocType;
    nroDoc: string;
    nombreCompleto: string;
    domicilio: string;
    telefono: string;
    email: string;
    esMenor?: boolean;
    apoderado?: string;
    bienTipo: ReclamacionBien;
    montoReclamado: number;
    nroPedido?: string;
    descripcionBien: string;
    tipo: ReclamacionTipo;
    detalle: string;
    pedidoConsumidor: string;
  }): Reclamacion {
    const nroDoc = input.nroDoc.replace(/\s+/g, '').trim();
    const nombreCompleto = input.nombreCompleto.trim();
    const domicilio = input.domicilio.trim();
    const telefono = input.telefono.trim();
    const email = input.email.trim();
    const descripcionBien = input.descripcionBien.trim();
    const detalle = input.detalle.trim();
    const pedidoConsumidor = input.pedidoConsumidor.trim();

    if (!nroDoc || !nombreCompleto || !domicilio || !telefono || !email) {
      throw new Error('Completa todos los datos de identificación del consumidor.');
    }
    if (!descripcionBien || !detalle || !pedidoConsumidor) {
      throw new Error('Completa la descripción del bien, el detalle y tu pedido concreto.');
    }

    const tx = db.transaction(() => {
      const year = new Date().getFullYear();
      const countRow = db
        .prepare('SELECT COUNT(*) as c FROM reclamaciones WHERE codigo LIKE ?')
        .get(`LR-${year}-%`) as { c: number };
      const nextNum = Number(countRow?.c || 0) + 1;
      const codigo = `LR-${year}-${String(nextNum).padStart(5, '0')}`;

      const res = db
        .prepare(
          `INSERT INTO reclamaciones (
            codigo, tipo_doc, nro_doc, nombre_completo, domicilio, telefono, email,
            es_menor, apoderado, bien_tipo, monto_reclamado, nro_pedido, descripcion_bien,
            tipo, detalle, pedido_consumidor, estado
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDIENTE')`
        )
        .run(
          codigo,
          input.tipoDoc,
          nroDoc,
          nombreCompleto,
          domicilio,
          telefono,
          email,
          input.esMenor ? 1 : 0,
          (input.apoderado || '').trim(),
          input.bienTipo,
          Math.max(0, Number.isFinite(input.montoReclamado) ? Number(input.montoReclamado.toFixed(2)) : 0),
          (input.nroPedido || '').trim(),
          descripcionBien,
          input.tipo,
          detalle,
          pedidoConsumidor
        );

      const id = Number(res.lastInsertRowid);
      const row = db.prepare('SELECT * FROM reclamaciones WHERE id = ?').get(id) as Record<
        string,
        unknown
      >;
      return mapReclamacionRow(row);
    });

    return tx();
  },

  updateReclamacionEstado(
    id: number,
    estado: ReclamacionEstado,
    respuestaProveedor: string
  ): Reclamacion | null {
    const existing = db.prepare('SELECT id FROM reclamaciones WHERE id = ?').get(id);
    if (!existing) return null;
    const fechaResp = estado === 'ATENDIDO' ? new Date().toISOString() : null;
    db.prepare(
      `UPDATE reclamaciones
       SET estado = ?, respuesta_proveedor = ?, fecha_respuesta = COALESCE(?, fecha_respuesta)
       WHERE id = ?`
    ).run(estado, respuestaProveedor.trim(), fechaResp, id);
    const row = db.prepare('SELECT * FROM reclamaciones WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    return mapReclamacionRow(row);
  },

  // ---------------------------------------------------------------------------
  // Apertura y Cierre de Caja (Ingresos, Egresos, Categorías, Pedidos Atendidos)
  // ---------------------------------------------------------------------------
  listCajaCategorias(tipo?: CajaMovimientoTipo): CajaCategoria[] {
    const rows = tipo
      ? (db
          .prepare('SELECT id, tipo, nombre FROM caja_categorias WHERE tipo = ? ORDER BY nombre ASC')
          .all(tipo) as Array<Record<string, unknown>>)
      : (db
          .prepare('SELECT id, tipo, nombre FROM caja_categorias ORDER BY tipo ASC, nombre ASC')
          .all() as Array<Record<string, unknown>>);
    return rows.map((r) => ({
      id: Number(r.id),
      tipo: String(r.tipo) === 'INGRESO' ? 'INGRESO' : 'EGRESO',
      nombre: String(r.nombre || ''),
    }));
  },

  createCajaCategoria(tipo: CajaMovimientoTipo, nombreRaw: string): CajaCategoria {
    const cleanTipo: CajaMovimientoTipo = tipo === 'INGRESO' ? 'INGRESO' : 'EGRESO';
    const nombre = nombreRaw.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (nombre.length < 2) {
      throw new Error('Ingresa un nombre válido para el nuevo tipo (mínimo 2 caracteres).');
    }
    const existing = db
      .prepare('SELECT id, tipo, nombre FROM caja_categorias WHERE tipo = ? AND LOWER(nombre) = LOWER(?)')
      .get(cleanTipo, nombre) as Record<string, unknown> | undefined;
    if (existing) {
      return {
        id: Number(existing.id),
        tipo: cleanTipo,
        nombre: String(existing.nombre),
      };
    }
    const res = db
      .prepare('INSERT INTO caja_categorias (tipo, nombre) VALUES (?, ?)')
      .run(cleanTipo, nombre);
    return {
      id: Number(res.lastInsertRowid),
      tipo: cleanTipo,
      nombre,
    };
  },

  getCajaPedidosAtendidos(
    localId: number,
    fechaApertura: string,
    fechaCierre: string | null
  ): CajaPedidoIngreso[] {
    const nowRow = db.prepare("SELECT datetime('now') as now").get() as { now: string } | undefined;
    const endBound = fechaCierre || nowRow?.now || new Date().toISOString().replace('T', ' ').slice(0, 19);
    const minLocalRow = db.prepare('SELECT COALESCE(MIN(id), 1) as min_id FROM locales').get() as {
      min_id: number;
    };
    const isPrimaryLocal = Number(localId) === Number(minLocalRow?.min_id || 1);

    const rows = db
      .prepare(
        `SELECT id, tracking_code, serie, correlativo, customer_name, payment_method, status,
                pago_verificado, total, paid_upfront, created_at
         FROM orders
         WHERE estado_sunat NOT IN ('anulada', 'convertida', 'rechazada')
           AND (
             pago_verificado = 1
             OR paid_upfront > 0
             OR tipocomp IN ('01', '03')
             OR status IN ('preparando', 'en_transito', 'en_reparto', 'entregado')
           )
           AND datetime(created_at) >= datetime(?)
           AND datetime(created_at) <= datetime(?)
           AND (
             pickup_local_id = ?
             OR (? = 1 AND pickup_local_id IS NULL)
           )
         ORDER BY id DESC`
      )
      .all(fechaApertura, String(endBound), localId, isPrimaryLocal ? 1 : 0) as Array<
      Record<string, unknown>
    >;

    return rows.map((r) => {
      const total = Number(Number(r.total || 0).toFixed(2));
      const paidUpfront = Number(Number(r.paid_upfront || 0).toFixed(2));
      const pagoVerificado = Number(r.pago_verificado || 0) === 1;
      const status = String(r.status || 'confirmado') as OrderStatus;
      const montoCaja =
        pagoVerificado || status === 'entregado'
          ? total
          : paidUpfront > 0
            ? paidUpfront
            : total;
      return {
        id: Number(r.id),
        trackingCode: String(r.tracking_code || ''),
        serie: String(r.serie || ''),
        correlativo: Number(r.correlativo || 0),
        customerName: String(r.customer_name || ''),
        paymentMethod: String(r.payment_method || 'contra_entrega'),
        status,
        pagoVerificado,
        total,
        montoCaja: Number(montoCaja.toFixed(2)),
        createdAt: String(r.created_at || ''),
      };
    });
  },

  listCajaSesiones(options?: { localIds?: number[] }): CajaSesion[] {
    const rows = db
      .prepare(
        `SELECT cs.*, COALESCE(l.nombre, 'Sede Principal') as local_nombre
         FROM caja_sesiones cs
         LEFT JOIN locales l ON l.id = cs.local_id
         ORDER BY CASE WHEN cs.estado = 'ABIERTA' THEN 0 ELSE 1 END, cs.id DESC
         LIMIT 100`
      )
      .all() as Array<Record<string, unknown>>;

    const allowedSet =
      options?.localIds && options.localIds.length > 0 ? new Set(options.localIds) : null;

    const result: CajaSesion[] = [];
    for (const r of rows) {
      const localId = Number(r.local_id || 1);
      if (allowedSet && !allowedSet.has(localId)) continue;
      const id = Number(r.id);
      const estado = String(r.estado || 'ABIERTA') === 'CERRADA' ? 'CERRADA' : 'ABIERTA';
      const montoInicial = Number(Number(r.monto_inicial || 0).toFixed(2));

      if (estado === 'ABIERTA') {
        const pedidos = this.getCajaPedidosAtendidos(localId, String(r.fecha_apertura), null);
        const totalIngresosPedidos = Number(
          pedidos.reduce((acc, p) => acc + p.montoCaja, 0).toFixed(2)
        );
        const movSums = db
          .prepare(
            `SELECT tipo, COALESCE(SUM(monto), 0) as total
             FROM caja_movimientos
             WHERE caja_id = ?
             GROUP BY tipo`
          )
          .all(id) as Array<{ tipo: string; total: number }>;
        let totalIngresosManuales = 0;
        let totalEgresos = 0;
        for (const ms of movSums) {
          if (ms.tipo === 'INGRESO') totalIngresosManuales = Number(Number(ms.total || 0).toFixed(2));
          if (ms.tipo === 'EGRESO') totalEgresos = Number(Number(ms.total || 0).toFixed(2));
        }
        const montoEsperado = Number(
          (montoInicial + totalIngresosPedidos + totalIngresosManuales - totalEgresos).toFixed(2)
        );
        result.push({
          id,
          codigo: String(r.codigo || ''),
          localId,
          localNombre: String(r.local_nombre || 'Sede Principal'),
          usuarioApertura: String(r.usuario_apertura || ''),
          usuarioCierre: String(r.usuario_cierre || ''),
          fechaApertura: String(r.fecha_apertura || ''),
          fechaCierre: null,
          montoInicial,
          totalIngresosPedidos,
          cantidadPedidosAtendidos: pedidos.length,
          totalIngresosManuales,
          totalEgresos,
          montoEsperado,
          montoCierreReal: null,
          diferencia: 0,
          estado: 'ABIERTA',
          observacionesApertura: String(r.observaciones_apertura || ''),
          observacionesCierre: String(r.observaciones_cierre || ''),
          createdAt: String(r.created_at || ''),
        });
      } else {
        result.push({
          id,
          codigo: String(r.codigo || ''),
          localId,
          localNombre: String(r.local_nombre || 'Sede Principal'),
          usuarioApertura: String(r.usuario_apertura || ''),
          usuarioCierre: String(r.usuario_cierre || ''),
          fechaApertura: String(r.fecha_apertura || ''),
          fechaCierre: r.fecha_cierre ? String(r.fecha_cierre) : null,
          montoInicial,
          totalIngresosPedidos: Number(Number(r.total_ingresos_pedidos || 0).toFixed(2)),
          cantidadPedidosAtendidos: Number(r.cantidad_pedidos_atendidos || 0),
          totalIngresosManuales: Number(Number(r.total_ingresos_manuales || 0).toFixed(2)),
          totalEgresos: Number(Number(r.total_egresos || 0).toFixed(2)),
          montoEsperado: Number(Number(r.monto_esperado || 0).toFixed(2)),
          montoCierreReal: r.monto_cierre_real != null ? Number(Number(r.monto_cierre_real).toFixed(2)) : null,
          diferencia: Number(Number(r.diferencia || 0).toFixed(2)),
          estado: 'CERRADA',
          observacionesApertura: String(r.observaciones_apertura || ''),
          observacionesCierre: String(r.observaciones_cierre || ''),
          createdAt: String(r.created_at || ''),
        });
      }
    }
    return result;
  },

  getCajaSesionDetalle(id: number): CajaSesionDetalle | null {
    const r = db
      .prepare(
        `SELECT cs.*, COALESCE(l.nombre, 'Sede Principal') as local_nombre
         FROM caja_sesiones cs
         LEFT JOIN locales l ON l.id = cs.local_id
         WHERE cs.id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;
    if (!r) return null;

    const localId = Number(r.local_id || 1);
    const estado = String(r.estado || 'ABIERTA') === 'CERRADA' ? 'CERRADA' : 'ABIERTA';
    const fechaApertura = String(r.fecha_apertura || '');
    const fechaCierre = r.fecha_cierre ? String(r.fecha_cierre) : null;
    const montoInicial = Number(Number(r.monto_inicial || 0).toFixed(2));

    const pedidosAtendidos = this.getCajaPedidosAtendidos(localId, fechaApertura, fechaCierre);

    const movRows = db
      .prepare(
        `SELECT * FROM caja_movimientos WHERE caja_id = ? ORDER BY id DESC`
      )
      .all(id) as Array<Record<string, unknown>>;

    const movimientos: CajaMovimiento[] = movRows.map((m) => ({
      id: Number(m.id),
      cajaId: Number(m.caja_id),
      tipo: String(m.tipo) === 'INGRESO' ? 'INGRESO' : 'EGRESO',
      categoriaId: m.categoria_id != null ? Number(m.categoria_id) : null,
      categoriaNombre: String(m.categoria_nombre || ''),
      concepto: String(m.concepto || ''),
      metodoPago: (String(m.metodo_pago || 'efectivo') as CajaMetodoPago),
      monto: Number(Number(m.monto || 0).toFixed(2)),
      comprobanteRef: String(m.comprobante_ref || ''),
      adjuntoUrl: String(m.adjunto_url || ''),
      adjuntoNombre: String(m.adjunto_nombre || ''),
      adjuntoTipo: (String(m.adjunto_tipo || '') as CajaAdjuntoTipo),
      usuarioRegistro: String(m.usuario_registro || ''),
      createdAt: String(m.created_at || ''),
    }));

    const liveIngresosPedidos = Number(
      pedidosAtendidos.reduce((acc, p) => acc + p.montoCaja, 0).toFixed(2)
    );
    const liveIngresosManuales = Number(
      movimientos
        .filter((m) => m.tipo === 'INGRESO')
        .reduce((acc, m) => acc + m.monto, 0)
        .toFixed(2)
    );
    const liveEgresos = Number(
      movimientos
        .filter((m) => m.tipo === 'EGRESO')
        .reduce((acc, m) => acc + m.monto, 0)
        .toFixed(2)
    );

    const totalIngresosPedidos =
      estado === 'ABIERTA'
        ? liveIngresosPedidos
        : Number(Number(r.total_ingresos_pedidos || liveIngresosPedidos).toFixed(2));
    const totalIngresosManuales =
      estado === 'ABIERTA'
        ? liveIngresosManuales
        : Number(Number(r.total_ingresos_manuales || liveIngresosManuales).toFixed(2));
    const totalEgresos =
      estado === 'ABIERTA'
        ? liveEgresos
        : Number(Number(r.total_egresos || liveEgresos).toFixed(2));
    const montoEsperado =
      estado === 'ABIERTA'
        ? Number((montoInicial + totalIngresosPedidos + totalIngresosManuales - totalEgresos).toFixed(2))
        : Number(Number(r.monto_esperado || 0).toFixed(2));
    const montoCierreReal =
      r.monto_cierre_real != null ? Number(Number(r.monto_cierre_real).toFixed(2)) : null;
    const diferencia =
      estado === 'CERRADA' ? Number(Number(r.diferencia || 0).toFixed(2)) : 0;

    const mapOrderPaymentToCajaMetodo = (pm: string): CajaMetodoPago => {
      const low = pm.toLowerCase();
      if (low === 'yape') return 'yape';
      if (low === 'plin') return 'plin';
      if (low === 'visa' || low === 'credito') return 'visa';
      if (low === 'contra_entrega' || low === 'efectivo') return 'efectivo';
      if (low === 'transferencia') return 'transferencia';
      return 'otro';
    };

    const metodosOrder: CajaMetodoPago[] = ['efectivo', 'yape', 'plin', 'visa', 'transferencia', 'otro'];
    const resumenMap = new Map<CajaMetodoPago, CajaMetodoResumen>();
    for (const m of metodosOrder) {
      resumenMap.set(m, {
        metodo: m,
        label: CAJA_METODO_PAGO_LABELS[m],
        ingresosPedidos: 0,
        ingresosManuales: 0,
        egresos: 0,
        neto: 0,
      });
    }
    for (const p of pedidosAtendidos) {
      const key = mapOrderPaymentToCajaMetodo(p.paymentMethod);
      const entry = resumenMap.get(key)!;
      entry.ingresosPedidos = Number((entry.ingresosPedidos + p.montoCaja).toFixed(2));
    }
    for (const mov of movimientos) {
      const key = resumenMap.has(mov.metodoPago) ? mov.metodoPago : 'otro';
      const entry = resumenMap.get(key)!;
      if (mov.tipo === 'INGRESO') {
        entry.ingresosManuales = Number((entry.ingresosManuales + mov.monto).toFixed(2));
      } else {
        entry.egresos = Number((entry.egresos + mov.monto).toFixed(2));
      }
    }
    const resumenMetodos = metodosOrder
      .map((m) => {
        const e = resumenMap.get(m)!;
        e.neto = Number((e.ingresosPedidos + e.ingresosManuales - e.egresos).toFixed(2));
        return e;
      })
      .filter((e) => e.metodo === 'efectivo' || e.ingresosPedidos > 0 || e.ingresosManuales > 0 || e.egresos > 0);

    return {
      id,
      codigo: String(r.codigo || ''),
      localId,
      localNombre: String(r.local_nombre || 'Sede Principal'),
      usuarioApertura: String(r.usuario_apertura || ''),
      usuarioCierre: String(r.usuario_cierre || ''),
      fechaApertura,
      fechaCierre,
      montoInicial,
      totalIngresosPedidos,
      cantidadPedidosAtendidos:
        estado === 'ABIERTA'
          ? pedidosAtendidos.length
          : Number(r.cantidad_pedidos_atendidos || pedidosAtendidos.length),
      totalIngresosManuales,
      totalEgresos,
      montoEsperado,
      montoCierreReal,
      diferencia,
      estado,
      observacionesApertura: String(r.observaciones_apertura || ''),
      observacionesCierre: String(r.observaciones_cierre || ''),
      createdAt: String(r.created_at || ''),
      movimientos,
      pedidosAtendidos,
      resumenMetodos,
    };
  },

  openCajaSesion(input: {
    localId: number;
    montoInicial: number;
    usuarioApertura: string;
    observacionesApertura?: string;
  }): CajaSesionDetalle {
    const localId = Number(input.localId || 1);
    const local = db.prepare('SELECT id FROM locales WHERE id = ?').get(localId);
    if (!local) {
      throw new Error('Local no encontrado.');
    }
    const montoInicial = Number(input.montoInicial);
    if (!Number.isFinite(montoInicial) || montoInicial < 0) {
      throw new Error('El monto inicial de apertura debe ser un número mayor o igual a 0.');
    }

    const tx = db.transaction(() => {
      const openRow = db
        .prepare("SELECT id, codigo FROM caja_sesiones WHERE local_id = ? AND estado = 'ABIERTA'")
        .get(localId) as { id: number; codigo: string } | undefined;
      if (openRow) {
        throw new Error(
          `Este local ya tiene una caja abierta (${openRow.codigo}). Ciérrala antes de abrir un nuevo turno.`
        );
      }

      const year = new Date().getFullYear();
      const countRow = db
        .prepare('SELECT COUNT(*) as c FROM caja_sesiones WHERE codigo LIKE ?')
        .get(`CAJ-${year}-%`) as { c: number };
      const nextNum = Number(countRow?.c || 0) + 1;
      const codigo = `CAJ-${year}-${String(nextNum).padStart(5, '0')}`;
      const cleanMonto = Number(montoInicial.toFixed(2));

      const res = db
        .prepare(
          `INSERT INTO caja_sesiones (
            codigo, local_id, usuario_apertura, monto_inicial, monto_esperado,
            estado, observaciones_apertura
          ) VALUES (?, ?, ?, ?, ?, 'ABIERTA', ?)`
        )
        .run(
          codigo,
          localId,
          (input.usuarioApertura || 'Administrador').trim().slice(0, 80),
          cleanMonto,
          cleanMonto,
          (input.observacionesApertura || '').trim().slice(0, 400)
        );
      return Number(res.lastInsertRowid);
    });

    const newId = tx();
    return this.getCajaSesionDetalle(newId)!;
  },

  addCajaMovimiento(input: {
    cajaId: number;
    tipo: CajaMovimientoTipo;
    categoriaId?: number | null;
    categoriaNombre?: string;
    concepto: string;
    metodoPago: CajaMetodoPago;
    monto: number;
    comprobanteRef?: string;
    adjuntoUrl?: string;
    adjuntoNombre?: string;
    adjuntoTipo?: CajaAdjuntoTipo;
    usuarioRegistro: string;
  }): { movimiento: CajaMovimiento; sesion: CajaSesionDetalle } {
    const tipo: CajaMovimientoTipo = input.tipo === 'INGRESO' ? 'INGRESO' : 'EGRESO';
    const concepto = (input.concepto || '').trim().slice(0, 240);
    if (concepto.length < 2) {
      throw new Error('Describe brevemente el concepto del movimiento.');
    }
    const monto = Number(input.monto);
    if (!Number.isFinite(monto) || monto <= 0) {
      throw new Error('El monto del movimiento debe ser mayor a S/ 0.00.');
    }
    const validMetodos: CajaMetodoPago[] = ['efectivo', 'yape', 'plin', 'visa', 'transferencia', 'otro'];
    const metodoPago: CajaMetodoPago = validMetodos.includes(input.metodoPago)
      ? input.metodoPago
      : 'efectivo';

    const rawAdjUrl = (input.adjuntoUrl || '').trim();
    const safeAdjUrl = rawAdjUrl.startsWith('/uploads/caja_') ? rawAdjUrl.slice(0, 260) : '';
    const safeAdjNombre = safeAdjUrl ? (input.adjuntoNombre || 'adjunto').trim().slice(0, 140) : '';
    const safeAdjTipo: CajaAdjuntoTipo = safeAdjUrl
      ? input.adjuntoTipo === 'pdf'
        ? 'pdf'
        : 'image'
      : '';

    const tx = db.transaction(() => {
      const sesionRow = db
        .prepare('SELECT id, estado FROM caja_sesiones WHERE id = ?')
        .get(input.cajaId) as { id: number; estado: string } | undefined;
      if (!sesionRow) {
        throw new Error('Sesión de caja no encontrada.');
      }
      if (sesionRow.estado !== 'ABIERTA') {
        throw new Error('No se pueden registrar movimientos en una caja cerrada.');
      }

      let resolvedCatId: number | null = null;
      let resolvedCatName = '';
      if (input.categoriaNombre && input.categoriaNombre.trim().length >= 2) {
        const createdOrFound = this.createCajaCategoria(tipo, input.categoriaNombre);
        resolvedCatId = createdOrFound.id;
        resolvedCatName = createdOrFound.nombre;
      } else if (input.categoriaId) {
        const catRow = db
          .prepare('SELECT id, nombre FROM caja_categorias WHERE id = ? AND tipo = ?')
          .get(Number(input.categoriaId), tipo) as { id: number; nombre: string } | undefined;
        if (!catRow) {
          throw new Error('La categoría seleccionada no es válida para este tipo de movimiento.');
        }
        resolvedCatId = Number(catRow.id);
        resolvedCatName = String(catRow.nombre);
      } else {
        throw new Error('Selecciona o crea un tipo de movimiento.');
      }

      const res = db
        .prepare(
          `INSERT INTO caja_movimientos (
            caja_id, tipo, categoria_id, categoria_nombre, concepto, metodo_pago,
            monto, comprobante_ref, adjunto_url, adjunto_nombre, adjunto_tipo, usuario_registro
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.cajaId,
          tipo,
          resolvedCatId,
          resolvedCatName,
          concepto,
          metodoPago,
          Number(monto.toFixed(2)),
          (input.comprobanteRef || '').trim().slice(0, 80),
          safeAdjUrl,
          safeAdjNombre,
          safeAdjTipo,
          (input.usuarioRegistro || 'Administrador').trim().slice(0, 80)
        );
      return Number(res.lastInsertRowid);
    });

    const movId = tx();
    const sesion = this.getCajaSesionDetalle(input.cajaId)!;
    const movimiento = sesion.movimientos.find((m) => m.id === movId)!;
    return { movimiento, sesion };
  },

  getCajaMovimientoById(movId: number): { id: number; cajaId: number; localId: number; estadoCaja: string; adjuntoUrl: string } | null {
    const row = db
      .prepare(
        `SELECT m.id, m.caja_id, m.adjunto_url, cs.local_id, cs.estado
         FROM caja_movimientos m
         JOIN caja_sesiones cs ON cs.id = m.caja_id
         WHERE m.id = ?`
      )
      .get(movId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: Number(row.id),
      cajaId: Number(row.caja_id),
      localId: Number(row.local_id),
      estadoCaja: String(row.estado),
      adjuntoUrl: String(row.adjunto_url || ''),
    };
  },

  deleteCajaMovimiento(movId: number): { deleted: boolean; cajaId: number; adjuntoUrl: string } {
    const info = this.getCajaMovimientoById(movId);
    if (!info) {
      throw new Error('Movimiento de caja no encontrado.');
    }
    if (info.estadoCaja !== 'ABIERTA') {
      throw new Error('No se pueden eliminar movimientos de una caja ya cerrada.');
    }
    db.prepare('DELETE FROM caja_movimientos WHERE id = ?').run(movId);
    return { deleted: true, cajaId: info.cajaId, adjuntoUrl: info.adjuntoUrl };
  },

  closeCajaSesion(
    id: number,
    input: {
      montoCierreReal: number;
      usuarioCierre: string;
      observacionesCierre?: string;
    }
  ): CajaSesionDetalle {
    const montoCierreReal = Number(input.montoCierreReal);
    if (!Number.isFinite(montoCierreReal) || montoCierreReal < 0) {
      throw new Error('El monto contado al cierre debe ser un número mayor o igual a 0.');
    }

    const tx = db.transaction(() => {
      const detail = this.getCajaSesionDetalle(id);
      if (!detail) {
        throw new Error('Sesión de caja no encontrada.');
      }
      if (detail.estado !== 'ABIERTA') {
        throw new Error('Esta sesión de caja ya se encuentra cerrada.');
      }

      const cleanReal = Number(montoCierreReal.toFixed(2));
      const montoEsperado = Number(
        (
          detail.montoInicial +
          detail.totalIngresosPedidos +
          detail.totalIngresosManuales -
          detail.totalEgresos
        ).toFixed(2)
      );
      const diferencia = Number((cleanReal - montoEsperado).toFixed(2));

      db.prepare(
        `UPDATE caja_sesiones
         SET usuario_cierre = ?,
             fecha_cierre = datetime('now'),
             total_ingresos_pedidos = ?,
             cantidad_pedidos_atendidos = ?,
             total_ingresos_manuales = ?,
             total_egresos = ?,
             monto_esperado = ?,
             monto_cierre_real = ?,
             diferencia = ?,
             estado = 'CERRADA',
             observaciones_cierre = ?
         WHERE id = ?`
      ).run(
        (input.usuarioCierre || 'Administrador').trim().slice(0, 80),
        detail.totalIngresosPedidos,
        detail.cantidadPedidosAtendidos,
        detail.totalIngresosManuales,
        detail.totalEgresos,
        montoEsperado,
        cleanReal,
        diferencia,
        (input.observacionesCierre || '').trim().slice(0, 400),
        id
      );
    });

    tx();
    return this.getCajaSesionDetalle(id)!;
  },
};
