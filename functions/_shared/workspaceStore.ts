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
import { mockProjects } from '../../src/data';
import {
  EmployeeSupportData,
  EmployeeYearKPIDoc,
  HandoverResult,
  MonthData,
  PicProjectCounts,
  Project,
  RestoreMode,
  Section,
  UserAccount,
  WorkSection,
  YearlyBackupPayload,
  YearsMetadataDoc,
  YearStatSummary,
} from '../../src/types';
import {
  CLOUDFLARE_D1_FREE_LIMIT_BYTES,
  ExcelImportMode,
  applyExcelImport,
  applyYearlyBackup,
  countEmployeeYearKPIDocuments,
  countKPIEntriesForYear,
  deleteYearData,
  estimateYearStorageBytes,
  extractPICs,
  extractYearFromDate,
  filterProjectsByYear,
  getAvailableYears,
  getEffectiveProjectStatus,
  getSupportMonthKey,
  normalizeProject,
  normalizeProjects,
} from '../../src/utils';
import { AuthActionResult, getAuthenticatedUser } from './authStore';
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

const initializedWorkspaceDbs = new WeakSet<D1Database>();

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
  const initialSeed = options.seedProjects !== undefined ? options.seedProjects : mockProjects;

  if ((!countRow || Number(countRow.count) === 0) && initialSeed.length > 0) {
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
  await db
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
    )
    .run();
}

const WORKSPACE_REV_META_KEY = 'workspace_rev';

