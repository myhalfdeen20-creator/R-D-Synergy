import {
  CostTrialEntry,
  EmployeeSupportData,
  MonthData,
  Project,
  UserAccount,
} from './types';
import {
  MONTHS,
  diffCalendarDays,
  extractPICs,
  extractYearFromDate,
  getDefaultTargetDates,
  getEffectiveProjectStatus,
  getMonthSupportData,
  isProjectIncludedInPicKPI,
  isValidISODate,
  normalizeActualDates,
  resolveProjectBriefingDate,
  resolveProjectCompletionDate,
  resolveProjectKpiDate,
} from './utils';

export { resolveProjectBriefingDate };

export const IPP_MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const IPP_SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Juni',
  'Juli',
  'Aug',
  'Sept',
  'Okt',
  'Nov',
  'Des',
] as const;

function getMonthNumber(iso?: string): number {
  if (!iso || !isValidISODate(iso)) return 0;
  return Number(iso.slice(5, 7));
}

/**
 * Resolves a valid Excel worksheet name (<= 31 chars, no invalid chars)
 * tailored to the employee's Jabatan/position (e.g. "Sr Staff", "MTPP Section Head").
 */
export function resolveIppSummarySheetName(
  employee?: Pick<UserAccount, 'title' | 'role' | 'picKey'>,
  fallbackPicKey?: string
): string {
  const rawTitle = (employee?.title || '').trim();
  const rawRole = (employee?.role || '').trim();

  let candidate = rawTitle || rawRole || fallbackPicKey || 'Sr Staff';

  // Common R&D long title convention: "Machine, Tools, Plant, Packaging Sr Staff" -> "Sr Staff"
  if (/\bsr\.?\s*staff\b/i.test(candidate) && candidate.length > 31) {
    candidate = 'Sr Staff';
  } else if (/\bsection\s*head\b/i.test(candidate) && candidate.length > 31) {
    candidate = 'Section Head';
  } else if (/\bmanager\b/i.test(candidate) && candidate.length > 31) {
    candidate = 'Manager R&D';
  }

  // Strip invalid Excel worksheet characters: \ / ? * [ ] :
  const sanitized = candidate
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/·/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31)
    .trim();

  return sanitized || 'Sr Staff';
}

export interface ResolvedIppProject {
  project: Project;
  completionDate: string; // YYYY-MM-DD
  completionMonth: number; // 1..12
  completionYear: string;
  initialTargetDate: string; // YYYY-MM-DD
  briefingDate: string; // YYYY-MM-DD
  stdDurationDays: number | null;
  actualDurationDays: number | null;
  timelineIndex: 0 | 1;
  speedIndex: 0 | 1;
  actualDatesMap: Record<number, string>;
  plannedDatesMap: Record<number, string>;
}

/**
 * Resolves actual completion date from highest completed non-skipped stage date,
 * falling back to targetPenyelesaian if stage actualDates are absent.
 * Delegates to the shared canonical helper in `utils.ts`.
 */
export function resolveProjectActualCompletionDate(project: Project): string {
  return resolveProjectCompletionDate(project);
}

/**
 * Selects Closed (Completed + Hold/Cancel) projects belonging to `picKey` within `year`
 * and `1..upToMonth`, grouped by `targetPenyelesaian` month (1:1 with in-app KPI & SupportDataForm),
 * ordered chronologically by target month, completion date, and project code.
 */
