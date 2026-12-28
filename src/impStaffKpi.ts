import {
  BehaviorScores,
  EmployeeSupportData,
  ImpReportAccuracyEntry,
  ImpSensoryEntry,
  ImpSensoryResult,
  MonthData,
  Project,
  UserAccount,
} from './types';
import {
  MONTHS,
  diffCalendarDays,
  extractYearFromDate,
  getEffectiveProjectStatus,
  getMonthSupportData,
  isProjectIncludedInPicKPI,
  isValidISODate,
  normalizeActualDates,
  resolveProjectBriefingDate,
  resolveProjectCompletionDate,
  resolveProjectKpiDate,
} from './utils';

export type ImpStaffMetricKey =
  | 'benefit'
  | 'sensory'
  | 'speed'
  | 'productivity'
  | 'improvement'
  | 'sla'
  | 'compliance'
  | 'timeline'
  | 'reportAccuracy'
  | 'doc'
  | 'resp'
  | 'pos'
  | 'exc'
  | 'compas'
  | 'team';

export interface ImpStaffIndicatorSpec {
  key: Exclude<ImpStaffMetricKey, 'resp' | 'pos' | 'exc' | 'compas' | 'team'>;
  code: string;
  label: string;
  shortLabel: string;
  group: 'quality-ppri' | 'productivity-imp' | 'maintaining-std';
  subGroup?: 'basic-principle';
  weightPct: number; // e.g., 10, 15, 7.5, 5
  targetPct: number; // 100
  maxPoints: number; // weightPct * 0.8
}

export const IMP_STAFF_INDICATOR_SPECS: ImpStaffIndicatorSpec[] = [
  {
    key: 'benefit',
    code: '1a',
    label: 'a. Benefit of Product & Process Research Improvement',
    shortLabel: 'Benefit of PPRI',
    group: 'quality-ppri',
    weightPct: 10,
    targetPct: 100,
    maxPoints: 8,
  },
  {
    key: 'sensory',
    code: '1b',
    label: 'b. Uji Beda dan Uji Mutu Hedonik Level',
    shortLabel: 'Uji Beda & Hedonik',
    group: 'quality-ppri',
    weightPct: 10,
    targetPct: 100,
    maxPoints: 8,
  },
  {
    key: 'speed',
    code: '1c',
    label: 'c. Speed of Product & Process Research Improvement',
    shortLabel: 'Speed of PPRI',
    group: 'quality-ppri',
    weightPct: 10,
    targetPct: 100,
    maxPoints: 8,
  },
  {
    key: 'productivity',
    code: '2a',
    label: 'a. Productivity Level',
    shortLabel: 'Productivity (≥1/bln)',
    group: 'productivity-imp',
    weightPct: 15,
    targetPct: 100,
    maxPoints: 12,
  },
  {
    key: 'improvement',
    code: '2b',
    label: 'b. Improvement Level',
    shortLabel: 'Improvement (Kaizen)',
    group: 'productivity-imp',
    weightPct: 5,
    targetPct: 100,
    maxPoints: 4,
  },
  {
    key: 'sla',
    code: '2c',
    label: 'c. SLA',
    shortLabel: 'SLA',
    group: 'productivity-imp',
    weightPct: 10,
    targetPct: 100,
    maxPoints: 8,
  },
  {
    key: 'compliance',
    code: '3a',
    label: 'a. Sistem Compliance',
    shortLabel: 'Sistem Compliance',
    group: 'maintaining-std',
    weightPct: 15,
    targetPct: 100,
    maxPoints: 12,
  },
  {
    key: 'timeline',
    code: '3b1',
    label: 'b1. Timeline Accuracy',
    shortLabel: 'Timeline Accuracy',
    group: 'maintaining-std',
    subGroup: 'basic-principle',
    weightPct: 7.5,
    targetPct: 100,
    maxPoints: 6,
  },
  {
    key: 'reportAccuracy',
    code: '3b2',
    label: 'b2. Report Accuracy',
    shortLabel: 'Report Accuracy',
    group: 'maintaining-std',
    subGroup: 'basic-principle',
    weightPct: 7.5,
    targetPct: 100,
    maxPoints: 6,
  },
  {
    key: 'doc',
    code: '3c',
    label: 'c. Documentation & Filling (Audit Kuartalan)',
    shortLabel: 'Documentation & Filling',
    group: 'maintaining-std',
    weightPct: 10,
    targetPct: 100,
    maxPoints: 8,
  },
];

