import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  Project,
  SLA_STEPS,
  BehaviorScores,
  KaizenEntry,
  SLAEntry,
  MonthData,
  EmployeeSupportData,
  RestoreMode,
  YearlyBackupPayload,
  StorageEstimate,
} from './types';

export type {
  BehaviorScores,
  KaizenEntry,
  SLAEntry,
  MonthData,
  EmployeeSupportData,
  RestoreMode,
  YearlyBackupPayload,
  StorageEstimate,
};

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const DEFAULT_BEHAVIOR: BehaviorScores = {
  resp: 0,
  pos: 0,
  exc: 0,
  compas: 0,
  team: 0,
};

export function getSupportMonthKey(year: string, month: string): string {
  return `${year}-${month}`;
}

export function isValidISODate(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (!match) return false;
  const datePart = `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(`${datePart}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().startsWith(datePart);
}

export function extractYearFromDate(dateStr?: string): string {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const match = dateStr.trim().match(/^(\d{4})-/);
  return match ? match[1] : '';
}

export function normalizeActualDates(
  raw?: Record<number, string> | string[]
): Record<number, string> {
  if (!raw) return {};
  const obj: Record<number, string> = {};
  const assignIfValid = (idx: number, val: unknown) => {
    if (!Number.isNaN(idx) && isValidISODate(val)) {
      obj[idx] = val.trim().slice(0, 10);
    }
  };
  if (Array.isArray(raw)) {
    raw.forEach((val, idx) => assignIfValid(idx, val));
    return obj;
  }
  Object.entries(raw).forEach(([k, val]) => assignIfValid(Number(k), val));
  return obj;
}

export function getDefaultTargetDates(targetPenyelesaian: string): string[] {
  const isValid = isValidISODate(targetPenyelesaian);
  const finalDate = isValid
    ? new Date(`${targetPenyelesaian.trim().slice(0, 10)}T00:00:00Z`)
    : new Date(NaN);
  const isValidDate = !Number.isNaN(finalDate.getTime());
  const targetDates: string[] = [];
  for (let i = SLA_STEPS.length - 1; i >= 0; i--) {
    if (isValidDate) {
      const d = new Date(finalDate.getTime());
      d.setUTCDate(d.getUTCDate() - (SLA_STEPS.length - 1 - i) * 3);
      targetDates[i] = d.toISOString().split('T')[0];
    } else {
      targetDates[i] = '';
    }
  }
  return targetDates;
}

