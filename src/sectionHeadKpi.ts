import {
  BehaviorScores,
  EmployeeSupportData,
  KaizenEntry,
  MonthData,
  Project,
  SLAEntry,
  SectionHeadAlignmentEntry,
  SectionHeadDisciplinaryEntry,
  SectionHeadMonthData,
  SectionHeadProjectCostItem,
  SectionHeadReportingSkillEntry,
  UserAccount,
  WorkSection,
} from './types';
import {
  MONTHS,
  extractPICs,
  extractYearFromDate,
  getEffectiveProjectStatus,
  getMonthSupportData,
  getProjectKPI,
  getQualitativeResultScore,
  resolveProjectKpiDate,
} from './utils';
import { isUserActive } from './auth/users';

export const H1_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'] as const;
export const H2_MONTHS = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export type SectionHeadMetricKey =
  | 'timeline'
  | 'projectCost'
  | 'benefit'
  | 'disciplinary'
  | 'productivity'
  | 'improvement'
  | 'sla'
  | 'sistemCompliance'
  | 'basicPrinciple'
  | 'documentation'
  | 'reportingSkill'
  | 'penyelarasan'
  | 'resp'
  | 'pos'
  | 'exc'
  | 'compas'
  | 'team';

export interface SectionHeadIndicatorSpec {
  key: SectionHeadMetricKey;
  code: string;
  label: string;
  group: 'business-result-project' | 'business-result-operation' | 'business-process' | 'behavior';
  weightPct: number; // within Goals (sum=100) or Behavior (20 each)
  targetPct: number; // 95 or 100
  maxPoints: number; // e.g., 16, 8, 4
}

export const SECTION_HEAD_INDICATOR_SPECS: SectionHeadIndicatorSpec[] = [
  {
    key: 'timeline',
    code: '1a',
    label: 'Timeline accuracy',
    group: 'business-result-project',
    weightPct: 20,
    targetPct: 95,
    maxPoints: 16,
  },
  {
    key: 'projectCost',
    code: '1b',
    label: 'Project Cost vs Budget',
    group: 'business-result-project',
    weightPct: 10,
    targetPct: 100,
    maxPoints: 8,
  },
  {
    key: 'benefit',
    code: '1c',
    label: 'Improvement Benefit Level',
    group: 'business-result-project',
    weightPct: 10,
    targetPct: 100,
    maxPoints: 8,
  },
  {
    key: 'disciplinary',
    code: '2a',
    label: 'Disciplinary & absenteeism level',
    group: 'business-result-operation',
    weightPct: 5,
    targetPct: 95,
    maxPoints: 4,
  },
  {
    key: 'productivity',
    code: '2b',
    label: 'Productivity level',
    group: 'business-result-operation',
    weightPct: 5,
    targetPct: 100,
    maxPoints: 4,
  },
  {
    key: 'improvement',
    code: '2c',
    label: 'Improvement level (Kaizen)',
    group: 'business-result-operation',
    weightPct: 5,
    targetPct: 100,
    maxPoints: 4,
  },
  {
    key: 'sla',
    code: '3',
    label: 'SLA',
    group: 'business-result-operation',
    weightPct: 5,
    targetPct: 100,
    maxPoints: 4,
  },
  {
    key: 'sistemCompliance',
    code: '1a',
    label: 'Sistem Compliance',
    group: 'business-process',
    weightPct: 10,
    targetPct: 100,
    maxPoints: 8,
  },
  {
    key: 'basicPrinciple',
    code: '1b',
    label: 'Basic Principle Operational compliance',
    group: 'business-process',
    weightPct: 10,
    targetPct: 100,
    maxPoints: 8,
  },
  {
    key: 'documentation',
    code: '1c',
    label: 'Documentation & Filing',
    group: 'business-process',
    weightPct: 10,
    targetPct: 100,
    maxPoints: 8,
  },
  {
    key: 'reportingSkill',
    code: '2',
    label: 'Improvement-1 (Reporting Skill)',
    group: 'business-process',
    weightPct: 5,
    targetPct: 100,
    maxPoints: 4,
  },
  {
    key: 'penyelarasan',
    code: '3',
    label: 'Improvement-2 (Penyelarasan Performance Sr staff sd Manager)',
    group: 'business-process',
    weightPct: 5,
    targetPct: 100,
    maxPoints: 4,
  },
  {
    key: 'resp',
    code: '1',
    label: 'Responsiveness',
    group: 'behavior',
    weightPct: 20,
    targetPct: 100,
    maxPoints: 4,
  },
  {
    key: 'pos',
    code: '2',
    label: 'Positivity',
    group: 'behavior',
    weightPct: 20,
    targetPct: 100,
    maxPoints: 4,
  },
  {
    key: 'exc',
    code: '3',
    label: 'Excellence',
    group: 'behavior',
    weightPct: 20,
    targetPct: 100,
    maxPoints: 4,
  },
  {
    key: 'compas',
    code: '4',
    label: 'Compassion',
    group: 'behavior',
    weightPct: 20,
    targetPct: 100,
    maxPoints: 4,
  },
  {
    key: 'team',
    code: '5',
    label: 'Teamwork',
    group: 'behavior',
    weightPct: 20,
    targetPct: 100,
    maxPoints: 4,
  },
];

