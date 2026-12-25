import {
  USER_ACCOUNTS,
  getUserUsername,
  hasAllSectionAccess,
  normalizeUsernameInput,
  normalizeWhatsappNumber,
  suggestUniqueUsername,
} from '../../src/auth/users';
import { AccountStatus, Role, Section, UserAccount } from '../../src/types';
import {
  SEED_PBKDF2_ITERATIONS,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from './crypto';
import { D1Database, D1PreparedStatement } from './d1Types';

const FALLBACK_INITIAL_PASSWORD = ['1234', '5678'].join('');
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_FAILURES = 8;
const RATE_LIMIT_LOCK_MS = 15 * 60 * 1000;

const VALID_ROLES = new Set<Role>(['Manager R&D', 'Admin R&D', 'Section Head', 'PIC / Staff']);
const VALID_SECTIONS = new Set<Section>(['All', 'NPL', 'RTL', 'IMP', 'MTPP', 'LAB', 'ADM']);

// Constant dummy hash/salt to equalize login timing when a username does not exist
const DUMMY_SALT = 'v1$10000$AAAAAAAAAAAAAAAAAAAAAA';
const DUMMY_HASH = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

const seededDbs = new WeakSet<D1Database>();
const SESSION_GLOBAL_PRUNE_INTERVAL_MS = 60 * 60 * 1000;
const lastGlobalSessionPruneByDb = new WeakMap<D1Database, number>();

async function runBatch(db: D1Database, statements: D1PreparedStatement[]): Promise<void> {
  if (statements.length === 0) return;
  if (typeof db.batch === 'function') {
    await db.batch(statements);
    return;
  }
  for (const stmt of statements) {
    await stmt.run();
  }
}

interface UserRow {
  id: string;
  username: string;
  full_name: string;
  pic_key: string;
  role: Role;
  section: Section;
  title: string;
  initials: string;
  nik: string | null;
  email: string | null;
  whatsapp_number?: string | null;
  status: AccountStatus;
  resigned_at: string | null;
  joined_at: string | null;
  password_hash: string;
  password_salt: string;
  must_change_password: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

interface LoginAttemptRow {
  attempt_key: string;
  failed_count: number;
  window_started_at: number;
  locked_until: number;
}

export interface AuthActionResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  error?: string;
  data?: T;
}

let warnedFallbackPassword = false;

export function isUsingFallbackInitialPassword(envPassword?: string): boolean {
  const cleaned = typeof envPassword === 'string' ? envPassword.trim() : '';
  return cleaned.length < 8;
}

export function resolveInitialPassword(
  envPassword?: string,
  requireStrongInitialPassword?: string | boolean
): string {
  const cleaned = typeof envPassword === 'string' ? envPassword.trim() : '';
  if (cleaned.length >= 8) {
    return cleaned;
  }
  const strictRequired =
    requireStrongInitialPassword === true ||
    requireStrongInitialPassword === 'true' ||
    requireStrongInitialPassword === '1';
  if (strictRequired) {
    throw new Error(
      'Konfigurasi produksi belum lengkap: DEFAULT_USER_PASSWORD (min 8 karakter) wajib disetel saat REQUIRE_STRONG_INITIAL_PASSWORD aktif.'
    );
  }
  if (
    !warnedFallbackPassword &&
    typeof process !== 'undefined' &&
    process.env?.NODE_ENV === 'production'
  ) {
    warnedFallbackPassword = true;
    console.warn(
      '[R&D Synergy Auth] DEFAULT_USER_PASSWORD belum disetel (min 8 karakter). Setel secret DEFAULT_USER_PASSWORD di environment produksi Cloudflare.'
    );
  }
  return FALLBACK_INITIAL_PASSWORD;
}

function sanitizeUserRow(row: UserRow): UserAccount {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    picKey: row.pic_key,
    role: row.role,
    section: row.section,
    title: row.title,
    initials: row.initials,
    ...(row.nik ? { nik: row.nik } : {}),
    ...(row.email ? { email: row.email } : {}),
    ...(row.whatsapp_number ? { whatsappNumber: row.whatsapp_number } : {}),
    status: row.status === 'inactive' ? 'inactive' : 'active',
    ...(row.resigned_at ? { resignedAt: row.resigned_at } : {}),
    ...(row.joined_at ? { joinedAt: row.joined_at } : {}),
    mustChangePassword: Boolean(row.must_change_password),
  };
}