export function getWorkingDaysDelayed(targetDateStr: string, actualDateStr: string): number {
  if (!isValidISODate(targetDateStr) || !isValidISODate(actualDateStr)) return 0;
  const target = new Date(`${targetDateStr.trim().slice(0, 10)}T00:00:00Z`);
  const actual = new Date(`${actualDateStr.trim().slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(target.getTime()) || Number.isNaN(actual.getTime())) return 0;

  if (actual <= target) return 0;

  let count = 0;
  const cur = new Date(target.getTime());
  cur.setUTCDate(cur.getUTCDate() + 1);

  while (cur <= actual) {
    const day = cur.getUTCDay();
    if (day !== 0 && day !== 6) {
      count++;
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return count;
}

export function resolveProjectStatusForActiveDelay(
  status: Project['status'],
  delayDays: number
): Project['status'] {
  if (status === 'On-Going' && delayDays > 0) {
    return 'Overdue';
  }
  return status;
}

/** Indonesia Western Time (WIB / Asia/Jakarta = UTC+7, no DST). */
export const WIB_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Returns deterministic WIB (UTC+7 / Asia/Jakarta) calendar parts
 * across browsers, Node, and Cloudflare Workers.
 */
export function getWibDateParts(referenceDate: Date = new Date()): {
  year: number;
  monthIndex: number;
  day: number;
} {
  const wibDate = new Date(referenceDate.getTime() + WIB_UTC_OFFSET_MS);
  return {
    year: wibDate.getUTCFullYear(),
    monthIndex: wibDate.getUTCMonth(),
    day: wibDate.getUTCDate(),
  };
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in WIB (UTC+7 / Asia/Jakarta)
 * deterministically across browsers, Node, and Cloudflare Workers.
 * Prevents off-by-one dates between 00:00 and 06:59 WIB when using UTC `.toISOString()`.
 */
export function getWibTodayISO(referenceDate: Date = new Date()): string {
  const { year, monthIndex, day } = getWibDateParts(referenceDate);
  const month = String(monthIndex + 1).padStart(2, '0');
  const dayStr = String(day).padStart(2, '0');
  return `${year}-${month}-${dayStr}`;
}

export function isProjectPastTargetDate(
  project: Pick<Project, 'status' | 'targetPenyelesaian'>,
  referenceDate: Date = new Date()
): boolean {
  if (project.status === 'Completed' || project.status === 'Hold/Cancel') {
    return false;
  }
  if (!project.targetPenyelesaian || !isValidISODate(project.targetPenyelesaian)) {
    return false;
  }
  const targetIso = project.targetPenyelesaian.trim().slice(0, 10);
  const todayWibIso = getWibTodayISO(referenceDate);
  return targetIso < todayWibIso;
}

/**
 * Single source of truth for effective project status across Dashboard, Watchlist,
 * SLA Compliance, and Projects Hub filters.
 * Active projects past their targetPenyelesaian date or with delayDays > 0 resolve to 'Overdue'.
 */
export function getEffectiveProjectStatus(
  project: Pick<Project, 'status' | 'delayDays' | 'targetPenyelesaian'> &
    Partial<Pick<Project, 'progress' | 'steps' | 'skippedSteps'>>,
  referenceDate: Date = new Date()
): Project['status'] {
  if (project.status === 'Hold/Cancel') {
    return 'Hold/Cancel';
  }
  if (project.status === 'Completed') {
    return 'Completed';
  }

  // Auto-close projects at 100% progress once all active SLA stages are completed (or flat 100% summary)
  const progressIsFull = typeof project.progress !== 'number' || project.progress >= 100;
  if (progressIsFull) {
    const hasStepsArray = Array.isArray(project.steps) && project.steps.length > 0;
    if (hasStepsArray) {
      const { active, completed } = getActiveStepCounts({
        steps: project.steps!,
        skippedSteps: project.skippedSteps,
      });
      if (
        (active > 0 && completed >= active) ||
        (typeof project.progress === 'number' && project.progress >= 100 && completed === 0)
      ) {
        return 'Completed';
      }
    } else if (typeof project.progress === 'number' && project.progress >= 100) {
      return 'Completed';
    }
  }

  const delay = Math.max(0, Math.round(project.delayDays || 0));
  const byDelay = resolveProjectStatusForActiveDelay(project.status, delay);
  if (byDelay === 'On-Going' && isProjectPastTargetDate(project, referenceDate)) {
    return 'Overdue';
  }
  return byDelay;
}

export function getActiveStepCounts(
  project: Pick<Project, 'steps' | 'skippedSteps'>
): { active: number; completed: number } {
  const skipped = project.skippedSteps || {};
  const steps = Array.isArray(project.steps) ? project.steps : [];
  let active = 0;
  let completed = 0;
  for (let i = 0; i < SLA_STEPS.length; i++) {
    if (!skipped[i]) {
      active++;
      if (steps[i]) completed++;
    }
  }
  return { active, completed };
}

export function getExtendDelayDays(project: Project): number {
  let maxHistoryDelay = 0;
  if (Array.isArray(project.extendHistory)) {
    project.extendHistory.forEach((ext) => {
      if (ext && typeof ext.delayDays === 'number' && ext.delayDays > maxHistoryDelay) {
        maxHistoryDelay = Math.round(ext.delayDays);
      }
    });
  }
  let targetShiftDays = 0;
  if (
    project.initialTargetDate &&
    project.targetPenyelesaian &&
    isValidISODate(project.initialTargetDate) &&
    isValidISODate(project.targetPenyelesaian)
  ) {
    targetShiftDays = getWorkingDaysDelayed(
      project.initialTargetDate,
      project.targetPenyelesaian
    );
  }
  return Math.max(0, maxHistoryDelay, targetShiftDays);
}

export function normalizeProject(project: Project): Project {
  const steps = Array.isArray(project.steps)
    ? Array.from({ length: SLA_STEPS.length }, (_, i) => Boolean(project.steps[i]))
    : Array(SLA_STEPS.length).fill(false);

  const actualDates = normalizeActualDates(project.actualDates);
  const delayDays = Math.max(0, Math.round(project.delayDays || 0));
  let resolvedStatus = resolveProjectStatusForActiveDelay(project.status, delayDays);
  const rawProgress = typeof project.progress === 'number' && !Number.isNaN(project.progress)
    ? project.progress
    : 0;
  let clampedProgress =
    resolvedStatus === 'Hold/Cancel'
      ? 100
      : Math.max(0, Math.min(100, Math.round(rawProgress)));

  if (
    resolvedStatus !== 'Hold/Cancel' &&
    resolvedStatus !== 'Completed' &&
    clampedProgress >= 100
  ) {
    const { active, completed } = getActiveStepCounts({
      steps,
      skippedSteps: project.skippedSteps,
    });
    if ((active > 0 && completed >= active) || completed === 0) {
      resolvedStatus = 'Completed';
      clampedProgress = 100;
    }
  }

  const year =
    (project.section === 'IMP' && project.actualCloseDate
      ? extractYearFromDate(project.actualCloseDate)
      : '') ||
    extractYearFromDate(project.targetPenyelesaian) ||
    project.year ||
    '';
  const picKeys = extractPICs(project.pic);

  return {
    ...project,
    status: resolvedStatus,
    steps,
    actualDates,
    year,
    picKeys,
    progress: clampedProgress,
    delayDays,
  };
}

export function normalizeProjects(projects: Project[]): Project[] {
  return projects.map(normalizeProject);
}

export function recalculateProjectMetrics(
  project: Project,
  forcedStatus?: Project['status'] | 'Recalculate'
): Project {
  const skippedSteps = project.skippedSteps || {};
  const actualDates = normalizeActualDates(project.actualDates);
  const targetDatesOverride = project.targetDates || {};
  const defaultTargets = getDefaultTargetDates(project.targetPenyelesaian);

  const nextSteps = Array.from({ length: SLA_STEPS.length }, (_, i) => Boolean(project.steps[i]));

  // Keep stage checkboxes mathematically synchronized with explicit status overrides
  if (forcedStatus === 'Completed') {
    for (let i = 0; i < SLA_STEPS.length; i++) {
      if (!skippedSteps[i]) {
        nextSteps[i] = true;
      }
    }
  } else if (forcedStatus === 'On-Going') {
    const activeIndices = SLA_STEPS.map((_, i) => i).filter((i) => !skippedSteps[i]);
    const allActiveDone = activeIndices.length > 0 && activeIndices.every((i) => nextSteps[i]);
    if (allActiveDone) {
      const lastActiveIdx = activeIndices[activeIndices.length - 1];
      nextSteps[lastActiveIdx] = false;
      delete actualDates[lastActiveIdx];
    }
  }

  const activeStepsCount = SLA_STEPS.filter((_, i) => !skippedSteps[i]).length;
  const completedActiveCount = nextSteps.filter((done, i) => done && !skippedSteps[i]).length;
  const actualProgress =
    activeStepsCount === 0
      ? 0
      : Math.max(0, Math.min(100, Math.round((completedActiveCount / activeStepsCount) * 100)));

  let stageDelayDays = 0;
  SLA_STEPS.forEach((_, i) => {
    if (actualDates[i] && !skippedSteps[i]) {
      const target = targetDatesOverride[i] || defaultTargets[i];
      if (target) {
        stageDelayDays += getWorkingDaysDelayed(target, actualDates[i]);
      }
    }
  });
  const totalDelayDays = Math.max(stageDelayDays, getExtendDelayDays(project));

  let status: Project['status'] = 'On-Going';
  if (forcedStatus && forcedStatus !== 'Recalculate') {
    status = resolveProjectStatusForActiveDelay(forcedStatus, totalDelayDays);
  } else if (forcedStatus !== 'Recalculate' && project.status === 'Hold/Cancel') {
    status = 'Hold/Cancel';
  } else {
    if (actualProgress === 100 && activeStepsCount > 0) status = 'Completed';
    else if (totalDelayDays > 0) status = 'Overdue';
    else status = 'On-Going';
  }

  // Hold/Cancel keeps actual stages untouched, while overall progress displays 100% (grey)
  const progress = status === 'Hold/Cancel' ? 100 : actualProgress;

  return {
    ...project,
    steps: nextSteps,
    actualDates,
    year: extractYearFromDate(project.targetPenyelesaian) || project.year || '',
    picKeys: extractPICs(project.pic),
    progress,
    delayDays: totalDelayDays,
    status,
  };
}

/**
 * Safely updates `targetPenyelesaian` while preserving an immutable snapshot of
 * `initialTargetDate` (and `initialTargetDates`) so inline table edits and modal
 * edits stay 100% synchronized.
 */
export function applyTargetDateChange(project: Project, nextTargetDate: string): Project {
  if (!nextTargetDate) return project;
  const currentTarget = (project.targetPenyelesaian || '').slice(0, 10);
  const cleanNext = nextTargetDate.slice(0, 10);
  const preserveInitial =
    !project.initialTargetDate &&
    currentTarget &&
    cleanNext !== currentTarget &&
    isValidISODate(currentTarget);

  const nextProject: Project = {
    ...project,
    ...(preserveInitial
      ? {
          initialTargetDate: currentTarget,
          initialTargetDates:
            project.initialTargetDates ||
            (project.targetDates
              ? { ...project.targetDates }
              : getDefaultTargetDates(currentTarget)),
        }
      : {}),
    targetPenyelesaian: cleanNext,
  };

  return recalculateProjectMetrics(nextProject);
}

/**
 * Canonical Single Source of Truth for a project's actual completion date:
 * highest completed non-skipped SLA stage date, falling back to `targetPenyelesaian`.
 */
export function resolveProjectCompletionDate(project: Project): string {
  const actuals = normalizeActualDates(project.actualDates);
  const skipped = project.skippedSteps || {};

  for (let i = SLA_STEPS.length - 1; i >= 0; i--) {
    if (!skipped[i] && actuals[i] && isValidISODate(actuals[i])) {
      return actuals[i].slice(0, 10);
    }
  }
  if (project.targetPenyelesaian && isValidISODate(project.targetPenyelesaian)) {
    return project.targetPenyelesaian.slice(0, 10);
  }
  return '';
}

/**
 * Canonical 10 stages evaluated for Sistem Compliance (IPP 3A),
 * excluding S9 (idx 8), S11 (idx 10), S12 (idx 11), and S14 (idx 13).
 */
export const COMPLIANCE_STAGE_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 9, 12] as const;

export function diffCalendarDays(startIso?: string, endIso?: string): number | null {
  if (!startIso || !endIso || !isValidISODate(startIso) || !isValidISODate(endIso)) return null;
  const [sy, sm, sd] = startIso.slice(0, 10).split('-').map(Number);
  const [ey, em, ed] = endIso.slice(0, 10).split('-').map(Number);
  const s = Date.UTC(sy, sm - 1, sd);
  const e = Date.UTC(ey, em - 1, ed);
  return Math.round((e - s) / 86400000);
}

export function resolveProjectBriefingDate(project: Project): string {
  const initTargets = project.initialTargetDates || {};
  const targets = project.targetDates || {};
  const actuals = normalizeActualDates(project.actualDates);

  if (initTargets[0] && isValidISODate(initTargets[0])) return initTargets[0].slice(0, 10);
  if (targets[0] && isValidISODate(targets[0])) return targets[0].slice(0, 10);
  if (actuals[0] && isValidISODate(actuals[0])) return actuals[0].slice(0, 10);

  const candidates: string[] = [];
  for (let i = 0; i < SLA_STEPS.length; i++) {
    const d = initTargets[i] || targets[i] || actuals[i];
    if (d && isValidISODate(d)) candidates.push(d.slice(0, 10));
  }
  candidates.sort();
  return candidates[0] || '';
}

/**
 * Resolves the canonical KPI month-grouping date for a project:
 * Always uses `targetPenyelesaian` (matching Productivity & IPP month grouping),
 * falling back to actual completion date only when `targetPenyelesaian` is missing.
 */
export function resolveProjectKpiDate(project: Project): string {
  if (project.ippMonth && /^\d{4}-\d{2}$/.test(project.ippMonth.trim())) {
    return `${project.ippMonth.trim()}-01`;
  }
  if (project.targetPenyelesaian && isValidISODate(project.targetPenyelesaian)) {
    return project.targetPenyelesaian.slice(0, 10);
  }
  return resolveProjectCompletionDate(project);
}

export function isProjectIncludedInPicKPI(project: Project, normalizedEmp: string): boolean {
  const pics = project.picKeys && project.picKeys.length > 0 ? project.picKeys : extractPICs(project.pic);
  if (!pics.includes(normalizedEmp)) return false;
  if (
    Array.isArray(project.ippExcludedPics) &&
    project.ippExcludedPics.some((p) => p.trim().toUpperCase() === normalizedEmp)
  ) {
    return false;
  }
  return true;
}

/**
 * Canonical Closed (Completed + Hold/Cancel) projects selector shared by Performance KPI,
 * SupportDataForm (Productivity counter & Cost Trial quick-pick), and IPP Excel Export,
 * grouped by `targetPenyelesaian` month.
 */
export function getCompletedKpiProjectsForMonth(
  projects: Project[],
  empName: string,
  targetYear?: string,
  targetMonth?: string
): Project[] {
  const normalizedEmp = empName.trim().toUpperCase();
  if (!normalizedEmp) return [];
  const mIdx = targetMonth ? MONTHS.indexOf(targetMonth) + 1 : 0;
  const mStr = mIdx > 0 ? mIdx.toString().padStart(2, '0') : '';

  return projects.filter((p) => {
    if (!isProjectIncludedInPicKPI(p, normalizedEmp)) return false;
    const effectiveStatus = getEffectiveProjectStatus(p);
    if (effectiveStatus !== 'Completed' && effectiveStatus !== 'Hold/Cancel') return false;

    const kpiDate = resolveProjectKpiDate(p);
    if (!kpiDate || !kpiDate.includes('-')) return false;

    const [yr, mo] = kpiDate.split('-');
    if (targetYear && targetYear !== 'All' && yr !== targetYear) return false;
    if (mStr && mo !== mStr) return false;
    return true;
  });
}

/**
 * IPP Benefit & Sensoric rule: any non-empty text (excluding empty `Other:`) scores 100% (index 1).
 */
export function getQualitativeResultScore(result?: string): number {
  if (!result) return 0;
  const trimmed = result.trim();
  if (!trimmed) return 0;
  if (/^other:\s*$/i.test(trimmed)) return 0;
  return 100;
}

export interface ProjectKPIBreakdown {
  timeline: number;
  benefit: number;
  sensoric: number;
  speed: number;
  comp: number;
  basic: number;
}

const projectKPICache = new WeakMap<Project, ProjectKPIBreakdown>();

export function getProjectKPI(project: Project): ProjectKPIBreakdown {
  const cached = projectKPICache.get(project);
  if (cached) return cached;

  const actualDates = normalizeActualDates(project.actualDates);
  const targetDates = getDefaultTargetDates(project.targetPenyelesaian);

  const skippedSteps = project.skippedSteps || {};
  const activeStepCount = SLA_STEPS.filter((_, i) => !skippedSteps[i]).length;
  const completedActiveSteps = project.steps.filter((done, i) => done && !skippedSteps[i]).length;
  const isFinished =
    project.status === 'Completed' || (activeStepCount > 0 && completedActiveSteps === activeStepCount);

  const referenceTarget = project.initialTargetDate || project.targetPenyelesaian;

  // 1. Timeline Accuracy: only awarded for finished projects; respects skippedSteps and falls back to delayDays for legacy completed records without stage dates
  let timelineScore = 0;
  if (isFinished) {
    let lastActual = '';
    for (let i = SLA_STEPS.length - 1; i >= 0; i--) {
      if (!skippedSteps[i] && actualDates[i]) {
        lastActual = actualDates[i];
        break;
      }
    }
    if (
      lastActual &&
      referenceTarget &&
      !Number.isNaN(new Date(lastActual).getTime()) &&
      !Number.isNaN(new Date(referenceTarget).getTime())
    ) {
      timelineScore = new Date(lastActual) <= new Date(referenceTarget) ? 100 : 0;
    } else if (project.status === 'Completed') {
      timelineScore = (project.delayDays || 0) <= 0 ? 100 : 0;
    }
  }

  // 2. Benefit (IPP rule: any non-empty result = 100%)
  const benefitScore = getQualitativeResultScore(project.benefitResult);

  // 3. Sensoric Test level (IPP rule: any non-empty result = 100%)
  const sensoricScore = getQualitativeResultScore(project.sensoricResult);

  // 4. Speed (IPP 1D rule: explicit std/actual days when imported from IPP, else calendar-day actualDuration <= stdDuration)
  const hasExplicitSpeed =
    typeof project.ippSpeedStdDays === 'number' &&
    Number.isFinite(project.ippSpeedStdDays) &&
    typeof project.ippSpeedActualDays === 'number' &&
    Number.isFinite(project.ippSpeedActualDays);
  const briefingDate = resolveProjectBriefingDate(project);
  const completionDate = resolveProjectCompletionDate(project);
  const stdDurationDays = hasExplicitSpeed
    ? project.ippSpeedStdDays!
    : diffCalendarDays(briefingDate, referenceTarget);
  const actualDurationDays = hasExplicitSpeed
    ? project.ippSpeedActualDays!
    : diffCalendarDays(briefingDate, completionDate);
  const speedScore =
    stdDurationDays !== null && actualDurationDays !== null
      ? actualDurationDays <= stdDurationDays
        ? 100
        : 0
      : isFinished
      ? timelineScore
      : (project.delayDays || 0) <= 0
      ? 100
      : 0;

  // 5. Sistem Compliance (IPP 3A rule: evaluate only the 10 designated stages, excluding S9/S11/S12/S14, plus optional PT2)
  let complianceSum = 0;
  let complianceCount = 0;
  const excelStageIndices = project.ippComplianceStageIndices;
  const hasExplicitStageTargets = Boolean(
    (project.initialTargetDates && Object.keys(project.initialTargetDates).length > 0) ||
      (project.targetDates && Object.keys(project.targetDates).length > 0)
  );
  for (const stageIdx of COMPLIANCE_STAGE_INDICES) {
    if (skippedSteps[stageIdx]) continue;

    if (stageIdx === 5) {
      if (project.steps[5]) {
        const explicitPt1 = excelStageIndices?.[5];
        if (explicitPt1 === 0 || explicitPt1 === 1) {
          complianceSum += explicitPt1 === 1 ? 100 : 0;
          complianceCount++;
        } else {
          const explicitPlan = project.initialTargetDates?.[5] || project.targetDates?.[5];
          const pt1Plan = explicitPlan || (hasExplicitStageTargets ? '' : targetDates[5]);
          const pt1Actual = actualDates[5];
          if (pt1Plan && pt1Actual) {
            const diff = diffCalendarDays(pt1Plan, pt1Actual);
            if (diff !== null) {
              complianceSum += diff <= 0 ? 100 : 0;
              complianceCount++;
            }
          }
        }
      }
      if (project.pt2TargetDate && isValidISODate(project.pt2TargetDate)) {
        if (project.ippCompliancePt2Index === 0 || project.ippCompliancePt2Index === 1) {
          complianceSum += project.ippCompliancePt2Index === 1 ? 100 : 0;
          complianceCount++;
        } else {
          const pt2Plan = project.pt2TargetDate.slice(0, 10);
          const lastExtPt2 = (project.extendHistory || [])
            .map((e) => e.pt2TargetDate)
            .filter((d): d is string => Boolean(d && isValidISODate(d)))
            .pop();
          const pt2Actual = lastExtPt2 ? lastExtPt2.slice(0, 10) : pt2Plan;
          const diff = diffCalendarDays(pt2Plan, pt2Actual);
          if (diff !== null) {
            complianceSum += diff <= 0 ? 100 : 0;
            complianceCount++;
          }
        }
      }
      continue;
    }

    if (project.steps[stageIdx]) {
      const explicitIdx = excelStageIndices?.[stageIdx];
      if (explicitIdx === 0 || explicitIdx === 1) {
        complianceSum += explicitIdx === 1 ? 100 : 0;
        complianceCount++;
      } else {
        const explicitPlan =
          project.initialTargetDates?.[stageIdx] || project.targetDates?.[stageIdx];
        // Spec Modul D.1: When explicit per-stage SOP targets exist, skip unscheduled stages
        // without a target date (e.g. g. Evaluasi Produk on Retort projects).
        const planDate = explicitPlan || (hasExplicitStageTargets ? '' : targetDates[stageIdx]);
        const actDate = actualDates[stageIdx];
        if (planDate && actDate) {
          const diff = diffCalendarDays(planDate, actDate);
          if (diff !== null) {
            complianceSum += diff <= 0 ? 100 : 0;
            complianceCount++;
          }
        }
      }
    }
  }
  const complianceScore =
    complianceCount > 0
      ? Number((complianceSum / complianceCount).toFixed(6))
      : project.status === 'Completed'
      ? (project.delayDays || 0) <= 0
        ? 100
        : 0
      : 0;

  // 6. Basic Principle (synced 1:1 with IPP 3B Excel formula IF(G<=2, 1, 0): <=2 revisions = 100%, >=3 revisions = 0%)
  let basicScore: number;
  if (Array.isArray(project.reportDocuments) && project.reportDocuments.length > 0) {
    const validDocs = project.reportDocuments.filter(
      (d) => typeof d.revisions === 'number' && !Number.isNaN(d.revisions)
    );
    if (validDocs.length > 0) {
      const docSum = validDocs.reduce((acc, d) => acc + (d.revisions <= 2 ? 100 : 0), 0);
      basicScore = Number((docSum / validDocs.length).toFixed(6));
    } else {
      basicScore = (project.documentRevisions || 0) <= 2 ? 100 : 0;
    }
  } else {
    basicScore = (project.documentRevisions || 0) <= 2 ? 100 : 0;
  }

  const result: ProjectKPIBreakdown = {
    timeline: timelineScore,
    benefit: benefitScore,
    sensoric: sensoricScore,
    speed: speedScore,
    comp: complianceScore,
    basic: basicScore,
  };
  projectKPICache.set(project, result);
  return result;
}

export function extractPICs(picString: string): string[] {
  if (!picString) return [];
  const withoutNotes = picString.replace(/\([^)]*\)/g, ' ');
  const seen = new Set<string>();
  const result: string[] = [];
  withoutNotes
    .split(/[-;,/]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .forEach((token) => {
      if (!seen.has(token)) {
        seen.add(token);
        result.push(token);
      }
    });
  return result;
}

export function getMasterPICs(projects: Project[], extraPicKeys: string[] = []): string[] {
  const pics = new Set<string>();
  extraPicKeys.forEach((pk) => {
    const norm = pk.trim().toUpperCase();
    if (norm && norm !== 'TBD') pics.add(norm);
  });
  projects.forEach((p) => {
    const keys = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
    keys.forEach((pic) => {
      if (pic && pic !== 'TBD') pics.add(pic);
    });
  });
  return Array.from(pics).sort();
}

export function getAvailableYears(
  projects: Project[],
  customYears: string[] = [],
  manualKPIs: Record<string, EmployeeSupportData> = {}
): string[] {
  const years = new Set<string>();
  projects.forEach((p) => {
    const projectYear = extractYearFromDate(p.targetPenyelesaian) || (p.year && /^\d{4}$/.test(p.year) ? p.year : '');
    if (projectYear) years.add(projectYear);
  });
  customYears.forEach((yr) => {
    if (/^\d{4}$/.test(yr)) years.add(yr);
  });
  Object.values(manualKPIs).forEach((empData) => {
    Object.keys(empData || {}).forEach((monthKey) => {
      const match = monthKey.match(/^(\d{4})-/);
      if (match) years.add(match[1]);
    });
  });
  if (years.size === 0) {
    years.add(String(new Date().getFullYear()));
  }
  return Array.from(years).sort();
}

export function filterProjectsByYear(projects: Project[], year: string): Project[] {
  if (!year || year === 'All') return projects;
  return projects.filter((p) => (extractYearFromDate(p.targetPenyelesaian) || p.year || '') === year);
}

export function calculateOverallSLACompliance(
  projects: Project[],
  referenceDate: Date = new Date()
): number {
  const evaluable = projects.filter((p) => p.status !== 'Hold/Cancel');
  if (evaluable.length === 0) return 0;
  const onTimeCount = evaluable.filter((p) => {
    const effectiveStatus = getEffectiveProjectStatus(p, referenceDate);
    return (p.delayDays || 0) <= 0 && effectiveStatus !== 'Overdue';
  }).length;
  return Number(((onTimeCount / evaluable.length) * 100).toFixed(1));
}

export interface DashboardStats {
  totalProjects: number;
  completedProjects: number;
  ongoingProjects: number;
  overdueProjects: number;
  holdCancelProjects: number;
  heavyCount: number;
  heavyCompleted: number;
  mediumCount: number;
  mediumCompleted: number;
  easyCount: number;
  easyCompleted: number;
  totalDelay: number;
  closedDelay: number;
  activeDelay: number;
  averageProgress: number;
  completedPercentage: string;
  ongoingPercentage: string;
  overduePercentage: string;
  holdCancelPercentage: string;
}

export function calculateDashboardStats(
  projects: Project[],
  referenceDate: Date = new Date()
): DashboardStats {
  const totalProjects = projects.length;
  let completedProjects = 0;
  let ongoingProjects = 0;
  let overdueProjects = 0;
  let holdCancelProjects = 0;
  let heavyCount = 0;
  let heavyCompleted = 0;
  let mediumCount = 0;
  let mediumCompleted = 0;
  let easyCount = 0;
  let easyCompleted = 0;
  let totalDelay = 0;
  let closedDelay = 0;
  let activeDelay = 0;
  let progressSum = 0;
  let progressCount = 0;

  projects.forEach((p) => {
    const delay = Math.max(0, Math.round(p.delayDays || 0));
    const effectiveStatus = getEffectiveProjectStatus(p, referenceDate);

    if (effectiveStatus === 'Completed') completedProjects++;
    else if (effectiveStatus === 'On-Going') ongoingProjects++;
    else if (effectiveStatus === 'Overdue') overdueProjects++;
    else if (effectiveStatus === 'Hold/Cancel') holdCancelProjects++;

    if (p.kategori === 'Heavy') {
      heavyCount++;
      if (effectiveStatus === 'Completed') heavyCompleted++;
    } else if (p.kategori === 'Medium') {
      mediumCount++;
      if (effectiveStatus === 'Completed') mediumCompleted++;
    } else if (p.kategori === 'Easy') {
      easyCount++;
      if (effectiveStatus === 'Completed') easyCompleted++;
    }

    if (delay > 0) {
      totalDelay += delay;
      if (effectiveStatus === 'Completed') closedDelay += delay;
      else if (effectiveStatus === 'On-Going' || effectiveStatus === 'Overdue') activeDelay += delay;
    }

    if (effectiveStatus !== 'Hold/Cancel') {
      progressSum += p.progress;
      progressCount++;
    }
  });

  const pct = (n: number) =>
    totalProjects > 0 ? ((n / totalProjects) * 100).toFixed(1) : '0.0';

  return {
    totalProjects,
    completedProjects,
    ongoingProjects,
    overdueProjects,
    holdCancelProjects,
    heavyCount,
    heavyCompleted,
    mediumCount,
    mediumCompleted,
    easyCount,
    easyCompleted,
    totalDelay,
    closedDelay,
    activeDelay,
    averageProgress: progressCount > 0 ? Math.round(progressSum / progressCount) : 0,
    completedPercentage: pct(completedProjects),
    ongoingPercentage: pct(ongoingProjects),
    overduePercentage: pct(overdueProjects),
    holdCancelPercentage: pct(holdCancelProjects),
  };
}

export interface KPIMetricResult {
  act: number;
  ach: number;
  val: number;
  isRawAct: boolean;
}

export interface EmployeeKPIResult {
  timeline: KPIMetricResult;
  benefit: KPIMetricResult;
  sensoric: KPIMetricResult;
  speed: KPIMetricResult;
  prod: KPIMetricResult;
  imp: KPIMetricResult;
  sla: KPIMetricResult;
  comp: KPIMetricResult;
  basic: KPIMetricResult;
  doc: KPIMetricResult;
  resp: KPIMetricResult;
  pos: KPIMetricResult;
  exc: KPIMetricResult;
  compas: KPIMetricResult;
  team: KPIMetricResult;
  totalScore: number;
}

export function calculateEmployeeKPI(
  projects: Project[],
  empName: string,
  monthData?: MonthData,
  targetMonth?: string,
  targetYear?: string
): EmployeeKPIResult {
  const normalizedEmp = empName.trim().toUpperCase();
  let empProjects = projects.filter((p) => isProjectIncludedInPicKPI(p, normalizedEmp));

  // Canonical date attribution: group projects by `targetPenyelesaian` month
  // (1:1 with SupportDataForm Productivity counter & IPP Excel).
  if (targetYear && targetYear !== 'All') {
    empProjects = empProjects.filter((p) => {
      const kpiDate = resolveProjectKpiDate(p);
      const yr = extractYearFromDate(kpiDate) || p.year || '';
      return yr === targetYear;
    });
  }

  if (targetMonth) {
    const mIdx = MONTHS.indexOf(targetMonth) + 1;
    const mStr = mIdx.toString().padStart(2, '0');
    empProjects = empProjects.filter((p) => {
      const kpiDate = resolveProjectKpiDate(p);
      return Boolean(kpiDate && kpiDate.includes('-') && kpiDate.split('-')[1] === mStr);
    });
  }

  // Quality & System Standard indicators evaluate Completed projects only (1:1 with IPP Excel),
  // while Productivity (2A) counts Completed + Hold/Cancel projects grouped by targetPenyelesaian.
  const evaluableProjects = empProjects.filter(
    (p) => getEffectiveProjectStatus(p) === 'Completed'
  );

  const validKaizenEntries = (monthData?.kaizenEntries || []).filter(
    (entry) => entry && typeof entry.desc === 'string' && entry.desc.trim().length > 0
  );
  const validSlaEntries = (monthData?.slaEntries || []).filter(
    (entry) => entry && typeof entry.desc === 'string' && entry.desc.trim().length > 0
  );

  const hasSupportData =
    Boolean(monthData) &&
    (validKaizenEntries.length > 0 ||
      validSlaEntries.length > 0 ||
      (monthData?.docScore || 0) > 0 ||
      Object.values(monthData?.behavior || {}).some((v) => v > 0));

  if (empProjects.length === 0 && !hasSupportData) {
    const emptyMetric: KPIMetricResult = { act: 0, ach: 0, val: 0, isRawAct: false };
    return {
      timeline: emptyMetric,
      benefit: emptyMetric,
      sensoric: emptyMetric,
      speed: emptyMetric,
      prod: { ...emptyMetric, isRawAct: true },
      imp: { ...emptyMetric, isRawAct: true },
      sla: { ...emptyMetric, isRawAct: true },
      comp: emptyMetric,
      basic: emptyMetric,
      doc: { ...emptyMetric, isRawAct: true },
      resp: emptyMetric,
      pos: emptyMetric,
      exc: emptyMetric,
      compas: emptyMetric,
      team: emptyMetric,
      totalScore: 0,
    };
  }

  // Compute project KPIs once per project instead of repeating per metric (keep exact float precision to match IPP Excel)
  const projectKpis = evaluableProjects.map((p) => getProjectKPI(p));
  const avg = (key: keyof ReturnType<typeof getProjectKPI>) => {
    if (projectKpis.length === 0) return 0;
    const sum = projectKpis.reduce((acc, k) => acc + k[key], 0);
    return sum / projectKpis.length;
  };

  const getMetric = (
    val: number,
    weight: number,
    isBehavior = false,
    rawAct?: number,
    isRawAct = false
  ): KPIMetricResult => {
    const clampedAch = Math.max(0, Math.min(100, val));
    const act = rawAct !== undefined ? rawAct : clampedAch;
    const multiplier = isBehavior ? 1.0 : 0.8;
    const value = (clampedAch / 100) * weight * multiplier * 100;
    return {
      act,
      ach: clampedAch,
      val: value,
      isRawAct,
    };
  };

  const timeline = getMetric(avg('timeline'), 0.15);
  const benefit = getMetric(avg('benefit'), 0.15);
  const sensoric = getMetric(avg('sensoric'), 0.1);
  const speed = getMetric(avg('speed'), 0.1);

  // 1. Productivity (synced 1:1 with IPP 2A Excel formula IF(G>=F, 1, 0): >=3 closed projects = 100%, <3 = 0%)
  const closedProjects = empProjects.filter((p) => {
    const status = getEffectiveProjectStatus(p);
    return status === 'Completed' || status === 'Hold/Cancel';
  }).length;
  const prodAct = closedProjects >= 3 ? 100 : 0;
  const prod = getMetric(prodAct, 0.1, false, closedProjects, true);

  // 2. Improvement: kaizen individu (only entries with non-empty description count)
  const kaizenCount = validKaizenEntries.length;
  const impAct = kaizenCount > 0 ? 100 : 0;
  const imp = getMetric(impAct, 0.05, false, kaizenCount, true);

  // 3. SLA: tugas tambahan di luar project (only entries with non-empty description count)
  const slaCount = validSlaEntries.length;
  const slaAct = slaCount >= 1 ? 100 : 0;
  const sla = getMetric(slaAct, 0.05, false, slaCount, true);

  const comp = getMetric(avg('comp'), 0.1);
  const basic = getMetric(avg('basic'), 0.1);

  // 4. Documentation: audit score (0-100)
  const docScore = Math.max(0, Math.min(100, monthData?.docScore || 0));
  const doc = getMetric(docScore, 0.1, false, docScore, true);

  // 5. Behavior Review (20% total: 5 indicators × 4% effective weight each)
  const behavior = monthData?.behavior || DEFAULT_BEHAVIOR;
  const resp = getMetric(behavior.resp || 0, 0.04, true);
  const pos = getMetric(behavior.pos || 0, 0.04, true);
  const exc = getMetric(behavior.exc || 0, 0.04, true);
  const compas = getMetric(behavior.compas || 0, 0.04, true);
  const team = getMetric(behavior.team || 0, 0.04, true);

  const totalScore =
    timeline.val +
    benefit.val +
    sensoric.val +
    speed.val +
    prod.val +
    imp.val +
    sla.val +
    comp.val +
    basic.val +
    doc.val +
    resp.val +
    pos.val +
    exc.val +
    compas.val +
    team.val;

  return {
    timeline,
    benefit,
    sensoric,
    speed,
    prod,
    imp,
    sla,
    comp,
    basic,
    doc,
    resp,
    pos,
    exc,
    compas,
    team,
    totalScore,
  };
}

export interface FormattedMetric {
  act: string;
  ach: string;
  val: string;
}

export interface FormattedMonthlyKPI {
  timeline: FormattedMetric;
  benefit: FormattedMetric;
  sensoric: FormattedMetric;
  speed: FormattedMetric;
  prod: FormattedMetric;
  imp: FormattedMetric;
  sla: FormattedMetric;
  comp: FormattedMetric;
  basic: FormattedMetric;
  doc: FormattedMetric;
  resp: FormattedMetric;
  pos: FormattedMetric;
  exc: FormattedMetric;
  compas: FormattedMetric;
  team: FormattedMetric;
  totalScore: string;
  totalScoreNum: number;
  totalScoreExact: number;
}

const METRIC_KEYS = [
  'timeline',
  'benefit',
  'sensoric',
  'speed',
  'prod',
  'imp',
  'sla',
  'comp',
  'basic',
  'doc',
  'resp',
  'pos',
  'exc',
  'compas',
  'team',
] as const;

export function getMonthSupportData(
  manualKPIs: Record<string, EmployeeSupportData>,
  empName: string,
  year: string,
  month: string
): MonthData | undefined {
  const empRecord = manualKPIs[empName] || manualKPIs[empName.toUpperCase()];
  if (!empRecord) return undefined;
  // Strictly scope to `${year}-${month}` to prevent cross-year data leaks
  return empRecord[getSupportMonthKey(year, month)];
}

export function filterManualKPIsForEmployees(
  manualKPIs: Record<string, EmployeeSupportData>,
  allowedEmployees: string[]
): Record<string, EmployeeSupportData> {
  const allowedSet = new Set(allowedEmployees.map((e) => e.trim().toUpperCase()));
  const scoped: Record<string, EmployeeSupportData> = {};
  Object.entries(manualKPIs).forEach(([emp, empData]) => {
    if (allowedSet.has(emp.trim().toUpperCase()) && empData) {
      scoped[emp] = empData;
    }
  });
  return scoped;
}

export function buildCumulativeMonthlyKPI(
  projects: Project[],
  empName: string,
  manualKPIs: Record<string, EmployeeSupportData>,
  targetYear: string,
  monthsWindow: string[] = MONTHS
): Record<string, FormattedMonthlyKPI> {
  const cumulativeRecord: Record<string, FormattedMonthlyKPI> = {};
  const runningSums: Record<string, { act: number; ach: number; val: number; isRawAct: boolean }> = {};
  const activeCounts: Record<string, number> = {};

  const normTarget = empName.trim().toUpperCase();
  const empYearProjects = projects.filter((p) => {
    if (!isProjectIncludedInPicKPI(p, normTarget)) return false;
    if (targetYear && targetYear !== 'All') {
      const kpiDate = resolveProjectKpiDate(p);
      const yr = extractYearFromDate(kpiDate) || p.year || '';
      return yr === targetYear;
    }
    return true;
  });

  const completedByMonth: Project[][] = Array.from({ length: 12 }, () => []);
  const closedByMonth = new Array<number>(12).fill(0);
  empYearProjects.forEach((p) => {
    const status = getEffectiveProjectStatus(p);
    if (status !== 'Completed' && status !== 'Hold/Cancel') return;
    const kpiDate = resolveProjectKpiDate(p);
    if (!kpiDate || !kpiDate.includes('-')) return;
    const mIdx = Number(kpiDate.split('-')[1]) - 1;
    if (mIdx >= 0 && mIdx < 12) {
      closedByMonth[mIdx] += 1;
      if (status === 'Completed') {
        completedByMonth[mIdx].push(p);
      }
    }
  });

  // 3A Sistem Compliance in IPP Excel is cumulative across ALL completed projects Jan..Month (AVERAGE(J$start:J_end))
  let runningCompProjectSum = 0;
  let runningCompProjectCount = 0;

  const PROJECT_QUALITY_KEYS = new Set<string>([
    'timeline',
    'benefit',
    'sensoric',
    'speed',
    'comp',
    'basic',
  ]);
  const BEHAVIOR_KEYS = new Set<keyof BehaviorScores>(['resp', 'pos', 'exc', 'compas', 'team']);

  monthsWindow.forEach((month) => {
    const idx = MONTHS.indexOf(month);
    const monthSupport = getMonthSupportData(manualKPIs, empName, targetYear, month);
    const current = calculateEmployeeKPI(projects, empName, monthSupport, month, targetYear);

    const monthCompletedProjects = idx >= 0 ? completedByMonth[idx] : [];
    const hasCompletedProjects = monthCompletedProjects.length > 0;
    const hasClosedProjects = idx >= 0 && closedByMonth[idx] > 0;
    const hasKaizen = (monthSupport?.kaizenEntries || []).some(
      (e) => e && typeof e.desc === 'string' && e.desc.trim().length > 0
    );
    const hasSla = (monthSupport?.slaEntries || []).some(
      (e) => e && typeof e.desc === 'string' && e.desc.trim().length > 0
    );
    const hasDoc = (monthSupport?.docScore || 0) > 0;

    if (hasCompletedProjects) {
      monthCompletedProjects.forEach((proj) => {
        runningCompProjectSum += getProjectKPI(proj).comp;
        runningCompProjectCount += 1;
      });
    }

    // Document-weighted monthly 3B Basic Principle matching IPP Excel 3B AVERAGE(I_block)
    let monthBasicAch = current.basic.ach;
    if (hasCompletedProjects) {
      let docPassSum = 0;
      let docCount = 0;
      monthCompletedProjects.forEach((proj) => {
        if (Array.isArray(proj.reportDocuments) && proj.reportDocuments.length > 0) {
          const validDocs = proj.reportDocuments.filter(
            (d) => typeof d.revisions === 'number' && !Number.isNaN(d.revisions)
          );
          if (validDocs.length > 0) {
            validDocs.forEach((d) => {
              docPassSum += d.revisions <= 2 ? 100 : 0;
              docCount += 1;
            });
            return;
          }
        }
        docPassSum += (proj.documentRevisions || 0) <= 2 ? 100 : 0;
        docCount += 1;
      });
      if (docCount > 0) {
        monthBasicAch = docPassSum / docCount;
      }
    }

    const formatted: Partial<FormattedMonthlyKPI> = {};
    let totalVal = 0;

    METRIC_KEYS.forEach((key) => {
      const metric = current[key];
      if (!runningSums[key]) {
        runningSums[key] = { act: 0, ach: 0, val: 0, isRawAct: metric.isRawAct };
        activeCounts[key] = 0;
      }
      if (metric.isRawAct) runningSums[key].isRawAct = true;

      // Sync 1:1 with IPP Excel Scorecard:
      // - Each indicator only displays & contributes to a month's Total when populated in that month
      // - Empty/unfilled indicators (e.g., Okt-Nov Documentation, partial Dec project metrics) stay 0
      //   instead of carrying forward prior months' scores.
      let isActiveMonth = false;
      if (key === 'prod') {
        isActiveMonth = hasClosedProjects;
      } else if (PROJECT_QUALITY_KEYS.has(key)) {
        isActiveMonth = hasCompletedProjects;
      } else if (key === 'imp') {
        isActiveMonth = hasKaizen;
      } else if (key === 'sla') {
        isActiveMonth = hasSla;
      } else if (key === 'doc') {
        isActiveMonth = hasDoc;
      } else if (BEHAVIOR_KEYS.has(key as keyof BehaviorScores)) {
        isActiveMonth = Number(monthSupport?.behavior?.[key as keyof BehaviorScores] || 0) > 0;
      }

      if (!isActiveMonth) {
        formatted[key] = {
          act: runningSums[key].isRawAct ? '0' : '0%',
          ach: '0%',
          val: '0,0',
        };
        return;
      }

      let avgAct: number;
      let avgAch: number;
      let avgVal: number;

      if (key === 'comp') {
        avgAch =
          runningCompProjectCount > 0
            ? runningCompProjectSum / runningCompProjectCount
            : 0;
        avgAct = avgAch;
        avgVal = (avgAch / 100) * 0.1 * 0.8 * 100;
      } else {
        const entryAct = key === 'basic' ? monthBasicAch : metric.act;
        const entryAch = key === 'basic' ? monthBasicAch : metric.ach;
        const entryVal =
          key === 'basic' ? (monthBasicAch / 100) * 0.1 * 0.8 * 100 : metric.val;

        runningSums[key].act += entryAct;
        runningSums[key].ach += entryAch;
        runningSums[key].val += entryVal;
        activeCounts[key] += 1;

        const denom = activeCounts[key];
        avgAct = denom > 0 ? runningSums[key].act / denom : 0;
        avgAch = denom > 0 ? runningSums[key].ach / denom : 0;
        avgVal = denom > 0 ? runningSums[key].val / denom : 0;
      }

      totalVal += avgVal;

      formatted[key] = {
        act: runningSums[key].isRawAct ? Math.round(avgAct).toString() : `${Math.round(avgAct)}%`,
        ach: `${Math.round(avgAch)}%`,
        val: avgVal.toFixed(1).replace('.', ','),
      };
    });

    formatted.totalScore = totalVal.toFixed(1).replace('.', ',');
    formatted.totalScoreNum = Number(totalVal.toFixed(1));
    formatted.totalScoreExact = Number(totalVal.toFixed(2));
    cumulativeRecord[month] = formatted as FormattedMonthlyKPI;
  });

  return cumulativeRecord;
}

export function countKPIEntriesForYear(
  manualKPIs: Record<string, EmployeeSupportData>,
  year: string
): number {
  let count = 0;
  Object.values(manualKPIs).forEach((empRecord) => {
    Object.keys(empRecord || {}).forEach((key) => {
      if (year === 'All' || key.startsWith(`${year}-`)) {
        count += 1;
      }
    });
  });
  return count;
}

export function buildYearlyBackup(
  year: string,
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  sectionScope?: Project['section']
): YearlyBackupPayload {
  const targetYear = year === 'All' ? 'All' : year.trim();
  const filteredProjects = normalizeProjects(filterProjectsByYear(projects, targetYear));

  const filteredKPIs: Record<string, EmployeeSupportData> = {};
  let kpiMonthEntryCount = 0;

  Object.entries(manualKPIs).forEach(([emp, empData]) => {
    const matchedEntries: EmployeeSupportData = {};
    Object.entries(empData || {}).forEach(([monthKey, data]) => {
      if (targetYear === 'All' || monthKey.startsWith(`${targetYear}-`)) {
        matchedEntries[monthKey] = data;
        kpiMonthEntryCount += 1;
      }
    });
    if (Object.keys(matchedEntries).length > 0) {
      filteredKPIs[emp] = matchedEntries;
    }
  });

  return {
    schemaVersion: 1,
    app: 'R&D Synergy 2.0',
    year: targetYear,
    ...(sectionScope && sectionScope !== 'All' ? { sectionScope } : {}),
    exportedAt: new Date().toISOString(),
    summary: {
      projectCount: filteredProjects.length,
      kpiEmployeeCount: Object.keys(filteredKPIs).length,
      kpiMonthEntryCount,
    },
    projects: filteredProjects,
    manualKPIs: filteredKPIs,
  };
}

export function parseYearlyBackup(
  rawJson: string
): { ok: true; data: YearlyBackupPayload } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'File JSON tidak valid atau rusak (gagal parse).' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Struktur file JSON tidak dikenali.' };
  }

  const obj = parsed as Record<string, unknown>;
  const year = typeof obj.year === 'string' ? obj.year.trim() : '';
  if (year !== 'All' && !/^\d{4}$/.test(year)) {
    return { ok: false, error: 'Field "year" pada file JSON tidak valid (harus 4 digit tahun atau "All").' };
  }

  if (!Array.isArray(obj.projects)) {
    return { ok: false, error: 'Field "projects" pada file JSON harus berupa array.' };
  }

  const validProjects: Project[] = [];
  for (const item of obj.projects) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Partial<Project>;
    if (!p.id || !p.kodeProject || !p.namaProject) continue;
    validProjects.push(normalizeProject(p as Project));
  }

  const rawKPIs =
    obj.manualKPIs && typeof obj.manualKPIs === 'object' && !Array.isArray(obj.manualKPIs)
      ? (obj.manualKPIs as Record<string, EmployeeSupportData>)
      : {};

  const sanitizedKPIs: Record<string, EmployeeSupportData> = {};
  let kpiMonthEntryCount = 0;
  Object.entries(rawKPIs).forEach(([emp, empRecord]) => {
    if (!empRecord || typeof empRecord !== 'object') return;
    const cleanEmp: EmployeeSupportData = {};
    Object.entries(empRecord).forEach(([monthKey, mData]) => {
      if (!mData || typeof mData !== 'object') return;
      if (year === 'All' || monthKey.startsWith(`${year}-`)) {
        cleanEmp[monthKey] = mData;
        kpiMonthEntryCount += 1;
      }
    });
    if (Object.keys(cleanEmp).length > 0) {
      sanitizedKPIs[emp] = cleanEmp;
    }
  });

  return {
    ok: true,
    data: {
      schemaVersion: 1,
      app: 'R&D Synergy 2.0',
      year,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      summary: {
        projectCount: validProjects.length,
        kpiEmployeeCount: Object.keys(sanitizedKPIs).length,
        kpiMonthEntryCount,
      },
      projects: validProjects,
      manualKPIs: sanitizedKPIs,
    },
  };
}

export function applyYearlyBackup(
  currentProjects: Project[],
  currentKPIs: Record<string, EmployeeSupportData>,
  payload: YearlyBackupPayload,
  mode: RestoreMode,
  options?: {
    deleteProjectIds?: string[];
    deleteKpiDocIds?: string[];
    linkToExistingMap?: Record<string, string>;
  }
): {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
} {
  const targetYear = payload.year;

  // 1. Projects
  let nextProjects: Project[];
  if (mode === 'replace') {
    if (targetYear === 'All') {
      nextProjects = normalizeProjects(payload.projects);
    } else {
      const otherYearProjects = currentProjects.filter(
        (p) => (extractYearFromDate(p.targetPenyelesaian) || p.year || '') !== targetYear
      );
      nextProjects = [...otherYearProjects, ...normalizeProjects(payload.projects)];
    }
  } else if (mode === 'sync') {
    const byId = new Map<string, Project>();
    const existingByScopeCode = new Map<string, string>();
    currentProjects.forEach((p) => {
      const norm = normalizeProject(p);
      byId.set(norm.id, norm);
      const yr = extractYearFromDate(norm.targetPenyelesaian) || norm.year || '';
      const codeKey = `${norm.section}|${yr}|${norm.kodeProject.trim().toUpperCase()}`;
      if (norm.kodeProject.trim() && !existingByScopeCode.has(codeKey)) {
        existingByScopeCode.set(codeKey, norm.id);
      }
    });

    const linkMap = options?.linkToExistingMap || {};
    normalizeProjects(payload.projects).forEach((inc) => {
      const explicitTargetId = linkMap[inc.id];
      const yr = extractYearFromDate(inc.targetPenyelesaian) || inc.year || '';
      const codeKey = `${inc.section}|${yr}|${inc.kodeProject.trim().toUpperCase()}`;
      const matchedId =
        (explicitTargetId && byId.has(explicitTargetId) ? explicitTargetId : undefined) ||
        (byId.has(inc.id) ? inc.id : undefined) ||
        (inc.kodeProject.trim() ? existingByScopeCode.get(codeKey) : undefined);

      if (matchedId) {
        const merged = normalizeProject({ ...inc, id: matchedId });
        byId.set(matchedId, merged);
      } else {
        byId.set(inc.id, inc);
      }
    });

    const deleteSet = new Set((options?.deleteProjectIds || []).filter(Boolean));
    for (const delId of deleteSet) {
      const cand = byId.get(delId);
      if (!cand) continue;
      const candYr = extractYearFromDate(cand.targetPenyelesaian) || cand.year || '';
      if (targetYear === 'All' || candYr === targetYear) {
        byId.delete(delId);
      }
    }
    nextProjects = Array.from(byId.values());
  } else {
    const byId = new Map<string, Project>();
    currentProjects.forEach((p) => byId.set(p.id, p));
    normalizeProjects(payload.projects).forEach((p) => byId.set(p.id, p));
    nextProjects = Array.from(byId.values());
  }

  // 2. Manual KPIs
  const nextKPIs: Record<string, EmployeeSupportData> = {};
  if (mode === 'replace' && targetYear === 'All') {
    Object.entries(payload.manualKPIs).forEach(([emp, empData]) => {
      nextKPIs[emp] = { ...empData };
    });
  } else {
    const deleteKpiSet = new Set(
      (options?.deleteKpiDocIds || []).map((id) => id.trim().toUpperCase()).filter(Boolean)
    );
    // Copy existing KPIs, stripping targetYear entries if mode === 'replace' or user-selected docs in 'sync'
    Object.entries(currentKPIs).forEach(([emp, empData]) => {
      const normEmp = emp.trim().toUpperCase();
      const kept: EmployeeSupportData = {};
      Object.entries(empData || {}).forEach(([monthKey, mData]) => {
        if (mode === 'replace' && monthKey.startsWith(`${targetYear}-`)) {
          return;
        }
        if (mode === 'sync') {
          const m = monthKey.match(/^(\d{4})-/);
          const yr = m ? m[1] : '';
          if (yr && (targetYear === 'All' || yr === targetYear)) {
            if (deleteKpiSet.has(`${normEmp}__${yr}`)) {
              return;
            }
          }
        }
        kept[monthKey] = mData;
      });
      if (Object.keys(kept).length > 0) {
        nextKPIs[emp] = kept;
      }
    });

    // Apply incoming payload KPIs
    Object.entries(payload.manualKPIs).forEach(([emp, empData]) => {
      nextKPIs[emp] = {
        ...(nextKPIs[emp] || {}),
        ...empData,
      };
    });
  }

  return { projects: nextProjects, manualKPIs: nextKPIs };
}

export const CLOUDFLARE_D1_FREE_LIMIT_BYTES = 500 * 1024 * 1024; // 500 MB per D1 database (Free plan)
export const CLOUDFLARE_D1_OVERHEAD_MULTIPLIER = 1.25; // SQLite B-tree pages + index overhead
/** Backwards-compatible aliases */
export const FIRESTORE_FREE_LIMIT_BYTES = CLOUDFLARE_D1_FREE_LIMIT_BYTES;
export const FIRESTORE_INDEX_OVERHEAD_MULTIPLIER = CLOUDFLARE_D1_OVERHEAD_MULTIPLIER;

const utf8Encoder = new TextEncoder();

export function estimateUtf8Bytes(value: unknown): number {
  try {
    return utf8Encoder.encode(JSON.stringify(value)).length;
  } catch {
    return 0;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? kb.toFixed(0) : kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function estimateYearStorageBytes(
  year: string,
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>
): { rawBytes: number; estimatedD1Bytes: number; estimatedFirestoreBytes: number } {
  const yearProjects = filterProjectsByYear(projects, year);
  const yearKPIs: Record<string, EmployeeSupportData> = {};
  Object.entries(manualKPIs).forEach(([emp, empData]) => {
    const matched: EmployeeSupportData = {};
    Object.entries(empData || {}).forEach(([k, v]) => {
      if (year === 'All' || k.startsWith(`${year}-`)) {
        matched[k] = v;
      }
    });
    if (Object.keys(matched).length > 0) {
      yearKPIs[emp] = matched;
    }
  });
  const rawBytes =
    (yearProjects.length > 0 ? estimateUtf8Bytes(yearProjects) : 0) +
    (Object.keys(yearKPIs).length > 0 ? estimateUtf8Bytes(yearKPIs) : 0);
  const estimatedD1Bytes = Math.round(rawBytes * CLOUDFLARE_D1_OVERHEAD_MULTIPLIER);
  return {
    rawBytes,
    estimatedD1Bytes,
    estimatedFirestoreBytes: estimatedD1Bytes,
  };
}

export function countEmployeeYearKPIDocuments(
  manualKPIs: Record<string, EmployeeSupportData>,
  year: string = 'All'
): number {
  const docIds = new Set<string>();
  Object.entries(manualKPIs).forEach(([emp, empData]) => {
    const normEmp = emp.trim().toUpperCase();
    Object.keys(empData || {}).forEach((monthKey) => {
      const match = monthKey.match(/^(\d{4})-/);
      if (!match) return;
      const docYear = match[1];
      if (year === 'All' || docYear === year) {
        docIds.add(`${normEmp}__${docYear}`);
      }
    });
  });
  return docIds.size;
}

export function calculateStorageEstimate(
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  limitBytes: number = CLOUDFLARE_D1_FREE_LIMIT_BYTES
): StorageEstimate {
  const projectBytes = projects.length > 0 ? estimateUtf8Bytes(projects) : 0;
  // 1 D1 row per employee per year (packs all 12 months into months_json)
  const kpiDocuments = countEmployeeYearKPIDocuments(manualKPIs, 'All');
  const kpiBytes = kpiDocuments > 0 ? estimateUtf8Bytes(manualKPIs) : 0;

  const rawBytes = projectBytes + kpiBytes;
  const estimatedD1Bytes = Math.round(rawBytes * CLOUDFLARE_D1_OVERHEAD_MULTIPLIER);
  const percentUsed = limitBytes > 0 ? (estimatedD1Bytes / limitBytes) * 100 : 0;

  let status: StorageEstimate['status'] = 'safe';
  if (percentUsed >= 90) status = 'critical';
  else if (percentUsed >= 70) status = 'warning';

  return {
    rawBytes,
    estimatedFirestoreBytes: estimatedD1Bytes,
    limitBytes,
    percentUsed,
    totalDocuments: projects.length + kpiDocuments,
    projectDocuments: projects.length,
    kpiDocuments,
    status,
  };
}

export function deleteYearData(
  currentProjects: Project[],
  currentKPIs: Record<string, EmployeeSupportData>,
  targetYear: string
): {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  removedProjects: number;
  removedKPIEntries: number;
} {
  const cleanYear = targetYear.trim();
  const nextProjects = currentProjects.filter(
    (p) => (extractYearFromDate(p.targetPenyelesaian) || p.year || '') !== cleanYear
  );
  const removedProjects = currentProjects.length - nextProjects.length;

  const nextKPIs: Record<string, EmployeeSupportData> = {};
  let removedKPIEntries = 0;

  Object.entries(currentKPIs).forEach(([emp, empData]) => {
    const kept: EmployeeSupportData = {};
    Object.entries(empData || {}).forEach(([monthKey, mData]) => {
      if (monthKey.startsWith(`${cleanYear}-`)) {
        removedKPIEntries += 1;
        return;
      }
      kept[monthKey] = mData;
    });
    if (Object.keys(kept).length > 0) {
      nextKPIs[emp] = kept;
    }
  });

  return {
    projects: nextProjects,
    manualKPIs: nextKPIs,
    removedProjects,
    removedKPIEntries,
  };
}

export type ExcelImportMode = 'merge' | 'sync' | 'replace';

function normalizeHubMergeNameKey(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/—/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function hasOverlappingPic(a: Project, b: Project): boolean {
  const picsA = a.picKeys && a.picKeys.length > 0 ? a.picKeys : extractPICs(a.pic);
  const picsB = b.picKeys && b.picKeys.length > 0 ? b.picKeys : extractPICs(b.pic);
  if (picsA.length === 0 || picsB.length === 0) return true;
  if (picsA.includes('TBD') || picsB.includes('TBD')) return true;
  return picsA.some((p) => picsB.includes(p));
}

function mergePreservedKpiFields(incoming: Project, existing: Project): Project {
  return normalizeProject({
    ...incoming,
    benefitResult: incoming.benefitResult || existing.benefitResult,
    sensoricResult: incoming.sensoricResult || existing.sensoricResult,
    documentRevisions:
      incoming.documentRevisions !== undefined
        ? incoming.documentRevisions
        : existing.documentRevisions,
    reportDocuments:
      incoming.reportDocuments && incoming.reportDocuments.length > 0
        ? incoming.reportDocuments
        : existing.reportDocuments,
    actualCloseDate: incoming.actualCloseDate || existing.actualCloseDate,
    ippMonth: incoming.ippMonth || existing.ippMonth,
    ippAliasName: incoming.ippAliasName || existing.ippAliasName,
    ippSpeedStdDays:
      incoming.ippSpeedStdDays !== undefined ? incoming.ippSpeedStdDays : existing.ippSpeedStdDays,
    ippSpeedActualDays:
      incoming.ippSpeedActualDays !== undefined
        ? incoming.ippSpeedActualDays
        : existing.ippSpeedActualDays,
    ippComplianceStageIndices:
      incoming.ippComplianceStageIndices || existing.ippComplianceStageIndices,
    ippCompliancePt2Index:
      incoming.ippCompliancePt2Index !== undefined
        ? incoming.ippCompliancePt2Index
        : existing.ippCompliancePt2Index,
    ippExcludedPics:
      incoming.ippExcludedPics && incoming.ippExcludedPics.length > 0
        ? incoming.ippExcludedPics
        : existing.ippExcludedPics,
  });
}

export function hasEmbeddedYearInProjectCode(kodeProject: string): boolean {
  return /\b[A-Z]{2,5}\d{2}-/i.test(String(kodeProject || '').trim());
}

export function canMatchCrossYearByCode(existing: Project, incoming: Project): boolean {
  if (existing.section !== incoming.section) return false;
  const exCode = existing.kodeProject.trim().toUpperCase();
  const incCode = incoming.kodeProject.trim().toUpperCase();
  if (!exCode || exCode !== incCode) return false;
  if (/-AUTO-/i.test(incCode)) return false;

  const exYearStr = extractYearFromDate(existing.targetPenyelesaian) || existing.year || '';
  const incYearStr = extractYearFromDate(incoming.targetPenyelesaian) || incoming.year || '';
  if (exYearStr && incYearStr) {
    const exYear = parseInt(exYearStr, 10);
    const incYear = parseInt(incYearStr, 10);
    if (!Number.isNaN(exYear) && !Number.isNaN(incYear) && Math.abs(exYear - incYear) > 1) {
      return false;
    }
  }

  // If the code explicitly embeds a 2-digit year (e.g. MTPP26-015), it uniquely identifies the project across a carry-over/extend year boundary
  if (hasEmbeddedYearInProjectCode(incCode)) {
    return true;
  }

  // For generic codes without an embedded year (e.g. PRJ-001), require matching name/alias so next year's new project isn't overwritten
  const exName = normalizeHubMergeNameKey(existing.namaProject);
  const incName = normalizeHubMergeNameKey(incoming.namaProject);
  const exAlias = existing.ippAliasName ? normalizeHubMergeNameKey(existing.ippAliasName) : '';
  return (
    (exName.length >= 3 && exName === incName) ||
    (exAlias.length >= 3 && exAlias === incName)
  );
}

export function applyExcelImport(
  currentProjects: Project[],
  importedProjects: Project[],
  options: {
    mode: ExcelImportMode;
    section: Project['section'];
    year: string;
    /** Optional map of incomingProject.id -> existingHubProject.id to merge duplicate/AUTO rows in-place */
    linkToExistingMap?: Record<string, string>;
    /** Optional user-approved existing project IDs to delete in `sync` mode (strictly scoped to section & year) */
    deleteExistingIds?: string[];
  }
): { projects: Project[]; added: number; updated: number; removedGhostIds: string[]; removedIds?: string[] } {
  const normalizedImported = importedProjects.map((p) =>
    normalizeProject({
      ...p,
      section: options.section,
      year: extractYearFromDate(p.targetPenyelesaian) || p.year || options.year,
      updatedAt: new Date().toISOString(),
    })
  );

  if (options.mode === 'replace') {
    const kept: Project[] = [];
    const replacedScope: Project[] = [];
    for (const p of currentProjects) {
      const pYear = extractYearFromDate(p.targetPenyelesaian) || p.year || '';
      const inTargetScope =
        p.section === options.section && (options.year === 'All' || pYear === options.year);
      const isCrossYearDuplicateOfIncoming =
        !inTargetScope &&
        p.section === options.section &&
        normalizedImported.some((inc) => canMatchCrossYearByCode(p, inc));
      if (inTargetScope || isCrossYearDuplicateOfIncoming) {
        replacedScope.push(p);
      } else {
        kept.push(p);
      }
    }

    // Even in Replace mode, carry over KPI review fields (Benefit, Sensorik, LHP, ippMonth, ippAliasName)
    // for projects that still exist by exact kodeProject or normalized title + overlapping PIC!
    const priorByCode = new Map<string, Project>();
    replacedScope.forEach((p) => {
      const codeKey = p.kodeProject.trim().toUpperCase();
      if (codeKey && !priorByCode.has(codeKey)) priorByCode.set(codeKey, p);
    });
    const usedPriorIds = new Set<string>();
    const keptIdSet = new Set(kept.map((p) => p.id));
    const enrichedImported = normalizedImported.map((inc) => {
      const codeKey = inc.kodeProject.trim().toUpperCase();
      let prior = priorByCode.get(codeKey);
      if (prior && usedPriorIds.has(prior.id)) prior = undefined;
      if (!prior) {
        const incNameKey = normalizeHubMergeNameKey(inc.namaProject);
        if (incNameKey.length >= 3) {
          prior = replacedScope.find((cand) => {
            if (usedPriorIds.has(cand.id)) return false;
            if (!hasOverlappingPic(cand, inc)) return false;
            const cKey = normalizeHubMergeNameKey(cand.namaProject);
            const cAlias = cand.ippAliasName ? normalizeHubMergeNameKey(cand.ippAliasName) : '';
            return cKey === incNameKey || (cAlias.length >= 3 && cAlias === incNameKey);
          });
        }
      }
      if (!prior) {
        if (keptIdSet.has(inc.id)) {
          const safeId = `${inc.id}-${inc.year || options.year}-${Math.random().toString(36).slice(2, 6)}`;
          keptIdSet.add(safeId);
          return { ...inc, id: safeId };
        }
        keptIdSet.add(inc.id);
        return inc;
      }
      usedPriorIds.add(prior.id);
      const merged = mergePreservedKpiFields({ ...inc, id: prior.id }, prior);
      keptIdSet.add(merged.id);
      return merged;
    });

    const finalImportedIds = new Set(enrichedImported.map((p) => p.id));
    const removedIds = replacedScope
      .map((p) => p.id)
      .filter((id) => !finalImportedIds.has(id));

    return {
      projects: [...kept, ...enrichedImported],
      added: enrichedImported.length,
      updated: 0,
      removedGhostIds: [],
      removedIds,
    };
  }

  const result = [...currentProjects];
  const makeMergeKey = (p: Pick<Project, 'section' | 'year' | 'targetPenyelesaian' | 'kodeProject'>) => {
    const yr = extractYearFromDate(p.targetPenyelesaian) || p.year || '';
    return `${p.section}|${yr}|${p.kodeProject.trim().toUpperCase()}`;
  };
  const indexByScopeCode = new Map<string, number>();
  const indexById = new Map<string, number>();
  const indicesBySectionCode = new Map<string, number[]>();
  const registerIndex = (p: Project, idx: number) => {
    indexByScopeCode.set(makeMergeKey(p), idx);
    indexById.set(p.id, idx);
    const secCodeKey = `${p.section}|${p.kodeProject.trim().toUpperCase()}`;
    const list = indicesBySectionCode.get(secCodeKey) || [];
    if (!list.includes(idx)) {
      list.push(idx);
      indicesBySectionCode.set(secCodeKey, list);
    }
  };
  result.forEach((p, idx) => registerIndex(p, idx));

  const linkMap = options.linkToExistingMap || {};
  const removedGhostIdSet = new Set<string>();
  const findCrossYearCodeMatchIndex = (incoming: Project): number | undefined => {
    const secCodeKey = `${incoming.section}|${incoming.kodeProject.trim().toUpperCase()}`;
    const candidates = indicesBySectionCode.get(secCodeKey);
    if (!candidates || candidates.length === 0) return undefined;
    // Prefer official (non-ipp) projects first
    const ordered = [...candidates].sort((a, b) => {
      const aGhost = result[a]?.id.startsWith('ipp-') ? 1 : 0;
      const bGhost = result[b]?.id.startsWith('ipp-') ? 1 : 0;
      return aGhost - bGhost;
    });
    for (const idx of ordered) {
      const cand = result[idx];
      if (!cand || removedGhostIdSet.has(cand.id)) continue;
      if (canMatchCrossYearByCode(cand, incoming)) {
        return idx;
      }
    }
    return undefined;
  };
  const findMatchingSyntheticIppIndex = (incoming: Project): number => {
    if (incoming.id.startsWith('ipp-')) return -1;
    const incYear = extractYearFromDate(incoming.targetPenyelesaian) || incoming.year || options.year;
    const incKey = normalizeHubMergeNameKey(incoming.namaProject);
    if (incKey.length < 3) return -1;
    return result.findIndex((cand) => {
      if (!cand || !cand.id.startsWith('ipp-') || removedGhostIdSet.has(cand.id)) return false;
      if (cand.section !== incoming.section) return false;
      const candYear = extractYearFromDate(cand.targetPenyelesaian) || cand.year || '';
      if (candYear && incYear && candYear !== incYear) return false;
      if (!hasOverlappingPic(cand, incoming)) return false;
      const candNameKey = normalizeHubMergeNameKey(cand.namaProject);
      const candAliasKey = cand.ippAliasName ? normalizeHubMergeNameKey(cand.ippAliasName) : '';
      return candNameKey === incKey || (candAliasKey.length >= 3 && candAliasKey === incKey);
    });
  };

  let added = 0;
  let updated = 0;

  normalizedImported.forEach((incoming) => {
    const key = makeMergeKey(incoming);
    const linkedHubId = linkMap[incoming.id];
    const linkedIdx =
      typeof linkedHubId === 'string' && linkedHubId.trim()
        ? indexById.get(linkedHubId.trim())
        : undefined;
    const existingIdx =
      linkedIdx !== undefined
        ? linkedIdx
        : indexByScopeCode.get(key) ?? findCrossYearCodeMatchIndex(incoming);
    const matchingGhostIdx = findMatchingSyntheticIppIndex(incoming);

    if (existingIdx !== undefined) {
      const existing = result[existingIdx];
      // If linked via duplicate guard and incoming code is auto-generated (-AUTO-), keep official Hub kodeProject!
      const incomingIsAuto = /-AUTO-/i.test(incoming.kodeProject);
      const existingIsOfficial = !existing.id.startsWith('ipp-') && !/-AUTO-/i.test(existing.kodeProject);
      const effectiveCode =
        linkedIdx !== undefined && incomingIsAuto && existingIsOfficial
          ? existing.kodeProject
          : incoming.kodeProject;
      const namesDiffer =
        normalizeHubMergeNameKey(incoming.namaProject) !==
        normalizeHubMergeNameKey(existing.namaProject);
      let merged = mergePreservedKpiFields(
        {
          ...incoming,
          id: existing.id,
          kodeProject: effectiveCode,
          // Keep existing official name when an -AUTO- duplicate row merges into it, saving variant as alias
          namaProject:
            linkedIdx !== undefined && incomingIsAuto && existingIsOfficial
              ? existing.namaProject
              : incoming.namaProject,
          ippAliasName:
            namesDiffer && !existing.ippAliasName
              ? linkedIdx !== undefined && incomingIsAuto && existingIsOfficial
                ? incoming.namaProject
                : existing.namaProject
              : existing.ippAliasName,
        },
        existing
      );
      if (matchingGhostIdx !== -1 && matchingGhostIdx !== existingIdx) {
        const ghost = result[matchingGhostIdx];
        merged = mergePreservedKpiFields(merged, ghost);
        removedGhostIdSet.add(ghost.id);
      }
      result[existingIdx] = merged;
      registerIndex(merged, existingIdx);
      updated++;
    } else if (matchingGhostIdx !== -1) {
      // Absorb legacy synthetic `ipp-*` row into official Project Hub code & remove duplicate ghost
      const ghost = result[matchingGhostIdx];
      const safeIncomingId = indexById.has(incoming.id)
        ? `${incoming.id}-${incoming.year || options.year}-${Math.random().toString(36).slice(2, 6)}`
        : incoming.id;
      const merged = mergePreservedKpiFields(
        {
          ...incoming,
          id: safeIncomingId,
          ippAliasName:
            normalizeHubMergeNameKey(ghost.namaProject) !== normalizeHubMergeNameKey(incoming.namaProject)
              ? ghost.namaProject
              : ghost.ippAliasName,
        },
        ghost
      );
      removedGhostIdSet.add(ghost.id);
      const nextIdx = result.length;
      result.push(merged);
      registerIndex(merged, nextIdx);
      updated++;
    } else {
      const safeIncoming = indexById.has(incoming.id)
        ? {
            ...incoming,
            id: `${incoming.id}-${incoming.year || options.year}-${Math.random().toString(36).slice(2, 6)}`,
          }
        : incoming;
      const nextIdx = result.length;
      result.push(safeIncoming);
      registerIndex(safeIncoming, nextIdx);
      added++;
    }
  });

  // In `sync` mode, also remove ONLY explicitly user-approved obsolete project IDs within target section & year
  const removedApprovedIdSet = new Set<string>();
  if (options.mode === 'sync' && Array.isArray(options.deleteExistingIds) && options.deleteExistingIds.length > 0) {
    const requestedDeleteSet = new Set(
      options.deleteExistingIds.map((id) => String(id || '').trim()).filter(Boolean)
    );
    for (const proj of result) {
      if (!requestedDeleteSet.has(proj.id)) continue;
      if (proj.section !== options.section) continue;
      const pYear = extractYearFromDate(proj.targetPenyelesaian) || proj.year || '';
      if (options.year !== 'All' && pYear && pYear !== options.year) continue;
      removedApprovedIdSet.add(proj.id);
    }
  }

  const allRemovedIdSet = new Set<string>([...removedGhostIdSet, ...removedApprovedIdSet]);
  const finalProjects =
    allRemovedIdSet.size > 0
      ? result.filter((p) => !allRemovedIdSet.has(p.id))
      : result;

  return {
    projects: finalProjects,
    added,
    updated,
    removedGhostIds: Array.from(removedGhostIdSet),
    removedIds: Array.from(allRemovedIdSet),
  };
}



