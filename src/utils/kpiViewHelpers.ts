import { EmployeeSupportData, MonthData, Project, Section } from '../types';
import { extractPICs, getMonthSupportData, MONTHS } from '../utils';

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

export function employeeHasManualKPIDataForYear(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  selectedYear: string
): boolean {
  if (!picKey) return false;
  const normalizedTarget = picKey.trim().toUpperCase();
  const matchedKey = Object.keys(manualKPIs).find(
    (key) => key.trim().toUpperCase() === normalizedTarget
  );
  if (!matchedKey) return false;
  return MONTHS.some((month) =>
    monthDataHasAnyEntry(getMonthSupportData(manualKPIs, matchedKey, selectedYear, month))
  );
}

/**
 * Selects the best default employee for Performance KPI / Support Data KPI:
 * 1. First visible employee who has projects in the active section (and year).
 * 2. Else first visible employee who has manual KPI/support entries in the active year.
 * 3. Else first visible employee who has projects across any visible section in the active year.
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

  const collectPicKeys = (list: Project[]): Set<string> => {
    const set = new Set<string>();
    list.forEach((p) => {
      const keys = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
      keys.forEach((k) => {
        const clean = k.trim().toUpperCase();
        if (clean && clean !== 'TBD') set.add(clean);
      });
    });
    return set;
  };

  const scopedProjects =
    currentSection !== 'All'
      ? yearProjects.filter((p) => p.section === currentSection)
      : yearProjects;

  const scopedPicSet = collectPicKeys(scopedProjects);
  const firstInScopedProjects = employees.find((emp) =>
    scopedPicSet.has(emp.trim().toUpperCase())
  );
  if (firstInScopedProjects) return firstInScopedProjects;

  const firstWithManualKpi = employees.find((emp) =>
    employeeHasManualKPIDataForYear(manualKPIs, emp, selectedYear)
  );
  if (firstWithManualKpi) return firstWithManualKpi;

  if (currentSection !== 'All') {
    const allPicSet = collectPicKeys(yearProjects);
    const firstInAnyProject = employees.find((emp) =>
      allPicSet.has(emp.trim().toUpperCase())
    );
    if (firstInAnyProject) return firstInAnyProject;
  }

  return employees[0];
}
