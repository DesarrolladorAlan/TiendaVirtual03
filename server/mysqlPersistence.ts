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

export interface RelationalMirrorCounts {
  locales: number;
  emisor: number;
  usuarios: number;
  serie: number;
  producto: number;
  cliente: number;
  proveedor: number;
  cajaSesiones: number;
  cajaMovimientos: number;
}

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
    plinPhone: string;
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
  productos: Array<{
    id: number;
    sku: string;
    nombre: string;
    precio: number;
    unidad: string;
    cantidadPresentacion: number;
    stockActual: number;
    descripcion: string;
    categoria: string;
    imagen: string;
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
  mirroredCounts: RelationalMirrorCounts = {
    locales: 0,
    emisor: 0,
    usuarios: 0,
    serie: 0,
    producto: 0,
    cliente: 0,
    proveedor: 0,
    cajaSesiones: 0,
    cajaMovimientos: 0,
  };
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
   * Mirrors relational rows from SQLite into native Hostinger MySQL tables
   * (locales, emisor, usuarios, serie, producto, cliente, proveedor, caja_sesiones, caja_movimientos)
   * so phpMyAdmin and external PHP/ERP tools always see live rows.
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
        const counts: RelationalMirrorCounts = {
          locales: 0,
          emisor: 0,
          usuarios: 0,
          serie: 0,
          producto: 0,
          cliente: 0,
          proveedor: 0,
          cajaSesiones: 0,
          cajaMovimientos: 0,
        };

        const getCols = async (tableName: string): Promise<Map<string, string>> => {
          const [rows] = await conn.query<RowDataPacket[]>(
            `SELECT COLUMN_NAME, COLUMN_TYPE
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
            [tableName]
          );
          const map = new Map<string, string>();
          for (const r of rows) {
            map.set(String(r.COLUMN_NAME || '').toLowerCase(), String(r.COLUMN_TYPE || '').toLowerCase());
          }
          return map;
        };

        try {
          // 1. LOCALES (must run first because usuarios / serie have FK -> locales.id)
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
              const hasNumSerie = cols.has('numero_serie');
              try {
                if (hasNumSerie) {
                  await conn.query(
                    `INSERT INTO locales (id, nombre, tipo, numero_serie, direccion, telefono, estado)
                     VALUES (?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                       nombre = VALUES(nombre),
                       tipo = VALUES(tipo),
                       numero_serie = VALUES(numero_serie),
                       direccion = VALUES(direccion),
                       telefono = VALUES(telefono),
                       estado = VALUES(estado)`,
                    [
                      loc.id,
                      loc.nombre.slice(0, 100),
                      safeTipo,
                      loc.numeroSerie,
                      loc.direccion.slice(0, 255),
                      loc.telefono.slice(0, 30),
                      loc.estado ? 1 : 0,
                    ]
                  );
                } else {
                  await conn.query(
                    `INSERT INTO locales (id, nombre, tipo, direccion, telefono, estado)
                     VALUES (?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                       nombre = VALUES(nombre),
                       tipo = VALUES(tipo),
                       direccion = VALUES(direccion),
                       telefono = VALUES(telefono),
                       estado = VALUES(estado)`,
                    [
                      loc.id,
                      loc.nombre.slice(0, 100),
                      safeTipo,
                      loc.direccion.slice(0, 255),
                      loc.telefono.slice(0, 30),
                      loc.estado ? 1 : 0,
                    ]
                  );
                }
                counts.locales += 1;
              } catch (rowErr) {
                errors.push(`locales#${loc.id}: ${sanitizeMysqlError(rowErr)}`);
              }
            }
          } catch (tblErr) {
            errors.push(`locales: ${sanitizeMysqlError(tblErr)}`);
          }

          // 2. EMISOR (includes QR Yape/Plin & Logo columns when supported)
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
                    plin_phone VARCHAR(30) DEFAULT NULL,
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
                  ['plin_phone', 'VARCHAR(30) DEFAULT NULL'],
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
                      // Safe fallback: skip optional column if ALTER is restricted
                    }
                  }
                }
              }

              const em = snapshot.emisor;
              const allEmisorFields: Array<[string, unknown]> = [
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
                ['plin_phone', (em.plinPhone || '').slice(0, 30)],
                ['yape_qr_url', (em.yapeQrUrl || '').slice(0, 255)],
                ['plin_qr_url', (em.plinQrUrl || '').slice(0, 255)],
                ['logo_url', (em.logoUrl || '').slice(0, 255)],
              ];
              const fieldValues = allEmisorFields.filter(([k]) => cols.has(k));

              if (fieldValues.length >= 2) {
                const colSql = fieldValues.map(([k]) => `\`${k}\``).join(', ');
                const placeholders = fieldValues.map(() => '?').join(', ');
                const updates = fieldValues
                  .filter(([k]) => k !== 'id')
                  .map(([k]) => `\`${k}\` = VALUES(\`${k}\`)`)
                  .join(', ');
                await conn.query(
                  `INSERT INTO emisor (${colSql}) VALUES (${placeholders}) ON DUPLICATE KEY UPDATE ${updates}`,
                  fieldValues.map(([, v]) => v)
                );
                counts.emisor = 1;
              }
            } catch (tblErr) {
              errors.push(`emisor: ${sanitizeMysqlError(tblErr)}`);
            }
          }

          // 3. USUARIOS (auto-widens ENUM to support superadmin and guarantees unique non-empty email)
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
                  // Will map superadmin -> admin below if ALTER is disallowed
                }
              }
            }

            const supportsSuperadminRole =
              !(cols.get('rol') || '').startsWith('enum(') ||
              (cols.get('rol') || '').includes("'superadmin'");
            const [mysqlLocalRows] = await conn.query<RowDataPacket[]>('SELECT id FROM locales');
            const validLocalIds = new Set(mysqlLocalRows.map((r) => Number(r.id)));
            const usedEmails = new Set<string>();

            for (const u of snapshot.usuarios) {
              const cleanUsername = u.username.trim().slice(0, 50);
              if (!cleanUsername) continue;
              let safeEmail = (u.email || '').trim().toLowerCase().slice(0, 100);
              if (!safeEmail || usedEmails.has(safeEmail)) {
                safeEmail = `${cleanUsername.toLowerCase().replace(/[^a-z0-9._-]/g, '_')}@usuarios.local`.slice(
                  0,
                  100
                );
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
              const safeLocalId =
                u.localId && validLocalIds.has(u.localId) ? u.localId : null;
              const safeHash = (u.passwordHash || 'pending-setup').slice(0, 255);

              try {
                await conn.query(
                  `INSERT INTO usuarios (id, username, password_hash, nombre, email, rol, local_id, estado)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                   ON DUPLICATE KEY UPDATE
                     username = VALUES(username),
                     password_hash = VALUES(password_hash),
                     nombre = VALUES(nombre),
                     email = VALUES(email),
                     rol = VALUES(rol),
                     local_id = VALUES(local_id),
                     estado = VALUES(estado)`,
                  [
                    u.id,
                    cleanUsername,
                    safeHash,
                    u.nombre.slice(0, 100),
                    safeEmail,
                    safeRol,
                    safeLocalId,
                    u.estado ? 1 : 0,
                  ]
                );
                counts.usuarios += 1;
              } catch (rowErr) {
                errors.push(`usuarios@${cleanUsername}: ${sanitizeMysqlError(rowErr)}`);
              }
            }
          } catch (tblErr) {
            errors.push(`usuarios: ${sanitizeMysqlError(tblErr)}`);
          }

          // 4. SERIE (SUNAT series per local)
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
            const validLocalIds = new Set(snapshot.locales.map((l) => l.id));
            for (const s of snapshot.series) {
              try {
                await conn.query(
                  `INSERT INTO serie (id, tipocomp, serie, correlativo, local_id)
                   VALUES (?, ?, ?, ?, ?)
                   ON DUPLICATE KEY UPDATE
                     tipocomp = VALUES(tipocomp),
                     serie = VALUES(serie),
                     correlativo = VALUES(correlativo),
                     local_id = VALUES(local_id)`,
                  [
                    s.id,
                    s.tipocomp.slice(0, 2),
                    s.serie.slice(0, 8),
                    Number(s.correlativo || 0),
                    s.localId && validLocalIds.has(s.localId) ? s.localId : null,
                  ]
                );
                counts.serie += 1;
              } catch (rowErr) {
                errors.push(`serie#${s.serie}: ${sanitizeMysqlError(rowErr)}`);
              }
            }
          } catch (tblErr) {
            errors.push(`serie: ${sanitizeMysqlError(tblErr)}`);
          }

          // 5. PRODUCTO
          try {
            const cols = await getCols('producto');
            if (cols.size > 0) {
              for (const p of snapshot.productos) {
                const allProductFields: Array<[string, unknown]> = [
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
                ];
                const fieldValues = allProductFields.filter(([k]) => cols.has(k));

                if (fieldValues.length >= 2) {
                  const colSql = fieldValues.map(([k]) => `\`${k}\``).join(', ');
                  const placeholders = fieldValues.map(() => '?').join(', ');
                  const updates = fieldValues
                    .filter(([k]) => k !== 'codigo')
                    .map(([k]) => `\`${k}\` = VALUES(\`${k}\`)`)
                    .join(', ');
                  try {
                    await conn.query(
                      `INSERT INTO producto (${colSql}) VALUES (${placeholders}) ON DUPLICATE KEY UPDATE ${updates}`,
                      fieldValues.map(([, v]) => v)
                    );
                    counts.producto += 1;
                  } catch (rowErr) {
                    errors.push(`producto#${p.id}: ${sanitizeMysqlError(rowErr)}`);
                  }
                }
              }
            }
          } catch (tblErr) {
            errors.push(`producto: ${sanitizeMysqlError(tblErr)}`);
          }

          // 6. CLIENTE
          try {
            const cols = await getCols('cliente');
            if (cols.size > 0) {
              for (const c of snapshot.clientes) {
                try {
                  await conn.query(
                    `INSERT INTO cliente (id, tipodoc, nrodoc, razon_social, direccion, ubigeo, telefono, email)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                       tipodoc = VALUES(tipodoc),
                       nrodoc = VALUES(nrodoc),
                       razon_social = VALUES(razon_social),
                       direccion = VALUES(direccion),
                       ubigeo = VALUES(ubigeo),
                       telefono = VALUES(telefono),
                       email = VALUES(email)`,
                    [
                      c.id,
                      (c.tipodoc || '1').slice(0, 1),
                      c.nrodoc.slice(0, 15),
                      c.razonSocial.slice(0, 150),
                      (c.direccion || '').slice(0, 200),
                      (c.ubigeo || '').slice(0, 6) || null,
                      (c.telefono || '').slice(0, 20),
                      (c.email || '').slice(0, 100),
                    ]
                  );
                  counts.cliente += 1;
                } catch (rowErr) {
                  errors.push(`cliente#${c.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`cliente: ${sanitizeMysqlError(tblErr)}`);
          }

          // 7. PROVEEDOR
          try {
            const cols = await getCols('proveedor');
            if (cols.size > 0) {
              for (const pr of snapshot.proveedores) {
                try {
                  await conn.query(
                    `INSERT INTO proveedor (id, tipo_documento, documento, nombre, direccion, telefono, email)
                     VALUES (?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                       tipo_documento = VALUES(tipo_documento),
                       documento = VALUES(documento),
                       nombre = VALUES(nombre),
                       direccion = VALUES(direccion),
                       telefono = VALUES(telefono),
                       email = VALUES(email)`,
                    [
                      pr.id,
                      (pr.tipodoc || '6').slice(0, 1),
                      pr.documento.slice(0, 15),
                      pr.nombre.slice(0, 255),
                      (pr.direccion || '').slice(0, 255),
                      (pr.telefono || '').slice(0, 20),
                      (pr.email || '').slice(0, 100),
                    ]
                  );
                  counts.proveedor += 1;
                } catch (rowErr) {
                  errors.push(`proveedor#${pr.id}: ${sanitizeMysqlError(rowErr)}`);
                }
              }
            }
          } catch (tblErr) {
            errors.push(`proveedor: ${sanitizeMysqlError(tblErr)}`);
          }

          // 8. CAJA SESIONES & CAJA MOVIMIENTOS
          try {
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
              counts.cajaSesiones += 1;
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
              counts.cajaMovimientos += 1;
            }
          } catch (tblErr) {
            errors.push(`caja: ${sanitizeMysqlError(tblErr)}`);
          }
        } finally {
          conn.release();
        }

        this.mirroredCounts = counts;
        this.lastMirrorAt = new Date().toISOString();
        this.mirrorError = errors.length > 0 ? errors.slice(0, 3).join(' | ').slice(0, 240) : null;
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