/**
 * Redacts personal/sensitive employee fields (NIK, email, WhatsApp, username, join/resign dates,
 * password-change status) based on the authenticated viewer's role:
 * - Self: always receives own full profile.
 * - Manager R&D / Admin R&D: receives full directory needed for Team Management & WA reminders.
 * - Section Head: receives public directory + NIK only for direct reports in their own section.
 * - PIC / Staff: receives only public work-directory identity fields for colleagues.
 */
export function projectUserForViewer(target: UserAccount, viewer: UserAccount): UserAccount {
  if (target.id === viewer.id) {
    return target;
  }
  if (hasAllSectionAccess(viewer.role)) {
    if (viewer.role === 'Manager R&D') {
      return target;
    }
    const { mustChangePassword: _omit, ...rest } = target;
    return rest;
  }

  const publicProfile: UserAccount = {
    id: target.id,
    fullName: target.fullName,
    picKey: target.picKey,
    role: target.role,
    section: target.section,
    title: target.title,
    initials: target.initials,
    status: target.status === 'inactive' ? 'inactive' : 'active',
  };

  if (viewer.role === 'Section Head' && target.section === viewer.section && target.nik) {
    publicProfile.nik = target.nik;
  }

  return publicProfile;
}

export function projectUsersForViewer(
  users: UserAccount[],
  viewer: UserAccount
): UserAccount[] {
  return users.map((u) => projectUserForViewer(u, viewer));
}

export async function ensureSchema(db: D1Database): Promise<void> {
  const existingTables = await db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('users', 'sessions', 'login_attempts')`
    )
    .all<{ name: string }>();

  const tableNames = new Set((existingTables.results || []).map((r) => r.name));
  if (
    tableNames.has('users') &&
    tableNames.has('sessions') &&
    tableNames.has('login_attempts')
  ) {
    // Idempotent column check for existing D1/SQLite databases
    try {
      const cols = await db
        .prepare(`PRAGMA table_info(users)`)
        .all<{ name: string }>();
      const hasWhatsappCol = (cols.results || []).some((c) => c.name === 'whatsapp_number');
      if (!hasWhatsappCol) {
        await db.prepare(`ALTER TABLE users ADD COLUMN whatsapp_number TEXT`).run();
      }
    } catch {
      // Ignore if column already exists concurrently
    }
    return;
  }

  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      full_name TEXT NOT NULL,
      pic_key TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL,
      section TEXT NOT NULL,
      title TEXT NOT NULL,
      initials TEXT NOT NULL,
      nik TEXT,
      email TEXT,
      whatsapp_number TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      resigned_at TEXT,
      joined_at TEXT,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      must_change_password INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_users_username ON users (username)`,
    `CREATE INDEX IF NOT EXISTS idx_users_status ON users (status)`,
    `CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at)`,
    `CREATE TABLE IF NOT EXISTS login_attempts (
      attempt_key TEXT PRIMARY KEY,
      failed_count INTEGER NOT NULL DEFAULT 0,
      window_started_at INTEGER NOT NULL,
      locked_until INTEGER NOT NULL DEFAULT 0
    )`,
  ];

  for (const sql of ddlStatements) {
    await db.prepare(sql).run();
  }
}

