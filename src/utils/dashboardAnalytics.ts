import {
  EmployeeSupportData,
  Project,
  ProjectSheetGroup,
  SLA_STEPS,
  Section,
  UserAccount,
  WorkSection,
} from '../types';
import {
  MONTHS,
  buildCumulativeMonthlyKPI,
  calculateEmployeeKPI,
  calculateOverallSLACompliance,
  extractPICs,
  getDefaultTargetDates,
  getEffectiveProjectStatus,
  getExtendDelayDays,
  getMonthSupportData,
  getProjectKPI,
  getWibDateParts,
  getWorkingDaysDelayed,
  isValidISODate,
  normalizeActualDates,
} from '../utils';
export { getEffectiveProjectStatus };
import { WORK_SECTIONS, getUserByPicKey, isRegisteredPic, isUserActive } from '../auth/users';
import { buildUnifiedEmployeeMonthlyKPI } from './unifiedKpi';

export type DashboardScopeFilter = 'ALL' | 'MAIN' | 'ADDITIONAL' | 'ADDITIONAL_PANEL_MI';
export type DashboardPeriodFilter =
  | 'FULL_YEAR'
  | 'Q1'
  | 'Q2'
  | 'Q3'
  | 'Q4'
  | 'CURRENT_MONTH';
export type KPITrendMode = 'cumulative' | 'monthly';
export type WatchlistCategory = 'overdue' | 'dueSoon' | 'extended' | 'unassignedOrNoTarget';

export function classifySheetGroup(project: Project): ProjectSheetGroup {
  if (
    project.sheetGroup === 'MAIN' ||
    project.sheetGroup === 'ADDITIONAL' ||
    project.sheetGroup === 'ADDITIONAL_PANEL_MI'
  ) {
    return project.sheetGroup;
  }
  const code = (project.kodeProject || '').toUpperCase();
  const grp = (project.projectGroup || '').toUpperCase();
  if (
    /PANEL[-_\s/]*MI/i.test(code) ||
    /PANEL\s*(?:MENU\s*INNOVATION|MI)/i.test(grp) ||
    grp === 'ADDITIONAL_PANEL_MI'
  ) {
    return 'ADDITIONAL_PANEL_MI';
  }
  if (
    grp === 'MTADD' ||
    grp === 'PACKADD' ||
    grp === 'NUTFACTS' ||
    code.includes('MTADD') ||
    code.includes('PACKADD') ||
    code.includes('NUTFACTS') ||
    code.includes('ADD') ||
    /^AP\//i.test(code)
  ) {
    return 'ADDITIONAL';
  }
  return 'MAIN';
}

// getEffectiveProjectStatus is imported and re-exported from ../utils as the single source of truth.

export function isProjectExtended(project: Project): boolean {
  if (Array.isArray(project.extendHistory) && project.extendHistory.length > 0) {
    return true;
  }
  if (project.extendedSteps && Object.values(project.extendedSteps).some(Boolean)) {
    return true;
  }
  if (
    project.initialTargetDate &&
    project.targetPenyelesaian &&
    isValidISODate(project.initialTargetDate) &&
    isValidISODate(project.targetPenyelesaian)
  ) {
    return project.targetPenyelesaian.slice(0, 10) > project.initialTargetDate.slice(0, 10);
  }
  return false;
}

