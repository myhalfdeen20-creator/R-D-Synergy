import {
  USER_ACCOUNTS,
  applyProjectHandover,
  canViewProject,
  filterProjectsForUser,
  getUserByPicKey,
  getUserPermissions,
  getVisibleKPIEmployees,
  hasAllSectionAccess,
} from '../../src/auth/users';
import {
  BehaviorScores,
  CostTrialEntry,
  EmployeeSupportData,
  EmployeeYearKPIDoc,
  HandoverResult,
  IPPImportResultSummary,
  IPPImportScope,
  IPPProjectSyncMode,
  ImpReportAccuracyEntry,
  ImpSensoryEntry,
  ImpSensoryResult,
  ImpStaffMonthData,
  KPISnapshotMeta,
  KaizenEntry,
  MonthData,
  PicProjectCounts,
  Project,
  RestoreMode,
  SLAEntry,
  Section,
  SectionHeadAlignmentEntry,
  SectionHeadDisciplinaryEntry,
  SectionHeadMonthData,
  SectionHeadProjectCostItem,
  SectionHeadReportingSkillEntry,
  UserAccount,
  WorkSection,
  YearlyBackupPayload,
  YearsMetadataDoc,
  YearStatSummary,
} from '../../src/types';
import {
  applySelectiveHubSync,
  attachKPISnapshotToMonths,
  stripKPISnapshotFromMonths,
} from '../../src/ippReconcile';
import {
  CLOUDFLARE_D1_FREE_LIMIT_BYTES,
  CLOUDFLARE_D1_OVERHEAD_MULTIPLIER,
  ExcelImportMode,
  applyExcelImport,
  applyYearlyBackup,
  countEmployeeYearKPIDocuments,
  countKPIEntriesForYear,
  extractPICs,
  extractYearFromDate,
  filterProjectsByYear,
  getEffectiveProjectStatus,
  getSupportMonthKey,
  normalizeProject,
  normalizeProjects,
} from '../../src/utils';
import {
  AuthActionResult,
  getAuthenticatedUser,
  isUsingFallbackInitialPassword,
} from './authStore';
import { D1Database, D1PreparedStatement } from './d1Types';