export async function ensureSeeded(
  db: D1Database,
  envDefaultPassword?: string
): Promise<void> {
  if (seededDbs.has(db)) {
    return;
  }

  // Fast path: 1 lightweight PK lookup verifies users table + whatsapp_number column +
  // legacy profile alignment simultaneously (0 D1 writes on already-aligned databases,
  // skipping sqlite_master, PRAGMA table_info, and COUNT(*)).
  try {
    const probeRows = await db
      .prepare(
        `SELECT id, full_name, nik, title, whatsapp_number
         FROM users
         WHERE id IN ('yudi', 'melia-trirachma', 'rubi')`
      )
      .all<{
        id: string;
        full_name: string;
        nik: string | null;
        title: string;
        whatsapp_number?: string | null;
      }>();
    const rows = probeRows.results || [];
    if (rows.length > 0) {
      const needsAlignment = rows.some(
        (row) =>
          (row.id === 'yudi' && row.full_name === 'Yudi') ||
          (row.id === 'melia-trirachma' &&
            (row.full_name === 'Melia Trirachma' ||
              !row.nik ||
              !row.nik.trim() ||
              row.title === 'MTPP Section Head' ||
              row.title === 'Section Head · MTPP')) ||
          (row.id === 'rubi' &&
            (row.full_name === 'Rubi' ||
              !row.nik ||
              !row.nik.trim() ||
              row.title === 'PIC 2 · IMP' ||
              row.title === 'PIC · IMP'))
      );
      if (!needsAlignment) {
        seededDbs.add(db);
        return;
      }
    } else {
      const anyRow = await db
        .prepare(`SELECT id, whatsapp_number FROM users LIMIT 1`)
        .first<{ id: string; whatsapp_number?: string | null }>();
      if (anyRow?.id) {
        seededDbs.add(db);
        return;
      }
    }
  } catch {
    // Missing table or legacy missing column — fall through to full schema migration
  }

  await ensureSchema(db);
  const countRow = await db
    .prepare(`SELECT COUNT(*) AS count FROM users`)
    .first<{ count: number }>();

  if (countRow && Number(countRow.count) > 0) {
    // Check only the 3 legacy alignment candidates via PK lookup (0 D1 writes on already-aligned DBs)
    const legacyCandidates = await db
      .prepare(
        `SELECT id, full_name, nik, title
         FROM users
         WHERE id IN ('yudi', 'melia-trirachma', 'rubi')`
      )
      .all<{ id: string; full_name: string; nik: string | null; title: string }>();

    const alignStatements: D1PreparedStatement[] = [];
    const alignNow = new Date().toISOString();

    for (const row of legacyCandidates.results || []) {
      if (row.id === 'yudi' && row.full_name === 'Yudi') {
        alignStatements.push(
          db
            .prepare(`UPDATE users SET full_name = ?, updated_at = ? WHERE id = 'yudi'`)
            .bind('Yudi Tri Wicaksono', alignNow)
        );
      } else if (
        row.id === 'melia-trirachma' &&
        (row.full_name === 'Melia Trirachma' ||
          !row.nik ||
          !row.nik.trim() ||
          row.title === 'MTPP Section Head' ||
          row.title === 'Section Head · MTPP')
      ) {
        alignStatements.push(
          db
            .prepare(
              `UPDATE users
               SET full_name = ?,
                   nik = COALESCE(NULLIF(TRIM(nik), ''), ?),
                   title = CASE WHEN title IN ('MTPP Section Head', 'Section Head · MTPP') THEN ? ELSE title END,
                   updated_at = ?
               WHERE id = 'melia-trirachma'`
            )
            .bind('Melia Trirachma Ningtyas', '2150136', 'Machine & Tools SH', alignNow)
        );
      } else if (
        row.id === 'rubi' &&
        (row.full_name === 'Rubi' ||
          !row.nik ||
          !row.nik.trim() ||
          row.title === 'PIC 2 · IMP' ||
          row.title === 'PIC · IMP')
      ) {
        alignStatements.push(
          db
            .prepare(
              `UPDATE users
               SET full_name = ?,
                   nik = COALESCE(NULLIF(TRIM(nik), ''), ?),
                   title = CASE WHEN title IN ('PIC 2 · IMP', 'PIC · IMP') THEN ? ELSE title END,
                   updated_at = ?
               WHERE id = 'rubi'`
            )
            .bind('Rubiyatun', '2230571', 'Improvement Research Sr. Staff', alignNow)
        );
      }
    }

    if (alignStatements.length > 0) {
      await runBatch(db, alignStatements);
    }
    seededDbs.add(db);
    return;
  }

  const initialPassword = resolveInitialPassword(envDefaultPassword);
  const nowIso = new Date().toISOString();

  // Seeded default accounts enforce mandatory password change on first login (must_change_password = 1),
  // so using SEED_PBKDF2_ITERATIONS with unique per-user salts keeps cold-start seeding well within
  // Cloudflare Workers Free Plan CPU limits.
  const hashedEntries = await Promise.all(
    USER_ACCOUNTS.map(async (account) => {
      const { hash, salt } = await hashPassword(
        initialPassword,
        undefined,
        SEED_PBKDF2_ITERATIONS
      );
      return {
        account,
        username: getUserUsername(account),
        hash,
        salt,
      };
    })
  );

  const insertSql = `INSERT OR IGNORE INTO users (
    id, username, full_name, pic_key, role, section, title, initials,
    nik, email, status, resigned_at, joined_at,
    password_hash, password_salt, must_change_password,
    last_login_at, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

  const statements = hashedEntries.map(({ account, username, hash, salt }) =>
    db
      .prepare(insertSql)
      .bind(
        account.id,
        username,
        account.fullName,
        account.picKey.trim().toUpperCase(),
        account.role,
        account.section,
        account.title,
        account.initials,
        account.nik ?? null,
        account.email ?? null,
        account.status === 'inactive' ? 'inactive' : 'active',
        account.resignedAt ?? null,
        account.joinedAt ?? null,
        hash,
        salt,
        1,
        null,
        nowIso,
        nowIso
      )
  );

  await runBatch(db, statements);
  seededDbs.add(db);
}

async function recordFailedAttempt(
  db: D1Database,
  attemptKey: string,
  nowMs: number
): Promise<void> {
  const existing = await db
    .prepare(
      `SELECT attempt_key, failed_count, window_started_at, locked_until
       FROM login_attempts
       WHERE attempt_key = ?`
    )
    .bind(attemptKey)
    .first<LoginAttemptRow>();

  const withinWindow =
    existing && nowMs - Number(existing.window_started_at) <= RATE_LIMIT_WINDOW_MS;
  const nextCount = withinWindow ? Number(existing.failed_count) + 1 : 1;
  const nextWindowStart = withinWindow ? Number(existing.window_started_at) : nowMs;
  const nextLockedUntil =
    nextCount >= RATE_LIMIT_MAX_FAILURES ? nowMs + RATE_LIMIT_LOCK_MS : 0;

  await db
    .prepare(
      `INSERT INTO login_attempts (attempt_key, failed_count, window_started_at, locked_until)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(attempt_key) DO UPDATE SET
         failed_count = excluded.failed_count,
         window_started_at = excluded.window_started_at,
         locked_until = excluded.locked_until`
    )
    .bind(attemptKey, nextCount, nextWindowStart, nextLockedUntil)
    .run();
}

export async function loginWithPassword(
  db: D1Database,
  params: {
    username: unknown;
    password: unknown;
    clientIp?: string;
    envDefaultPassword?: string;
  }
): Promise<AuthActionResult<{ token: string; expiresAt: number; user: UserAccount }>> {
  if (typeof params.username !== 'string' || typeof params.password !== 'string') {
    return { ok: false, status: 400, error: 'Masukkan username dan kata sandi.' };
  }

  const rawUsername = params.username.trim();
  const password = params.password;

  if (!rawUsername || !password) {
    return { ok: false, status: 400, error: 'Username dan kata sandi wajib diisi.' };
  }
  if (rawUsername.length > 64 || password.length > 128) {
    return { ok: false, status: 400, error: 'Format username atau kata sandi tidak valid.' };
  }

  await ensureSeeded(db, params.envDefaultPassword);

  const normalizedUsername = normalizeUsernameInput(rawUsername);
  if (!normalizedUsername) {
    return { ok: false, status: 401, error: 'Username atau kata sandi salah.' };
  }

  const nowMs = Date.now();
  const attemptKey = `${normalizedUsername}::${(params.clientIp || 'local').slice(0, 64)}`;

  const attempt = await db
    .prepare(
      `SELECT attempt_key, failed_count, window_started_at, locked_until
       FROM login_attempts
       WHERE attempt_key = ?`
    )
    .bind(attemptKey)
    .first<LoginAttemptRow>();

  if (attempt && Number(attempt.locked_until) > nowMs) {
    const remainingMinutes = Math.max(
      1,
      Math.ceil((Number(attempt.locked_until) - nowMs) / 60_000)
    );
    return {
      ok: false,
      status: 429,
      error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${remainingMinutes} menit.`,
    };
  }

  const userRow = await db
    .prepare(`SELECT * FROM users WHERE LOWER(username) = ? LIMIT 1`)
    .bind(normalizedUsername)
    .first<UserRow>();

  if (!userRow) {
    await verifyPassword(password, DUMMY_HASH, DUMMY_SALT);
    await recordFailedAttempt(db, attemptKey, nowMs);
    return { ok: false, status: 401, error: 'Username atau kata sandi salah.' };
  }

  const passwordValid = await verifyPassword(
    password,
    userRow.password_hash,
    userRow.password_salt
  );

  if (!passwordValid) {
    await recordFailedAttempt(db, attemptKey, nowMs);
    return { ok: false, status: 401, error: 'Username atau kata sandi salah.' };
  }

  if (userRow.status === 'inactive') {
    return {
      ok: false,
      status: 403,
      error: 'Akun Anda berstatus nonaktif. Hubungi Manager R&D.',
    };
  }

  const token = generateSessionToken();
  const tokenHash = await hashSessionToken(token);
  const expiresAt = nowMs + SESSION_TTL_MS;
  const nowIso = new Date(nowMs).toISOString();

  const lastGlobalPrune = lastGlobalSessionPruneByDb.get(db) || 0;
  const shouldPruneGlobally = nowMs - lastGlobalPrune >= SESSION_GLOBAL_PRUNE_INTERVAL_MS;
  if (shouldPruneGlobally) {
    lastGlobalSessionPruneByDb.set(db, nowMs);
  }

  const loginBatch: D1PreparedStatement[] = [];
  if (attempt) {
    loginBatch.push(db.prepare(`DELETE FROM login_attempts WHERE attempt_key = ?`).bind(attemptKey));
  }
  if (shouldPruneGlobally) {
    loginBatch.push(
      db
        .prepare(`DELETE FROM login_attempts WHERE locked_until <= ? AND window_started_at < ?`)
        .bind(nowMs, nowMs - RATE_LIMIT_WINDOW_MS),
      db.prepare(`DELETE FROM sessions WHERE expires_at <= ?`).bind(nowMs)
    );
  } else {
    loginBatch.push(
      db.prepare(`DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?`).bind(userRow.id, nowMs)
    );
  }
  loginBatch.push(
    db
      .prepare(
        `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .bind(tokenHash, userRow.id, expiresAt, nowIso),
    db
      .prepare(`UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?`)
      .bind(nowIso, nowIso, userRow.id)
  );

  await runBatch(db, loginBatch);

  return {
    ok: true,
    status: 200,
    data: {
      token,
      expiresAt,
      user: sanitizeUserRow(userRow),
    },
  };
}

export async function getAuthenticatedUser(
  db: D1Database,
  bearerToken: string | null,
  envDefaultPassword?: string
): Promise<{ user: UserAccount; tokenHash: string } | null> {
  if (!bearerToken) return null;

  const tokenHash = await hashSessionToken(bearerToken);
  const nowMs = Date.now();
  const lookupSession = async () =>
    db
      .prepare(
        `SELECT u.*
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ?
         LIMIT 1`
      )
      .bind(tokenHash, nowMs)
      .first<UserRow>();

  let row: UserRow | null = null;
  if (seededDbs.has(db)) {
    row = await lookupSession();
  } else {
    try {
      row = await lookupSession();
      if (row) {
        // Active session row proves users+sessions exist; verify migrated column before caching
        if ('whatsapp_number' in row) {
          seededDbs.add(db);
        } else {
          await ensureSeeded(db, envDefaultPassword);
          row = await lookupSession();
        }
      } else {
        // No session found — ensure schema/seed exists only if DB might be uninitialized
        await ensureSeeded(db, envDefaultPassword);
      }
    } catch {
      await ensureSeeded(db, envDefaultPassword);
      row = await lookupSession();
    }
  }

  if (!row || row.status === 'inactive') {
    return null;
  }

  return {
    user: sanitizeUserRow(row),
    tokenHash,
  };
}

export async function revokeSession(
  db: D1Database,
  bearerToken: string | null
): Promise<void> {
  if (!bearerToken) return;
  await ensureSchema(db);
  const tokenHash = await hashSessionToken(bearerToken);
  await db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
}

export async function changeUserPassword(
  db: D1Database,
  params: {
    bearerToken: string | null;
    currentPassword: unknown;
    newPassword: unknown;
    envDefaultPassword?: string;
  }
): Promise<AuthActionResult<{ user: UserAccount }>> {
  const session = await getAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword
  );
  if (!session) {
    return { ok: false, status: 401, error: 'Sesi login tidak valid atau telah berakhir.' };
  }

  if (typeof params.currentPassword !== 'string' || typeof params.newPassword !== 'string') {
    return { ok: false, status: 400, error: 'Lengkapi kata sandi saat ini dan kata sandi baru.' };
  }

  const currentPassword = params.currentPassword;
  const newPassword = params.newPassword;

  if (newPassword.length < 8 || newPassword.length > 128) {
    return { ok: false, status: 400, error: 'Kata sandi baru harus 8–128 karakter.' };
  }
  if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
    return {
      ok: false,
      status: 400,
      error: 'Kata sandi baru wajib mengandung kombinasi huruf dan angka.',
    };
  }
  if (currentPassword === newPassword) {
    return {
      ok: false,
      status: 400,
      error: 'Kata sandi baru harus berbeda dari kata sandi saat ini.',
    };
  }

  const row = await db
    .prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`)
    .bind(session.user.id)
    .first<UserRow>();

  if (!row) {
    return { ok: false, status: 404, error: 'Akun tidak ditemukan.' };
  }

  const matchesCurrent = await verifyPassword(
    currentPassword,
    row.password_hash,
    row.password_salt
  );
  if (!matchesCurrent) {
    return { ok: false, status: 401, error: 'Kata sandi saat ini tidak sesuai.' };
  }

  const { hash, salt } = await hashPassword(newPassword);
  const nowIso = new Date().toISOString();

  await runBatch(db, [
    db
      .prepare(
        `UPDATE users
         SET password_hash = ?, password_salt = ?, must_change_password = 0, updated_at = ?
         WHERE id = ?`
      )
      .bind(hash, salt, nowIso, row.id),
    // Revoke other active sessions while keeping the current session signed in
    db
      .prepare(`DELETE FROM sessions WHERE user_id = ? AND token_hash != ?`)
      .bind(row.id, session.tokenHash),
  ]);

  return {
    ok: true,
    status: 200,
    data: {
      user: {
        ...session.user,
        mustChangePassword: false,
      },
    },
  };
}

