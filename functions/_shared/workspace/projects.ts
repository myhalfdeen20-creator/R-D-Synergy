import {
  applyProjectHandover,
  canViewProject,
  filterProjectsForUser,
  getUserPermissions,
  hasAllSectionAccess,
} from "../../../src/auth/users";
import {
  HandoverResult,
  PicProjectCounts,
  Project,
  Section,
  UserAccount,
} from "../../../src/types";
import {
  extractPICs,
  extractYearFromDate,
  getEffectiveProjectStatus,
} from "../../../src/utils";
import { AuthActionResult } from "../authStore";
import { D1Database, D1PreparedStatement } from "../d1Types";
import {
  ProjectDbRow,
  buildEnsureYearStatement,
  buildProjectInsertStatement,
  buildProjectUpdateStatement,
  buildProjectUpsertStatement,
  buildRevisionUpsertStatements,
  bumpWorkspaceRevision,
  fetchProjectsMatchingPicFromDb,
  fetchScopedProjectsFromDb,
  hasDuplicateProjectCode,
  loadAllUsersFromDb,
  parseProjectRow,
  recordActivityLog,
  requireAuthenticatedUser,
  runChunkedBatch,
  validateProjectPayload,
  validateProjectPayloadWithReason,
} from "./core";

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
): Promise<AuthActionResult<{ duplicate: boolean; crossSectionRelated?: boolean }>> {
  const auth = await requireAuthenticatedUser(
    db,
    params.bearerToken,
    params.envDefaultPassword,
    { seedProjects: params.seedProjects }
  );
  if (!auth.ok || !auth.data) return { ok: false, status: auth.status, error: auth.error };

  const user = auth.data;
  const cleanCode = params.kodeProject.trim();
  if (!cleanCode) {
    return { ok: true, status: 200, data: { duplicate: false } };
  }

  // Manager R&D & Admin R&D have full department visibility
  if (user.role === 'Manager R&D' || user.role === 'Admin R&D' || user.section === 'All') {
    const duplicate = await hasDuplicateProjectCode(
      db,
      cleanCode,
      params.section,
      params.year,
      params.excludeId
    );
    return { ok: true, status: 200, data: { duplicate } };
  }

  // Section Head / PIC / Staff:
  // Always detect duplicates within their own section, AND detect cross-section duplicates
  // ONLY when the project in another section is genuinely related to the caller's section
  // (e.g. cross-section collaboration via shared PICs from caller's section or requestBy mentioning caller's section).
  // Unrelated projects in other sections are NEVER exposed.
  const cleanYear = params.year.trim();
  const clauses: string[] = ['kode_project = ? COLLATE NOCASE'];
  const binds: unknown[] = [cleanCode];

  if (cleanYear && cleanYear !== 'All') {
    clauses.push('year = ?');
    binds.push(cleanYear);
  }
  if (params.excludeId) {
    clauses.push('id != ?');
    binds.push(params.excludeId);
  }

  const res = await db
    .prepare(
      `SELECT id, section, pic, pic_keys_json, data_json FROM projects WHERE ${clauses.join(' AND ')} LIMIT 25`
    )
    .bind(...binds)
    .all<{
      id: string;
      section: Section;
      pic: string;
      pic_keys_json: string;
      data_json: string;
    }>();

  const candidates = res.results || [];
  if (candidates.length === 0) {
    return { ok: true, status: 200, data: { duplicate: false } };
  }

  const teamUsers = await loadAllUsersFromDb(db);
  const ownSectionPicKeys = new Set<string>(
    teamUsers
      .filter((u) => u.section === user.section)
      .map((u) => u.picKey.trim().toUpperCase())
      .filter(Boolean)
  );
  if (user.picKey) ownSectionPicKeys.add(user.picKey.trim().toUpperCase());

  const sectionWordRegex = new RegExp(`\\b${user.section.replace(/[^A-Z]/gi, '')}\\b`, 'i');

  let matchedOwnSection = false;
  let matchedCrossSectionCollab = false;

  for (const row of candidates) {
    if (row.section === user.section) {
      matchedOwnSection = true;
      break;
    }

    // Cross-section row: check if it is genuinely connected to caller's section
    const rowPicKeys = parseLightPicKeys({ pic: row.pic, pic_keys_json: row.pic_keys_json });
    const sharesSectionPic = rowPicKeys.some((pk) => ownSectionPicKeys.has(pk));

    let sharesRequesterSection = false;
    if (!sharesSectionPic && row.data_json) {
      try {
        const parsed = JSON.parse(row.data_json) as { requestBy?: string; notes?: string };
        const reqText = typeof parsed.requestBy === 'string' ? parsed.requestBy : '';
        sharesRequesterSection = Boolean(reqText && sectionWordRegex.test(reqText));
      } catch {
        sharesRequesterSection = false;
      }
    }

    if (sharesSectionPic || sharesRequesterSection) {
      matchedCrossSectionCollab = true;
    }
  }

  const duplicate = matchedOwnSection || matchedCrossSectionCollab;
  return {
    ok: true,
    status: 200,
    data: {
      duplicate,
      ...(matchedCrossSectionCollab && !matchedOwnSection ? { crossSectionRelated: true } : {}),
    },
  };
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