export const IMP_SENSORY_RESULT_OPTIONS: readonly ImpSensoryResult[] = [
  'Sama dengan Standar',
  'Lebih baik dari standar',
  'Tersedia hasil analisa',
  'Tidak sama dengan standar',
] as const;

export interface ImpComplianceStageDef {
  letter: string;
  label: string;
  stepIndex: number;
  fallbackStepIndex?: number;
}

/**
 * Exact 12 SOP PPRI stages (a..l) from Sheet `3. Maintaining PPRI System Std.`,
 * mapped cleanly to unique indices in Tracker `SLA_STEPS` (0..13) with zero collisions.
 */
export const IMP_COMPLIANCE_STAGES: readonly ImpComplianceStageDef[] = [
  { letter: 'a', label: 'a. Review PRF, Timeline, Planning', stepIndex: 1, fallbackStepIndex: 0 },
  { letter: 'b', label: 'b. Trial Intermediate Produk (Lab Scale)', stepIndex: 3 },
  { letter: 'c', label: 'c. Benchtop Produksi', stepIndex: 4 },
  { letter: 'd', label: 'd. Production Trial', stepIndex: 5 },
  { letter: 'e', label: 'e. Evaluasi Produk (Hasil Panel)', stepIndex: 6 },
  { letter: 'f', label: 'f. Benchtop Store', stepIndex: 7 },
  { letter: 'g', label: 'g. Update Komposisi', stepIndex: 8 },
  { letter: 'h', label: 'h. LHP/Summary Panel/ Summary Shelflife', stepIndex: 9 },
  { letter: 'i', label: 'i. Surat Informasi', stepIndex: 12 },
  { letter: 'j', label: 'j. Pengajuan Kode Barang', stepIndex: 10 },
  { letter: 'k', label: 'k. Rancangan Mutu Produksi', stepIndex: 11 },
  { letter: 'l', label: 'l. Rancangan Mutu Store', stepIndex: 13 },
] as const;

/**
 * Returns true for all `PIC / Staff` users belonging to Section `IMP`.
 * Automatically routes Aida, Rubiyatun, Yasmin, Tiara, and any future IMP PIC/Staff
 * to the 10-indicator IMP PPRI format.
 */
export function isImpStaffUser(user?: UserAccount | null): boolean {
  return Boolean(user && user.role === 'PIC / Staff' && user.section === 'IMP');
}

export function normalizeImpSensoryResult(raw: unknown): ImpSensoryResult | null {
  const cleaned = String(raw ?? '').trim().toLowerCase();
  if (!cleaned) return null;
  if (cleaned === 'sama dengan standar' || cleaned.includes('sama dengan standar')) {
    if (cleaned.includes('tidak')) return 'Tidak sama dengan standar';
    return 'Sama dengan Standar';
  }
  if (cleaned.includes('lebih baik')) return 'Lebih baik dari standar';
  if (cleaned.includes('tersedia hasil analisa') || cleaned.includes('hasil analisa')) {
    return 'Tersedia hasil analisa';
  }
  if (cleaned.includes('tidak sama') || cleaned.includes('berbeda') || cleaned.includes('kurang')) {
    return 'Tidak sama dengan standar';
  }
  return null;
}

/**
 * Index = 1 for "Sama dengan Standar", "Lebih baik dari standar", "Tersedia hasil analisa";
 * Index = 0 for "Tidak sama dengan standar".
 */
export function getImpSensoryIndex(result: string | null | undefined): 0 | 1 | null {
  const normalized = normalizeImpSensoryResult(result);
  if (!normalized) return null;
  return normalized === 'Tidak sama dengan standar' ? 0 : 1;
}

export interface ImpResolvedStageCheck {
  stage: ImpComplianceStageDef;
  targetDate: string;
  actualDate: string;
  index: 0 | 1;
}

/**
 * Returns true if a project is explicitly marked as DUPLICATE (excluded from IMP IPP).
 */
export function isImpDuplicateProject(project: Project): boolean {
  const notes = String(project.notes || '').trim();
  const targetNote = String(project.targetNote || '').trim();
  return (
    /\bduplicate\b|\bduplikat\b/i.test(targetNote) ||
    /^(?:status\s*:\s*)?(?:duplicate|duplikat)\b/i.test(notes)
  );
}