export async function resetUserPasswordByManager(
  db: D1Database,
  params: {
    bearerToken: string | null;
    targetUserId: unknown;
    envDefaultPassword?: string;
  }
): Promise<AuthActionResult<{ userId: string; username: string }>> {
  const session = await getAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword
  );
  if (!session) {
    return { ok: false, status: 401, error: 'Sesi login tidak valid.' };
  }
  if (session.user.role !== 'Manager R&D') {
    return {
      ok: false,
      status: 403,
      error: 'Hanya Manager R&D yang dapat mereset kata sandi akun.',
    };
  }
  if (typeof params.targetUserId !== 'string' || !params.targetUserId.trim()) {
    return { ok: false, status: 400, error: 'ID akun target tidak valid.' };
  }

  const targetRow = await db
    .prepare(`SELECT id, username FROM users WHERE id = ? LIMIT 1`)
    .bind(params.targetUserId.trim())
    .first<{ id: string; username: string }>();

  if (!targetRow) {
    return { ok: false, status: 404, error: 'Akun target tidak ditemukan di database.' };
  }

  const initialPassword = resolveInitialPassword(params.envDefaultPassword);
  const { hash, salt } = await hashPassword(initialPassword);
  const nowIso = new Date().toISOString();

  await runBatch(db, [
    db
      .prepare(
        `UPDATE users
         SET password_hash = ?, password_salt = ?, must_change_password = 1, updated_at = ?
         WHERE id = ?`
      )
      .bind(hash, salt, nowIso, targetRow.id),
    targetRow.id === session.user.id
      ? db
          .prepare(`DELETE FROM sessions WHERE user_id = ? AND token_hash != ?`)
          .bind(targetRow.id, session.tokenHash)
      : db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(targetRow.id),
  ]);

  return {
    ok: true,
    status: 200,
    data: {
      userId: targetRow.id,
      username: targetRow.username,
    },
  };
}

