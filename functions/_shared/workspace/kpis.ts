import {
  canViewProject,
  getUserByPicKey,
  getUserPermissions,
  getVisibleKPIEmployees,
  hasAllSectionAccess,
} from "../../../src/auth/users";
import {
  BehaviorScores,
  CostTrialEntry,
  EmployeeSupportData,
  EmployeeYearKPIDoc,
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
  NplAuditPeriodKey,
  NplComplianceStageRecord,
  NplCostTrialActivityRow,
  NplCostTrialForm,
  NplDocAuditEntry,
  NplLaunchEntry,
  NplProjectEvaluation,
  NplRecommendationEntry,
  NplReportAccuracyEntry,
  NplSensoryTestEntry,
  NplStaffMonthData,
  Project,
  RtlAlignmentSubRow,
  RtlAuditQuarterEntry,
  RtlCulinaryEntry,
  RtlDisciplinaryEntry,
  RtlProjectEvaluation,
  RtlReportDocRecord,
  RtlSectionHeadMonthData,
  RtlSlaActivityEntry,
  RtlSopStageRecord,
  RtlStaffMonthData,
  SLAEntry,
  Section,
  SectionHeadAlignmentEntry,
  SectionHeadDisciplinaryEntry,
  SectionHeadMonthData,
  SectionHeadProjectCostItem,
  SectionHeadReportingSkillEntry,
  UserAccount,
  WorkSection,
} from "../../../src/types";
import {
  applySelectiveHubSync,
  attachKPISnapshotToMonths,
  compactProjectForKPISnapshot,
  stripKPISnapshotFromMonths,
} from "../../../src/ippReconcile";
import { extractPICs } from "../../../src/utils";
import { AuthActionResult } from "../authStore";
import { D1Database, D1PreparedStatement } from "../d1Types";
import {
  KpiDbRow,
  MAX_D1_KPI_MONTHS_JSON_BYTES,
  VALID_MONTHS,
  VALID_WORK_SECTIONS,
  buildEnsureYearStatement,
  buildProjectUpsertStatement,
  buildRevisionUpsertStatements,
  fetchAllKpiDocsFromDb,
  fetchAllProjectsFromDb,
  fetchScopedProjectsFromDb,
  fetchSectionProjectPicKeysFromDb,
  getUtf8ByteLength,
  kpiDocsToRecord,
  loadAllUsersFromDb,
  parseKpiRow,
  recordActivityLog,
  requireAuthenticatedUser,
  runAtomicUpsertThenDelete,
  runChunkedBatch,
  validateProjectPayloadWithReason,
} from "./core";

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

  const nextMonthsJson = JSON.stringify(nextMonths);
  const nextMonthsBytes = getUtf8ByteLength(nextMonthsJson);
  if (nextMonthsBytes > MAX_D1_KPI_MONTHS_JSON_BYTES) {
    return {
      ok: false,
      status: 413,
      error: `Ukuran data KPI tahunan (${Math.round(nextMonthsBytes / 1024)} KB) melebihi batas aman database (${Math.round(MAX_D1_KPI_MONTHS_JSON_BYTES / 1024)} KB). Kurangi entri besar atau beralih dari mode Snapshot KPI ke mode KPI Saja.`,
    };
  }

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
      .bind(docId, cleanEmp, cleanYear, resolvedSection, nextMonthsJson, user.id, nowIso),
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

function sanitizeNullableBoundedNumber(
  raw: unknown,
  min: number,
  max: number,
  decimals = 2
): number | null | undefined {
  if (raw === null) return null;
  return sanitizeOptionalBoundedNumber(raw, min, max, decimals);
}

function sanitizeOptionalBinaryIndex(raw: unknown): 0 | 1 | null | undefined {
  if (raw === null) return null;
  if (raw === 0 || raw === 1) return raw;
  return undefined;
}

const VALID_RTL_QUARTERS = new Set<RtlAuditQuarterEntry['quarter']>(['Q1', 'Q2', 'Q3', 'Q4']);
const VALID_NPL_AUDIT_PERIODS = new Set<NplAuditPeriodKey>([
  'Jan-Feb',
  'Mar-Apr',
  'Mei-Jun',
  'Jul-Ags',
  'Sep-Okt',
  'Nov-Des',
]);