export function getDaysUntilDate(
  targetDateStr: string | undefined,
  referenceDate: Date = new Date()
): number | null {
  if (!targetDateStr || !isValidISODate(targetDateStr)) return null;
  const target = new Date(`${targetDateStr.slice(0, 10)}T00:00:00Z`);
  const { year, monthIndex, day } = getWibDateParts(referenceDate);
  const refWibMidnightUtc = Date.UTC(year, monthIndex, day);
  const diffMs = target.getTime() - refWibMidnightUtc;
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function getPeriodMonthBounds(
  period: DashboardPeriodFilter,
  referenceDate: Date = new Date()
): { startMonth: number; endMonth: number } {
  const curMonth = getWibDateParts(referenceDate).monthIndex; // 0..11
  switch (period) {
    case 'Q1':
      return { startMonth: 0, endMonth: 2 };
    case 'Q2':
      return { startMonth: 3, endMonth: 5 };
    case 'Q3':
      return { startMonth: 6, endMonth: 8 };
    case 'Q4':
      return { startMonth: 9, endMonth: 11 };
    case 'CURRENT_MONTH':
      return { startMonth: curMonth, endMonth: curMonth };
    case 'FULL_YEAR':
    default:
      return { startMonth: 0, endMonth: 11 };
  }
}

export function filterProjectsByScopeAndPeriod(
  projects: Project[],
  scope: DashboardScopeFilter,
  period: DashboardPeriodFilter,
  referenceDate: Date = new Date()
): Project[] {
  const { startMonth, endMonth } = getPeriodMonthBounds(period, referenceDate);

  return projects.filter((p) => {
    if (scope !== 'ALL' && classifySheetGroup(p) !== scope) {
      return false;
    }

    if (period === 'FULL_YEAR') {
      return true;
    }

    if (!p.targetPenyelesaian || !isValidISODate(p.targetPenyelesaian)) {
      return false;
    }

    const monthIdx = parseInt(p.targetPenyelesaian.slice(5, 7), 10) - 1;
    if (Number.isNaN(monthIdx)) return false;

    return monthIdx >= startMonth && monthIdx <= endMonth;
  });
}

export interface ActiveStageInfo {
  stageIndex: number; // 0..13, or -1 if none active
  stageNumber: number; // 1..14, or 0
  stageName: string;
}

export function getCurrentActiveStage(project: Project): ActiveStageInfo {
  const skipped = project.skippedSteps || {};
  const steps = Array.isArray(project.steps) ? project.steps : [];

  for (let i = 0; i < SLA_STEPS.length; i++) {
    if (!skipped[i] && !steps[i]) {
      return {
        stageIndex: i,
        stageNumber: i + 1,
        stageName: SLA_STEPS[i],
      };
    }
  }

  return {
    stageIndex: -1,
    stageNumber: 0,
    stageName: 'Semua Tahap Selesai',
  };
}

export interface WatchlistItem {
  project: Project;
  categories: WatchlistCategory[];
  primaryCategory: WatchlistCategory;
  urgencyScore: number;
  daysUntilTarget: number | null;
  activeStage: ActiveStageInfo;
  extendCount: number;
  shiftDays: number;
}

export interface ScheduleCreepStats {
  shiftedProjectsCount: number;
  extendedProjectsCount: number;
  totalExtendEvents: number;
  avgShiftDays: number;
}

export interface ActionWatchlistResult {
  items: WatchlistItem[];
  counts: {
    all: number;
    overdue: number;
    dueSoon: number;
    extended: number;
    unassignedOrNoTarget: number;
  };
  scheduleCreep: ScheduleCreepStats;
}

export function buildActionWatchlist(
  projects: Project[],
  referenceDate: Date = new Date(),
  dueSoonWindowDays = 14
): ActionWatchlistResult {
  const items: WatchlistItem[] = [];
  let shiftedProjectsCount = 0;
  let extendedProjectsCount = 0;
  let totalExtendEvents = 0;
  let totalShiftDaysSum = 0;

  projects.forEach((project) => {
    const effectiveStatus = getEffectiveProjectStatus(project, referenceDate);
    const extended = isProjectExtended(project);
    const shiftDays = getExtendDelayDays(project);
    const extendCount = Array.isArray(project.extendHistory)
      ? project.extendHistory.length
      : extended
      ? 1
      : 0;

    if (extended) {
      extendedProjectsCount += 1;
      totalExtendEvents += extendCount;
    }
    if (shiftDays > 0) {
      shiftedProjectsCount += 1;
      totalShiftDaysSum += shiftDays;
    }

    // Watchlist focuses on active projects (not Completed / Hold/Cancel)
    if (effectiveStatus === 'Completed' || effectiveStatus === 'Hold/Cancel') {
      return;
    }

    const categories: WatchlistCategory[] = [];
    const daysUntilTarget = getDaysUntilDate(project.targetPenyelesaian, referenceDate);
    const pics = extractPICs(project.pic);
    const hasNoRealPic = pics.length === 0 || pics.every((p) => p === 'TBD');
    const hasNoTargetDate = !project.targetPenyelesaian || !isValidISODate(project.targetPenyelesaian);

    const isOverdue = effectiveStatus === 'Overdue';

    if (isOverdue) {
      categories.push('overdue');
    }

    if (
      !isOverdue &&
      daysUntilTarget !== null &&
      daysUntilTarget >= 0 &&
      daysUntilTarget <= dueSoonWindowDays
    ) {
      categories.push('dueSoon');
    }

    if (extended) {
      categories.push('extended');
    }

    if (hasNoRealPic || hasNoTargetDate) {
      categories.push('unassignedOrNoTarget');
    }

    if (categories.length === 0) return;

    const primaryCategory: WatchlistCategory = categories.includes('overdue')
      ? 'overdue'
      : categories.includes('dueSoon')
      ? 'dueSoon'
      : categories.includes('extended')
      ? 'extended'
      : 'unassignedOrNoTarget';

    let urgencyScore = 0;
    if (categories.includes('overdue')) {
      const overdueMagnitude = Math.max(
        project.delayDays || 0,
        daysUntilTarget !== null && daysUntilTarget < 0 ? Math.abs(daysUntilTarget) : 1
      );
      urgencyScore += 1000 + overdueMagnitude;
    }
    if (categories.includes('dueSoon') && daysUntilTarget !== null) {
      urgencyScore += 500 + (dueSoonWindowDays - daysUntilTarget);
    }
    if (categories.includes('extended')) {
      urgencyScore += 200 + shiftDays + extendCount * 10;
    }
    if (categories.includes('unassignedOrNoTarget')) {
      urgencyScore += 50;
    }

    items.push({
      project,
      categories,
      primaryCategory,
      urgencyScore,
      daysUntilTarget,
      activeStage: getCurrentActiveStage(project),
      extendCount,
      shiftDays,
    });
  });

  items.sort((a, b) => b.urgencyScore - a.urgencyScore);

  return {
    items,
    counts: {
      all: items.length,
      overdue: items.filter((i) => i.categories.includes('overdue')).length,
      dueSoon: items.filter((i) => i.categories.includes('dueSoon')).length,
      extended: items.filter((i) => i.categories.includes('extended')).length,
      unassignedOrNoTarget: items.filter((i) => i.categories.includes('unassignedOrNoTarget')).length,
    },
    scheduleCreep: {
      shiftedProjectsCount,
      extendedProjectsCount,
      totalExtendEvents,
      avgShiftDays:
        shiftedProjectsCount > 0 ? Math.round(totalShiftDaysSum / shiftedProjectsCount) : 0,
    },
  };
}

export function resolveTrendCutoffMonthIndex(
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  selectedYear: string,
  activePICs: string[],
  referenceDate: Date = new Date()
): number {
  const { year: refYear, monthIndex: refMonth } = getWibDateParts(referenceDate);
  const parsedYear = /^\d{4}$/.test(selectedYear) ? parseInt(selectedYear, 10) : null;

  if (parsedYear !== null && parsedYear < refYear) {
    return 11; // Full past year
  }

  let latestActivityMonth = -1;

  projects.forEach((p) => {
    if (p.targetPenyelesaian && isValidISODate(p.targetPenyelesaian)) {
      const yr = p.targetPenyelesaian.slice(0, 4);
      if (selectedYear === 'All' || yr === selectedYear) {
        const mIdx = parseInt(p.targetPenyelesaian.slice(5, 7), 10) - 1;
        // Count finished or actively progressing projects as data-bearing months
        if (
          mIdx >= 0 &&
          mIdx <= 11 &&
          (p.status === 'Completed' || p.status === 'Hold/Cancel' || p.progress > 0)
        ) {
          if (mIdx > latestActivityMonth) latestActivityMonth = mIdx;
        }
      }
    }
  });

  activePICs.forEach((pic) => {
    MONTHS.forEach((month, idx) => {
      const support = getMonthSupportData(manualKPIs, pic, selectedYear, month);
      if (!support) return;
      const hasData =
        (support.kaizenEntries || []).some((e) => e.desc.trim().length > 0) ||
        (support.slaEntries || []).some((e) => e.desc.trim().length > 0) ||
        (support.docScore || 0) > 0 ||
        Object.values(support.behavior || {}).some((v) => v > 0);
      if (hasData && idx > latestActivityMonth) {
        latestActivityMonth = idx;
      }
    });
  });

  if (parsedYear === refYear) {
    return Math.min(11, Math.max(refMonth, latestActivityMonth));
  }

  // Future year or 'All'
  return latestActivityMonth >= 0 ? latestActivityMonth : refMonth;
}

export interface KPITrendPoint {
  name: string;
  monthIndex: number;
  score: number | null;
  ideal: number;
  isFuture: boolean;
}

export function buildKPITrendSeries(
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  selectedYear: string,
  activePICs: string[],
  mode: KPITrendMode,
  referenceDate: Date = new Date(),
  period: DashboardPeriodFilter = 'FULL_YEAR',
  teamUsers: UserAccount[] = []
): { points: KPITrendPoint[]; cutoffMonthIndex: number; latestScore: number } {
  const { startMonth, endMonth } = getPeriodMonthBounds(period, referenceDate);
  const rawCutoff = resolveTrendCutoffMonthIndex(
    projects,
    manualKPIs,
    selectedYear,
    activePICs,
    referenceDate
  );
  const cutoffMonthIndex = Math.min(endMonth, rawCutoff);

  const picMonthlyScores: Record<string, number[]> = {};
  const picCumulativeScores: Record<string, number[]> = {};

  const effectiveCutoff = Math.min(endMonth, cutoffMonthIndex);
  const windowMonths =
    effectiveCutoff >= startMonth ? MONTHS.slice(startMonth, effectiveCutoff + 1) : [];

  activePICs.forEach((pic) => {
    const monthly: number[] = Array(12).fill(0);
    const cumulative: number[] = Array(12).fill(0);

    if (windowMonths.length > 0) {
      const unified = buildUnifiedEmployeeMonthlyKPI({
        projects,
        picKey: pic,
        manualKPIs,
        selectedYear,
        teamUsers,
        monthsList: windowMonths,
      });
      for (let idx = startMonth; idx <= effectiveCutoff; idx++) {
        const month = MONTHS[idx];
        monthly[idx] = unified.monthlyTotalByMonth[month] ?? 0;
        cumulative[idx] = unified.cumulativeTotalByMonth[month] ?? 0;
      }
    }

    picMonthlyScores[pic] = monthly;
    picCumulativeScores[pic] = cumulative;
  });

  const points: KPITrendPoint[] = [];
  for (let idx = startMonth; idx <= endMonth; idx++) {
    const month = MONTHS[idx];
    const isFuture = idx > cutoffMonthIndex;
    if (isFuture || activePICs.length === 0) {
      points.push({
        name: month,
        monthIndex: idx,
        score: isFuture ? null : 0,
        ideal: 80,
        isFuture,
      });
      continue;
    }

    let monthSum = 0;
    activePICs.forEach((pic) => {
      const series = mode === 'cumulative' ? picCumulativeScores[pic] : picMonthlyScores[pic];
      monthSum += series?.[idx] || 0;
    });

    points.push({
      name: month,
      monthIndex: idx,
      score: Number((monthSum / activePICs.length).toFixed(1)),
      ideal: 80,
      isFuture: false,
    });
  }

  const latestPoint =
    cutoffMonthIndex >= startMonth
      ? points.find((pt) => pt.monthIndex === cutoffMonthIndex)
      : undefined;
  const latestScore = latestPoint?.score ?? 0;

  return { points, cutoffMonthIndex, latestScore };
}

export interface TeamWorkloadRow {
  picKey: string;
  fullName: string;
  initials: string;
  section: Section;
  roleTitle: string;
  totalProjects: number;
  activeCount: number;
  activeHeavy: number;
  activeMedium: number;
  activeEasy: number;
  weightedActiveLoad: number;
  loadLevel: 'Tinggi' | 'Normal' | 'Ringan';
  overdueCount: number;
  completedCount: number;
  holdCancelCount: number;
  onTimeRate: number;
  kpiYtd: number;
}

export function buildTeamWorkloadMatrix(
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  selectedYear: string,
  teamUsers: UserAccount[] = [],
  referenceDate: Date = new Date(),
  period: DashboardPeriodFilter = 'FULL_YEAR'
): TeamWorkloadRow[] {
  const picSet = new Set<string>();
  projects.forEach((p) => {
    extractPICs(p.pic).forEach((pic) => {
      if (isRegisteredPic(pic, teamUsers)) picSet.add(pic);
    });
  });

  const picList = Array.from(picSet);
  const { startMonth, endMonth } = getPeriodMonthBounds(period, referenceDate);
  const rawCutoff = resolveTrendCutoffMonthIndex(
    projects,
    manualKPIs,
    selectedYear,
    picList,
    referenceDate
  );
  const effectiveEndMonth = Math.min(endMonth, rawCutoff);

  const rows: TeamWorkloadRow[] = picList.map((picKey) => {
    const empProjects = projects.filter((p) => extractPICs(p.pic).includes(picKey));
    const user = getUserByPicKey(picKey, teamUsers);

    let activeCount = 0;
    let activeHeavy = 0;
    let activeMedium = 0;
    let activeEasy = 0;
    let overdueCount = 0;
    let completedCount = 0;
    let holdCancelCount = 0;

    empProjects.forEach((p) => {
      const status = getEffectiveProjectStatus(p, referenceDate);
      if (status === 'Completed') {
        completedCount += 1;
      } else if (status === 'Hold/Cancel') {
        holdCancelCount += 1;
      } else {
        activeCount += 1;
        if (status === 'Overdue') overdueCount += 1;
        if (p.kategori === 'Heavy') activeHeavy += 1;
        else if (p.kategori === 'Medium') activeMedium += 1;
        else activeEasy += 1;
      }
    });

    const weightedActiveLoad = activeHeavy * 3 + activeMedium * 2 + activeEasy * 1;
    const loadLevel: TeamWorkloadRow['loadLevel'] =
      weightedActiveLoad >= 10 || overdueCount >= 2
        ? 'Tinggi'
        : weightedActiveLoad >= 4
        ? 'Normal'
        : 'Ringan';

    // Period-scoped cumulative KPI through effectiveEndMonth (1:1 synced with Performance KPI & IPP Excel across all 6 role/section engines + KPI Snapshots)
    const elapsedMonths =
      effectiveEndMonth >= startMonth ? MONTHS.slice(startMonth, effectiveEndMonth + 1) : [];
    const lastElapsedMonth = elapsedMonths[elapsedMonths.length - 1];
    const unified =
      elapsedMonths.length > 0
        ? buildUnifiedEmployeeMonthlyKPI({
            projects,
            picKey,
            manualKPIs,
            selectedYear,
            teamUsers,
            monthsList: elapsedMonths,
          })
        : null;
    const kpiYtd =
      lastElapsedMonth && unified
        ? Number((unified.cumulativeTotalByMonth[lastElapsedMonth] ?? 0).toFixed(1))
        : 0;

    const section =
      user?.section && user.section !== 'All'
        ? user.section
        : empProjects[0]?.section || 'All';

    return {
      picKey,
      fullName: user?.fullName || picKey,
      initials: user?.initials || picKey.slice(0, 2).toUpperCase(),
      section,
      roleTitle: user?.title || (section !== 'All' ? `PIC · ${section}` : 'PIC'),
      totalProjects: empProjects.length,
      activeCount,
      activeHeavy,
      activeMedium,
      activeEasy,
      weightedActiveLoad,
      loadLevel,
      overdueCount,
      completedCount,
      holdCancelCount,
      onTimeRate: calculateOverallSLACompliance(empProjects, referenceDate),
      kpiYtd,
    };
  });

  // Sort by highest active workload first, then overdue, then total projects
  rows.sort(
    (a, b) =>
      b.weightedActiveLoad - a.weightedActiveLoad ||
      b.overdueCount - a.overdueCount ||
      b.totalProjects - a.totalProjects ||
      a.picKey.localeCompare(b.picKey)
  );

  return rows;
}

/**
 * Lightweight O(N) workload summary (skips 12-month KPI calculation)
 * used by the Overview executive summary banner so overloaded PICs are surfaced immediately.
 */
export function buildLightweightTeamLoadSummary(
  projects: Project[],
  teamUsers: UserAccount[] = [],
  referenceDate: Date = new Date()
): TeamWorkloadRow[] {
  const byPic = new Map<
    string,
    {
      total: number;
      active: number;
      heavy: number;
      medium: number;
      easy: number;
      overdue: number;
      completed: number;
      holdCancel: number;
      firstSection: Section;
    }
  >();

  projects.forEach((p) => {
    const status = getEffectiveProjectStatus(p, referenceDate);
    extractPICs(p.pic).forEach((picKey) => {
      if (!isRegisteredPic(picKey, teamUsers)) return;
      const entry = byPic.get(picKey) || {
        total: 0,
        active: 0,
        heavy: 0,
        medium: 0,
        easy: 0,
        overdue: 0,
        completed: 0,
        holdCancel: 0,
        firstSection: p.section || 'All',
      };
      entry.total += 1;
      if (status === 'Completed') entry.completed += 1;
      else if (status === 'Hold/Cancel') entry.holdCancel += 1;
      else {
        entry.active += 1;
        if (status === 'Overdue') entry.overdue += 1;
        if (p.kategori === 'Heavy') entry.heavy += 1;
        else if (p.kategori === 'Medium') entry.medium += 1;
        else entry.easy += 1;
      }
      byPic.set(picKey, entry);
    });
  });

  const rows: TeamWorkloadRow[] = Array.from(byPic.entries()).map(([picKey, stat]) => {
    const user = getUserByPicKey(picKey, teamUsers);
    const weightedActiveLoad = stat.heavy * 3 + stat.medium * 2 + stat.easy;
    const loadLevel: TeamWorkloadRow['loadLevel'] =
      weightedActiveLoad >= 10 || stat.overdue >= 2
        ? 'Tinggi'
        : weightedActiveLoad >= 4
        ? 'Normal'
        : 'Ringan';
    const section = user?.section && user.section !== 'All' ? user.section : stat.firstSection;
    return {
      picKey,
      fullName: user?.fullName || picKey,
      initials: user?.initials || picKey.slice(0, 2).toUpperCase(),
      section,
      roleTitle: user?.title || (section !== 'All' ? `PIC · ${section}` : 'PIC'),
      totalProjects: stat.total,
      activeCount: stat.active,
      activeHeavy: stat.heavy,
      activeMedium: stat.medium,
      activeEasy: stat.easy,
      weightedActiveLoad,
      loadLevel,
      overdueCount: stat.overdue,
      completedCount: stat.completed,
      holdCancelCount: stat.holdCancel,
      onTimeRate: 0,
      kpiYtd: 0,
    };
  });

  rows.sort(
    (a, b) =>
      b.weightedActiveLoad - a.weightedActiveLoad ||
      b.overdueCount - a.overdueCount ||
      b.totalProjects - a.totalProjects ||
      a.picKey.localeCompare(b.picKey)
  );

  return rows;
}


export interface SectionHealthRow {
  section: WorkSection;
  totalProjects: number;
  completedCount: number;
  ongoingCount: number;
  overdueCount: number;
  holdCancelCount: number;
  completionRate: number;
  onTimeSlaRate: number;
  activeDelayDays: number;
  overdueTargetDays: number;
  avgKpiYtd: number;
  activePicCount: number;
  workingPicCount: number;
}

export function buildSectionHealthScorecard(
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  selectedYear: string,
  accessibleSections: Section[],
  referenceDate: Date = new Date(),
  period: DashboardPeriodFilter = 'FULL_YEAR',
  teamUsers: UserAccount[] = [],
  precomputedWorkload?: TeamWorkloadRow[]
): SectionHealthRow[] {
  const sectionsToInclude: WorkSection[] = accessibleSections.includes('All')
    ? WORK_SECTIONS
    : WORK_SECTIONS.filter((s) => accessibleSections.includes(s));

  // Single source of truth for PIC ownership & YTD KPI per section (eliminates cross-section double counting)
  const workloadRows =
    precomputedWorkload ??
    buildTeamWorkloadMatrix(
      projects,
      manualKPIs,
      selectedYear,
      teamUsers,
      referenceDate,
      period
    );

  const refUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate()
  );

  return sectionsToInclude.map((section) => {
    const secProjects = projects.filter((p) => p.section === section);
    let completedCount = 0;
    let ongoingCount = 0;
    let overdueCount = 0;
    let holdCancelCount = 0;
    let activeDelayDays = 0;
    let overdueTargetDays = 0;

    secProjects.forEach((p) => {
      const status = getEffectiveProjectStatus(p, referenceDate);
      const delay = Math.max(0, Math.round(p.delayDays || 0));
      if (status === 'Completed') completedCount += 1;
      else if (status === 'On-Going') ongoingCount += 1;
      else if (status === 'Overdue') {
        overdueCount += 1;
        activeDelayDays += delay;
        if (p.targetPenyelesaian && isValidISODate(p.targetPenyelesaian)) {
          const targetUtc = new Date(`${p.targetPenyelesaian.trim().slice(0, 10)}T00:00:00Z`).getTime();
          if (targetUtc < refUtc) {
            overdueTargetDays += Math.round((refUtc - targetUtc) / (1000 * 60 * 60 * 24));
          }
        }
      } else if (status === 'Hold/Cancel') {
        holdCancelCount += 1;
      }
    });

    const sectionWorkloadRows = workloadRows.filter((row) => row.section === section);
    const activePicCount = sectionWorkloadRows.length;
    const workingPicCount = sectionWorkloadRows.filter((row) => row.activeCount > 0).length;
    const avgKpiYtd =
      sectionWorkloadRows.length > 0
        ? Number(
            (
              sectionWorkloadRows.reduce((sum, row) => sum + row.kpiYtd, 0) /
              sectionWorkloadRows.length
            ).toFixed(1)
          )
        : 0;

    return {
      section,
      totalProjects: secProjects.length,
      completedCount,
      ongoingCount,
      overdueCount,
      holdCancelCount,
      completionRate:
        secProjects.length > 0
          ? Number(((completedCount / secProjects.length) * 100).toFixed(1))
          : 0,
      onTimeSlaRate: calculateOverallSLACompliance(secProjects, referenceDate),
      activeDelayDays,
      overdueTargetDays,
      avgKpiYtd,
      activePicCount,
      workingPicCount,
    };
  });
}