const VALID_WORK_SECTIONS = new Set<WorkSection>(['NPL', 'RTL', 'IMP', 'MTPP', 'LAB', 'ADM']);
const VALID_MONTHS = new Set([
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
const BATCH_CHUNK_SIZE = 40;
const SEED_FLAG_KEY = 'projects_seeded_v1';
const BACKUP_HISTORY_META_KEY = 'backup_history_v1';
const ACTIVITY_LOG_MAX_ROWS = 500;
const ACTIVITY_LOG_PRUNE_INTERVAL = 20;

const initializedWorkspaceDbs = new WeakSet<D1Database>();
const knownYearsByDb = new WeakMap<D1Database, Set<string>>();
let activityLogWriteCounter = 0;

function getKnownYearsSet(db: D1Database): Set<string> {
  let set = knownYearsByDb.get(db);
  if (!set) {
    set = new Set<string>();
    knownYearsByDb.set(db, set);
  }
  return set;
}

function buildEnsureYearStatement(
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

interface ProjectDbRow {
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

interface KpiDbRow {
  id: string;
  pic_key: string;
  year: string;
  section: string;
  months_json: string;
  updated_by: string | null;
  updated_at: string;
}

interface YearDbRow {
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

interface ActivityDbRow {
  id: string;
  action_type: string;
  actor_user_id: string;
  actor_name: string;
  year: string | null;
  section: string | null;
  summary_json: string;
  created_at: string;
}

async function runChunkedBatch(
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

function buildProjectUpsertStatement(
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

function prepareProjectRowFields(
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

function buildProjectInsertStatement(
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

function buildProjectUpdateStatement(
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

async function hasDuplicateProjectCode(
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
      const mod = await import('../../src/data');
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

function parseProjectRow(row: ProjectDbRow): Project | null {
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

function parseKpiRow(row: KpiDbRow): EmployeeYearKPIDoc | null {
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

function kpiDocsToRecord(docs: EmployeeYearKPIDoc[]): Record<string, EmployeeSupportData> {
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

async function loadAllUsersFromDb(db: D1Database): Promise<UserAccount[]> {
  try {
    const res = await db
      .prepare(
        `SELECT id, username, full_name, pic_key, role, section, title, initials, nik, email, status, resigned_at, joined_at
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
      status: r.status === 'inactive' ? 'inactive' : 'active',
      ...(r.resigned_at ? { resignedAt: r.resigned_at } : {}),
      ...(r.joined_at ? { joinedAt: r.joined_at } : {}),
    }));
  } catch {
    return USER_ACCOUNTS;
  }
}

async function recordActivityLog(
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

async function loadBackupHistoryFromMeta(db: D1Database): Promise<Record<string, string>> {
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

async function saveBackupHistoryToMeta(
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

const WORKSPACE_REV_META_KEY = 'workspace_rev';
const YEARS_REV_META_KEY = 'years_rev';
const USERS_REV_META_KEY = 'users_rev';

export interface WorkspaceSyncRevisions {
  revision: string;
  projectsRev: string;
  kpisRev: string;
  yearsRev: string;
  usersRev: string;
}

type RevisionBumpScope = {
  domain: 'projects' | 'kpis' | 'years' | 'users' | 'all';
  year?: string;
  alsoYears?: boolean;
};

function buildRevisionUpsertStatements(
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

async function bumpWorkspaceRevision(
  db: D1Database,
  nowIso = new Date().toISOString(),
  scope: RevisionBumpScope = { domain: 'all' }
): Promise<string> {
  const rev = `${nowIso}_${Math.random().toString(36).slice(2, 8)}`;
  await runChunkedBatch(db, buildRevisionUpsertStatements(db, rev, nowIso, scope));
  return rev;
}

async function readSyncRevisionsForYear(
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

export async function getWorkspaceSyncRevision(
  db: D1Database,
  params: {
    bearerToken: string | null;
    year?: string;
    envDefaultPassword?: string;
  }
): Promise<AuthActionResult<WorkspaceSyncRevisions>> {
  const session = await getAuthenticatedUser(db, params.bearerToken, params.envDefaultPassword);
  if (!session) {
    return { ok: false, status: 401, error: 'Sesi login tidak valid. Silakan masuk kembali.' };
  }
  const data = await readSyncRevisionsForYear(db, params.year);
  return {
    ok: true,
    status: 200,
    data,
  };
}

export interface WorkspaceBootstrapPayload {
  authenticated: boolean;
  user: UserAccount | null;
  users?: UserAccount[];
  resolvedYear?: string;
  projects?: Project[];
  manualKPIs?: Record<string, EmployeeSupportData>;
  yearsMetadata?: YearsMetadataDoc;
  syncRevisions?: WorkspaceSyncRevisions;
  /** Exposed only to authenticated Manager R&D so they are alerted if DEFAULT_USER_PASSWORD secret is unset */
  defaultPasswordConfigured?: boolean;
}

/**
 * Unified 1-request startup endpoint replacing the 6-request waterfall
 * (/api/auth/me + /api/users + /api/projects + /api/kpis + /api/years?light=1 + /api/sync).
 * Authenticates once, enforces full server-side RBAC scoping, and eliminates startup team-list races.
 */
export async function getWorkspaceBootstrap(
  db: D1Database,
  params: {
    bearerToken: string | null;
    year?: string;
    optional?: boolean;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<WorkspaceBootstrapPayload>> {
  const session = await getAuthenticatedUser(db, params.bearerToken, params.envDefaultPassword);
  if (!session) {
    if (params.optional) {
      return {
        ok: true,
        status: 200,
        data: { authenticated: false, user: null },
      };
    }
    return { ok: false, status: 401, error: 'Sesi login tidak valid. Silakan masuk kembali.' };
  }

  await ensureWorkspaceSeeded(db, { seedProjects: params.seedProjects });
  const user = session.user;

  // Step 1: Load team directory + lightweight years metadata in parallel (2 tiny reads)
  const [teamUsers, yearRowsRes, backupHistory] = await Promise.all([
    loadAllUsersFromDb(db),
    db.prepare(`SELECT year, is_custom FROM app_years`).all<{ year: string; is_custom: number }>(),
    loadBackupHistoryFromMeta(db),
  ]);

  const yearRows = yearRowsRes.results || [];
  const customYears = yearRows
    .filter((r) => Number(r.is_custom) === 1 && /^\d{4}$/.test(r.year))
    .map((r) => r.year)
    .sort();

  const yearSet = new Set<string>();
  const knownYears = getKnownYearsSet(db);
  for (const r of yearRows) {
    if (/^\d{4}$/.test(r.year)) {
      yearSet.add(r.year);
      knownYears.add(r.year);
    }
  }
  if (yearSet.size === 0) {
    const [projYearsRes, kpiYearsRes] = await Promise.all([
      db.prepare(`SELECT DISTINCT year FROM projects`).all<{ year: string }>(),
      db.prepare(`SELECT DISTINCT year FROM kpi_yearly`).all<{ year: string }>(),
    ]);
    for (const r of projYearsRes.results || []) {
      if (/^\d{4}$/.test(r.year)) yearSet.add(r.year);
    }
    for (const r of kpiYearsRes.results || []) {
      if (/^\d{4}$/.test(r.year)) yearSet.add(r.year);
    }
    if (yearSet.size > 0) {
      const nowIso = new Date().toISOString();
      await runChunkedBatch(
        db,
        Array.from(yearSet).map((yr) => {
          knownYears.add(yr);
          return db
            .prepare(`INSERT OR IGNORE INTO app_years (year, is_custom, created_at) VALUES (?, 0, ?)`)
            .bind(yr, nowIso);
        })
      );
    }
  }
  if (yearSet.size === 0) {
    yearSet.add(String(new Date().getFullYear()));
  }
  const years = Array.from(yearSet).sort();

  const requestedYear = typeof params.year === 'string' ? params.year.trim() : '';
  const resolvedYear =
    requestedYear === 'All'
      ? 'All'
      : /^\d{4}$/.test(requestedYear) && years.includes(requestedYear)
        ? requestedYear
        : years[years.length - 1];

  const yearsMetadata: YearsMetadataDoc = {
    years,
    customYears,
    backupHistory,
    storageEngine: 'cloudflare-d1',
    storageLimitBytes: CLOUDFLARE_D1_FREE_LIMIT_BYTES,
    updatedAt: new Date().toISOString(),
  };

  // Step 2: Load scoped projects + sync revisions in parallel
  const [scopedProjects, syncRevisions] = await Promise.all([
    fetchScopedProjectsFromDb(db, user, resolvedYear),
    readSyncRevisionsForYear(db, resolvedYear),
  ]);

  // Step 3: Load strictly RBAC-scoped KPIs using fresh DB teamUsers + scopedProjects (zero race condition)
  let kpiDocs: EmployeeYearKPIDoc[];
  if (user.role === 'PIC / Staff') {
    kpiDocs = await fetchAllKpiDocsFromDb(db, {
      year: resolvedYear,
      picKey: user.picKey.trim().toUpperCase(),
    });
  } else if (hasAllSectionAccess(user.role)) {
    kpiDocs = await fetchAllKpiDocsFromDb(db, { year: resolvedYear });
  } else {
    const allowedEmployees = getVisibleKPIEmployees(user, scopedProjects, teamUsers);
    const allowedSet = new Set(allowedEmployees.map((k) => k.trim().toUpperCase()));
    const rawDocs = await fetchAllKpiDocsFromDb(db, {
      year: resolvedYear,
      picKeys: allowedEmployees.length > 0 && allowedEmployees.length <= 50 ? allowedEmployees : undefined,
    });
    kpiDocs = rawDocs.filter((doc) => allowedSet.has(doc.picKey.trim().toUpperCase()));
  }

  return {
    ok: true,
    status: 200,
    data: {
      authenticated: true,
      user,
      users: teamUsers,
      resolvedYear,
      projects: scopedProjects,
      manualKPIs: kpiDocsToRecord(kpiDocs),
      yearsMetadata,
      syncRevisions,
      ...(hasAllSectionAccess(user.role)
        ? { defaultPasswordConfigured: !isUsingFallbackInitialPassword(params.envDefaultPassword) }
        : {}),
    },
  };
}

async function requireAuthenticatedUser(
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

function validateProjectPayloadWithReason(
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

function validateProjectPayload(raw: unknown): Project | null {
  const res = validateProjectPayloadWithReason(raw);
  return res.ok ? res.project : null;
}

async function fetchAllProjectsFromDb(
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

async function fetchScopedProjectsFromDb(
  db: D1Database,
  user: UserAccount,
  year?: string
): Promise<Project[]> {
  const sectionPushdown: Section | undefined =
    !hasAllSectionAccess(user.role) && user.section !== 'All' ? user.section : undefined;
  const rows = await fetchAllProjectsFromDb(db, year, sectionPushdown);
  return filterProjectsForUser(rows, user);
}

async function fetchProjectsMatchingPicFromDb(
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

async function fetchSectionProjectPicKeysFromDb(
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

async function fetchAllKpiDocsFromDb(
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

export async function listWorkspaceProjects(
  db: D1Database,
  params: {
    bearerToken: string | null;
    year?: string;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ projects: Project[] }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const scoped = await fetchScopedProjectsFromDb(db, auth.data, params.year);
  return { ok: true, status: 200, data: { projects: scoped } };
}

export async function checkDuplicateWorkspaceProjectCode(
  db: D1Database,
  params: {
    bearerToken: string | null;
    kodeProject: string;
    section: Section;
    year: string;
    excludeId?: string;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ duplicate: boolean }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const duplicate = await hasDuplicateProjectCode(
    db,
    params.kodeProject,
    params.section,
    params.year,
    params.excludeId
  );

  return { ok: true, status: 200, data: { duplicate } };
}

interface LightPicCountRow {
  section: string;
  pic: string;
  pic_keys_json: string;
  status: string;
  target_penyelesaian: string;
  edge_data_json: string | null;
}

function parseLightPicKeys(row: Pick<LightPicCountRow, 'pic' | 'pic_keys_json'>): string[] {
  if (row.pic_keys_json) {
    try {
      const parsed = JSON.parse(row.pic_keys_json) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed
          .map((item) => String(item || '').trim().toUpperCase())
          .filter((item) => item.length > 0 && item !== 'TBD');
      }
    } catch {
      // Fall back to extractPICs(row.pic)
    }
  }
  return extractPICs(row.pic || '');
}

function isLightRowClosed(row: LightPicCountRow): boolean {
  if (row.status === 'Completed' || row.status === 'Hold/Cancel') {
    return true;
  }
  if (row.edge_data_json) {
    try {
      const parsed = JSON.parse(row.edge_data_json) as Project;
      const eff = getEffectiveProjectStatus(parsed);
      return eff === 'Completed' || eff === 'Hold/Cancel';
    } catch {
      // Ignore malformed blob and treat as active
    }
  }
  return false;
}

function isLightRowVisibleToUser(row: LightPicCountRow, keys: string[], user: UserAccount): boolean {
  if (hasAllSectionAccess(user.role)) return true;
  if (row.section !== user.section) return false;
  if (user.role === 'PIC / Staff') {
    const userPic = (user.picKey || '').trim().toUpperCase();
    return Boolean(userPic && keys.includes(userPic));
  }
  return true;
}

export async function getWorkspacePicProjectCounts(
  db: D1Database,
  params: {
    bearerToken: string | null;
    picKey?: string;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ counts: Record<string, PicProjectCounts> | PicProjectCounts }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const user = auth.data;
  const sectionPushdown: Section | undefined =
    !hasAllSectionAccess(user.role) && user.section !== 'All' ? user.section : undefined;

  // Fast SQL-pushed lightweight projection (avoids transferring & JSON.parsing data_json for 99.9% of rows)
  const runLightweightQuery = async (targetPic?: string): Promise<LightPicCountRow[]> => {
    const clauses: string[] = [];
    const binds: unknown[] = [];
    if (targetPic) {
      const escaped = targetPic.replace(/[%_\\]/g, '\\$&');
      const picPattern = `%${escaped}%`;
      clauses.push(`(UPPER(pic_keys_json) LIKE ? ESCAPE '\\' OR UPPER(pic) LIKE ? ESCAPE '\\')`);
      binds.push(picPattern, picPattern);
    }
    if (sectionPushdown) {
      clauses.push('section = ?');
      binds.push(sectionPushdown);
    }
    const whereSql = clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : '';
    const sql = `SELECT
        section,
        pic,
        pic_keys_json,
        status,
        target_penyelesaian,
        CASE
          WHEN status NOT IN ('Completed', 'Hold/Cancel')
            AND json_valid(data_json)
            AND COALESCE(CAST(json_extract(data_json, '$.progress') AS REAL), 0) >= 100
          THEN data_json
          ELSE NULL
        END AS edge_data_json
      FROM projects${whereSql}`;
    const stmt = db.prepare(sql);
    const res =
      binds.length > 0
        ? await stmt.bind(...binds).all<LightPicCountRow>()
        : await stmt.all<LightPicCountRow>();
    return res.results || [];
  };

  if (params.picKey) {
    const target = params.picKey.trim().toUpperCase();
    let active = 0;
    let closed = 0;
    if (target && target !== 'TBD') {
      try {
        const rows = await runLightweightQuery(target);
        for (const row of rows) {
          const keys = parseLightPicKeys(row);
          if (!isLightRowVisibleToUser(row, keys, user)) continue;
          if (!keys.includes(target)) continue;
          if (isLightRowClosed(row)) closed += 1;
          else active += 1;
        }
      } catch {
        const candidateProjects = filterProjectsForUser(
          await fetchProjectsMatchingPicFromDb(db, target, sectionPushdown),
          user
        );
        for (const p of candidateProjects) {
          const keys = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
          if (!keys.includes(target)) continue;
          const eff = getEffectiveProjectStatus(p);
          if (eff === 'Completed' || eff === 'Hold/Cancel') closed += 1;
          else active += 1;
        }
      }
    }
    return { ok: true, status: 200, data: { counts: { active, closed } } };
  }

  const counts: Record<string, PicProjectCounts> = {};
  try {
    const rows = await runLightweightQuery();
    for (const row of rows) {
      const keys = parseLightPicKeys(row);
      if (!isLightRowVisibleToUser(row, keys, user)) continue;
      const isClosed = isLightRowClosed(row);
      for (const pk of keys) {
        if (!counts[pk]) counts[pk] = { active: 0, closed: 0 };
        if (isClosed) counts[pk].closed += 1;
        else counts[pk].active += 1;
      }
    }
  } catch {
    const visibleProjects = await fetchScopedProjectsFromDb(db, user);
    for (const p of visibleProjects) {
      const eff = getEffectiveProjectStatus(p);
      const isClosed = eff === 'Completed' || eff === 'Hold/Cancel';
      const keys = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
      for (const rawKey of keys) {
        const pk = rawKey.trim().toUpperCase();
        if (!pk || pk === 'TBD') continue;
        if (!counts[pk]) counts[pk] = { active: 0, closed: 0 };
        if (isClosed) counts[pk].closed += 1;
        else counts[pk].active += 1;
      }
    }
  }
  return { ok: true, status: 200, data: { counts } };
}

export async function createWorkspaceProject(
  db: D1Database,
  params: {
    bearerToken: string | null;
    project: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ project: Project; revision: string }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const user = auth.data;
  const project = validateProjectPayload(params.project);
  if (!project) {
    return { ok: false, status: 400, error: 'Data proyek tidak valid atau belum lengkap.' };
  }

  if (!canViewProject(user, project)) {
    return {
      ok: false,
      status: 403,
      error: 'Anda tidak memiliki izin membuat proyek di section atau PIC tersebut.',
    };
  }

  const nowIso = new Date().toISOString();
  const savedYear =
    project.year ||
    extractYearFromDate(project.targetPenyelesaian) ||
    String(new Date().getFullYear());
  const saved: Project = { ...project, year: savedYear, updatedAt: nowIso };

  const existingById = await db
    .prepare(`SELECT id FROM projects WHERE id = ? LIMIT 1`)
    .bind(saved.id)
    .first<{ id: string }>();
  if (existingById) {
    return {
      ok: false,
      status: 409,
      error: `ID proyek "${saved.id}" sudah terdaftar. Muat ulang halaman atau gunakan proyek baru.`,
    };
  }

  const duplicateCode = await hasDuplicateProjectCode(
    db,
    saved.kodeProject,
    saved.section,
    savedYear
  );
  if (duplicateCode) {
    return {
      ok: false,
      status: 409,
      error: `Kode proyek "${saved.kodeProject}" sudah terdaftar di Section ${saved.section} (${savedYear}). Gunakan kode proyek yang unik.`,
    };
  }

  try {
    await buildProjectInsertStatement(db, saved, user.id, nowIso).run();
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (/UNIQUE constraint failed/i.test(message)) {
      return {
        ok: false,
        status: 409,
        error: `ID proyek "${saved.id}" sudah terdaftar. Silakan coba lagi.`,
      };
    }
    throw err;
  }

  const rev = `${nowIso}_${Math.random().toString(36).slice(2, 8)}`;
  const yearStmt = buildEnsureYearStatement(db, saved.year, nowIso);
  const postStmts: D1PreparedStatement[] = [];
  if (yearStmt) postStmts.push(yearStmt);
  postStmts.push(
    ...buildRevisionUpsertStatements(db, rev, nowIso, {
      domain: 'projects',
      year: saved.year,
      alsoYears: Boolean(yearStmt),
    })
  );
  await runChunkedBatch(db, postStmts);
  return { ok: true, status: 201, data: { project: saved, revision: rev } };
}

export async function updateWorkspaceProject(
  db: D1Database,
  params: {
    bearerToken: string | null;
    projectId: string;
    project: unknown;
    expectedUpdatedAt?: string;
    forceOverwrite?: boolean;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<
  AuthActionResult<{ project: Project; revision: string }> & {
    conflictCode?: 'VERSION_CONFLICT';
    serverProject?: Project;
  }
> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const user = auth.data;
  const cleanId = params.projectId.trim();
  const project = validateProjectPayload(params.project);
  if (!cleanId || !project || project.id !== cleanId) {
    return { ok: false, status: 400, error: 'ID atau format proyek tidak valid.' };
  }

  const existingRow = await db
    .prepare(`SELECT * FROM projects WHERE id = ? LIMIT 1`)
    .bind(cleanId)
    .first<ProjectDbRow>();

  if (!existingRow) {
    return {
      ok: false,
      status: 404,
      error: 'Proyek tidak ditemukan atau sudah dihapus oleh pengguna lain.',
    };
  }

  const existingProject = parseProjectRow(existingRow);
  if (existingProject && !canViewProject(user, existingProject)) {
    return { ok: false, status: 403, error: 'Anda tidak memiliki izin mengubah proyek ini.' };
  }

  if (!canViewProject(user, project)) {
    return {
      ok: false,
      status: 403,
      error: 'Anda tidak memiliki izin memindahkan proyek ke section atau PIC tersebut.',
    };
  }

  const expectedUpdatedAt =
    typeof params.expectedUpdatedAt === 'string' ? params.expectedUpdatedAt.trim() : '';
  if (
    expectedUpdatedAt &&
    !params.forceOverwrite &&
    existingRow.updated_at &&
    existingRow.updated_at !== expectedUpdatedAt
  ) {
    return {
      ok: false,
      status: 409,
      error:
        'Proyek ini sudah diperbarui oleh pengguna lain sejak Anda membukanya. Muat versi terbaru atau pilih timpa perubahan.',
      conflictCode: 'VERSION_CONFLICT',
      ...(existingProject ? { serverProject: existingProject } : {}),
    };
  }

  const nowIso = new Date().toISOString();
  const savedYear =
    project.year ||
    extractYearFromDate(project.targetPenyelesaian) ||
    String(new Date().getFullYear());
  const saved: Project = { ...project, year: savedYear, updatedAt: nowIso };

  const duplicateCode = await hasDuplicateProjectCode(
    db,
    saved.kodeProject,
    saved.section,
    savedYear,
    cleanId
  );
  if (duplicateCode) {
    return {
      ok: false,
      status: 409,
      error: `Kode proyek "${saved.kodeProject}" sudah terdaftar di Section ${saved.section} (${savedYear}). Gunakan kode proyek yang unik.`,
    };
  }

  const rev = `${nowIso}_${Math.random().toString(36).slice(2, 8)}`;
  const yearStmt = buildEnsureYearStatement(db, saved.year, nowIso);
  const prevYear = existingRow.year;
  const batchStmts: D1PreparedStatement[] = [
    buildProjectUpdateStatement(db, saved, user.id, nowIso),
  ];
  if (yearStmt) batchStmts.push(yearStmt);
  batchStmts.push(
    ...buildRevisionUpsertStatements(db, rev, nowIso, {
      domain: 'projects',
      year: saved.year,
      alsoYears: Boolean(yearStmt),
    })
  );
  if (prevYear && prevYear !== saved.year && /^\d{4}$/.test(prevYear)) {
    batchStmts.push(
      db
        .prepare(
          `INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
        )
        .bind(`projects_rev:${prevYear}`, rev, nowIso)
    );
  }
  await runChunkedBatch(db, batchStmts);

  return { ok: true, status: 200, data: { project: saved, revision: rev } };
}

export async function deleteWorkspaceProject(
  db: D1Database,
  params: {
    bearerToken: string | null;
    projectId: string;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ ok: true; revision?: string }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const user = auth.data;
  const perms = getUserPermissions(user);
  if (!perms.canDeleteProject) {
    return {
      ok: false,
      status: 403,
      error: 'Hanya Manager R&D, Admin R&D, atau Section Head yang dapat menghapus proyek.',
    };
  }

  const cleanId = params.projectId.trim();
  if (!cleanId) {
    return { ok: false, status: 400, error: 'ID proyek tidak valid.' };
  }

  const existingRow = await db
    .prepare(`SELECT * FROM projects WHERE id = ? LIMIT 1`)
    .bind(cleanId)
    .first<ProjectDbRow>();

  if (!existingRow) {
    return { ok: true, status: 200, data: { ok: true } };
  }

  const existingProject = parseProjectRow(existingRow);
  if (existingProject && !canViewProject(user, existingProject)) {
    return { ok: false, status: 403, error: 'Anda tidak memiliki izin menghapus proyek ini.' };
  }

  const nowIso = new Date().toISOString();
  const rev = `${nowIso}_${Math.random().toString(36).slice(2, 8)}`;
  await runChunkedBatch(db, [
    db.prepare(`DELETE FROM projects WHERE id = ?`).bind(cleanId),
    ...buildRevisionUpsertStatements(db, rev, nowIso, {
      domain: 'projects',
      year: existingRow.year,
    }),
  ]);
  await recordActivityLog(db, {
    actionType: 'project_delete',
    actor: user,
    year: existingRow.year,
    section: existingRow.section,
    summary: {
      projectId: cleanId,
      kodeProject: existingRow.kode_project,
      namaProject: existingProject?.namaProject || '',
    },
  });
  return { ok: true, status: 200, data: { ok: true, revision: rev } };
}

export async function listWorkspaceKPIs(
  db: D1Database,
  params: {
    bearerToken: string | null;
    year?: string;
    section?: Section;
    employeeKeys?: string[];
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ docs: EmployeeYearKPIDoc[]; manualKPIs: Record<string, EmployeeSupportData> }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const user = auth.data;

  // Fast indexed path for PIC / Staff: read ONLY their own KPI doc (zero projects/users table scans)
  if (user.role === 'PIC / Staff') {
    const selfKey = user.picKey.trim().toUpperCase();
    let docs = await fetchAllKpiDocsFromDb(db, { year: params.year, picKey: selfKey });
    if (params.employeeKeys && params.employeeKeys.length > 0) {
      const requested = new Set(
        params.employeeKeys.map((k) => k.trim().toUpperCase()).filter(Boolean)
      );
      docs = docs.filter((doc) => requested.has(doc.picKey.trim().toUpperCase()));
    }
    return {
      ok: true,
      status: 200,
      data: {
        docs,
        manualKPIs: kpiDocsToRecord(docs),
      },
    };
  }

  const needsUsersTable =
    !hasAllSectionAccess(user.role) || Boolean(params.section && params.section !== 'All');

  let teamUsers: UserAccount[] = [];
  let docs: EmployeeYearKPIDoc[];

  // Enforce server-side visibility scope for Section Head via lightweight SQL pushdown
  // (reads ONLY distinct pic_keys from section projects and filters kpi_yearly via SQL IN clause)
  if (!hasAllSectionAccess(user.role)) {
    const [loadedUsers, sectionProjectPics] = await Promise.all([
      loadAllUsersFromDb(db),
      fetchSectionProjectPicKeysFromDb(db, user.section, params.year),
    ]);
    teamUsers = loadedUsers;
    const allowedSet = new Set<string>();
    const selfKey = user.picKey.trim().toUpperCase();
    if (selfKey) allowedSet.add(selfKey);
    for (const u of teamUsers) {
      if (u.section === user.section && u.picKey) {
        allowedSet.add(u.picKey.trim().toUpperCase());
      }
    }
    for (const pk of sectionProjectPics) {
      allowedSet.add(pk);
    }
    const allowedList = Array.from(allowedSet);
    const requestedSingle =
      params.employeeKeys && params.employeeKeys.length === 1
        ? params.employeeKeys[0].trim().toUpperCase()
        : undefined;
    if (requestedSingle && !allowedSet.has(requestedSingle)) {
      docs = [];
    } else {
      docs = await fetchAllKpiDocsFromDb(db, {
        year: params.year,
        picKey: requestedSingle,
        picKeys: requestedSingle ? undefined : allowedList,
      });
      docs = docs.filter((doc) => allowedSet.has(doc.picKey.trim().toUpperCase()));
    }
  } else {
    const [loadedUsers, rawDocs] = await Promise.all([
      needsUsersTable ? loadAllUsersFromDb(db) : Promise.resolve([] as UserAccount[]),
      fetchAllKpiDocsFromDb(db, {
        year: params.year,
        picKey:
          params.employeeKeys && params.employeeKeys.length === 1
            ? params.employeeKeys[0]
            : undefined,
      }),
    ]);
    teamUsers = loadedUsers;
    docs = rawDocs;
  }

  if (params.section && params.section !== 'All') {
    docs = docs.filter((doc) => {
      const docSec = getUserByPicKey(doc.picKey, teamUsers)?.section || doc.section;
      return docSec === params.section;
    });
  }

  if (params.employeeKeys && params.employeeKeys.length > 0) {
    const requested = new Set(params.employeeKeys.map((k) => k.trim().toUpperCase()).filter(Boolean));
    docs = docs.filter((doc) => requested.has(doc.picKey.trim().toUpperCase()));
  }

  return {
    ok: true,
    status: 200,
    data: {
      docs,
      manualKPIs: kpiDocsToRecord(docs),
    },
  };
}

export async function saveWorkspaceEmployeeMonthKPI(
  db: D1Database,
  params: {
    bearerToken: string | null;
    picKey: unknown;
    year: unknown;
    month: unknown;
    data: unknown;
    section?: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ doc: EmployeeYearKPIDoc; revision: string }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const user = auth.data;
  const perms = getUserPermissions(user);

  const cleanEmp = typeof params.picKey === 'string' ? params.picKey.trim().toUpperCase() : '';
  const cleanYear = typeof params.year === 'string' ? params.year.trim() : '';
  const cleanMonth = typeof params.month === 'string' ? params.month.trim() : '';

  if (!cleanEmp || cleanEmp.length > 64 || !/^\d{4}$/.test(cleanYear) || !VALID_MONTHS.has(cleanMonth)) {
    return { ok: false, status: 400, error: 'Parameter PIC, tahun, atau bulan KPI tidak valid.' };
  }
  if (!params.data || typeof params.data !== 'object' || Array.isArray(params.data)) {
    return { ok: false, status: 400, error: 'Format data KPI bulanan tidak valid.' };
  }

  let targetUser: UserAccount | undefined;
  if (user.role === 'PIC / Staff') {
    if (cleanEmp !== user.picKey.trim().toUpperCase()) {
      return {
        ok: false,
        status: 403,
        error: 'Anda hanya dapat mengisi data Support & KPI milik Anda sendiri.',
      };
    }
    targetUser = user;
  } else {
    const teamUsers = await loadAllUsersFromDb(db);
    targetUser = getUserByPicKey(cleanEmp, teamUsers);
    if (user.role === 'Section Head') {
      // Push section filter into SQLite instead of scanning all 6 sections
      const scopedProjects = await fetchScopedProjectsFromDb(db, user, cleanYear);
      const allowed = new Set(
        getVisibleKPIEmployees(user, scopedProjects, teamUsers).map((k) => k.trim().toUpperCase())
      );
      if (!allowed.has(cleanEmp) && targetUser?.section !== user.section) {
        return {
          ok: false,
          status: 403,
          error: 'Anda hanya dapat mengubah KPI anggota di section Anda.',
        };
      }
    }
  }

  const docId = `${cleanEmp}__${cleanYear}`;
  const existingRow = await db
    .prepare(`SELECT * FROM kpi_yearly WHERE id = ? LIMIT 1`)
    .bind(docId)
    .first<KpiDbRow>();
  const existingDoc = existingRow ? parseKpiRow(existingRow) : null;
  const existingMonth = existingDoc?.months?.[cleanMonth];

  const sanitizedIncoming = sanitizeIncomingMonthData(params.data);
  const canEditTargetBehavior =
    perms.canEditBehaviorScore &&
    !(user.role === 'Section Head' && targetUser?.role === 'Section Head');

  // Server-side RBAC guard: PIC / Staff cannot alter behavior scores,
  // and Section Head cannot self-edit their own Section Head Behavior Review.
  const sanitizedMonthData: MonthData = canEditTargetBehavior
    ? sanitizedIncoming
    : {
        ...sanitizedIncoming,
        behavior: existingMonth?.behavior
          ? sanitizeBehaviorScores(existingMonth.behavior)
          : {
              resp: 0,
              pos: 0,
              exc: 0,
              compas: 0,
              team: 0,
            },
      };

  const resolvedSection: Section =
    (typeof params.section === 'string' && VALID_WORK_SECTIONS.has(params.section as WorkSection)
      ? (params.section as Section)
      : undefined) ||
    existingDoc?.section ||
    targetUser?.section ||
    'MTPP';

  const nowIso = new Date().toISOString();
  const nextMonths: Record<string, MonthData> = {
    ...(existingDoc?.months || {}),
    [cleanMonth]: sanitizedMonthData,
  };

  const nextDoc: EmployeeYearKPIDoc = {
    id: docId,
    picKey: cleanEmp,
    year: cleanYear,
    section: resolvedSection,
    months: nextMonths,
    updatedAt: nowIso,
  };

  const rev = `${nowIso}_${Math.random().toString(36).slice(2, 8)}`;
  const yearStmt = buildEnsureYearStatement(db, cleanYear, nowIso);
  const kpiBatch: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO kpi_yearly (id, pic_key, year, section, months_json, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           section = excluded.section,
           months_json = excluded.months_json,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .bind(docId, cleanEmp, cleanYear, resolvedSection, JSON.stringify(nextMonths), user.id, nowIso),
  ];
  if (yearStmt) kpiBatch.push(yearStmt);
  kpiBatch.push(
    ...buildRevisionUpsertStatements(db, rev, nowIso, {
      domain: 'kpis',
      year: cleanYear,
      alsoYears: Boolean(yearStmt),
    })
  );
  await runChunkedBatch(db, kpiBatch);

  return { ok: true, status: 200, data: { doc: nextDoc, revision: rev } };
}

function sanitizeBoundedText(raw: unknown, maxLen = 2000): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function sanitizeBehaviorScores(raw: unknown): BehaviorScores {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const clamp = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(100, Math.round(n)));
  };
  return {
    resp: clamp(obj.resp),
    pos: clamp(obj.pos),
    exc: clamp(obj.exc),
    compas: clamp(obj.compas),
    team: clamp(obj.team),
  };
}

function sanitizeOptionalBoundedNumber(
  raw: unknown,
  min: number,
  max: number,
  decimals = 2
): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n)) return undefined;
  const clamped = Math.max(min, Math.min(max, n));
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

function sanitizeSectionHeadMonthData(raw: unknown): SectionHeadMonthData | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;

  const disciplinaryRaw = Array.isArray(obj.disciplinaryEntries)
    ? obj.disciplinaryEntries.slice(0, 60)
    : [];
  const disciplinaryEntries: SectionHeadDisciplinaryEntry[] = [];
  for (const item of disciplinaryRaw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const picKey = sanitizeBoundedText(rec.picKey, 40).toUpperCase();
    const memberName = sanitizeBoundedText(rec.memberName, 120);
    const resolvedPic = picKey || memberName.split(/\s+/)[0]?.toUpperCase() || '';
    if (!resolvedPic) continue;
    const rawLate =
      rec.lateCount === null || rec.lateCount === undefined || rec.lateCount === ''
        ? null
        : Math.max(0, Math.min(31, Math.round(Number(rec.lateCount))));
    const rawAbsent =
      rec.absentCount === null || rec.absentCount === undefined || rec.absentCount === ''
        ? null
        : Math.max(0, Math.min(31, Math.round(Number(rec.absentCount))));
    const discIdx =
      rec.disciplinaryIndex === 0 || rec.disciplinaryIndex === 1
        ? rec.disciplinaryIndex
        : undefined;
    const absIdx =
      rec.absenteeismIndex === 0 || rec.absenteeismIndex === 1
        ? rec.absenteeismIndex
        : undefined;
    disciplinaryEntries.push({
      picKey: resolvedPic,
      lateCount: rawLate !== null && Number.isFinite(rawLate) ? rawLate : null,
      absentCount: rawAbsent !== null && Number.isFinite(rawAbsent) ? rawAbsent : null,
      ...(discIdx !== undefined ? { disciplinaryIndex: discIdx } : {}),
      ...(absIdx !== undefined ? { absenteeismIndex: absIdx } : {}),
    });
  }

  const projectCostRaw = Array.isArray(obj.projectCostItems)
    ? obj.projectCostItems.slice(0, 100)
    : [];
  const projectCostItems: SectionHeadProjectCostItem[] = [];
  projectCostRaw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const projectName = sanitizeBoundedText(rec.projectName, 500);
    if (!projectName) return;
    const budget = Math.max(0, Math.min(100_000_000_000, Math.round(Number(rec.budget) || 0)));
    const actualCost = Math.max(
      0,
      Math.min(100_000_000_000, Math.round(Number(rec.actualCost) || 0))
    );
    const pic = sanitizeBoundedText(rec.pic, 80).toUpperCase();
    const note = sanitizeBoundedText(rec.note, 400);
    projectCostItems.push({
      id: sanitizeBoundedText(rec.id, 80) || `sh-cost-${idx + 1}`,
      projectName,
      pic,
      budget,
      actualCost,
      ...(note ? { note } : {}),
    });
  });

  const reportingRaw = Array.isArray(obj.reportingSkillEntries)
    ? obj.reportingSkillEntries.slice(0, 60)
    : [];
  const reportingSkillEntries: SectionHeadReportingSkillEntry[] = [];
  reportingRaw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const title = sanitizeBoundedText(rec.title, 400);
    if (!title) return;
    const pic = sanitizeBoundedText(rec.pic, 80).toUpperCase();
    const periodLabel = sanitizeBoundedText(rec.periodLabel, 80);
    const rawRev = rec.revisions !== undefined ? rec.revisions : rec.revisionCount;
    const revisions = Math.max(0, Math.min(50, Math.round(Number(rawRev) || 0)));
    const rawSistematika =
      rec.sistematikaOk !== undefined ? rec.sistematikaOk : rec.systematicsOk;
    const sistematikaOk = rawSistematika !== false;
    const note = sanitizeBoundedText(rec.note, 300);
    reportingSkillEntries.push({
      id: sanitizeBoundedText(rec.id, 80) || `sh-rep-${idx + 1}`,
      title,
      pic,
      periodLabel,
      revisions,
      sistematikaOk,
      ...(note ? { note } : {}),
    });
  });

  const alignmentRaw = Array.isArray(obj.alignmentEntries)
    ? obj.alignmentEntries.slice(0, 40)
    : [];
  const alignmentEntries: SectionHeadAlignmentEntry[] = [];
  alignmentRaw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const label = sanitizeBoundedText(rec.label, 200);
    if (!label) return;
    const pic = sanitizeBoundedText(rec.pic, 80).toUpperCase();
    const periodLabel = sanitizeBoundedText(rec.periodLabel, 80);
    const targetDay = sanitizeBoundedText(
      rec.targetDay === null || rec.targetDay === undefined ? '' : String(rec.targetDay),
      60
    );
    const actualDay = sanitizeBoundedText(
      rec.actualDay === null || rec.actualDay === undefined ? '' : String(rec.actualDay),
      60
    );
    const note = sanitizeBoundedText(rec.note, 300);
    alignmentEntries.push({
      id: sanitizeBoundedText(rec.id, 80) || `sh-align-${idx + 1}`,
      label,
      pic,
      ...(periodLabel ? { periodLabel } : {}),
      targetDay,
      actualDay,
      ...(note ? { note } : {}),
    });
  });

  const alignmentScoreOverride = sanitizeOptionalBoundedNumber(obj.alignmentScoreOverride, 0, 100);
  const docScoreOverride = sanitizeOptionalBoundedNumber(obj.docScoreOverride, 0, 100);
  const improvementActualOverride = sanitizeOptionalBoundedNumber(
    obj.improvementActualOverride,
    0,
    500
  );
  const headcountWeightOverride = sanitizeOptionalBoundedNumber(
    obj.headcountWeightOverride,
    0.5,
    50
  );
  const stdProductivityOverride = sanitizeOptionalBoundedNumber(
    obj.stdProductivityOverride,
    0.1,
    50
  );

  const hasAnyField =
    disciplinaryEntries.length > 0 ||
    projectCostItems.length > 0 ||
    reportingSkillEntries.length > 0 ||
    alignmentEntries.length > 0 ||
    alignmentScoreOverride !== undefined ||
    docScoreOverride !== undefined ||
    improvementActualOverride !== undefined ||
    headcountWeightOverride !== undefined ||
    stdProductivityOverride !== undefined;

  if (!hasAnyField) return undefined;

  return {
    ...(disciplinaryEntries.length > 0 ? { disciplinaryEntries } : {}),
    ...(projectCostItems.length > 0 ? { projectCostItems } : {}),
    ...(reportingSkillEntries.length > 0 ? { reportingSkillEntries } : {}),
    ...(alignmentEntries.length > 0 ? { alignmentEntries } : {}),
    ...(alignmentScoreOverride !== undefined ? { alignmentScoreOverride } : {}),
    ...(docScoreOverride !== undefined ? { docScoreOverride } : {}),
    ...(improvementActualOverride !== undefined ? { improvementActualOverride } : {}),
    ...(headcountWeightOverride !== undefined ? { headcountWeightOverride } : {}),
    ...(stdProductivityOverride !== undefined ? { stdProductivityOverride } : {}),
  };
}

const VALID_IMP_SENSORY_RESULTS = new Set<ImpSensoryResult>([
  'Sama dengan Standar',
  'Lebih baik dari standar',
  'Tersedia hasil analisa',
  'Tidak sama dengan standar',
]);

function normalizeSanitizedSensoryResult(raw: unknown): ImpSensoryResult {
  const str = sanitizeBoundedText(raw, 120);
  if (VALID_IMP_SENSORY_RESULTS.has(str as ImpSensoryResult)) {
    return str as ImpSensoryResult;
  }
  const lower = str.toLowerCase();
  if (lower.includes('tidak sama')) return 'Tidak sama dengan standar';
  if (lower.includes('lebih baik')) return 'Lebih baik dari standar';
  if (lower.includes('tersedia hasil analisa') || lower.includes('hasil analisa')) {
    return 'Tersedia hasil analisa';
  }
  return 'Sama dengan Standar';
}

function sanitizeImpStaffMonthData(raw: unknown): ImpStaffMonthData | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;

  const hasSensoryArray = Array.isArray(obj.sensoryEntries);
  const sensoryRaw = hasSensoryArray ? (obj.sensoryEntries as unknown[]).slice(0, 100) : [];
  const sensoryEntries: ImpSensoryEntry[] = sensoryRaw
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const testName = sanitizeBoundedText(rec.testName ?? rec.name, 500);
      if (!testName) return null;
      const note = sanitizeBoundedText(rec.note, 1000);
      return {
        id: sanitizeBoundedText(rec.id, 80) || `imp-sens-${idx + 1}`,
        testName,
        result: normalizeSanitizedSensoryResult(rec.result),
        ...(note ? { note } : {}),
      };
    })
    .filter((x): x is ImpSensoryEntry => Boolean(x));

  const hasReportArray = Array.isArray(obj.reportAccuracyEntries);
  const reportRaw = hasReportArray ? (obj.reportAccuracyEntries as unknown[]).slice(0, 150) : [];
  const reportAccuracyEntries: ImpReportAccuracyEntry[] = reportRaw
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const documentName = sanitizeBoundedText(rec.documentName ?? rec.name, 500);
      if (!documentName) return null;
      const revNum = Number(rec.revisions);
      const revisions = Number.isFinite(revNum) ? Math.max(0, Math.min(99, Math.round(revNum))) : 0;
      const note = sanitizeBoundedText(rec.note, 500);
      return {
        id: sanitizeBoundedText(rec.id, 80) || `imp-rep-${idx + 1}`,
        documentName,
        revisions,
        ...(note ? { note } : {}),
      };
    })
    .filter((x): x is ImpReportAccuracyEntry => Boolean(x));

  const docAuditSubject = sanitizeBoundedText(obj.docAuditSubject, 1000);
  const docAuditNote = sanitizeBoundedText(obj.docAuditNote, 1000);
  let docAuditScore: number | null | undefined;
  if (obj.docAuditScore === null) {
    docAuditScore = null;
  } else if (obj.docAuditScore !== undefined && obj.docAuditScore !== '') {
    const n = Number(obj.docAuditScore);
    if (Number.isFinite(n)) {
      docAuditScore = Math.max(0, Math.min(100, Number(n.toFixed(2))));
    }
  }

  const hasAnyField =
    hasSensoryArray ||
    hasReportArray ||
    Boolean(docAuditSubject) ||
    Boolean(docAuditNote) ||
    docAuditScore !== undefined;

  if (!hasAnyField) return undefined;

  return {
    ...(hasSensoryArray ? { sensoryEntries } : {}),
    ...(hasReportArray ? { reportAccuracyEntries } : {}),
    ...(docAuditSubject ? { docAuditSubject } : {}),
    ...(docAuditNote ? { docAuditNote } : {}),
    ...(docAuditScore !== undefined ? { docAuditScore } : {}),
  };
}