/**
 * Resolves the genuine actual completion/close date for an IMP project (Excel col AG):
 * 1. Explicit `project.actualCloseDate` (col AG)
 * 2. Highest non-skipped completed stage date in `project.actualDates`
 * NEVER falls back to `targetPenyelesaian` so target dates are never fabricated as actuals.
 */
export function resolveImpActualCloseDate(project: Project): string {
  if (project.actualCloseDate && isValidISODate(project.actualCloseDate)) {
    return project.actualCloseDate.slice(0, 10);
  }
  const actuals = normalizeActualDates(project.actualDates);
  const skipped = project.skippedSteps || {};
  for (let i = 13; i >= 0; i--) {
    if (!skipped[i] && actuals[i] && isValidISODate(actuals[i])) {
      return actuals[i].slice(0, 10);
    }
  }
  return '';
}

/**
 * Resolves the effective IMP Extended Process target date:
 * Prioritizes Target Perubahan (col Z: latest extend revisedTarget or `targetPenyelesaian`),
 * falling back to Target Awal (col Y: `initialTargetDate`).
 */
export function resolveImpTargetEndDate(project: Project): string {
  if (Array.isArray(project.extendHistory) && project.extendHistory.length > 0) {
    for (let i = project.extendHistory.length - 1; i >= 0; i--) {
      const ext = project.extendHistory[i];
      if (ext.revisedTarget && isValidISODate(ext.revisedTarget)) {
        return ext.revisedTarget.slice(0, 10);
      }
      if (ext.targetDate && isValidISODate(ext.targetDate)) {
        return ext.targetDate.slice(0, 10);
      }
    }
  }
  if (project.targetPenyelesaian && isValidISODate(project.targetPenyelesaian)) {
    return project.targetPenyelesaian.slice(0, 10);
  }
  if (project.initialTargetDate && isValidISODate(project.initialTargetDate)) {
    return project.initialTargetDate.slice(0, 10);
  }
  return '';
}

/**
 * Extracts active SOP compliance stage checks (both target & actual ISO date present)
 * for a project using the 12 IMP PPRI stages.
 * For multi-extend projects, merges stage target dates from the latest approved extend revision
 * before comparing against each stage's actual date.
 */
export function resolveImpProjectComplianceStages(project: Project): ImpResolvedStageCheck[] {
  const actualMap = normalizeActualDates(project.actualDates);
  const targetMap: Record<number, string> = { ...(project.targetDates || {}) };
  if (Array.isArray(project.extendHistory)) {
    for (const ext of project.extendHistory) {
      if (ext.targetDates) {
        for (const [k, v] of Object.entries(ext.targetDates)) {
          const idxNum = Number(k);
          if (Number.isFinite(idxNum) && v && isValidISODate(v)) {
            targetMap[idxNum] = v.slice(0, 10);
          }
        }
      }
    }
  }
  const skipped = project.skippedSteps || {};
  const results: ImpResolvedStageCheck[] = [];

  for (const stage of IMP_COMPLIANCE_STAGES) {
    const primaryIdx = stage.stepIndex;
    let idx = primaryIdx;
    let tDate = !skipped[primaryIdx] ? targetMap[primaryIdx] : undefined;
    let aDate = !skipped[primaryIdx] ? actualMap[primaryIdx] : undefined;

    if (
      (!tDate || !aDate) &&
      typeof stage.fallbackStepIndex === 'number' &&
      !skipped[stage.fallbackStepIndex]
    ) {
      const ft = targetMap[stage.fallbackStepIndex];
      const fa = actualMap[stage.fallbackStepIndex];
      if (ft && fa && isValidISODate(ft) && isValidISODate(fa)) {
        idx = stage.fallbackStepIndex;
        tDate = ft;
        aDate = fa;
      }
    }

    if (skipped[idx]) continue;
    if (tDate && aDate && isValidISODate(tDate) && isValidISODate(aDate)) {
      const tIso = tDate.slice(0, 10);
      const aIso = aDate.slice(0, 10);
      results.push({
        stage,
        targetDate: tIso,
        actualDate: aIso,
        index: aIso <= tIso ? 1 : 0,
      });
    }
  }

  return results;
}

export interface ImpResolvedProject {
  project: Project;
  monthIndex: number; // 0..11
  monthKey: string; // 'Jan'..'Dec'
  targetEndDate: string;
  actualEndDate: string;
  stdDays: number | null;
  actualDays: number | null;
  speedIndex: 0 | 1;
  timelineIndex: 0 | 1;
  complianceStages: ImpResolvedStageCheck[];
}

