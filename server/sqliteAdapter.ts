/**
 * Cross-runtime SQLite adapter with zero native GLIBC dependencies.
 * Automatically uses:
 *  1. `bun:sqlite` when running on Bun (e.g. Hostinger Bun runtime)
 *  2. `node:sqlite` (`DatabaseSync`) when running on Node.js 22+
 *
 * Eliminates `better-sqlite3` `ERR_DLOPEN_FAILED` / `GLIBC_2.29 not found` crashes.
 */

export interface SqliteRunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface SqliteStatement {
  run(...params: unknown[]): SqliteRunResult;
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
}

export interface SqliteDatabase {
  exec(sql: string): void;
  pragma(statement: string): void;
  prepare(sql: string): SqliteStatement;
  transaction<T extends (...args: never[]) => unknown>(fn: T): T;
}

function normalizeParam(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

function normalizeParams(params: unknown[]): unknown[] {
  return params.map(normalizeParam);
}

function toPlainObject(row: unknown): unknown {
  if (row === null || row === undefined) return undefined;
  if (typeof row === 'object' && Object.getPrototypeOf(row) === null) {
    return { ...(row as Record<string, unknown>) };
  }
  return row;
}

type RawDatabaseCtor = new (filename: string) => {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...params: unknown[]): { changes?: number | bigint; lastInsertRowid?: number | bigint };
    get(...params: unknown[]): unknown;
    all(...params: unknown[]): unknown[];
  };
};

let cachedCtor: { kind: 'bun' | 'node'; Ctor: RawDatabaseCtor } | null = null;

async function resolveSqliteCtor(): Promise<{ kind: 'bun' | 'node'; Ctor: RawDatabaseCtor }> {
  if (cachedCtor) return cachedCtor;

  const isBun = typeof (globalThis as { Bun?: unknown }).Bun !== 'undefined';
  if (isBun) {
    const bunSpecifier = 'bun:sqlite';
    const mod = (await import(bunSpecifier)) as { Database: RawDatabaseCtor };
    cachedCtor = { kind: 'bun', Ctor: mod.Database };
    return cachedCtor;
  }

  const nodeSpecifier = 'node:sqlite';
  const mod = (await import(nodeSpecifier)) as { DatabaseSync: RawDatabaseCtor };
  cachedCtor = { kind: 'node', Ctor: mod.DatabaseSync };
  return cachedCtor;
}

const sqliteEngine = await resolveSqliteCtor();

export function openSqliteDatabase(filename: string): SqliteDatabase {
  const raw = new sqliteEngine.Ctor(filename);
  let txDepth = 0;

  return {
    exec(sql: string): void {
      raw.exec(sql);
    },

    pragma(statement: string): void {
      const cleaned = statement.trim().replace(/;+$/, '');
      if (!cleaned) return;
      raw.exec(`PRAGMA ${cleaned}`);
    },

    prepare(sql: string): SqliteStatement {
      const stmt = raw.prepare(sql);
      return {
        run(...params: unknown[]): SqliteRunResult {
          const result = stmt.run(...normalizeParams(params));
          return {
            changes: Number(result?.changes ?? 0),
            lastInsertRowid: Number(result?.lastInsertRowid ?? 0),
          };
        },
        get(...params: unknown[]): unknown {
          const row = stmt.get(...normalizeParams(params));
          return toPlainObject(row);
        },
        all(...params: unknown[]): unknown[] {
          const rows = stmt.all(...normalizeParams(params));
          if (!Array.isArray(rows)) return [];
          return rows.map((row) => toPlainObject(row));
        },
      };
    },

    transaction<T extends (...args: never[]) => unknown>(fn: T): T {
      const wrapped = ((...args: Parameters<T>): ReturnType<T> => {
        const isTop = txDepth === 0;
        const savepoint = `sp_${txDepth}`;
        raw.exec(isTop ? 'BEGIN' : `SAVEPOINT ${savepoint}`);
        txDepth += 1;
        try {
          const out = fn(...args) as ReturnType<T>;
          txDepth -= 1;
          raw.exec(isTop ? 'COMMIT' : `RELEASE SAVEPOINT ${savepoint}`);
          return out;
        } catch (err) {
          txDepth -= 1;
          try {
            raw.exec(
              isTop
                ? 'ROLLBACK'
                : `ROLLBACK TO SAVEPOINT ${savepoint}; RELEASE SAVEPOINT ${savepoint}`
            );
          } catch {
            // Preserve original error
          }
          throw err;
        }
      }) as T;
      return wrapped;
    },
  };
}