function sanitizeIncomingMonthData(raw: unknown): MonthData {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};

  const kaizenRaw = Array.isArray(obj.kaizenEntries) ? obj.kaizenEntries.slice(0, 100) : [];
  const kaizenEntries: KaizenEntry[] = kaizenRaw
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const desc = sanitizeBoundedText(rec.desc ?? rec.title, 1500);
      if (!desc) return null;
      const contoh = sanitizeBoundedText(rec.contoh, 2000);
      const tujuan = sanitizeBoundedText(rec.tujuan, 2000);
      return {
        id: sanitizeBoundedText(rec.id, 80) || `kz-${idx + 1}`,
        desc,
        impact: sanitizeBoundedText(rec.impact, 1500),
        ...(contoh ? { contoh } : {}),
        ...(tujuan ? { tujuan } : {}),
      };
    })
    .filter((x): x is KaizenEntry => Boolean(x));

  const slaRaw = Array.isArray(obj.slaEntries) ? obj.slaEntries.slice(0, 100) : [];
  const slaEntries: SLAEntry[] = slaRaw
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const desc = sanitizeBoundedText(rec.desc ?? rec.title, 1500);
      if (!desc) return null;
      return {
        id: sanitizeBoundedText(rec.id, 80) || `sla-${idx + 1}`,
        desc,
      };
    })
    .filter((x): x is SLAEntry => Boolean(x));

  const rawDocScore = Number(obj.docScore);
  const docScore = Number.isFinite(rawDocScore)
    ? Math.max(0, Math.min(100, Math.round(rawDocScore)))
    : 0;

  const costRaw = Array.isArray(obj.costTrials) ? obj.costTrials.slice(0, 100) : [];
  const costTrials: CostTrialEntry[] = costRaw
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const projectName = sanitizeBoundedText(rec.projectName, 500);
      if (!projectName) return null;
      const matsRaw = Array.isArray(rec.materials) ? rec.materials.slice(0, 100) : [];
      const materials = matsRaw
        .map((mItem, mIdx) => {
          if (!mItem || typeof mItem !== 'object') return null;
          const mRec = mItem as Record<string, unknown>;
          const totalPriceNum = Number(mRec.totalPrice);
          const unitPriceNum = Number(mRec.unitPrice);
          return {
            id: sanitizeBoundedText(mRec.id, 80) || `ctm-${idx + 1}-${mIdx + 1}`,
            name: sanitizeBoundedText(mRec.name, 300),
            qty: sanitizeBoundedText(String(mRec.qty ?? ''), 80),
            unit: sanitizeBoundedText(mRec.unit, 60),
            ...(Number.isFinite(unitPriceNum) && unitPriceNum > 0
              ? { unitPrice: Number(unitPriceNum.toFixed(4)) }
              : {}),
            totalPrice: Number.isFinite(totalPriceNum) && totalPriceNum >= 0
              ? Number(totalPriceNum.toFixed(4))
              : 0,
            ...(sanitizeBoundedText(mRec.note, 400)
              ? { note: sanitizeBoundedText(mRec.note, 400) }
              : {}),
          };
        })
        .filter((m): m is NonNullable<typeof m> => Boolean(m));

      const projectCode = sanitizeBoundedText(rec.projectCode, 80);
      return {
        id: sanitizeBoundedText(rec.id, 80) || `ct-${idx + 1}`,
        ...(projectCode ? { projectCode } : {}),
        projectName,
        materials,
      };
    })
    .filter((x): x is CostTrialEntry => Boolean(x));

  const sectionHead = sanitizeSectionHeadMonthData(obj.sectionHead);
  const impStaff = sanitizeImpStaffMonthData(obj.impStaff);
  const rtlStaff =
    obj.rtlStaff && typeof obj.rtlStaff === 'object' && !Array.isArray(obj.rtlStaff)
      ? (obj.rtlStaff as MonthData['rtlStaff'])
      : undefined;
  const rtlSectionHead =
    obj.rtlSectionHead && typeof obj.rtlSectionHead === 'object' && !Array.isArray(obj.rtlSectionHead)
      ? (obj.rtlSectionHead as MonthData['rtlSectionHead'])
      : undefined;
  const nplStaff =
    obj.nplStaff && typeof obj.nplStaff === 'object' && !Array.isArray(obj.nplStaff)
      ? (obj.nplStaff as MonthData['nplStaff'])
      : undefined;

  let kpiSnapshotProjects: Project[] | undefined;
  if (Array.isArray(obj.kpiSnapshotProjects)) {
    kpiSnapshotProjects = obj.kpiSnapshotProjects
      .slice(0, 200)
      .map((item) => {
        const res = validateProjectPayloadWithReason(item);
        return res.ok ? res.project : null;
      })
      .filter((p): p is Project => Boolean(p));
  }

  let kpiSnapshotMeta: KPISnapshotMeta | undefined;
  if (obj.kpiSnapshotMeta && typeof obj.kpiSnapshotMeta === 'object' && !Array.isArray(obj.kpiSnapshotMeta)) {
    const mRec = obj.kpiSnapshotMeta as Record<string, unknown>;
    const scope: IPPImportScope =
      mRec.importScope === 'section-head'
        ? 'section-head'
        : mRec.importScope === 'imp-staff'
          ? 'imp-staff'
          : mRec.importScope === 'rtl-staff'
            ? 'rtl-staff'
            : mRec.importScope === 'rtl-section-head'
              ? 'rtl-section-head'
              : mRec.importScope === 'npl-staff'
                ? 'npl-staff'
                : 'staff';
    kpiSnapshotMeta = {
      ...(sanitizeBoundedText(mRec.sourceFileName, 200)
        ? { sourceFileName: sanitizeBoundedText(mRec.sourceFileName, 200) }
        : {}),
      importedAt: sanitizeBoundedText(mRec.importedAt, 60) || new Date().toISOString(),
      importScope: scope,
      totalProjects: Number.isFinite(Number(mRec.totalProjects))
        ? Math.max(0, Math.round(Number(mRec.totalProjects)))
        : 0,
    };
  }

  return {
    kaizenEntries,
    slaEntries,
    docScore,
    behavior: sanitizeBehaviorScores(obj.behavior),
    costTrials,
    ...(sectionHead ? { sectionHead } : {}),
    ...(impStaff ? { impStaff } : {}),
    ...(rtlStaff ? { rtlStaff } : {}),
    ...(rtlSectionHead ? { rtlSectionHead } : {}),
    ...(nplStaff ? { nplStaff } : {}),
    ...(kpiSnapshotProjects !== undefined ? { kpiSnapshotProjects } : {}),
    ...(kpiSnapshotMeta ? { kpiSnapshotMeta } : {}),
  };
}