export function selectIppProjects(
  projects: Project[],
  picKey: string,
  year: string,
  upToMonth: number
): ResolvedIppProject[] {
  const normPic = picKey.trim().toUpperCase();
  const clampedMonth = Math.max(1, Math.min(12, Math.round(upToMonth || 12)));
  const results: ResolvedIppProject[] = [];

  for (const p of projects) {
    const effectiveStatus = getEffectiveProjectStatus(p);
    if (effectiveStatus !== 'Completed' && effectiveStatus !== 'Hold/Cancel') continue;
    if (!isProjectIncludedInPicKPI(p, normPic)) continue;

    const kpiDate = resolveProjectKpiDate(p);
    if (!kpiDate) continue;

    const completionYear = extractYearFromDate(kpiDate) || p.year || '';
    if (year && year !== 'All' && completionYear !== year) continue;

    const completionMonth = getMonthNumber(kpiDate);
    if (completionMonth < 1 || completionMonth > clampedMonth) continue;

    const completionDate = resolveProjectActualCompletionDate(p) || kpiDate;

    const initialTargetDate =
      p.initialTargetDate && isValidISODate(p.initialTargetDate)
        ? p.initialTargetDate.slice(0, 10)
        : p.targetPenyelesaian && isValidISODate(p.targetPenyelesaian)
        ? p.targetPenyelesaian.slice(0, 10)
        : completionDate;

    const briefingDate = resolveProjectBriefingDate(p);
    const hasExplicitSpeed =
      typeof p.ippSpeedStdDays === 'number' &&
      Number.isFinite(p.ippSpeedStdDays) &&
      typeof p.ippSpeedActualDays === 'number' &&
      Number.isFinite(p.ippSpeedActualDays);
    const stdDurationDays = hasExplicitSpeed
      ? p.ippSpeedStdDays!
      : diffCalendarDays(briefingDate, initialTargetDate);
    const actualDurationDays = hasExplicitSpeed
      ? p.ippSpeedActualDays!
      : diffCalendarDays(briefingDate, completionDate);

    const timelineDiff = diffCalendarDays(initialTargetDate, completionDate);
    const timelineIndex: 0 | 1 = timelineDiff !== null && timelineDiff > 0 ? 0 : 1;

    const speedIndex: 0 | 1 =
      stdDurationDays !== null && actualDurationDays !== null
        ? actualDurationDays <= stdDurationDays
          ? 1
          : 0
        : timelineIndex;

    const actualDatesMap = normalizeActualDates(p.actualDates);
    const defaultTargetDates = getDefaultTargetDates(p.targetPenyelesaian);
    const plannedDatesMap: Record<number, string> = {};
    for (let i = 0; i < 14; i++) {
      const initD = p.initialTargetDates?.[i];
      const targD = p.targetDates?.[i];
      if (initD && isValidISODate(initD)) plannedDatesMap[i] = initD.slice(0, 10);
      else if (targD && isValidISODate(targD)) plannedDatesMap[i] = targD.slice(0, 10);
      else if (actualDatesMap[i] && defaultTargetDates[i] && isValidISODate(defaultTargetDates[i])) {
        plannedDatesMap[i] = defaultTargetDates[i].slice(0, 10);
      }
    }

    results.push({
      project: p,
      completionDate,
      completionMonth,
      completionYear,
      initialTargetDate,
      briefingDate,
      stdDurationDays,
      actualDurationDays,
      timelineIndex,
      speedIndex,
      actualDatesMap,
      plannedDatesMap,
    });
  }

  results.sort((a, b) => {
    if (a.completionMonth !== b.completionMonth) return a.completionMonth - b.completionMonth;
    if (a.completionDate !== b.completionDate) return a.completionDate.localeCompare(b.completionDate);
    return (a.project.kodeProject || '').localeCompare(b.project.kodeProject || '');
  });

  return results;
}

export interface MonthlyCostTrialSummary {
  month: number; // 1..12
  monthName: string;
  total: number;
}

/**
 * Merges user-saved Cost Trial entries for a month with any Completed projects from that month
 * not yet recorded (as blank templates ready for manual input in Excel).
 */
export function buildMonthlyCostTrialBlocks(
  monthData: MonthData | undefined,
  monthProjects: ResolvedIppProject[]
): CostTrialEntry[] {
  const saved: CostTrialEntry[] = (monthData?.costTrials || []).map((entry) => ({
    ...entry,
    materials: entry.materials ? entry.materials.map((m) => ({ ...m })) : [],
  }));

  const coveredCodes = new Set(
    saved.map((e) => (e.projectCode || '').trim().toUpperCase()).filter(Boolean)
  );
  const coveredNames = new Set(
    saved.map((e) => e.projectName.trim().toUpperCase()).filter(Boolean)
  );

  for (const item of monthProjects) {
    const code = (item.project.kodeProject || '').trim().toUpperCase();
    const cleanName = item.project.namaProject.replace(/ — /g, ' ').trim();
    if ((code && coveredCodes.has(code)) || coveredNames.has(cleanName.toUpperCase())) {
      continue;
    }
    saved.push({
      id: `auto-${item.project.id}`,
      projectCode: item.project.kodeProject,
      projectName: cleanName,
      materials: [
        { id: `m1-${item.project.id}`, name: '', qty: '', unit: '', totalPrice: 0, note: '' },
        { id: `m2-${item.project.id}`, name: '', qty: '', unit: '', totalPrice: 0, note: '' },
      ],
    });
  }

  return saved;
}

export function computeMonthlyCostTrialTotals(
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string,
  upToMonth: number
): MonthlyCostTrialSummary[] {
  const ippProjects = selectIppProjects(projects, picKey, year, upToMonth);
  const byMonth = new Map<number, ResolvedIppProject[]>();
  for (const p of ippProjects) {
    const arr = byMonth.get(p.completionMonth) || [];
    arr.push(p);
    byMonth.set(p.completionMonth, arr);
  }

  const summaries: MonthlyCostTrialSummary[] = [];
  for (let m = 1; m <= upToMonth; m++) {
    const mData = getMonthSupportData(manualKPIs, picKey, year, MONTHS[m - 1]);
    const blocks = buildMonthlyCostTrialBlocks(mData, byMonth.get(m) || []);
    let monthSum = 0;
    for (const block of blocks) {
      for (const mat of block.materials) {
        if (typeof mat.totalPrice === 'number' && Number.isFinite(mat.totalPrice)) {
          monthSum += mat.totalPrice;
        }
      }
    }
    summaries.push({
      month: m,
      monthName: IPP_MONTHS_ID[m - 1],
      total: monthSum,
    });
  }
  return summaries;
}