function sanitizeRtlProjectEvaluation(raw: unknown): RtlProjectEvaluation | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const out: RtlProjectEvaluation = {};

  const ippSeqNo = sanitizeOptionalBoundedNumber(rec.ippSeqNo, 1, 10000, 0);
  if (ippSeqNo !== undefined) out.ippSeqNo = ippSeqNo;
  const revisedTargetDate = sanitizeBoundedText(rec.revisedTargetDate, 40);
  if (revisedTargetDate) out.revisedTargetDate = revisedTargetDate;
  const actualClosedDate = sanitizeBoundedText(rec.actualClosedDate, 40);
  if (actualClosedDate) out.actualClosedDate = actualClosedDate;
  if (rec.rtlStatus === 'CLOSED' || rec.rtlStatus === 'ON GOING') out.rtlStatus = rec.rtlStatus;
  const timelineNote = sanitizeBoundedText(rec.timelineNote, 1000);
  if (timelineNote) out.timelineNote = timelineNote;
  const timelineIndex = sanitizeOptionalBinaryIndex(rec.timelineIndex);
  if (timelineIndex !== undefined) out.timelineIndex = timelineIndex;

  const formQualityParam = sanitizeBoundedText(rec.formQualityParam, 200);
  if (formQualityParam) out.formQualityParam = formQualityParam;
  const formQualityStandard = sanitizeBoundedText(rec.formQualityStandard, 200);
  if (formQualityStandard) out.formQualityStandard = formQualityStandard;
  const formQualityActual = sanitizeBoundedText(rec.formQualityActual, 200);
  if (formQualityActual) out.formQualityActual = formQualityActual;
  const formQualityIndex = sanitizeOptionalBinaryIndex(rec.formQualityIndex);
  if (formQualityIndex !== undefined) out.formQualityIndex = formQualityIndex;
  const formQualityNote = sanitizeBoundedText(rec.formQualityNote, 500);
  if (formQualityNote) out.formQualityNote = formQualityNote;
  if (typeof rec.formQualityDefault100 === 'boolean') out.formQualityDefault100 = rec.formQualityDefault100;

  const formRepStandard = sanitizeNullableBoundedNumber(rec.formRepStandard, 0, 100, 2);
  if (formRepStandard !== undefined) out.formRepStandard = formRepStandard;
  const formRepActual = sanitizeNullableBoundedNumber(rec.formRepActual, 0, 100, 2);
  if (formRepActual !== undefined) out.formRepActual = formRepActual;
  const formRepIndex = sanitizeOptionalBinaryIndex(rec.formRepIndex);
  if (formRepIndex !== undefined) out.formRepIndex = formRepIndex;
  const formRepNote = sanitizeBoundedText(rec.formRepNote, 500);
  if (formRepNote) out.formRepNote = formRepNote;
  if (typeof rec.formRepDefault100 === 'boolean') out.formRepDefault100 = rec.formRepDefault100;

  const sensoryMethodStandard = sanitizeBoundedText(rec.sensoryMethodStandard, 200);
  if (sensoryMethodStandard) out.sensoryMethodStandard = sensoryMethodStandard;
  const sensoryMethodActual = sanitizeBoundedText(rec.sensoryMethodActual, 200);
  if (sensoryMethodActual) out.sensoryMethodActual = sensoryMethodActual;
  const sensoryMethodIndex = sanitizeOptionalBinaryIndex(rec.sensoryMethodIndex);
  if (sensoryMethodIndex !== undefined) out.sensoryMethodIndex = sensoryMethodIndex;
  const sensoryAttrStandard = sanitizeBoundedText(rec.sensoryAttrStandard, 200);
  if (sensoryAttrStandard) out.sensoryAttrStandard = sensoryAttrStandard;
  const sensoryAttrActual = sanitizeBoundedText(rec.sensoryAttrActual, 200);
  if (sensoryAttrActual) out.sensoryAttrActual = sensoryAttrActual;
  const sensoryAttrIndex = sanitizeOptionalBinaryIndex(rec.sensoryAttrIndex);
  if (sensoryAttrIndex !== undefined) out.sensoryAttrIndex = sensoryAttrIndex;
  const sensoryQualityNote = sanitizeBoundedText(rec.sensoryQualityNote, 500);
  if (sensoryQualityNote) out.sensoryQualityNote = sensoryQualityNote;
  if (typeof rec.sensoryQualityDefault100 === 'boolean') out.sensoryQualityDefault100 = rec.sensoryQualityDefault100;

  const sensoryRepStandard = sanitizeNullableBoundedNumber(rec.sensoryRepStandard, 0, 100, 2);
  if (sensoryRepStandard !== undefined) out.sensoryRepStandard = sensoryRepStandard;
  const sensoryRepActual = sanitizeNullableBoundedNumber(rec.sensoryRepActual, 0, 100, 2);
  if (sensoryRepActual !== undefined) out.sensoryRepActual = sensoryRepActual;
  const sensoryRepIndex = sanitizeOptionalBinaryIndex(rec.sensoryRepIndex);
  if (sensoryRepIndex !== undefined) out.sensoryRepIndex = sensoryRepIndex;
  const sensoryRepNote = sanitizeBoundedText(rec.sensoryRepNote, 500);
  if (sensoryRepNote) out.sensoryRepNote = sensoryRepNote;
  if (typeof rec.sensoryRepDefault100 === 'boolean') out.sensoryRepDefault100 = rec.sensoryRepDefault100;

  const costBudgetRp = sanitizeNullableBoundedNumber(rec.costBudgetRp, 0, 100_000_000_000, 0);
  if (costBudgetRp !== undefined) out.costBudgetRp = costBudgetRp;
  const costActualRp = sanitizeNullableBoundedNumber(rec.costActualRp, 0, 100_000_000_000, 0);
  if (costActualRp !== undefined) out.costActualRp = costActualRp;
  const costIndex = sanitizeOptionalBinaryIndex(rec.costIndex);
  if (costIndex !== undefined) out.costIndex = costIndex;
  const costNote = sanitizeBoundedText(rec.costNote, 500);
  if (costNote) out.costNote = costNote;

  if (Array.isArray(rec.sopStages)) {
    out.sopStages = rec.sopStages
      .slice(0, 30)
      .map((s): RtlSopStageRecord | null => {
        if (!s || typeof s !== 'object') return null;
        const sRec = s as Record<string, unknown>;
        const stageName = sanitizeBoundedText(sRec.stageName, 200);
        if (!stageName) return null;
        const targetDate = sanitizeBoundedText(sRec.targetDate, 40);
        const actualDate = sanitizeBoundedText(sRec.actualDate, 40);
        const index = sanitizeOptionalBinaryIndex(sRec.index);
        const note = sanitizeBoundedText(sRec.note, 400);
        return {
          stageName,
          ...(targetDate ? { targetDate } : {}),
          ...(actualDate ? { actualDate } : {}),
          ...(index !== undefined ? { index } : {}),
          ...(note ? { note } : {}),
        };
      })
      .filter((x): x is RtlSopStageRecord => Boolean(x));
  }

  if (Array.isArray(rec.reportDocs)) {
    out.reportDocs = rec.reportDocs
      .slice(0, 30)
      .map((d): RtlReportDocRecord | null => {
        if (!d || typeof d !== 'object') return null;
        const dRec = d as Record<string, unknown>;
        const docType = sanitizeBoundedText(dRec.docType, 200);
        if (!docType) return null;
        const revisions = sanitizeNullableBoundedNumber(dRec.revisions, 0, 99, 0);
        const index = sanitizeOptionalBinaryIndex(dRec.index);
        const note = sanitizeBoundedText(dRec.note, 400);
        return {
          docType,
          revisions: revisions !== undefined ? revisions : null,
          ...(index !== undefined ? { index } : {}),
          ...(typeof dRec.isDefault100 === 'boolean' ? { isDefault100: dRec.isDefault100 } : {}),
          ...(note ? { note } : {}),
        };
      })
      .filter((x): x is RtlReportDocRecord => Boolean(x));
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeRtlSlaActivities(raw: unknown): RtlSlaActivityEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .slice(0, 120)
    .map((item, idx): RtlSlaActivityEntry | null => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const activity = sanitizeBoundedText(rec.activity, 500);
      if (!activity) return null;
      const date = sanitizeBoundedText(rec.date, 40);
      const pic = sanitizeBoundedText(rec.pic, 80).toUpperCase();
      const standard = sanitizeNullableBoundedNumber(rec.standard, 0, 3650, 2);
      const actual = sanitizeNullableBoundedNumber(rec.actual, 0, 3650, 2);
      const note = sanitizeBoundedText(rec.note, 500);
      return {
        id: sanitizeBoundedText(rec.id, 80) || `rtl-sla-${idx + 1}`,
        ...(date ? { date } : {}),
        ...(pic ? { pic } : {}),
        activity,
        standard: standard !== undefined ? standard : null,
        actual: actual !== undefined ? actual : null,
        ...(note ? { note } : {}),
      };
    })
    .filter((x): x is RtlSlaActivityEntry => Boolean(x));
}