export function selectImpStaffClosedProjects(
  projects: Project[],
  picKey: string,
  year: string,
  upToMonth = 12
): ImpResolvedProject[] {
  const normPic = picKey.trim().toUpperCase();
  const clampedMonth = Math.max(1, Math.min(12, Math.round(upToMonth || 12)));
  const items: ImpResolvedProject[] = [];

  for (const p of projects) {
    if (isImpDuplicateProject(p)) continue;

    const effectiveStatus = getEffectiveProjectStatus(p);
    // Hold/Cancel remains counted as Closed in IMP IPP per user rule; On-Going / Overdue are strictly excluded
    if (effectiveStatus !== 'Completed' && effectiveStatus !== 'Hold/Cancel') continue;
    if (!isProjectIncludedInPicKPI(p, normPic)) continue;

    const actualCloseDate = resolveImpActualCloseDate(p);
    const hasExplicitIppMonth = Boolean(p.ippMonth && /^\d{4}-\d{2}$/.test(p.ippMonth.trim()));

    // Completed projects require 100% progress.
    if (effectiveStatus === 'Completed' && (Number(p.progress) || 0) < 100) {
      continue;
    }

    // monthKey prioritizes actualCloseDate (col AG / stage actualDates) first, then explicit ippMonth,
    // and safely falls back to targetPenyelesaian (resolveProjectKpiDate) for legacy Completed (100%)
    // or Hold/Cancel Project Hub records that were saved before actualCloseDate existed.
    let groupingDate = '';
    if (actualCloseDate) {
      groupingDate = actualCloseDate;
    } else if (hasExplicitIppMonth) {
      groupingDate = `${p.ippMonth!.trim()}-01`;
    } else {
      groupingDate = resolveProjectKpiDate(p);
    }
    if (!groupingDate) continue;

    const pYear = extractYearFromDate(groupingDate) || p.year || '';
    if (year && year !== 'All' && pYear !== year) continue;

    const monthNum = Number(groupingDate.slice(5, 7));
    if (!Number.isFinite(monthNum) || monthNum < 1 || monthNum > clampedMonth) continue;

    // Extended Process rule: Target Perubahan (col Z) takes priority, fallback to Target Awal (col Y)
    const targetEndDate = resolveImpTargetEndDate(p);
    // Never copy Target into Actual!
    const actualEndDate = actualCloseDate;

    const briefingDate = resolveProjectBriefingDate(p);
    const hasExplicitSpeed =
      typeof p.ippSpeedStdDays === 'number' &&
      Number.isFinite(p.ippSpeedStdDays) &&
      typeof p.ippSpeedActualDays === 'number' &&
      Number.isFinite(p.ippSpeedActualDays);

    const rawStdDays = hasExplicitSpeed
      ? p.ippSpeedStdDays!
      : diffCalendarDays(briefingDate, targetEndDate);
    const rawActualDays = hasExplicitSpeed
      ? p.ippSpeedActualDays!
      : actualEndDate
        ? diffCalendarDays(briefingDate, actualEndDate)
        : null;
    const stdDays = rawStdDays !== null ? Math.max(0, rawStdDays) : null;
    const actualDays = rawActualDays !== null ? Math.max(0, rawActualDays) : null;

    const timelineDiff =
      targetEndDate && actualEndDate ? diffCalendarDays(targetEndDate, actualEndDate) : null;
    const timelineIndex: 0 | 1 = timelineDiff !== null && timelineDiff > 0 ? 0 : 1;

    // Handle 0/0 days (e.g. hand-over PPR-36) cleanly as 100% / Indeks = 1
    const speedIndex: 0 | 1 =
      stdDays !== null && actualDays !== null
        ? actualDays === 0 && stdDays === 0
          ? 1
          : actualDays <= stdDays
            ? 1
            : 0
        : timelineIndex;

    items.push({
      project: p,
      monthIndex: monthNum - 1,
      monthKey: MONTHS[monthNum - 1],
      targetEndDate,
      actualEndDate,
      stdDays,
      actualDays,
      speedIndex,
      timelineIndex,
      complianceStages: resolveImpProjectComplianceStages(p),
    });
  }

  return items.sort((a, b) => {
    if (a.monthIndex !== b.monthIndex) return a.monthIndex - b.monthIndex;
    const codeCmp = (a.project.kodeProject || '').localeCompare(b.project.kodeProject || '');
    if (codeCmp !== 0) return codeCmp;
    return a.project.namaProject.localeCompare(b.project.namaProject);
  });
}

