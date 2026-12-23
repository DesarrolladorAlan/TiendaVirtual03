import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import zlib from 'zlib';
import { WebSocket, WebSocketServer } from 'ws';
import type * as DbModule from './server/db.ts';
import { mysqlPersistence, resolveStoragePaths } from './server/mysqlPersistence.ts';
import { padCorrelativo } from './server/sunat.ts';
import {
  ORDER_STATUS_META,
  safeExternalUrl,
  SOCIAL_NETWORK_FIELDS,
  type CajaAdjuntoTipo,
  type CajaMetodoPago,
  type CajaMovimientoTipo,
  type DeliveryType,
  type DocumentoLookupResult,
  type OrderStatus,
  type PaymentMethod,
  type ProductUnitCode,
  type SunatCompType,
  type SunatDocType,
  type SunatReceiptType,
  type UserRole,
} from './src/types.ts';

// Register global error guards immediately so no async driver error can crash the worker with 503
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
});

const ROOT_DIR = import.meta.dirname || process.cwd();
dotenv.config({ path: path.resolve(ROOT_DIR, '.env') });
dotenv.config();

const PORT = Number(process.env.PORT) || 3000;

const initialPaths = resolveStoragePaths();
let CERTS_DIR = initialPaths.CERTS_DIR;
let DB_PATH = initialPaths.DB_PATH;
let UPLOADS_DIR = initialPaths.UPLOADS_DIR;
let checkpointDatabase: () => void = () => {};
let storeDb!: typeof DbModule.storeDb;

// Ephemeral in-memory admin sessions (server-authoritative Bearer tokens)
interface ActiveSession {
  expiresAt: number;
  role: UserRole;
  userId?: number;
  localId?: number;
  username: string;
  displayName: string;
}
const activeSessions = new Map<string, ActiveSession>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function revokeUserSessions(userId: number): void {
  for (const [token, sess] of activeSessions.entries()) {
    if (sess.userId === userId) {
      activeSessions.delete(token);
    }
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueSessionToken(session: Omit<ActiveSession, 'expiresAt'>): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, { ...session, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function getAuthenticatedSession(req: Request): ActiveSession | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  const session = activeSessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    activeSessions.delete(token);
    return null;
  }
  return session;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Acceso restringido. Inicia sesión para continuar.' });
    return;
  }
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({ error: 'Tu sesión expiró. Vuelve a iniciar sesión.' });
    return;
  }
  next();
}

function requireUserManager(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Acceso restringido. Inicia sesión para continuar.' });
    return;
  }
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({ error: 'Tu sesión expiró. Vuelve a iniciar sesión.' });
    return;
  }
  if (session.role !== 'superadmin' && session.role !== 'admin') {
    res
      .status(403)
      .json({ error: 'Acceso denegado. El usuario Vendedor no tiene acceso al módulo de usuarios.' });
    return;
  }
  next();
}

function requireSuperAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Acceso restringido. Inicia sesión como superadmin.' });
    return;
  }
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({ error: 'Tu sesión expiró. Vuelve a iniciar sesión.' });
    return;
  }
  if (session.role !== 'superadmin') {
    res.status(403).json({ error: 'Acceso exclusivo para el usuario Superadmin.' });
    return;
  }
  next();
}

function removeCertFileIfOwned(storagePath: string): void {
  if (!storagePath) return;
  try {
    const resolvedBase = path.resolve(CERTS_DIR);
    const resolvedTarget = path.resolve(storagePath);
    if (resolvedTarget.startsWith(resolvedBase + path.sep) && fs.existsSync(resolvedTarget)) {
      fs.unlinkSync(resolvedTarget);
    }
  } catch (err) {
    console.warn('Could not delete old digital certificate file:', err);
  }
}

function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/uploads/')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const ALLOWED_IMAGE_MIMES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_IMAGE_MIMES.get(file.mimetype);
      if (!ext) {
        cb(new Error('Formato no permitido. Usa JPG, PNG o WebP.'), '');
        return;
      }
      const uniqueName = `prod_${crypto.randomBytes(12).toString('hex')}${ext}`;
      cb(null, uniqueName);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten imágenes JPG, PNG o WebP.'));
    }
  },
});

const ALLOWED_CERT_EXTS = new Set(['.pfx', '.p12']);

const certUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, CERTS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_CERT_EXTS.has(ext)) {
        cb(new Error('Formato no permitido. Adjunta un certificado digital .pfx o .p12.'), '');
        return;
      }
      const uniqueName = `cert_${crypto.randomBytes(16).toString('hex')}${ext}`;
      cb(null, uniqueName);
    },
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_CERT_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten certificados digitales SUNAT con extensión .pfx o .p12.'));
    }
  },
});

const proofUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_IMAGE_MIMES.get(file.mimetype);
      if (!ext) {
        cb(new Error('Formato no permitido. Sube una imagen JPG, PNG o WebP.'), '');
        return;
      }
      cb(null, `proof_${crypto.randomBytes(12).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten imágenes JPG, PNG o WebP.'));
    }
  },
});

const logoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_IMAGE_MIMES.get(file.mimetype);
      if (!ext) {
        cb(new Error('Formato no permitido. Usa JPG, PNG o WebP.'), '');
        return;
      }
      cb(null, `logo_${crypto.randomBytes(12).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten imágenes JPG, PNG o WebP para el logo.'));
    }
  },
});

function hasValidImageMagicBytes(filePath: string, mime: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    if (bytesRead < 4) return false;
    if (mime === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mime === 'image/png') {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (mime === 'image/webp') {
      return (
        bytesRead >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    return false;
  } catch {
    return false;
  }
}

const ALLOWED_CAJA_ATTACHMENT_MIMES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['application/pdf', '.pdf'],
]);

const cajaAttachmentUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_CAJA_ATTACHMENT_MIMES.get(file.mimetype);
      if (!ext) {
        cb(new Error('Formato no permitido. Adjunta una imagen (JPG, PNG, WebP) o un PDF.'), '');
        return;
      }
      cb(null, `caja_${crypto.randomBytes(12).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_CAJA_ATTACHMENT_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten imágenes (JPG, PNG, WebP) o documentos PDF (máx. 8 MB).'));
    }
  },
});

function hasValidPdfMagicBytes(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(5);
    const bytesRead = fs.readSync(fd, buf, 0, 5, 0);
    fs.closeSync(fd);
    return bytesRead === 5 && buf.toString('ascii') === '%PDF-';
  } catch {
    return false;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  let bootReady = false;
  let bootStage = 'starting';
  let bootError: string | null = null;
  let bootPromise: Promise<void> | null = null;

  // Instant health endpoint (responds immediately even during DB/MySQL warm-up; exposes zero secrets)
  app.get('/api/health', (_req, res) => {
    const p = mysqlPersistence.getStatus();
    res.setHeader('Cache-Control', 'no-store');
    res.status(bootError ? 500 : 200).json({
      ok: !bootError,
      ready: bootReady,
      stage: bootStage,
      runtime: typeof (globalThis as { Bun?: unknown }).Bun !== 'undefined' ? 'bun' : 'node',
      nodeVersion: process.version,
      uptimeSec: Math.round(process.uptime()),
      persistence: {
        configured: p.configured,
        connected: p.connected,
        driver: p.driver,
        restoredFromMysql: p.restoredFromMysql,
        lastSyncAt: p.lastSyncAt,
        lastMirrorAt: p.lastMirrorAt,
        syncedFilesCount: p.syncedFilesCount,
        mirroredCounts: p.mirroredCounts,
        hasMirrorError: Boolean(p.mirrorError),
        hasError: Boolean(p.lastError),
      },
      error: bootError,
    });
  });

  // Hold incoming non-health requests briefly until async DB/routes initialization finishes
  app.use(async (_req, res, next) => {
    if (!bootReady && bootPromise) {
      try {
        await bootPromise;
      } catch {
        // Boot error captured in bootError below
      }
    }
    if (bootError) {
      res.status(500).json({
        ok: false,
        error: 'Error al inicializar el servidor.',
        stage: bootStage,
        detail: bootError,
      });
      return;
    }
    next();
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Bind HTTP port IMMEDIATELY so Hostinger LiteSpeed never fails with 503 during cold start
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Mercova server listening on http://0.0.0.0:${PORT}`);
  });

  let shuttingDown = false;
  const handleShutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, flushing persistence before exit...`);
    try {
      await mysqlPersistence.flushAndClose(checkpointDatabase);
    } catch (err) {
      console.error('Error flushing MySQL persistence on shutdown:', err);
    }
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 4000).unref();
  };

  process.on('SIGTERM', () => {
    void handleShutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void handleShutdown('SIGINT');
  });

  bootPromise = (async () => {
    try {
      bootStage = 'loading_database';
      const dbMod = await import('./server/db.ts');
      storeDb = dbMod.storeDb;
      CERTS_DIR = dbMod.CERTS_DIR;
      DB_PATH = dbMod.DB_PATH;
      UPLOADS_DIR = dbMod.UPLOADS_DIR;
      checkpointDatabase = dbMod.checkpointDatabase;

      bootStage = 'mounting_routes';
      app.use(express.json({ limit: '1mb' }));

  // Write-through sync to Hostinger MySQL after any successful mutating API request
  app.use('/api', (req, res, next) => {
    if (
      req.method === 'POST' ||
      req.method === 'PUT' ||
      req.method === 'PATCH' ||
      req.method === 'DELETE'
    ) {
      res.on('finish', () => {
        if (res.statusCode < 400 && mysqlPersistence.isConfigured()) {
          mysqlPersistence.scheduleDatabaseSync(checkpointDatabase);
        }
      });
    }
    next();
  });

  // Serve uploaded seller product photos, logos, QR codes & Caja PDFs safely with 7-day CDN/browser cache
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, { dotfiles: 'deny', index: false, maxAge: '7d' })
  );

  // On-demand fallback to hydrate persisted public uploads from Hostinger MySQL if missing on local disk
  app.get('/uploads/:filename', async (req, res) => {
    try {
      const filename = String(req.params.filename || '');
      const hydrated = await mysqlPersistence.fetchPublicUploadToDisk(filename);
      if (!hydrated) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.type(hydrated.mimeType).sendFile(hydrated.filePath);
    } catch {
      res.status(404).end();
    }
  });

  const broadcastEvent = (
    event: string,
    payload: unknown,
    notification?: {
      id: string;
      title: string;
      body: string;
      trackingCode?: string;
      type: 'order' | 'shipping' | 'catalog';
      timestamp: string;
    }
  ) => {
    const message = JSON.stringify({ event, payload, notification });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  };

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ event: 'ws:connected', payload: { ok: true } }));
  });

  const supportsRealtimeWs = (req: Request): boolean => {
    if (process.env.ENABLE_WS === 'true') return true;
    if (process.env.ENABLE_WS === 'false') return false;
    if (
      req.headers['x-hcdn-request-id'] ||
      req.headers['x-hostinger-edge'] ||
      process.env.HOSTINGER ||
      process.env.LSWS_EDITION
    ) {
      return false;
    }
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
    return (
      host.startsWith('localhost') ||
      host.startsWith('127.0.0.1') ||
      host.endsWith('.run.app')
    );
  };

  // Health check endpoint for hosting providers (Hostinger / Cloud Run)
  app.get('/api/health', (req, res) => {
    res.json({ ok: true, realtimeWs: supportsRealtimeWs(req) });
  });

  const sanitizeEmisorForPublic = (emisor: ReturnType<typeof storeDb.getEmisor>) => ({
    ...emisor,
    hasApiToken: false,
    hasDigitalCert: false,
    certFilename: '',
    certUploadedAt: null,
    hasCertPassword: false,
  });

  // Single consolidated public storefront bootstrap (replaces 5 simultaneous mount calls)
  app.get('/api/storefront/bootstrap', (req, res) => {
    res.json({
      products: storeDb.listProducts({ sort: 'featured', includeSuspended: false }),
      recentOrders: storeDb.listRecentTrackingSummaries(),
      emisor: sanitizeEmisorForPublic(storeDb.getEmisor()),
      paymentMethods: storeDb.getPaymentMethodsConfig(),
      realtimeWs: supportsRealtimeWs(req),
    });
  });

  const getVisibleLocalesForSession = (session: ActiveSession) => {
    const allLocales = storeDb.listLocales();
    if (session.role === 'superadmin' || !session.localId) {
      return allLocales;
    }
    const scoped = allLocales.filter((l) => l.id === session.localId);
    return scoped.length > 0 ? scoped : allLocales;
  };

  // Single consolidated Seller Panel bootstrap (replaces 11 simultaneous mount calls)
  app.get('/api/admin/bootstrap', requireAdmin, (req, res) => {
    const session = getAuthenticatedSession(req)!;
    const rawEmisor = storeDb.getEmisor();
    res.json({
      me: {
        role: session.role,
        userId: session.userId,
        localId: session.localId,
        username: session.username,
        displayName: session.displayName,
      },
      orders: storeDb.listOrders(),
      stats: storeDb.getStats(),
      emisor: session.role === 'superadmin' ? rawEmisor : sanitizeEmisorForPublic(rawEmisor),
      series: storeDb.listSeries(),
      ubigeos: storeDb.searchUbigeos(),
      locales: getVisibleLocalesForSession(session),
      guias: storeDb.listGuias(),
      notasCredito: storeDb.listNotasCredito(),
      products: storeDb.listProducts({ includeSuspended: true }),
      paymentMethods: storeDb.getPaymentMethodsConfig(),
    });
  });

  const getClientIp = (req: Request): string => {
    const raw = (req.ip || req.socket.remoteAddress || 'unknown').trim();
    return raw.replace(/^::ffff:/, '').slice(0, 64) || 'unknown';
  };

  const formatLockoutDuration = (seconds: number): string => {
    const mins = Math.ceil(seconds / 60);
    return mins === 1 ? '1 minuto' : `${mins} minutos`;
  };

  const sleepMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  // ---------------------------------------------------------------------------
  // Admin Auth Routes (First-Run Setup or Env Passcode Override + Brute-Force Lockout)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/status', (_req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const storedHash = storeDb.getSetting('admin_password_hash');
    res.json({
      envConfigured: envPasscode.length > 0,
      needsSetup: envPasscode.length === 0 && !storedHash,
    });
  });

  app.post('/api/admin/setup', async (req, res) => {
    const clientIp = getClientIp(req);
    const ipKey = `setup_ip:${clientIp}`;
    const limitStatus = storeDb.checkLoginRateLimit([ipKey]);
    if (limitStatus.blocked) {
      res.setHeader('Retry-After', String(limitStatus.retryAfterSeconds));
      res.status(429).json({
        error: `Demasiados intentos. Espera ${formatLockoutDuration(limitStatus.retryAfterSeconds)} antes de volver a intentar.`,
        retryAfterSeconds: limitStatus.retryAfterSeconds,
        locked: true,
      });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      storeDb.recordLoginFailure([ipKey], 5);
      res.status(409).json({
        error: 'La contraseña de administrador está configurada mediante variable de entorno.',
      });
      return;
    }
    const existingHash = storeDb.getSetting('admin_password_hash');
    if (existingHash) {
      storeDb.recordLoginFailure([ipKey], 5);
      res.status(409).json({ error: 'El acceso administrador ya fue configurado.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 6) {
      res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
      return;
    }
    storeDb.setSetting('admin_password_hash', hashPassword(password));
    storeDb.clearLoginFailures([ipKey]);
    const token = issueSessionToken({
      role: 'superadmin',
      username: 'superadmin',
      displayName: 'Superadmin',
    });
    res.status(201).json({
      token,
      role: 'superadmin',
      username: 'superadmin',
      displayName: 'Superadmin',
    });
  });

  app.post('/api/admin/login', async (req, res) => {
    const clientIp = getClientIp(req);
    const username =
      typeof req.body?.username === 'string'
        ? req.body.username.trim().toLowerCase().slice(0, 60)
        : '';
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const accountKey = `acct:${username || 'superadmin'}`;
    const ipKey = `ip:${clientIp}`;
    const rateKeys = [ipKey, accountKey];

    const lockCheck = storeDb.checkLoginRateLimit(rateKeys);
    if (lockCheck.blocked) {
      res.setHeader('Retry-After', String(lockCheck.retryAfterSeconds));
      res.status(429).json({
        error: `Acceso bloqueado temporalmente por demasiados intentos fallidos. Intenta nuevamente en ${formatLockoutDuration(lockCheck.retryAfterSeconds)}.`,
        retryAfterSeconds: lockCheck.retryAfterSeconds,
        remainingAttempts: 0,
        locked: true,
      });
      return;
    }

    if (!password) {
      res.status(400).json({ error: 'Ingresa tu contraseña de acceso.' });
      return;
    }

    const rejectInvalid = async (baseMessage: string) => {
      const failState = storeDb.recordLoginFailure(rateKeys, 5);
      // Progressive delay to slow automated brute-force scripts
      await sleepMs(Math.min(1200, 400 + failState.failedCount * 150));
      if (failState.locked) {
        res.setHeader('Retry-After', String(failState.retryAfterSeconds));
        res.status(429).json({
          error: `Demasiados intentos fallidos. El acceso quedó bloqueado por ${formatLockoutDuration(failState.retryAfterSeconds)}.`,
          retryAfterSeconds: failState.retryAfterSeconds,
          remainingAttempts: 0,
          locked: true,
        });
        return;
      }
      const warning =
        failState.remainingAttempts <= 2
          ? ` Te ${failState.remainingAttempts === 1 ? 'queda 1 intento' : `quedan ${failState.remainingAttempts} intentos`} antes del bloqueo temporal.`
          : '';
      res.status(401).json({
        error: `${baseMessage}${warning}`,
        remainingAttempts: failState.remainingAttempts,
      });
    };

    // Staff account login (username + password against usuarios_erp)
    if (username.length > 0) {
      const user = storeDb.getUsuarioAuthByUsername(username);
      if (!user || !user.activo || !user.passwordHash) {
        await rejectInvalid('Usuario o contraseña incorrectos.');
        return;
      }
      if (!verifyPassword(password, user.passwordHash)) {
        await rejectInvalid('Usuario o contraseña incorrectos.');
        return;
      }
      storeDb.clearLoginFailures(rateKeys);
      const token = issueSessionToken({
        role: user.rol,
        userId: user.id,
        localId: user.rol === 'superadmin' ? undefined : user.localId,
        username: user.usuario,
        displayName: user.nombre,
      });
      res.json({
        token,
        role: user.rol,
        userId: user.id,
        localId: user.rol === 'superadmin' ? null : user.localId,
        username: user.usuario,
        displayName: user.nombre,
      });
      return;
    }

    // Owner / Superadmin master passcode login
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      if (!timingSafeStringEqual(password, envPasscode)) {
        await rejectInvalid('Contraseña incorrecta.');
        return;
      }
      storeDb.clearLoginFailures(rateKeys);
      const token = issueSessionToken({
        role: 'superadmin',
        username: 'superadmin',
        displayName: 'Superadmin',
      });
      res.json({
        token,
        role: 'superadmin',
        username: 'superadmin',
        displayName: 'Superadmin',
      });
      return;
    }

    const storedHash = storeDb.getSetting('admin_password_hash');
    if (!storedHash) {
      res.status(400).json({ error: 'Primero configura tu contraseña de Superadmin.' });
      return;
    }
    if (!verifyPassword(password, storedHash)) {
      await rejectInvalid('Contraseña incorrecta.');
      return;
    }
    storeDb.clearLoginFailures(rateKeys);
    const token = issueSessionToken({
      role: 'superadmin',
      username: 'superadmin',
      displayName: 'Superadmin',
    });
    res.json({
      token,
      role: 'superadmin',
      username: 'superadmin',
      displayName: 'Superadmin',
    });
  });

  app.get('/api/admin/me', requireAdmin, (req, res) => {
    const session = getAuthenticatedSession(req)!;
    res.json({
      role: session.role,
      userId: session.userId,
      localId: session.localId,
      username: session.username,
      displayName: session.displayName,
    });
  });

  app.post('/api/admin/logout', (req, res) => {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      activeSessions.delete(header.slice('Bearer '.length).trim());
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Public Storefront Routes
  // ---------------------------------------------------------------------------
  app.get('/api/products', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : undefined;
    res.json(storeDb.listProducts({ q, category, sort, includeSuspended: false }));
  });

  app.get('/api/admin/products', requireAdmin, (_req, res) => {
    res.json(storeDb.listProducts({ includeSuspended: true }));
  });

  app.get('/api/products/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de producto inválido.' });
      return;
    }
    const product = storeDb.getProductById(id);
    if (!product || product.active === false) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    res.json(product);
  });

  app.get('/api/locales', (_req, res) => {
    res.json(storeDb.listLocales());
  });

  app.get('/api/emisor', (_req, res) => {
    res.json(sanitizeEmisorForPublic(storeDb.getEmisor()));
  });

  // Consulta RENIEC / SUNAT (equivalente a ApiFacturacion/consulta_api.php)
  async function lookupDocumentoPeru(
    tipodoc: SunatDocType,
    nrodoc: string
  ): Promise<DocumentoLookupResult> {
    const clean = nrodoc.replace(/[^0-9A-Za-z]/g, '').trim();
    const emptyResult: DocumentoLookupResult = {
      found: false,
      source: 'none',
      tipodoc,
      nrodoc: clean,
      nombreCompleto: '',
      nombres: '',
      apellidoPaterno: '',
      apellidoMaterno: '',
      razonSocial: '',
      direccion: '',
      ubigeo: '',
      departamento: '',
      provincia: '',
      distrito: '',
    };

    if (tipodoc === '1' && !/^\d{8}$/.test(clean)) return emptyResult;
    if (tipodoc === '6' && !/^(10|20)\d{9}$/.test(clean)) return emptyResult;
    if (tipodoc === '4' && clean.length < 8) return emptyResult;

    // 1. Buscar primero en tabla local `clientes` (equivalente a BUSCAR_CLIENTE_COMPLETO)
    const localCli = storeDb.findClienteByDoc(tipodoc, clean);
    if (localCli && localCli.razonSocial) {
      return {
        ...emptyResult,
        found: true,
        source: 'local',
        nombreCompleto: localCli.razonSocial,
        razonSocial: localCli.razonSocial,
        direccion: localCli.direccion || '',
        ubigeo: localCli.ubigeo || '',
      };
    }

    const endpointKind = tipodoc === '6' ? 'ruc' : tipodoc === '4' ? 'ce' : 'dni';

    // 2. Si el administrador configuró token api.json.pe, consultar api.json.pe (como consulta_api.php)
    const jsonPeToken = storeDb.getJsonPeToken();
    if (jsonPeToken) {
      try {
        const resp = await fetch(`https://api.json.pe/api/${endpointKind}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${jsonPeToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ [endpointKind]: clean }),
          signal: AbortSignal.timeout(8000),
        });
        if (resp.ok) {
          const json = (await resp.json()) as {
            success?: boolean;
            data?: Record<string, unknown>;
          };
          if (json?.success && json.data) {
            const d = json.data;
            const nombres = String(d.nombres || '').trim();
            const apPat = String(d.apellido_paterno || d.apellido_paternno || '').trim();
            const apMat = String(d.apellido_materno || d.apellido_maternno || '').trim();
            const razonSocial = String(
              d.nombre_o_razon_social ||
                d.razon_social ||
                [nombres, apPat, apMat].filter(Boolean).join(' ') ||
                d.nombre_completo ||
                ''
            ).trim();
            const ubigeoArr = Array.isArray(d.ubigeo) ? d.ubigeo : [];
            const ubigeo = String(
              d.ubigeo_sunat || d.ubigeo_reniec || ubigeoArr[2] || ''
            ).trim();
            const direccion = String(d.direccion || d.direccion_completa || '').trim();
            if (razonSocial) {
              return {
                found: true,
                source: 'json.pe',
                tipodoc,
                nrodoc: clean,
                nombreCompleto: razonSocial,
                nombres,
                apellidoPaterno: apPat,
                apellidoMaterno: apMat,
                razonSocial,
                direccion,
                ubigeo,
                departamento: String(d.departamento || '').trim(),
                provincia: String(d.provincia || '').trim(),
                distrito: String(d.distrito || '').trim(),
                estado: d.estado ? String(d.estado) : undefined,
                condicion: d.condicion ? String(d.condicion) : undefined,
              };
            }
          }
        }
      } catch {
        // Fallback a apis.net.pe
      }
    }

    // 3. Fallback directo público apis.net.pe v1 (para DNI y RUC sin exponer secretos)
    if (tipodoc === '1' || tipodoc === '6') {
      try {
        const resp = await fetch(
          `https://api.apis.net.pe/v1/${endpointKind}?numero=${encodeURIComponent(clean)}`,
          {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (resp.ok) {
          const d = (await resp.json()) as Record<string, unknown>;
          const nombres = String(d.nombres || '').trim();
          const apPat = String(d.apellidoPaterno || '').trim();
          const apMat = String(d.apellidoMaterno || '').trim();
          const razonSocial = String(
            d.nombre || [nombres, apPat, apMat].filter(Boolean).join(' ') || ''
          ).trim();
          if (razonSocial) {
            return {
              found: true,
              source: 'apis.net.pe',
              tipodoc,
              nrodoc: clean,
              nombreCompleto: razonSocial,
              nombres,
              apellidoPaterno: apPat,
              apellidoMaterno: apMat,
              razonSocial,
              direccion: String(d.direccion || '').trim(),
              ubigeo: String(d.ubigeo || '').trim(),
              departamento: String(d.departamento || '').trim(),
              provincia: String(d.provincia || '').trim(),
              distrito: String(d.distrito || '').trim(),
              estado: d.estado ? String(d.estado) : undefined,
              condicion: d.condicion ? String(d.condicion) : undefined,
            };
          }
        }
      } catch {
        // Ignore network error and return not found
      }
    }

    return emptyResult;
  }

  app.post('/api/consulta-documento', async (req, res) => {
    const rawTipo = String(req.body?.tipodoc ?? req.body?.tipoDoc ?? '1');
    const tipodoc = (['1', '6', '4'].includes(rawTipo) ? rawTipo : '1') as SunatDocType;
    const nrodoc = String(req.body?.nrodoc ?? req.body?.numero ?? '');
    const result = await lookupDocumentoPeru(tipodoc, nrodoc);
    res.json(result);
  });

  app.get('/api/consulta-documento', async (req, res) => {
    const rawTipo = String(req.query.tipodoc ?? req.query.tipoDoc ?? '1');
    const tipodoc = (['1', '6', '4'].includes(rawTipo) ? rawTipo : '1') as SunatDocType;
    const nrodoc = String(req.query.nrodoc ?? req.query.numero ?? '');
    const result = await lookupDocumentoPeru(tipodoc, nrodoc);
    res.json(result);
  });

  app.get('/api/orders/recent-demo', (_req, res) => {
    res.json(storeDb.listRecentTrackingSummaries());
  });

  app.get('/api/orders/track/:code', (req, res) => {
    const code = String(req.params.code || '').trim();
    if (!code || code.length > 40) {
      res.status(400).json({ error: 'Código de seguimiento inválido.' });
      return;
    }
    const order = storeDb.getOrderByTrackingCode(code);
    if (!order) {
      res.status(404).json({ error: `No encontramos ningún pedido con el código "${code}".` });
      return;
    }
    res.json(order);
  });

  app.post('/api/orders', (req, res) => {
    try {
      const body = req.body || {};
      const customerName = String(body.customerName || '').trim();
      const customerEmail = String(body.customerEmail || '').trim();
      const customerPhone = String(body.customerPhone || '').trim();
      const receiptType = (['01', '03'].includes(String(body.receiptType))
        ? String(body.receiptType)
        : '03') as SunatReceiptType;
      const docType = (['1', '6', '4'].includes(String(body.docType))
        ? String(body.docType)
        : receiptType === '01'
          ? '6'
          : '1') as SunatDocType;
      const docNumber = String(body.docNumber || '').replace(/\s+/g, '').trim();
      const businessName = String(body.businessName || customerName).trim();
      const deliveryType = (['LOCAL', 'DELIVERY'].includes(String(body.deliveryType))
        ? String(body.deliveryType)
        : 'DELIVERY') as DeliveryType;
      const pickupLocalId =
        body.pickupLocalId !== null && body.pickupLocalId !== undefined && body.pickupLocalId !== ''
          ? Number(body.pickupLocalId)
          : null;
      const shippingAddress = String(body.shippingAddress || '').trim();
      const shippingDistrict = String(body.shippingDistrict || '').trim();
      const shippingUbigeo = String(body.shippingUbigeo || '').trim();
      const shippingReference = String(body.shippingReference || '').trim();
      const paymentMethod = String(body.paymentMethod || '') as PaymentMethod;
      const paymentDetails = String(body.paymentDetails || '').trim().slice(0, 140);
      const operationNumber = String(body.operationNumber || '').trim().slice(0, 40);
      const rawProofUrl = typeof body.paymentProofUrl === 'string' ? body.paymentProofUrl.trim() : '';
      const paymentMode = (['full', 'partial', 'cod'].includes(String(body.paymentMode))
        ? String(body.paymentMode)
        : paymentMethod === 'contra_entrega'
          ? 'cod'
          : 'full') as 'full' | 'partial' | 'cod';
      const upfrontAmount =
        body.upfrontAmount !== undefined && body.upfrontAmount !== null
          ? Number(body.upfrontAmount)
          : undefined;
      const items = Array.isArray(body.items) ? body.items : [];

      if (!customerName || !customerEmail || !customerPhone) {
        res.status(400).json({ error: 'Completa tus datos de contacto obligatorios.' });
        return;
      }

      if (receiptType === '01') {
        if (docType !== '6' || !/^(10|20)\d{9}$/.test(docNumber)) {
          res.status(400).json({
            error: 'Para Factura Electrónica (01) ingresa un RUC válido de 11 dígitos (10... o 20...).',
          });
          return;
        }
        if (!businessName) {
          res.status(400).json({ error: 'Ingresa la Razón Social de la empresa para la Factura.' });
          return;
        }
      } else {
        if (!docNumber || docNumber.length < 8) {
          res.status(400).json({
            error: 'Ingresa un número de DNI (8 dígitos) o documento válido para tu Boleta.',
          });
          return;
        }
      }

      if (deliveryType === 'DELIVERY' && (!shippingAddress || !shippingDistrict)) {
        res.status(400).json({ error: 'Completa la dirección y distrito de entrega.' });
        return;
      }
      if (deliveryType === 'LOCAL' && (!pickupLocalId || !Number.isInteger(pickupLocalId))) {
        res.status(400).json({ error: 'Selecciona la tienda o almacén donde recogerás tu pedido.' });
        return;
      }

      if (!['visa', 'credito', 'yape', 'plin', 'contra_entrega'].includes(paymentMethod)) {
        res.status(400).json({ error: 'Método de pago no válido.' });
        return;
      }

      const enabledMethods = storeDb.getPaymentMethodsConfig();
      if (!enabledMethods[paymentMethod]) {
        res.status(400).json({
          error: 'Esta forma de pago no está habilitada actualmente. Elige otra opción disponible.',
        });
        return;
      }

      let safeProofUrl = '';
      if (rawProofUrl) {
        if (/^\/uploads\/proof_[a-f0-9]{24}\.(jpg|png|webp)$/i.test(rawProofUrl)) {
          safeProofUrl = rawProofUrl;
        } else {
          res.status(400).json({ error: 'La foto de comprobante adjuntada no es válida.' });
          return;
        }
      }

      if ((paymentMethod === 'yape' || paymentMethod === 'plin') && paymentMode !== 'cod') {
        if (operationNumber.length < 4) {
          res.status(400).json({
            error: `Ingresa el número de operación de tu pago con ${paymentMethod === 'yape' ? 'Yape' : 'Plin'} (mínimo 4 caracteres).`,
          });
          return;
        }
      }

      if (items.length === 0) {
        res.status(400).json({ error: 'Tu carrito está vacío.' });
        return;
      }

      const order = storeDb.createOrder({
        customerName,
        customerEmail,
        customerPhone,
        receiptType,
        docType,
        docNumber,
        businessName,
        deliveryType,
        pickupLocalId,
        shippingAddress,
        shippingDistrict,
        shippingUbigeo,
        shippingReference,
        paymentMethod,
        paymentDetails:
          paymentDetails ||
          (operationNumber
            ? `${paymentMethod === 'yape' ? 'Yape' : 'Plin'} · Op. ${operationNumber}`
            : 'Pago verificado'),
        operationNumber: paymentMethod === 'yape' || paymentMethod === 'plin' ? operationNumber : '',
        paymentProofUrl: paymentMethod === 'yape' || paymentMethod === 'plin' ? safeProofUrl : '',
        paymentMode,
        upfrontAmount,
        items: items.map((it: { productId: number; variant?: string; quantity: number }) => ({
          productId: Number(it.productId),
          variant: String(it.variant || ''),
          quantity: Number(it.quantity || 1),
        })),
      });

      const notifSummary =
        order.balanceDueOnDelivery > 0
          ? order.paidUpfront > 0
            ? `Adelanto S/ ${order.paidUpfront.toFixed(2)} · Saldo contra entrega S/ ${order.balanceDueOnDelivery.toFixed(2)}.`
            : `Pago 100% contra entrega al recibir: S/ ${order.balanceDueOnDelivery.toFixed(2)}.`
          : `Pago total S/ ${order.total.toFixed(2)} (${order.paymentDetails}).`;

      broadcastEvent('order:created', order, {
        id: `notif_${crypto.randomBytes(6).toString('hex')}`,
        title: `Nuevo pedido ${order.trackingCode}`,
        body: `${order.customerName} · ${notifSummary}`,
        trackingCode: order.trackingCode,
        type: 'order',
        timestamp: new Date().toISOString(),
      });

      res.status(201).json(order);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo procesar el pedido.';
      res.status(400).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // Payment Methods Toggle & Public Yape/Plin Proof Upload
  // ---------------------------------------------------------------------------
  app.get('/api/payment-methods', (_req, res) => {
    res.json(storeDb.getPaymentMethodsConfig());
  });

  app.post('/api/upload/payment-proof', (req, res) => {
    proofUpload.single('image')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Error al subir el comprobante.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Selecciona una foto del comprobante (JPG, PNG o WebP).' });
        return;
      }
      const resolved = path.resolve(req.file.path);
      if (
        !resolved.startsWith(UPLOADS_DIR + path.sep) ||
        !hasValidImageMagicBytes(resolved, req.file.mimetype)
      ) {
        try {
          if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
            fs.unlinkSync(resolved);
          }
        } catch {
          // Ignore cleanup errors
        }
        res.status(400).json({ error: 'El archivo no corresponde a una imagen JPG, PNG o WebP válida.' });
        return;
      }
      void mysqlPersistence.saveUploadedFile(
        'uploads',
        req.file.filename,
        resolved,
        req.file.mimetype
      );
      res.status(201).json({ imageUrl: `/uploads/${req.file.filename}` });
    });
  });

  // ---------------------------------------------------------------------------
  // Protected Seller / Admin Routes
  // ---------------------------------------------------------------------------
  app.get('/api/admin/payment-methods', requireAdmin, (_req, res) => {
    res.json(storeDb.getPaymentMethodsConfig());
  });

  app.put('/api/admin/payment-methods', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const updated = storeDb.updatePaymentMethodsConfig({
        visa: b.visa !== undefined ? Boolean(b.visa) : undefined,
        yape: b.yape !== undefined ? Boolean(b.yape) : undefined,
        plin: b.plin !== undefined ? Boolean(b.plin) : undefined,
        contra_entrega: b.contra_entrega !== undefined ? Boolean(b.contra_entrega) : undefined,
        credito: b.credito !== undefined ? Boolean(b.credito) : undefined,
      });
      broadcastEvent('payment_methods:updated', updated);
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo actualizar las formas de pago.',
      });
    }
  });

  app.post('/api/upload', requireAdmin, (req, res) => {
    upload.single('image')(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Error al subir la imagen.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No se recibió ningún archivo de imagen.' });
        return;
      }
      const resolved = path.resolve(req.file.path);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Ruta de archivo inválida.' });
        return;
      }
      await mysqlPersistence.saveUploadedFile(
        'uploads',
        req.file.filename,
        resolved,
        req.file.mimetype
      );
      res.status(201).json({ imageUrl: `/uploads/${req.file.filename}` });
    });
  });

  app.post('/api/products', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const name = String(b.name || '').trim();
      const emisorInfo = storeDb.getEmisor();
      const dynamicBrand = emisorInfo.nombreComercial || emisorInfo.razonSocial || 'Tienda';
      const brand = String(b.brand || dynamicBrand).trim();
      const category = String(b.category || 'Accesorios').trim();
      const description = String(b.description || '').trim();
      const price = Number(b.price);
      const compareAtPrice =
        b.compareAtPrice !== null && b.compareAtPrice !== undefined && b.compareAtPrice !== ''
          ? Number(b.compareAtPrice)
          : null;
      const stock = Math.max(0, Math.floor(Number(b.stock ?? 0)));
      const imageUrl = String(b.imageUrl || '').trim();
      const shippingLabel = String(b.shippingLabel || 'Envío gratis 24h').trim();
      const sku =
        String(b.sku || '').trim() || `MRV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const specs = Array.isArray(b.specs)
        ? b.specs.map((s: unknown) => String(s).trim()).filter(Boolean)
        : [];
      const variants = Array.isArray(b.variants)
        ? b.variants.map((v: unknown) => String(v).trim()).filter(Boolean)
        : ['Estándar'];

      if (!name || !description || !Number.isFinite(price) || price <= 0) {
        res.status(400).json({ error: 'Ingresa nombre, descripción y un precio válido.' });
        return;
      }
      if (!imageUrl || !isSafeImageUrl(imageUrl)) {
        res.status(400).json({ error: 'Sube una imagen o proporciona una URL válida (https).' });
        return;
      }

      const unitCode = (['NIU', 'DEC', 'DZN', 'CEN', 'BX'].includes(String(b.unitCode))
        ? String(b.unitCode)
        : 'NIU') as ProductUnitCode;
      const unitsPerPack =
        unitCode === 'BX' ? Math.max(1, Math.floor(Number(b.unitsPerPack || 1))) : undefined;

      const product = storeDb.createProduct({
        sku,
        name,
        brand,
        category,
        description,
        price,
        compareAtPrice:
          compareAtPrice && Number.isFinite(compareAtPrice) && compareAtPrice > price
            ? compareAtPrice
            : null,
        stock,
        imageUrl,
        shippingLabel,
        specs: specs.length > 0 ? specs : ['Garantía oficial en tienda', 'Empaque sellado de fábrica'],
        variants: variants.length > 0 ? variants : ['Estándar'],
        featured: Boolean(b.featured),
        unitCode,
        unitsPerPack,
      });

      broadcastEvent('product:created', product, {
        id: `notif_${crypto.randomBytes(6).toString('hex')}`,
        title: 'Nuevo producto publicado',
        body: `${product.name} ya está disponible en la tienda por S/ ${product.price.toFixed(2)}.`,
        type: 'catalog',
        timestamp: new Date().toISOString(),
      });

      res.status(201).json(product);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo crear el producto.';
      res.status(400).json({ error: message });
    }
  });

  app.put('/api/products/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const b = req.body || {};
    if (b.imageUrl && !isSafeImageUrl(String(b.imageUrl))) {
      res.status(400).json({ error: 'URL de imagen inválida.' });
      return;
    }

    try {
      const updated = storeDb.updateProduct(id, {
        sku: b.sku !== undefined ? String(b.sku).trim() : undefined,
        name: b.name !== undefined ? String(b.name).trim() : undefined,
        brand: b.brand !== undefined ? String(b.brand).trim() : undefined,
        category: b.category !== undefined ? String(b.category).trim() : undefined,
        description: b.description !== undefined ? String(b.description).trim() : undefined,
        price: b.price !== undefined ? Number(b.price) : undefined,
        compareAtPrice:
          b.compareAtPrice !== undefined
            ? b.compareAtPrice === null || b.compareAtPrice === ''
              ? null
              : Number(b.compareAtPrice)
            : undefined,
        stock: b.stock !== undefined ? Math.max(0, Math.floor(Number(b.stock))) : undefined,
        imageUrl: b.imageUrl !== undefined ? String(b.imageUrl).trim() : undefined,
        shippingLabel: b.shippingLabel !== undefined ? String(b.shippingLabel).trim() : undefined,
        specs: Array.isArray(b.specs)
          ? b.specs.map((s: unknown) => String(s).trim()).filter(Boolean)
          : undefined,
        variants: Array.isArray(b.variants)
          ? b.variants.map((v: unknown) => String(v).trim()).filter(Boolean)
          : undefined,
        featured: b.featured !== undefined ? Boolean(b.featured) : undefined,
        active: b.active !== undefined ? Boolean(b.active) : undefined,
        unitCode:
          b.unitCode !== undefined && ['NIU', 'DEC', 'DZN', 'CEN', 'BX'].includes(String(b.unitCode))
            ? (String(b.unitCode) as ProductUnitCode)
            : undefined,
        unitsPerPack:
          b.unitsPerPack !== undefined ? Math.max(1, Math.floor(Number(b.unitsPerPack))) : undefined,
      });

      if (!updated) {
        res.status(404).json({ error: 'Producto no encontrado.' });
        return;
      }

      broadcastEvent('product:updated', updated);
      res.json(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo actualizar el producto.';
      res.status(400).json({ error: message });
    }
  });

  app.patch('/api/admin/products/:id/toggle-active', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const existing = storeDb.getProductById(id);
    if (!existing) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    const nextActive =
      req.body?.active !== undefined ? Boolean(req.body.active) : existing.active === false;
    const updated = storeDb.updateProduct(id, { active: nextActive });
    if (!updated) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    broadcastEvent('product:updated', updated);
    res.json(updated);
  });

  app.delete('/api/products/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const deleted = storeDb.deleteProduct(id);
    if (!deleted) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    broadcastEvent('product:deleted', { id });
    res.json({ ok: true, id });
  });

  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    res.json(storeDb.listOrders());
  });

  app.patch('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '') as OrderStatus;
    if (!Number.isInteger(id) || id <= 0 || !(status in ORDER_STATUS_META)) {
      res.status(400).json({ error: 'Estado o ID de pedido inválido.' });
      return;
    }
    const meta = ORDER_STATUS_META[status];
    const title = String(req.body?.title || meta.defaultTitle).trim();
    const location = String(req.body?.location || meta.defaultLocation).trim();
    const description = String(
      req.body?.description || `Actualización en vivo: ${meta.label}.`
    ).trim();
    const emisorInfo = storeDb.getEmisor();
    const dynamicCourier = `${emisorInfo.nombreComercial || emisorInfo.razonSocial || 'Tienda'} Express GPS`;
    const courier = String(req.body?.courier || dynamicCourier).trim();

    const updated = storeDb.updateOrderStatus(id, {
      status,
      title,
      location,
      description,
      courier,
      progressPercent: meta.progress,
    });

    if (!updated) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }

    broadcastEvent('order:updated', updated, {
      id: `notif_${crypto.randomBytes(6).toString('hex')}`,
      title: `Envío ${updated.trackingCode}: ${meta.label}`,
      body: `${title} · ${location}`,
      trackingCode: updated.trackingCode,
      type: 'shipping',
      timestamp: new Date().toISOString(),
    });

    res.json(updated);
  });

  app.get('/api/admin/stats', requireAdmin, (_req, res) => {
    res.json(storeDb.getStats());
  });

  app.get('/api/admin/analytics', requireAdmin, (_req, res) => {
    try {
      res.json(storeDb.getBusinessAnalytics());
    } catch (err) {
      console.error('Error computing analytics:', err);
      res.status(500).json({ error: 'No se pudieron calcular los indicadores de negocio.' });
    }
  });

  // ---------------------------------------------------------------------------
  // SUNAT Electronic Billing Routes (Proforma -> Factura/Boleta, GRE 09, NC 07)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/emisor', requireSuperAdmin, (_req, res) => {
    res.json(storeDb.getEmisor());
  });

  app.post('/api/admin/emisor/logo', requireSuperAdmin, (req, res) => {
    logoUpload.single('image')(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'No se pudo subir el logo del emisor.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Selecciona una imagen de logo (JPG, PNG o WebP).' });
        return;
      }
      const resolved = path.resolve(req.file.path);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Ruta de archivo inválida.' });
        return;
      }
      if (!hasValidImageMagicBytes(resolved, req.file.mimetype)) {
        try {
          fs.unlinkSync(resolved);
        } catch {
          // ignore cleanup failure
        }
        res.status(400).json({ error: 'El archivo no corresponde a una imagen JPG, PNG o WebP válida.' });
        return;
      }
      await mysqlPersistence.saveUploadedFile(
        'uploads',
        req.file.filename,
        resolved,
        req.file.mimetype
      );
      res.status(201).json({ imageUrl: `/uploads/${req.file.filename}` });
    });
  });

  app.put('/api/admin/emisor', requireSuperAdmin, (req, res) => {
    try {
      const b = req.body || {};
      if (b.yapeQrUrl && !isSafeImageUrl(String(b.yapeQrUrl))) {
        res.status(400).json({ error: 'URL de imagen QR de Yape inválida.' });
        return;
      }
      if (b.plinQrUrl && !isSafeImageUrl(String(b.plinQrUrl))) {
        res.status(400).json({ error: 'URL de imagen QR de Plin inválida.' });
        return;
      }
      if (b.logoUrl && !isSafeImageUrl(String(b.logoUrl))) {
        res.status(400).json({ error: 'URL de logo del emisor inválida.' });
        return;
      }
      const socialPatch: Record<string, string> = {};
      for (const field of SOCIAL_NETWORK_FIELDS) {
        if (b[field.key] !== undefined) {
          const raw = String(b[field.key] || '').trim();
          if (raw === '') {
            socialPatch[field.key] = '';
          } else {
            const safe = safeExternalUrl(raw);
            if (!safe) {
              res.status(400).json({
                error: `La URL de ${field.label} no es válida. Debe iniciar con https:// o http://.`,
              });
              return;
            }
            socialPatch[field.key] = safe;
          }
        }
      }
      const updated = storeDb.updateEmisor({
        ...b,
        ...socialPatch,
        actividadEconomica:
          typeof b.actividadEconomica === 'string'
            ? b.actividadEconomica.trim().slice(0, 500)
            : undefined,
      });
      broadcastEvent('emisor:updated', updated);
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Datos de emisor inválidos.' });
    }
  });

  app.post(
    '/api/admin/emisor/certificado',
    requireSuperAdmin,
    (req, res, next) => {
      certUpload.single('certificate')(req, res, (err) => {
        if (err) {
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Archivo de certificado inválido.',
          });
          return;
        }
        next();
      });
    },
    async (req, res) => {
      if (!req.file) {
        res.status(400).json({ error: 'Selecciona un archivo de certificado digital (.pfx o .p12).' });
        return;
      }
      const previous = storeDb.getDigitalCertStorage();
      const safeOriginal = path.basename(req.file.originalname || 'certificado.pfx').replace(/[^\w.\- ()]/g, '_').slice(0, 120);
      const certPassword = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
      if (!certPassword) {
        removeCertFileIfOwned(req.file.path);
        res.status(400).json({
          error: 'La clave del certificado digital es obligatoria para firmar y enviar comprobantes electrónicos.',
        });
        return;
      }
      try {
        try {
          fs.chmodSync(req.file.path, 0o600);
        } catch {
          // Ignore chmod restrictions on filesystems that don't support POSIX modes
        }
        await mysqlPersistence.saveUploadedFile(
          'certs',
          req.file.filename,
          req.file.path,
          'application/x-pkcs12'
        );
        const updated = storeDb.setDigitalCert({
          filename: safeOriginal,
          storagePath: req.file.path,
          password: certPassword,
        });
        if (previous.storagePath && previous.storagePath !== req.file.path) {
          removeCertFileIfOwned(previous.storagePath);
          void mysqlPersistence.deleteUploadedFile('certs', path.basename(previous.storagePath));
        }
        broadcastEvent('emisor:updated', updated);
        res.json(updated);
      } catch (err) {
        removeCertFileIfOwned(req.file.path);
        res.status(400).json({
          error: err instanceof Error ? err.message : 'No se pudo guardar el certificado digital.',
        });
      }
    }
  );

  app.put('/api/admin/emisor/certificado/password', requireSuperAdmin, (req, res) => {
    const certPassword = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!certPassword) {
      res.status(400).json({
        error: 'Ingresa la clave del certificado digital para actualizarla.',
      });
      return;
    }
    try {
      const updated = storeDb.updateDigitalCertPassword(certPassword);
      broadcastEvent('emisor:updated', updated);
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo actualizar la clave del certificado.',
      });
    }
  });

  app.delete('/api/admin/emisor/certificado', requireSuperAdmin, async (_req, res) => {
    const previous = storeDb.getDigitalCertStorage();
    removeCertFileIfOwned(previous.storagePath);
    if (previous.storagePath) {
      await mysqlPersistence.deleteUploadedFile('certs', path.basename(previous.storagePath));
    }
    const updated = storeDb.clearDigitalCert();
    broadcastEvent('emisor:updated', updated);
    res.json(updated);
  });

  // Libro de Reclamaciones Virtual (D.S. N.° 011-2011-PCM / Ley N.° 29571)
  app.post('/api/reclamaciones', (req, res) => {
    try {
      const b = req.body || {};
      const tipoDoc = (['1', '6', '4'].includes(String(b.tipoDoc))
        ? String(b.tipoDoc)
        : '1') as SunatDocType;
      const bienTipo = b.bienTipo === 'SERVICIO' ? 'SERVICIO' : 'PRODUCTO';
      const tipo = b.tipo === 'QUEJA' ? 'QUEJA' : 'RECLAMO';
      const rec = storeDb.createReclamacion({
        tipoDoc,
        nroDoc: String(b.nroDoc || ''),
        nombreCompleto: String(b.nombreCompleto || ''),
        domicilio: String(b.domicilio || ''),
        telefono: String(b.telefono || ''),
        email: String(b.email || ''),
        esMenor: Boolean(b.esMenor),
        apoderado: String(b.apoderado || ''),
        bienTipo,
        montoReclamado: Number(b.montoReclamado || 0),
        nroPedido: String(b.nroPedido || ''),
        descripcionBien: String(b.descripcionBien || ''),
        tipo,
        detalle: String(b.detalle || ''),
        pedidoConsumidor: String(b.pedidoConsumidor || ''),
      });
      res.status(201).json(rec);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo registrar la hoja de reclamación.',
      });
    }
  });

  app.get('/api/admin/reclamaciones', requireAdmin, (_req, res) => {
    res.json(storeDb.listReclamaciones());
  });

  app.patch('/api/admin/reclamaciones/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const rawEstado = String(req.body?.estado || 'PENDIENTE');
    const estado = ['PENDIENTE', 'EN_ATENCION', 'ATENDIDO'].includes(rawEstado)
      ? (rawEstado as 'PENDIENTE' | 'EN_ATENCION' | 'ATENDIDO')
      : 'PENDIENTE';
    const respuesta = String(req.body?.respuestaProveedor || '');
    const updated = storeDb.updateReclamacionEstado(id, estado, respuesta);
    if (!updated) {
      res.status(404).json({ error: 'Hoja de reclamación no encontrada.' });
      return;
    }
    res.json(updated);
  });

  app.get('/api/admin/series', requireAdmin, (req, res) => {
    const tipocomp = typeof req.query.tipocomp === 'string' ? (req.query.tipocomp as SunatCompType) : undefined;
    res.json(storeDb.listSeries(tipocomp));
  });

  app.get('/api/admin/ubigeos', requireAdmin, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json(storeDb.searchUbigeos(q));
  });

  app.patch('/api/admin/orders/:id/verify-payment', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de pedido inválido.' });
      return;
    }
    const verified = req.body?.verified !== undefined ? Boolean(req.body.verified) : true;
    const updated = storeDb.verifyOrderPayment(id, verified);
    if (!updated) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }
    broadcastEvent('order:updated', updated);
    res.json(updated);
  });

  app.post('/api/admin/orders/:id/emit-sunat', requireAdmin, (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID de proforma inválido.' });
        return;
      }
      const b = req.body || {};
      const tipocomp = b.tipocomp === '01' ? '01' : b.tipocomp === '03' ? '03' : null;
      if (!tipocomp) {
        res.status(400).json({ error: 'Selecciona Factura (01) o Boleta (03).' });
        return;
      }

      const result = storeDb.emitComprobanteFromProforma(id, {
        tipocomp,
        idserie: b.idserie ? Number(b.idserie) : null,
        docType: b.docType ? (String(b.docType) as SunatDocType) : undefined,
        docNumber: b.docNumber !== undefined ? String(b.docNumber) : undefined,
        businessName: b.businessName !== undefined ? String(b.businessName) : undefined,
      });

      const docLabel = tipocomp === '01' ? 'Factura Electrónica' : 'Boleta de Venta';
      const code = `${result.comprobante.serie}-${padCorrelativo(result.comprobante.correlativo)}`;

      broadcastEvent('order:updated', result.proforma, {
        id: `notif_${crypto.randomBytes(6).toString('hex')}`,
        title: `${docLabel} ${code} emitida`,
        body: `Comprobante generado para ${result.comprobante.businessName || result.comprobante.customerName}.`,
        trackingCode: result.proforma.trackingCode,
        type: 'order',
        timestamp: new Date().toISOString(),
      });

      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo emitir el comprobante SUNAT.',
      });
    }
  });

  app.get('/api/admin/guias', requireAdmin, (_req, res) => {
    res.json(storeDb.listGuias());
  });

  app.post('/api/admin/guias', requireAdmin, (req, res) => {
    try {
      const session = getAuthenticatedSession(req)!;
      const b = req.body || {};
      const guia = storeDb.createGuiaRemision({
        idserie: b.idserie ? Number(b.idserie) : null,
        localId: b.localId ? Number(b.localId) : (session.localId ?? null),
        fechaTraslado: String(b.fechaTraslado || ''),
        codmotivo: String(b.codmotivo || '01'),
        modalidadTransporte: b.modalidadTransporte === 'PUBLICO' ? 'PUBLICO' : 'PRIVADO',
        pesoTotal: Number(b.pesoTotal),
        unidadPeso: b.unidadPeso === 'TNE' ? 'TNE' : 'KGM',
        numBultos: b.numBultos ? Number(b.numBultos) : null,
        tipodocDestinatario: (String(b.tipodocDestinatario || '6') as SunatDocType),
        rucDestinatario: String(b.rucDestinatario || ''),
        razonSocialDestinatario: String(b.razonSocialDestinatario || ''),
        direccionDestinatario: String(b.direccionDestinatario || ''),
        ubigeoPartida: String(b.ubigeoPartida || ''),
        direccionPartida: String(b.direccionPartida || ''),
        ubigeoLlegada: String(b.ubigeoLlegada || ''),
        direccionLlegada: String(b.direccionLlegada || ''),
        docReferenciaTipo: String(b.docReferenciaTipo || ''),
        docReferenciaSerie: String(b.docReferenciaSerie || ''),
        docReferenciaNumero: b.docReferenciaNumero ? Number(b.docReferenciaNumero) : null,
        vehiculoPlaca: String(b.vehiculoPlaca || ''),
        conductorTipoDoc: String(b.conductorTipoDoc || '1'),
        conductorNroDoc: String(b.conductorNroDoc || ''),
        conductorNombre: String(b.conductorNombre || ''),
        conductorLicencia: String(b.conductorLicencia || ''),
        transportistaRuc: String(b.transportistaRuc || ''),
        transportistaRazonSocial: String(b.transportistaRazonSocial || ''),
        transportistaRegistroMtc: String(b.transportistaRegistroMtc || ''),
        observaciones: String(b.observaciones || ''),
        items: Array.isArray(b.items) ? b.items : [],
      });
      res.status(201).json(guia);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo emitir la Guía de Remisión.',
      });
    }
  });

  app.get('/api/admin/notas-credito', requireAdmin, (_req, res) => {
    res.json(storeDb.listNotasCredito());
  });

  app.post('/api/admin/notas-credito', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const nota = storeDb.createNotaCredito({
        ventaRefId: Number(b.ventaRefId),
        codmotivo: String(b.codmotivo || '01'),
        motivoExtra: b.motivoExtra ? String(b.motivoExtra) : undefined,
      });
      broadcastEvent('product:updated', { refresh: true });
      res.status(201).json(nota);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo emitir la Nota de Crédito.',
      });
    }
  });

  app.get('/api/admin/xml/:kind/:id', requireAdmin, (req, res) => {
    const kind = String(req.params.kind || '');
    const id = Number(req.params.id);
    if (!['venta', 'guia', 'nc'].includes(kind) || !Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Solicitud de XML inválida.' });
      return;
    }
    const xmlDoc = storeDb.getXmlDocument(kind as 'venta' | 'guia' | 'nc', id);
    if (!xmlDoc) {
      res.status(404).json({ error: 'Este documento aún no tiene XML UBL 2.1 generado.' });
      return;
    }
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${xmlDoc.filename}"`);
    res.send(xmlDoc.content);
  });

  // ---------------------------------------------------------------------------
  // ERP Staff Backend Routes (Parity with FE NEXTISI PHP ERP)
  // ---------------------------------------------------------------------------
  app.post('/api/admin/staff-sales', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const order = storeDb.createStaffSale({
        tipocomp: ['10', '01', '03'].includes(String(b.tipocomp))
          ? (String(b.tipocomp) as '10' | '01' | '03')
          : '03',
        docType: (['1', '6', '4'].includes(String(b.docType)) ? String(b.docType) : '1') as SunatDocType,
        docNumber: String(b.docNumber || ''),
        businessName: String(b.businessName || ''),
        direccion: String(b.direccion || ''),
        ubigeo: String(b.ubigeo || ''),
        telefono: String(b.telefono || ''),
        email: String(b.email || ''),
        localId: Number(b.localId || 1),
        formaPago: b.formaPago === 'Credito' ? 'Credito' : 'Contado',
        metodoPago: (['visa', 'credito', 'yape', 'plin', 'contra_entrega'].includes(
          String(b.metodoPago)
        )
          ? String(b.metodoPago)
          : 'contra_entrega') as PaymentMethod,
        formasPago: Array.isArray(b.formasPago)
          ? b.formasPago
              .map((fp: Record<string, unknown>) => ({
                metodo: (['visa', 'credito', 'yape', 'plin', 'contra_entrega'].includes(
                  String(fp?.metodo)
                )
                  ? String(fp.metodo)
                  : 'contra_entrega') as PaymentMethod,
                monto: Number(fp?.monto || 0),
                nroOperacion: String(fp?.nroOperacion || ''),
              }))
              .filter((fp: { monto: number }) => fp.monto > 0)
          : undefined,
        cuotas: b.cuotas ? Number(b.cuotas) : 1,
        frecuencia: ['semanal', 'quincenal', 'mensual'].includes(String(b.frecuencia))
          ? (String(b.frecuencia) as 'semanal' | 'quincenal' | 'mensual')
          : 'mensual',
        cuotaInicial: b.cuotaInicial ? Number(b.cuotaInicial) : 0,
        items: Array.isArray(b.items) ? b.items : [],
      });
      broadcastEvent('order:created', order);
      broadcastEvent('product:updated', { refresh: true });
      res.status(201).json(order);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al registrar venta.' });
    }
  });

  app.get('/api/admin/clientes', requireAdmin, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json(storeDb.listClientes(q));
  });

  app.post('/api/admin/clientes', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      res.status(201).json(
        storeDb.upsertCliente({
          id: b.id ? Number(b.id) : undefined,
          tipodoc: (['1', '6', '4'].includes(String(b.tipodoc)) ? String(b.tipodoc) : '1') as SunatDocType,
          nrodoc: String(b.nrodoc || ''),
          razonSocial: String(b.razonSocial || ''),
          direccion: String(b.direccion || ''),
          ubigeo: String(b.ubigeo || ''),
          telefono: String(b.telefono || ''),
          email: String(b.email || ''),
        })
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al guardar cliente.' });
    }
  });

  app.delete('/api/admin/clientes/:id', requireAdmin, (req, res) => {
    storeDb.deleteCliente(Number(req.params.id));
    res.json({ ok: true });
  });

  app.get('/api/admin/proveedores', requireAdmin, (_req, res) => {
    res.json(storeDb.listProveedores());
  });

  app.post('/api/admin/proveedores', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      res.status(201).json(
        storeDb.upsertProveedor({
          ruc: String(b.ruc || ''),
          razonSocial: String(b.razonSocial || ''),
          direccion: String(b.direccion || ''),
          telefono: String(b.telefono || ''),
          email: String(b.email || ''),
        })
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al guardar proveedor.' });
    }
  });

  app.delete('/api/admin/proveedores/:id', requireAdmin, (req, res) => {
    storeDb.deleteProveedor(Number(req.params.id));
    res.json({ ok: true });
  });

  app.get('/api/admin/transportistas', requireAdmin, (_req, res) => {
    res.json(storeDb.listTransportistas());
  });

  app.post('/api/admin/transportistas', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      res.status(201).json(
        storeDb.upsertTransportista({
          ruc: String(b.ruc || ''),
          razonSocial: String(b.razonSocial || ''),
          registroMtc: String(b.registroMtc || ''),
          telefono: String(b.telefono || ''),
        })
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al guardar transportista.' });
    }
  });

  app.delete('/api/admin/transportistas/:id', requireAdmin, (req, res) => {
    storeDb.deleteTransportista(Number(req.params.id));
    res.json({ ok: true });
  });

  app.get('/api/admin/conductores', requireAdmin, (_req, res) => {
    res.json(storeDb.listConductores());
  });

  app.post('/api/admin/conductores', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      res.status(201).json(
        storeDb.upsertConductor({
          nroDoc: String(b.nroDoc || ''),
          nombre: String(b.nombre || ''),
          licencia: String(b.licencia || ''),
          placa: String(b.placa || ''),
        })
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al guardar conductor.' });
    }
  });

  app.delete('/api/admin/conductores/:id', requireAdmin, (req, res) => {
    storeDb.deleteConductor(Number(req.params.id));
    res.json({ ok: true });
  });

  app.get('/api/admin/locales', requireAdmin, (req, res) => {
    const session = getAuthenticatedSession(req)!;
    res.json(getVisibleLocalesForSession(session));
  });

  app.post('/api/admin/locales', requireUserManager, (req, res) => {
    try {
      const b = req.body || {};
      const rawSerie = Number(b.numeroSerie);
      if (!Number.isInteger(rawSerie) || rawSerie < 1 || rawSerie > 99) {
        res.status(400).json({ error: 'Indica un número de serie válido (entero entre 1 y 99).' });
        return;
      }
      res.status(201).json(
        storeDb.createLocal({
          nombre: String(b.nombre || ''),
          tipo: b.tipo === 'ALMACEN' ? 'ALMACEN' : 'TIENDA',
          direccion: String(b.direccion || ''),
          telefono: String(b.telefono || ''),
          numeroSerie: rawSerie,
        })
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al crear local.' });
    }
  });

  app.put('/api/admin/locales/:id', requireUserManager, (req, res) => {
    try {
      const session = getAuthenticatedSession(req)!;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID de local inválido.' });
        return;
      }
      if (session.role !== 'superadmin') {
        const visible = getVisibleLocalesForSession(session);
        if (!visible.some((l) => l.id === id)) {
          res.status(403).json({ error: 'No tienes permiso para editar este local.' });
          return;
        }
      }
      const b = req.body || {};
      const rawSerie = Number(b.numeroSerie);
      if (!Number.isInteger(rawSerie) || rawSerie < 1 || rawSerie > 99) {
        res.status(400).json({ error: 'Indica un número de serie válido (entero entre 1 y 99).' });
        return;
      }
      const updated = storeDb.updateLocal(id, {
        nombre: String(b.nombre || ''),
        tipo: b.tipo === 'ALMACEN' ? 'ALMACEN' : 'TIENDA',
        direccion: String(b.direccion || ''),
        telefono: String(b.telefono || ''),
        numeroSerie: rawSerie,
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al editar local.' });
    }
  });

  app.delete('/api/admin/locales/:id', requireUserManager, (req, res) => {
    try {
      const session = getAuthenticatedSession(req)!;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID de local inválido.' });
        return;
      }
      if (session.role !== 'superadmin') {
        const visible = getVisibleLocalesForSession(session);
        if (!visible.some((l) => l.id === id)) {
          res.status(403).json({ error: 'No tienes permiso para eliminar este local.' });
          return;
        }
      }
      storeDb.deleteLocal(id);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo eliminar local.' });
    }
  });

  app.get('/api/admin/compras', requireAdmin, (_req, res) => {
    res.json(storeDb.listCompras());
  });

  app.post('/api/admin/compras', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const compra = storeDb.createCompra({
        tipoDocumento: String(b.tipoDocumento || 'Factura'),
        serie: String(b.serie || ''),
        numero: String(b.numero || ''),
        fechaEmision: String(b.fechaEmision || ''),
        proveedorId: b.proveedorId ? Number(b.proveedorId) : null,
        localId: Number(b.localId || 1),
        observaciones: String(b.observaciones || ''),
        items: Array.isArray(b.items) ? b.items : [],
      });
      broadcastEvent('product:updated', { refresh: true });
      res.status(201).json(compra);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al registrar compra.' });
    }
  });

  app.get('/api/admin/kardex', requireAdmin, (req, res) => {
    const productId = req.query.productId ? Number(req.query.productId) : undefined;
    res.json(storeDb.listKardex(productId));
  });

  app.get('/api/admin/pagos-recibidos', requireAdmin, (_req, res) => {
    res.json(storeDb.listPagosRecibidos());
  });

  app.post('/api/admin/pagos-recibidos', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const pago = storeDb.createPagoRecibido({
        orderId: Number(b.orderId),
        monto: Number(b.monto),
        metodoPago: String(b.metodoPago || 'Efectivo'),
        comprobantePago: String(b.comprobantePago || ''),
        observacion: String(b.observacion || ''),
      });
      res.status(201).json(pago);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al registrar pago.' });
    }
  });

  app.get('/api/admin/creditos', requireAdmin, (_req, res) => {
    res.json(storeDb.listCreditos());
  });

  app.post('/api/admin/creditos', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const cred = storeDb.createCredito({
        orderId: Number(b.orderId),
        cuotaInicial: Number(b.cuotaInicial || 0),
        numCuotas: Number(b.numCuotas || 1),
        frecuencia: ['semanal', 'quincenal', 'mensual'].includes(String(b.frecuencia))
          ? (String(b.frecuencia) as 'semanal' | 'quincenal' | 'mensual')
          : 'mensual',
      });
      res.status(201).json(cred);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al crear crédito.' });
    }
  });

  app.post('/api/admin/creditos/:id/pagar', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const updated = storeDb.payCuotaCredito(
        Number(req.params.id),
        Number(b.cuotaId),
        Number(b.monto),
        String(b.metodoPago || 'Efectivo')
      );
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al pagar cuota.' });
    }
  });

  app.get('/api/admin/traslados', requireAdmin, (_req, res) => {
    res.json(storeDb.listTraslados());
  });

  app.post('/api/admin/traslados', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const tr = storeDb.createTraslado({
        fecha: String(b.fecha || ''),
        origenLocalId: Number(b.origenLocalId),
        destinoLocalId: Number(b.destinoLocalId),
        observaciones: String(b.observaciones || ''),
        items: Array.isArray(b.items) ? b.items : [],
      });
      res.status(201).json(tr);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al registrar traslado.' });
    }
  });

  app.patch('/api/admin/traslados/:id/anular', requireAdmin, (req, res) => {
    res.json(storeDb.anularTraslado(Number(req.params.id)));
  });

  app.get('/api/admin/usuarios', requireUserManager, (req, res) => {
    const session = getAuthenticatedSession(req)!;
    res.json(
      storeDb.listUsuariosErp({
        includeSuperadmin: session.role === 'superadmin',
      })
    );
  });

  app.post('/api/admin/usuarios', requireUserManager, (req, res) => {
    try {
      const session = getAuthenticatedSession(req)!;
      const b = req.body || {};
      const requestedRol = String(b.rol || 'vendedor');
      const rol: UserRole =
        requestedRol === 'superadmin' || requestedRol === 'admin' || requestedRol === 'vendedor'
          ? requestedRol
          : 'vendedor';
      if (rol === 'superadmin' && session.role !== 'superadmin') {
        res.status(403).json({ error: 'Solo el Superadmin puede crear usuarios Superadmin.' });
        return;
      }
      const rawPassword = typeof b.password === 'string' ? b.password.trim() : '';
      if (rawPassword.length > 0 && rawPassword.length < 6) {
        res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
        return;
      }
      const passwordHash = rawPassword.length > 0 ? hashPassword(rawPassword) : '';
      const assignedLocalId =
        session.role === 'superadmin'
          ? Number(b.localId || 1)
          : Number(session.localId || b.localId || 1);
      res.status(201).json(
        storeDb.createUsuarioErp({
          nombre: String(b.nombre || ''),
          usuario: String(b.usuario || ''),
          email: String(b.email || ''),
          rol,
          localId: assignedLocalId,
          passwordHash,
        })
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al crear usuario.' });
    }
  });

  app.put('/api/admin/usuarios/:id', requireUserManager, (req, res) => {
    try {
      const session = getAuthenticatedSession(req)!;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }
      const target = storeDb.getUsuarioErpById(id);
      if (!target) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }
      if (target.rol === 'superadmin' && session.role !== 'superadmin') {
        res.status(403).json({ error: 'No tienes permiso para ver o modificar un Superadmin.' });
        return;
      }
      const b = req.body || {};
      const requestedRol = String(b.rol ?? target.rol);
      const rol: UserRole =
        requestedRol === 'superadmin' || requestedRol === 'admin' || requestedRol === 'vendedor'
          ? requestedRol
          : target.rol;
      if (rol === 'superadmin' && session.role !== 'superadmin') {
        res.status(403).json({ error: 'Solo el Superadmin puede asignar el rol Superadmin.' });
        return;
      }
      if (session.userId && session.userId === id) {
        if (b.activo === false) {
          res.status(400).json({ error: 'No puedes suspender tu propia cuenta mientras tienes sesión activa.' });
          return;
        }
        if (rol !== target.rol) {
          res.status(400).json({ error: 'No puedes cambiar tu propio rol desde esta sesión.' });
          return;
        }
      }
      const rawPassword = typeof b.password === 'string' ? b.password.trim() : '';
      if (rawPassword.length > 0 && rawPassword.length < 6) {
        res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
        return;
      }
      const passwordHash = rawPassword.length > 0 ? hashPassword(rawPassword) : undefined;
      const assignedLocalId =
        session.role === 'superadmin'
          ? Number(b.localId || target.localId || 1)
          : Number(session.localId || target.localId || 1);
      const nextActivo = b.activo !== undefined ? Boolean(b.activo) : target.activo;

      const updated = storeDb.updateUsuarioErp(id, {
        nombre: String(b.nombre ?? target.nombre),
        usuario: String(b.usuario ?? target.usuario),
        email: b.email !== undefined ? String(b.email) : target.email,
        rol,
        localId: assignedLocalId,
        activo: nextActivo,
        passwordHash,
      });

      if (!nextActivo || passwordHash || rol !== target.rol || assignedLocalId !== target.localId) {
        revokeUserSessions(id);
      }

      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error al editar usuario.' });
    }
  });

  app.patch('/api/admin/usuarios/:id', requireUserManager, (req, res) => {
    const session = getAuthenticatedSession(req)!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const target = storeDb.getUsuarioErpById(id);
    if (!target) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (target.rol === 'superadmin' && session.role !== 'superadmin') {
      res.status(403).json({ error: 'Solo el Superadmin puede modificar una cuenta Superadmin.' });
      return;
    }
    if (req.body?.activo === false && session.userId && session.userId === id) {
      res.status(400).json({ error: 'No puedes suspender tu propia cuenta mientras tienes sesión activa.' });
      return;
    }
    if (typeof req.body?.password === 'string' && req.body.password.trim().length > 0) {
      const nextPass = req.body.password.trim();
      if (nextPass.length < 6) {
        res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
        return;
      }
      storeDb.updateUsuarioPassword(id, hashPassword(nextPass));
      revokeUserSessions(id);
    }
    if (req.body?.activo !== undefined) {
      const nextActivo = Boolean(req.body.activo);
      const updated = storeDb.toggleUsuarioErp(id, nextActivo);
      if (!nextActivo) {
        revokeUserSessions(id);
      }
      res.json(updated);
      return;
    }
    res.json(storeDb.getUsuarioErpById(id));
  });

  // ---------------------------------------------------------------------------
  // Apertura y Cierre de Caja (Ingresos, Egresos, Categorías, Adjuntos Imagen/PDF)
  // ---------------------------------------------------------------------------
  const userCanAccessLocal = (session: ActiveSession, localId: number): boolean => {
    if (session.role === 'superadmin') return true;
    const visible = getVisibleLocalesForSession(session);
    return visible.some((l) => l.id === localId);
  };

  app.get('/api/admin/caja/categorias', requireAdmin, (req, res) => {
    const rawTipo = typeof req.query.tipo === 'string' ? req.query.tipo.toUpperCase() : '';
    const tipo: CajaMovimientoTipo | undefined =
      rawTipo === 'INGRESO' || rawTipo === 'EGRESO' ? rawTipo : undefined;
    res.json(storeDb.listCajaCategorias(tipo));
  });

  app.post('/api/admin/caja/categorias', requireAdmin, (req, res) => {
    try {
      const rawTipo = String(req.body?.tipo || '').toUpperCase();
      if (rawTipo !== 'INGRESO' && rawTipo !== 'EGRESO') {
        res.status(400).json({ error: 'Indica si el tipo es INGRESO o EGRESO.' });
        return;
      }
      const nombre = typeof req.body?.nombre === 'string' ? req.body.nombre : '';
      const created = storeDb.createCajaCategoria(rawTipo, nombre);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo crear el tipo de movimiento.',
      });
    }
  });

  app.post('/api/admin/caja/adjunto', requireAdmin, (req, res) => {
    cajaAttachmentUpload.single('archivo')(req, res, async (uploadErr) => {
      if (uploadErr) {
        res.status(400).json({
          error: uploadErr instanceof Error ? uploadErr.message : 'No se pudo subir el archivo adjunto.',
        });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Adjunta una imagen (JPG, PNG, WebP) o un PDF.' });
        return;
      }
      const resolved = path.resolve(UPLOADS_DIR, req.file.filename);
      const isPdf = req.file.mimetype === 'application/pdf';
      const validMagic = isPdf
        ? hasValidPdfMagicBytes(resolved)
        : hasValidImageMagicBytes(resolved, req.file.mimetype);

      if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !validMagic) {
        try {
          if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
        } catch {
          // ignore cleanup failure
        }
        res.status(400).json({
          error: isPdf
            ? 'El archivo PDF no es válido o está dañado.'
            : 'El archivo de imagen no es válido o está dañado.',
        });
        return;
      }

      const safeName = path
        .basename(req.file.originalname || req.file.filename)
        .replace(/[^\w.\-\s()]/g, '_')
        .slice(0, 120);

      await mysqlPersistence.saveUploadedFile(
        'uploads',
        req.file.filename,
        resolved,
        req.file.mimetype
      );

      res.status(201).json({
        url: `/uploads/${req.file.filename}`,
        nombre: safeName || req.file.filename,
        tipo: (isPdf ? 'pdf' : 'image') as CajaAdjuntoTipo,
      });
    });
  });

  app.get('/api/admin/caja/sesiones', requireAdmin, (req, res) => {
    const session = getAuthenticatedSession(req)!;
    const visibleLocalIds =
      session.role === 'superadmin'
        ? undefined
        : getVisibleLocalesForSession(session).map((l) => l.id);
    res.json(storeDb.listCajaSesiones({ localIds: visibleLocalIds }));
  });

  app.get('/api/admin/caja/sesiones/:id', requireAdmin, (req, res) => {
    const session = getAuthenticatedSession(req)!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de sesión de caja inválido.' });
      return;
    }
    const detail = storeDb.getCajaSesionDetalle(id);
    if (!detail) {
      res.status(404).json({ error: 'Sesión de caja no encontrada.' });
      return;
    }
    if (!userCanAccessLocal(session, detail.localId)) {
      res.status(403).json({ error: 'No tienes permiso para ver la caja de este local.' });
      return;
    }
    res.json(detail);
  });

  app.post('/api/admin/caja/abrir', requireAdmin, (req, res) => {
    try {
      const session = getAuthenticatedSession(req)!;
      const requestedLocalId = Number(req.body?.localId || session.localId || 1);
      if (!Number.isInteger(requestedLocalId) || requestedLocalId <= 0) {
        res.status(400).json({ error: 'Selecciona un local válido.' });
        return;
      }
      if (!userCanAccessLocal(session, requestedLocalId)) {
        res.status(403).json({ error: 'No tienes permiso para abrir caja en este local.' });
        return;
      }
      const created = storeDb.openCajaSesion({
        localId: requestedLocalId,
        montoInicial: Number(req.body?.montoInicial ?? 0),
        usuarioApertura: session.displayName || session.username || 'Administrador',
        observacionesApertura:
          typeof req.body?.observacionesApertura === 'string' ? req.body.observacionesApertura : '',
      });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo abrir la caja.',
      });
    }
  });

  app.post('/api/admin/caja/sesiones/:id/movimientos', requireAdmin, (req, res) => {
    try {
      const session = getAuthenticatedSession(req)!;
      const cajaId = Number(req.params.id);
      if (!Number.isInteger(cajaId) || cajaId <= 0) {
        res.status(400).json({ error: 'ID de caja inválido.' });
        return;
      }
      const existing = storeDb.getCajaSesionDetalle(cajaId);
      if (!existing) {
        res.status(404).json({ error: 'Sesión de caja no encontrada.' });
        return;
      }
      if (!userCanAccessLocal(session, existing.localId)) {
        res.status(403).json({ error: 'No tienes permiso para registrar movimientos en esta caja.' });
        return;
      }
      const b = req.body || {};
      const rawTipo = String(b.tipo || '').toUpperCase();
      if (rawTipo !== 'INGRESO' && rawTipo !== 'EGRESO') {
        res.status(400).json({ error: 'Tipo de movimiento inválido (INGRESO o EGRESO).' });
        return;
      }
      const result = storeDb.addCajaMovimiento({
        cajaId,
        tipo: rawTipo,
        categoriaId: b.categoriaId ? Number(b.categoriaId) : null,
        categoriaNombre: typeof b.categoriaNombre === 'string' ? b.categoriaNombre : undefined,
        concepto: typeof b.concepto === 'string' ? b.concepto : '',
        metodoPago: String(b.metodoPago || 'efectivo') as CajaMetodoPago,
        monto: Number(b.monto ?? 0),
        comprobanteRef: typeof b.comprobanteRef === 'string' ? b.comprobanteRef : '',
        adjuntoUrl: typeof b.adjuntoUrl === 'string' ? b.adjuntoUrl : '',
        adjuntoNombre: typeof b.adjuntoNombre === 'string' ? b.adjuntoNombre : '',
        adjuntoTipo: (typeof b.adjuntoTipo === 'string' ? b.adjuntoTipo : '') as CajaAdjuntoTipo,
        usuarioRegistro: session.displayName || session.username || 'Administrador',
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo registrar el movimiento.',
      });
    }
  });

  app.delete('/api/admin/caja/movimientos/:id', requireAdmin, (req, res) => {
    try {
      const session = getAuthenticatedSession(req)!;
      const movId = Number(req.params.id);
      if (!Number.isInteger(movId) || movId <= 0) {
        res.status(400).json({ error: 'ID de movimiento inválido.' });
        return;
      }
      const movInfo = storeDb.getCajaMovimientoById(movId);
      if (!movInfo) {
        res.status(404).json({ error: 'Movimiento no encontrado.' });
        return;
      }
      if (!userCanAccessLocal(session, movInfo.localId)) {
        res.status(403).json({ error: 'No tienes permiso para eliminar movimientos de esta caja.' });
        return;
      }
      const deleted = storeDb.deleteCajaMovimiento(movId);
      if (deleted.adjuntoUrl && deleted.adjuntoUrl.startsWith('/uploads/caja_')) {
        const filename = path.basename(deleted.adjuntoUrl);
        const resolved = path.resolve(UPLOADS_DIR, filename);
        if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
          try {
            fs.unlinkSync(resolved);
          } catch {
            // ignore unlink errors
          }
        }
        void mysqlPersistence.deleteUploadedFile('uploads', filename);
      }
      const updatedSesion = storeDb.getCajaSesionDetalle(deleted.cajaId);
      res.json({ deleted: true, sesion: updatedSesion });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo eliminar el movimiento.',
      });
    }
  });

  app.post('/api/admin/caja/sesiones/:id/cerrar', requireAdmin, (req, res) => {
    try {
      const session = getAuthenticatedSession(req)!;
      const cajaId = Number(req.params.id);
      if (!Number.isInteger(cajaId) || cajaId <= 0) {
        res.status(400).json({ error: 'ID de sesión de caja inválido.' });
        return;
      }
      const existing = storeDb.getCajaSesionDetalle(cajaId);
      if (!existing) {
        res.status(404).json({ error: 'Sesión de caja no encontrada.' });
        return;
      }
      if (!userCanAccessLocal(session, existing.localId)) {
        res.status(403).json({ error: 'No tienes permiso para cerrar la caja de este local.' });
        return;
      }
      const closed = storeDb.closeCajaSesion(cajaId, {
        montoCierreReal: Number(req.body?.montoCierreReal ?? 0),
        usuarioCierre: session.displayName || session.username || 'Administrador',
        observacionesCierre:
          typeof req.body?.observacionesCierre === 'string' ? req.body.observacionesCierre : '',
      });
      res.json(closed);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo cerrar la caja.',
      });
    }
  });

  app.get('/api/admin/export-sql', requireSuperAdmin, (_req, res) => {
    const sqlDump = storeDb.generateHostingerSqlDump();
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="tienda_extension_db_k7m2x9.sql"'
    );
    res.send(sqlDump);
  });

  const BRIDGE_ALLOWLIST: Record<string, { filename: string; contentType: string }> = {
    'crear_base_datos_completa.sql': {
      filename: 'crear_base_datos_completa.sql',
      contentType: 'application/sql; charset=utf-8',
    },
    'tienda_extension.sql': {
      filename: 'tienda_extension.sql',
      contentType: 'application/sql; charset=utf-8',
    },
    'config_tienda.php': {
      filename: 'config_tienda.php',
      contentType: 'application/x-httpd-php; charset=utf-8',
    },
    'api.php': {
      filename: 'api.php',
      contentType: 'application/x-httpd-php; charset=utf-8',
    },
    '.htaccess': {
      filename: '.htaccess',
      contentType: 'text/plain; charset=utf-8',
    },
    'README_HOSTINGER.md': {
      filename: 'README_HOSTINGER.md',
      contentType: 'text/markdown; charset=utf-8',
    },
  };

  app.get('/api/admin/hostinger-bridge/:file', requireSuperAdmin, (req, res) => {
    const requested = String(req.params.file || '');
    const entry = Object.prototype.hasOwnProperty.call(BRIDGE_ALLOWLIST, requested)
      ? BRIDGE_ALLOWLIST[requested]
      : null;
    if (!entry) {
      res.status(404).json({ error: 'Archivo de integración no encontrado.' });
      return;
    }
    const bridgeDir = path.resolve(ROOT_DIR, 'hostinger_php_bridge');
    const filePath = path.resolve(bridgeDir, entry.filename);
    if (!filePath.startsWith(bridgeDir + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Archivo aún no disponible.' });
      return;
    }
    res.setHeader('Content-Type', entry.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${entry.filename}"`);
    res.sendFile(filePath);
  });

  const crc32Table = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  const computeCrc32 = (buf: Buffer): number => {
    if (typeof (zlib as unknown as { crc32?: (b: Buffer) => number }).crc32 === 'function') {
      return (zlib as unknown as { crc32: (b: Buffer) => number }).crc32(buf) >>> 0;
    }
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc = crc32Table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };

  const buildZipArchive = (entries: Array<{ name: string; data: Buffer }>): Buffer => {
    const localParts: Buffer[] = [];
    const centralParts: Buffer[] = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
      const crc = computeCrc32(entry.data);
      const compressed = zlib.deflateRawSync(entry.data, { level: 6 });

      const localHeader = Buffer.alloc(30);
      localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
      localHeader.writeUInt16LE(20, 4); // Version needed
      localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
      localHeader.writeUInt16LE(8, 8); // Deflate compression
      localHeader.writeUInt16LE(0, 10);
      localHeader.writeUInt16LE(0x5421, 12);
      localHeader.writeUInt32LE(crc, 14);
      localHeader.writeUInt32LE(compressed.length, 18);
      localHeader.writeUInt32LE(entry.data.length, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      localHeader.writeUInt16LE(0, 28);

      localParts.push(localHeader, nameBuf, compressed);

      const centralHeader = Buffer.alloc(46);
      centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
      centralHeader.writeUInt16LE((3 << 8) | 20, 4); // Version made by: Unix (3) + ZIP 2.0
      centralHeader.writeUInt16LE(20, 6); // Version needed
      centralHeader.writeUInt16LE(0x0800, 8);
      centralHeader.writeUInt16LE(8, 10);
      centralHeader.writeUInt16LE(0, 12);
      centralHeader.writeUInt16LE(0x5421, 14);
      centralHeader.writeUInt32LE(crc, 16);
      centralHeader.writeUInt32LE(compressed.length, 20);
      centralHeader.writeUInt32LE(entry.data.length, 24);
      centralHeader.writeUInt16LE(nameBuf.length, 28);
      centralHeader.writeUInt16LE(0, 30);
      centralHeader.writeUInt16LE(0, 32);
      centralHeader.writeUInt16LE(0, 34);
      centralHeader.writeUInt16LE(0, 36);
      centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38); // Regular file rw-r--r-- (0644)
      centralHeader.writeUInt32LE(offset, 42);

      centralParts.push(centralHeader, nameBuf);
      offset += localHeader.length + nameBuf.length + compressed.length;
    }

    const centralDirSize = centralParts.reduce((sum, b) => sum + b.length, 0);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralDirSize, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, ...centralParts, eocd]);
  };

  const collectDistFiles = (dir: string, baseDir: string, out: Array<{ name: string; data: Buffer }>) => {
    if (!fs.existsSync(dir)) return;
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, item.name);
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      if (relPath.startsWith('assets/aistudio')) continue;
      if (item.isDirectory()) {
        collectDistFiles(fullPath, baseDir, out);
      } else if (item.isFile()) {
        out.push({ name: relPath, data: fs.readFileSync(fullPath) });
      }
    }
  };

  app.get('/api/admin/hostinger-package.zip', requireSuperAdmin, (_req, res) => {
    const buildDir = path.resolve(ROOT_DIR, 'dist');
    if (!fs.existsSync(path.join(buildDir, 'index.html'))) {
      res.status(400).json({
        error: 'Primero ejecuta "npm run build" para compilar el frontend antes de generar el ZIP.',
      });
      return;
    }

    const entries: Array<{ name: string; data: Buffer }> = [];
    collectDistFiles(buildDir, buildDir, entries);

    const bridgeDir = path.resolve(ROOT_DIR, 'hostinger_php_bridge');
    for (const file of ['api.php', 'config_tienda.php', '.htaccess']) {
      const fp = path.join(bridgeDir, file);
      if (fs.existsSync(fp)) {
        entries.push({ name: file, data: fs.readFileSync(fp) });
      }
    }
    for (const sqlFile of ['crear_base_datos_completa.sql', 'tienda_extension.sql']) {
      const fp = path.join(bridgeDir, sqlFile);
      if (fs.existsSync(fp)) {
        entries.push({ name: `sql/${sqlFile}`, data: fs.readFileSync(fp) });
      }
    }

    const guide = [
      'INSTRUCCIONES PARA HOSTINGER (SUBIDA POR ZIP A public_html - SIN NODE.JS NI ERROR 503/403)',
      '=========================================================================================',
      '',
      '1. En Hostinger hPanel -> Administrador de archivos -> entra a la carpeta public_html/.',
      '   (Si tenías una app Node.js activa para este dominio, desactívala para que Apache/PHP sirva public_html/).',
      '2. Sube este archivo mercova_hostinger_public_html.zip dentro de public_html/ y haz clic en "Extraer".',
      '   Verifica que index.html, api.php, config_tienda.php y .htaccess queden DIRECTAMENTE en public_html/',
      '   (NO dentro de una subcarpeta extra).',
      '3. Permisos recomendados si aparece 403 Forbidden:',
      '   - Carpetas (public_html, assets, uploads): 755',
      '   - Archivos (index.html, .htaccess, api.php, config_tienda.php): 644',
      '4. Edita public_html/config_tienda.php y coloca tu clave de MySQL en DB_PASS (o defínela como variable DB_PASSWORD):',
      '   - DB_NAME: u619026678_db_k7m2x9',
      '   - DB_USER: u619026678_usr_a4f8c1',
      '5. En phpMyAdmin selecciona la base de datos u619026678_db_k7m2x9:',
      '   - Si está vacía, importa sql/crear_base_datos_completa.sql',
      '   - Si ya tiene tus tablas del ERP, importa solo sql/tienda_extension.sql',
      '6. Abre tu dominio en el navegador.',
    ].join('\n');
    entries.push({ name: 'LEEME_HOSTINGER.txt', data: Buffer.from(guide, 'utf8') });

    const zipBuffer = buildZipArchive(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="mercova_hostinger_public_html.zip"');
    res.send(zipBuffer);
  });

  // ---------------------------------------------------------------------------
  // Hostinger MySQL Persistence Status, Manual Sync & SQLite Backup (Superadmin)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/persistence-status', requireSuperAdmin, (_req, res) => {
    res.json(mysqlPersistence.getStatus());
  });

  app.post('/api/admin/persistence-sync', requireSuperAdmin, async (_req, res) => {
    try {
      const statusBefore = mysqlPersistence.getStatus();
      if (!statusBefore.configured) {
        res.status(400).json({
          error:
            'Faltan configurar las variables DB_HOST, DB_NAME, DB_USER y DB_PASSWORD en Hostinger para activar la sincronización MySQL.',
          status: statusBefore,
        });
        return;
      }
      const ok = await mysqlPersistence.syncDatabaseFromDisk(checkpointDatabase, { force: true });
      const status = mysqlPersistence.getStatus();
      if (!ok) {
        res.status(502).json({
          error: status.lastError || 'No se pudo conectar o sincronizar con MySQL de Hostinger.',
          status,
        });
        return;
      }
      res.json({ ok: true, status });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Error al sincronizar con MySQL.',
        status: mysqlPersistence.getStatus(),
      });
    }
  });

  app.get('/api/admin/backup-db', requireSuperAdmin, (_req, res) => {
    try {
      checkpointDatabase();
      if (!fs.existsSync(DB_PATH)) {
        res.status(404).json({ error: 'Archivo de base de datos no encontrado.' });
        return;
      }
      const dbBuffer = fs.readFileSync(DB_PATH);
      const dateStr = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/vnd.sqlite3');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="mercova_backup_${dateStr}.db"`
      );
      res.setHeader('Cache-Control', 'no-store');
      res.send(dbBuffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'No se pudo generar el respaldo de la base de datos.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // API 404 & Favicon Handlers (prevent stray 404 Not Found browser/asset errors)
  // ---------------------------------------------------------------------------
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API no encontrado.' });
  });

  // Reject plain HTTP GETs to /ws cleanly instead of falling through to index.html
  app.get('/ws', (_req, res) => {
    res.status(426).json({ error: 'Upgrade Required' });
  });

  app.get('/favicon.ico', (_req, res) => {
    const candidates: Array<{ file: string; type: string }> = [
      { file: path.resolve(ROOT_DIR, 'dist', 'favicon.ico'), type: 'image/x-icon' },
      { file: path.resolve(ROOT_DIR, 'public', 'favicon.ico'), type: 'image/x-icon' },
      { file: path.resolve(ROOT_DIR, 'dist', 'favicon.svg'), type: 'image/svg+xml' },
      { file: path.resolve(ROOT_DIR, 'public', 'favicon.svg'), type: 'image/svg+xml' },
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate.file)) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
        res.type(candidate.type).sendFile(candidate.file);
        return;
      }
    }
    res.status(204).end();
  });

  // ---------------------------------------------------------------------------
  // Frontend Mounting (Vite middleware in dev, dist in production)
  // ---------------------------------------------------------------------------
  const distDir = path.resolve(ROOT_DIR, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isDevCli =
    process.env.npm_lifecycle_event === 'dev' ||
    process.argv.some((arg) => arg.includes('tsx')) ||
    process.execArgv.some((arg) => arg.includes('tsx'));
  const isProd =
    process.env.NODE_ENV === 'production' || (hasBuiltDist && !isDevCli);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Hashed Vite bundles: cache 1 year on Hostinger hCDN & browser
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '365d',
        immutable: true,
      })
    );
    // Product & brand images: cache 7 days on Hostinger hCDN & browser
    app.use(
      '/src/assets',
      express.static(path.join(distDir, 'src', 'assets'), {
        maxAge: '7d',
      })
    );
    app.use(
      express.static(distDir, {
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

      bootStage = 'ready';
      bootReady = true;
    } catch (err) {
      bootError = err instanceof Error ? err.message.slice(0, 240) : 'Error interno de inicialización.';
      console.error(`Mercova boot failed at stage "${bootStage}":`, err);
    }
  })();

  await bootPromise;
}

startServer().catch((err) => {
  console.error('Failed to start Mercova server:', err);
  process.exit(1);
});
