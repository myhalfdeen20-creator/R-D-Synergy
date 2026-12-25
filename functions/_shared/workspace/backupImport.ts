import {
  getUserByPicKey,
  getUserPermissions,
  hasAllSectionAccess,
} from "../../../src/auth/users";
import {
  EmployeeSupportData,
  EmployeeYearKPIDoc,
  Project,
  RestoreMode,
  Section,
  WorkSection,
  YearlyBackupPayload,
  YearsMetadataDoc,
  YearStatSummary,
} from "../../../src/types";
import {
  CLOUDFLARE_D1_FREE_LIMIT_BYTES,
  CLOUDFLARE_D1_OVERHEAD_MULTIPLIER,
  ExcelImportMode,
  applyExcelImport,
  applyYearlyBackup,
  countEmployeeYearKPIDocuments,
  countKPIEntriesForYear,
  extractYearFromDate,
  filterProjectsByYear,
  getSupportMonthKey,
  normalizeProject,
} from "../../../src/utils";
import { compactProjectForKPISnapshot } from "../../../src/ippReconcile";
import { AuthActionResult } from "../authStore";
import { D1Database, D1PreparedStatement } from "../d1Types";
import {
  MAX_D1_KPI_MONTHS_JSON_BYTES,
  VALID_WORK_SECTIONS,
  WORKSPACE_REV_META_KEY,
  YEARS_REV_META_KEY,
  YearDbRow,
  buildEnsureYearStatement,
  buildProjectUpsertStatement,
  bumpWorkspaceRevision,
  fetchAllKpiDocsFromDb,
  fetchAllProjectsFromDb,
  fetchProjectsByYearsFromDb,
  getKnownYearsSet,
  getUtf8ByteLength,
  kpiDocsToRecord,
  loadAllUsersFromDb,
  loadBackupHistoryFromMeta,
  recordActivityLog,
  requireAuthenticatedUser,
  runAtomicUpsertThenDelete,
  runChunkedBatch,
  saveBackupHistoryToMeta,
  validateProjectPayload,
  validateProjectPayloadWithReason,
} from "./core";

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

  const user = auth.data;
  if (user.role === 'PIC / Staff') {
    return {
      ok: false,
      status: 403,
      error: 'Hanya Manager R&D, Admin R&D, atau Section Head yang dapat mencatat riwayat backup.',
    };
  }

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
    deleteExistingIds?: unknown;
    envDefaultPassword?: string;
    seedProjects?: Project[];
  }
): Promise<
  AuthActionResult<{
    added: number;
    updated: number;
    total: number;
    removedGhostCount: number;
    removedCount?: number;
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
  const mode: ExcelImportMode =
    params.mode === 'replace' ? 'replace' : params.mode === 'sync' ? 'sync' : 'merge';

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
        'Mode "Reset Total (Ubah Semua)" hanya dapat digunakan oleh Manager R&D atau Admin R&D.',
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

  // Sanitize optional deleteExistingIds for `sync` mode
  const cleanDeleteExistingIds: string[] = [];
  if (mode === 'sync' && Array.isArray(params.deleteExistingIds)) {
    for (const rawId of params.deleteExistingIds.slice(0, 2000)) {
      if (typeof rawId === 'string' && rawId.trim() && rawId.trim().length <= 128) {
        cleanDeleteExistingIds.push(rawId.trim());
      }
    }
  }

  // Load target section across adjacent years (+-1) directly in SQL so carry-over/extended
  // projects (e.g. 2026 -> 2027) update in-place without scanning unrelated historical years.
  const yearNum = /^\d{4}$/.test(year) ? parseInt(year, 10) : null;
  const existingProjects =
    yearNum !== null
      ? await fetchProjectsByYearsFromDb(
          db,
          [String(yearNum - 1), String(yearNum), String(yearNum + 1), ''],
          section
        )
      : await fetchAllProjectsFromDb(db, undefined, section);

  const result = applyExcelImport(existingProjects, importedProjects, {
    mode,
    section,
    year,
    linkToExistingMap: cleanLinkMap,
    deleteExistingIds: cleanDeleteExistingIds,
  });
  const nowIso = new Date().toISOString();

  const nextNormalized = result.projects.map((p) => normalizeProject(p));
  const existingSerializedById = new Map<string, string>();
  const existingScopeIds = new Set<string>();
  for (const prev of existingProjects) {
    existingSerializedById.set(prev.id, JSON.stringify(prev));
    if (prev.section === section) {
      existingScopeIds.add(prev.id);
    }
  }

  // Diff-only upserts: write ONLY new or modified rows (never wipe unchanged rows!)
  const affectedProjects = nextNormalized.filter((p) => {
    const prevJson = existingSerializedById.get(p.id);
    return prevJson === undefined || prevJson !== JSON.stringify(p);
  });

  const nextIdSet = new Set(nextNormalized.map((p) => p.id));
  const idsToDelete = new Set<string>();
  if (Array.isArray(result.removedIds) && result.removedIds.length > 0) {
    for (const rid of result.removedIds) {
      if (existingScopeIds.has(rid) && !nextIdSet.has(rid)) {
        idsToDelete.add(rid);
      }
    }
  } else if (Array.isArray(result.removedGhostIds)) {
    for (const gid of result.removedGhostIds) {
      if (existingScopeIds.has(gid) && !nextIdSet.has(gid)) {
        idsToDelete.add(gid);
      }
    }
  }

  const upsertStmts: D1PreparedStatement[] = affectedProjects.map((proj) =>
    buildProjectUpsertStatement(db, proj, user.id, nowIso, true)
  );
  const deleteStmts: D1PreparedStatement[] = Array.from(idsToDelete).map((delId) =>
    db.prepare(`DELETE FROM projects WHERE id = ? AND section = ?`).bind(delId, section)
  );

  // Safe atomic / upsert-first D1 execution: NEVER deletes before upserts succeed!
  await runAtomicUpsertThenDelete(db, upsertStmts, deleteStmts);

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
  for (const delId of idsToDelete) {
    const delYr = prevYearById.get(delId);
    if (delYr && /^\d{4}$/.test(delYr)) {
      yearsToBump.add(delYr);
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
      removedCount: idsToDelete.size,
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
      removedCount: idsToDelete.size,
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
    options?: unknown;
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

  const mode: RestoreMode =
    params.mode === 'replace' ? 'replace' : params.mode === 'sync' ? 'sync' : 'merge';
  const targetYear =
    payload.year !== 'All' && /^\d{4}$/.test(String(payload.year || '').trim())
      ? String(payload.year).trim()
      : undefined;

  // Sanitize optional smart-sync options
  const rawOpt =
    params.options && typeof params.options === 'object' && !Array.isArray(params.options)
      ? (params.options as Record<string, unknown>)
      : {};
  const deleteProjectIds = Array.isArray(rawOpt.deleteProjectIds)
    ? rawOpt.deleteProjectIds
        .slice(0, 2000)
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0 && x.trim().length <= 128)
        .map((x) => x.trim())
    : [];
  const deleteKpiDocIds = Array.isArray(rawOpt.deleteKpiDocIds)
    ? rawOpt.deleteKpiDocIds
        .slice(0, 500)
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0 && x.trim().length <= 128)
        .map((x) => x.trim().toUpperCase())
    : [];
  const linkToExistingMap: Record<string, string> = {};
  if (rawOpt.linkToExistingMap && typeof rawOpt.linkToExistingMap === 'object' && !Array.isArray(rawOpt.linkToExistingMap)) {
    for (const [k, v] of Object.entries(rawOpt.linkToExistingMap as Record<string, unknown>).slice(0, 2000)) {
      if (typeof k === 'string' && typeof v === 'string' && k.trim() && v.trim()) {
        linkToExistingMap[k.trim().slice(0, 128)] = v.trim().slice(0, 128);
      }
    }
  }

  // Scope reads strictly to targetYear when restoring a single year (zero reads/writes on untouched years)
  const [currentProjects, currentKpiDocs, teamUsers] = await Promise.all([
    fetchAllProjectsFromDb(db, targetYear),
    fetchAllKpiDocsFromDb(db, targetYear ? { year: targetYear } : {}),
    loadAllUsersFromDb(db),
  ]);

  const next = applyYearlyBackup(currentProjects, kpiDocsToRecord(currentKpiDocs), payload, mode, {
    deleteProjectIds,
    deleteKpiDocIds,
    linkToExistingMap,
  });
  const nowIso = new Date().toISOString();

  // Compute diff-only project upserts & targeted deletes (NEVER wipes before upserts succeed!)
  const prevProjectJsonById = new Map<string, string>();
  for (const prev of currentProjects) {
    prevProjectJsonById.set(prev.id, JSON.stringify(prev));
  }

  const normalizedNextProjects = next.projects.map((p) => normalizeProject(p));
  const nextProjectIdSet = new Set(normalizedNextProjects.map((p) => p.id));

  const projectUpsertStmts = normalizedNextProjects
    .filter((p) => prevProjectJsonById.get(p.id) !== JSON.stringify(p))
    .map((p) => buildProjectUpsertStatement(db, p, auth.data!.id, nowIso, true));

  const projectDeleteStmts: D1PreparedStatement[] = [];
  if (mode === 'replace' || mode === 'sync') {
    for (const prev of currentProjects) {
      if (!nextProjectIdSet.has(prev.id)) {
        projectDeleteStmts.push(db.prepare(`DELETE FROM projects WHERE id = ?`).bind(prev.id));
      }
    }
  }

  // Convert next.manualKPIs into kpi_yearly rows & compute diff-only upserts + targeted deletes
  const prevKpiJsonById = new Map<string, string>();
  for (const doc of currentKpiDocs) {
    prevKpiJsonById.set(doc.id, JSON.stringify(doc.months));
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
      kpiDocsMap[docId].months[month] = Array.isArray(monthData.kpiSnapshotProjects)
        ? {
            ...monthData,
            kpiSnapshotProjects: monthData.kpiSnapshotProjects.map((p) =>
              compactProjectForKPISnapshot(p)
            ),
          }
        : monthData;
    }
  }

  const kpiUpsertStmts: D1PreparedStatement[] = [];
  for (const doc of Object.values(kpiDocsMap)) {
    const monthsJson = JSON.stringify(doc.months);
    const monthsBytes = getUtf8ByteLength(monthsJson);
    if (monthsBytes > MAX_D1_KPI_MONTHS_JSON_BYTES) {
      return {
        ok: false,
        status: 413,
        error: `Data KPI ${doc.picKey} (${doc.year}) berukuran ${Math.round(monthsBytes / 1024)} KB dan melebihi batas aman database (${Math.round(MAX_D1_KPI_MONTHS_JSON_BYTES / 1024)} KB).`,
      };
    }
    if (prevKpiJsonById.get(doc.id) === monthsJson) continue;
    kpiUpsertStmts.push(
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
          monthsJson,
          auth.data!.id,
          nowIso
        )
    );
  }

  const kpiDeleteStmts: D1PreparedStatement[] = [];
  if (mode === 'replace' || mode === 'sync') {
    for (const prevDoc of currentKpiDocs) {
      if (!kpiDocsMap[prevDoc.id]) {
        kpiDeleteStmts.push(db.prepare(`DELETE FROM kpi_yearly WHERE id = ?`).bind(prevDoc.id));
      }
    }
  }

  // Execute ALL upserts before deletes (or in 1 single atomic D1 batch when <= 80 statements!)
  await runAtomicUpsertThenDelete(
    db,
    [...projectUpsertStmts, ...kpiUpsertStmts],
    [...projectDeleteStmts, ...kpiDeleteStmts]
  );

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