export interface ImpMetricCell {
  /** Monthly raw achievement (0..100%) for this month only, or null if blank */
  monthlyPct: number | null;
  /** Cumulative YTD Actual (0..100%) as displayed in Scorecard Actual column, or null if blank */
  actualPct: number | null;
  /** % Ach = Actual / Target (0..100+%), or null if blank */
  achPct: number | null;
  /** Weighted IPP Value points (e.g. 8.00, 6.67), or null if blank */
  value: number | null;
  /** Formatted string for display (e.g. "90.3%" or "—") */
  actualLabel: string;
  achLabel: string;
  valueLabel: string;
}

export interface ImpStaffMonthlyKPI {
  monthKey: string;
  monthIndex: number; // 0..11
  closedProjectCount: number;
  sensoryCount: number;
  reportDocCount: number;
  kaizenCount: number;
  slaCount: number;
  complianceActiveStageCount: number;
  complianceOnTimeStageCount: number;
  metrics: Record<ImpStaffMetricKey, ImpMetricCell>;
  goalsScore: number;
  behaviorScore: number;
  totalScore: number;
  hasAnyGoalsData: boolean;
  hasAnyBehaviorData: boolean;
  hasAnyData: boolean;
  populatedGoalsCount: number;
}

function makeBlankMetricCell(): ImpMetricCell {
  return {
    monthlyPct: null,
    actualPct: null,
    achPct: null,
    value: null,
    actualLabel: '—',
    achLabel: '—',
    valueLabel: '—',
  };
}

function makeMetricCell(
  monthlyRatio: number | null,
  ytdRatio: number | null,
  weightFraction: number,
  categoryWeight: number
): ImpMetricCell {
  if (ytdRatio === null) return makeBlankMetricCell();
  const actualPct = ytdRatio * 100;
  // Lampiran A: % Ach = MIN(1, Actual / Target); Value = % Ach * Bobot * CategoryWeight * 100
  const cappedRatio = Math.max(0, Math.min(1, ytdRatio));
  const achPct = cappedRatio * 100;
  const value = cappedRatio * weightFraction * categoryWeight * 100;
  return {
    monthlyPct: monthlyRatio !== null ? monthlyRatio * 100 : null,
    actualPct,
    achPct,
    value,
    actualLabel: `${actualPct.toFixed(1)}%`,
    achLabel: `${achPct.toFixed(1)}%`,
    valueLabel: value.toFixed(2),
  };
}

/**
 * Resolves the sensory entries list for an IMP staff member in a specific month.
 * Primary source: `monthData.impStaff.sensoryEntries` (dedicated Support Data IMP table).
 * Fallback for manual Tracker usage when `impStaff` hasn't been configured yet:
 * closed projects in that month that carry an explicit `sensoricResult`.
 */
export function resolveImpSensoryEntriesForMonth(
  monthData: MonthData | undefined,
  monthProjects: ImpResolvedProject[]
): ImpSensoryEntry[] {
  const explicit = monthData?.impStaff?.sensoryEntries;
  if (Array.isArray(explicit) && explicit.length > 0) {
    return explicit.filter((e) => e.testName.trim().length > 0 || Boolean(e.result));
  }
  // If impStaff exists with explicit empty sensoryEntries array, respect it (don't fabricate rows)
  if (monthData?.impStaff && Array.isArray(monthData.impStaff.sensoryEntries)) {
    return [];
  }
  const fallback: ImpSensoryEntry[] = [];
  monthProjects.forEach((item, idx) => {
    const normalized = normalizeImpSensoryResult(item.project.sensoricResult);
    if (normalized) {
      fallback.push({
        id: `fallback-sens-${item.project.id || idx}`,
        testName: item.project.namaProject,
        result: normalized,
      });
    }
  });
  return fallback;
}

/**
 * Resolves Report Accuracy (3b2) entries for an IMP staff member in a specific month.
 * Primary source: `monthData.impStaff.reportAccuracyEntries`.
 * Fallback when not explicitly populated: `reportDocuments` on closed projects in that month.
 */