export interface SectionHeadMetricCell {
  active: boolean;
  /** Exact cumulative Actual percentage (0..N, e.g., 88.08 or 183.33) */
  actualPct: number;
  /** Exact cumulative % Achievement (capped 0..100) */
  achPct: number;
  /** Exact weighted Value points */
  value: number;
  /** Formatted strings matching Scorecard */
  act: string;
  ach: string;
  val: string;
}

export interface SectionHeadMonthlyDetail {
  month: string;
  semester: 'H1' | 'H2';
  completedProjects: Project[];
  closedProjectsCount: number;
  headcountWeight: number;
  stdProductivity: number;
  actualProductivity: number;
  teamKaizens: Array<KaizenEntry & { picKey: string }>;
  teamSlas: Array<SLAEntry & { picKey: string }>;
  projectCostItems: SectionHeadProjectCostItem[];
  disciplinaryEntries: SectionHeadDisciplinaryEntry[];
  reportingSkillEntries: SectionHeadReportingSkillEntry[];
  alignmentEntries: SectionHeadAlignmentEntry[];
  docSourceLabel: string;
  memberPicKeys: string[];
}

export interface SectionHeadMonthlyKPI {
  month: string;
  semester: 'H1' | 'H2';
  metrics: Record<SectionHeadMetricKey, SectionHeadMetricCell>;
  businessResultTotal: number;
  businessProcessTotal: number;
  goalsTotal: number;
  behaviorTotal: number;
  totalScoreExact: number;
  totalScoreNum: number;
  totalScore: string;
  detail: SectionHeadMonthlyDetail;
}

export interface SectionHeadHeadcountConfig {
  section: WorkSection;
  shPicKey: string;
  staffPicKeys: string[];
  allMemberPicKeys: string[];
  headcountWeight: number;
  stdProductivity: number;
}

export function isSectionHeadUser(user?: Pick<UserAccount, 'role'> | null): boolean {
  return Boolean(user && user.role === 'Section Head');
}

export function getSemesterForMonth(month: string): 'H1' | 'H2' {
  const idx = MONTHS.indexOf(month);
  return idx >= 6 ? 'H2' : 'H1';
}

export function getSectionHeadcountConfig(
  shUser: Pick<UserAccount, 'picKey' | 'section' | 'role'>,
  teamUsers: UserAccount[],
  overrides?: { headcountWeight?: number | null; stdProductivity?: number | null }
): SectionHeadHeadcountConfig {
  const section = (shUser.section === 'All' ? 'MTPP' : shUser.section) as WorkSection;
  const shPicKey = shUser.picKey.trim().toUpperCase();

  const activeSectionUsers = teamUsers.filter(
    (u) => u.section === section && isUserActive(u)
  );
  const staffPicKeys = activeSectionUsers
    .filter((u) => u.role === 'PIC / Staff')
    .map((u) => u.picKey.trim().toUpperCase())
    .filter((k) => k && k !== shPicKey);

  const uniqueStaff = Array.from(new Set(staffPicKeys));
  const defaultHeadcountWeight = Number((0.5 + uniqueStaff.length * 1.0).toFixed(2));
  const headcountWeight =
    typeof overrides?.headcountWeight === 'number' &&
    Number.isFinite(overrides.headcountWeight) &&
    overrides.headcountWeight > 0
      ? overrides.headcountWeight
      : defaultHeadcountWeight;

  // Melia MTPP standard: 3 projects/staff * 2 staff = 6 / 2.5 = 2.4
  const defaultStdProd =
    uniqueStaff.length > 0
      ? Number(((3 * uniqueStaff.length) / headcountWeight).toFixed(4))
      : 3;
  const stdProductivity =
    typeof overrides?.stdProductivity === 'number' &&
    Number.isFinite(overrides.stdProductivity) &&
    overrides.stdProductivity > 0
      ? overrides.stdProductivity
      : defaultStdProd;

  return {
    section,
    shPicKey,
    staffPicKeys: uniqueStaff,
    allMemberPicKeys: Array.from(new Set([shPicKey, ...uniqueStaff])),
    headcountWeight,
    stdProductivity,
  };
}

