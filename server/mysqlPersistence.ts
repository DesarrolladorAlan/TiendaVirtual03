import crypto from 'crypto';
import dotenv from 'dotenv';
import fs from 'fs';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import os from 'os';
import path from 'path';

const MODULE_DIR = import.meta.dirname || process.cwd();
const PROJECT_ROOT =
  path.basename(MODULE_DIR) === 'server' ? path.resolve(MODULE_DIR, '..') : MODULE_DIR;

// Load .env early so static ESM imports (server/db.ts) see DB_* before opening SQLite
dotenv.config({ path: path.resolve(PROJECT_ROOT, '.env') });
dotenv.config();

export interface StoragePaths {
  ROOT_DIR: string;
  DATA_DIR: string;
  DB_PATH: string;
  CERTS_DIR: string;
  UPLOADS_DIR: string;
}

export type PersistedFileCategory = 'uploads' | 'certs';

export type RelationalMirrorCounts = Record<string, number>;

export interface RelationalMirrorSnapshot {
  locales: Array<{
    id: number;
    nombre: string;
    tipo: string;
    direccion: string;
    telefono: string;
    numeroSerie: number;
    estado: number;
  }>;
  emisor: {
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
    actividadEconomica: string;
    yapePhone: string;
    yapeHolder: string;
    plinPhone: string;
    plinHolder: string;
    yapeQrUrl: string;
    plinQrUrl: string;
    logoUrl: string;
  } | null;
  usuarios: Array<{
    id: number;
    username: string;
    passwordHash: string;
    nombre: string;
    email: string;
    rol: string;
    localId: number | null;
    estado: number;
  }>;
  series: Array<{
    id: number;
    tipocomp: string;
    serie: string;
    correlativo: number;
    localId: number | null;
  }>;
  ubigeos: Array<{
    ubigeo: string;
    departamento: string;
    provincia: string;
    distrito: string;
  }>;
  productos: Array<{
    id: number;
    sku: string;
    nombre: string;
    brand: string;
    compareAtPrice: number | null;
    precio: number;
    unidad: string;
    cantidadPresentacion: number;
    stockActual: number;
    descripcion: string;
    categoria: string;
    imagen: string;
    shippingLabel: string;
    specsJson: string;
    variantsJson: string;
    featured: number;
    estado: number;
  }>;
  clientes: Array<{
    id: number;
    tipodoc: string;
    nrodoc: string;
    razonSocial: string;
    direccion: string;
    ubigeo: string;
    telefono: string;
    email: string;
  }>;
  proveedores: Array<{
    id: number;
    tipodoc: string;
    documento: string;
    nombre: string;
    direccion: string;
    telefono: string;
    email: string;
  }>;
  transportistas: Array<{
    id: number;
    ruc: string;
    razonSocial: string;
    registroMtc: string;
    telefono: string;
  }>;
  conductores: Array<{
    id: number;
    tipoDoc: string;
    nroDoc: string;
    nombre: string;
    licencia: string;
    placa: string;
  }>;
  settings: Array<{
    key: string;
    value: string;
  }>;
  orders: Array<{
    id: number;
    trackingCode: string;
    customerName: string;
    docType: string;
    docNumber: string;
    receiptType: string;
    deliveryType: string;
    pickupLocalId: number | null;
    shippingAddress: string;
    shippingDistrict: string;
    shippingReference: string;
    paymentMethod: string;
    paymentDetails: string;
    shippingCost: number;
    opGravadas: number;
    igvAmount: number;
    total: number;
    paidUpfront: number;
    balanceDue: number;
    status: string;
    courier: string;
    estimatedDelivery: string;
    tipocomp: string;
    serie: string;
    correlativo: number;
    estadoSunat: string;
    pagoVerificado: number;
    proformaOrigenId: number | null;
    ventaConvertidaId: number | null;
    xmlFilename: string;
    xmlContent: string;
    createdAt: string;
    updatedAt: string;
  }>;
  orderItems: Array<{
    id: number;
    orderId: number;
    productId: number;
    unitPrice: number;
    quantity: number;
    unitCode: string;
    unitFactor: number;
    baseQuantity: number;
  }>;
  ventaFormasPago: Array<{
    id: number;
    orderId: number;
    forma: string;
    monto: number;
    nroOperacion: string;
  }>;
  trackingEvents: Array<{
    id: number;
    orderId: number;
    status: string;
    title: string;
    location: string;
    description: string;
    courier: string;
    progressPercent: number;
    timestamp: string;
  }>;
  creditos: Array<{
    id: number;
    orderId: number;
    fechaCredito: string;
    montoTotal: number;
    cuotaInicial: number;
    saldoPendiente: number;
    moneda: string;
    frecuencia: string;
    numCuotas: number;
    estado: string;
  }>;
  cuotasCredito: Array<{
    id: number;
    creditoId: number;
    numero: number;
    fechaVencimiento: string;
    monto: number;
    saldoRestante: number;
    estado: string;
  }>;
  pagosRecibidos: Array<{
    id: number;
    orderId: number | null;
    creditoId: number | null;
    cuotaId: number | null;
    fechaPago: string;
    monto: number;
    tipo: string;
    metodoPago: string;
    comprobanteRef: string;
    clienteNombre: string;
    clienteDoc: string;
    moneda: string;
    observacion: string;
    estado: string;
  }>;
  compras: Array<{
    id: number;
    tipoDocumento: string;
    serie: string;
    numero: string;
    fechaEmision: string;
    proveedorId: number | null;
    proveedorNombre: string;
    proveedorDoc: string;
    localId: number;
    moneda: string;
    totalGravadas: number;
    igv: number;
    total: number;
    observaciones: string;
  }>;
  compraDetalle: Array<{
    id: number;
    compraId: number;
    productId: number;
    cantidad: number;
    precioSinIgv: number;
    precioConIgv: number;
    igv: number;
    total: number;
  }>;
  kardex: Array<{
    id: number;
    productId: number;
    localId: number;
    tipoMovimiento: string;
    origen: string;
    documentoRef: string;
    detalle: string;
    cantidad: number;
    costoUnitario: number;
    saldoPosterior: number;
  }>;
  traslados: Array<{
    id: number;
    fecha: string;
    origenLocalId: number;
    destinoLocalId: number;
    observaciones: string;
    estado: string;
  }>;
  trasladoDetalle: Array<{
    id: number;
    trasladoId: number;
    productId: number;
    cantidad: number;
  }>;
  guias: Array<{
    id: number;
    serie: string;
    correlativo: number;
    fechaEmision: string;
    horaEmision: string;
    fechaTraslado: string;
    codmotivo: string;
    descripcionMotivo: string;
    modalidadTransporte: string;
    pesoTotal: number;
    unidadPeso: string;
    numBultos: number | null;
    tipodocDestinatario: string;
    rucDestinatario: string;
    razonSocialDestinatario: string;
    ubigeoPartida: string;
    direccionPartida: string;
    ubigeoLlegada: string;
    direccionLlegada: string;
    docReferenciaTipo: string;
    docReferenciaSerie: string;
    docReferenciaNumero: number | null;
    transportistaRuc: string;
    transportistaRazonSocial: string;
    vehiculoPlaca: string;
    conductorTipoDoc: string;
    conductorNroDoc: string;
    conductorNombre: string;
    conductorLicencia: string;
    estadoSunat: string;
    xmlFilename: string;
    xmlContent: string;
  }>;
  guiaDetalle: Array<{
    id: number;
    guiaId: number;
    item: number;
    codigoProducto: string;
    descripcion: string;
    cantidad: number;
    unidad: string;
  }>;
  notasCredito: Array<{
    id: number;
    serie: string;
    correlativo: number;
    fechaEmision: string;
    codmoneda: string;
    opGravadas: number;
    igv: number;
    total: number;
    docNumber: string;
    tipocompRef: string;
    serieRef: string;
    correlativoRef: number;
    codmotivo: string;
    xmlFilename: string;
  }>;
  notaCreditoDetalle: Array<{
    id: number;
    notaId: number;
    item: number;
    productId: number;
    cantidad: number;
    valorUnitario: number;
    precioUnitario: number;
    igv: number;
    valorTotal: number;
    importeTotal: number;
    unidad: string;
  }>;
  reclamaciones: Array<{
    id: number;
    codigo: string;
    tipoDoc: string;
    nroDoc: string;
    nombreCompleto: string;
    domicilio: string;
    telefono: string;
    email: string;
    esMenor: number;
    apoderado: string;
    bienTipo: string;
    montoReclamado: number;
    nroPedido: string;
    descripcionBien: string;
    tipo: string;
    detalle: string;
    pedidoConsumidor: string;
    estado: string;
    respuestaProveedor: string;
    fechaRespuesta: string | null;
    createdAt: string;
  }>;
  loginIntentos: Array<{
    scopeKey: string;
    failedCount: number;
    lockedUntil: number;
  }>;
  cajaCategorias: Array<{
    id: number;
    tipo: string;
    nombre: string;
  }>;
  cajaSesiones: Array<{
    id: number;
    codigo: string;
    localId: number;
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
    estado: string;
    observacionesApertura: string;
    observacionesCierre: string;
  }>;
  cajaMovimientos: Array<{
    id: number;
    cajaId: number;
    tipo: string;
    categoriaNombre: string;
    concepto: string;
    metodoPago: string;
    monto: number;
    comprobanteRef: string;
    adjuntoUrl: string;
    adjuntoNombre: string;
    adjuntoTipo: string;
    usuarioRegistro: string;
    createdAt: string;
  }>;
}

export interface PersistenceStatus {
  configured: boolean;
  connected: boolean;
  driver: 'mysql' | 'sqlite';
  hostLabel: string;
  databaseName: string;
  restoredFromMysql: boolean;
  lastSyncAt: string | null;
  lastSyncBytes: number;
  syncedFilesCount: number;
  mirroredCounts: RelationalMirrorCounts;
  lastMirrorAt: string | null;
  mirrorError: string | null;
  lastError: string | null;
}

const CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB per chunk (safe for shared MySQL max_allowed_packet)
const STARTUP_RESTORE_TIMEOUT_MS = 2500; // Hard cap so Hostinger LiteSpeed never times out with 503
const MYSQL_CONNECT_TIMEOUT_MS = 2000;
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;
const SQLITE_HEADER_MAGIC = 'SQLite format 3\0';

function ensureWritableDir(preferredDir: string, fallbackName: string, mode?: number): string {
  try {
    const resolved = path.resolve(preferredDir);
    if (!fs.existsSync(resolved)) {
      fs.mkdirSync(resolved, mode ? { recursive: true, mode } : { recursive: true });
    }
    fs.accessSync(resolved, fs.constants.W_OK);
    return resolved;
  } catch (err) {
    console.warn(`Storage directory "${preferredDir}" not writable, falling back to temp dir:`, err);
  }
  const fallback = path.join(os.tmpdir(), fallbackName);
  fs.mkdirSync(fallback, mode ? { recursive: true, mode } : { recursive: true });
  return fallback;
}

let cachedPaths: StoragePaths | null = null;

export function resolveStoragePaths(): StoragePaths {
  if (cachedPaths) return cachedPaths;

  const envDataDir = (process.env.DATA_DIR || '').trim();
  // Resolve relative env paths (e.g. "./data") against PROJECT_ROOT so cwd differences on Hostinger never break paths
  const preferredDataDir = envDataDir
    ? path.resolve(PROJECT_ROOT, envDataDir)
    : path.resolve(PROJECT_ROOT, 'data');
  const DATA_DIR = ensureWritableDir(preferredDataDir, 'mercova-data');
  const DB_PATH = path.join(DATA_DIR, 'mercova.db');

  const CERTS_DIR = ensureWritableDir(path.resolve(DATA_DIR, 'certs'), 'mercova-certs', 0o700);

  const envUploadsDir = (process.env.UPLOADS_DIR || '').trim();
  const preferredUploadsDir = envUploadsDir
    ? path.resolve(PROJECT_ROOT, envUploadsDir)
    : path.resolve(PROJECT_ROOT, 'uploads');
  const UPLOADS_DIR = ensureWritableDir(preferredUploadsDir, 'mercova-uploads');

  cachedPaths = {
    ROOT_DIR: PROJECT_ROOT,
    DATA_DIR,
    DB_PATH,
    CERTS_DIR,
    UPLOADS_DIR,
  };
  return cachedPaths;
}

export function isValidPersistedFilename(filename: string): boolean {
  if (!filename || filename.length > 220) return false;
  if (filename === '.' || filename === '..' || filename.includes('..')) return false;
  return SAFE_FILENAME_RE.test(filename);
}

export function resolveConfinedFilePath(baseDir: string, filename: string): string | null {
  if (!isValidPersistedFilename(filename)) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, filename);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) return null;
  return resolvedTarget;
}

export function splitBufferIntoChunks(buffer: Buffer, chunkSize = CHUNK_SIZE_BYTES): Buffer[] {
  if (buffer.length === 0) return [];
  const chunks: Buffer[] = [];
  for (let offset = 0; offset < buffer.length; offset += chunkSize) {
    chunks.push(buffer.subarray(offset, Math.min(offset + chunkSize, buffer.length)));
  }
  return chunks;
}

export function computeSha256Hex(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function guessMimeFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.pfx' || ext === '.p12') return 'application/x-pkcs12';
  return 'application/octet-stream';
}