export function resolveImpReportAccuracyEntriesForMonth(
  monthData: MonthData | undefined,
  monthProjects: ImpResolvedProject[]
): ImpReportAccuracyEntry[] {
  const explicit = monthData?.impStaff?.reportAccuracyEntries;
  if (Array.isArray(explicit) && explicit.length > 0) {
    return explicit.filter((e) => e.documentName.trim().length > 0);
  }
  if (monthData?.impStaff && Array.isArray(monthData.impStaff.reportAccuracyEntries)) {
    return [];
  }
  const fallback: ImpReportAccuracyEntry[] = [];
  monthProjects.forEach((item) => {
    const docs = (item.project.reportDocuments || []).filter((d) => d.name.trim().length > 0);
    if (docs.length > 0) {
      docs.forEach((d, idx) => {
        fallback.push({
          id: d.id || `fallback-doc-${item.project.id}-${idx}`,
          documentName: d.name,
          revisions: Math.max(0, Math.round(Number(d.revisions) || 0)),
        });
      });
    } else if (typeof item.project.documentRevisions === 'number') {
      fallback.push({
        id: `fallback-doc-${item.project.id}`,
        documentName: `LHP - ${item.project.namaProject}`,
        revisions: Math.max(0, Math.round(item.project.documentRevisions)),
      });
    }
  });
  return fallback;
}

/**
 * Resolves the 4 quarterly audit values (Q1..Q4, each in ratio 0..1 or null if pending/empty).
 * Q1 = Jan–Mar, Q2 = Apr–Jun, Q3 = Jul–Sep, Q4 = Okt–Des.
 */
export function resolveImpQuarterlyAuditRatios(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string
): (number | null)[] {
  const quarters: [number, number, number][] = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [9, 10, 11],
  ];

  return quarters.map((monthIndices) => {
    // Check explicit impStaff.docAuditScore first (first month of quarter takes precedence, then any month in quarter)
    for (const mIdx of monthIndices) {
      const mData = getMonthSupportData(manualKPIs, picKey, year, MONTHS[mIdx]);
      const explicit = mData?.impStaff?.docAuditScore;
      if (typeof explicit === 'number' && Number.isFinite(explicit)) {
        return Math.max(0, Math.min(1, explicit / 100));
      }
    }
    // Fallback to legacy docScore > 0 (0 means pending/empty in IMP PPRI)
    for (const mIdx of monthIndices) {
      const mData = getMonthSupportData(manualKPIs, picKey, year, MONTHS[mIdx]);
      const legacy = Number(mData?.docScore || 0);
      if (Number.isFinite(legacy) && legacy > 0) {
        return Math.max(0, Math.min(1, legacy / 100));
      }
    }
    return null;
  });
}