export async function importWorkspaceIPP(
  db: D1Database,
  params: {
    bearerToken: string | null;
    picKey: unknown;
    year: unknown;
    section: unknown;
    projects: unknown;
    months: unknown;
    preserveExistingBehavior?: unknown;
    sourceFileName?: unknown;
    importScope?: unknown;
    projectSyncMode?: unknown;
    selectedHubSyncProjects?: unknown;
    hubLinkMap?: unknown;
    removeHubProjectIds?: unknown;
    excludeHubProjectIds?: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<
  AuthActionResult<{
    summary: IPPImportResultSummary;
    doc: EmployeeYearKPIDoc;
    revision: string;
  }>
> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const user = auth.data;
  const perms = getUserPermissions(user);

  const importScope: IPPImportScope =
    params.importScope === 'section-head'
      ? 'section-head'
      : params.importScope === 'imp-staff'
        ? 'imp-staff'
        : params.importScope === 'rtl-staff'
          ? 'rtl-staff'
          : params.importScope === 'rtl-section-head'
            ? 'rtl-section-head'
            : params.importScope === 'npl-staff'
              ? 'npl-staff'
              : 'staff';
  const isSectionHeadImport =
    importScope === 'section-head' || importScope === 'rtl-section-head';
  const isImpStaffImport = importScope === 'imp-staff';

  // Server-enforced default: 'kpi-only' (ZERO writes to projects table unless explicitly 'sync-selected')
  const projectSyncMode: IPPProjectSyncMode =
    params.projectSyncMode === 'kpi-snapshot'
      ? 'kpi-snapshot'
      : params.projectSyncMode === 'sync-selected'
        ? 'sync-selected'
        : 'kpi-only';

  const cleanPic = typeof params.picKey === 'string' ? params.picKey.trim().toUpperCase() : '';
  const cleanYear = typeof params.year === 'string' ? params.year.trim() : '';
  const section =
    typeof params.section === 'string' ? (params.section.trim().toUpperCase() as WorkSection) : ('' as WorkSection);

  if (!cleanPic || cleanPic.length > 40 || !/^[A-Z0-9._\-\s]+$/.test(cleanPic)) {
    return { ok: false, status: 400, error: 'PIC target import IPP tidak valid.' };
  }
  if (!/^\d{4}$/.test(cleanYear)) {
    return { ok: false, status: 400, error: 'Tahun target import IPP harus berupa 4 digit (YYYY).' };
  }
  if (!VALID_WORK_SECTIONS.has(section)) {
    return { ok: false, status: 400, error: 'Section target import IPP tidak valid.' };
  }

  // Server-side RBAC enforcement
  let targetUser: UserAccount | undefined;
  if (user.role === 'PIC / Staff') {
    if (isSectionHeadImport) {
      return {
        ok: false,
        status: 403,
        error: 'Hanya Section Head, Admin R&D, atau Manager R&D yang dapat mengimpor IPP Section Head.',
      };
    }
    if (cleanPic !== user.picKey.trim().toUpperCase() || section !== user.section) {
      return {
        ok: false,
        status: 403,
        error: 'PIC / Staff hanya dapat mengimpor data IPP untuk profil dan section sendiri.',
      };
    }
    targetUser = user;
  } else {
    const teamUsers = await loadAllUsersFromDb(db);
    targetUser = getUserByPicKey(cleanPic, teamUsers);
    if (user.role === 'Section Head') {
      if (section !== user.section) {
        return {
          ok: false,
          status: 403,
          error: `Section Head hanya dapat mengimpor IPP untuk section ${user.section}.`,
        };
      }
      if (isSectionHeadImport && cleanPic !== user.picKey.trim().toUpperCase()) {
        return {
          ok: false,
          status: 403,
          error: 'Section Head hanya dapat mengimpor IPP Section Head untuk profilnya sendiri.',
        };
      }
      const scopedProjects = await fetchScopedProjectsFromDb(db, user, cleanYear);
      const allowed = new Set(
        getVisibleKPIEmployees(user, scopedProjects, teamUsers).map((k) => k.trim().toUpperCase())
      );
      if (!allowed.has(cleanPic) && targetUser?.section !== user.section) {
        return {
          ok: false,
          status: 403,
          error: 'Anda hanya dapat mengimpor data IPP anggota di section Anda.',
        };
      }
    }
  }

  if (!Array.isArray(params.projects) || params.projects.length > 500) {
    return {
      ok: false,
      status: 400,
      error: 'Daftar proyek IPP tidak valid atau melebihi batas (500 proyek).',
    };
  }
  if (!params.months || typeof params.months !== 'object' || Array.isArray(params.months)) {
    return { ok: false, status: 400, error: 'Data bulanan Support Data KPI tidak valid.' };
  }

  const validateProjectArray = (
    rawList: unknown[],
    label: string
  ): { ok: true; projects: Project[] } | { ok: false; error: string } => {
    const out: Project[] = [];
    for (let i = 0; i < rawList.length; i++) {
      const validated = validateProjectPayloadWithReason(rawList[i]);
      if ('reason' in validated) {
        return { ok: false, error: `${label} #${i + 1} tidak valid: ${validated.reason}` };
      }
      const proj = { ...validated.project, section, year: cleanYear };
      if (isSectionHeadImport) {
        const pics = proj.picKeys && proj.picKeys.length > 0 ? proj.picKeys : extractPICs(proj.pic);
        if (!(pics.length === 1 && pics[0] === cleanPic)) {
          continue;
        }
      }
      out.push(proj);
    }
    return { ok: true, projects: out };
  };

  const validatedRes = validateProjectArray(params.projects, 'Proyek IPP');
  if ('error' in validatedRes) {
    return { ok: false, status: 400, error: validatedRes.error };
  }
  const validatedProjects = validatedRes.projects;

  // Validate optional selective Hub sync arguments (only applied when projectSyncMode === 'sync-selected')
  let selectiveHubProjects: Project[] = [];
  const hubLinkMap: Record<string, string> = {};
  const removeHubProjectIds: string[] = [];
  const excludeHubProjectIds: string[] = [];

  if (projectSyncMode === 'sync-selected') {
    const rawSelected = Array.isArray(params.selectedHubSyncProjects)
      ? params.selectedHubSyncProjects.slice(0, 500)
      : params.projects;
    const selRes = validateProjectArray(rawSelected, 'Proyek sinkronisasi Hub');
    if ('error' in selRes) {
      return { ok: false, status: 400, error: selRes.error };
    }
    selectiveHubProjects = selRes.projects;

    if (params.hubLinkMap && typeof params.hubLinkMap === 'object' && !Array.isArray(params.hubLinkMap)) {
      Object.entries(params.hubLinkMap as Record<string, unknown>).forEach(([k, v]) => {
        if (typeof k === 'string' && typeof v === 'string' && k.trim() && v.trim()) {
          hubLinkMap[k.trim().slice(0, 128)] = v.trim().slice(0, 128);
        }
      });
    }
    if (Array.isArray(params.removeHubProjectIds)) {
      params.removeHubProjectIds.slice(0, 500).forEach((id) => {
        if (typeof id === 'string' && id.trim()) removeHubProjectIds.push(id.trim().slice(0, 128));
      });
    }
    if (Array.isArray(params.excludeHubProjectIds)) {
      params.excludeHubProjectIds.slice(0, 500).forEach((id) => {
        if (typeof id === 'string' && id.trim()) excludeHubProjectIds.push(id.trim().slice(0, 128));
      });
    }
  }

  const rawMonths = params.months as Record<string, unknown>;
  let syncResult = {
    upsertedProjects: [] as Project[],
    removedStaleIds: [] as string[],
    addedCount: 0,
    updatedCount: 0,
    excludedLegacyCount: 0,
  };

  if (projectSyncMode === 'sync-selected') {
    const existingProjects = await fetchAllProjectsFromDb(db, cleanYear);
    const applied = applySelectiveHubSync(existingProjects, selectiveHubProjects, {
      picKey: cleanPic,
      section,
      year: cleanYear,
      solePicOnly: isSectionHeadImport,
      hubLinkMap,
      removeHubProjectIds,
      excludeHubProjectIds,
    });
    syncResult = {
      upsertedProjects: applied.upsertedProjects,
      removedStaleIds: applied.removedStaleIds,
      addedCount: applied.addedCount,
      updatedCount: applied.updatedCount,
      excludedLegacyCount: applied.excludedLegacyCount,
    };
  }

  const docId = `${cleanPic}__${cleanYear}`;
  const existingKpiRow = await db
    .prepare(`SELECT * FROM kpi_yearly WHERE id = ? LIMIT 1`)
    .bind(docId)
    .first<KpiDbRow>();
  const existingKpiDoc = existingKpiRow ? parseKpiRow(existingKpiRow) : null;

  // Behavior protection:
  // - PIC / Staff can NEVER overwrite existing Behavior Review scores.
  // - Section Head cannot overwrite their OWN Section Head Behavior Review scores.
  // - Manager / Admin (or SH importing staff) honor `preserveExistingBehavior` (default false = matches final IPP file).
  const canEditTargetBehavior =
    perms.canEditBehaviorScore &&
    !(user.role === 'Section Head' && (isSectionHeadImport || targetUser?.role === 'Section Head'));
  const preserveBehavior = !canEditTargetBehavior || Boolean(params.preserveExistingBehavior);

  const sanitizedMonths: Record<string, MonthData> = {};
  let kaizenCount = 0;
  let slaCount = 0;
  let costTrialTotal = 0;
  let monthsUpdated = 0;
  let shProjectCostCount = 0;
  let shReportingSkillCount = 0;
  let shAlignmentCount = 0;
  let impSensoryCount = 0;
  let impReportDocCount = 0;

  for (const monthName of VALID_MONTHS) {
    const incomingRaw = rawMonths[monthName];
    const sanitized = sanitizeIncomingMonthData(incomingRaw);
    const existingMonth = existingKpiDoc?.months?.[monthName];

    const finalBehavior: BehaviorScores = preserveBehavior
      ? existingMonth?.behavior
        ? sanitizeBehaviorScores(existingMonth.behavior)
        : { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 }
      : sanitized.behavior || { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 };

    const finalMonth: MonthData = {
      kaizenEntries: sanitized.kaizenEntries,
      slaEntries: sanitized.slaEntries,
      docScore: sanitized.docScore,
      behavior: finalBehavior,
      costTrials: sanitized.costTrials,
      ...(sanitized.sectionHead ? { sectionHead: sanitized.sectionHead } : {}),
      ...(sanitized.impStaff ? { impStaff: sanitized.impStaff } : {}),
    };

    sanitizedMonths[monthName] = finalMonth;
    monthsUpdated += 1;
    kaizenCount += finalMonth.kaizenEntries.length;
    slaCount += finalMonth.slaEntries.length;
    (finalMonth.costTrials || []).forEach((ct) => {
      (ct.materials || []).forEach((m) => {
        costTrialTotal += Number(m.totalPrice || 0);
      });
    });
    if (finalMonth.sectionHead) {
      shProjectCostCount += (finalMonth.sectionHead.projectCostItems || []).length;
      shReportingSkillCount += (finalMonth.sectionHead.reportingSkillEntries || []).length;
      shAlignmentCount += (finalMonth.sectionHead.alignmentEntries || []).length;
    }
    if (finalMonth.impStaff) {
      impSensoryCount += (finalMonth.impStaff.sensoryEntries || []).length;
      impReportDocCount += (finalMonth.impStaff.reportAccuracyEntries || []).length;
    }
  }

  const nowIso = new Date().toISOString();
  const rev = `${nowIso}_${Math.random().toString(36).slice(2, 8)}`;

  // Attach isolated snapshot ONLY in `kpi-snapshot` mode; strip snapshot in `kpi-only` and `sync-selected` modes
  const nextMonths =
    projectSyncMode === 'kpi-snapshot'
      ? attachKPISnapshotToMonths(sanitizedMonths, validatedProjects, {
          sourceFileName: sanitizeBoundedText(params.sourceFileName, 200) || undefined,
          importedAt: nowIso,
          importScope,
        })
      : stripKPISnapshotFromMonths(sanitizedMonths);

  const nextDoc: EmployeeYearKPIDoc = {
    id: docId,
    picKey: cleanPic,
    year: cleanYear,
    section,
    months: nextMonths,
    updatedAt: nowIso,
  };

  const batchStmts: D1PreparedStatement[] = [];
  if (projectSyncMode === 'sync-selected') {
    for (const staleId of syncResult.removedStaleIds) {
      batchStmts.push(db.prepare(`DELETE FROM projects WHERE id = ?`).bind(staleId));
    }
    for (const proj of syncResult.upsertedProjects) {
      batchStmts.push(buildProjectUpsertStatement(db, proj, user.id, nowIso));
    }
  }
  batchStmts.push(
    db
      .prepare(
        `INSERT INTO kpi_yearly (id, pic_key, year, section, months_json, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           section = excluded.section,
           months_json = excluded.months_json,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .bind(docId, cleanPic, cleanYear, section, JSON.stringify(nextMonths), user.id, nowIso)
  );
  const yearStmt = buildEnsureYearStatement(db, cleanYear, nowIso);
  if (yearStmt) batchStmts.push(yearStmt);
  batchStmts.push(
    ...buildRevisionUpsertStatements(db, rev, nowIso, {
      domain: projectSyncMode === 'sync-selected' ? 'all' : 'kpis',
      year: cleanYear,
      alsoYears: true,
    })
  );

  await runChunkedBatch(db, batchStmts);

  const summary: IPPImportResultSummary = {
    picKey: cleanPic,
    year: cleanYear,
    section,
    importScope,
    projectSyncMode,
    projectsAdded: syncResult.addedCount,
    projectsUpdated: syncResult.updatedCount,
    projectsExcludedLegacy: syncResult.excludedLegacyCount,
    projectsRemovedStale: syncResult.removedStaleIds.length,
    snapshotProjectCount: projectSyncMode === 'kpi-snapshot' ? validatedProjects.length : 0,
    totalImportedProjects: validatedProjects.length,
    monthsUpdated,
    kaizenCount,
    slaCount,
    costTrialTotal: Math.round(costTrialTotal),
    behaviorPreserved: preserveBehavior,
    ...(isSectionHeadImport
      ? { shProjectCostCount, shReportingSkillCount, shAlignmentCount }
      : {}),
    ...(isImpStaffImport ? { impSensoryCount, impReportDocCount } : {}),
  };

  await recordActivityLog(db, {
    actionType: isSectionHeadImport
      ? 'ipp_sh_import'
      : isImpStaffImport
        ? 'ipp_imp_import'
        : 'ipp_import',
    actor: user,
    year: cleanYear,
    section,
    summary: {
      picKey: cleanPic,
      sourceFileName: sanitizeBoundedText(params.sourceFileName, 200),
      ...summary,
    },
  });

  return {
    ok: true,
    status: 200,
    data: {
      summary,
      doc: nextDoc,
      revision: rev,
    },
  };
}

export async function getWorkspaceYearsMetadata(
  db: D1Database,
  params: {
    bearerToken: string | null;
    light?: boolean;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ metadata: YearsMetadataDoc }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  // Lightweight mode: read ONLY app_years (2-5 rows) + backupHistory (1 row);
  // fall back to scanning projects/kpi_yearly only if app_years is empty.
  const useLightMode = Boolean(params.light) || !hasAllSectionAccess(auth.data.role);
  if (useLightMode) {
    const [yearRowsRes, backupHistory] = await Promise.all([
      db.prepare(`SELECT year, is_custom FROM app_years`).all<{ year: string; is_custom: number }>(),
      loadBackupHistoryFromMeta(db),
    ]);

    const yearRows = yearRowsRes.results || [];
    const customYears = yearRows
      .filter((r) => Number(r.is_custom) === 1 && /^\d{4}$/.test(r.year))
      .map((r) => r.year)
      .sort();

    const yearSet = new Set<string>();
    const knownYears = getKnownYearsSet(db);
    for (const r of yearRows) {
      if (/^\d{4}$/.test(r.year)) {
        yearSet.add(r.year);
        knownYears.add(r.year);
      }
    }

    if (yearSet.size === 0) {
      const [projYearsRes, kpiYearsRes] = await Promise.all([
        db.prepare(`SELECT DISTINCT year FROM projects`).all<{ year: string }>(),
        db.prepare(`SELECT DISTINCT year FROM kpi_yearly`).all<{ year: string }>(),
      ]);
      for (const r of projYearsRes.results || []) {
        if (/^\d{4}$/.test(r.year)) yearSet.add(r.year);
      }
      for (const r of kpiYearsRes.results || []) {
        if (/^\d{4}$/.test(r.year)) yearSet.add(r.year);
      }
      if (yearSet.size > 0) {
        const nowIso = new Date().toISOString();
        await runChunkedBatch(
          db,
          Array.from(yearSet).map((yr) => {
            knownYears.add(yr);
            return db
              .prepare(`INSERT OR IGNORE INTO app_years (year, is_custom, created_at) VALUES (?, 0, ?)`)
              .bind(yr, nowIso);
          })
        );
      }
    }

    if (yearSet.size === 0) {
      yearSet.add(String(new Date().getFullYear()));
    }
    const years = Array.from(yearSet).sort();

    return {
      ok: true,
      status: 200,
      data: {
        metadata: {
          years,
          customYears,
          backupHistory,
          storageEngine: 'cloudflare-d1',
          storageLimitBytes: CLOUDFLARE_D1_FREE_LIMIT_BYTES,
          updatedAt: new Date().toISOString(),
        },
      },
    };
  }

  // Full stats mode (Manager/Admin in YearDataModal): aggregate BOTH projects & kpi_yearly in SQL
  // to avoid transferring and JSON.parsing large months_json blobs inside Cloudflare Workers.
  const kpiAggByYear = new Map<string, { docCount: number; rawBytes: number }>();
  const kpiEntriesByYear = new Map<string, number>();

  const loadKpiYearlyAgg = async () => {
    try {
      const aggRes = await db
        .prepare(
          `SELECT
             k.year AS year,
             COUNT(*) AS doc_count,
             COALESCE(SUM(LENGTH(CAST(k.months_json AS BLOB))), 0) AS raw_bytes,
             COALESCE(SUM(
               CASE WHEN json_valid(k.months_json) AND json_type(k.months_json) = 'object'
                    THEN (SELECT COUNT(*) FROM json_each(k.months_json))
                    ELSE 0 END
             ), 0) AS entry_count
           FROM kpi_yearly k
           GROUP BY k.year`
        )
        .all<{ year: string; doc_count: number; raw_bytes: number; entry_count: number }>();
      for (const row of aggRes.results || []) {
        if (!/^\d{4}$/.test(row.year)) continue;
        kpiAggByYear.set(row.year, {
          docCount: Number(row.doc_count) || 0,
          rawBytes: Number(row.raw_bytes) || 0,
        });
        kpiEntriesByYear.set(row.year, Number(row.entry_count) || 0);
      }
    } catch {
      // Safe fallback for SQLite runtimes without JSON1 extension
      const kpiMonthsRes = await db
        .prepare(`SELECT year, months_json FROM kpi_yearly`)
        .all<{ year: string; months_json: string }>();
      const encoder = new TextEncoder();
      for (const row of kpiMonthsRes.results || []) {
        if (!/^\d{4}$/.test(row.year)) continue;
        const prevAgg = kpiAggByYear.get(row.year) || { docCount: 0, rawBytes: 0 };
        const byteLen = encoder.encode(row.months_json || '').byteLength;
        kpiAggByYear.set(row.year, {
          docCount: prevAgg.docCount + 1,
          rawBytes: prevAgg.rawBytes + byteLen,
        });
        try {
          const parsed = JSON.parse(row.months_json) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            const monthCount = Object.keys(parsed).length;
            kpiEntriesByYear.set(row.year, (kpiEntriesByYear.get(row.year) || 0) + monthCount);
          }
        } catch {
          // ignore malformed json
        }
      }
    }
  };

  const [projAggRes, , yearRowsRes, backupHistory] = await Promise.all([
    db
      .prepare(
        `SELECT year, COUNT(*) AS project_count, COALESCE(SUM(LENGTH(CAST(data_json AS BLOB))), 0) AS raw_bytes
         FROM projects
         GROUP BY year`
      )
      .all<{ year: string; project_count: number; raw_bytes: number }>(),
    loadKpiYearlyAgg(),
    db.prepare(`SELECT year, is_custom, created_at FROM app_years`).all<YearDbRow>(),
    loadBackupHistoryFromMeta(db),
  ]);

  const customYears = (yearRowsRes.results || [])
    .filter((r) => Number(r.is_custom) === 1 && /^\d{4}$/.test(r.year))
    .map((r) => r.year)
    .sort();

  const projAggByYear = new Map<string, { count: number; rawBytes: number }>();
  for (const row of projAggRes.results || []) {
    if (!/^\d{4}$/.test(row.year)) continue;
    projAggByYear.set(row.year, {
      count: Number(row.project_count) || 0,
      rawBytes: Number(row.raw_bytes) || 0,
    });
  }

  const yearSet = new Set<string>(customYears);
  for (const yr of projAggByYear.keys()) yearSet.add(yr);
  for (const yr of kpiAggByYear.keys()) yearSet.add(yr);
  if (yearSet.size === 0) {
    yearSet.add(String(new Date().getFullYear()));
  }
  const years = Array.from(yearSet).sort();

  const yearStats: Record<string, YearStatSummary> = {};
  let totalEstimatedD1Bytes = 0;
  for (const yr of years) {
    const projAgg = projAggByYear.get(yr) || { count: 0, rawBytes: 0 };
    const kpiAgg = kpiAggByYear.get(yr) || { docCount: 0, rawBytes: 0 };
    const kpiEntryCount = kpiEntriesByYear.get(yr) || 0;
    const rawBytes = projAgg.rawBytes + kpiAgg.rawBytes;
    const estimatedD1Bytes = Math.round(rawBytes * CLOUDFLARE_D1_OVERHEAD_MULTIPLIER);
    totalEstimatedD1Bytes += estimatedD1Bytes;
    yearStats[yr] = {
      projectCount: projAgg.count,
      kpiDocCount: kpiAgg.docCount,
      kpiEntryCount,
      rawBytes,
      estimatedD1Bytes,
      estimatedFirestoreBytes: estimatedD1Bytes,
    };
  }

  // Read real SQLite/D1 database size when PRAGMA page_count & page_size are permitted
  let databaseBytes: number | undefined;
  try {
    const [pageCountRow, pageSizeRow] = await Promise.all([
      db.prepare(`PRAGMA page_count`).first<{ page_count?: number }>(),
      db.prepare(`PRAGMA page_size`).first<{ page_size?: number }>(),
    ]);
    const pages = Number(pageCountRow?.page_count ?? 0);
    const pageSize = Number(pageSizeRow?.page_size ?? 0);
    if (Number.isFinite(pages) && Number.isFinite(pageSize) && pages > 0 && pageSize > 0) {
      databaseBytes = pages * pageSize;
    }
  } catch {
    // Fallback cleanly to estimatedD1Bytes if D1 runtime restricts PRAGMA queries
    databaseBytes = totalEstimatedD1Bytes;
  }

  return {
    ok: true,
    status: 200,
    data: {
      metadata: {
        years,
        customYears,
        yearStats,
        backupHistory,
        storageEngine: 'cloudflare-d1',
        ...(databaseBytes !== undefined ? { databaseBytes } : {}),
        storageLimitBytes: CLOUDFLARE_D1_FREE_LIMIT_BYTES,
        updatedAt: new Date().toISOString(),
      },
    },
  };
}

export async function recordWorkspaceBackupHistory(
  db: D1Database,
  params: {
    bearerToken: string | null;
    year: unknown;
    availableYears?: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ backupHistory: Record<string, string>; revision: string }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const cleanYear = typeof params.year === 'string' ? params.year.trim() : '';
  if (cleanYear !== 'All' && !/^\d{4}$/.test(cleanYear)) {
    return { ok: false, status: 400, error: 'Tahun backup tidak valid.' };
  }

  const nowIso = new Date().toISOString();
  const current = await loadBackupHistoryFromMeta(db);
  const next: Record<string, string> = { ...current, [cleanYear]: nowIso };
  if (cleanYear === 'All' && Array.isArray(params.availableYears)) {
    for (const yr of params.availableYears) {
      if (typeof yr === 'string' && /^\d{4}$/.test(yr.trim())) {
        next[yr.trim()] = nowIso;
      }
    }
  }
  await saveBackupHistoryToMeta(db, next, nowIso);
  const revision = await bumpWorkspaceRevision(db, nowIso, { domain: 'years' });
  return { ok: true, status: 200, data: { backupHistory: next, revision } };
}

export async function addWorkspaceCustomYear(
  db: D1Database,
  params: {
    bearerToken: string | null;
    year: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ customYears: string[]; revision: string }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  if (!getUserPermissions(auth.data).canManageYears) {
    return {
      ok: false,
      status: 403,
      error: 'Hanya Manager R&D atau Admin R&D yang dapat mengelola tahun operasional.',
    };
  }

  const cleanYear = typeof params.year === 'string' ? params.year.trim() : '';
  if (!/^\d{4}$/.test(cleanYear)) {
    return { ok: false, status: 400, error: 'Format tahun harus 4 digit angka (mis. 2027).' };
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO app_years (year, is_custom, created_at) VALUES (?, 1, ?)
       ON CONFLICT(year) DO UPDATE SET is_custom = 1`
    )
    .bind(cleanYear, nowIso)
    .run();

  const rows = await db
    .prepare(`SELECT year FROM app_years WHERE is_custom = 1 ORDER BY year ASC`)
    .all<{ year: string }>();

  getKnownYearsSet(db).add(cleanYear);
  const revision = await bumpWorkspaceRevision(db, nowIso, { domain: 'years' });
  return {
    ok: true,
    status: 200,
    data: { customYears: (rows.results || []).map((r) => r.year), revision },
  };
}

export async function deleteWorkspaceYear(
  db: D1Database,
  params: {
    bearerToken: string | null;
    year: string;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ removedProjects: number; removedKPIEntries: number; revision: string }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  if (!getUserPermissions(auth.data).canManageYears) {
    return {
      ok: false,
      status: 403,
      error: 'Hanya Manager R&D atau Admin R&D yang dapat menghapus data tahun operasional.',
    };
  }

  const cleanYear = params.year.trim();
  if (!/^\d{4}$/.test(cleanYear)) {
    return { ok: false, status: 400, error: 'Format tahun tidak valid.' };
  }

  const [projCountRow, yearKpiDocs] = await Promise.all([
    db
      .prepare(`SELECT COUNT(*) AS count FROM projects WHERE year = ?`)
      .bind(cleanYear)
      .first<{ count: number }>(),
    fetchAllKpiDocsFromDb(db, { year: cleanYear }),
  ]);
  const removedProjects = Number(projCountRow?.count ?? 0);
  const removedKPIEntries = countKPIEntriesForYear(kpiDocsToRecord(yearKpiDocs), cleanYear);

  await runChunkedBatch(db, [
    db.prepare(`DELETE FROM projects WHERE year = ?`).bind(cleanYear),
    db.prepare(`DELETE FROM kpi_yearly WHERE year = ?`).bind(cleanYear),
    db.prepare(`DELETE FROM app_years WHERE year = ?`).bind(cleanYear),
  ]);

  const currentBackupHistory = await loadBackupHistoryFromMeta(db);
  if (cleanYear in currentBackupHistory) {
    delete currentBackupHistory[cleanYear];
    await saveBackupHistoryToMeta(db, currentBackupHistory);
  }

  await recordActivityLog(db, {
    actionType: 'delete_year',
    actor: auth.data,
    year: cleanYear,
    summary: {
      removedProjects,
      removedKPIEntries,
    },
  });

  getKnownYearsSet(db).delete(cleanYear);
  const revision = await bumpWorkspaceRevision(db, new Date().toISOString(), {
    domain: 'all',
    year: cleanYear,
  });
  return {
    ok: true,
    status: 200,
    data: {
      removedProjects,
      removedKPIEntries,
      revision,
    },
  };
}

export async function importWorkspaceProjects(
  db: D1Database,
  params: {
    bearerToken: string | null;
    projects: unknown;
    mode: unknown;
    section: unknown;
    year: unknown;
    linkToExistingMap?: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<
  AuthActionResult<{
    added: number;
    updated: number;
    total: number;
    removedGhostCount: number;
    revision: string;
  }>
> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const user = auth.data;
  if (user.role === 'PIC / Staff') {
    return {
      ok: false,
      status: 403,
      error: 'Hanya Manager R&D, Admin R&D, atau Section Head yang dapat melakukan import Excel.',
    };
  }

  const section = typeof params.section === 'string' ? (params.section as WorkSection) : null;
  const year = typeof params.year === 'string' ? params.year.trim() : '';
  const mode: ExcelImportMode = params.mode === 'replace' ? 'replace' : 'merge';

  if (!section || !VALID_WORK_SECTIONS.has(section) || !/^\d{4}$/.test(year)) {
    return { ok: false, status: 400, error: 'Section atau tahun target import tidak valid.' };
  }

  if (user.role === 'Section Head' && user.section !== section) {
    return {
      ok: false,
      status: 403,
      error: `Section Head hanya dapat mengimpor data untuk section ${user.section}.`,
    };
  }

  if (mode === 'replace' && user.role !== 'Manager R&D' && user.role !== 'Admin R&D') {
    return {
      ok: false,
      status: 403,
      error:
        'Mode "Ganti Semua Project (Reset)" hanya dapat digunakan oleh Manager R&D atau Admin R&D.',
    };
  }

  if (!Array.isArray(params.projects) || params.projects.length === 0 || params.projects.length > 2000) {
    return { ok: false, status: 400, error: 'Daftar proyek import kosong atau melebihi batas (2000).' };
  }

  const importedProjects: Project[] = [];
  for (let i = 0; i < params.projects.length; i++) {
    const item = params.projects[i];
    const validated = validateProjectPayloadWithReason(item);
    if ('reason' in validated) {
      const codeHint =
        item && typeof item === 'object' && typeof (item as Partial<Project>).kodeProject === 'string'
          ? ` (${(item as Partial<Project>).kodeProject})`
          : '';
      return {
        ok: false,
        status: 400,
        error: `Baris proyek #${i + 1}${codeHint} tidak valid: ${validated.reason}`,
      };
    }
    importedProjects.push({ ...validated.project, section });
  }

  // Sanitize optional linkToExistingMap (incomingId -> existingHubId)
  const cleanLinkMap: Record<string, string> = {};
  if (
    params.linkToExistingMap &&
    typeof params.linkToExistingMap === 'object' &&
    !Array.isArray(params.linkToExistingMap)
  ) {
    const entries = Object.entries(params.linkToExistingMap as Record<string, unknown>).slice(0, 2000);
    for (const [k, v] of entries) {
      if (typeof k === 'string' && typeof v === 'string') {
        const ck = k.trim();
        const cv = v.trim();
        if (ck && cv && ck.length <= 128 && cv.length <= 128) {
          cleanLinkMap[ck] = cv;
        }
      }
    }
  }

  // Load target section across adjacent years (+-1) so carry-over/extended projects (e.g. 2026 -> 2027)
  // update in-place instead of duplicating or colliding on ID.
  const yearNum = /^\d{4}$/.test(year) ? parseInt(year, 10) : null;
  const sectionProjects = await fetchAllProjectsFromDb(db, undefined, section);
  const existingProjects = sectionProjects.filter((p) => {
    if (yearNum === null) return true;
    const pYrStr = p.year || (p.targetPenyelesaian ? p.targetPenyelesaian.slice(0, 4) : '');
    const pYr = /^\d{4}$/.test(pYrStr) ? parseInt(pYrStr, 10) : null;
    if (pYr === null) return true;
    return Math.abs(pYr - yearNum) <= 1;
  });

  const result = applyExcelImport(existingProjects, importedProjects, {
    mode,
    section,
    year,
    linkToExistingMap: cleanLinkMap,
  });
  const nowIso = new Date().toISOString();

  if (mode === 'replace') {
    await db
      .prepare(`DELETE FROM projects WHERE section = ? AND year = ?`)
      .bind(section, year)
      .run();
  }

  const nextNormalized = result.projects.map((p) => normalizeProject(p));
  const existingSerializedById = new Map<string, string>();
  for (const prev of existingProjects) {
    existingSerializedById.set(prev.id, JSON.stringify(prev));
  }

  const affectedProjects =
    mode === 'replace'
      ? nextNormalized.filter((p) => {
          const prevJson = existingSerializedById.get(p.id);
          // Re-insert everything in target year (just deleted above) + any newly inserted/modified cross-year carry-over rows
          if (p.section === section && (p.year || year) === year) return true;
          return prevJson === undefined || prevJson !== JSON.stringify(p);
        })
      : nextNormalized.filter((p) => {
          const prevJson = existingSerializedById.get(p.id);
          return prevJson === undefined || prevJson !== JSON.stringify(p);
        });

  const statementsToRun: D1PreparedStatement[] = [];
  if (mode !== 'replace' && Array.isArray(result.removedGhostIds) && result.removedGhostIds.length > 0) {
    for (const ghostId of result.removedGhostIds) {
      statementsToRun.push(db.prepare(`DELETE FROM projects WHERE id = ?`).bind(ghostId));
    }
  }
  for (const proj of affectedProjects) {
    statementsToRun.push(buildProjectUpsertStatement(db, proj, user.id, nowIso));
  }

  await runChunkedBatch(db, statementsToRun);

  const yearsToRegister = new Set<string>([year]);
  const prevYearById = new Map<string, string>();
  for (const prev of existingProjects) {
    const py = prev.year || (prev.targetPenyelesaian ? prev.targetPenyelesaian.slice(0, 4) : '');
    if (/^\d{4}$/.test(py)) prevYearById.set(prev.id, py);
  }
  const yearsToBump = new Set<string>([year]);
  for (const proj of affectedProjects) {
    const py = proj.year || (proj.targetPenyelesaian ? proj.targetPenyelesaian.slice(0, 4) : '');
    if (/^\d{4}$/.test(py)) {
      yearsToRegister.add(py);
      yearsToBump.add(py);
    }
    const prevYr = prevYearById.get(proj.id);
    if (prevYr && /^\d{4}$/.test(prevYr)) {
      yearsToBump.add(prevYr);
    }
  }
  if (mode !== 'replace' && Array.isArray(result.removedGhostIds)) {
    for (const ghostId of result.removedGhostIds) {
      const ghostYr = prevYearById.get(ghostId);
      if (ghostYr && /^\d{4}$/.test(ghostYr)) {
        yearsToBump.add(ghostYr);
      }
    }
  }

  const postImportStmts: D1PreparedStatement[] = [];
  for (const yr of yearsToRegister) {
    postImportStmts.push(
      db
        .prepare(`INSERT OR IGNORE INTO app_years (year, is_custom, created_at) VALUES (?, 0, ?)`)
        .bind(yr, nowIso)
    );
  }

  const revision = `${nowIso}_${Math.random().toString(36).slice(2, 8)}`;
  const revKeys = new Set<string>([WORKSPACE_REV_META_KEY, YEARS_REV_META_KEY]);
  for (const yr of yearsToBump) {
    if (/^\d{4}$/.test(yr)) {
      revKeys.add(`projects_rev:${yr}`);
    }
  }
  for (const revKey of revKeys) {
    postImportStmts.push(
      db
        .prepare(
          `INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
        )
        .bind(revKey, revision, nowIso)
    );
  }
  await runChunkedBatch(db, postImportStmts);

  await recordActivityLog(db, {
    actionType: 'excel_import',
    actor: user,
    year,
    section,
    summary: {
      mode,
      added: result.added,
      updated: result.updated,
      removedGhostCount: result.removedGhostIds.length,
      linkedDuplicates: Object.keys(cleanLinkMap).length,
      total: importedProjects.length,
    },
  });
  return {
    ok: true,
    status: 200,
    data: {
      added: result.added,
      updated: result.updated,
      total: importedProjects.length,
      removedGhostCount: result.removedGhostIds.length,
      revision,
    },
  };
}

export async function restoreWorkspaceYearlyBackup(
  db: D1Database,
  params: {
    bearerToken: string | null;
    payload: unknown;
    mode: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<
  AuthActionResult<{
    projects: Project[];
    manualKPIs: Record<string, EmployeeSupportData>;
    revision: string;
  }>
> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  if (!getUserPermissions(auth.data).canManageYears) {
    return {
      ok: false,
      status: 403,
      error: 'Hanya Manager R&D atau Admin R&D yang dapat memulihkan (restore) backup tahunan.',
    };
  }

  if (!params.payload || typeof params.payload !== 'object' || Array.isArray(params.payload)) {
    return { ok: false, status: 400, error: 'Format file backup JSON tidak valid.' };
  }

  const payload = params.payload as YearlyBackupPayload;
  if (!Array.isArray(payload.projects) || !payload.manualKPIs || typeof payload.manualKPIs !== 'object') {
    return { ok: false, status: 400, error: 'Struktur backup tidak memiliki data proyek/KPI yang valid.' };
  }

  const mode: RestoreMode = params.mode === 'replace' ? 'replace' : 'merge';
  const targetYear =
    payload.year !== 'All' && /^\d{4}$/.test(String(payload.year || '').trim())
      ? String(payload.year).trim()
      : undefined;

  // Scope reads strictly to targetYear when restoring a single year (zero reads/writes on untouched years)
  const [currentProjects, currentKpiDocs, teamUsers] = await Promise.all([
    fetchAllProjectsFromDb(db, targetYear),
    fetchAllKpiDocsFromDb(db, targetYear ? { year: targetYear } : {}),
    loadAllUsersFromDb(db),
  ]);

  const next = applyYearlyBackup(currentProjects, kpiDocsToRecord(currentKpiDocs), payload, mode);
  const nowIso = new Date().toISOString();

  // Replace affected year rows cleanly if replace mode
  if (mode === 'replace' && targetYear) {
    await runChunkedBatch(db, [
      db.prepare(`DELETE FROM projects WHERE year = ?`).bind(targetYear),
      db.prepare(`DELETE FROM kpi_yearly WHERE year = ?`).bind(targetYear),
    ]);
  } else if (mode === 'replace' && payload.year === 'All') {
    await runChunkedBatch(db, [
      db.prepare(`DELETE FROM projects`),
      db.prepare(`DELETE FROM kpi_yearly`),
    ]);
  }

  const prevProjectJsonById = new Map<string, string>();
  if (mode === 'merge') {
    for (const prev of currentProjects) {
      prevProjectJsonById.set(prev.id, JSON.stringify(prev));
    }
  }

  const projectsToUpsert =
    mode === 'replace'
      ? next.projects.map((p) => normalizeProject(p))
      : next.projects
          .map((p) => normalizeProject(p))
          .filter((p) => prevProjectJsonById.get(p.id) !== JSON.stringify(p));

  const projectStmts = projectsToUpsert.map((p) =>
    buildProjectUpsertStatement(db, p, auth.data!.id, nowIso, true)
  );
  await runChunkedBatch(db, projectStmts);

  // Convert next.manualKPIs into kpi_yearly rows (diff against existing in merge mode)
  const prevKpiJsonById = new Map<string, string>();
  if (mode === 'merge') {
    for (const doc of currentKpiDocs) {
      prevKpiJsonById.set(doc.id, JSON.stringify(doc.months));
    }
  }

  const kpiDocsMap: Record<string, EmployeeYearKPIDoc> = {};
  for (const [rawEmp, empData] of Object.entries(next.manualKPIs || {})) {
    const picKey = rawEmp.trim().toUpperCase();
    if (!picKey || !empData || typeof empData !== 'object') continue;
    const matchedUser = getUserByPicKey(picKey, teamUsers);
    for (const [monthKey, monthData] of Object.entries(empData)) {
      const m = monthKey.match(/^(\d{4})-([A-Za-z]+)$/);
      if (!m || !monthData || typeof monthData !== 'object') continue;
      const [, yr, month] = m;
      if (targetYear && yr !== targetYear) continue;
      const docId = `${picKey}__${yr}`;
      if (!kpiDocsMap[docId]) {
        kpiDocsMap[docId] = {
          id: docId,
          picKey,
          year: yr,
          section: matchedUser?.section || 'MTPP',
          months: {},
          updatedAt: nowIso,
        };
      }
      kpiDocsMap[docId].months[month] = monthData;
    }
  }

  const kpiStmts = Object.values(kpiDocsMap)
    .filter((doc) => mode === 'replace' || prevKpiJsonById.get(doc.id) !== JSON.stringify(doc.months))
    .map((doc) =>
      db
        .prepare(
          `INSERT INTO kpi_yearly (id, pic_key, year, section, months_json, updated_by, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             section = excluded.section,
             months_json = excluded.months_json,
             updated_by = excluded.updated_by,
             updated_at = excluded.updated_at`
        )
        .bind(
          doc.id,
          doc.picKey,
          doc.year,
          doc.section || 'MTPP',
          JSON.stringify(doc.months),
          auth.data!.id,
          nowIso
        )
    );
  await runChunkedBatch(db, kpiStmts);

  if (payload.year !== 'All' && /^\d{4}$/.test(payload.year)) {
    await db
      .prepare(`INSERT OR IGNORE INTO app_years (year, is_custom, created_at) VALUES (?, 1, ?)`)
      .bind(payload.year, nowIso)
      .run();
  }

  await recordActivityLog(db, {
    actionType: 'backup_restore',
    actor: auth.data,
    year: payload.year,
    summary: {
      mode,
      restoredProjects: payload.projects.length,
    },
  });

  const revision = await bumpWorkspaceRevision(db, nowIso, {
    domain: 'all',
    year: targetYear,
  });
  return {
    ok: true,
    status: 200,
    data: {
      projects: filterProjectsByYear(next.projects, 'All'),
      manualKPIs: next.manualKPIs,
      revision,
    },
  };
}

export async function handoverWorkspaceActiveProjects(
  db: D1Database,
  params: {
    bearerToken: string | null;
    fromPicKey: unknown;
    toPicKey: unknown;
    reason?: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<HandoverResult & { revision?: string }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  if (!getUserPermissions(auth.data).canManageTeam) {
    return {
      ok: false,
      status: 403,
      error: 'Hanya Manager R&D yang dapat melakukan handover proyek antar PIC.',
    };
  }

  const fromPic = typeof params.fromPicKey === 'string' ? params.fromPicKey.trim().toUpperCase() : '';
  const toPic = typeof params.toPicKey === 'string' ? params.toPicKey.trim().toUpperCase() : '';
  const reason = typeof params.reason === 'string' ? params.reason.trim().slice(0, 300) : undefined;

  if (!fromPic || !toPic || fromPic === toPic) {
    return { ok: false, status: 400, error: 'PIC asal dan PIC tujuan handover tidak valid.' };
  }

  // Query ONLY projects associated with fromPic instead of scanning all projects across all years
  const candidateProjects = await fetchProjectsMatchingPicFromDb(db, fromPic);
  const result = applyProjectHandover(candidateProjects, fromPic, toPic, reason);
  const nowIso = new Date().toISOString();
  let revision: string | undefined;

  if (result.updatedCount > 0) {
    const prevById = new Map(candidateProjects.map((p) => [p.id, p]));
    const changed = result.updatedProjects.filter((p) => {
      const prev = prevById.get(p.id);
      return !prev || prev.pic !== p.pic || prev.notes !== p.notes;
    });
    await runChunkedBatch(
      db,
      changed.map((p) => buildProjectUpsertStatement(db, p, auth.data!.id, nowIso))
    );

    await recordActivityLog(db, {
      actionType: 'project_handover',
      actor: auth.data,
      summary: {
        fromPicKey: fromPic,
        toPicKey: toPic,
        updatedCount: result.updatedCount,
        skippedClosedCount: result.skippedClosedCount,
      },
    });
    revision = await bumpWorkspaceRevision(db, nowIso, { domain: 'projects' });
  }

  return { ok: true, status: 200, data: { ...result, ...(revision ? { revision } : {}) } };
}

export async function listWorkspaceActivityLogs(
  db: D1Database,
  params: {
    bearerToken: string | null;
    limit?: number;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ logs: ActivityLogEntry[] }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  if (!hasAllSectionAccess(auth.data.role)) {
    return {
      ok: false,
      status: 403,
      error: 'Hanya Manager R&D atau Admin R&D yang dapat melihat log aktivitas.',
    };
  }

  const safeLimit = Math.min(100, Math.max(1, Math.floor(params.limit || 30)));
  const res = await db
    .prepare(`SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT ?`)
    .bind(safeLimit)
    .all<ActivityDbRow>();

  const logs: ActivityLogEntry[] = (res.results || []).map((row) => {
    let summary: Record<string, unknown> = {};
    try {
      summary = JSON.parse(row.summary_json) as Record<string, unknown>;
    } catch {
      summary = {};
    }
    return {
      id: row.id,
      actionType: row.action_type,
      actorUserId: row.actor_user_id,
      actorName: row.actor_name,
      ...(row.year ? { year: row.year } : {}),
      ...(row.section ? { section: row.section } : {}),
      summary,
      createdAt: row.created_at,
    };
  });

  return { ok: true, status: 200, data: { logs } };
}

export interface AdminSystemStatusData {
  ok: boolean;
  engine: 'cloudflare-d1';
  dbLatencyMs: number;
  databaseBytes: number;
  storageLimitBytes: number;
  totalProjects: number;
  totalKpiDocs: number;
  activeUsers: number;
  inactiveUsers: number;
  defaultPasswordConfigured: boolean;
  waReminderAck: {
    weekKey: string;
    sentAt: string;
    sentBy: string;
    note?: string;
  } | null;
  checkedAt: string;
}

export async function getAdminSystemStatus(
  db: D1Database,
  params: {
    bearerToken: string | null;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ status: AdminSystemStatusData }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  if (!getUserPermissions(auth.data).canManageSystem) {
    return {
      ok: false,
      status: 403,
      error: 'Panel pemantauan sistem khusus untuk Admin R&D.',
    };
  }

  const startedAt = Date.now();
  await db.prepare(`SELECT 1 AS ok`).first<{ ok: number }>();
  const dbLatencyMs = Math.max(1, Date.now() - startedAt);

  const [projCountRow, kpiCountRow, usersRows, ackRow] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS count FROM projects`).first<{ count: number }>(),
    db.prepare(`SELECT COUNT(*) AS count FROM kpi_yearly`).first<{ count: number }>(),
    db
      .prepare(`SELECT status, COUNT(*) AS count FROM users GROUP BY status`)
      .all<{ status: string; count: number }>(),
    db
      .prepare(`SELECT value FROM app_meta WHERE key = 'wa_reminder_ack' LIMIT 1`)
      .first<{ value: string }>(),
  ]);

  let databaseBytes = 0;
  try {
    const [pageCountRow, pageSizeRow] = await Promise.all([
      db.prepare(`PRAGMA page_count`).first<{ page_count?: number }>(),
      db.prepare(`PRAGMA page_size`).first<{ page_size?: number }>(),
    ]);
    const pages = Number(pageCountRow?.page_count ?? 0);
    const pageSize = Number(pageSizeRow?.page_size ?? 4096);
    if (Number.isFinite(pages) && Number.isFinite(pageSize) && pages > 0 && pageSize > 0) {
      databaseBytes = pages * pageSize;
    }
  } catch {
    databaseBytes = 0;
  }

  let activeUsers = 0;
  let inactiveUsers = 0;
  for (const row of usersRows.results || []) {
    if (row.status === 'inactive') {
      inactiveUsers += Number(row.count || 0);
    } else {
      activeUsers += Number(row.count || 0);
    }
  }

  let waReminderAck: AdminSystemStatusData['waReminderAck'] = null;
  if (ackRow?.value) {
    try {
      const parsed = JSON.parse(ackRow.value) as Partial<NonNullable<AdminSystemStatusData['waReminderAck']>>;
      if (parsed && typeof parsed.weekKey === 'string' && typeof parsed.sentAt === 'string') {
        waReminderAck = {
          weekKey: parsed.weekKey,
          sentAt: parsed.sentAt,
          sentBy: typeof parsed.sentBy === 'string' ? parsed.sentBy : 'Admin R&D',
          ...(typeof parsed.note === 'string' && parsed.note.trim() ? { note: parsed.note.trim() } : {}),
        };
      }
    } catch {
      waReminderAck = null;
    }
  }

  return {
    ok: true,
    status: 200,
    data: {
      status: {
        ok: true,
        engine: 'cloudflare-d1',
        dbLatencyMs,
        databaseBytes,
        storageLimitBytes: CLOUDFLARE_D1_FREE_LIMIT_BYTES,
        totalProjects: Number(projCountRow?.count || 0),
        totalKpiDocs: Number(kpiCountRow?.count || 0),
        activeUsers,
        inactiveUsers,
        defaultPasswordConfigured: !isUsingFallbackInitialPassword(params.envDefaultPassword),
        waReminderAck,
        checkedAt: new Date().toISOString(),
      },
    },
  };
}

export async function recordWaReminderAck(
  db: D1Database,
  params: {
    bearerToken: string | null;
    weekKey: unknown;
    note?: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<
  AuthActionResult<{
    waReminderAck: { weekKey: string; sentAt: string; sentBy: string; note?: string };
  }>
> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  if (!getUserPermissions(auth.data).canManageSystem) {
    return {
      ok: false,
      status: 403,
      error: 'Pencatatan pengingat WhatsApp khusus untuk Admin R&D.',
    };
  }

  const weekKey = typeof params.weekKey === 'string' ? params.weekKey.trim() : '';
  if (!/^\d{4}-W\d{2}$/.test(weekKey)) {
    return { ok: false, status: 400, error: 'Format minggu pengingat tidak valid.' };
  }

  const note =
    typeof params.note === 'string' && params.note.trim()
      ? params.note.trim().slice(0, 200)
      : undefined;

  const nowIso = new Date().toISOString();
  const payload = {
    weekKey,
    sentAt: nowIso,
    sentBy: auth.data.fullName,
    ...(note ? { note } : {}),
  };

  await db
    .prepare(
      `INSERT INTO app_meta (key, value, updated_at) VALUES ('wa_reminder_ack', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .bind(JSON.stringify(payload), nowIso)
    .run();

  await recordActivityLog(db, {
    actionType: 'wa_reminder',
    actor: auth.data,
    year: weekKey.slice(0, 4),
    summary: {
      weekKey,
      ...(note ? { note } : {}),
    },
  });

  return { ok: true, status: 200, data: { waReminderAck: payload } };
}