export interface StageBottleneckRow {
  stageIndex: number;
  stageNumber: number;
  stageName: string;
  activeWaitingCount: number;
  delayedOccurrences: number;
  totalDelayWorkingDays: number;
  avgDelayWorkingDays: number;
}

export function buildStageBottleneckAnalysis(projects: Project[]): StageBottleneckRow[] {
  const rows: StageBottleneckRow[] = SLA_STEPS.map((name, idx) => ({
    stageIndex: idx,
    stageNumber: idx + 1,
    stageName: name,
    activeWaitingCount: 0,
    delayedOccurrences: 0,
    totalDelayWorkingDays: 0,
    avgDelayWorkingDays: 0,
  }));

  projects.forEach((project) => {
    const status = getEffectiveProjectStatus(project);
    const skipped = project.skippedSteps || {};
    const actualDates = normalizeActualDates(project.actualDates);
    const defaultTargets = getDefaultTargetDates(project.targetPenyelesaian);

    // 1. Where are active projects currently waiting?
    if (status === 'On-Going' || status === 'Overdue') {
      const current = getCurrentActiveStage(project);
      if (current.stageIndex >= 0 && current.stageIndex < rows.length) {
        rows[current.stageIndex].activeWaitingCount += 1;
      }
    }

    // 2. Which stages historically accumulate delays?
    if (status !== 'Hold/Cancel') {
      SLA_STEPS.forEach((_, idx) => {
        if (skipped[idx]) return;
        const actual = actualDates[idx];
        const target = project.targetDates?.[idx] || defaultTargets[idx];
        if (actual && target) {
          const delayedDays = getWorkingDaysDelayed(target, actual);
          if (delayedDays > 0) {
            rows[idx].delayedOccurrences += 1;
            rows[idx].totalDelayWorkingDays += delayedDays;
          }
        }
      });
    }
  });

  rows.forEach((r) => {
    r.avgDelayWorkingDays =
      r.delayedOccurrences > 0
        ? Number((r.totalDelayWorkingDays / r.delayedOccurrences).toFixed(1))
        : 0;
  });

  return rows;
}

