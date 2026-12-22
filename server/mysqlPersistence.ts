import crypto from 'crypto';
import dotenv from 'dotenv';
import fs from 'fs';
import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';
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
  lastError: string | null;
}

const CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB per chunk (safe for shared MySQL max_allowed_packet)
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;
const SQLITE_HEADER_MAGIC = 'SQLite format 3\0';

function ensureWritableDir(preferredDir: string, fallbackName: string, mode?: number): string {
  const candidates = [preferredDir];
  for (const candidate of candidates) {
    try {
      const resolved = path.resolve(candidate);
      if (!fs.existsSync(resolved)) {
        fs.mkdirSync(resolved, mode ? { recursive: true, mode } : { recursive: true });
      }
      fs.accessSync(resolved, fs.constants.W_OK);
      return resolved;
    } catch (err) {
      console.warn(`Storage directory "${candidate}" not writable, falling back to temp dir:`, err);
    }
  }
  const fallback = path.join(os.tmpdir(), fallbackName);
  fs.mkdirSync(fallback, mode ? { recursive: true, mode } : { recursive: true });
  return fallback;
}

let cachedPaths: StoragePaths | null = null;

export function resolveStoragePaths(): StoragePaths {
  if (cachedPaths) return cachedPaths;

  const envDataDir = (process.env.DATA_DIR || '').trim();
  const preferredDataDir = envDataDir ? path.resolve(envDataDir) : path.resolve(PROJECT_ROOT, 'data');
  const DATA_DIR = ensureWritableDir(preferredDataDir, 'mercova-data');
  const DB_PATH = path.join(DATA_DIR, 'mercova.db');

  const CERTS_DIR = ensureWritableDir(path.resolve(DATA_DIR, 'certs'), 'mercova-certs', 0o700);

  const envUploadsDir = (process.env.UPLOADS_DIR || '').trim();
  const preferredUploadsDir = envUploadsDir
    ? path.resolve(envUploadsDir)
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
  // Never leak credentials or sensitive strings in status messages
  const cleaned = raw
    .replace(/password\s*[:=]\s*[^\s,;)]+/gi, 'password=***')
    .replace(/using password:\s*(YES|NO)/gi, 'con credenciales configuradas')
    .slice(0, 220);
  return cleaned;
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
  const host = (process.env.DB_HOST || '').trim();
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

class MysqlPersistenceManager {
  private pool: Pool | null = null;
  private config: MysqlEnvConfig = readMysqlConfig();
  private connected = false;
  private restoredFromMysql = false;
  private lastSyncedChecksum: string | null = null;
  private lastSyncAt: string | null = null;
  private lastSyncBytes = 0;
  private syncedFilesCount = 0;
  private lastError: string | null = null;

  private syncInFlight: Promise<boolean> | null = null;
  private syncQueued = false;
  private queuedCheckpointFn: (() => void) | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  public isConfigured(): boolean {
    return this.config.enabled;
  }

  public isConnected(): boolean {
    return this.connected && this.pool !== null;
  }

  public hasRestoredSnapshot(): boolean {
    return this.restoredFromMysql;
  }

  public getStatus(): PersistenceStatus {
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
      lastError: this.lastError,
    };
  }

  private async ensurePoolAndSchema(): Promise<boolean> {
    this.config = readMysqlConfig();
    if (!this.config.enabled) {
      this.connected = false;
      return false;
    }

    if (!this.pool) {
      this.pool = mysql.createPool({
        host: this.config.host,
        port: this.config.port,
        database: this.config.database,
        user: this.config.user,
        password: this.config.password,
        waitForConnections: true,
        connectionLimit: 5,
        queueLimit: 20,
        connectTimeout: 8000,
        enableKeepAlive: true,
        ssl: this.config.useSsl
          ? { rejectUnauthorized: this.config.sslRejectUnauthorized }
          : undefined,
      });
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
   * Restores the persisted SQLite database snapshot and uploaded files (QR, logos, proofs, Caja PDFs, SUNAT certs)
   * from Hostinger MySQL so GitHub deploys & restarts never wipe data.
   */
  public async initAndRestore(): Promise<void> {
    if (!this.config.enabled) {
      return;
    }

    const ready = await this.ensurePoolAndSchema();
    if (!ready || !this.pool) {
      console.warn('Starting with local SQLite fallback because Hostinger MySQL is currently unreachable.');
      return;
    }

    const paths = resolveStoragePaths();

    try {
      // 1. Restore SQLite database snapshot if present in MySQL
      const [metaRows] = await this.pool.query<RowDataPacket[]>(
        'SELECT checksum, total_bytes, chunk_count, updated_at FROM mercova_db_meta WHERE id = ? LIMIT 1',
        ['primary']
      );

      if (metaRows.length > 0) {
        const meta = metaRows[0];
        const expectedChecksum = String(meta.checksum || '');
        const expectedBytes = Number(meta.total_bytes || 0);
        const expectedChunks = Number(meta.chunk_count || 0);

        if (expectedBytes > 0 && expectedChunks > 0) {
          const [chunkRows] = await this.pool.query<RowDataPacket[]>(
            'SELECT chunk_index, data FROM mercova_db_chunks ORDER BY chunk_index ASC'
          );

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
              headerOk &&
              fullDbBuffer.length === expectedBytes &&
              actualChecksum === expectedChecksum
            ) {
              const tmpPath = `${paths.DB_PATH}.restore.tmp`;
              fs.writeFileSync(tmpPath, fullDbBuffer);
              // Clean any stale WAL/SHM sidecar files before replacing DB_PATH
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
            } else {
              console.warn(
                'Hostinger MySQL snapshot checksum/header mismatch; skipping restore to protect local DB.'
              );
            }
          }
        }
      }

      // 2. Restore uploaded files (QR Yape/Plin, logos, product photos, proofs, Caja PDFs, SUNAT certs)
      const [fileRows] = await this.pool.query<RowDataPacket[]>(
        'SELECT filename, category, data FROM mercova_uploaded_files'
      );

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

      // 3. Backfill any existing local files that are not yet in MySQL (first migration)
      const backfillDir = async (dir: string, category: PersistedFileCategory) => {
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

      await backfillDir(paths.UPLOADS_DIR, 'uploads');
      await backfillDir(paths.CERTS_DIR, 'certs');

      this.syncedFilesCount = remoteFileSet.size;
      if (restoredFiles > 0) {
        console.log(
          `Hostinger MySQL persistence: restored ${restoredFiles} uploaded file(s) & certificates.`
        );
      }
    } catch (err) {
      this.lastError = sanitizeMysqlError(err);
      console.error('Error restoring from Hostinger MySQL:', this.lastError);
    }
  }

  /**
   * Serialized, transactional write-through sync of mercova.db to Hostinger MySQL.
   */
  public async syncDatabaseFromDisk(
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
        if (!options?.force && checksum === this.lastSyncedChecksum) {
          return true;
        }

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
   * Debounced non-blocking sync scheduled after mutating API responses complete.
   */
  public scheduleDatabaseSync(checkpointFn?: () => void): void {
    if (!this.config.enabled) return;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.syncDatabaseFromDisk(checkpointFn);
    }, 150);
  }

  public async saveUploadedFile(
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

  public async deleteUploadedFile(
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
  public async fetchPublicUploadToDisk(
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

  private async refreshSyncedFilesCount(): Promise<void> {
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

  public async flushAndClose(checkpointFn?: () => void): Promise<void> {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.config.enabled) {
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