/**
 * Selects Closed (Completed + Hold/Cancel) projects across an entire Section for a given year.
 * Excludes projects that were explicitly excluded for ALL of their PICs (stale legacy Tracker rows).
 */
export function selectSectionClosedProjects(
  projects: Project[],
  section: WorkSection,
  targetYear: string
): Project[] {
  return projects.filter((p) => {
    if (p.section !== section) return false;
    const status = getEffectiveProjectStatus(p);
    if (status !== 'Completed' && status !== 'Hold/Cancel') return false;

    const kpiDate = resolveProjectKpiDate(p);
    const yr = extractYearFromDate(kpiDate) || p.year || '';
    if (targetYear && targetYear !== 'All' && yr !== targetYear) return false;

    const pics = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
    if (pics.length > 0 && Array.isArray(p.ippExcludedPics) && p.ippExcludedPics.length > 0) {
      const excluded = new Set(p.ippExcludedPics.map((x) => x.trim().toUpperCase()));
      if (pics.every((pk) => excluded.has(pk.trim().toUpperCase()))) {
        return false;
      }
    }
    return true;
  });
}

export function evaluateDisciplinaryRowIndex(entry: SectionHeadDisciplinaryEntry): 0 | 1 | null {
  if (entry.disciplinaryIndex === 0 || entry.disciplinaryIndex === 1) {
    return entry.disciplinaryIndex;
  }
  if (entry.lateCount === null || entry.lateCount === undefined || !Number.isFinite(entry.lateCount)) {
    return null;
  }
  return entry.lateCount < 2 ? 1 : 0;
}

export function evaluateAbsenteeismRowIndex(entry: SectionHeadDisciplinaryEntry): 0 | 1 | null {
  if (entry.absenteeismIndex === 0 || entry.absenteeismIndex === 1) {
    return entry.absenteeismIndex;
  }
  if (
    entry.absentCount === null ||
    entry.absentCount === undefined ||
    !Number.isFinite(entry.absentCount)
  ) {
    return null;
  }
  return entry.absentCount <= 0 ? 1 : 0;
}

export function evaluateReportingSkillEntryPct(entry: SectionHeadReportingSkillEntry): number {
  const revPass = typeof entry.revisions === 'number' && Number.isFinite(entry.revisions) && entry.revisions < 2;
  const sysPass = Boolean(entry.sistematikaOk);
  return ((revPass ? 100 : 0) + (sysPass ? 100 : 0)) / 2;
}

function parseComparableDayOrDate(raw: string): number | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  }
  const num = Number(trimmed);
  if (Number.isFinite(num) && num >= 1 && num <= 31) {
    return num;
  }
  const dayPrefix = trimmed.match(/^(\d{1,2})\b/);
  if (dayPrefix) {
    const n = Number(dayPrefix[1]);
    if (n >= 1 && n <= 31) return n;
  }
  return null;
}

export function evaluateAlignmentEntryStatus(
  entry: SectionHeadAlignmentEntry
): 'on-time' | 'late' | 'pending' {
  const actual = parseComparableDayOrDate(entry.actualDay);
  if (actual === null) return 'pending';
  const target = parseComparableDayOrDate(entry.targetDay);
  if (target === null) return 'on-time';
  // If both are timestamps or both are day numbers, compare directly
  if (actual > 1000 && target <= 31) {
    const actDay = new Date(actual).getUTCDate();
    return actDay <= target ? 'on-time' : 'late';
  }
  if (target > 1000 && actual <= 31) {
    const tgtDay = new Date(target).getUTCDate();
    return actual <= tgtDay ? 'on-time' : 'late';
  }
  return actual <= target ? 'on-time' : 'late';
}

