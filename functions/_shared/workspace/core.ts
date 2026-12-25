import {
  USER_ACCOUNTS,
  filterProjectsForUser,
  hasAllSectionAccess,
} from "../../../src/auth/users";
import {
  EmployeeSupportData,
  EmployeeYearKPIDoc,
  MonthData,
  Project,
  Section,
  UserAccount,
  WorkSection,
} from "../../../src/types";
import {
  extractPICs,
  extractYearFromDate,
  getSupportMonthKey,
  normalizeProject,
  normalizeProjects,
} from "../../../src/utils";
import { AuthActionResult, getAuthenticatedUser } from "../authStore";
import { D1Database, D1PreparedStatement } from "../d1Types";

export const VALID_WORK_SECTIONS = new Set<WorkSection>(['NPL', 'RTL', 'IMP', 'MTPP', 'LAB', 'ADM']);
export const VALID_MONTHS = new Set([
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]);
export const BATCH_CHUNK_SIZE = 40;
export const SEED_FLAG_KEY = 'projects_seeded_v1';
export const BACKUP_HISTORY_META_KEY = 'backup_history_v1';
export const ACTIVITY_LOG_MAX_ROWS = 500;
export const ACTIVITY_LOG_PRUNE_INTERVAL = 20;
/** Safe ceiling for `kpi_yearly.months_json` (850 KB) — leaves headroom below Cloudflare D1's hard 1 MB row/statement limit */
export const MAX_D1_KPI_MONTHS_JSON_BYTES = 850 * 1024;

const utf8Encoder = new TextEncoder();
export function getUtf8ByteLength(text: string): number {
  return utf8Encoder.encode(text).byteLength;
}

const initializedWorkspaceDbs = new WeakSet<D1Database>();
const knownYearsByDb = new WeakMap<D1Database, Set<string>>();
let activityLogWriteCounter = 0;

export function getKnownYearsSet(db: D1Database): Set<string> {
  let set = knownYearsByDb.get(db);
  if (!set) {
    set = new Set<string>();
    knownYearsByDb.set(db, set);
  }
  return set;
}

export function buildEnsureYearStatement(
  db: D1Database,
  year: string | undefined,
  nowIso: string
): D1PreparedStatement | null {
  if (!year || !/^\d{4}$/.test(year)) return null;
  const known = getKnownYearsSet(db);
  if (known.has(year)) return null;
  known.add(year);
  return db
    .prepare(`INSERT OR IGNORE INTO app_years (year, is_custom, created_at) VALUES (?, 0, ?)`)
    .bind(year, nowIso);
}