function sanitizeMysqlError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Error de conexión MySQL');
  return raw
    .replace(/password\s*[:=]\s*[^\s,;)]+/gi, 'password=***')
    .replace(/using password:\s*(YES|NO)/gi, 'con credenciales configuradas')
    .slice(0, 220);
}

function toMysqlDate(raw?: string | null): string {
  if (raw) {
    const m = String(raw).trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return new Date().toISOString().slice(0, 10);
}

function toMysqlDateTime(raw?: string | null): string {
  if (raw) {
    const trimmed = String(raw).trim();
    const dt = trimmed.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})/);
    if (dt) return `${dt[1]} ${dt[2]}`;
    const dOnly = trimmed.match(/^(\d{4}-\d{2}-\d{2})$/);
    if (dOnly) return `${dOnly[1]} 00:00:00`;
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 19).replace('T', ' ');
    }
  }
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function toMysqlTime(raw?: string | null): string {
  if (raw) {
    const full = String(raw).trim().match(/(\d{2}:\d{2}:\d{2})/);
    if (full) return full[1];
    const hm = String(raw).trim().match(/(\d{2}:\d{2})/);
    if (hm) return `${hm[1]}:00`;
  }
  return '00:00:00';
}

const VALID_TRACKING_STATUSES = new Set([
  'confirmado',
  'preparando',
  'en_transito',
  'en_reparto',
  'entregado',
]);

function normalizeTrackingStatus(raw?: string | null): string {
  const s = String(raw || '').trim().toLowerCase();
  return VALID_TRACKING_STATUSES.has(s) ? s : 'confirmado';
}

const SUNAT_UNIDADES_CATALOG: Array<[string, string, number]> = [
  ['NIU', 'UNIDADES', 1],
  ['DEC', 'DECENAS', 10],
  ['DZN', 'DOCENAS', 12],
  ['CEN', 'CIENTOS', 100],
  ['BX', 'CAJAS', 1],
];

const SUNAT_MONEDAS_CATALOG: Array<[string, string]> = [
  ['PEN', 'SOLES'],
  ['USD', 'DÓLARES AMERICANOS'],
];

const SUNAT_TIPO_DOC_CATALOG: Array<[string, string]> = [
  ['1', 'DNI'],
  ['4', 'CARNET DE EXTRANJERÍA'],
  ['6', 'RUC'],
];

const SUNAT_TIPO_COMP_CATALOG: Array<[string, string]> = [
  ['01', 'FACTURA ELECTRÓNICA'],
  ['03', 'BOLETA DE VENTA ELECTRÓNICA'],
  ['07', 'NOTA DE CRÉDITO ELECTRÓNICA'],
  ['08', 'NOTA DE DÉBITO ELECTRÓNICA'],
  ['09', 'GUÍA DE REMISIÓN REMITENTE'],
  ['10', 'PROFORMA / NOTA DE VENTA'],
];

const SUNAT_AFECTACION_CATALOG: Array<[string, string, string, string, string]> = [
  ['10', 'Gravado - Operación Onerosa', '1000', 'IGV', 'VAT'],
  ['20', 'Exonerado - Operación Onerosa', '9997', 'EXO', 'VAT'],
  ['30', 'Inafecto - Operación Onerosa', '9998', 'INA', 'FRE'],
];

const SUNAT_PARAMETRICA_CATALOG: Array<[string, string, string]> = [
  ['01', 'G', 'Venta'],
  ['02', 'G', 'Compra'],
  ['04', 'G', 'Traslado entre establecimientos de la misma empresa'],
  ['08', 'G', 'Importación'],
  ['09', 'G', 'Exportación'],
  ['13', 'G', 'Otros'],
  ['14', 'G', 'Venta sujeta a confirmación del comprador'],
  ['01', 'C', 'Anulación de la operación'],
  ['02', 'C', 'Anulación por error en el RUC'],
  ['03', 'C', 'Corrección por error en la descripción'],
  ['04', 'C', 'Descuento global'],
  ['05', 'C', 'Descuento por ítem'],
  ['06', 'C', 'Devolución total'],
  ['07', 'C', 'Devolución por ítem'],
  ['09', 'C', 'Disminución en el valor'],
];

interface MysqlEnvConfig {
  enabled: boolean;
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  useSsl: boolean;
  sslRejectUnauthorized: boolean;
}

function readMysqlConfig(): MysqlEnvConfig {
  const driver = (process.env.DB_DRIVER || 'auto').trim().toLowerCase();
  const cleanedHost = (process.env.DB_HOST || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '');
  // On Hostinger Linux, "localhost" often resolves to IPv6 ::1 while MariaDB listens on IPv4 127.0.0.1
  const host = cleanedHost.toLowerCase() === 'localhost' ? '127.0.0.1' : cleanedHost;
  const portRaw = Number(process.env.DB_PORT || 3306);
  const port = Number.isInteger(portRaw) && portRaw > 0 && portRaw <= 65535 ? portRaw : 3306;
  const database = (process.env.DB_NAME || '').trim();
  const user = (process.env.DB_USER || '').trim();
  const password = (process.env.DB_PASSWORD || '').trim();
  const useSsl = ['true', '1', 'yes', 'required'].includes(
    (process.env.DB_SSL || '').trim().toLowerCase()
  );
  const sslRejectUnauthorized =
    (process.env.DB_SSL_REJECT_UNAUTHORIZED || 'true').trim().toLowerCase() !== 'false';

  const hasAllCredentials = Boolean(host && database && user && password);
  const explicitlyDisabled = driver === 'sqlite-only' || driver === 'none' || driver === 'local';
  const enabled = hasAllCredentials && !explicitlyDisabled;

  return {
    enabled,
    host,
    port,
    database,
    user,
    password,
    useSsl,
    sslRejectUnauthorized,
  };
}

interface MysqlDriverModule {
  createPool: (config: Record<string, unknown>) => Pool;
}

let cachedMysqlDriver: MysqlDriverModule | null = null;

async function loadMysqlDriver(): Promise<MysqlDriverModule | null> {
  if (cachedMysqlDriver) return cachedMysqlDriver;
  try {
    const mod = (await import('mysql2/promise')) as {
      default?: MysqlDriverModule;
      createPool?: MysqlDriverModule['createPool'];
    };
    const resolved =
      typeof mod.createPool === 'function'
        ? (mod as MysqlDriverModule)
        : mod.default && typeof mod.default.createPool === 'function'
          ? mod.default
          : null;
    cachedMysqlDriver = resolved;
    return resolved;
  } catch (err) {
    console.warn('mysql2/promise driver unavailable, continuing with local SQLite:', err);
    return null;
  }
}

class MysqlPersistenceManager {
  pool: Pool | null = null;
  config: MysqlEnvConfig = readMysqlConfig();
  connected = false;
  restoredFromMysql = false;
  lastSyncedChecksum: string | null = null;
  lastSyncAt: string | null = null;
  lastSyncBytes = 0;
  syncedFilesCount = 0;
  mirroredCounts: RelationalMirrorCounts = {};
  lastMirrorAt: string | null = null;
  mirrorError: string | null = null;
  lastError: string | null = null;

  mirrorProvider: (() => RelationalMirrorSnapshot) | null = null;
  mirrorInFlight: Promise<boolean> | null = null;
  syncInFlight: Promise<boolean> | null = null;
  syncQueued = false;
  queuedCheckpointFn: (() => void) | null = null;
  debounceTimer: ReturnType<typeof setTimeout> | null = null;

  setRelationalMirrorProvider(provider: () => RelationalMirrorSnapshot): void {
    this.mirrorProvider = provider;
  }

  isConfigured(): boolean {
    return this.config.enabled;
  }

  isConnected(): boolean {
    return this.connected && this.pool !== null;
  }

  hasRestoredSnapshot(): boolean {
    return this.restoredFromMysql;
  }

  getStatus(): PersistenceStatus {
    const hostLabel = this.config.enabled
      ? `${this.config.host}:${this.config.port}`
      : '';
    return {
      configured: this.config.enabled,
      connected: this.connected,
      driver: this.connected ? 'mysql' : 'sqlite',
      hostLabel,
      databaseName: this.config.enabled ? this.config.database : '',
      restoredFromMysql: this.restoredFromMysql,
      lastSyncAt: this.lastSyncAt,
      lastSyncBytes: this.lastSyncBytes,
      syncedFilesCount: this.syncedFilesCount,
      mirroredCounts: { ...this.mirroredCounts },
      lastMirrorAt: this.lastMirrorAt,
      mirrorError: this.mirrorError,
      lastError: this.lastError,
    };
  }