function makeMetricCell(
  active: boolean,
  actualPct: number,
  targetPct: number,
  weightPct: number,
  isBehavior = false
): SectionHeadMetricCell {
  if (!active) {
    return {
      active: false,
      actualPct: 0,
      achPct: 0,
      value: 0,
      act: '—',
      ach: '—',
      val: '0.00',
    };
  }
  const safeActual = Math.max(0, Number.isFinite(actualPct) ? actualPct : 0);
  const achPct = Math.max(0, Math.min(100, targetPct > 0 ? (safeActual / targetPct) * 100 : safeActual));
  const multiplier = isBehavior ? 0.2 : 0.8;
  const value = Number(((achPct / 100) * (weightPct / 100) * multiplier * 100).toFixed(4));

  return {
    active: true,
    actualPct: safeActual,
    achPct,
    value,
    act: `${safeActual.toFixed(2)}%`,
    ach: `${achPct.toFixed(2)}%`,
    val: value.toFixed(2),
  };
}

function getSectionHeadMonthData(
  manualKPIs: Record<string, EmployeeSupportData>,
  shPicKey: string,
  year: string,
  month: string
): { monthData?: MonthData; shData?: SectionHeadMonthData } {
  const monthData = getMonthSupportData(manualKPIs, shPicKey, year, month);
  return { monthData, shData: monthData?.sectionHead };
}

/**
 * Computes the complete 12-month Section Head KPI Scorecard with automatic Semester Reset:
 * - Semester 1 (H1): Jan–Jun cumulative YTD
 * - Semester 2 (H2): Jul–Dec cumulative YTD (resets cleanly in July)
 *
 * Live-aggregates all section team projects & staff Support Data (Kaizen, SLA, Documentation)
 * from Cloudflare D1 combined with Section Head support inputs (Disciplinary, Project Cost,
 * Reporting Skill, Penyelarasan, Doc Override, Headcount Config, and Behavior Review).
 */