export interface RequesterSummary {
  requester: string;
  total: number;
  active: number;
  completed: number;
  sharePct: number;
}

export interface ProjectGroupSummary {
  group: string;
  sheet: ProjectSheetGroup;
  count: number;
}

export interface PortfolioMixResult {
  mainCount: number;
  additionalCount: number;
  panelMiCount: number;
  mainPct: number;
  additionalPct: number;
  panelMiPct: number;
  groupBreakdown: ProjectGroupSummary[];
  topRequesters: RequesterSummary[];
}

export function buildPortfolioMixAndRequesters(projects: Project[]): PortfolioMixResult {
  let mainCount = 0;
  let additionalCount = 0;
  let panelMiCount = 0;
  const groupMap = new Map<string, { sheet: ProjectSheetGroup; count: number }>();
  const requesterMap = new Map<string, { total: number; active: number; completed: number }>();

  projects.forEach((p) => {
    const sheet = classifySheetGroup(p);
    if (sheet === 'MAIN') mainCount += 1;
    else if (sheet === 'ADDITIONAL_PANEL_MI') panelMiCount += 1;
    else additionalCount += 1;

    const fallbackGroup =
      sheet === 'MAIN'
        ? 'MAIN'
        : sheet === 'ADDITIONAL_PANEL_MI'
        ? 'ADDITIONAL PANEL MI'
        : 'ADDITIONAL';
    const groupKey = (p.projectGroup || fallbackGroup).trim().toUpperCase();
    const prevGroup = groupMap.get(groupKey);
    if (prevGroup) {
      prevGroup.count += 1;
    } else {
      groupMap.set(groupKey, { sheet, count: 1 });
    }

    const reqKey = (p.requestBy || 'Tidak Tercatat').trim().toUpperCase();
    const prevReq = requesterMap.get(reqKey) || { total: 0, active: 0, completed: 0 };
    prevReq.total += 1;
    const status = getEffectiveProjectStatus(p);
    if (status === 'Completed') prevReq.completed += 1;
    else if (status === 'On-Going' || status === 'Overdue') prevReq.active += 1;
    requesterMap.set(reqKey, prevReq);
  });

  const total = projects.length;
  const groupBreakdown: ProjectGroupSummary[] = Array.from(groupMap.entries())
    .map(([group, val]) => ({ group, sheet: val.sheet, count: val.count }))
    .sort((a, b) => b.count - a.count);

  const topRequesters: RequesterSummary[] = Array.from(requesterMap.entries())
    .map(([requester, val]) => ({
      requester,
      total: val.total,
      active: val.active,
      completed: val.completed,
      sharePct: total > 0 ? Number(((val.total / total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  return {
    mainCount,
    additionalCount,
    panelMiCount,
    mainPct: total > 0 ? Number(((mainCount / total) * 100).toFixed(1)) : 0,
    additionalPct: total > 0 ? Number(((additionalCount / total) * 100).toFixed(1)) : 0,
    panelMiPct: total > 0 ? Number(((panelMiCount / total) * 100).toFixed(1)) : 0,
    groupBreakdown,
    topRequesters,
  };
}

export interface MissingQualitativeProject {
  project: Project;
  missingBenefit: boolean;
  missingSensoric: boolean;
}

export interface MissingSupportEmployee {
  picKey: string;
  fullName: string;
  section: Section;
  missingBehavior: boolean;
  missingDocScore: boolean;
  missingKaizen: boolean;
  missingSla: boolean;
}

export interface KPIComponentHealth {
  key: string;
  label: string;
  avgAch: number;
  category: 'Project' | 'Support' | 'Behavior';
}

export interface KPIGovernanceAudit {
  referenceMonthName: string;
  missingQualitativeProjects: MissingQualitativeProject[];
  missingBenefitCount: number;
  missingSensoricCount: number;
  missingSupportEmployees: MissingSupportEmployee[];
  weakestComponents: KPIComponentHealth[];
}

export function buildKPIGovernanceAudit(
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  selectedYear: string,
  activePICs: string[],
  teamUsers: UserAccount[] = [],
  referenceDate: Date = new Date(),
  period: DashboardPeriodFilter = 'FULL_YEAR'
): KPIGovernanceAudit {
  const { startMonth, endMonth } = getPeriodMonthBounds(period, referenceDate);
  const rawCutoff = resolveTrendCutoffMonthIndex(
    projects,
    manualKPIs,
    selectedYear,
    activePICs,
    referenceDate
  );
  const referenceMonthIndex = Math.max(startMonth, Math.min(endMonth, rawCutoff));
  const referenceMonthName = MONTHS[referenceMonthIndex] || MONTHS[0];

  const missingQualitativeProjects: MissingQualitativeProject[] = [];
  let missingBenefitCount = 0;
  let missingSensoricCount = 0;

  projects.forEach((p) => {
    const status = getEffectiveProjectStatus(p);
    if (status !== 'Completed') return;
    const missingBenefit = !p.benefitResult || !p.benefitResult.trim();
    const missingSensoric = !p.sensoricResult || !p.sensoricResult.trim();
    if (missingBenefit) missingBenefitCount += 1;
    if (missingSensoric) missingSensoricCount += 1;
    if (missingBenefit || missingSensoric) {
      missingQualitativeProjects.push({
        project: p,
        missingBenefit,
        missingSensoric,
      });
    }
  });

  // Sort most recent targetPenyelesaian first
  missingQualitativeProjects.sort((a, b) =>
    (b.project.targetPenyelesaian || '').localeCompare(a.project.targetPenyelesaian || '')
  );

  const missingSupportEmployees: MissingSupportEmployee[] = [];
  activePICs.forEach((picKey) => {
    if (!isRegisteredPic(picKey, teamUsers)) return;
    const user = getUserByPicKey(picKey, teamUsers);
    if (user && !isUserActive(user)) return;
    const support = getMonthSupportData(manualKPIs, picKey, selectedYear, referenceMonthName);

    const behaviorVals = Object.values(support?.behavior || {});
    const missingBehavior = behaviorVals.length === 0 || behaviorVals.every((v) => !v || v <= 0);
    const hasSpecializedDoc =
      Boolean(support?.sectionHead?.docScoreOverride && support.sectionHead.docScoreOverride > 0) ||
      Boolean(
        support?.impStaff &&
          ((support.impStaff.docAuditScore !== null && support.impStaff.docAuditScore !== undefined) ||
            (support.impStaff.reportAccuracyEntries?.length ?? 0) > 0)
      ) ||
      Boolean(
        support?.rtlStaff &&
          (Boolean(support.rtlStaff.auditEntry) ||
            Object.keys(support.rtlStaff.projectOverrides || {}).length > 0)
      ) ||
      Boolean(
        support?.nplStaff &&
          ((support.nplStaff.docAudits?.length ?? 0) > 0 ||
            (support.nplStaff.reportDocs?.length ?? 0) > 0)
      );
    const missingDocScore = (!support || (support.docScore || 0) <= 0) && !hasSpecializedDoc;
    const missingKaizen =
      !support || !(support.kaizenEntries || []).some((e) => e && e.desc.trim().length > 0);
    const missingSla =
      !support || !(support.slaEntries || []).some((e) => e && e.desc.trim().length > 0);

    if (missingBehavior || missingDocScore || missingKaizen || missingSla) {
      missingSupportEmployees.push({
        picKey,
        fullName: user?.fullName || picKey,
        section: user?.section || 'All',
        missingBehavior,
        missingDocScore,
        missingKaizen,
        missingSla,
      });
    }
  });

  // Compute weakest KPI components using each active PIC's true role/section KPI engine + KPI Snapshots
  const elapsedMonths = MONTHS.slice(startMonth, referenceMonthIndex + 1);
  const componentMap = new Map<
    string,
    { key: string; label: string; category: KPIComponentHealth['category']; sum: number; count: number }
  >();

  const normalizeComponentBucket = (
    rowKey: string,
    rowLabel: string,
    rowCategory: KPIComponentHealth['category'],
    isMixedProfiles: boolean
  ): { key: string; label: string; category: KPIComponentHealth['category'] } => {
    if (rowCategory === 'Behavior') {
      return {
        key: 'behavior',
        label: `Behavior Review (${referenceMonthName})`,
        category: 'Behavior',
      };
    }
    if (!isMixedProfiles) {
      const cleanLabel = rowLabel.replace(/^[a-z0-9]+\.\s*/i, '').trim();
      return {
        key: rowKey,
        label:
          rowCategory === 'Support'
            ? `${cleanLabel} (${referenceMonthName})`
            : cleanLabel,
        category: rowCategory,
      };
    }
    // Cross-section/multi-role canonical grouping so BOD All-Sections audit stays clean and comparable
    const lower = rowKey.toLowerCase();
    if (lower.includes('timeline')) {
      return { key: 'timeline', label: 'Timeline Accuracy', category: 'Project' };
    }
    if (lower.includes('benefit') || lower.includes('acceptance') || lower === 'formquality') {
      return { key: 'benefit', label: 'Benefit / Kualitas Produk', category: 'Project' };
    }
    if (lower.includes('sensor')) {
      return { key: 'sensoric', label: 'Sensoric Test / Analisis', category: 'Project' };
    }
    if (lower.includes('speed') || lower === 'formrep') {
      return { key: 'speed', label: 'Speed / Efisiensi', category: 'Project' };
    }
    if (lower.includes('comp') || lower.includes('compliance')) {
      return { key: 'comp', label: 'Sistem Compliance (SLA)', category: 'Project' };
    }
    if (lower.includes('basic') || lower.includes('report')) {
      return { key: 'basic', label: 'Basic Principle / Akurasi Laporan', category: 'Project' };
    }
    if (lower.includes('prod') || lower.includes('closedproject')) {
      return { key: 'prod', label: 'Productivity Level', category: 'Project' };
    }
    if (lower.includes('doc')) {
      return { key: 'doc', label: `Documentation (${referenceMonthName})`, category: 'Support' };
    }
    if (lower.includes('imp') || lower.includes('kaizen')) {
      return { key: 'imp', label: `Kaizen / Improvement (${referenceMonthName})`, category: 'Support' };
    }
    if (lower === 'sla') {
      return { key: 'sla', label: `SLA Support (${referenceMonthName})`, category: 'Support' };
    }
    const cleanLabel = rowLabel.replace(/^[a-z0-9]+\.\s*/i, '').trim();
    return { key: rowKey, label: cleanLabel, category: rowCategory };
  };

  const unifiedResults = activePICs.map((pic) =>
    buildUnifiedEmployeeMonthlyKPI({
      projects,
      picKey: pic,
      manualKPIs,
      selectedYear,
      teamUsers,
      monthsList: elapsedMonths.length > 0 ? elapsedMonths : [referenceMonthName],
    })
  );
  const distinctProfiles = new Set(unifiedResults.map((r) => r.profile));
  const isMixedProfiles = distinctProfiles.size > 1;
  const allMtppDefault = distinctProfiles.size === 1 && distinctProfiles.has('mtpp-staff');

  if (unifiedResults.length > 0 && !allMtppDefault) {
    unifiedResults.forEach((unified) => {
      let behaviorSum = 0;
      let behaviorCount = 0;
      unified.rows.forEach((row) => {
        const cell = row.months[referenceMonthName];
        if (row.category === 'Behavior') {
          behaviorSum += cell?.achPct ?? 0;
          behaviorCount += 1;
          return;
        }
        const bucket = normalizeComponentBucket(row.key, row.label, row.category, isMixedProfiles);
        const existing = componentMap.get(bucket.key) || {
          ...bucket,
          sum: 0,
          count: 0,
        };
        existing.sum += cell?.achPct ?? 0;
        existing.count += 1;
        componentMap.set(bucket.key, existing);
      });

      const bBucket = componentMap.get('behavior') || {
        key: 'behavior',
        label: `Behavior Review (${referenceMonthName})`,
        category: 'Behavior' as const,
        sum: 0,
        count: 0,
      };
      bBucket.sum += behaviorCount > 0 ? behaviorSum / behaviorCount : 0;
      bBucket.count += 1;
      componentMap.set('behavior', bBucket);
    });
  }

  let weakestComponents: KPIComponentHealth[];
  if (componentMap.size > 0) {
    weakestComponents = Array.from(componentMap.values()).map((entry) => ({
      key: entry.key,
      label: entry.label,
      avgAch: entry.count > 0 ? Math.round(entry.sum / entry.count) : 0,
      category: entry.category,
    }));
  } else {
    // MTPP / default or empty-PIC fallback (uses effective snapshot projects if active)
    const effectiveProjectsPool =
      unifiedResults.length === 1 ? unifiedResults[0].effectiveProjects : projects;
    const evaluableProjects = effectiveProjectsPool.filter(
      (p) => getEffectiveProjectStatus(p) !== 'Hold/Cancel'
    );
    const projectKpis = evaluableProjects.map((p) => getProjectKPI(p));
    const avgProj = (key: keyof ReturnType<typeof getProjectKPI>) =>
      projectKpis.length > 0
        ? Math.round(projectKpis.reduce((sum, item) => sum + item[key], 0) / projectKpis.length)
        : 0;

    let docSum = 0;
    let behaviorSum = 0;
    let kaizenSum = 0;
    activePICs.forEach((pic) => {
      const support = getMonthSupportData(manualKPIs, pic, selectedYear, referenceMonthName);
      docSum += Math.max(0, Math.min(100, support?.docScore || 0));
      const b = support?.behavior;
      const bAvg = b ? (b.resp + b.pos + b.exc + b.compas + b.team) / 5 : 0;
      behaviorSum += bAvg;
      const hasKaizen = (support?.kaizenEntries || []).some((e) => e && e.desc.trim().length > 0);
      kaizenSum += hasKaizen ? 100 : 0;
    });

    const picDivisor = activePICs.length || 1;

    weakestComponents = [
      { key: 'timeline', label: 'Timeline Accuracy', avgAch: avgProj('timeline'), category: 'Project' },
      { key: 'benefit', label: 'Benefit Result', avgAch: avgProj('benefit'), category: 'Project' },
      { key: 'sensoric', label: 'Sensoric Test', avgAch: avgProj('sensoric'), category: 'Project' },
      { key: 'speed', label: 'Speed (No Delay)', avgAch: avgProj('speed'), category: 'Project' },
      { key: 'comp', label: 'SLA Compliance', avgAch: avgProj('comp'), category: 'Project' },
      { key: 'basic', label: 'Basic Principle (<2 Rev)', avgAch: avgProj('basic'), category: 'Project' },
      {
        key: 'doc',
        label: `Documentation (${referenceMonthName})`,
        avgAch: activePICs.length > 0 ? Math.round(docSum / picDivisor) : 0,
        category: 'Support',
      },
      {
        key: 'imp',
        label: `Kaizen / Improvement (${referenceMonthName})`,
        avgAch: activePICs.length > 0 ? Math.round(kaizenSum / picDivisor) : 0,
        category: 'Support',
      },
      {
        key: 'behavior',
        label: `Behavior Review (${referenceMonthName})`,
        avgAch: activePICs.length > 0 ? Math.round(behaviorSum / picDivisor) : 0,
        category: 'Behavior',
      },
    ];
  }
  weakestComponents.sort((a, b) => a.avgAch - b.avgAch);

  return {
    referenceMonthName,
    missingQualitativeProjects,
    missingBenefitCount,
    missingSensoricCount,
    missingSupportEmployees,
    weakestComponents,
  };
}

export interface ActiveBellAlert {
  project: Project;
  severity: 'critical' | 'warning' | 'info';
  reason: string;
}

/**
 * Unified active alert list for Header Bell & "Needs Attention" filter.
 * Mirrors buildActionWatchlist so Header Bell, Top KPI Card, and Watchlist Panel
 * always display the exact same count of active projects requiring action.
 */
export function buildActiveBellAlerts(
  projects: Project[],
  referenceDate: Date = new Date()
): ActiveBellAlert[] {
  const watchlist = buildActionWatchlist(projects, referenceDate);

  return watchlist.items.map((item) => {
    const { project, daysUntilTarget, shiftDays, extendCount } = item;
    if (item.categories.includes('overdue')) {
      const reason =
        project.delayDays > 0
          ? `Overdue · ${project.delayDays} hr delay`
          : daysUntilTarget !== null && daysUntilTarget < 0
          ? `Lewat target · ${Math.abs(daysUntilTarget)} hr`
          : 'Status Overdue';
      return { project, severity: 'critical', reason };
    }
    if (item.categories.includes('dueSoon') && daysUntilTarget !== null) {
      const reason =
        daysUntilTarget === 0
          ? 'Jatuh tempo hari ini'
          : `Due dalam ${daysUntilTarget} hari`;
      return { project, severity: 'warning', reason };
    }
    if (item.categories.includes('extended')) {
      const reason =
        shiftDays > 0
          ? `Extend ${extendCount}x · Geser +${shiftDays} hr`
          : `Pernah di-extend ${extendCount}x`;
      return { project, severity: 'warning', reason };
    }
    return {
      project,
      severity: 'info',
      reason: project.targetNote
        ? `Catatan: ${project.targetNote}`
        : 'PIC / Tanggal target belum lengkap',
    };
  });
}

export interface ExecutiveSummaryInsight {
  tone: 'healthy' | 'attention' | 'critical';
  headline: string;
  detail: string;
}

/**
 * Generates a concise, plain-language Indonesian summary banner for managers and staff
 * to understand dashboard health in under 3 seconds.
 */
export function buildExecutiveSummaryInsight(params: {
  totalProjects: number;
  completedProjects: number;
  onTimeSlaRate: number;
  watchlist: ActionWatchlistResult;
  teamWorkload: TeamWorkloadRow[];
  isManagerOrLead: boolean;
}): ExecutiveSummaryInsight {
  const {
    totalProjects,
    completedProjects,
    onTimeSlaRate,
    watchlist,
    teamWorkload,
    isManagerOrLead,
  } = params;

  if (totalProjects === 0) {
    return {
      tone: 'healthy',
      headline: 'Belum ada project pada filter yang dipilih.',
      detail: 'Ubah filter Section, PIC, atau Periode untuk melihat ringkasan kinerja.',
    };
  }

  const overdueCount = watchlist.counts.overdue;
  const dueSoonCount = watchlist.counts.dueSoon;
  const totalRiskCount = watchlist.counts.all;

  let headline = '';
  let tone: ExecutiveSummaryInsight['tone'] = 'healthy';

  if (overdueCount > 0 && dueSoonCount > 0) {
    headline = `Ada ${overdueCount} project aktif melewati jadwal dan ${dueSoonCount} jatuh tempo ≤ 14 hari.`;
    tone = 'critical';
  } else if (overdueCount > 0) {
    headline = `Ada ${overdueCount} project aktif melewati jadwal yang perlu segera ditindaklanjuti.`;
    tone = 'critical';
  } else if (dueSoonCount > 0) {
    headline = `Ada ${dueSoonCount} project aktif jatuh tempo dalam 14 hari ke depan.`;
    tone = 'attention';
  } else if (totalRiskCount > 0) {
    headline = `Ada ${totalRiskCount} project aktif perlu pengecekan jadwal atau kelengkapan PIC.`;
    tone = 'attention';
  } else {
    headline = 'Seluruh project aktif berjalan sesuai jadwal tanpa keterlambatan.';
    tone = onTimeSlaRate < 85 ? 'attention' : 'healthy';
  }

  const detailParts: string[] = [];

  if (isManagerOrLead && teamWorkload.length > 0) {
    const highLoadPics = teamWorkload
      .filter((row) => row.loadLevel === 'Tinggi')
      .slice(0, 2)
      .map((row) => row.fullName.split(' ')[0]);
    if (highLoadPics.length > 0) {
      detailParts.push(`Beban tertinggi: ${highLoadPics.join(' & ')}`);
    } else if (teamWorkload[0].weightedActiveLoad > 0) {
      detailParts.push(
        `Beban aktif tertinggi: ${teamWorkload[0].fullName.split(' ')[0]} (${teamWorkload[0].activeCount} aktif)`
      );
    }
  } else {
    detailParts.push(`${completedProjects} dari ${totalProjects} project selesai`);
  }

  const slaSuffix =
    onTimeSlaRate >= 85 ? 'sesuai target 85%' : 'di bawah target 85%';
  detailParts.push(`On-Time SLA ${onTimeSlaRate.toFixed(1)}% (${slaSuffix})`);

  return {
    tone,
    headline,
    detail: detailParts.join(' · '),
  };
}