export async function listUsersDirectory(
  db: D1Database,
  bearerToken: string | null,
  envDefaultPassword?: string
): Promise<AuthActionResult<{ users: UserAccount[] }>> {
  const session = await getAuthenticatedUser(db, bearerToken, envDefaultPassword);
  if (!session) {
    return { ok: false, status: 401, error: 'Autentikasi diperlukan untuk membaca direktori tim.' };
  }

  const { results } = await db
    .prepare(`SELECT * FROM users ORDER BY created_at ASC, full_name ASC`)
    .all<UserRow>();

  return {
    ok: true,
    status: 200,
    data: {
      users: projectUsersForViewer(results.map(sanitizeUserRow), session.user),
    },
  };
}

export async function syncUsersDirectory(
  db: D1Database,
  params: {
    bearerToken: string | null;
    users: unknown;
    envDefaultPassword?: string;
  }
): Promise<AuthActionResult<{ users: UserAccount[]; revision?: string }>> {
  const session = await getAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword
  );
  if (!session) {
    return { ok: false, status: 401, error: 'Sesi login tidak valid.' };
  }
  if (session.user.role !== 'Manager R&D') {
    return {
      ok: false,
      status: 403,
      error: 'Hanya Manager R&D yang dapat mengelola direktori akun.',
    };
  }
  if (!Array.isArray(params.users) || params.users.length === 0 || params.users.length > 200) {
    return { ok: false, status: 400, error: 'Payload direktori pengguna tidak valid.' };
  }

  const existingResult = await db.prepare(`SELECT * FROM users`).all<UserRow>();
  const existingById = new Map<string, UserRow>(existingResult.results.map((r) => [r.id, r]));

  const sanitizedIncoming: UserAccount[] = [];
  const seenIds = new Set<string>();
  const seenPicKeys = new Set<string>();
  const seenUsernames = new Set<string>();

  for (const item of params.users) {
    if (!item || typeof item !== 'object') {
      return { ok: false, status: 400, error: 'Format entri akun tidak valid.' };
    }
    const raw = item as Partial<UserAccount>;
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    const fullName = typeof raw.fullName === 'string' ? raw.fullName.trim() : '';
    const picKey = typeof raw.picKey === 'string' ? raw.picKey.trim().toUpperCase() : '';
    const role = raw.role as Role;
    const section = raw.section as Section;
    const title = typeof raw.title === 'string' ? raw.title.trim() : '';
    const initials = typeof raw.initials === 'string' ? raw.initials.trim().toUpperCase().slice(0, 2) : '';

    if (
      !id ||
      id.length > 80 ||
      fullName.length < 2 ||
      fullName.length > 120 ||
      picKey.length < 2 ||
      picKey.length > 40 ||
      !VALID_ROLES.has(role) ||
      !VALID_SECTIONS.has(section)
    ) {
      return { ok: false, status: 400, error: `Data akun "${fullName || id}" tidak lengkap atau tidak valid.` };
    }

    if (seenIds.has(id) || seenPicKeys.has(picKey)) {
      return { ok: false, status: 400, error: `Duplikasi ID atau kode PIC (${picKey}).` };
    }

    const explicitUsername = raw.username ? normalizeUsernameInput(raw.username) : '';
    const existingRow = existingById.get(id);
    let resolvedUsername =
      explicitUsername ||
      existingRow?.username ||
      suggestUniqueUsername(fullName, sanitizedIncoming, id);

    if (!resolvedUsername) {
      resolvedUsername = normalizeUsernameInput(picKey) || normalizeUsernameInput(id);
    }

    // Guarantee unique 1-word username
    if (seenUsernames.has(resolvedUsername)) {
      let seq = 2;
      while (seenUsernames.has(`${resolvedUsername}${seq}`)) {
        seq += 1;
      }
      resolvedUsername = `${resolvedUsername}${seq}`;
    }

    seenIds.add(id);
    seenPicKeys.add(picKey);
    seenUsernames.add(resolvedUsername);

    sanitizedIncoming.push({
      id,
      username: resolvedUsername,
      fullName,
      picKey,
      role,
      section,
      title: title || role,
      initials: initials || fullName.slice(0, 2).toUpperCase(),
      nik: typeof raw.nik === 'string' && raw.nik.trim() ? raw.nik.trim().slice(0, 40) : undefined,
      email:
        typeof raw.email === 'string' && raw.email.trim()
          ? raw.email.trim().slice(0, 120)
          : undefined,
      whatsappNumber:
        typeof raw.whatsappNumber === 'string' && raw.whatsappNumber.trim()
          ? normalizeWhatsappNumber(raw.whatsappNumber)
          : undefined,
      status: raw.status === 'inactive' ? 'inactive' : 'active',
      resignedAt:
        typeof raw.resignedAt === 'string' && raw.resignedAt.trim()
          ? raw.resignedAt.trim().slice(0, 32)
          : undefined,
      joinedAt:
        typeof raw.joinedAt === 'string' && raw.joinedAt.trim()
          ? raw.joinedAt.trim().slice(0, 32)
          : undefined,
    });
  }

  // Prevent Manager R&D from accidentally locking themselves out by deactivating their own account
  const selfEntry = sanitizedIncoming.find((u) => u.id === session.user.id);
  if (selfEntry && selfEntry.status === 'inactive') {
    return {
      ok: false,
      status: 400,
      error: 'Anda tidak dapat menonaktifkan akun Anda sendiri yang sedang aktif.',
    };
  }

  // Ensure at least one active Manager R&D remains
  const activeManagers = sanitizedIncoming.filter(
    (u) => u.role === 'Manager R&D' && u.status !== 'inactive'
  );
  if (activeManagers.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'Minimal satu Manager R&D aktif harus tetap dipertahankan.',
    };
  }

  const initialPassword = resolveInitialPassword(params.envDefaultPassword);
  const nowIso = new Date().toISOString();

  // Compute diff so unchanged accounts incur 0 D1 write operations, then run all writes in 1 batch
  const statements: D1PreparedStatement[] = [];
  const newUsersToHash: UserAccount[] = [];
  const sectionTransfers: Array<{ picKey: string; nextSection: Section }> = [];

  for (const user of sanitizedIncoming) {
    const existing = existingById.get(user.id);
    if (existing) {
      const nextStatus = user.status || 'active';
      const hasChanges =
        existing.username !== user.username! ||
        existing.full_name !== user.fullName ||
        existing.pic_key !== user.picKey ||
        existing.role !== user.role ||
        existing.section !== user.section ||
        existing.title !== user.title ||
        existing.initials !== user.initials ||
        (existing.nik ?? null) !== (user.nik ?? null) ||
        (existing.email ?? null) !== (user.email ?? null) ||
        (existing.whatsapp_number ?? null) !== (user.whatsappNumber ?? null) ||
        existing.status !== nextStatus ||
        (existing.resigned_at ?? null) !== (user.resignedAt ?? null) ||
        (existing.joined_at ?? null) !== (user.joinedAt ?? null);

      if (hasChanges) {
        statements.push(
          db
            .prepare(
              `UPDATE users
               SET username = ?, full_name = ?, pic_key = ?, role = ?, section = ?,
                   title = ?, initials = ?, nik = ?, email = ?, whatsapp_number = ?, status = ?,
                   resigned_at = ?, joined_at = ?, updated_at = ?
               WHERE id = ?`
            )
            .bind(
              user.username!,
              user.fullName,
              user.picKey,
              user.role,
              user.section,
              user.title,
              user.initials,
              user.nik ?? null,
              user.email ?? null,
              user.whatsappNumber ?? null,
              nextStatus,
              user.resignedAt ?? null,
              user.joinedAt ?? null,
              nowIso,
              user.id
            )
        );
      }

      if (existing.section !== user.section && user.section !== 'All') {
        sectionTransfers.push({ picKey: user.picKey, nextSection: user.section });
      }

      if (nextStatus === 'inactive' && (existing.status !== 'inactive' || hasChanges)) {
        statements.push(db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(user.id));
      }
    } else {
      newUsersToHash.push(user);
    }
  }

  if (newUsersToHash.length > 0) {
    // New accounts enforce must_change_password = 1 (re-hashed at full strength on first login);
    // using SEED_PBKDF2_ITERATIONS keeps bulk account creation safely within Cloudflare Workers 10ms CPU limit.
    const hashedNew = await Promise.all(
      newUsersToHash.map(async (user) => {
        const { hash, salt } = await hashPassword(
          initialPassword,
          undefined,
          SEED_PBKDF2_ITERATIONS
        );
        return { user, hash, salt };
      })
    );
    for (const { user, hash, salt } of hashedNew) {
      statements.push(
        db
          .prepare(
            `INSERT INTO users (
              id, username, full_name, pic_key, role, section, title, initials,
              nik, email, whatsapp_number, status, resigned_at, joined_at,
              password_hash, password_salt, must_change_password,
              last_login_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            user.id,
            user.username!,
            user.fullName,
            user.picKey,
            user.role,
            user.section,
            user.title,
            user.initials,
            user.nik ?? null,
            user.email ?? null,
            user.whatsappNumber ?? null,
            user.status || 'active',
            user.resignedAt ?? null,
            user.joinedAt ?? null,
            hash,
            salt,
            1,
            null,
            nowIso,
            nowIso
          )
      );
    }
  }

  let revision: string | undefined;
  if (statements.length > 0) {
    await runBatch(db, statements);

    // Keep kpi_yearly.section synchronized in D1 whenever a member transfers to another work section
    if (sectionTransfers.length > 0) {
      try {
        await runBatch(
          db,
          sectionTransfers.map((t) =>
            db
              .prepare(`UPDATE kpi_yearly SET section = ?, updated_at = ? WHERE pic_key = ?`)
              .bind(t.nextSection, nowIso, t.picKey)
          )
        );
      } catch {
        // kpi_yearly may not exist in standalone auth-only tests
      }
    }

    // Bump both workspace_rev and domain-scoped users_rev (plus kpis_rev:all on section transfer)
    try {
      const nextRev = `${nowIso}_${Math.random().toString(36).slice(2, 8)}`;
      const upsertRevSql = `INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`;
      const revStmts: D1PreparedStatement[] = [
        db.prepare(upsertRevSql).bind('workspace_rev', nextRev, nowIso),
        db.prepare(upsertRevSql).bind('users_rev', nextRev, nowIso),
      ];
      if (sectionTransfers.length > 0) {
        revStmts.push(db.prepare(upsertRevSql).bind('kpis_rev:all', nextRev, nowIso));
      }
      await runBatch(db, revStmts);
      revision = nextRev;
    } catch {
      // app_meta may not exist in standalone auth-only tests
    }
  }

  const refreshed = await db
    .prepare(`SELECT * FROM users ORDER BY created_at ASC, full_name ASC`)
    .all<UserRow>();

  return {
    ok: true,
    status: 200,
    data: {
      users: refreshed.results.map(sanitizeUserRow),
      ...(revision ? { revision } : {}),
    },
  };
}
