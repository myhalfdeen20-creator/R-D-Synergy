import { DatabaseSync } from 'node:sqlite';
import { D1Database, D1PreparedStatement } from '../functions/_shared/d1Types';

type SqlParam = string | number | bigint | Uint8Array | null;

function toSqlParams(values: unknown[]): SqlParam[] {
  return values.map((val) => {
    if (val === undefined || val === null) return null;
    if (
      typeof val === 'string' ||
      typeof val === 'number' ||
      typeof val === 'bigint' ||
      val instanceof Uint8Array
    ) {
      return val;
    }
    if (typeof val === 'boolean') return val ? 1 : 0;
    return String(val);
  });
}

function cloneRow<T>(row: unknown): T {
  return Object.assign({}, row) as T;
}

/**
 * Wraps Node 22's built-in `node:sqlite` (`DatabaseSync`) behind the exact
 * Cloudflare D1 `D1Database` contract so local preview and tests run identical
 * SQL queries and business logic to Cloudflare Pages Functions + D1.
 */
export function createNodeSqliteD1Adapter(sqlite: DatabaseSync): D1Database {
  const makeStatement = (query: string, boundValues: SqlParam[] = []): D1PreparedStatement => ({
    bind(...values: unknown[]) {
      return makeStatement(query, toSqlParams(values));
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const stmt = sqlite.prepare(query);
      const row = stmt.get(...boundValues) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName) {
        return (row[colName] as T) ?? null;
      }
      return cloneRow<T>(row);
    },
    async run() {
      const stmt = sqlite.prepare(query);
      const result = stmt.run(...boundValues);
      return {
        success: true,
        meta: {
          changes: Number(result.changes),
          last_row_id: Number(result.lastInsertRowid),
        },
      };
    },
    async all<T = Record<string, unknown>>() {
      const stmt = sqlite.prepare(query);
      const rows = stmt.all(...boundValues);
      return {
        success: true,
        results: rows.map((r) => cloneRow<T>(r)),
      };
    },
  });

  return {
    prepare(query: string) {
      return makeStatement(query);
    },
    async exec(query: string) {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    async batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]) {
      if (statements.length === 0) return [];
      const results: Array<{ results?: T[]; success: boolean }> = [];
      let startedTx = false;
      try {
        sqlite.exec('BEGIN IMMEDIATE');
        startedTx = true;
      } catch {
        // Already inside an outer transaction
        startedTx = false;
      }
      try {
        for (const stmt of statements) {
          const res = await stmt.run();
          results.push({ success: res.success });
        }
        if (startedTx) {
          sqlite.exec('COMMIT');
        }
        return results;
      } catch (err) {
        if (startedTx) {
          try {
            sqlite.exec('ROLLBACK');
          } catch {
            // Ignore rollback error if transaction already aborted
          }
        }
        throw err;
      }
    },
  };
}