function avgOfNumbers(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/**
 * Computes the complete 12-month IMP PPRI Scorecard (Jan–Des, full-year YTD without July reset),
 * matching Rubiyatun's 2026 IPP formulas 1:1.
 *
 * Key Excel Opsi A rule:
 * - If a month's own Achievement `J` is empty (`null`), its YTD `L` is also empty (`null`)
 *   so the Scorecard cell stays blank (e.g., Audit Q2–Q4 empty, Dec partial = 19.22).
 * - When `J` is populated, `L = AVERAGE(all populated J from Jan..m)` (month-weighted YTD).
 */
export function buildImpStaffMonthlyKPI(
  projects: Project[],
  picKey: string,
  manualKPIs: Record<string, EmployeeSupportData>,
  year: string,
  monthsOrder: string[] = MONTHS
): Record<string, ImpStaffMonthlyKPI> {
  const normPic = picKey.trim().toUpperCase();
  const resolvedProjects = selectImpStaffClosedProjects(projects, normPic, year, 12);
  const projectsByMonth: ImpResolvedProject[][] = Array.from({ length: 12 }, () => []);
  resolvedProjects.forEach((item) => {
    projectsByMonth[item.monthIndex].push(item);
  });

  const quarterAuditRatios = resolveImpQuarterlyAuditRatios(manualKPIs, normPic, year);
  // Quarterly YTD ratios (Sheet 3 L578:L581 = IF(J="","",AVERAGE($J$578:J)))
  const quarterAuditYtd: (number | null)[] = [null, null, null, null];
  const populatedQuarterVals: number[] = [];
  for (let q = 0; q < 4; q++) {
    const qVal = quarterAuditRatios[q];
    if (qVal !== null) {
      populatedQuarterVals.push(qVal);
      quarterAuditYtd[q] = avgOfNumbers(populatedQuarterVals);
    } else {
      quarterAuditYtd[q] = null;
    }
  }

  // Track populated monthly achievements (Jan..Dec) per indicator for month-weighted YTD
  const populatedHistory: Record<
    'benefit' | 'sensory' | 'speed' | 'productivity' | 'improvement' | 'sla' | 'compliance' | 'timeline' | 'reportAccuracy',
    number[]
  > = {
    benefit: [],
    sensory: [],
    speed: [],
    productivity: [],
    improvement: [],
    sla: [],
    compliance: [],
    timeline: [],
    reportAccuracy: [],
  };

  const results: Record<string, ImpStaffMonthlyKPI> = {};

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const monthKey = monthsOrder[mIdx] || MONTHS[mIdx];
    const mData = getMonthSupportData(manualKPIs, normPic, year, monthKey);
    const mProjects = projectsByMonth[mIdx];

    // 1a. Benefit (min 1 closed project/month -> 100%, empty -> null)
    const benefitMonthly: number | null = mProjects.length > 0 ? 1 : null;
    let benefitYtd: number | null = null;
    if (benefitMonthly !== null) {
      populatedHistory.benefit.push(benefitMonthly);
      benefitYtd = avgOfNumbers(populatedHistory.benefit);
    }

    // 1b. Uji Beda & Uji Mutu Hedonik (Support Data IMP table)
    const sensoryEntries = resolveImpSensoryEntriesForMonth(mData, mProjects);
    const sensoryIndices = sensoryEntries
      .map((e) => getImpSensoryIndex(e.result))
      .filter((v): v is 0 | 1 => v !== null);
    const sensoryMonthly = avgOfNumbers(sensoryIndices);
    let sensoryYtd: number | null = null;
    if (sensoryMonthly !== null) {
      populatedHistory.sensory.push(sensoryMonthly);
      sensoryYtd = avgOfNumbers(populatedHistory.sensory);
    }

    // 1c. Speed of PPRI
    const speedMonthly =
      mProjects.length > 0
        ? avgOfNumbers(mProjects.map((item) => item.speedIndex))
        : null;
    let speedYtd: number | null = null;
    if (speedMonthly !== null) {
      populatedHistory.speed.push(speedMonthly);
      speedYtd = avgOfNumbers(populatedHistory.speed);
    }

    // 2a. Productivity Level (IMP standard: >= 1 closed project/month = 100%, empty = null)
    const prodMonthly: number | null = mProjects.length > 0 ? (mProjects.length >= 1 ? 1 : 0) : null;
    let prodYtd: number | null = null;
    if (prodMonthly !== null) {
      populatedHistory.productivity.push(prodMonthly);
      prodYtd = avgOfNumbers(populatedHistory.productivity);
    }

    // 2b. Improvement Level (Kaizen >= 1/month = 100%, empty = null)
    const validKaizen = (mData?.kaizenEntries || []).filter((k) => k.desc.trim().length > 0);
    const impMonthly: number | null = validKaizen.length > 0 ? 1 : null;
    let impYtd: number | null = null;
    if (impMonthly !== null) {
      populatedHistory.improvement.push(impMonthly);
      impYtd = avgOfNumbers(populatedHistory.improvement);
    }

    // 2c. SLA (>= 1/month = 100%, empty = null)
    const validSla = (mData?.slaEntries || []).filter((s) => s.desc.trim().length > 0);
    const slaMonthly: number | null = validSla.length > 0 ? 1 : null;
    let slaYtd: number | null = null;
    if (slaMonthly !== null) {
      populatedHistory.sla.push(slaMonthly);
      slaYtd = avgOfNumbers(populatedHistory.sla);
    }

    // 3a. Sistem Compliance (month-weighted YTD of active SOP stages across month's closed projects)
    const allStageIndices: number[] = [];
    mProjects.forEach((item) => {
      item.complianceStages.forEach((st) => allStageIndices.push(st.index));
    });
    const complianceMonthly = avgOfNumbers(allStageIndices);
    let complianceYtd: number | null = null;
    if (complianceMonthly !== null) {
      populatedHistory.compliance.push(complianceMonthly);
      complianceYtd = avgOfNumbers(populatedHistory.compliance);
    }

    // 3b1. Timeline Accuracy
    const timelineMonthly =
      mProjects.length > 0
        ? avgOfNumbers(mProjects.map((item) => item.timelineIndex))
        : null;
    let timelineYtd: number | null = null;
    if (timelineMonthly !== null) {
      populatedHistory.timeline.push(timelineMonthly);
      timelineYtd = avgOfNumbers(populatedHistory.timeline);
    }

    // 3b2. Report Accuracy (<= 2 revisions -> 1, > 2 -> 0)
    const reportEntries = resolveImpReportAccuracyEntriesForMonth(mData, mProjects);
    const reportIndices = reportEntries.map((d) => (Number(d.revisions) <= 2 ? 1 : 0));
    const reportMonthly = avgOfNumbers(reportIndices);
    let reportYtd: number | null = null;
    if (reportMonthly !== null) {
      populatedHistory.reportAccuracy.push(reportMonthly);
      reportYtd = avgOfNumbers(populatedHistory.reportAccuracy);
    }

    // 3c. Documentation & Filling (Quarterly Q1..Q4, empty quarter stays blank)
    const qIndex = Math.floor(mIdx / 3);
    const docMonthly = quarterAuditRatios[qIndex];
    const docYtd = quarterAuditYtd[qIndex];

    // Behavior Review (20%): blank if 0/unrated (matches Rubi IPP R_02 where Behavior is blank -> 0)
    const beh: BehaviorScores = mData?.behavior || {
      resp: 0,
      pos: 0,
      exc: 0,
      compas: 0,
      team: 0,
    };
    const makeBehaviorMetric = (rawVal: number): ImpMetricCell => {
      const safe = Number(rawVal) || 0;
      if (safe <= 0) return makeBlankMetricCell();
      const ratio = Math.max(0, Math.min(1, safe / 100));
      return makeMetricCell(ratio, ratio, 0.2, 0.2);
    };

    const metrics: Record<ImpStaffMetricKey, ImpMetricCell> = {
      benefit: makeMetricCell(benefitMonthly, benefitYtd, 0.1, 0.8),
      sensory: makeMetricCell(sensoryMonthly, sensoryYtd, 0.1, 0.8),
      speed: makeMetricCell(speedMonthly, speedYtd, 0.1, 0.8),
      productivity: makeMetricCell(prodMonthly, prodYtd, 0.15, 0.8),
      improvement: makeMetricCell(impMonthly, impYtd, 0.05, 0.8),
      sla: makeMetricCell(slaMonthly, slaYtd, 0.1, 0.8),
      compliance: makeMetricCell(complianceMonthly, complianceYtd, 0.15, 0.8),
      timeline: makeMetricCell(timelineMonthly, timelineYtd, 0.075, 0.8),
      reportAccuracy: makeMetricCell(reportMonthly, reportYtd, 0.075, 0.8),
      doc: makeMetricCell(docMonthly, docYtd, 0.1, 0.8),
      resp: makeBehaviorMetric(beh.resp),
      pos: makeBehaviorMetric(beh.pos),
      exc: makeBehaviorMetric(beh.exc),
      compas: makeBehaviorMetric(beh.compas),
      team: makeBehaviorMetric(beh.team),
    };

    const goalKeys: ImpStaffMetricKey[] = [
      'benefit',
      'sensory',
      'speed',
      'productivity',
      'improvement',
      'sla',
      'compliance',
      'timeline',
      'reportAccuracy',
      'doc',
    ];
    const behKeys: ImpStaffMetricKey[] = ['resp', 'pos', 'exc', 'compas', 'team'];

    let goalsScore = 0;
    let populatedGoalsCount = 0;
    goalKeys.forEach((k) => {
      const v = metrics[k].value;
      if (v !== null) {
        goalsScore += v;
        populatedGoalsCount += 1;
      }
    });

    let behaviorScore = 0;
    let hasAnyBehaviorData = false;
    behKeys.forEach((k) => {
      const v = metrics[k].value;
      if (v !== null) {
        behaviorScore += v;
        hasAnyBehaviorData = true;
      }
    });

    const hasAnyGoalsData = populatedGoalsCount > 0;
    const totalScore = goalsScore + behaviorScore;

    results[monthKey] = {
      monthKey,
      monthIndex: mIdx,
      closedProjectCount: mProjects.length,
      sensoryCount: sensoryEntries.length,
      reportDocCount: reportEntries.length,
      kaizenCount: validKaizen.length,
      slaCount: validSla.length,
      complianceActiveStageCount: allStageIndices.length,
      complianceOnTimeStageCount: allStageIndices.filter((x) => x === 1).length,
      metrics,
      goalsScore,
      behaviorScore,
      totalScore,
      hasAnyGoalsData,
      hasAnyBehaviorData,
      hasAnyData: hasAnyGoalsData || hasAnyBehaviorData,
      populatedGoalsCount,
    };
  }

  return results;
}
