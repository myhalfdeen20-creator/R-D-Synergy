export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  exec(query: string): Promise<{ count: number; duration: number }>;
  batch?<T = Record<string, unknown>>(
    statements: D1PreparedStatement[]
  ): Promise<Array<{ results?: T[]; success: boolean }>>;
}

export interface CloudflareEnv {
  DB: D1Database;
  ALLOWED_ORIGIN?: string;
  DEFAULT_USER_PASSWORD?: string;
  REQUIRE_STRONG_INITIAL_PASSWORD?: string;
}

export interface PagesFunctionContext<Env = CloudflareEnv> {
  request: Request;
  env: Env;
  params: Record<string, string | string[]>;
}