async function bumpWorkspaceRevision(db: D1Database, nowIso = new Date().toISOString()): Promise<string> {
  const rev = `${nowIso}_${Math.random().toString(36).slice(2, 8)}`;
  await db
    .prepare(
      `INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .bind(WORKSPACE_REV_META_KEY, rev, nowIso)
    .run();
  return rev;
}

export async function getWorkspaceSyncRevision(
  db: D1Database,
  params: {
    bearerToken: string | null;
    envDefaultPassword?: string;
  }
): Promise<AuthActionResult<{ revision: string }>> {
  const session = await getAuthenticatedUser(db, params.bearerToken, params.envDefaultPassword);
  if (!session) {
    return { ok: false, status: 401, error: 'Sesi login tidak valid. Silakan masuk kembali.' };
  }
  try {
    const row = await db
      .prepare(`SELECT value FROM app_meta WHERE key = ? LIMIT 1`)
      .bind(WORKSPACE_REV_META_KEY)
      .first<{ value?: string }>();
    return { ok: true, status: 200, data: { revision: row?.value || '0' } };
  } catch {
    return { ok: true, status: 200, data: { revision: '0' } };
  }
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
  return { ok: true, project: normalizeProject(candidate as Project) };
}

function validateProjectPayload(raw: unknown): Project | null {
  const res = validateProjectPayloadWithReason(raw);
  return res.ok ? res.project : null;
}

async function fetchAllProjectsFromDb(db: D1Database, year?: string): Promise<Project[]> {
  const cleanYear = year && year !== 'All' ? year.trim() : '';
  const result = cleanYear
    ? await db
        .prepare(`SELECT * FROM projects WHERE year = ? ORDER BY updated_at DESC`)
        .bind(cleanYear)
        .all<ProjectDbRow>()
    : await db.prepare(`SELECT * FROM projects ORDER BY updated_at DESC`).all<ProjectDbRow>();

  const projects: Project[] = [];
  for (const row of result.results || []) {
    const parsed = parseProjectRow(row);
    if (parsed) projects.push(parsed);
  }
  return projects;
}

async function fetchAllKpiDocsFromDb(db: D1Database, year?: string): Promise<EmployeeYearKPIDoc[]> {
  const cleanYear = year && year !== 'All' ? year.trim() : '';
  const result = cleanYear
    ? await db
        .prepare(`SELECT * FROM kpi_yearly WHERE year = ?`)
        .bind(cleanYear)
        .all<KpiDbRow>()
    : await db.prepare(`SELECT * FROM kpi_yearly`).all<KpiDbRow>();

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

  const user = auth.data;
  const all = await fetchAllProjectsFromDb(db, params.year);
  const scoped = filterProjectsForUser(all, user);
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

  const cleanCode = params.kodeProject.trim().toUpperCase();
  if (!cleanCode) return { ok: true, status: 200, data: { duplicate: false } };

  const cleanYear = params.year.trim();
  const rows = await db
    .prepare(`SELECT id, kode_project, section, year FROM projects WHERE UPPER(TRIM(kode_project)) = ?`)
    .bind(cleanCode)
    .all<{ id: string; kode_project: string; section: string; year: string }>();

  const duplicate = (rows.results || []).some((row) => {
    if (params.excludeId && row.id === params.excludeId) return false;
    if (params.section !== 'All' && row.section !== params.section) return false;
    if (cleanYear && cleanYear !== 'All' && row.year && row.year !== cleanYear) return false;
    return true;
  });

  return { ok: true, status: 200, data: { duplicate } };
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

  const allProjects = await fetchAllProjectsFromDb(db);
  const visibleProjects = filterProjectsForUser(allProjects, auth.data);

  if (params.picKey) {
    const target = params.picKey.trim().toUpperCase();
    let active = 0;
    let closed = 0;
    if (target && target !== 'TBD') {
      for (const p of visibleProjects) {
        const keys = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
        if (!keys.includes(target)) continue;
        const eff = getEffectiveProjectStatus(p);
        if (eff === 'Completed' || eff === 'Hold/Cancel') closed += 1;
        else active += 1;
      }
    }
    return { ok: true, status: 200, data: { counts: { active, closed } } };
  }

  const counts: Record<string, PicProjectCounts> = {};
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
): Promise<AuthActionResult<{ project: Project }>> {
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
  const saved: Project = { ...project, updatedAt: nowIso };
  await buildProjectUpsertStatement(db, saved, user.id, nowIso).run();

  if (saved.year && /^\d{4}$/.test(saved.year)) {
    await db
      .prepare(`INSERT OR IGNORE INTO app_years (year, is_custom, created_at) VALUES (?, 0, ?)`)
      .bind(saved.year, nowIso)
      .run();
  }

  await bumpWorkspaceRevision(db, nowIso);
  return { ok: true, status: 201, data: { project: saved } };
}

export async function updateWorkspaceProject(
  db: D1Database,
  params: {
    bearerToken: string | null;
    projectId: string;
    project: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ project: Project }>> {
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

  if (existingRow) {
    const existingProject = parseProjectRow(existingRow);
    if (existingProject && !canViewProject(user, existingProject)) {
      return { ok: false, status: 403, error: 'Anda tidak memiliki izin mengubah proyek ini.' };
    }
  }

  if (!canViewProject(user, project)) {
    return {
      ok: false,
      status: 403,
      error: 'Anda tidak memiliki izin memindahkan proyek ke section atau PIC tersebut.',
    };
  }

  const nowIso = new Date().toISOString();
  const saved: Project = { ...project, updatedAt: nowIso };
  await buildProjectUpsertStatement(db, saved, user.id, nowIso).run();

  if (saved.year && /^\d{4}$/.test(saved.year)) {
    await db
      .prepare(`INSERT OR IGNORE INTO app_years (year, is_custom, created_at) VALUES (?, 0, ?)`)
      .bind(saved.year, nowIso)
      .run();
  }

  await bumpWorkspaceRevision(db, nowIso);
  return { ok: true, status: 200, data: { project: saved } };
}

export async function deleteWorkspaceProject(
  db: D1Database,
  params: {
    bearerToken: string | null;
    projectId: string;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ ok: true }>> {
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
      error: 'Hanya Manager R&D atau Section Head yang dapat menghapus proyek.',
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

  await db.prepare(`DELETE FROM projects WHERE id = ?`).bind(cleanId).run();
  await bumpWorkspaceRevision(db);
  return { ok: true, status: 200, data: { ok: true } };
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
  const teamUsers = await loadAllUsersFromDb(db);
  let docs = await fetchAllKpiDocsFromDb(db, params.year);

  // Enforce server-side visibility scope by role
  if (!hasAllSectionAccess(user.role)) {
    const scopedProjects = filterProjectsForUser(
      await fetchAllProjectsFromDb(db, params.year),
      user
    );
    const allowedEmployees = new Set(
      getVisibleKPIEmployees(user, scopedProjects, teamUsers).map((k) => k.trim().toUpperCase())
    );
    docs = docs.filter((doc) => allowedEmployees.has(doc.picKey.trim().toUpperCase()));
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
): Promise<AuthActionResult<{ doc: EmployeeYearKPIDoc }>> {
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

  const teamUsers = await loadAllUsersFromDb(db);
  const targetUser = getUserByPicKey(cleanEmp, teamUsers);

  if (!hasAllSectionAccess(user.role)) {
    if (user.role === 'PIC / Staff') {
      if (cleanEmp !== user.picKey.trim().toUpperCase()) {
        return {
          ok: false,
          status: 403,
          error: 'Anda hanya dapat mengisi data Support & KPI milik Anda sendiri.',
        };
      }
    } else if (user.role === 'Section Head') {
      const scopedProjects = filterProjectsForUser(await fetchAllProjectsFromDb(db, cleanYear), user);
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

  const incomingData = params.data as MonthData;
  // Server-side RBAC guard: PIC / Staff cannot alter behavior evaluation scores
  const sanitizedMonthData: MonthData = perms.canEditBehaviorScore
    ? incomingData
    : {
        ...incomingData,
        behavior: existingMonth?.behavior ?? {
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

  await db
    .prepare(
      `INSERT INTO kpi_yearly (id, pic_key, year, section, months_json, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         section = excluded.section,
         months_json = excluded.months_json,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    )
    .bind(docId, cleanEmp, cleanYear, resolvedSection, JSON.stringify(nextMonths), user.id, nowIso)
    .run();

  await db
    .prepare(`INSERT OR IGNORE INTO app_years (year, is_custom, created_at) VALUES (?, 0, ?)`)
    .bind(cleanYear, nowIso)
    .run();

  await bumpWorkspaceRevision(db, nowIso);
  return { ok: true, status: 200, data: { doc: nextDoc } };
}

export async function getWorkspaceYearsMetadata(
  db: D1Database,
  params: {
    bearerToken: string | null;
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

  const [allProjects, allKpiDocs, yearRowsRes] = await Promise.all([
    fetchAllProjectsFromDb(db),
    fetchAllKpiDocsFromDb(db),
    db.prepare(`SELECT year, is_custom, created_at FROM app_years`).all<YearDbRow>(),
  ]);

  const customYears = (yearRowsRes.results || [])
    .filter((r) => Number(r.is_custom) === 1 && /^\d{4}$/.test(r.year))
    .map((r) => r.year)
    .sort();

  const kpisRecord = kpiDocsToRecord(allKpiDocs);
  const years = getAvailableYears(allProjects, customYears, kpisRecord);

  const yearStats: Record<string, YearStatSummary> = {};
  let totalEstimatedD1Bytes = 0;
  for (const yr of years) {
    const yrProjects = filterProjectsByYear(allProjects, yr);
    const kpiDocCount = countEmployeeYearKPIDocuments(kpisRecord, yr);
    const kpiEntryCount = countKPIEntriesForYear(kpisRecord, yr);
    const { rawBytes, estimatedD1Bytes, estimatedFirestoreBytes } = estimateYearStorageBytes(
      yr,
      yrProjects,
      kpisRecord
    );
    totalEstimatedD1Bytes += estimatedD1Bytes;
    yearStats[yr] = {
      projectCount: yrProjects.length,
      kpiDocCount,
      kpiEntryCount,
      rawBytes,
      estimatedD1Bytes,
      estimatedFirestoreBytes,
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
        storageEngine: 'cloudflare-d1',
        ...(databaseBytes !== undefined ? { databaseBytes } : {}),
        storageLimitBytes: CLOUDFLARE_D1_FREE_LIMIT_BYTES,
        updatedAt: new Date().toISOString(),
      },
    },
  };
}

export async function addWorkspaceCustomYear(
  db: D1Database,
  params: {
    bearerToken: string | null;
    year: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ customYears: string[] }>> {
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
      error: 'Hanya Manager R&D yang dapat mengelola tahun operasional.',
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

  await bumpWorkspaceRevision(db, nowIso);
  return {
    ok: true,
    status: 200,
    data: { customYears: (rows.results || []).map((r) => r.year) },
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
): Promise<AuthActionResult<{ removedProjects: number; removedKPIEntries: number }>> {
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
      error: 'Hanya Manager R&D yang dapat menghapus data tahun operasional.',
    };
  }

  const cleanYear = params.year.trim();
  if (!/^\d{4}$/.test(cleanYear)) {
    return { ok: false, status: 400, error: 'Format tahun tidak valid.' };
  }

  const [allProjects, allKpiDocs] = await Promise.all([
    fetchAllProjectsFromDb(db),
    fetchAllKpiDocsFromDb(db),
  ]);
  const result = deleteYearData(allProjects, kpiDocsToRecord(allKpiDocs), cleanYear);

  await runChunkedBatch(db, [
    db.prepare(`DELETE FROM projects WHERE year = ?`).bind(cleanYear),
    db.prepare(`DELETE FROM kpi_yearly WHERE year = ?`).bind(cleanYear),
    db.prepare(`DELETE FROM app_years WHERE year = ?`).bind(cleanYear),
  ]);

  await recordActivityLog(db, {
    actionType: 'delete_year',
    actor: auth.data,
    year: cleanYear,
    summary: {
      removedProjects: result.removedProjects,
      removedKPIEntries: result.removedKPIEntries,
    },
  });

  await bumpWorkspaceRevision(db);
  return {
    ok: true,
    status: 200,
    data: {
      removedProjects: result.removedProjects,
      removedKPIEntries: result.removedKPIEntries,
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
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<AuthActionResult<{ added: number; updated: number; total: number }>> {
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

  const existingProjects = await fetchAllProjectsFromDb(db);
  const result = applyExcelImport(existingProjects, importedProjects, { mode, section, year });
  const nowIso = new Date().toISOString();

  if (mode === 'replace') {
    await db
      .prepare(`DELETE FROM projects WHERE section = ? AND year = ?`)
      .bind(section, year)
      .run();
  }

  const nextNormalized = result.projects.map((p) => normalizeProject(p));
  const affectedProjects =
    mode === 'replace'
      ? nextNormalized.filter((p) => p.section === section && (p.year || year) === year)
      : nextNormalized.filter((p) => {
          const prev = existingProjects.find((e) => e.id === p.id);
          return !prev || JSON.stringify(prev) !== JSON.stringify(p);
        });

  await runChunkedBatch(
    db,
    affectedProjects.map((proj) => buildProjectUpsertStatement(db, proj, user.id, nowIso))
  );

  await db
    .prepare(`INSERT OR IGNORE INTO app_years (year, is_custom, created_at) VALUES (?, 0, ?)`)
    .bind(year, nowIso)
    .run();

  await recordActivityLog(db, {
    actionType: 'excel_import',
    actor: user,
    year,
    section,
    summary: {
      mode,
      added: result.added,
      updated: result.updated,
      total: importedProjects.length,
    },
  });

  await bumpWorkspaceRevision(db, nowIso);
  return {
    ok: true,
    status: 200,
    data: {
      added: result.added,
      updated: result.updated,
      total: importedProjects.length,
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
): Promise<AuthActionResult<{ projects: Project[]; manualKPIs: Record<string, EmployeeSupportData> }>> {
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
      error: 'Hanya Manager R&D yang dapat memulihkan (restore) backup tahunan.',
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

  const [currentProjects, currentKpiDocs, teamUsers] = await Promise.all([
    fetchAllProjectsFromDb(db),
    fetchAllKpiDocsFromDb(db),
    loadAllUsersFromDb(db),
  ]);

  const next = applyYearlyBackup(currentProjects, kpiDocsToRecord(currentKpiDocs), payload, mode);
  const nowIso = new Date().toISOString();

  // Replace affected year rows cleanly if replace mode
  if (mode === 'replace' && payload.year !== 'All' && /^\d{4}$/.test(payload.year)) {
    await runChunkedBatch(db, [
      db.prepare(`DELETE FROM projects WHERE year = ?`).bind(payload.year),
      db.prepare(`DELETE FROM kpi_yearly WHERE year = ?`).bind(payload.year),
    ]);
  } else if (mode === 'replace' && payload.year === 'All') {
    await runChunkedBatch(db, [
      db.prepare(`DELETE FROM projects`),
      db.prepare(`DELETE FROM kpi_yearly`),
    ]);
  }

  const projectStmts = next.projects.map((p) =>
    buildProjectUpsertStatement(db, normalizeProject(p), auth.data!.id, nowIso)
  );
  await runChunkedBatch(db, projectStmts);

  // Convert next.manualKPIs into kpi_yearly rows
  const kpiDocsMap: Record<string, EmployeeYearKPIDoc> = {};
  for (const [rawEmp, empData] of Object.entries(next.manualKPIs || {})) {
    const picKey = rawEmp.trim().toUpperCase();
    if (!picKey || !empData || typeof empData !== 'object') continue;
    const matchedUser = getUserByPicKey(picKey, teamUsers);
    for (const [monthKey, monthData] of Object.entries(empData)) {
      const m = monthKey.match(/^(\d{4})-([A-Za-z]+)$/);
      if (!m || !monthData || typeof monthData !== 'object') continue;
      const [, yr, month] = m;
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

  const kpiStmts = Object.values(kpiDocsMap).map((doc) =>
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

  await bumpWorkspaceRevision(db, nowIso);
  return {
    ok: true,
    status: 200,
    data: {
      projects: filterProjectsByYear(next.projects, 'All'),
      manualKPIs: next.manualKPIs,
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
): Promise<AuthActionResult<HandoverResult>> {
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

  const allProjects = await fetchAllProjectsFromDb(db);
  const result = applyProjectHandover(allProjects, fromPic, toPic, reason);
  const nowIso = new Date().toISOString();

  if (result.updatedCount > 0) {
    const prevById = new Map(allProjects.map((p) => [p.id, p]));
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
    await bumpWorkspaceRevision(db, nowIso);
  }

  return { ok: true, status: 200, data: result };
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