function sanitizeRtlAuditQuarterEntry(raw: unknown): RtlAuditQuarterEntry | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const rawQ = sanitizeBoundedText(rec.quarter, 10).toUpperCase() as RtlAuditQuarterEntry['quarter'];
  if (!VALID_RTL_QUARTERS.has(rawQ)) return undefined;
  const auditedProject = sanitizeBoundedText(rec.auditedProject, 500);
  const actual = sanitizeNullableBoundedNumber(rec.actual, 0, 100, 2);
  const note = sanitizeBoundedText(rec.note, 500);
  return {
    quarter: rawQ,
    auditedProject,
    actual: actual !== undefined ? actual : null,
    ...(note ? { note } : {}),
  };
}

function sanitizeRtlProjectOverrides(raw: unknown): Record<string, RtlProjectEvaluation> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, RtlProjectEvaluation> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 150)) {
    const key = sanitizeBoundedText(k, 128);
    if (!key) continue;
    const sanitized = sanitizeRtlProjectEvaluation(v);
    if (sanitized) out[key] = sanitized;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeRtlStaffMonthData(raw: unknown): RtlStaffMonthData | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const out: RtlStaffMonthData = {};

  if (typeof obj.zeroClosedProjectMonth === 'boolean') {
    out.zeroClosedProjectMonth = obj.zeroClosedProjectMonth;
  }
  const kaizenActualOverride = sanitizeNullableBoundedNumber(obj.kaizenActualOverride, 0, 500, 2);
  if (kaizenActualOverride !== undefined) out.kaizenActualOverride = kaizenActualOverride;
  const kaizenNote = sanitizeBoundedText(obj.kaizenNote, 1000);
  if (kaizenNote) out.kaizenNote = kaizenNote;
  const slaActivities = sanitizeRtlSlaActivities(obj.slaActivities);
  if (slaActivities !== undefined) out.slaActivities = slaActivities;
  if (typeof obj.slaNoRequestCarryForward === 'boolean') {
    out.slaNoRequestCarryForward = obj.slaNoRequestCarryForward;
  }
  const auditEntry = sanitizeRtlAuditQuarterEntry(obj.auditEntry);
  if (auditEntry) out.auditEntry = auditEntry;
  const projectOverrides = sanitizeRtlProjectOverrides(obj.projectOverrides);
  if (projectOverrides) out.projectOverrides = projectOverrides;

  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeRtlSectionHeadMonthData(raw: unknown): RtlSectionHeadMonthData | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const out: RtlSectionHeadMonthData = {};

  if (Array.isArray(obj.disciplinaryEntries)) {
    out.disciplinaryEntries = obj.disciplinaryEntries
      .slice(0, 60)
      .map((item, idx): RtlDisciplinaryEntry | null => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        const personLabel = sanitizeBoundedText(rec.personLabel, 120);
        const employeeName = sanitizeBoundedText(rec.employeeName, 120);
        const picKey = sanitizeBoundedText(rec.picKey, 40).toUpperCase();
        const nik = sanitizeBoundedText(rec.nik, 40);
        const lateCount = sanitizeNullableBoundedNumber(rec.lateCount, 0, 31, 0);
        const absentCount = sanitizeNullableBoundedNumber(rec.absentCount, 0, 31, 0);
        const lateNote = sanitizeBoundedText(rec.lateNote, 300);
        const absentNote = sanitizeBoundedText(rec.absentNote, 300);
        const note = sanitizeBoundedText(rec.note, 300);
        return {
          id: sanitizeBoundedText(rec.id, 80) || `rtl-disc-${idx + 1}`,
          ...(personLabel ? { personLabel } : {}),
          ...(employeeName ? { employeeName } : {}),
          ...(picKey ? { picKey } : {}),
          ...(nik ? { nik } : {}),
          lateCount: lateCount !== undefined ? lateCount : null,
          ...(lateNote ? { lateNote } : {}),
          absentCount: absentCount !== undefined ? absentCount : null,
          ...(absentNote ? { absentNote } : {}),
          ...(note ? { note } : {}),
        };
      })
      .filter((x): x is RtlDisciplinaryEntry => Boolean(x));
  }

  const headcount = sanitizeOptionalBoundedNumber(obj.headcount, 0.5, 50, 2);
  if (headcount !== undefined) out.headcount = headcount;
  const improvementActualOverride = sanitizeNullableBoundedNumber(
    obj.improvementActualOverride,
    0,
    500,
    2
  );
  if (improvementActualOverride !== undefined) {
    out.improvementActualOverride = improvementActualOverride;
  }
  const improvementNote = sanitizeBoundedText(obj.improvementNote, 1000);
  if (improvementNote) out.improvementNote = improvementNote;
  const slaActivities = sanitizeRtlSlaActivities(obj.slaActivities);
  if (slaActivities !== undefined) out.slaActivities = slaActivities;
  if (typeof obj.slaNoRequestCarryForward === 'boolean') {
    out.slaNoRequestCarryForward = obj.slaNoRequestCarryForward;
  }
  const auditEntry = sanitizeRtlAuditQuarterEntry(obj.auditEntry);
  if (auditEntry) out.auditEntry = auditEntry;

  if (obj.culinaryEntry && typeof obj.culinaryEntry === 'object' && !Array.isArray(obj.culinaryEntry)) {
    const cRec = obj.culinaryEntry as Record<string, unknown>;
    const id = sanitizeBoundedText(cRec.id, 80);
    const specTitle = sanitizeBoundedText(cRec.specTitle, 300);
    const productSpec = sanitizeBoundedText(cRec.productSpec, 300);
    const standard = sanitizeOptionalBoundedNumber(cRec.standard, 0, 100, 2) ?? 0;
    const actual = sanitizeNullableBoundedNumber(cRec.actual, 0, 100, 2);
    const note = sanitizeBoundedText(cRec.note, 500);
    const culinary: RtlCulinaryEntry = {
      ...(id ? { id } : {}),
      ...(specTitle ? { specTitle } : {}),
      ...(productSpec ? { productSpec } : {}),
      standard,
      actual: actual !== undefined ? actual : null,
      ...(note ? { note } : {}),
    };
    out.culinaryEntry = culinary;
  }

  if (Array.isArray(obj.alignmentSubRows)) {
    out.alignmentSubRows = obj.alignmentSubRows
      .slice(0, 40)
      .map((item, idx): RtlAlignmentSubRow | null => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        const indicator = sanitizeBoundedText(rec.indicator, 300);
        if (!indicator) return null;
        const standard = sanitizeBoundedText(rec.standard === null || rec.standard === undefined ? '' : String(rec.standard), 80);
        const achievement = sanitizeBoundedText(rec.achievement === null || rec.achievement === undefined ? '' : String(rec.achievement), 120);
        const actual = sanitizeBoundedText(rec.actual === null || rec.actual === undefined ? '' : String(rec.actual), 120);
        const index = sanitizeOptionalBinaryIndex(rec.index);
        const note = sanitizeBoundedText(rec.note, 400);
        return {
          id: sanitizeBoundedText(rec.id, 80) || `rtl-align-${idx + 1}`,
          indicator,
          standard,
          ...(achievement ? { achievement } : {}),
          ...(actual ? { actual } : {}),
          index: index !== undefined ? index : null,
          ...(note ? { note } : {}),
        };
      })
      .filter((x): x is RtlAlignmentSubRow => Boolean(x));
  }

  if (typeof obj.projectCostBlankSlot === 'boolean') {
    out.projectCostBlankSlot = obj.projectCostBlankSlot;
  }
  const projectOverrides = sanitizeRtlProjectOverrides(obj.projectOverrides);
  if (projectOverrides) out.projectOverrides = projectOverrides;

  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeNplProjectEvaluation(raw: unknown): NplProjectEvaluation | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const out: NplProjectEvaluation = {};

  const ippSeqNo = sanitizeOptionalBoundedNumber(rec.ippSeqNo, 1, 10000, 0);
  if (ippSeqNo !== undefined) out.ippSeqNo = ippSeqNo;
  if (rec.projectType === 'Main Project' || rec.projectType === 'Additional Project') {
    out.projectType = rec.projectType;
  }
  const timelineTargetDate = sanitizeBoundedText(rec.timelineTargetDate, 40);
  if (timelineTargetDate) out.timelineTargetDate = timelineTargetDate;
  const timelineActualDate = sanitizeBoundedText(rec.timelineActualDate, 40);
  if (timelineActualDate) out.timelineActualDate = timelineActualDate;
  const timelineIndex = sanitizeOptionalBinaryIndex(rec.timelineIndex);
  if (timelineIndex !== undefined) out.timelineIndex = timelineIndex;
  const timelineNote = sanitizeBoundedText(rec.timelineNote, 500);
  if (timelineNote) out.timelineNote = timelineNote;
  const complianceCode = sanitizeBoundedText(rec.complianceCode, 100);
  if (complianceCode) out.complianceCode = complianceCode;
  const complianceNote = sanitizeBoundedText(rec.complianceNote, 500);
  if (complianceNote) out.complianceNote = complianceNote;

  if (Array.isArray(rec.complianceStages)) {
    out.complianceStages = rec.complianceStages
      .slice(0, 30)
      .map((s): NplComplianceStageRecord | null => {
        if (!s || typeof s !== 'object') return null;
        const sRec = s as Record<string, unknown>;
        const stageName = sanitizeBoundedText(sRec.stageName, 200);
        if (!stageName) return null;
        const targetDate = sanitizeBoundedText(sRec.targetDate, 40);
        const actualDate = sanitizeBoundedText(sRec.actualDate, 40);
        const index = sanitizeOptionalBinaryIndex(sRec.index);
        const note = sanitizeBoundedText(sRec.note, 400);
        return {
          stageName,
          ...(targetDate ? { targetDate } : {}),
          ...(actualDate ? { actualDate } : {}),
          ...(index !== undefined ? { index } : {}),
          ...(note ? { note } : {}),
        };
      })
      .filter((x): x is NplComplianceStageRecord => Boolean(x));
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeNplStaffMonthData(raw: unknown): NplStaffMonthData | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const out: NplStaffMonthData = {};

  if (Array.isArray(obj.recommendations)) {
    out.recommendations = obj.recommendations
      .slice(0, 80)
      .map((item, idx): NplRecommendationEntry | null => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        const indicator = sanitizeBoundedText(rec.indicator, 500);
        if (!indicator) return null;
        const note = sanitizeBoundedText(rec.note, 500);
        return {
          id: sanitizeBoundedText(rec.id, 80) || `npl-rec-${idx + 1}`,
          indicator,
          ...(note ? { note } : {}),
        };
      })
      .filter((x): x is NplRecommendationEntry => Boolean(x));
  }

  const workingDays = sanitizeNullableBoundedNumber(obj.workingDays, 0, 31, 1);
  if (workingDays !== undefined) out.workingDays = workingDays;
  const workingDaysNote = sanitizeBoundedText(obj.workingDaysNote, 400);
  if (workingDaysNote) out.workingDaysNote = workingDaysNote;
  const kaizenActualOverride = sanitizeNullableBoundedNumber(obj.kaizenActualOverride, 0, 500, 2);
  if (kaizenActualOverride !== undefined) out.kaizenActualOverride = kaizenActualOverride;
  if (typeof obj.kaizenBlankSlot === 'boolean') out.kaizenBlankSlot = obj.kaizenBlankSlot;
  const kaizenNote = sanitizeBoundedText(obj.kaizenNote, 1000);
  if (kaizenNote) out.kaizenNote = kaizenNote;
  if (typeof obj.slaBlankSlot === 'boolean') out.slaBlankSlot = obj.slaBlankSlot;
  const slaNote = sanitizeBoundedText(obj.slaNote, 1000);
  if (slaNote) out.slaNote = slaNote;

  if (Array.isArray(obj.sensoryTests)) {
    out.sensoryTests = obj.sensoryTests
      .slice(0, 80)
      .map((item, idx): NplSensoryTestEntry | null => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        const testName = sanitizeBoundedText(rec.testName, 400);
        if (!testName) return null;
        const methodIndex = sanitizeOptionalBinaryIndex(rec.methodIndex);
        const attributeIndex = sanitizeOptionalBinaryIndex(rec.attributeIndex);
        const note = sanitizeBoundedText(rec.note, 500);
        return {
          id: sanitizeBoundedText(rec.id, 80) || `npl-sens-${idx + 1}`,
          testName,
          methodStandard: sanitizeBoundedText(rec.methodStandard, 200),
          methodActual: sanitizeBoundedText(rec.methodActual, 200),
          ...(methodIndex !== undefined ? { methodIndex } : {}),
          attributeStandard: sanitizeBoundedText(rec.attributeStandard, 200),
          attributeActual: sanitizeBoundedText(rec.attributeActual, 200),
          ...(attributeIndex !== undefined ? { attributeIndex } : {}),
          ...(note ? { note } : {}),
        };
      })
      .filter((x): x is NplSensoryTestEntry => Boolean(x));
  }
  if (typeof obj.sensoryBlankSlot === 'boolean') out.sensoryBlankSlot = obj.sensoryBlankSlot;
  const sensoryBlankNote = sanitizeBoundedText(obj.sensoryBlankNote, 400);
  if (sensoryBlankNote) out.sensoryBlankNote = sensoryBlankNote;

  if (Array.isArray(obj.reportDocs)) {
    out.reportDocs = obj.reportDocs
      .slice(0, 120)
      .map((item, idx): NplReportAccuracyEntry | null => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        const documentName = sanitizeBoundedText(rec.documentName, 400);
        if (!documentName) return null;
        const maxRevisions = sanitizeOptionalBoundedNumber(rec.maxRevisions, 0, 99, 0) ?? 0;
        const revisions = sanitizeOptionalBoundedNumber(rec.revisions, 0, 99, 0) ?? 0;
        const note = sanitizeBoundedText(rec.note, 400);
        return {
          id: sanitizeBoundedText(rec.id, 80) || `npl-rep-${idx + 1}`,
          documentName,
          maxRevisions,
          revisions,
          ...(note ? { note } : {}),
        };
      })
      .filter((x): x is NplReportAccuracyEntry => Boolean(x));
  }

  const complainCount = sanitizeNullableBoundedNumber(obj.complainCount, 0, 1000, 0);
  if (complainCount !== undefined) out.complainCount = complainCount;
  const complainNote = sanitizeBoundedText(obj.complainNote, 500);
  if (complainNote) out.complainNote = complainNote;

  if (Array.isArray(obj.docAudits)) {
    out.docAudits = obj.docAudits
      .slice(0, 40)
      .map((item, idx): NplDocAuditEntry | null => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        const periodRaw = sanitizeBoundedText(rec.period, 20) as NplAuditPeriodKey;
        const period: NplAuditPeriodKey = VALID_NPL_AUDIT_PERIODS.has(periodRaw)
          ? periodRaw
          : 'Jan-Feb';
        const auditName = sanitizeBoundedText(rec.auditName, 400);
        if (!auditName) return null;
        const targetPct = sanitizeOptionalBoundedNumber(rec.targetPct, 0, 100, 2) ?? 100;
        const actualPct = sanitizeNullableBoundedNumber(rec.actualPct, 0, 100, 2);
        const note = sanitizeBoundedText(rec.note, 400);
        return {
          id: sanitizeBoundedText(rec.id, 80) || `npl-aud-${idx + 1}`,
          period,
          auditName,
          targetPct,
          actualPct: actualPct !== undefined ? actualPct : null,
          ...(note ? { note } : {}),
        };
      })
      .filter((x): x is NplDocAuditEntry => Boolean(x));
  }

  if (Array.isArray(obj.launchEntries)) {
    out.launchEntries = obj.launchEntries
      .slice(0, 80)
      .map((item, idx): NplLaunchEntry | null => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        const menuName = sanitizeBoundedText(rec.menuName, 400);
        if (!menuName) return null;
        const launchDate = sanitizeBoundedText(rec.launchDate, 40);
        const note = sanitizeBoundedText(rec.note, 400);
        return {
          id: sanitizeBoundedText(rec.id, 80) || `npl-lch-${idx + 1}`,
          menuName,
          launchDate,
          ...(note ? { note } : {}),
        };
      })
      .filter((x): x is NplLaunchEntry => Boolean(x));
  }

  if (Array.isArray(obj.costTrialForms)) {
    out.costTrialForms = obj.costTrialForms
      .slice(0, 80)
      .map((item, idx): NplCostTrialForm | null => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        const projectName = sanitizeBoundedText(rec.projectName, 400);
        if (!projectName) return null;
        const formType: NplCostTrialForm['formType'] =
          rec.formType === 'additional' ? 'additional' : 'main';
        const targetFinish = sanitizeBoundedText(rec.targetFinish, 40);
        const pic = sanitizeBoundedText(rec.pic, 80).toUpperCase();
        const rowsRaw = Array.isArray(rec.rows) ? rec.rows.slice(0, 100) : [];
        const rows: NplCostTrialActivityRow[] = rowsRaw
          .map((r, rIdx): NplCostTrialActivityRow | null => {
            if (!r || typeof r !== 'object') return null;
            const rRec = r as Record<string, unknown>;
            const activity = sanitizeBoundedText(rRec.activity, 400);
            if (!activity) return null;
            const cost = sanitizeNullableBoundedNumber(rRec.cost, 0, 100_000_000_000, 2);
            const note = sanitizeBoundedText(rRec.note, 400);
            const status = sanitizeBoundedText(rRec.status, 80);
            return {
              id: sanitizeBoundedText(rRec.id, 80) || `npl-ct-${idx + 1}-${rIdx + 1}`,
              activity,
              date: sanitizeBoundedText(rRec.date, 40),
              cost: cost !== undefined ? cost : null,
              ...(note ? { note } : {}),
              ...(status ? { status } : {}),
            };
          })
          .filter((x): x is NplCostTrialActivityRow => Boolean(x));
        return {
          id: sanitizeBoundedText(rec.id, 80) || `npl-form-${idx + 1}`,
          formType,
          projectName,
          ...(targetFinish ? { targetFinish } : {}),
          ...(pic ? { pic } : {}),
          rows,
        };
      })
      .filter((x): x is NplCostTrialForm => Boolean(x));
  }

  if (obj.projectOverrides && typeof obj.projectOverrides === 'object' && !Array.isArray(obj.projectOverrides)) {
    const mapped: Record<string, NplProjectEvaluation> = {};
    for (const [k, v] of Object.entries(obj.projectOverrides as Record<string, unknown>).slice(0, 150)) {
      const key = sanitizeBoundedText(k, 128);
      if (!key) continue;
      const sanitized = sanitizeNplProjectEvaluation(v);
      if (sanitized) mapped[key] = sanitized;
    }
    if (Object.keys(mapped).length > 0) out.projectOverrides = mapped;
  }

  return Object.keys(out).length > 0 ? out : undefined;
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
      const date = sanitizeBoundedText(rec.date, 40);
      const contoh = sanitizeBoundedText(rec.contoh, 2000);
      const tujuan = sanitizeBoundedText(rec.tujuan, 2000);
      return {
        id: sanitizeBoundedText(rec.id, 80) || `kz-${idx + 1}`,
        desc,
        impact: sanitizeBoundedText(rec.impact, 1500),
        ...(date ? { date } : {}),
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
      const date = sanitizeBoundedText(rec.date, 40);
      const targetDays = sanitizeOptionalBoundedNumber(rec.targetDays, 0, 3650, 2);
      const actualDays = sanitizeOptionalBoundedNumber(rec.actualDays, 0, 3650, 2);
      const status = sanitizeBoundedText(rec.status, 80);
      return {
        id: sanitizeBoundedText(rec.id, 80) || `sla-${idx + 1}`,
        desc,
        ...(date ? { date } : {}),
        ...(targetDays !== undefined ? { targetDays } : {}),
        ...(actualDays !== undefined ? { actualDays } : {}),
        ...(status ? { status } : {}),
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
  const rtlStaff = sanitizeRtlStaffMonthData(obj.rtlStaff);
  const rtlSectionHead = sanitizeRtlSectionHeadMonthData(obj.rtlSectionHead);
  const nplStaff = sanitizeNplStaffMonthData(obj.nplStaff);

  let kpiSnapshotProjects: Project[] | undefined;
  if (Array.isArray(obj.kpiSnapshotProjects)) {
    kpiSnapshotProjects = obj.kpiSnapshotProjects
      .slice(0, 200)
      .map((item) => {
        const res = validateProjectPayloadWithReason(item);
        return res.ok ? compactProjectForKPISnapshot(res.project) : null;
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
    // Strictly push section filter into SQL and scope candidates to caller's access rights
    // so D1 reads ONLY the target section and crafted payloads cannot touch other sections.
    const sectionYearProjects = await fetchAllProjectsFromDb(db, cleanYear, section);
    const scopedHubCandidates = sectionYearProjects.filter((p) => {
      if (p.section !== section) return false;
      if (user.role === 'PIC / Staff') {
        const pics = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
        return pics.includes(cleanPic) || canViewProject(user, p);
      }
      return canViewProject(user, p);
    });

    const applied = applySelectiveHubSync(scopedHubCandidates, selectiveHubProjects, {
      picKey: cleanPic,
      section,
      year: cleanYear,
      solePicOnly: isSectionHeadImport,
      hubLinkMap,
      removeHubProjectIds,
      excludeHubProjectIds,
      allowDeleteStaleIpp: perms.canDeleteProject,
    });
    syncResult = {
      upsertedProjects: applied.upsertedProjects.filter((p) => p.section === section),
      removedStaleIds: perms.canDeleteProject ? applied.removedStaleIds : [],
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
  let rtlCulinaryCount = 0;
  let nplRecommendationCount = 0;
  let nplLaunchCount = 0;
  const isRtlImport = importScope === 'rtl-staff' || importScope === 'rtl-section-head';
  const isNplImport = importScope === 'npl-staff';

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
      ...(sanitized.rtlStaff ? { rtlStaff: sanitized.rtlStaff } : {}),
      ...(sanitized.rtlSectionHead ? { rtlSectionHead: sanitized.rtlSectionHead } : {}),
      ...(sanitized.nplStaff ? { nplStaff: sanitized.nplStaff } : {}),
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
    if (finalMonth.rtlSectionHead?.culinaryEntry) {
      const c = finalMonth.rtlSectionHead.culinaryEntry;
      if (c.specTitle || c.productSpec || c.actual !== null) {
        rtlCulinaryCount += 1;
      }
    }
    if (finalMonth.nplStaff) {
      nplRecommendationCount += (finalMonth.nplStaff.recommendations || []).length;
      nplLaunchCount += (finalMonth.nplStaff.launchEntries || []).length;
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

  const nextMonthsJson = JSON.stringify(nextMonths);
  const nextMonthsBytes = getUtf8ByteLength(nextMonthsJson);
  if (nextMonthsBytes > MAX_D1_KPI_MONTHS_JSON_BYTES) {
    return {
      ok: false,
      status: 413,
      error:
        projectSyncMode === 'kpi-snapshot'
          ? `Ukuran Snapshot KPI (${Math.round(nextMonthsBytes / 1024)} KB) melebihi batas aman database (${Math.round(MAX_D1_KPI_MONTHS_JSON_BYTES / 1024)} KB). Gunakan mode "KPI Saja" atau "Sinkronkan Terpilih ke Hub" agar data tersimpan aman.`
          : `Ukuran data KPI tahunan (${Math.round(nextMonthsBytes / 1024)} KB) melebihi batas aman database (${Math.round(MAX_D1_KPI_MONTHS_JSON_BYTES / 1024)} KB).`,
    };
  }

  const nextDoc: EmployeeYearKPIDoc = {
    id: docId,
    picKey: cleanPic,
    year: cleanYear,
    section,
    months: nextMonths,
    updatedAt: nowIso,
  };

  const upsertStmts: D1PreparedStatement[] = [];
  const deleteStmts: D1PreparedStatement[] = [];
  if (projectSyncMode === 'sync-selected') {
    for (const proj of syncResult.upsertedProjects) {
      upsertStmts.push(buildProjectUpsertStatement(db, proj, user.id, nowIso));
    }
    for (const staleId of syncResult.removedStaleIds) {
      // Defense-in-depth: ALWAYS scope stale deletes to the target section
      deleteStmts.push(
        db.prepare(`DELETE FROM projects WHERE id = ? AND section = ?`).bind(staleId, section)
      );
    }
  }
  upsertStmts.push(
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
      .bind(docId, cleanPic, cleanYear, section, nextMonthsJson, user.id, nowIso)
  );
  const yearStmt = buildEnsureYearStatement(db, cleanYear, nowIso);
  if (yearStmt) upsertStmts.push(yearStmt);
  upsertStmts.push(
    ...buildRevisionUpsertStatements(db, rev, nowIso, {
      domain: projectSyncMode === 'sync-selected' ? 'all' : 'kpis',
      year: cleanYear,
      alsoYears: true,
    })
  );

  // Atomic single-batch when <= 80 statements; otherwise ALL upserts commit BEFORE any stale delete
  await runAtomicUpsertThenDelete(db, upsertStmts, deleteStmts);

  const rtlOnGoingCount = isRtlImport
    ? validatedProjects.filter((p) => p.rtlMeta?.rtlStatus === 'ON GOING').length
    : 0;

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
    ...(isRtlImport ? { rtlOnGoingCount, rtlCulinaryCount } : {}),
    ...(isNplImport ? { nplRecommendationCount, nplLaunchCount } : {}),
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
