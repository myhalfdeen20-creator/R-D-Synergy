import { EmployeeSupportData, MonthData, Project, Section } from '../types';
import { extractPICs, getEffectiveProjectStatus, getMonthSupportData, MONTHS } from '../utils';

export type KPIQuarterId = 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type KPIPeriodRange = 'ALL' | KPIQuarterId | 'H1' | 'H2';

export const KPI_QUARTER_MONTHS: Record<KPIQuarterId, string[]> = {
  Q1: ['Jan', 'Feb', 'Mar'],
  Q2: ['Apr', 'May', 'Jun'],
  Q3: ['Jul', 'Aug', 'Sep'],
  Q4: ['Oct', 'Nov', 'Dec'],
};

export const KPI_PERIOD_MONTHS: Record<KPIPeriodRange, string[]> = {
  ALL: MONTHS,
  Q1: KPI_QUARTER_MONTHS.Q1,
  Q2: KPI_QUARTER_MONTHS.Q2,
  Q3: KPI_QUARTER_MONTHS.Q3,
  Q4: KPI_QUARTER_MONTHS.Q4,
  H1: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
  H2: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

export function getQuarterForMonthIndex(monthIndex: number): KPIQuarterId {
  if (monthIndex <= 2) return 'Q1';
  if (monthIndex <= 5) return 'Q2';
  if (monthIndex <= 8) return 'Q3';
  return 'Q4';
}

export function monthDataHasAnyEntry(data?: MonthData): boolean {
  if (!data) return false;
  const hasKaizen = (data.kaizenEntries || []).some((k) => k.desc.trim().length > 0);
  const hasSla = (data.slaEntries || []).some((s) => s.desc.trim().length > 0);
  const hasCostTrials = (data.costTrials || []).some(
    (ct) =>
      ct.projectName.trim().length > 0 ||
      (ct.materials || []).some((m) => m.name.trim().length > 0 || (m.totalPrice || 0) > 0)
  );
  const hasBehavior = Object.values(data.behavior || {}).some((v) => Number(v) > 0);
  return hasKaizen || hasSla || hasCostTrials || (data.docScore || 0) > 0 || hasBehavior;
}

export function countEmployeeManualKPIMonths(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  selectedYear: string
): number {
  if (!picKey) return 0;
  const normalizedTarget = picKey.trim().toUpperCase();
  const matchedKey = Object.keys(manualKPIs).find(
    (key) => key.trim().toUpperCase() === normalizedTarget
  );
  if (!matchedKey) return 0;
  let count = 0;
  MONTHS.forEach((month) => {
    if (monthDataHasAnyEntry(getMonthSupportData(manualKPIs, matchedKey, selectedYear, month))) {
      count += 1;
    }
  });
  return count;
}

export function employeeHasManualKPIDataForYear(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  selectedYear: string
): boolean {
  return countEmployeeManualKPIMonths(manualKPIs, picKey, selectedYear) > 0;
}

/**
 * Selects the best default employee for Performance KPI / Support Data KPI:
 * 1. Visible employee in the active section & year with the richest KPI evidence
 *    (Completed/Hold projects + manual KPI months + total scoped projects).
 * 2. Else visible employee with the most manual KPI/support entries in the active year.
 * 3. Else visible employee with the most projects across any visible section in the active year.
 * 4. Fallback to the first visible employee.
 */
export function selectDefaultEmployeeWithData(params: {
  employees: string[];
  projects: Project[];
  manualKPIs?: Record<string, EmployeeSupportData>;
  selectedYear: string;
  currentSection?: Section;
}): string {
  const {
    employees,
    projects,
    manualKPIs = {},
    selectedYear,
    currentSection = 'All',
  } = params;

  if (employees.length === 0) return '';

  const yearProjects =
    selectedYear && selectedYear !== 'All'
      ? projects.filter((p) => !p.year || p.year === selectedYear)
      : projects;

  const countProjectsByPic = (
    list: Project[]
  ): Map<string, { total: number; closed: number }> => {
    const counts = new Map<string, { total: number; closed: number }>();
    list.forEach((p) => {
      const keys = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
      const eff = getEffectiveProjectStatus(p);
      const isClosed = eff === 'Completed' || eff === 'Hold/Cancel';
      keys.forEach((k) => {
        const clean = k.trim().toUpperCase();
        if (!clean || clean === 'TBD') return;
        const prev = counts.get(clean) || { total: 0, closed: 0 };
        prev.total += 1;
        if (isClosed) prev.closed += 1;
        counts.set(clean, prev);
      });
    });
    return counts;
  };

  const scopedProjects =
    currentSection !== 'All'
      ? yearProjects.filter((p) => p.section === currentSection)
      : yearProjects;

  const scopedCounts = countProjectsByPic(scopedProjects);
  let bestScopedEmp = '';
  let bestScopedScore = 0;

  employees.forEach((emp) => {
    const norm = emp.trim().toUpperCase();
    const stat = scopedCounts.get(norm);
    if (!stat || stat.total === 0) return;
    const manualMonths = countEmployeeManualKPIMonths(manualKPIs, emp, selectedYear);
    // Prioritize employees who actually have evaluated/completed projects or filled support data
    const richnessScore = stat.closed * 10 + manualMonths * 5 + stat.total;
    if (richnessScore > bestScopedScore) {
      bestScopedScore = richnessScore;
      bestScopedEmp = emp;
    }
  });
  if (bestScopedEmp) return bestScopedEmp;

  let bestManualEmp = '';
  let bestManualMonths = 0;
  employees.forEach((emp) => {
    const manualMonths = countEmployeeManualKPIMonths(manualKPIs, emp, selectedYear);
    if (manualMonths > bestManualMonths) {
      bestManualMonths = manualMonths;
      bestManualEmp = emp;
    }
  });
  if (bestManualEmp) return bestManualEmp;

  if (currentSection !== 'All') {
    const allCounts = countProjectsByPic(yearProjects);
    let bestCrossEmp = '';
    let bestCrossScore = 0;
    employees.forEach((emp) => {
      const stat = allCounts.get(emp.trim().toUpperCase());
      if (!stat || stat.total === 0) return;
      const score = stat.closed * 10 + stat.total;
      if (score > bestCrossScore) {
        bestCrossScore = score;
        bestCrossEmp = emp;
      }
    });
    if (bestCrossEmp) return bestCrossEmp;
  }

  return employees[0];
}
