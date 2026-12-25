import {
  getUserPermissions,
  getVisibleKPIEmployees,
  hasAllSectionAccess,
} from "../../../src/auth/users";
import {
  EmployeeSupportData,
  EmployeeYearKPIDoc,
  Project,
  UserAccount,
  YearsMetadataDoc,
} from "../../../src/types";
import { CLOUDFLARE_D1_FREE_LIMIT_BYTES } from "../../../src/utils";
import {
  AuthActionResult,
  getAuthenticatedUser,
  isUsingFallbackInitialPassword,
  projectUsersForViewer,
} from "../authStore";
import { D1Database } from "../d1Types";
import {
  ActivityDbRow,
  ActivityLogEntry,
  WorkspaceSyncRevisions,
  YearDbRow,
  ensureWorkspaceSeeded,
  fetchAllKpiDocsFromDb,
  fetchScopedProjectsFromDb,
  getKnownYearsSet,
  kpiDocsToRecord,
  loadAllUsersFromDb,
  loadBackupHistoryFromMeta,
  readSyncRevisionsForYear,
  recordActivityLog,
  requireAuthenticatedUser,
  runChunkedBatch,
} from "./core";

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
      users: projectUsersForViewer(teamUsers, user),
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