export function buildSectionHeadMonthlyKPI(
  projects: Project[],
  shUser: Pick<UserAccount, 'picKey' | 'section' | 'role'>,
  manualKPIs: Record<string, EmployeeSupportData>,
  targetYear: string,
  teamUsers: UserAccount[],
  monthsWindow: string[] = MONTHS
): Record<string, SectionHeadMonthlyKPI> {
  const baseConfig = getSectionHeadcountConfig(shUser, teamUsers);
  const section = baseConfig.section;
  const shPicKey = baseConfig.shPicKey;

  const sectionClosedProjects = selectSectionClosedProjects(projects, section, targetYear);
  const completedByMonth: Project[][] = Array.from({ length: 12 }, () => []);
  const closedByMonth = new Array<number>(12).fill(0);

  for (const p of sectionClosedProjects) {
    const kpiDate = resolveProjectKpiDate(p);
    if (!kpiDate || !kpiDate.includes('-')) continue;
    const mIdx = Number(kpiDate.split('-')[1]) - 1;
    if (mIdx < 0 || mIdx >= 12) continue;
    closedByMonth[mIdx] += 1;
    if (getEffectiveProjectStatus(p) === 'Completed') {
      completedByMonth[mIdx].push(p);
    }
  }

  // Collect all member PIC keys in this section (active directory members + any PIC appearing in section projects)
  const memberSet = new Set<string>(baseConfig.allMemberPicKeys);
  sectionClosedProjects.forEach((p) => {
    const pics = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
    pics.forEach((pk) => {
      if (pk && pk !== 'TBD') memberSet.add(pk.trim().toUpperCase());
    });
  });
  const allSectionMembers = Array.from(memberSet);

  // Pre-scan semester-level Reporting Skill entries so an Executive Summary covering Jan–Jun or Jul–Des
  // applies cleanly across its semester (matching Melia's H1 & H2 Scorecard).
  const collectSemesterReportingEntries = (semMonths: readonly string[]): SectionHeadReportingSkillEntry[] => {
    const list: SectionHeadReportingSkillEntry[] = [];
    const seen = new Set<string>();
    for (const m of semMonths) {
      const { shData } = getSectionHeadMonthData(manualKPIs, shPicKey, targetYear, m);
      for (const entry of shData?.reportingSkillEntries || []) {
        if (!entry || !entry.title.trim()) continue;
        const key = `${entry.title.trim().toUpperCase()}|${entry.periodLabel.trim().toUpperCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          list.push(entry);
        }
      }
    }
    return list;
  };
  const semesterReportingEntries: Record<'H1' | 'H2', SectionHeadReportingSkillEntry[]> = {
    H1: collectSemesterReportingEntries(H1_MONTHS),
    H2: collectSemesterReportingEntries(H2_MONTHS),
  };

  // Pre-resolve headcount overrides if configured on any month of the year
  let yearHeadcountOverride: number | null = null;
  let yearStdProdOverride: number | null = null;
  for (const m of MONTHS) {
    const { shData } = getSectionHeadMonthData(manualKPIs, shPicKey, targetYear, m);
    if (
      yearHeadcountOverride === null &&
      typeof shData?.headcountWeightOverride === 'number' &&
      shData.headcountWeightOverride > 0
    ) {
      yearHeadcountOverride = shData.headcountWeightOverride;
    }
    if (
      yearStdProdOverride === null &&
      typeof shData?.stdProductivityOverride === 'number' &&
      shData.stdProductivityOverride > 0
    ) {
      yearStdProdOverride = shData.stdProductivityOverride;
    }
  }

  const results: Record<string, SectionHeadMonthlyKPI> = {};

  const processSemester = (semester: 'H1' | 'H2', semMonths: readonly string[]) => {
    // Semester-scoped cumulative accumulators (reset cleanly between H1 and H2!)
    let timelineSum = 0;
    let timelineCount = 0;

    let costSum = 0;
    let costCount = 0;

    let benefitSum = 0;
    let benefitCount = 0;

    // Disciplinary & Absenteeism averages each populated sub-block (Disciplinary and/or Absenteeism) across the semester
    let disciplinarySubBlockSum = 0;
    let disciplinarySubBlockCount = 0;

    let prodSum = 0;
    let prodCount = 0;

    let impSum = 0;
    let impCount = 0;

    let slaSum = 0;
    let slaCount = 0;

    // Sistem Compliance is project-level cumulative across the current semester (H1 or H2)
    let sistemCompProjectSum = 0;
    let sistemCompProjectCount = 0;

    let basicSum = 0;
    let basicCount = 0;

    let docSum = 0;
    let docCount = 0;

    let reportingSum = 0;
    let reportingCount = 0;

    let alignSum = 0;
    let alignCount = 0;

    const behaviorSums: Record<keyof BehaviorScores, { sum: number; count: number }> = {
      resp: { sum: 0, count: 0 },
      pos: { sum: 0, count: 0 },
      exc: { sum: 0, count: 0 },
      compas: { sum: 0, count: 0 },
      team: { sum: 0, count: 0 },
    };

    const semReporting = semesterReportingEntries[semester];

    for (const month of semMonths) {
      const mIdx = MONTHS.indexOf(month);
      const { monthData: shMonthData, shData } = getSectionHeadMonthData(
        manualKPIs,
        shPicKey,
        targetYear,
        month
      );

      const effectiveConfig = getSectionHeadcountConfig(shUser, teamUsers, {
        headcountWeight: shData?.headcountWeightOverride ?? yearHeadcountOverride,
        stdProductivity: shData?.stdProductivityOverride ?? yearStdProdOverride,
      });

      const monthCompleted = mIdx >= 0 ? completedByMonth[mIdx] : [];
      const monthClosedCount = mIdx >= 0 ? closedByMonth[mIdx] : 0;

      // 1a. Timeline accuracy (20%, Target 95%)
      const hasCompleted = monthCompleted.length > 0;
      if (hasCompleted) {
        const monthTimeline =
          monthCompleted.reduce((acc, p) => acc + getProjectKPI(p).timeline, 0) /
          monthCompleted.length;
        timelineSum += monthTimeline;
        timelineCount += 1;
      }
      const timelineCell = makeMetricCell(
        hasCompleted,
        timelineCount > 0 ? timelineSum / timelineCount : 0,
        95,
        20
      );

      // 1b. Project Cost vs Budget (10%, Target 100%)
      const projectCostItems = (shData?.projectCostItems || []).filter(
        (item) => item && item.projectName.trim().length > 0
      );
      const hasProjectCost = projectCostItems.length > 0;
      if (hasProjectCost) {
        const monthCost =
          projectCostItems.reduce((acc, item) => {
            const budget = Number(item.budget || 0);
            const actual = Number(item.actualCost || 0);
            const pass = budget > 0 ? actual <= budget : actual === 0;
            return acc + (pass ? 100 : 0);
          }, 0) / projectCostItems.length;
        costSum += monthCost;
        costCount += 1;
      }
      const projectCostCell = makeMetricCell(
        hasProjectCost,
        costCount > 0 ? costSum / costCount : 0,
        100,
        10
      );

      // 1c. Improvement Benefit Level (10%, Target 100%)
      if (hasCompleted) {
        const monthBenefit =
          monthCompleted.reduce((acc, p) => acc + getQualitativeResultScore(p.benefitResult), 0) /
          monthCompleted.length;
        benefitSum += monthBenefit;
        benefitCount += 1;
      }
      const benefitCell = makeMetricCell(
        hasCompleted,
        benefitCount > 0 ? benefitSum / benefitCount : 0,
        100,
        10
      );

      // 2a. Disciplinary & absenteeism level (5%, Target 95%)
      const disciplinaryEntries = shData?.disciplinaryEntries || [];
      const discIndices: number[] = [];
      const absIndices: number[] = [];
      for (const entry of disciplinaryEntries) {
        const dIdx = evaluateDisciplinaryRowIndex(entry);
        if (dIdx !== null) discIndices.push(dIdx * 100);
        const aIdx = evaluateAbsenteeismRowIndex(entry);
        if (aIdx !== null) absIndices.push(aIdx * 100);
      }
      const hasDiscOrAbs = discIndices.length > 0 || absIndices.length > 0;
      if (discIndices.length > 0) {
        disciplinarySubBlockSum += discIndices.reduce((a, b) => a + b, 0) / discIndices.length;
        disciplinarySubBlockCount += 1;
      }
      if (absIndices.length > 0) {
        disciplinarySubBlockSum += absIndices.reduce((a, b) => a + b, 0) / absIndices.length;
        disciplinarySubBlockCount += 1;
      }
      const disciplinaryCell = makeMetricCell(
        hasDiscOrAbs,
        disciplinarySubBlockCount > 0 ? disciplinarySubBlockSum / disciplinarySubBlockCount : 0,
        95,
        5
      );

      // 2b. Productivity level (5%, Target 100%)
      const actualProductivity =
        effectiveConfig.headcountWeight > 0
          ? Number((monthClosedCount / effectiveConfig.headcountWeight).toFixed(2))
          : 0;
      const hasProductivity = monthClosedCount > 0;
      if (hasProductivity) {
        const monthProdPct = actualProductivity >= effectiveConfig.stdProductivity ? 100 : 0;
        prodSum += monthProdPct;
        prodCount += 1;
      }
      const productivityCell = makeMetricCell(
        hasProductivity,
        prodCount > 0 ? prodSum / prodCount : 0,
        100,
        5
      );

      // 2c. Improvement level (5%, Target 100%, %Ach capped at 100%)
      const teamKaizens: Array<KaizenEntry & { picKey: string }> = [];
      const teamSlas: Array<SLAEntry & { picKey: string }> = [];
      const memberDocScores: number[] = [];

      for (const memberPic of allSectionMembers) {
        const mSupport = getMonthSupportData(manualKPIs, memberPic, targetYear, month);
        if (!mSupport) continue;
        for (const kz of mSupport.kaizenEntries || []) {
          if (kz && typeof kz.desc === 'string' && kz.desc.trim().length > 0) {
            teamKaizens.push({ ...kz, picKey: memberPic });
          }
        }
        for (const sl of mSupport.slaEntries || []) {
          if (sl && typeof sl.desc === 'string' && sl.desc.trim().length > 0) {
            teamSlas.push({ ...sl, picKey: memberPic });
          }
        }
        if (typeof mSupport.docScore === 'number' && mSupport.docScore > 0) {
          memberDocScores.push(Math.max(0, Math.min(100, mSupport.docScore)));
        }
      }

      const hasExplicitImpOverride =
        typeof shData?.improvementActualOverride === 'number' &&
        Number.isFinite(shData.improvementActualOverride) &&
        shData.improvementActualOverride > 0;
      const hasImprovement = hasExplicitImpOverride || teamKaizens.length > 0;
      if (hasImprovement) {
        const monthImpPct = hasExplicitImpOverride
          ? shData!.improvementActualOverride!
          : 100;
        impSum += monthImpPct;
        impCount += 1;
      }
      const improvementCell = makeMetricCell(
        hasImprovement,
        impCount > 0 ? impSum / impCount : 0,
        100,
        5
      );

      // 3. SLA (5%, Target 100%)
      const hasSla = teamSlas.length > 0;
      if (hasSla) {
        slaSum += 100;
        slaCount += 1;
      }
      const slaCell = makeMetricCell(hasSla, slaCount > 0 ? slaSum / slaCount : 0, 100, 5);

      // BP 1a. Sistem Compliance (10%, Target 100%, cumulative across completed section projects in current semester)
      if (hasCompleted) {
        for (const proj of monthCompleted) {
          sistemCompProjectSum += getProjectKPI(proj).comp;
          sistemCompProjectCount += 1;
        }
      }
      const sistemComplianceCell = makeMetricCell(
        hasCompleted,
        sistemCompProjectCount > 0 ? sistemCompProjectSum / sistemCompProjectCount : 0,
        100,
        10
      );

      // BP 1b. Basic Principle Operational compliance (10%, Target 100%, document-weighted per month)
      if (hasCompleted) {
        let docPassSum = 0;
        let docItemsCount = 0;
        for (const proj of monthCompleted) {
          if (Array.isArray(proj.reportDocuments) && proj.reportDocuments.length > 0) {
            const validDocs = proj.reportDocuments.filter(
              (d) => typeof d.revisions === 'number' && !Number.isNaN(d.revisions)
            );
            if (validDocs.length > 0) {
              for (const d of validDocs) {
                docPassSum += d.revisions <= 2 ? 100 : 0;
                docItemsCount += 1;
              }
              continue;
            }
          }
          docPassSum += (proj.documentRevisions || 0) <= 2 ? 100 : 0;
          docItemsCount += 1;
        }
        const monthBasicPct = docItemsCount > 0 ? docPassSum / docItemsCount : 0;
        basicSum += monthBasicPct;
        basicCount += 1;
      }
      const basicPrincipleCell = makeMetricCell(
        hasCompleted,
        basicCount > 0 ? basicSum / basicCount : 0,
        100,
        10
      );

      // BP 1c. Documentation & Filing (10%, Target 100%)
      let monthDocScore: number | null = null;
      let docSourceLabel = 'Belum ada audit';
      if (
        typeof shData?.docScoreOverride === 'number' &&
        Number.isFinite(shData.docScoreOverride) &&
        shData.docScoreOverride > 0
      ) {
        monthDocScore = Math.max(0, Math.min(100, shData.docScoreOverride));
        docSourceLabel = 'Scorecard SH (Override)';
      } else if (memberDocScores.length > 0) {
        monthDocScore =
          memberDocScores.reduce((a, b) => a + b, 0) / memberDocScores.length;
        docSourceLabel = `Agregasi Tim (${memberDocScores.length} PIC)`;
      }
      const hasDoc = monthDocScore !== null && monthDocScore > 0;
      if (hasDoc && monthDocScore !== null) {
        docSum += monthDocScore;
        docCount += 1;
      }
      const documentationCell = makeMetricCell(
        hasDoc,
        docCount > 0 ? docSum / docCount : 0,
        100,
        10
      );

      // BP 2. Improvement-1 (Reporting Skill) (5%, Target 100%)
      const monthRepEntries = (shData?.reportingSkillEntries || []).filter(
        (e) => e && e.title.trim().length > 0
      );
      const effectiveRepEntries = monthRepEntries.length > 0 ? monthRepEntries : semReporting;
      const hasReportingSkill = effectiveRepEntries.length > 0;
      if (hasReportingSkill) {
        const monthRepPct =
          effectiveRepEntries.reduce((acc, e) => acc + evaluateReportingSkillEntryPct(e), 0) /
          effectiveRepEntries.length;
        reportingSum += monthRepPct;
        reportingCount += 1;
      }
      const reportingSkillCell = makeMetricCell(
        hasReportingSkill,
        reportingCount > 0 ? reportingSum / reportingCount : 0,
        100,
        5
      );

      // BP 3. Improvement-2 (Penyelarasan Performance) (5%, Target 100%)
      const alignmentEntries = (shData?.alignmentEntries || []).filter(
        (e) => e && e.label.trim().length > 0
      );
      const evaluatedAlign = alignmentEntries.map((e) => evaluateAlignmentEntryStatus(e));
      const filledAlign = evaluatedAlign.filter((st) => st !== 'pending');
      const hasExplicitPendingAlign = alignmentEntries.length > 0 && filledAlign.length === 0;
      let hasAlignment = false;
      if (filledAlign.length > 0) {
        const onTimeCount = filledAlign.filter((st) => st === 'on-time').length;
        alignSum += (onTimeCount / filledAlign.length) * 100;
        alignCount += 1;
        hasAlignment = true;
      } else if (
        !hasExplicitPendingAlign &&
        typeof shData?.alignmentScoreOverride === 'number' &&
        Number.isFinite(shData.alignmentScoreOverride) &&
        shData.alignmentScoreOverride > 0
      ) {
        alignSum += Math.max(0, Math.min(100, shData.alignmentScoreOverride));
        alignCount += 1;
        hasAlignment = true;
      }
      const penyelarasanCell = makeMetricCell(
        hasAlignment,
        alignCount > 0 ? alignSum / alignCount : 0,
        100,
        5
      );

      // Behavior Review (20%: 5 x 20% = 4.00 each)
      const behaviorObj = shMonthData?.behavior;
      const buildBehaviorCell = (k: keyof BehaviorScores): SectionHeadMetricCell => {
        const raw = Number(behaviorObj?.[k] || 0);
        const active = Number.isFinite(raw) && raw > 0;
        if (active) {
          behaviorSums[k].sum += Math.max(0, Math.min(100, raw));
          behaviorSums[k].count += 1;
        }
        return makeMetricCell(
          active,
          behaviorSums[k].count > 0 ? behaviorSums[k].sum / behaviorSums[k].count : 0,
          100,
          20,
          true
        );
      };

      const respCell = buildBehaviorCell('resp');
      const posCell = buildBehaviorCell('pos');
      const excCell = buildBehaviorCell('exc');
      const compasCell = buildBehaviorCell('compas');
      const teamCell = buildBehaviorCell('team');

      const metrics: Record<SectionHeadMetricKey, SectionHeadMetricCell> = {
        timeline: timelineCell,
        projectCost: projectCostCell,
        benefit: benefitCell,
        disciplinary: disciplinaryCell,
        productivity: productivityCell,
        improvement: improvementCell,
        sla: slaCell,
        sistemCompliance: sistemComplianceCell,
        basicPrinciple: basicPrincipleCell,
        documentation: documentationCell,
        reportingSkill: reportingSkillCell,
        penyelarasan: penyelarasanCell,
        resp: respCell,
        pos: posCell,
        exc: excCell,
        compas: compasCell,
        team: teamCell,
      };

      const businessResultTotal =
        timelineCell.value +
        projectCostCell.value +
        benefitCell.value +
        disciplinaryCell.value +
        productivityCell.value +
        improvementCell.value +
        slaCell.value;

      const businessProcessTotal =
        sistemComplianceCell.value +
        basicPrincipleCell.value +
        documentationCell.value +
        reportingSkillCell.value +
        penyelarasanCell.value;

      const goalsTotal = businessResultTotal + businessProcessTotal;
      const behaviorTotal =
        respCell.value + posCell.value + excCell.value + compasCell.value + teamCell.value;
      const totalVal = goalsTotal + behaviorTotal;

      if (monthsWindow.includes(month)) {
        results[month] = {
          month,
          semester,
          metrics,
          businessResultTotal: Number(businessResultTotal.toFixed(2)),
          businessProcessTotal: Number(businessProcessTotal.toFixed(2)),
          goalsTotal: Number(goalsTotal.toFixed(2)),
          behaviorTotal: Number(behaviorTotal.toFixed(2)),
          totalScoreExact: Number(totalVal.toFixed(2)),
          totalScoreNum: Number(totalVal.toFixed(1)),
          totalScore: totalVal.toFixed(2),
          detail: {
            month,
            semester,
            completedProjects: monthCompleted,
            closedProjectsCount: monthClosedCount,
            headcountWeight: effectiveConfig.headcountWeight,
            stdProductivity: effectiveConfig.stdProductivity,
            actualProductivity,
            teamKaizens,
            teamSlas,
            projectCostItems,
            disciplinaryEntries,
            reportingSkillEntries: effectiveRepEntries,
            alignmentEntries,
            docSourceLabel,
            memberPicKeys: allSectionMembers,
          },
        };
      }
    }
  };

  processSemester('H1', H1_MONTHS);
  processSemester('H2', H2_MONTHS);

  return results;
}