export interface ProjectDbRow {
  id: string;
  kode_project: string;
  year: string;
  section: string;
  pic: string;
  pic_keys_json: string;
  status: string;
  target_penyelesaian: string;
  data_json: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface KpiDbRow {
  id: string;
  pic_key: string;
  year: string;
  section: string;
  months_json: string;
  updated_by: string | null;
  updated_at: string;
}

export interface YearDbRow {
  year: string;
  is_custom: number;
  created_at: string;
}

export interface ActivityLogEntry {
  id: string;
  actionType: string;
  actorUserId: string;
  actorName: string;
  year?: string;
  section?: string;
  summary: Record<string, unknown>;
  createdAt: string;
}

export interface ActivityDbRow {
  id: string;
  action_type: string;
  actor_user_id: string;
  actor_name: string;
  year: string | null;
  section: string | null;
  summary_json: string;
  created_at: string;
}

export const D1_ATOMIC_BATCH_LIMIT = 80;

export async function runChunkedBatch(
  db: D1Database,
  statements: D1PreparedStatement[]
): Promise<void> {
  if (statements.length === 0) return;
  for (let i = 0; i < statements.length; i += BATCH_CHUNK_SIZE) {
    const chunk = statements.slice(i, i + BATCH_CHUNK_SIZE);
    if (typeof db.batch === 'function') {
      await db.batch(chunk);
    } else {
      for (const stmt of chunk) {
        await stmt.run();
      }
    }
  }
}

/**
 * Safe D1 write executor for Replace / Sync operations:
 * - When total statements <= D1_ATOMIC_BATCH_LIMIT (80), executes ALL upserts + deletes
 *   in ONE single atomic `db.batch()` transaction (all-or-nothing).
 * - When larger (>80), executes UPSERTS FIRST in safe chunks and ONLY prunes obsolete IDs
 *   after all upserts succeed — eliminating any risk of a wiped/empty DB on mid-batch error.
 */
export async function runAtomicUpsertThenDelete(
  db: D1Database,
  upsertStatements: D1PreparedStatement[],
  deleteStatements: D1PreparedStatement[]
): Promise<void> {
  const total = upsertStatements.length + deleteStatements.length;
  if (total === 0) return;
  if (total <= D1_ATOMIC_BATCH_LIMIT && typeof db.batch === 'function') {
    await db.batch([...upsertStatements, ...deleteStatements]);
    return;
  }
  await runChunkedBatch(db, upsertStatements);
  await runChunkedBatch(db, deleteStatements);
}

export async function ensureWorkspaceSchema(db: D1Database): Promise<void> {
  const existing = await db
    .prepare(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name IN ('projects', 'kpi_yearly', 'app_years', 'app_meta', 'activity_logs')`
    )
    .all<{ name: string }>();

  const names = new Set((existing.results || []).map((r) => r.name));
  if (
    names.has('projects') &&
    names.has('kpi_yearly') &&
    names.has('app_years') &&
    names.has('app_meta') &&
    names.has('activity_logs')
  ) {
    return;
  }

  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      kode_project TEXT NOT NULL,
      year TEXT NOT NULL,
      section TEXT NOT NULL,
      pic TEXT NOT NULL,
      pic_keys_json TEXT NOT NULL,
      status TEXT NOT NULL,
      target_penyelesaian TEXT NOT NULL,
      data_json TEXT NOT NULL,
      updated_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_projects_year_section ON projects (year, section)`,
    `CREATE INDEX IF NOT EXISTS idx_projects_code ON projects (kode_project, section, year)`,
    `CREATE INDEX IF NOT EXISTS idx_projects_year_section_code ON projects (year, section, kode_project COLLATE NOCASE)`,
    `CREATE INDEX IF NOT EXISTS idx_projects_year_code_nocase ON projects (year, kode_project COLLATE NOCASE)`,
    `CREATE TABLE IF NOT EXISTS kpi_yearly (
      id TEXT PRIMARY KEY,
      pic_key TEXT NOT NULL,
      year TEXT NOT NULL,
      section TEXT NOT NULL,
      months_json TEXT NOT NULL,
      updated_by TEXT,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_kpi_yearly_year_section ON kpi_yearly (year, section)`,
    `CREATE INDEX IF NOT EXISTS idx_kpi_yearly_pic_year ON kpi_yearly (pic_key, year)`,
    `CREATE TABLE IF NOT EXISTS app_years (
      year TEXT PRIMARY KEY,
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      action_type TEXT NOT NULL,
      actor_user_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      year TEXT,
      section TEXT,
      summary_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs (created_at DESC)`,
  ];

  for (const sql of ddlStatements) {
    await db.prepare(sql).run();
  }
}

export function buildProjectUpsertStatement(
  db: D1Database,
  project: Project,
  updatedBy: string | null,
  nowIso: string,
  alreadyNormalized = false
): D1PreparedStatement {
  const normalized = alreadyNormalized
    ? project
    : normalizeProject({
        ...project,
        updatedAt: project.updatedAt || nowIso,
      });
  const year =
    normalized.year ||
    extractYearFromDate(normalized.targetPenyelesaian) ||
    String(new Date().getFullYear());
  const picKeys =
    normalized.picKeys && normalized.picKeys.length > 0
      ? normalized.picKeys
      : extractPICs(normalized.pic);
  const storedProject: Project = {
    ...normalized,
    year,
    picKeys,
    updatedAt: nowIso,
  };

  return db
    .prepare(
      `INSERT INTO projects (
        id, kode_project, year, section, pic, pic_keys_json,
        status, target_penyelesaian, data_json, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        kode_project = excluded.kode_project,
        year = excluded.year,
        section = excluded.section,
        pic = excluded.pic,
        pic_keys_json = excluded.pic_keys_json,
        status = excluded.status,
        target_penyelesaian = excluded.target_penyelesaian,
        data_json = excluded.data_json,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at`
    )
    .bind(
      storedProject.id,
      storedProject.kodeProject.trim(),
      year,
      storedProject.section,
      storedProject.pic,
      JSON.stringify(picKeys),
      storedProject.status,
      storedProject.targetPenyelesaian,
      JSON.stringify(storedProject),
      updatedBy,
      nowIso,
      nowIso
    );
}

export function prepareProjectRowFields(
  project: Project,
  nowIso: string,
  alreadyNormalized = false
): { storedProject: Project; year: string; picKeys: string[] } {
  const normalized = alreadyNormalized
    ? project
    : normalizeProject({
        ...project,
        updatedAt: project.updatedAt || nowIso,
      });
  const year =
    normalized.year ||
    extractYearFromDate(normalized.targetPenyelesaian) ||
    String(new Date().getFullYear());
  const picKeys =
    normalized.picKeys && normalized.picKeys.length > 0
      ? normalized.picKeys
      : extractPICs(normalized.pic);
  const storedProject: Project = {
    ...normalized,
    year,
    picKeys,
    updatedAt: nowIso,
  };
  return { storedProject, year, picKeys };
}

export function buildProjectInsertStatement(
  db: D1Database,
  project: Project,
  updatedBy: string | null,
  nowIso: string
): D1PreparedStatement {
  const { storedProject, year, picKeys } = prepareProjectRowFields(project, nowIso);
  return db
    .prepare(
      `INSERT INTO projects (
        id, kode_project, year, section, pic, pic_keys_json,
        status, target_penyelesaian, data_json, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      storedProject.id,
      storedProject.kodeProject.trim(),
      year,
      storedProject.section,
      storedProject.pic,
      JSON.stringify(picKeys),
      storedProject.status,
      storedProject.targetPenyelesaian,
      JSON.stringify(storedProject),
      updatedBy,
      nowIso,
      nowIso
    );
}

export function buildProjectUpdateStatement(
  db: D1Database,
  project: Project,
  updatedBy: string | null,
  nowIso: string
): D1PreparedStatement {
  const { storedProject, year, picKeys } = prepareProjectRowFields(project, nowIso);
  return db
    .prepare(
      `UPDATE projects SET
        kode_project = ?,
        year = ?,
        section = ?,
        pic = ?,
        pic_keys_json = ?,
        status = ?,
        target_penyelesaian = ?,
        data_json = ?,
        updated_by = ?,
        updated_at = ?
      WHERE id = ?`
    )
    .bind(
      storedProject.kodeProject.trim(),
      year,
      storedProject.section,
      storedProject.pic,
      JSON.stringify(picKeys),
      storedProject.status,
      storedProject.targetPenyelesaian,
      JSON.stringify(storedProject),
      updatedBy,
      nowIso,
      storedProject.id
    );
}

export async function hasDuplicateProjectCode(
  db: D1Database,
  kodeProject: string,
  section: Section,
  year: string,
  excludeId?: string
): Promise<boolean> {
  const cleanCode = kodeProject.trim();
  if (!cleanCode) return false;
  const cleanYear = year.trim();
  const clauses: string[] = [];
  const binds: unknown[] = [];

  if (cleanYear && cleanYear !== 'All') {
    clauses.push('year = ?');
    binds.push(cleanYear);
  }
  if (section !== 'All') {
    clauses.push('section = ?');
    binds.push(section);
  }
  // Uses composite B-tree index idx_projects_year_section_code (year, section, kode_project COLLATE NOCASE)
  clauses.push('kode_project = ? COLLATE NOCASE');
  binds.push(cleanCode);
  if (excludeId) {
    clauses.push('id != ?');
    binds.push(excludeId);
  }

  const row = await db
    .prepare(`SELECT id FROM projects WHERE ${clauses.join(' AND ')} LIMIT 1`)
    .bind(...binds)
    .first<{ id: string }>();
  return Boolean(row);
}

export async function ensureWorkspaceSeeded(
  db: D1Database,
  options: { seedProjects?: Project[] } = {}
): Promise<void> {
  if (initializedWorkspaceDbs.has(db)) {
    return;
  }

  // Fast path: 1 single PK lookup avoids sqlite_master scan on every Worker cold start
  try {
    const fastFlagRow = await db
      .prepare(`SELECT value FROM app_meta WHERE key = ? LIMIT 1`)
      .bind(SEED_FLAG_KEY)
      .first<{ value: string }>();
    if (fastFlagRow?.value === '1') {
      initializedWorkspaceDbs.add(db);
      return;
    }
  } catch {
    // Table does not exist yet on a fresh database — fall through to full schema bootstrap
  }

  await ensureWorkspaceSchema(db);

  const flagRow = await db
    .prepare(`SELECT value FROM app_meta WHERE key = ? LIMIT 1`)
    .bind(SEED_FLAG_KEY)
    .first<{ value: string }>();

  if (flagRow?.value === '1') {
    initializedWorkspaceDbs.add(db);
    return;
  }

  const countRow = await db
    .prepare(`SELECT COUNT(*) AS count FROM projects`)
    .first<{ count: number }>();

  const nowIso = new Date().toISOString();
  const needsSeed = !countRow || Number(countRow.count) === 0;
  let initialSeed: Project[] = [];
  if (needsSeed) {
    if (options.seedProjects !== undefined) {
      initialSeed = options.seedProjects;
    } else {
      const mod = await import('../../../src/data');
      initialSeed = mod.mockProjects;
    }
  }

  if (needsSeed && initialSeed.length > 0) {
    const normalizedSeed = normalizeProjects(initialSeed);
    const statements = normalizedSeed.map((proj) =>
      buildProjectUpsertStatement(db, proj, 'system-seed', nowIso, true)
    );
    await runChunkedBatch(db, statements);

    const years = Array.from(
      new Set(
        normalizedSeed
          .map((p) => p.year || extractYearFromDate(p.targetPenyelesaian))
          .filter((y) => /^\d{4}$/.test(y))
      )
    );
    if (years.length > 0) {
      await runChunkedBatch(
        db,
        years.map((yr) =>
          db
            .prepare(
              `INSERT OR IGNORE INTO app_years (year, is_custom, created_at) VALUES (?, 0, ?)`
            )
            .bind(yr, nowIso)
        )
      );
    }
  }

  await db
    .prepare(
      `INSERT INTO app_meta (key, value, updated_at) VALUES (?, '1', ?)
       ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`
    )
    .bind(SEED_FLAG_KEY, nowIso)
    .run();

  initializedWorkspaceDbs.add(db);
}

export function parseProjectRow(row: ProjectDbRow): Project | null {
  try {
    const parsed = JSON.parse(row.data_json) as Project;
    if (!parsed || typeof parsed !== 'object') return null;
    return normalizeProject({
      ...parsed,
      id: row.id,
      year: row.year || parsed.year,
      updatedAt: row.updated_at || parsed.updatedAt,
    });
  } catch {
    return null;
  }
}

export function parseKpiRow(row: KpiDbRow): EmployeeYearKPIDoc | null {
  try {
    const months = JSON.parse(row.months_json) as Record<string, MonthData>;
    if (!months || typeof months !== 'object' || Array.isArray(months)) return null;
    return {
      id: row.id,
      picKey: row.pic_key.trim().toUpperCase(),
      year: row.year.trim(),
      section: (row.section || undefined) as Section | undefined,
      months,
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

export function kpiDocsToRecord(docs: EmployeeYearKPIDoc[]): Record<string, EmployeeSupportData> {
  const result: Record<string, EmployeeSupportData> = {};
  for (const doc of docs) {
    const emp = doc.picKey.trim().toUpperCase();
    if (!emp || !/^\d{4}$/.test(doc.year)) continue;
    if (!result[emp]) result[emp] = {};
    for (const [month, monthData] of Object.entries(doc.months || {})) {
      result[emp][getSupportMonthKey(doc.year, month)] = monthData;
    }
  }
  return result;
}

export async function loadAllUsersFromDb(db: D1Database): Promise<UserAccount[]> {
  try {
    const res = await db
      .prepare(
        `SELECT id, username, full_name, pic_key, role, section, title, initials, nik, email, whatsapp_number, status, resigned_at, joined_at
         FROM users`
      )
      .all<{
        id: string;
        username: string;
        full_name: string;
        pic_key: string;
        role: UserAccount['role'];
        section: Section;
        title: string;
        initials: string;
        nik: string | null;
        email: string | null;
        whatsapp_number: string | null;
        status: string;
        resigned_at: string | null;
        joined_at: string | null;
      }>();
    if (!res.results || res.results.length === 0) return USER_ACCOUNTS;
    return res.results.map((r) => ({
      id: r.id,
      username: r.username,
      fullName: r.full_name,
      picKey: r.pic_key,
      role: r.role,
      section: r.section,
      title: r.title,
      initials: r.initials,
      ...(r.nik ? { nik: r.nik } : {}),
      ...(r.email ? { email: r.email } : {}),
      ...(r.whatsapp_number ? { whatsappNumber: r.whatsapp_number } : {}),
      status: r.status === 'inactive' ? 'inactive' : 'active',
      ...(r.resigned_at ? { resignedAt: r.resigned_at } : {}),
      ...(r.joined_at ? { joinedAt: r.joined_at } : {}),
    }));
  } catch {
    return USER_ACCOUNTS;
  }
}

export async function recordActivityLog(
  db: D1Database,
  entry: {
    actionType: string;
    actor: UserAccount;
    year?: string;
    section?: string;
    summary: Record<string, unknown>;
  }
): Promise<void> {
  const id = `act_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const nowIso = new Date().toISOString();
  activityLogWriteCounter += 1;
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO activity_logs (id, action_type, actor_user_id, actor_name, year, section, summary_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        entry.actionType,
        entry.actor.id,
        entry.actor.fullName,
        entry.year ?? null,
        entry.section ?? null,
        JSON.stringify(entry.summary),
        nowIso
      ),
  ];

  // Prune periodically instead of scanning 500+ rows on every single mutation
  if (activityLogWriteCounter % ACTIVITY_LOG_PRUNE_INTERVAL === 0) {
    stmts.push(
      db
        .prepare(
          `DELETE FROM activity_logs
           WHERE id NOT IN (
             SELECT id FROM activity_logs ORDER BY created_at DESC LIMIT ?
           )`
        )
        .bind(ACTIVITY_LOG_MAX_ROWS)
    );
  }

  await runChunkedBatch(db, stmts);
}

export async function loadBackupHistoryFromMeta(db: D1Database): Promise<Record<string, string>> {
  try {
    const row = await db
      .prepare(`SELECT value FROM app_meta WHERE key = ? LIMIT 1`)
      .bind(BACKUP_HISTORY_META_KEY)
      .first<{ value?: string }>();
    if (!row?.value) return {};
    const parsed = JSON.parse(row.value) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if ((k === 'All' || /^\d{4}$/.test(k)) && typeof v === 'string' && v.trim()) {
        clean[k] = v.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export async function saveBackupHistoryToMeta(
  db: D1Database,
  history: Record<string, string>,
  nowIso = new Date().toISOString()
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .bind(BACKUP_HISTORY_META_KEY, JSON.stringify(history), nowIso)
    .run();
}

export const WORKSPACE_REV_META_KEY = 'workspace_rev';
export const YEARS_REV_META_KEY = 'years_rev';
export const USERS_REV_META_KEY = 'users_rev';

export interface WorkspaceSyncRevisions {
  revision: string;
  projectsRev: string;
  kpisRev: string;
  yearsRev: string;
  usersRev: string;
}

export type RevisionBumpScope = {
  domain: 'projects' | 'kpis' | 'years' | 'users' | 'all';
  year?: string;
  alsoYears?: boolean;
};

export function buildRevisionUpsertStatements(
  db: D1Database,
  rev: string,
  nowIso: string,
  scope: RevisionBumpScope = { domain: 'all' }
): D1PreparedStatement[] {
  const keys = new Set<string>([WORKSPACE_REV_META_KEY]);
  const cleanYear = scope.year && /^\d{4}$/.test(scope.year.trim()) ? scope.year.trim() : '';

  if (scope.domain === 'projects') {
    keys.add(cleanYear ? `projects_rev:${cleanYear}` : 'projects_rev:all');
  } else if (scope.domain === 'kpis') {
    keys.add(cleanYear ? `kpis_rev:${cleanYear}` : 'kpis_rev:all');
  } else if (scope.domain === 'years') {
    keys.add(YEARS_REV_META_KEY);
  } else if (scope.domain === 'users') {
    keys.add(USERS_REV_META_KEY);
  } else {
    keys.add('projects_rev:all');
    keys.add('kpis_rev:all');
    keys.add(YEARS_REV_META_KEY);
    if (cleanYear) {
      keys.add(`projects_rev:${cleanYear}`);
      keys.add(`kpis_rev:${cleanYear}`);
    }
  }

  if (scope.alsoYears) {
    keys.add(YEARS_REV_META_KEY);
  }

  return Array.from(keys).map((k) =>
    db
      .prepare(
        `INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind(k, rev, nowIso)
  );
}

export async function bumpWorkspaceRevision(
  db: D1Database,
  nowIso = new Date().toISOString(),
  scope: RevisionBumpScope = { domain: 'all' }
): Promise<string> {
  const rev = `${nowIso}_${Math.random().toString(36).slice(2, 8)}`;
  await runChunkedBatch(db, buildRevisionUpsertStatements(db, rev, nowIso, scope));
  return rev;
}

export async function readSyncRevisionsForYear(
  db: D1Database,
  year?: string
): Promise<WorkspaceSyncRevisions> {
  const cleanYear = year && /^\d{4}$/.test(year.trim()) ? year.trim() : '';
  try {
    let rows: Array<{ key: string; value: string }> = [];
    if (cleanYear) {
      const keys = [
        WORKSPACE_REV_META_KEY,
        'projects_rev:all',
        'kpis_rev:all',
        YEARS_REV_META_KEY,
        USERS_REV_META_KEY,
        `projects_rev:${cleanYear}`,
        `kpis_rev:${cleanYear}`,
      ];
      const placeholders = keys.map(() => '?').join(', ');
      const res = await db
        .prepare(`SELECT key, value FROM app_meta WHERE key IN (${placeholders})`)
        .bind(...keys)
        .all<{ key: string; value: string }>();
      rows = res.results || [];
    } else {
      // 'All' years view: watch every projects_rev:* and kpis_rev:* key so single-year edits still trigger auto-sync
      const res = await db
        .prepare(
          `SELECT key, value FROM app_meta
           WHERE key IN (?, ?, ?)
              OR key LIKE 'projects_rev:%'
              OR key LIKE 'kpis_rev:%'`
        )
        .bind(WORKSPACE_REV_META_KEY, YEARS_REV_META_KEY, USERS_REV_META_KEY)
        .all<{ key: string; value: string }>();
      rows = res.results || [];
    }

    const map = new Map<string, string>();
    const allProjectRevs: string[] = [];
    const allKpiRevs: string[] = [];
    for (const row of rows) {
      map.set(row.key, row.value);
      if (row.key.startsWith('projects_rev:') && row.value && row.value !== '0') {
        allProjectRevs.push(row.value);
      } else if (row.key.startsWith('kpis_rev:') && row.value && row.value !== '0') {
        allKpiRevs.push(row.value);
      }
    }

    const pickLatestRev = (list: string[]): string => {
      if (list.length === 0) return '0';
      // Revisions are ISO-timestamp prefixed (`2026-..._rand`), so lexicographical max is deterministic
      return list.reduce((best, cur) => (cur > best ? cur : best), list[0]);
    };

    const globalRev = map.get(WORKSPACE_REV_META_KEY) || '0';
    const projYearRev = cleanYear
      ? map.get(`projects_rev:${cleanYear}`) || '0'
      : pickLatestRev(allProjectRevs);
    const projAllRev = map.get('projects_rev:all') || '0';
    const kpiYearRev = cleanYear
      ? map.get(`kpis_rev:${cleanYear}`) || '0'
      : pickLatestRev(allKpiRevs);
    const kpiAllRev = map.get('kpis_rev:all') || '0';
    const yearsRev = map.get(YEARS_REV_META_KEY) || '0';
    const usersRev = map.get(USERS_REV_META_KEY) || '0';

    const combineScoped = (yearVal: string, allVal: string): string =>
      yearVal === '0' && allVal === '0' ? '0' : `${yearVal}|${allVal}`;

    const hasGranularKeys =
      projYearRev !== '0' ||
      projAllRev !== '0' ||
      kpiYearRev !== '0' ||
      kpiAllRev !== '0' ||
      yearsRev !== '0' ||
      usersRev !== '0';

    const useGranular = hasGranularKeys || globalRev === '0';

    return {
      revision: globalRev,
      projectsRev: useGranular ? combineScoped(projYearRev, projAllRev) : globalRev,
      kpisRev: useGranular ? combineScoped(kpiYearRev, kpiAllRev) : globalRev,
      yearsRev: useGranular ? yearsRev : globalRev,
      usersRev: useGranular ? usersRev : globalRev,
    };
  } catch {
    return {
      revision: '0',
      projectsRev: '0',
      kpisRev: '0',
      yearsRev: '0',
      usersRev: '0',
    };
  }
}

export async function requireAuthenticatedUser(
  db: D1Database,
  bearerToken: string | null,
  envDefaultPassword?: string,
  options: { seedProjects?: Project[] } = {}
): Promise<AuthActionResult<UserAccount>> {
  const session = await getAuthenticatedUser(db, bearerToken, envDefaultPassword);
  if (!session) {
    return { ok: false, status: 401, error: 'Sesi login tidak valid. Silakan masuk kembali.' };
  }
  await ensureWorkspaceSeeded(db, options);
  return { ok: true, status: 200, data: session.user };
}

export function validateProjectPayloadWithReason(
  raw: unknown
): { ok: true; project: Project } | { ok: false; reason: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'Format data proyek bukan objek yang valid.' };
  }
  const candidate = raw as Partial<Project>;
  if (typeof candidate.id !== 'string' || !candidate.id.trim() || candidate.id.length > 128) {
    return { ok: false, reason: 'ID proyek kosong atau melebihi 128 karakter.' };
  }
  if (
    typeof candidate.kodeProject !== 'string' ||
    !candidate.kodeProject.trim() ||
    candidate.kodeProject.length > 120
  ) {
    return { ok: false, reason: 'Kode proyek kosong atau melebihi 120 karakter.' };
  }
  if (
    typeof candidate.namaProject !== 'string' ||
    !candidate.namaProject.trim() ||
    candidate.namaProject.length > 500
  ) {
    return { ok: false, reason: 'Nama proyek kosong atau melebihi 500 karakter.' };
  }
  if (
    typeof candidate.section !== 'string' ||
    !VALID_WORK_SECTIONS.has(candidate.section as WorkSection)
  ) {
    return { ok: false, reason: `Section "${String(candidate.section || '')}" tidak dikenali.` };
  }
  if (typeof candidate.pic !== 'string' || candidate.pic.length > 300) {
    return { ok: false, reason: 'Kolom PIC tidak valid atau melebihi 300 karakter.' };
  }
  if (typeof candidate.targetPenyelesaian !== 'string') {
    return { ok: false, reason: 'Format Target Penyelesaian tidak valid.' };
  }
  const sanitizedCandidate: Partial<Project> =
    typeof candidate.ippAliasName === 'string'
      ? { ...candidate, ippAliasName: candidate.ippAliasName.trim().slice(0, 500) || undefined }
      : candidate;
  return { ok: true, project: normalizeProject(sanitizedCandidate as Project) };
}

export function validateProjectPayload(raw: unknown): Project | null {
  const res = validateProjectPayloadWithReason(raw);
  return res.ok ? res.project : null;
}

export async function fetchAllProjectsFromDb(
  db: D1Database,
  year?: string,
  section?: Section
): Promise<Project[]> {
  const cleanYear = year && year !== 'All' ? year.trim() : '';
  const cleanSection = section && section !== 'All' ? section : '';
  const clauses: string[] = [];
  const binds: unknown[] = [];

  if (cleanYear) {
    clauses.push('year = ?');
    binds.push(cleanYear);
  }
  if (cleanSection) {
    clauses.push('section = ?');
    binds.push(cleanSection);
  }

  const whereSql = clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : '';
  const stmt = db.prepare(`SELECT * FROM projects${whereSql} ORDER BY updated_at DESC`);
  const result =
    binds.length > 0 ? await stmt.bind(...binds).all<ProjectDbRow>() : await stmt.all<ProjectDbRow>();

  const projects: Project[] = [];
  for (const row of result.results || []) {
    const parsed = parseProjectRow(row);
    if (parsed) projects.push(parsed);
  }
  return projects;
}

export async function fetchProjectsByYearsFromDb(
  db: D1Database,
  years: string[],
  section?: Section
): Promise<Project[]> {
  const cleanYears = Array.from(
    new Set(years.map((y) => y.trim()).filter((y) => y === '' || /^\d{4}$/.test(y)))
  );
  if (cleanYears.length === 0) {
    return fetchAllProjectsFromDb(db, undefined, section);
  }
  const cleanSection = section && section !== 'All' ? section : '';
  const clauses: string[] = [`year IN (${cleanYears.map(() => '?').join(', ')})`];
  const binds: unknown[] = [...cleanYears];

  if (cleanSection) {
    clauses.push('section = ?');
    binds.push(cleanSection);
  }

  const stmt = db.prepare(
    `SELECT * FROM projects WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC`
  );
  const result = await stmt.bind(...binds).all<ProjectDbRow>();

  const projects: Project[] = [];
  for (const row of result.results || []) {
    const parsed = parseProjectRow(row);
    if (parsed) projects.push(parsed);
  }
  return projects;
}

export async function fetchScopedProjectsFromDb(
  db: D1Database,
  user: UserAccount,
  year?: string
): Promise<Project[]> {
  const sectionPushdown: Section | undefined =
    !hasAllSectionAccess(user.role) && user.section !== 'All' ? user.section : undefined;
  const rows = await fetchAllProjectsFromDb(db, year, sectionPushdown);
  return filterProjectsForUser(rows, user);
}

export async function fetchProjectsMatchingPicFromDb(
  db: D1Database,
  picKey: string,
  section?: Section
): Promise<Project[]> {
  const cleanPic = picKey.trim().toUpperCase();
  if (!cleanPic || cleanPic === 'TBD') return [];
  const escaped = cleanPic.replace(/[%_\\]/g, '\\$&');
  const picPattern = `%${escaped}%`;
  const clauses: string[] = [
    `(UPPER(pic_keys_json) LIKE ? ESCAPE '\\' OR UPPER(pic) LIKE ? ESCAPE '\\')`,
  ];
  const binds: unknown[] = [picPattern, picPattern];

  if (section && section !== 'All') {
    clauses.push('section = ?');
    binds.push(section);
  }

  const stmt = db.prepare(`SELECT * FROM projects WHERE ${clauses.join(' AND ')}`);
  const result = await stmt.bind(...binds).all<ProjectDbRow>();
  const projects: Project[] = [];
  for (const row of result.results || []) {
    const parsed = parseProjectRow(row);
    if (parsed) projects.push(parsed);
  }
  return projects;
}

export async function fetchSectionProjectPicKeysFromDb(
  db: D1Database,
  section: Section,
  year?: string
): Promise<string[]> {
  const cleanYear = year && year !== 'All' ? year.trim() : '';
  const clauses: string[] = [];
  const binds: unknown[] = [];
  if (cleanYear) {
    clauses.push('year = ?');
    binds.push(cleanYear);
  }
  if (section && section !== 'All') {
    clauses.push('section = ?');
    binds.push(section);
  }
  const whereSql = clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : '';
  const stmt = db.prepare(`SELECT DISTINCT pic_keys_json, pic FROM projects${whereSql}`);
  const result =
    binds.length > 0
      ? await stmt.bind(...binds).all<{ pic_keys_json: string; pic: string }>()
      : await stmt.all<{ pic_keys_json: string; pic: string }>();

  const picSet = new Set<string>();
  for (const row of result.results || []) {
    try {
      const parsed = JSON.parse(row.pic_keys_json) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        parsed.forEach((k) => {
          const clean = String(k || '').trim().toUpperCase();
          if (clean && clean !== 'TBD') picSet.add(clean);
        });
        continue;
      }
    } catch {
      // Fallback to parsing pic text
    }
    extractPICs(row.pic).forEach((k) => {
      if (k && k !== 'TBD') picSet.add(k);
    });
  }
  return Array.from(picSet);
}

export async function fetchAllKpiDocsFromDb(
  db: D1Database,
  options: { year?: string; section?: Section; picKey?: string; picKeys?: string[] } | string = {}
): Promise<EmployeeYearKPIDoc[]> {
  const opts = typeof options === 'string' ? { year: options } : options;
  const cleanYear = opts.year && opts.year !== 'All' ? opts.year.trim() : '';
  const cleanSection = opts.section && opts.section !== 'All' ? opts.section : '';
  const cleanPic = opts.picKey ? opts.picKey.trim().toUpperCase() : '';
  const cleanPicList = Array.isArray(opts.picKeys)
    ? Array.from(new Set(opts.picKeys.map((k) => k.trim().toUpperCase()).filter(Boolean)))
    : [];
  const clauses: string[] = [];
  const binds: unknown[] = [];

  if (cleanPic) {
    clauses.push('pic_key = ?');
    binds.push(cleanPic);
  } else if (cleanPicList.length > 0 && cleanPicList.length <= 50) {
    clauses.push(`pic_key IN (${cleanPicList.map(() => '?').join(', ')})`);
    binds.push(...cleanPicList);
  }
  if (cleanYear) {
    clauses.push('year = ?');
    binds.push(cleanYear);
  }
  if (cleanSection) {
    clauses.push('section = ?');
    binds.push(cleanSection);
  }

  const whereSql = clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : '';
  const stmt = db.prepare(`SELECT * FROM kpi_yearly${whereSql}`);
  const result =
    binds.length > 0 ? await stmt.bind(...binds).all<KpiDbRow>() : await stmt.all<KpiDbRow>();

  const docs: EmployeeYearKPIDoc[] = [];
  for (const row of result.results || []) {
    const parsed = parseKpiRow(row);
    if (parsed) docs.push(parsed);
  }
  return docs;
}