  async ensurePoolAndSchema(): Promise<boolean> {
    this.config = readMysqlConfig();
    if (!this.config.enabled) {
      this.connected = false;
      return false;
    }

    const driver = await loadMysqlDriver();
    if (!driver) {
      this.connected = false;
      this.lastError = 'El controlador mysql2 no está disponible en este entorno.';
      return false;
    }

    if (!this.pool) {
      this.pool = driver.createPool({
        host: this.config.host,
        port: this.config.port,
        database: this.config.database,
        user: this.config.user,
        password: this.config.password,
        waitForConnections: true,
        connectionLimit: 4,
        queueLimit: 20,
        connectTimeout: MYSQL_CONNECT_TIMEOUT_MS,
        enableKeepAlive: true,
        ssl: this.config.useSsl
          ? { rejectUnauthorized: this.config.sslRejectUnauthorized }
          : undefined,
      });
      // Prevent unhandled EventEmitter 'error' crashes when Hostinger closes idle MySQL sockets
      const poolEmitter = this.pool as unknown as {
        on?: (event: string, listener: (err: unknown) => void) => void;
      };
      if (typeof poolEmitter.on === 'function') {
        poolEmitter.on('error', (poolErr) => {
          this.connected = false;
          this.lastError = sanitizeMysqlError(poolErr);
          console.warn('MySQL pool connection warning:', this.lastError);
        });
      }
    }

    try {
      const conn = await this.pool.getConnection();
      try {
        await conn.query(`
          CREATE TABLE IF NOT EXISTS mercova_db_meta (
            id VARCHAR(32) PRIMARY KEY,
            checksum VARCHAR(64) NOT NULL,
            total_bytes INT NOT NULL,
            chunk_count INT NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);
        await conn.query(`
          CREATE TABLE IF NOT EXISTS mercova_db_chunks (
            chunk_index INT PRIMARY KEY,
            data LONGBLOB NOT NULL
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);
        await conn.query(`
          CREATE TABLE IF NOT EXISTS mercova_uploaded_files (
            filename VARCHAR(255) PRIMARY KEY,
            category VARCHAR(32) NOT NULL,
            mime_type VARCHAR(120) NOT NULL,
            data LONGBLOB NOT NULL,
            size_bytes INT NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_mercova_files_category (category)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);
      } finally {
        conn.release();
      }
      this.connected = true;
      this.lastError = null;
      return true;
    } catch (err) {
      this.connected = false;
      this.lastError = sanitizeMysqlError(err);
      console.error('MySQL persistence connection failed:', this.lastError);
      try {
        await this.pool.end();
      } catch {
        // Ignore pool close errors
      }
      this.pool = null;
      return false;
    }
  }

  /**
   * Called BEFORE SQLite opens DB_PATH.
   * Protected by a strict startup deadline so Hostinger LiteSpeed never returns 503 if MySQL is slow/unreachable.
   */
  async initAndRestore(): Promise<void> {
    if (!this.config.enabled) {
      return;
    }

    const guard = { aborted: false };
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<'timeout'>((resolve) => {
      timeoutHandle = setTimeout(() => {
        guard.aborted = true;
        resolve('timeout');
      }, STARTUP_RESTORE_TIMEOUT_MS);
    });

    const outcome = await Promise.race([
      this.performRestoreInternal(guard).then(() => 'done' as const),
      timeoutPromise,
    ]);

    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }

    if (outcome === 'timeout') {
      this.lastError =
        'Tiempo de espera agotado al conectar con MySQL durante el arranque. Verifica DB_HOST, DB_NAME, DB_USER y DB_PASSWORD en Hostinger.';
      console.warn('Hostinger MySQL startup restore timed out; continuing immediately with local SQLite.');
      if (this.pool) {
        const stalePool = this.pool;
        this.pool = null;
        this.connected = false;
        void stalePool.end().catch(() => {});
      }
    }
  }

  async performRestoreInternal(guard: { aborted: boolean }): Promise<void> {
    const ready = await this.ensurePoolAndSchema();
    if (guard.aborted || !ready || !this.pool) {
      if (!guard.aborted) {
        console.warn('Starting with local SQLite fallback because Hostinger MySQL is currently unreachable.');
      }
      return;
    }

    const paths = resolveStoragePaths();

    try {
      // 1. Restore SQLite database snapshot if present in MySQL
      const [metaRows] = await this.pool.query<RowDataPacket[]>(
        'SELECT checksum, total_bytes, chunk_count, updated_at FROM mercova_db_meta WHERE id = ? LIMIT 1',
        ['primary']
      );
      if (guard.aborted || !this.pool) return;

      if (metaRows.length > 0) {
        const meta = metaRows[0];
        const expectedChecksum = String(meta.checksum || '');
        const expectedBytes = Number(meta.total_bytes || 0);
        const expectedChunks = Number(meta.chunk_count || 0);

        if (expectedBytes > 0 && expectedChunks > 0) {
          const [chunkRows] = await this.pool.query<RowDataPacket[]>(
            'SELECT chunk_index, data FROM mercova_db_chunks ORDER BY chunk_index ASC'
          );
          if (guard.aborted) return;

          if (chunkRows.length === expectedChunks) {
            const buffers = chunkRows.map((row) =>
              Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data as Uint8Array)
            );
            const fullDbBuffer = Buffer.concat(buffers);
            const actualChecksum = computeSha256Hex(fullDbBuffer);
            const headerOk =
              fullDbBuffer.length >= SQLITE_HEADER_MAGIC.length &&
              fullDbBuffer.subarray(0, SQLITE_HEADER_MAGIC.length).toString('utf8') ===
                SQLITE_HEADER_MAGIC;

            if (
              !guard.aborted &&
              headerOk &&
              fullDbBuffer.length === expectedBytes &&
              actualChecksum === expectedChecksum
            ) {
              const tmpPath = `${paths.DB_PATH}.restore.tmp`;
              fs.writeFileSync(tmpPath, fullDbBuffer);
              for (const suffix of ['-wal', '-shm']) {
                const sidecar = `${paths.DB_PATH}${suffix}`;
                if (fs.existsSync(sidecar)) {
                  try {
                    fs.unlinkSync(sidecar);
                  } catch {
                    // ignore
                  }
                }
              }
              fs.renameSync(tmpPath, paths.DB_PATH);
              this.restoredFromMysql = true;
              this.lastSyncedChecksum = actualChecksum;
              this.lastSyncBytes = fullDbBuffer.length;
              this.lastSyncAt = meta.updated_at
                ? new Date(meta.updated_at as string | Date).toISOString()
                : new Date().toISOString();
              console.log(
                `Hostinger MySQL persistence: restored SQLite database (${(
                  fullDbBuffer.length / 1024
                ).toFixed(1)} KB, ${expectedChunks} chunk(s)).`
              );
            } else if (!guard.aborted) {
              console.warn(
                'Hostinger MySQL snapshot checksum/header mismatch; skipping restore to protect local DB.'
              );
            }
          }
        }
      }

      if (guard.aborted || !this.pool) return;

      // 2. Restore uploaded files (QR Yape/Plin, logos, product photos, proofs, Caja PDFs, SUNAT certs)
      const [fileRows] = await this.pool.query<RowDataPacket[]>(
        'SELECT filename, category, data FROM mercova_uploaded_files'
      );
      if (guard.aborted) return;

      const remoteFileSet = new Set<string>();
      let restoredFiles = 0;

      for (const row of fileRows) {
        const filename = String(row.filename || '');
        const category = String(row.category || '');
        if (!isValidPersistedFilename(filename)) continue;
        if (category !== 'uploads' && category !== 'certs') continue;

        const baseDir = category === 'certs' ? paths.CERTS_DIR : paths.UPLOADS_DIR;
        const targetPath = resolveConfinedFilePath(baseDir, filename);
        if (!targetPath) continue;

        const dataBuf = Buffer.isBuffer(row.data)
          ? row.data
          : Buffer.from(row.data as Uint8Array);
        const tmpFile = `${targetPath}.restore.tmp`;
        fs.writeFileSync(tmpFile, dataBuf);
        if (category === 'certs') {
          try {
            fs.chmodSync(tmpFile, 0o600);
          } catch {
            // ignore chmod failure on unsupported FS
          }
        }
        fs.renameSync(tmpFile, targetPath);
        remoteFileSet.add(`${category}:${filename}`);
        restoredFiles += 1;
      }

      this.syncedFilesCount = remoteFileSet.size;
      if (restoredFiles > 0) {
        console.log(
          `Hostinger MySQL persistence: restored ${restoredFiles} uploaded file(s) & certificates.`
        );
      }

      // 3. Backfill any existing local files asynchronously after startup (non-blocking)
      setTimeout(() => {
        void this.backfillLocalFiles(remoteFileSet);
      }, 300).unref();
    } catch (err) {
      this.lastError = sanitizeMysqlError(err);
      console.error('Error restoring from Hostinger MySQL:', this.lastError);
    }
  }

  async backfillLocalFiles(remoteFileSet: Set<string>): Promise<void> {
    if (!this.connected || !this.pool) return;
    const paths = resolveStoragePaths();
    const scanDir = async (dir: string, category: PersistedFileCategory) => {
      if (!fs.existsSync(dir)) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        if (!isValidPersistedFilename(entry.name)) continue;
        if (entry.name.endsWith('.restore.tmp')) continue;
        if (remoteFileSet.has(`${category}:${entry.name}`)) continue;
        const filePath = resolveConfinedFilePath(dir, entry.name);
        if (!filePath) continue;
        await this.saveUploadedFile(
          category,
          entry.name,
          filePath,
          guessMimeFromFilename(entry.name)
        );
        remoteFileSet.add(`${category}:${entry.name}`);
      }
    };
    try {
      await scanDir(paths.UPLOADS_DIR, 'uploads');
      await scanDir(paths.CERTS_DIR, 'certs');
    } catch {
      // ignore non-critical background backfill errors
    }
  }

  /**
   * Serialized, transactional write-through sync of mercova.db to Hostinger MySQL.
   */
  async syncDatabaseFromDisk(
    checkpointFn?: () => void,
    options?: { force?: boolean }
  ): Promise<boolean> {
    if (!this.config.enabled) return false;

    if (this.syncInFlight) {
      this.syncQueued = true;
      if (checkpointFn) this.queuedCheckpointFn = checkpointFn;
      return this.syncInFlight;
    }

    const run = async (): Promise<boolean> => {
      try {
        if (!this.connected || !this.pool) {
          const ok = await this.ensurePoolAndSchema();
          if (!ok || !this.pool) return false;
        }

        const paths = resolveStoragePaths();
        if (checkpointFn) {
          try {
            checkpointFn();
          } catch (err) {
            console.warn('SQLite checkpoint warning before MySQL sync:', err);
          }
        }

        if (!fs.existsSync(paths.DB_PATH)) {
          return false;
        }

        const dbBuffer = fs.readFileSync(paths.DB_PATH);
        if (dbBuffer.length === 0) return false;

        const checksum = computeSha256Hex(dbBuffer);
        if (options?.force || checksum !== this.lastSyncedChecksum) {
          const chunks = splitBufferIntoChunks(dbBuffer, CHUNK_SIZE_BYTES);
          const conn = await this.pool.getConnection();
          try {
            await conn.beginTransaction();
            for (let i = 0; i < chunks.length; i += 1) {
              await conn.query(
                `INSERT INTO mercova_db_chunks (chunk_index, data)
                 VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE data = VALUES(data)`,
                [i, chunks[i]]
              );
            }
            await conn.query('DELETE FROM mercova_db_chunks WHERE chunk_index >= ?', [chunks.length]);
            await conn.query(
              `INSERT INTO mercova_db_meta (id, checksum, total_bytes, chunk_count)
               VALUES (?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 checksum = VALUES(checksum),
                 total_bytes = VALUES(total_bytes),
                 chunk_count = VALUES(chunk_count),
                 updated_at = CURRENT_TIMESTAMP`,
              ['primary', checksum, dbBuffer.length, chunks.length]
            );
            await conn.commit();
          } catch (txErr) {
            try {
              await conn.rollback();
            } catch {
              // ignore rollback error
            }
            throw txErr;
          } finally {
            conn.release();
          }

          this.lastSyncedChecksum = checksum;
          this.lastSyncBytes = dbBuffer.length;
          this.lastSyncAt = new Date().toISOString();
          this.lastError = null;
          this.connected = true;
        }

        // Also mirror relational records into native MySQL tables (usuarios, emisor, locales, producto, etc.)
        if (this.mirrorProvider) {
          await this.syncRelationalMirrorOnly();
        }
        return true;
      } catch (err) {
        this.lastError = sanitizeMysqlError(err);
        console.error('Hostinger MySQL DB sync error:', this.lastError);
        return false;
      } finally {
        this.syncInFlight = null;
        if (this.syncQueued) {
          this.syncQueued = false;
          const nextCheckpoint = this.queuedCheckpointFn || checkpointFn;
          this.queuedCheckpointFn = null;
          void this.syncDatabaseFromDisk(nextCheckpoint);
        }
      }
    };

    this.syncInFlight = run();
    return this.syncInFlight;
  }

  /**
   * Mirrors ALL relational rows & SUNAT reference catalogs from SQLite into native Hostinger MySQL tables
   * in strict foreign-key order so phpMyAdmin and external PHP/ERP tools always see live, complete data.
   */
  async syncRelationalMirrorOnly(): Promise<boolean> {
    if (!this.config.enabled || !this.mirrorProvider) return false;
    if (this.mirrorInFlight) return this.mirrorInFlight;

    const runMirror = async (): Promise<boolean> => {
      try {
        if (!this.connected || !this.pool) {
          const ok = await this.ensurePoolAndSchema();
          if (!ok || !this.pool) return false;
        }

        const snapshot = this.mirrorProvider!();
        const conn = await this.pool.getConnection();
        const errors: string[] = [];
        const counts: RelationalMirrorCounts = {};

        const getCols = async (tableName: string): Promise<Map<string, string>> => {
          const [rows] = await conn.query<RowDataPacket[]>(
            `SELECT COLUMN_NAME, COLUMN_TYPE
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
            [tableName]
          );
          const map = new Map<string, string>();
          for (const r of rows) {
            map.set(
              String(r.COLUMN_NAME || '').toLowerCase(),
              String(r.COLUMN_TYPE || '').toLowerCase()
            );
          }
          return map;
        };

        const upsertDynamic = async (
          tableName: string,
          cols: Map<string, string>,
          pkCols: string[],
          fields: Array<[string, unknown]>
        ): Promise<boolean> => {
          const filtered = fields.filter(([k]) => cols.has(k));
          if (filtered.length === 0) return false;
          const pkSet = new Set(pkCols);
          const colSql = filtered.map(([k]) => `\`${k}\``).join(', ');
          const placeholders = filtered.map(() => '?').join(', ');
          const updateCols = filtered.filter(([k]) => !pkSet.has(k));
          const updateSql =
            updateCols.length > 0
              ? updateCols.map(([k]) => `\`${k}\` = VALUES(\`${k}\`)`).join(', ')
              : `\`${filtered[0][0]}\` = VALUES(\`${filtered[0][0]}\`)`;
          await conn.query(
            `INSERT INTO \`${tableName}\` (${colSql}) VALUES (${placeholders}) ON DUPLICATE KEY UPDATE ${updateSql}`,
            filtered.map(([, v]) => v)
          );
          return true;
        };

        const seedCatalogTable = async (
          tableName: string,
          colNames: string[],
          rowsData: Array<Array<unknown>>
        ): Promise<number> => {
          try {
            const cols = await getCols(tableName);
            if (cols.size === 0 || !colNames.every((c) => cols.has(c))) return 0;
            const [cntRows] = await conn.query<RowDataPacket[]>(
              `SELECT COUNT(*) AS cnt FROM \`${tableName}\``
            );
            const existingCount = Number(cntRows[0]?.cnt || 0);
            if (existingCount >= rowsData.length || rowsData.length === 0) {
              return existingCount;
            }
            const colSql = colNames.map((c) => `\`${c}\``).join(', ');
            const rowTuple = `(${colNames.map(() => '?').join(', ')})`;
            const chunkSize = 50;
            for (let i = 0; i < rowsData.length; i += chunkSize) {
              const slice = rowsData.slice(i, i + chunkSize);
              const valuesSql = slice.map(() => rowTuple).join(', ');
              const flatParams: unknown[] = [];
              for (const r of slice) flatParams.push(...r);
              await conn.query(
                `INSERT IGNORE INTO \`${tableName}\` (${colSql}) VALUES ${valuesSql}`,
                flatParams
              );
            }
            const [afterRows] = await conn.query<RowDataPacket[]>(
              `SELECT COUNT(*) AS cnt FROM \`${tableName}\``
            );
            return Number(afterRows[0]?.cnt || 0);
          } catch (tblErr) {
            errors.push(`${tableName}: ${sanitizeMysqlError(tblErr)}`);
            return 0;
          }
        };

        try {
          // =================================================================
          // A. CATÁLOGOS PARAMÉTRICOS SUNAT (se llenan 1 vez por INSERT IGNORE)
          // =================================================================
          counts.unidad = await seedCatalogTable(
            'unidad',
            ['codigo', 'descripcion', 'factor_base'],
            SUNAT_UNIDADES_CATALOG
          );
          counts.moneda = await seedCatalogTable(
            'moneda',
            ['codigo', 'descripcion'],
            SUNAT_MONEDAS_CATALOG
          );
          counts.tipo_documento = await seedCatalogTable(
            'tipo_documento',
            ['codigo', 'descripcion'],
            SUNAT_TIPO_DOC_CATALOG
          );
          counts.tipo_comprobante = await seedCatalogTable(
            'tipo_comprobante',
            ['codigo', 'descripcion'],
            SUNAT_TIPO_COMP_CATALOG
          );
          counts.tipo_afectacion = await seedCatalogTable(
            'tipo_afectacion',
            ['codigo', 'descripcion', 'codigo_afectacion', 'nombre_afectacion', 'tipo_afectacion'],
            SUNAT_AFECTACION_CATALOG
          );
          counts.tabla_parametrica = await seedCatalogTable(
            'tabla_parametrica',
            ['codigo', 'tipo', 'descripcion'],
            SUNAT_PARAMETRICA_CATALOG
          );
          counts.ubigeo = await seedCatalogTable(
            'ubigeo',
            ['ubigeo', 'departamento', 'provincia', 'distrito'],
            snapshot.ubigeos.map((u) => [
              u.ubigeo.slice(0, 6),
              u.departamento.slice(0, 50),
              u.provincia.slice(0, 50),
              u.distrito.slice(0, 50),
            ])
          );

          // =================================================================
          // B. LOCALES, EMISOR, USUARIOS, SERIES & CORRELATIVOS
          // =================================================================
          counts.locales = 0;
          try {
            let cols = await getCols('locales');
            if (cols.size === 0) {
              await conn.query(`
                CREATE TABLE IF NOT EXISTS locales (
                  id INT NOT NULL AUTO_INCREMENT,
                  nombre VARCHAR(100) NOT NULL,
                  tipo ENUM('ALMACEN','TIENDA') NOT NULL DEFAULT 'TIENDA',
                  numero_serie SMALLINT UNSIGNED DEFAULT NULL,
                  direccion VARCHAR(255) DEFAULT NULL,
                  telefono VARCHAR(30) DEFAULT NULL,
                  estado TINYINT(1) NOT NULL DEFAULT 1,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
              `);
              cols = await getCols('locales');
            }
            for (const loc of snapshot.locales) {
              const safeTipo = loc.tipo.toUpperCase() === 'ALMACEN' ? 'ALMACEN' : 'TIENDA';
              try {
                await upsertDynamic('locales', cols, ['id'], [
                  ['id', loc.id],
                  ['nombre', loc.nombre.slice(0, 100)],
                  ['tipo', safeTipo],
                  ['numero_serie', loc.numeroSerie],
                  ['direccion', loc.direccion.slice(0, 255)],
                  ['telefono', loc.telefono.slice(0, 30)],
                  ['estado', loc.estado ? 1 : 0],
                ]);
                counts.locales += 1;
              } catch (rowErr) {
                errors.push(`locales#${loc.id}: ${sanitizeMysqlError(rowErr)}`);
              }
            }
          } catch (tblErr) {
            errors.push(`locales: ${sanitizeMysqlError(tblErr)}`);
          }

          const validLocalIds = new Set<number>();
          let fallbackLocalId: number | null = null;
          try {
            const [mysqlLocalRows] = await conn.query<RowDataPacket[]>(
              'SELECT id FROM locales ORDER BY id ASC'
            );
            for (const r of mysqlLocalRows) {
              const lid = Number(r.id);
              validLocalIds.add(lid);
              if (fallbackLocalId === null) fallbackLocalId = lid;
            }
          } catch {
            // ignore if locales table unavailable
          }

          // EMISOR (incluye columnas QR Yape/Plin, titulares y Logo)
          counts.emisor = 0;
          if (snapshot.emisor) {
            try {
              let cols = await getCols('emisor');
              if (cols.size === 0) {
                await conn.query(`
                  CREATE TABLE IF NOT EXISTS emisor (
                    id INT NOT NULL AUTO_INCREMENT,
                    tipodoc CHAR(1) NOT NULL DEFAULT '6',
                    ruc CHAR(11) NOT NULL,
                    razon_social VARCHAR(150) NOT NULL,
                    nombre_comercial VARCHAR(150) DEFAULT NULL,
                    direccion VARCHAR(200) NOT NULL,
                    pais VARCHAR(100) NOT NULL DEFAULT 'PE',
                    departamento VARCHAR(100) DEFAULT 'LIMA',
                    provincia VARCHAR(100) DEFAULT 'LIMA',
                    distrito VARCHAR(100) DEFAULT 'LIMA',
                    ubigeo CHAR(6) DEFAULT '150101',
                    telefono VARCHAR(30) DEFAULT NULL,
                    actividad_economica VARCHAR(500) DEFAULT NULL,
                    yape_phone VARCHAR(30) DEFAULT NULL,
                    yape_holder VARCHAR(150) DEFAULT NULL,
                    plin_phone VARCHAR(30) DEFAULT NULL,
                    plin_holder VARCHAR(150) DEFAULT NULL,
                    yape_qr_url VARCHAR(255) DEFAULT NULL,
                    plin_qr_url VARCHAR(255) DEFAULT NULL,
                    logo_url VARCHAR(255) DEFAULT NULL,
                    PRIMARY KEY (id)
                  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                `);
                cols = await getCols('emisor');
              } else {
                const extraEmisorCols: Array<[string, string]> = [
                  ['actividad_economica', 'VARCHAR(500) DEFAULT NULL'],
                  ['yape_phone', 'VARCHAR(30) DEFAULT NULL'],
                  ['yape_holder', 'VARCHAR(150) DEFAULT NULL'],
                  ['plin_phone', 'VARCHAR(30) DEFAULT NULL'],
                  ['plin_holder', 'VARCHAR(150) DEFAULT NULL'],
                  ['yape_qr_url', 'VARCHAR(255) DEFAULT NULL'],
                  ['plin_qr_url', 'VARCHAR(255) DEFAULT NULL'],
                  ['logo_url', 'VARCHAR(255) DEFAULT NULL'],
                ];
                for (const [colName, colDef] of extraEmisorCols) {
                  if (!cols.has(colName)) {
                    try {
                      await conn.query(`ALTER TABLE emisor ADD COLUMN \`${colName}\` ${colDef}`);
                      cols.set(colName, colDef.toLowerCase());
                    } catch {
                      // Skip optional column if ALTER is restricted
                    }
                  }
                }
              }

              const em = snapshot.emisor;
              const ok = await upsertDynamic('emisor', cols, ['id'], [
                ['id', 1],
                ['tipodoc', (em.tipodoc || '6').slice(0, 1)],
                ['ruc', (em.ruc || '20601234567').slice(0, 11)],
                ['razon_social', (em.razonSocial || 'EMISOR').slice(0, 150)],
                ['nombre_comercial', (em.nombreComercial || '').slice(0, 150)],
                ['direccion', (em.direccion || 'Lima').slice(0, 200)],
                ['pais', (em.pais || 'PE').slice(0, 100)],
                ['departamento', (em.departamento || 'LIMA').slice(0, 100)],
                ['provincia', (em.provincia || 'LIMA').slice(0, 100)],
                ['distrito', (em.distrito || 'LIMA').slice(0, 100)],
                ['ubigeo', (em.ubigeo || '150101').slice(0, 6)],
                ['telefono', (em.telefono || '').slice(0, 30)],
                ['actividad_economica', (em.actividadEconomica || '').slice(0, 500)],
                ['yape_phone', (em.yapePhone || '').slice(0, 30)],
                ['yape_holder', (em.yapeHolder || '').slice(0, 150)],
                ['plin_phone', (em.plinPhone || '').slice(0, 30)],
                ['plin_holder', (em.plinHolder || '').slice(0, 150)],
                ['yape_qr_url', (em.yapeQrUrl || '').slice(0, 255)],
                ['plin_qr_url', (em.plinQrUrl || '').slice(0, 255)],
                ['logo_url', (em.logoUrl || '').slice(0, 255)],
              ]);
              if (ok) counts.emisor = 1;
            } catch (tblErr) {
              errors.push(`emisor: ${sanitizeMysqlError(tblErr)}`);
            }
          }

          // USUARIOS
          counts.usuarios = 0;
          try {
            let cols = await getCols('usuarios');
            if (cols.size === 0) {
              await conn.query(`
                CREATE TABLE IF NOT EXISTS usuarios (
                  id INT NOT NULL AUTO_INCREMENT,
                  username VARCHAR(50) NOT NULL,
                  password_hash VARCHAR(255) NOT NULL,
                  nombre VARCHAR(100) NOT NULL,
                  email VARCHAR(100) NOT NULL,
                  rol ENUM('superadmin','admin','vendedor') NOT NULL DEFAULT 'vendedor',
                  local_id INT DEFAULT NULL,
                  estado TINYINT(1) NOT NULL DEFAULT 1,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (id),
                  UNIQUE KEY uk_usuarios_username (username)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
              `);
              cols = await getCols('usuarios');
            } else {
              const rolType = cols.get('rol') || '';
              if (rolType.startsWith('enum(') && !rolType.includes("'superadmin'")) {
                try {
                  await conn.query(
                    `ALTER TABLE usuarios MODIFY COLUMN rol ENUM('superadmin','admin','vendedor') NOT NULL DEFAULT 'vendedor'`
                  );
                  cols.set('rol', "enum('superadmin','admin','vendedor')");
                } catch {
                  // Fallback below if ALTER is disallowed
                }
              }
            }

            const supportsSuperadminRole =
              !(cols.get('rol') || '').startsWith('enum(') ||
              (cols.get('rol') || '').includes("'superadmin'");
            const usedEmails = new Set<string>();

            for (const u of snapshot.usuarios) {
              const cleanUsername = u.username.trim().slice(0, 50);
              if (!cleanUsername) continue;
              let safeEmail = (u.email || '').trim().toLowerCase().slice(0, 100);
              if (!safeEmail || usedEmails.has(safeEmail)) {
                safeEmail = `${cleanUsername
                  .toLowerCase()
                  .replace(/[^a-z0-9._-]/g, '_')}@usuarios.local`.slice(0, 100);
              }
              usedEmails.add(safeEmail);

              const safeRol =
                u.rol === 'superadmin'
                  ? supportsSuperadminRole
                    ? 'superadmin'
                    : 'admin'
                  : u.rol === 'admin'
                    ? 'admin'
                    : 'vendedor';
              const safeLocalId = u.localId && validLocalIds.has(u.localId) ? u.localId : null;
              const safeHash = (u.passwordHash || 'pending-setup').slice(0, 255);

              try {
                await upsertDynamic('usuarios', cols, ['id'], [
                  ['id', u.id],
                  ['username', cleanUsername],
                  ['password_hash', safeHash],
                  ['nombre', u.nombre.slice(0, 100)],
                  ['email', safeEmail],
                  ['rol', safeRol],
                  ['local_id', safeLocalId],
                  ['estado', u.estado ? 1 : 0],
                ]);
                counts.usuarios += 1;
              } catch (rowErr) {
                errors.push(`usuarios@${cleanUsername}: ${sanitizeMysqlError(rowErr)}`);
              }
            }
          } catch (tblErr) {
            errors.push(`usuarios: ${sanitizeMysqlError(tblErr)}`);
          }

          // SERIE & CONTROL_CORRELATIVOS
          counts.serie = 0;
          counts.control_correlativos = 0;
          try {
            let cols = await getCols('serie');
            if (cols.size === 0) {
              await conn.query(`
                CREATE TABLE IF NOT EXISTS serie (
                  id INT NOT NULL AUTO_INCREMENT,
                  tipocomp CHAR(2) NOT NULL,
                  serie VARCHAR(8) NOT NULL,
                  correlativo INT NOT NULL DEFAULT 0,
                  local_id INT DEFAULT NULL,
                  PRIMARY KEY (id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
              `);
              cols = await getCols('serie');
            }
            const corrCols = await getCols('control_correlativos');

            for (const s of snapshot.series) {
              try {
                await upsertDynamic('serie', cols, ['id'], [
                  ['id', s.id],
                  ['tipocomp', s.tipocomp.slice(0, 2)],
                  ['serie', s.serie.slice(0, 8)],
                  ['correlativo', Number(s.correlativo || 0)],
                  ['local_id', s.localId && validLocalIds.has(s.localId) ? s.localId : null],
                ]);
                counts.serie += 1;
              } catch (rowErr) {
                errors.push(`serie#${s.serie}: ${sanitizeMysqlError(rowErr)}`);
              }

              if (corrCols.size > 0 && s.serie) {
                try {
                  await upsertDynamic('control_correlativos', corrCols, ['tipo_comprobante', 'serie'], [
                    ['tipo_comprobante', s.tipocomp.slice(0, 2)],
                    ['serie', s.serie.slice(0, 4)],
                    ['ultimo_correlativo', Number(s.correlativo || 0)],
                  ]);
                  counts.control_correlativos += 1;
                } catch (rowErr) {
                  errors.push(`control_correlativos#${s.serie}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`serie: ${sanitizeMysqlError(tblErr)}`);
          }

          // =================================================================
          // C. CLIENTES, PROVEEDORES, TRANSPORTISTAS, CONDUCTORES, VEHÍCULOS
          // =================================================================
          counts.cliente = 0;
          const clienteIdByDoc = new Map<string, number>();
          try {
            const cols = await getCols('cliente');
            if (cols.size > 0) {
              for (const c of snapshot.clientes) {
                try {
                  await upsertDynamic('cliente', cols, ['id'], [
                    ['id', c.id],
                    ['tipodoc', (c.tipodoc || '1').slice(0, 1)],
                    ['nrodoc', c.nrodoc.slice(0, 15)],
                    ['razon_social', c.razonSocial.slice(0, 150)],
                    ['direccion', (c.direccion || '').slice(0, 200)],
                    ['ubigeo', (c.ubigeo || '').slice(0, 6) || null],
                    ['telefono', (c.telefono || '').slice(0, 20)],
                    ['email', (c.email || '').slice(0, 100)],
                  ]);
                  counts.cliente += 1;
                  if (c.nrodoc) clienteIdByDoc.set(c.nrodoc.trim(), c.id);
                } catch (rowErr) {
                  errors.push(`cliente#${c.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`cliente: ${sanitizeMysqlError(tblErr)}`);
          }

          counts.proveedor = 0;
          try {
            const cols = await getCols('proveedor');
            if (cols.size > 0) {
              for (const pr of snapshot.proveedores) {
                try {
                  await upsertDynamic('proveedor', cols, ['id'], [
                    ['id', pr.id],
                    ['tipo_documento', (pr.tipodoc || '6').slice(0, 1)],
                    ['documento', pr.documento.slice(0, 15)],
                    ['nombre', pr.nombre.slice(0, 255)],
                    ['direccion', (pr.direccion || '').slice(0, 255)],
                    ['telefono', (pr.telefono || '').slice(0, 20)],
                    ['email', (pr.email || '').slice(0, 100)],
                  ]);
                  counts.proveedor += 1;
                } catch (rowErr) {
                  errors.push(`proveedor#${pr.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`proveedor: ${sanitizeMysqlError(tblErr)}`);
          }

          counts.transportista = 0;
          try {
            const cols = await getCols('transportista');
            if (cols.size > 0) {
              for (const tr of snapshot.transportistas) {
                try {
                  await upsertDynamic('transportista', cols, ['id'], [
                    ['id', tr.id],
                    ['ruc', tr.ruc.slice(0, 11)],
                    ['razon_social', tr.razonSocial.slice(0, 255)],
                    ['registro_mtc', (tr.registroMtc || '').slice(0, 20)],
                    ['telefono', (tr.telefono || '').slice(0, 30)],
                    ['estado', 1],
                  ]);
                  counts.transportista += 1;
                } catch (rowErr) {
                  errors.push(`transportista#${tr.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`transportista: ${sanitizeMysqlError(tblErr)}`);
          }

          counts.conductores = 0;
          const placasSet = new Set<string>();
          try {
            const cols = await getCols('conductores');
            if (cols.size > 0) {
              for (const cd of snapshot.conductores) {
                const cleanPlaca = (cd.placa || '').trim().toUpperCase().slice(0, 10);
                if (cleanPlaca) placasSet.add(cleanPlaca);
                try {
                  await upsertDynamic('conductores', cols, ['id'], [
                    ['id', cd.id],
                    ['tipo_doc', (cd.tipoDoc || '1').slice(0, 1)],
                    ['nro_doc', cd.nroDoc.slice(0, 15)],
                    ['nombre', cd.nombre.slice(0, 255)],
                    ['licencia', (cd.licencia || 'SIN-LIC').slice(0, 20)],
                    ['placa', cleanPlaca || null],
                  ]);
                  counts.conductores += 1;
                } catch (rowErr) {
                  errors.push(`conductores#${cd.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`conductores: ${sanitizeMysqlError(tblErr)}`);
          }

          for (const g of snapshot.guias) {
            const p = (g.vehiculoPlaca || '').trim().toUpperCase().slice(0, 10);
            if (p) placasSet.add(p);
          }

          counts.vehiculos = 0;
          try {
            const cols = await getCols('vehiculos');
            if (cols.size > 0) {
              for (const placa of placasSet) {
                try {
                  await conn.query(
                    `INSERT INTO vehiculos (placa) VALUES (?) ON DUPLICATE KEY UPDATE placa = VALUES(placa)`,
                    [placa]
                  );
                  counts.vehiculos += 1;
                } catch (rowErr) {
                  errors.push(`vehiculos@${placa}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`vehiculos: ${sanitizeMysqlError(tblErr)}`);
          }

          // =================================================================
          // D. PRODUCTO, STOCK_LOCAL, TIENDA_PRODUCTO_META & TIENDA_CONFIG
          // =================================================================
          counts.producto = 0;
          try {
            const cols = await getCols('producto');
            if (cols.size > 0) {
              for (const p of snapshot.productos) {
                try {
                  const ok = await upsertDynamic('producto', cols, ['codigo'], [
                    ['codigo', p.id],
                    ['codigointerno', p.sku.slice(0, 50)],
                    ['nombre', p.nombre.slice(0, 255)],
                    ['precio', Number(p.precio || 0)],
                    ['unidad', (p.unidad || 'NIU').slice(0, 3)],
                    ['cantidad_presentacion', Math.max(1, Number(p.cantidadPresentacion || 1))],
                    ['stock_actual', Number(p.stockActual || 0)],
                    ['descripcion', p.descripcion || ''],
                    ['categoria', (p.categoria || '').slice(0, 100)],
                    ['imagen', (p.imagen || '').slice(0, 255)],
                    ['estado', p.estado ? 1 : 0],
                  ]);
                  if (ok) counts.producto += 1;
                } catch (rowErr) {
                  errors.push(`producto#${p.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`producto: ${sanitizeMysqlError(tblErr)}`);
          }

          const validProductoIds = new Set<number>();
          const productoIdBySku = new Map<string, number>();
          try {
            const [prodRows] = await conn.query<RowDataPacket[]>(
              'SELECT codigo, codigointerno FROM producto'
            );
            for (const r of prodRows) {
              const cid = Number(r.codigo);
              validProductoIds.add(cid);
              if (r.codigointerno) productoIdBySku.set(String(r.codigointerno), cid);
            }
          } catch {
            // ignore
          }

          const resolveMysqlProductId = (sqliteProductId: number, sku?: string): number | null => {
            if (validProductoIds.has(sqliteProductId)) return sqliteProductId;
            if (sku && productoIdBySku.has(sku)) return productoIdBySku.get(sku)!;
            return null;
          };

          // STOCK_LOCAL & TIENDA_PRODUCTO_META
          counts.stock_local = 0;
          counts.tienda_producto_meta = 0;
          try {
            const stockCols = await getCols('stock_local');
            const metaCols = await getCols('tienda_producto_meta');
            for (const p of snapshot.productos) {
              const mysqlProdId = resolveMysqlProductId(p.id, p.sku);
              if (!mysqlProdId) continue;

              if (stockCols.size > 0 && fallbackLocalId !== null) {
                try {
                  await upsertDynamic('stock_local', stockCols, ['producto_id', 'local_id'], [
                    ['producto_id', mysqlProdId],
                    ['local_id', fallbackLocalId],
                    ['stock', Number(p.stockActual || 0)],
                  ]);
                  counts.stock_local += 1;
                } catch (rowErr) {
                  errors.push(`stock_local#${mysqlProdId}: ${sanitizeMysqlError(rowErr)}`);
                }
              }

              if (metaCols.size > 0) {
                try {
                  await upsertDynamic('tienda_producto_meta', metaCols, ['producto_codigo'], [
                    ['producto_codigo', mysqlProdId],
                    ['brand', (p.brand || 'Mercova').slice(0, 100)],
                    ['compare_at_price', p.compareAtPrice != null ? Number(p.compareAtPrice) : null],
                    ['shipping_label', (p.shippingLabel || 'Envío gratis 24h').slice(0, 120)],
                    ['specs_json', p.specsJson || '[]'],
                    ['variants_json', p.variantsJson || '[]'],
                    ['featured', p.featured ? 1 : 0],
                  ]);
                  counts.tienda_producto_meta += 1;
                } catch (rowErr) {
                  errors.push(`tienda_producto_meta#${mysqlProdId}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`stock_meta: ${sanitizeMysqlError(tblErr)}`);
          }

          // TIENDA_CONFIG
          counts.tienda_config = 0;
          try {
            const cols = await getCols('tienda_config');
            if (cols.size > 0) {
              for (const st of snapshot.settings) {
                if (!st.key) continue;
                try {
                  await upsertDynamic('tienda_config', cols, ['setting_key'], [
                    ['setting_key', st.key.slice(0, 80)],
                    ['setting_value', st.value ?? ''],
                  ]);
                  counts.tienda_config += 1;
                } catch (rowErr) {
                  errors.push(`tienda_config@${st.key}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`tienda_config: ${sanitizeMysqlError(tblErr)}`);
          }

          // =================================================================
          // E. VENTAS, DETALLE, FORMAS DE PAGO & TRACKING EN VIVO
          // =================================================================
          counts.venta = 0;
          try {
            const cols = await getCols('venta');
            if (cols.size > 0) {
              for (const o of snapshot.orders) {
                const codCliente = o.docNumber ? clienteIdByDoc.get(o.docNumber.trim()) ?? null : null;
                const safeEntregaTipo =
                  o.deliveryType.toUpperCase() === 'LOCAL' ? 'LOCAL' : 'DELIVERY';
                const safeLocalId =
                  o.pickupLocalId && validLocalIds.has(o.pickupLocalId)
                    ? o.pickupLocalId
                    : fallbackLocalId;
                const safeEntregaLocalId =
                  o.pickupLocalId && validLocalIds.has(o.pickupLocalId) ? o.pickupLocalId : null;
                const xmlB64 =
                  o.xmlContent && o.xmlContent.length <= 500_000
                    ? Buffer.from(o.xmlContent, 'utf8').toString('base64')
                    : null;

                try {
                  await upsertDynamic('venta', cols, ['id'], [
                    ['id', o.id],
                    ['idemisor', 1],
                    ['tipocomp', (o.tipocomp || '10').slice(0, 2)],
                    ['serie', (o.serie || 'P001').slice(0, 4)],
                    ['correlativo', Number(o.correlativo || o.id)],
                    ['fecha_emision', toMysqlDate(o.createdAt)],
                    ['codmoneda', 'PEN'],
                    ['op_gravadas', Number(o.opGravadas || 0)],
                    ['igv', Number(o.igvAmount || 0)],
                    ['total', Number(o.total || 0)],
                    ['codcliente', codCliente],
                    ['nombrexml', (o.xmlFilename || '').slice(0, 100) || null],
                    ['xmlbase64', xmlB64],
                    ['forma_pago', (o.paymentMethod || 'Contado').slice(0, 50)],
                    ['monto_pendiente', Number(o.balanceDue || 0)],
                    ['estado_sunat', (o.estadoSunat || 'pendiente').slice(0, 20)],
                    ['es_proforma', o.tipocomp === '10' ? 1 : 0],
                    ['tipo_destino', (o.receiptType || '03').slice(0, 2)],
                    ['venta_convertida_id', o.ventaConvertidaId],
                    ['proforma_origen_id', o.proformaOrigenId],
                    ['local_id', safeLocalId],
                    ['entrega_tipo', safeEntregaTipo],
                    ['entrega_local_id', safeEntregaLocalId],
                    ['entrega_detalle', (o.shippingAddress || '').slice(0, 255)],
                    ['pago_verificado', o.pagoVerificado ? 1 : 0],
                  ]);
                  counts.venta += 1;
                } catch (rowErr) {
                  errors.push(`venta#${o.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`venta: ${sanitizeMysqlError(tblErr)}`);
          }

          const validVentaIds = new Set<number>();
          try {
            const [ventaRows] = await conn.query<RowDataPacket[]>('SELECT id FROM venta');
            for (const r of ventaRows) validVentaIds.add(Number(r.id));
          } catch {
            // ignore
          }

          // DETALLE DE VENTAS
          counts.detalle = 0;
          try {
            const cols = await getCols('detalle');
            if (cols.size > 0) {
              const itemIndexByOrder = new Map<number, number>();
              for (const it of snapshot.orderItems) {
                if (!validVentaIds.has(it.orderId)) continue;
                const itemIdx = (itemIndexByOrder.get(it.orderId) || 0) + 1;
                itemIndexByOrder.set(it.orderId, itemIdx);
                const qty = Number(it.quantity || 1);
                const precioUnit = Number(it.unitPrice || 0);
                const valorUnit = Number((precioUnit / 1.18).toFixed(4));
                const importeTotal = Number((precioUnit * qty).toFixed(2));
                const valorTotal = Number((importeTotal / 1.18).toFixed(2));
                const igvVal = Number((importeTotal - valorTotal).toFixed(2));
                const factor = Math.max(1, Number(it.unitFactor || 1));
                const cantBase = Number(it.baseQuantity || qty * factor);

                try {
                  await upsertDynamic('detalle', cols, ['id'], [
                    ['id', it.id],
                    ['idventa', it.orderId],
                    ['item', itemIdx],
                    ['idproducto', it.productId],
                    ['cantidad', qty],
                    ['valor_unitario', valorUnit],
                    ['precio_unitario', precioUnit],
                    ['igv', igvVal],
                    ['porcentaje_igv', 18],
                    ['valor_total', valorTotal],
                    ['importe_total', importeTotal],
                    ['unidad', (it.unitCode || 'NIU').slice(0, 3)],
                    ['factor_unidad', factor],
                    ['cantidad_base', cantBase],
                  ]);
                  counts.detalle += 1;
                } catch (rowErr) {
                  errors.push(`detalle#${it.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`detalle: ${sanitizeMysqlError(tblErr)}`);
          }

          // VENTA_FORMAS_PAGO
          counts.venta_formas_pago = 0;
          try {
            const cols = await getCols('venta_formas_pago');
            if (cols.size > 0) {
              for (const fp of snapshot.ventaFormasPago) {
                if (!validVentaIds.has(fp.orderId)) continue;
                try {
                  await upsertDynamic('venta_formas_pago', cols, ['id'], [
                    ['id', fp.id],
                    ['venta_id', fp.orderId],
                    ['forma', (fp.forma || 'Efectivo').slice(0, 40)],
                    ['monto', Number(fp.monto || 0)],
                    ['nro_operacion', (fp.nroOperacion || '').slice(0, 60) || null],
                  ]);
                  counts.venta_formas_pago += 1;
                } catch (rowErr) {
                  errors.push(`venta_formas_pago#${fp.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`venta_formas_pago: ${sanitizeMysqlError(tblErr)}`);
          }

          // TIENDA_TRACKING & TIENDA_TRACKING_EVENTOS
          counts.tienda_tracking = 0;
          try {
            const cols = await getCols('tienda_tracking');
            if (cols.size > 0) {
              for (const o of snapshot.orders) {
                if (!validVentaIds.has(o.id) || !o.trackingCode) continue;
                try {
                  await upsertDynamic('tienda_tracking', cols, ['venta_id'], [
                    ['venta_id', o.id],
                    ['tracking_code', o.trackingCode.slice(0, 40)],
                    ['status', normalizeTrackingStatus(o.status)],
                    ['courier', (o.courier || 'Mercova Express GPS').slice(0, 120)],
                    ['estimated_delivery', (o.estimatedDelivery || '').slice(0, 120)],
                    ['shipping_district', (o.shippingDistrict || '').slice(0, 120)],
                    ['shipping_reference', (o.shippingReference || '').slice(0, 255)],
                    ['payment_method', (o.paymentMethod || 'contra_entrega').slice(0, 30)],
                    ['payment_details', (o.paymentDetails || '').slice(0, 255)],
                    ['shipping_cost', Number(o.shippingCost || 0)],
                    ['paid_upfront', Number(o.paidUpfront || 0)],
                    ['balance_due', Number(o.balanceDue || 0)],
                  ]);
                  counts.tienda_tracking += 1;
                } catch (rowErr) {
                  errors.push(`tienda_tracking#${o.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`tienda_tracking: ${sanitizeMysqlError(tblErr)}`);
          }

          counts.tienda_tracking_eventos = 0;
          try {
            const cols = await getCols('tienda_tracking_eventos');
            if (cols.size > 0) {
              for (const ev of snapshot.trackingEvents) {
                if (!validVentaIds.has(ev.orderId)) continue;
                try {
                  await upsertDynamic('tienda_tracking_eventos', cols, ['id'], [
                    ['id', ev.id],
                    ['venta_id', ev.orderId],
                    ['status', normalizeTrackingStatus(ev.status)],
                    ['title', (ev.title || 'Actualización').slice(0, 180)],
                    ['location', (ev.location || 'Lima').slice(0, 180)],
                    ['description', (ev.description || '').slice(0, 500)],
                    ['courier', (ev.courier || 'Mercova Express').slice(0, 120)],
                    ['progress_percent', Math.max(0, Math.min(100, Math.round(ev.progressPercent || 0)))],
                    ['timestamp', toMysqlDateTime(ev.timestamp)],
                  ]);
                  counts.tienda_tracking_eventos += 1;
                } catch (rowErr) {
                  errors.push(`tienda_tracking_eventos#${ev.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`tienda_tracking_eventos: ${sanitizeMysqlError(tblErr)}`);
          }

          // =================================================================
          // F. CRÉDITOS, CUOTAS Y PAGOS
          // =================================================================
          counts.credito = 0;
          try {
            const cols = await getCols('credito');
            if (cols.size > 0) {
              for (const cr of snapshot.creditos) {
                const rawFrec = (cr.frecuencia || 'mensual').toLowerCase();
                const safeFrec = ['semanal', 'quincenal', 'mensual'].includes(rawFrec)
                  ? rawFrec
                  : 'mensual';
                const rawEst = (cr.estado || 'activo').toLowerCase();
                const safeEst = ['activo', 'pagado', 'anulado'].includes(rawEst) ? rawEst : 'activo';
                try {
                  await upsertDynamic('credito', cols, ['id'], [
                    ['id', cr.id],
                    ['id_venta', cr.orderId],
                    ['fecha_credito', toMysqlDate(cr.fechaCredito)],
                    ['monto_total', Number(cr.montoTotal || 0)],
                    ['cuota_inicial', Number(cr.cuotaInicial || 0)],
                    ['saldo_pendiente', Number(cr.saldoPendiente || 0)],
                    ['moneda', (cr.moneda || 'PEN').slice(0, 3)],
                    ['frecuencia', safeFrec],
                    ['num_cuotas', Math.max(1, Number(cr.numCuotas || 1))],
                    ['estado', safeEst],
                  ]);
                  counts.credito += 1;
                } catch (rowErr) {
                  errors.push(`credito#${cr.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`credito: ${sanitizeMysqlError(tblErr)}`);
          }

          counts.cuota_credito = 0;
          try {
            const cols = await getCols('cuota_credito');
            if (cols.size > 0) {
              for (const cc of snapshot.cuotasCredito) {
                const rawEst = (cc.estado || 'pendiente').toLowerCase();
                const safeEst = ['pendiente', 'pagada', 'amortizada', 'anulada'].includes(rawEst)
                  ? rawEst
                  : 'pendiente';
                try {
                  await upsertDynamic('cuota_credito', cols, ['id'], [
                    ['id', cc.id],
                    ['id_credito', cc.creditoId],
                    ['numero', Number(cc.numero || 1)],
                    ['fecha_vencimiento', toMysqlDate(cc.fechaVencimiento)],
                    ['monto', Number(cc.monto || 0)],
                    ['saldo_restante', Number(cc.saldoRestante || 0)],
                    ['estado', safeEst],
                  ]);
                  counts.cuota_credito += 1;
                } catch (rowErr) {
                  errors.push(`cuota_credito#${cc.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`cuota_credito: ${sanitizeMysqlError(tblErr)}`);
          }

          counts.pagos_recibidos = 0;
          counts.pagos = 0;
          try {
            const prCols = await getCols('pagos_recibidos');
            const pgCols = await getCols('pagos');
            for (const p of snapshot.pagosRecibidos) {
              const rawTipo = (p.tipo || 'CONTADO').toUpperCase();
              const prTipo =
                rawTipo === 'CONTADO'
                  ? 'contado'
                  : rawTipo === 'ADELANTO' || rawTipo === 'CUOTA_INICIAL'
                    ? 'adelanto'
                    : 'cuota';
              const pgTipo =
                rawTipo === 'CONTADO'
                  ? 'contado'
                  : rawTipo === 'ADELANTO' || rawTipo === 'CUOTA_INICIAL'
                    ? 'cuota_inicial'
                    : rawTipo === 'AMORTIZACION'
                      ? 'amortizacion'
                      : 'cuota_completa';
              const rawEst = (p.estado || 'activo').toLowerCase();
              const pgEstado =
                rawEst === 'anulado' ? 'anulado' : rawEst === 'eliminado' ? 'eliminado' : 'activo';

              if (prCols.size > 0) {
                try {
                  await upsertDynamic('pagos_recibidos', prCols, ['id'], [
                    ['id', p.id],
                    ['id_venta', p.orderId],
                    ['fecha_pago', toMysqlDate(p.fechaPago)],
                    ['monto', Number(p.monto || 0)],
                    ['tipo_pago', prTipo],
                    ['metodo_pago', (p.metodoPago || 'Efectivo').slice(0, 40)],
                    ['comprobante', (p.comprobanteRef || '').slice(0, 50) || null],
                    ['cliente_nombre', (p.clienteNombre || '').slice(0, 255)],
                    ['cliente_doc', (p.clienteDoc || '').slice(0, 20)],
                    ['moneda', (p.moneda || 'PEN').slice(0, 3)],
                    ['observacion', p.observacion || ''],
                  ]);
                  counts.pagos_recibidos += 1;
                } catch (rowErr) {
                  errors.push(`pagos_recibidos#${p.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }

              if (pgCols.size > 0) {
                try {
                  await upsertDynamic('pagos', pgCols, ['id'], [
                    ['id', p.id],
                    ['id_venta', p.orderId],
                    ['id_credito', p.creditoId],
                    ['id_cuota_credito', p.cuotaId],
                    ['fecha_pago', toMysqlDate(p.fechaPago)],
                    ['monto', Number(p.monto || 0)],
                    ['tipo_pago', pgTipo],
                    ['comprobante', (p.comprobanteRef || '').slice(0, 50) || null],
                    ['cliente_nombre', (p.clienteNombre || '').slice(0, 255)],
                    ['cliente_doc', (p.clienteDoc || '').slice(0, 20)],
                    ['moneda', (p.moneda || 'PEN').slice(0, 3)],
                    ['observacion', p.observacion || ''],
                    ['estado', pgEstado],
                  ]);
                  counts.pagos += 1;
                } catch (rowErr) {
                  errors.push(`pagos#${p.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`pagos: ${sanitizeMysqlError(tblErr)}`);
          }

          // =================================================================
          // G. COMPRAS, KARDEX Y TRASLADOS
          // =================================================================
          counts.compra = 0;
          try {
            const cols = await getCols('compra');
            if (cols.size > 0) {
              for (const cp of snapshot.compras) {
                const safeLocalId = validLocalIds.has(cp.localId) ? cp.localId : fallbackLocalId;
                try {
                  await upsertDynamic('compra', cols, ['id'], [
                    ['id', cp.id],
                    ['tipo_documento', (cp.tipoDocumento || 'FACTURA').slice(0, 20)],
                    ['serie', (cp.serie || '').slice(0, 10)],
                    ['numero', (cp.numero || '').slice(0, 20)],
                    ['fecha_emision', toMysqlDate(cp.fechaEmision)],
                    ['proveedor_id', cp.proveedorId],
                    ['proveedor_nombre', (cp.proveedorNombre || '').slice(0, 255)],
                    ['proveedor_doc', (cp.proveedorDoc || '').slice(0, 20)],
                    ['moneda', (cp.moneda || 'PEN').slice(0, 3)],
                    ['total_gravadas', Number(cp.totalGravadas || 0)],
                    ['igv', Number(cp.igv || 0)],
                    ['total', Number(cp.total || 0)],
                    ['observaciones', cp.observaciones || ''],
                    ['local_id', safeLocalId],
                  ]);
                  counts.compra += 1;
                } catch (rowErr) {
                  errors.push(`compra#${cp.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`compra: ${sanitizeMysqlError(tblErr)}`);
          }

          counts.compra_detalle = 0;
          try {
            const cols = await getCols('compra_detalle');
            if (cols.size > 0) {
              for (const cd of snapshot.compraDetalle) {
                try {
                  await upsertDynamic('compra_detalle', cols, ['id'], [
                    ['id', cd.id],
                    ['compra_id', cd.compraId],
                    ['producto_id', cd.productId],
                    ['cantidad', Number(cd.cantidad || 0)],
                    ['precio_unitario', Number(cd.precioSinIgv || 0)],
                    ['precio_con_igv', Number(cd.precioConIgv || 0)],
                    ['igv', Number(cd.igv || 0)],
                    ['total', Number(cd.total || 0)],
                    ['unidad', 'NIU'],
                    ['factor_unidad', 1],
                    ['cantidad_base', Number(cd.cantidad || 0)],
                  ]);
                  counts.compra_detalle += 1;
                } catch (rowErr) {
                  errors.push(`compra_detalle#${cd.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`compra_detalle: ${sanitizeMysqlError(tblErr)}`);
          }

          counts.kardex_movimientos = 0;
          try {
            const cols = await getCols('kardex_movimientos');
            if (cols.size > 0) {
              for (const km of snapshot.kardex) {
                const safeTipo =
                  km.tipoMovimiento.toUpperCase() === 'SALIDA' ? 'SALIDA' : 'ENTRADA';
                const safeLocalId = validLocalIds.has(km.localId) ? km.localId : fallbackLocalId;
                try {
                  await upsertDynamic('kardex_movimientos', cols, ['id'], [
                    ['id', km.id],
                    ['product_id', km.productId],
                    ['local_id', safeLocalId ?? 1],
                    ['tipo_movimiento', safeTipo],
                    ['origen', (km.origen || 'SISTEMA').slice(0, 40)],
                    ['documento_ref', (km.documentoRef || '').slice(0, 60)],
                    ['detalle', (km.detalle || '').slice(0, 255)],
                    ['cantidad', Number(km.cantidad || 0)],
                    ['costo_unitario', Number(km.costoUnitario || 0)],
                    ['saldo_posterior', Number(km.saldoPosterior || 0)],
                  ]);
                  counts.kardex_movimientos += 1;
                } catch (rowErr) {
                  errors.push(`kardex#${km.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`kardex_movimientos: ${sanitizeMysqlError(tblErr)}`);
          }

          counts.traslado = 0;
          try {
            const cols = await getCols('traslado');
            if (cols.size > 0) {
              for (const t of snapshot.traslados) {
                if (!validLocalIds.has(t.origenLocalId) || !validLocalIds.has(t.destinoLocalId)) {
                  continue;
                }
                const safeEst = t.estado.toUpperCase() === 'ANULADO' ? 'ANULADO' : 'ACTIVO';
                try {
                  await upsertDynamic('traslado', cols, ['id'], [
                    ['id', t.id],
                    ['fecha', toMysqlDate(t.fecha)],
                    ['local_origen_id', t.origenLocalId],
                    ['local_destino_id', t.destinoLocalId],
                    ['observacion', (t.observaciones || '').slice(0, 255)],
                    ['estado', safeEst],
                  ]);
                  counts.traslado += 1;
                } catch (rowErr) {
                  errors.push(`traslado#${t.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`traslado: ${sanitizeMysqlError(tblErr)}`);
          }

          const validTrasladoIds = new Set<number>();
          try {
            const [trRows] = await conn.query<RowDataPacket[]>('SELECT id FROM traslado');
            for (const r of trRows) validTrasladoIds.add(Number(r.id));
          } catch {
            // ignore
          }

          counts.traslado_detalle = 0;
          try {
            const cols = await getCols('traslado_detalle');
            if (cols.size > 0) {
              for (const td of snapshot.trasladoDetalle) {
                const mysqlProdId = resolveMysqlProductId(td.productId);
                if (!validTrasladoIds.has(td.trasladoId) || !mysqlProdId) continue;
                try {
                  await upsertDynamic('traslado_detalle', cols, ['id'], [
                    ['id', td.id],
                    ['traslado_id', td.trasladoId],
                    ['producto_id', mysqlProdId],
                    ['cantidad', Number(td.cantidad || 0)],
                    ['unidad', 'NIU'],
                  ]);
                  counts.traslado_detalle += 1;
                } catch (rowErr) {
                  errors.push(`traslado_detalle#${td.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`traslado_detalle: ${sanitizeMysqlError(tblErr)}`);
          }

          // =================================================================
          // H. GUÍAS DE REMISIÓN Y NOTAS DE CRÉDITO SUNAT
          // =================================================================
          counts.guia_remision = 0;
          const emisorRuc = (snapshot.emisor?.ruc || '20601234567').slice(0, 11);
          const emisorRazon = (snapshot.emisor?.razonSocial || 'EMISOR').slice(0, 255);
          try {
            const cols = await getCols('guia_remision');
            if (cols.size > 0) {
              for (const g of snapshot.guias) {
                const safeMod =
                  g.modalidadTransporte.toUpperCase() === 'PUBLICO' ? 'PUBLICO' : 'PRIVADO';
                const xmlB64 =
                  g.xmlContent && g.xmlContent.length <= 500_000
                    ? Buffer.from(g.xmlContent, 'utf8').toString('base64')
                    : null;
                try {
                  await upsertDynamic('guia_remision', cols, ['id'], [
                    ['id', g.id],
                    ['idemisor', 1],
                    ['serie', (g.serie || 'T001').slice(0, 4)],
                    ['correlativo', Number(g.correlativo || g.id)],
                    ['fecha_emision', toMysqlDate(g.fechaEmision)],
                    ['hora_emision', toMysqlTime(g.horaEmision)],
                    ['codmotivo', (g.codmotivo || '01').slice(0, 5)],
                    ['descripcion_motivo', (g.descripcionMotivo || 'Venta').slice(0, 255)],
                    ['modalidad_transporte', safeMod],
                    ['fecha_traslado', toMysqlDate(g.fechaTraslado)],
                    ['peso_total', Number(g.pesoTotal || 1)],
                    ['unidad_peso', (g.unidadPeso || 'KGM').slice(0, 3)],
                    ['num_bultos', g.numBultos],
                    ['ruc_remitente', emisorRuc],
                    ['razon_social_remitente', emisorRazon],
                    ['tipodoc_destinatario', (g.tipodocDestinatario || '6').slice(0, 1)],
                    ['ruc_destinatario', (g.rucDestinatario || '').slice(0, 15)],
                    ['razon_social_destinatario', (g.razonSocialDestinatario || '').slice(0, 255)],
                    ['ubigeo_partida', (g.ubigeoPartida || '150101').slice(0, 6)],
                    ['direccion_partida', (g.direccionPartida || '').slice(0, 255)],
                    ['ubigeo_llegada', (g.ubigeoLlegada || '150101').slice(0, 6)],
                    ['direccion_llegada', (g.direccionLlegada || '').slice(0, 255)],
                    ['doc_referencia_tipo', (g.docReferenciaTipo || '').slice(0, 2) || null],
                    ['doc_referencia_serie', (g.docReferenciaSerie || '').slice(0, 4) || null],
                    ['doc_referencia_numero', g.docReferenciaNumero],
                    ['transportista_ruc', (g.transportistaRuc || '').slice(0, 11) || null],
                    ['transportista_razon_social', (g.transportistaRazonSocial || '').slice(0, 255) || null],
                    ['vehiculo_placa', (g.vehiculoPlaca || '').slice(0, 10) || null],
                    ['conductor_tipo_doc', (g.conductorTipoDoc || '').slice(0, 1) || null],
                    ['conductor_nro_doc', (g.conductorNroDoc || '').slice(0, 15) || null],
                    ['conductor_nombre', (g.conductorNombre || '').slice(0, 255) || null],
                    ['conductor_licencia', (g.conductorLicencia || '').slice(0, 20) || null],
                    ['estado_sunat', (g.estadoSunat || 'aceptada').slice(0, 20)],
                    ['nombrexml', (g.xmlFilename || '').slice(0, 100) || null],
                    ['xmlbase64', xmlB64],
                  ]);
                  counts.guia_remision += 1;
                } catch (rowErr) {
                  errors.push(`guia_remision#${g.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`guia_remision: ${sanitizeMysqlError(tblErr)}`);
          }

          const validGuiaIds = new Set<number>();
          try {
            const [gRows] = await conn.query<RowDataPacket[]>('SELECT id FROM guia_remision');
            for (const r of gRows) validGuiaIds.add(Number(r.id));
          } catch {
            // ignore
          }

          counts.guia_remision_detalle = 0;
          try {
            const cols = await getCols('guia_remision_detalle');
            if (cols.size > 0) {
              for (const gd of snapshot.guiaDetalle) {
                if (!validGuiaIds.has(gd.guiaId)) continue;
                try {
                  await upsertDynamic('guia_remision_detalle', cols, ['id'], [
                    ['id', gd.id],
                    ['guia_id', gd.guiaId],
                    ['item', Number(gd.item || 1)],
                    ['codigo_producto', (gd.codigoProducto || 'ITEM').slice(0, 30)],
                    ['descripcion', (gd.descripcion || '').slice(0, 255)],
                    ['cantidad', Number(gd.cantidad || 1)],
                    ['unidad', (gd.unidad || 'NIU').slice(0, 3)],
                  ]);
                  counts.guia_remision_detalle += 1;
                } catch (rowErr) {
                  errors.push(`guia_remision_detalle#${gd.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`guia_remision_detalle: ${sanitizeMysqlError(tblErr)}`);
          }

          counts.nota_credito = 0;
          try {
            const cols = await getCols('nota_credito');
            if (cols.size > 0) {
              for (const nc of snapshot.notasCredito) {
                const codCliente = nc.docNumber
                  ? clienteIdByDoc.get(nc.docNumber.trim()) ?? null
                  : null;
                try {
                  await upsertDynamic('nota_credito', cols, ['id'], [
                    ['id', nc.id],
                    ['idemisor', 1],
                    ['tipocomp', '07'],
                    ['serie', (nc.serie || 'FC01').slice(0, 4)],
                    ['correlativo', Number(nc.correlativo || nc.id)],
                    ['fecha_emision', toMysqlDate(nc.fechaEmision)],
                    ['codmoneda', (nc.codmoneda || 'PEN').slice(0, 3)],
                    ['op_gravadas', Number(nc.opGravadas || 0)],
                    ['igv', Number(nc.igv || 0)],
                    ['total', Number(nc.total || 0)],
                    ['codcliente', codCliente],
                    ['tipocomp_ref', (nc.tipocompRef || '03').slice(0, 2)],
                    ['serie_ref', (nc.serieRef || 'B001').slice(0, 4)],
                    ['correlativo_ref', Number(nc.correlativoRef || 1)],
                    ['codmotivo', (nc.codmotivo || '01').slice(0, 5)],
                    ['nombrexml', (nc.xmlFilename || '').slice(0, 100) || null],
                  ]);
                  counts.nota_credito += 1;
                } catch (rowErr) {
                  errors.push(`nota_credito#${nc.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`nota_credito: ${sanitizeMysqlError(tblErr)}`);
          }

          const validNotaCreditoIds = new Set<number>();
          try {
            const [ncRows] = await conn.query<RowDataPacket[]>('SELECT id FROM nota_credito');
            for (const r of ncRows) validNotaCreditoIds.add(Number(r.id));
          } catch {
            // ignore
          }

          counts.nota_credito_detalle = 0;
          try {
            const cols = await getCols('nota_credito_detalle');
            if (cols.size > 0) {
              for (const ncd of snapshot.notaCreditoDetalle) {
                if (!validNotaCreditoIds.has(ncd.notaId)) continue;
                try {
                  await upsertDynamic('nota_credito_detalle', cols, ['id'], [
                    ['id', ncd.id],
                    ['idnc', ncd.notaId],
                    ['item', Number(ncd.item || 1)],
                    ['idproducto', ncd.productId],
                    ['cantidad', Number(ncd.cantidad || 1)],
                    ['valor_unitario', Number(ncd.valorUnitario || 0)],
                    ['precio_unitario', Number(ncd.precioUnitario || 0)],
                    ['igv', Number(ncd.igv || 0)],
                    ['porcentaje_igv', 18],
                    ['valor_total', Number(ncd.valorTotal || 0)],
                    ['importe_total', Number(ncd.importeTotal || 0)],
                    ['unidad', (ncd.unidad || 'NIU').slice(0, 3)],
                  ]);
                  counts.nota_credito_detalle += 1;
                } catch (rowErr) {
                  errors.push(`nota_credito_detalle#${ncd.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`nota_credito_detalle: ${sanitizeMysqlError(tblErr)}`);
          }

          // =================================================================
          // I. SEGURIDAD (LOGIN_INTENTOS), LIBRO DE RECLAMACIONES Y CAJA
          // =================================================================
          counts.login_intentos = 0;
          try {
            const cols = await getCols('login_intentos');
            if (cols.size > 0) {
              for (const li of snapshot.loginIntentos) {
                if (!li.scopeKey) continue;
                const parts = li.scopeKey.split(':');
                const ipVal = (parts[0] === 'ip' ? parts[1] || 'local' : parts[0] || 'local').slice(
                  0,
                  45
                );
                const userVal = (parts.slice(1).join(':') || li.scopeKey).slice(0, 100);
                const lockDt =
                  li.lockedUntil && li.lockedUntil > 0
                    ? toMysqlDateTime(new Date(li.lockedUntil).toISOString())
                    : null;
                try {
                  await upsertDynamic('login_intentos', cols, ['ip', 'username'], [
                    ['ip', ipVal],
                    ['username', userVal],
                    ['intentos', Math.max(1, Number(li.failedCount || 1))],
                    ['bloqueado_hasta', lockDt],
                  ]);
                  counts.login_intentos += 1;
                } catch (rowErr) {
                  errors.push(`login_intentos: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`login_intentos: ${sanitizeMysqlError(tblErr)}`);
          }

          // RECLAMACIONES (Libro de Reclamaciones INDECOPI)
          counts.reclamaciones = 0;
          try {
            await conn.query(`
              CREATE TABLE IF NOT EXISTS reclamaciones (
                id INT NOT NULL PRIMARY KEY,
                codigo VARCHAR(40) NOT NULL,
                tipo_doc CHAR(1) NOT NULL DEFAULT '1',
                nro_doc VARCHAR(20) NOT NULL,
                nombre_completo VARCHAR(180) NOT NULL,
                domicilio VARCHAR(255) NOT NULL,
                telefono VARCHAR(30) NOT NULL,
                email VARCHAR(120) NOT NULL,
                es_menor TINYINT(1) NOT NULL DEFAULT 0,
                apoderado VARCHAR(180) NOT NULL DEFAULT '',
                bien_tipo VARCHAR(20) NOT NULL DEFAULT 'PRODUCTO',
                monto_reclamado DECIMAL(12,2) NOT NULL DEFAULT 0.00,
                nro_pedido VARCHAR(60) NOT NULL DEFAULT '',
                descripcion_bien TEXT NOT NULL,
                tipo VARCHAR(20) NOT NULL DEFAULT 'RECLAMO',
                detalle TEXT NOT NULL,
                pedido_consumidor TEXT NOT NULL,
                estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
                respuesta_proveedor TEXT,
                fecha_respuesta VARCHAR(40) DEFAULT NULL,
                created_at VARCHAR(40) NOT NULL DEFAULT ''
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            `);
            const cols = await getCols('reclamaciones');
            for (const rec of snapshot.reclamaciones) {
              try {
                await upsertDynamic('reclamaciones', cols, ['id'], [
                  ['id', rec.id],
                  ['codigo', rec.codigo.slice(0, 40)],
                  ['tipo_doc', (rec.tipoDoc || '1').slice(0, 1)],
                  ['nro_doc', rec.nroDoc.slice(0, 20)],
                  ['nombre_completo', rec.nombreCompleto.slice(0, 180)],
                  ['domicilio', rec.domicilio.slice(0, 255)],
                  ['telefono', rec.telefono.slice(0, 30)],
                  ['email', rec.email.slice(0, 120)],
                  ['es_menor', rec.esMenor ? 1 : 0],
                  ['apoderado', (rec.apoderado || '').slice(0, 180)],
                  ['bien_tipo', (rec.bienTipo || 'PRODUCTO').slice(0, 20)],
                  ['monto_reclamado', Number(rec.montoReclamado || 0)],
                  ['nro_pedido', (rec.nroPedido || '').slice(0, 60)],
                  ['descripcion_bien', rec.descripcionBien || ''],
                  ['tipo', (rec.tipo || 'RECLAMO').slice(0, 20)],
                  ['detalle', rec.detalle || ''],
                  ['pedido_consumidor', rec.pedidoConsumidor || ''],
                  ['estado', (rec.estado || 'PENDIENTE').slice(0, 20)],
                  ['respuesta_proveedor', rec.respuestaProveedor || ''],
                  ['fecha_respuesta', rec.fechaRespuesta ? rec.fechaRespuesta.slice(0, 40) : null],
                  ['created_at', (rec.createdAt || '').slice(0, 40)],
                ]);
                counts.reclamaciones += 1;
              } catch (rowErr) {
                errors.push(`reclamaciones#${rec.id}: ${sanitizeMysqlError(rowErr)}`);
              }
            }
          } catch (tblErr) {
            errors.push(`reclamaciones: ${sanitizeMysqlError(tblErr)}`);
          }

          // CAJA CATEGORÍAS, SESIONES & MOVIMIENTOS
          counts.caja_categorias = 0;
          counts.caja_sesiones = 0;
          counts.caja_movimientos = 0;
          try {
            await conn.query(`
              CREATE TABLE IF NOT EXISTS caja_categorias (
                id INT NOT NULL PRIMARY KEY,
                tipo VARCHAR(20) NOT NULL,
                nombre VARCHAR(120) NOT NULL
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            `);
            await conn.query(`
              CREATE TABLE IF NOT EXISTS caja_sesiones (
                id INT NOT NULL PRIMARY KEY,
                codigo VARCHAR(40) NOT NULL,
                local_id INT NOT NULL DEFAULT 1,
                usuario_apertura VARCHAR(120) NOT NULL DEFAULT '',
                usuario_cierre VARCHAR(120) NOT NULL DEFAULT '',
                fecha_apertura VARCHAR(40) NOT NULL DEFAULT '',
                fecha_cierre VARCHAR(40) DEFAULT NULL,
                monto_inicial DECIMAL(12,2) NOT NULL DEFAULT 0.00,
                total_ingresos_pedidos DECIMAL(12,2) NOT NULL DEFAULT 0.00,
                cantidad_pedidos_atendidos INT NOT NULL DEFAULT 0,
                total_ingresos_manuales DECIMAL(12,2) NOT NULL DEFAULT 0.00,
                total_egresos DECIMAL(12,2) NOT NULL DEFAULT 0.00,
                monto_esperado DECIMAL(12,2) NOT NULL DEFAULT 0.00,
                monto_cierre_real DECIMAL(12,2) DEFAULT NULL,
                diferencia DECIMAL(12,2) NOT NULL DEFAULT 0.00,
                estado VARCHAR(20) NOT NULL DEFAULT 'ABIERTA',
                observaciones_apertura TEXT,
                observaciones_cierre TEXT
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            `);
            await conn.query(`
              CREATE TABLE IF NOT EXISTS caja_movimientos (
                id INT NOT NULL PRIMARY KEY,
                caja_id INT NOT NULL,
                tipo VARCHAR(20) NOT NULL,
                categoria_nombre VARCHAR(120) NOT NULL,
                concepto VARCHAR(255) NOT NULL,
                metodo_pago VARCHAR(40) NOT NULL DEFAULT 'efectivo',
                monto DECIMAL(12,2) NOT NULL DEFAULT 0.00,
                comprobante_ref VARCHAR(120) NOT NULL DEFAULT '',
                adjunto_url VARCHAR(255) NOT NULL DEFAULT '',
                adjunto_nombre VARCHAR(160) NOT NULL DEFAULT '',
                adjunto_tipo VARCHAR(20) NOT NULL DEFAULT '',
                usuario_registro VARCHAR(120) NOT NULL DEFAULT '',
                created_at VARCHAR(40) NOT NULL DEFAULT ''
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            `);

            for (const cat of snapshot.cajaCategorias) {
              await conn.query(
                `INSERT INTO caja_categorias (id, tipo, nombre) VALUES (?, ?, ?)
                 ON DUPLICATE KEY UPDATE tipo = VALUES(tipo), nombre = VALUES(nombre)`,
                [cat.id, cat.tipo.slice(0, 20), cat.nombre.slice(0, 120)]
              );
              counts.caja_categorias += 1;
            }

            for (const cs of snapshot.cajaSesiones) {
              await conn.query(
                `INSERT INTO caja_sesiones (
                   id, codigo, local_id, usuario_apertura, usuario_cierre, fecha_apertura, fecha_cierre,
                   monto_inicial, total_ingresos_pedidos, cantidad_pedidos_atendidos,
                   total_ingresos_manuales, total_egresos, monto_esperado, monto_cierre_real,
                   diferencia, estado, observaciones_apertura, observaciones_cierre
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                   codigo = VALUES(codigo),
                   local_id = VALUES(local_id),
                   usuario_cierre = VALUES(usuario_cierre),
                   fecha_cierre = VALUES(fecha_cierre),
                   monto_inicial = VALUES(monto_inicial),
                   total_ingresos_pedidos = VALUES(total_ingresos_pedidos),
                   cantidad_pedidos_atendidos = VALUES(cantidad_pedidos_atendidos),
                   total_ingresos_manuales = VALUES(total_ingresos_manuales),
                   total_egresos = VALUES(total_egresos),
                   monto_esperado = VALUES(monto_esperado),
                   monto_cierre_real = VALUES(monto_cierre_real),
                   diferencia = VALUES(diferencia),
                   estado = VALUES(estado),
                   observaciones_apertura = VALUES(observaciones_apertura),
                   observaciones_cierre = VALUES(observaciones_cierre)`,
                [
                  cs.id,
                  cs.codigo.slice(0, 40),
                  cs.localId,
                  cs.usuarioApertura.slice(0, 120),
                  cs.usuarioCierre.slice(0, 120),
                  cs.fechaApertura.slice(0, 40),
                  cs.fechaCierre ? cs.fechaCierre.slice(0, 40) : null,
                  cs.montoInicial,
                  cs.totalIngresosPedidos,
                  cs.cantidadPedidosAtendidos,
                  cs.totalIngresosManuales,
                  cs.totalEgresos,
                  cs.montoEsperado,
                  cs.montoCierreReal,
                  cs.diferencia,
                  cs.estado.slice(0, 20),
                  cs.observacionesApertura,
                  cs.observacionesCierre,
                ]
              );
              counts.caja_sesiones += 1;
            }

            for (const cm of snapshot.cajaMovimientos) {
              await conn.query(
                `INSERT INTO caja_movimientos (
                   id, caja_id, tipo, categoria_nombre, concepto, metodo_pago, monto,
                   comprobante_ref, adjunto_url, adjunto_nombre, adjunto_tipo, usuario_registro, created_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                   tipo = VALUES(tipo),
                   categoria_nombre = VALUES(categoria_nombre),
                   concepto = VALUES(concepto),
                   metodo_pago = VALUES(metodo_pago),
                   monto = VALUES(monto),
                   comprobante_ref = VALUES(comprobante_ref),
                   adjunto_url = VALUES(adjunto_url),
                   adjunto_nombre = VALUES(adjunto_nombre),
                   adjunto_tipo = VALUES(adjunto_tipo)`,
                [
                  cm.id,
                  cm.cajaId,
                  cm.tipo.slice(0, 20),
                  cm.categoriaNombre.slice(0, 120),
                  cm.concepto.slice(0, 255),
                  cm.metodoPago.slice(0, 40),
                  cm.monto,
                  cm.comprobanteRef.slice(0, 120),
                  cm.adjuntoUrl.slice(0, 255),
                  cm.adjuntoNombre.slice(0, 160),
                  cm.adjuntoTipo.slice(0, 20),
                  cm.usuarioRegistro.slice(0, 120),
                  cm.createdAt.slice(0, 40),
                ]
              );
              counts.caja_movimientos += 1;
            }
          } catch (tblErr) {
            errors.push(`caja: ${sanitizeMysqlError(tblErr)}`);
          }
        } finally {
          conn.release();
        }

        this.mirroredCounts = counts;
        this.lastMirrorAt = new Date().toISOString();
        this.mirrorError = errors.length > 0 ? errors.slice(0, 4).join(' | ').slice(0, 240) : null;
        return errors.length === 0;
      } catch (err) {
        this.mirrorError = sanitizeMysqlError(err);
        console.warn('Relational MySQL mirror warning:', this.mirrorError);
        return false;
      } finally {
        this.mirrorInFlight = null;
      }
    };

    this.mirrorInFlight = runMirror();
    return this.mirrorInFlight;
  }

  /**
   * Debounced non-blocking sync scheduled after mutating API responses complete.
   */
  scheduleDatabaseSync(checkpointFn?: () => void): void {
    if (!this.config.enabled) return;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.syncDatabaseFromDisk(checkpointFn);
    }, 150);
  }

  async saveUploadedFile(
    category: PersistedFileCategory,
    filename: string,
    filePath: string,
    mimeType: string
  ): Promise<boolean> {
    if (!this.config.enabled) return false;
    if (!isValidPersistedFilename(filename)) return false;

    const paths = resolveStoragePaths();
    const baseDir = category === 'certs' ? paths.CERTS_DIR : paths.UPLOADS_DIR;
    const resolved = resolveConfinedFilePath(baseDir, filename);
    if (!resolved || path.resolve(filePath) !== resolved) return false;
    if (!fs.existsSync(resolved)) return false;

    try {
      if (!this.connected || !this.pool) {
        const ok = await this.ensurePoolAndSchema();
        if (!ok || !this.pool) return false;
      }

      const data = fs.readFileSync(resolved);
      const safeMime = (mimeType || guessMimeFromFilename(filename)).slice(0, 120);
      await this.pool.query(
        `INSERT INTO mercova_uploaded_files (filename, category, mime_type, data, size_bytes)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           category = VALUES(category),
           mime_type = VALUES(mime_type),
           data = VALUES(data),
           size_bytes = VALUES(size_bytes),
           updated_at = CURRENT_TIMESTAMP`,
        [filename, category, safeMime, data, data.length]
      );
      await this.refreshSyncedFilesCount();
      this.lastError = null;
      return true;
    } catch (err) {
      this.lastError = sanitizeMysqlError(err);
      console.error(`Hostinger MySQL upload sync error (${filename}):`, this.lastError);
      return false;
    }
  }

  async deleteUploadedFile(
    category: PersistedFileCategory,
    filename: string
  ): Promise<void> {
    if (!this.config.enabled || !isValidPersistedFilename(filename)) return;
    try {
      if (!this.connected || !this.pool) return;
      await this.pool.query(
        'DELETE FROM mercova_uploaded_files WHERE filename = ? AND category = ?',
        [filename, category]
      );
      await this.refreshSyncedFilesCount();
    } catch (err) {
      this.lastError = sanitizeMysqlError(err);
      console.error(`Hostinger MySQL delete file error (${filename}):`, this.lastError);
    }
  }

  /**
   * On-demand fallback for GET /uploads/:filename if a file was not yet cached on local disk.
   * Strictly limited to category = 'uploads' (NEVER serves 'certs').
   */
  async fetchPublicUploadToDisk(
    filename: string
  ): Promise<{ filePath: string; mimeType: string } | null> {
    if (!this.config.enabled || !isValidPersistedFilename(filename)) return null;
    if (!this.connected || !this.pool) return null;

    const paths = resolveStoragePaths();
    const targetPath = resolveConfinedFilePath(paths.UPLOADS_DIR, filename);
    if (!targetPath) return null;

    try {
      const [rows] = await this.pool.query<RowDataPacket[]>(
        'SELECT mime_type, data FROM mercova_uploaded_files WHERE filename = ? AND category = ? LIMIT 1',
        [filename, 'uploads']
      );
      if (rows.length === 0) return null;
      const row = rows[0];
      const dataBuf = Buffer.isBuffer(row.data)
        ? row.data
        : Buffer.from(row.data as Uint8Array);
      const tmpPath = `${targetPath}.restore.tmp`;
      fs.writeFileSync(tmpPath, dataBuf);
      fs.renameSync(tmpPath, targetPath);
      return {
        filePath: targetPath,
        mimeType: String(row.mime_type || guessMimeFromFilename(filename)),
      };
    } catch (err) {
      console.warn(`Could not hydrate /uploads/${filename} from MySQL:`, sanitizeMysqlError(err));
      return null;
    }
  }

  async refreshSyncedFilesCount(): Promise<void> {
    if (!this.pool) return;
    try {
      const [rows] = await this.pool.query<RowDataPacket[]>(
        'SELECT COUNT(*) AS cnt FROM mercova_uploaded_files'
      );
      this.syncedFilesCount = Number(rows[0]?.cnt || 0);
    } catch {
      // ignore count refresh error
    }
  }

  async flushAndClose(checkpointFn?: () => void): Promise<void> {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.config.enabled && this.connected) {
      await this.syncDatabaseFromDisk(checkpointFn);
    }
    if (this.pool) {
      try {
        await this.pool.end();
      } catch {
        // ignore
      }
      this.pool = null;
      this.connected = false;
    }
  }
}

export const mysqlPersistence = new MysqlPersistenceManager();
