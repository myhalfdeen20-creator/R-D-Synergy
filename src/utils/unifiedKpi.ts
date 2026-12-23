import {
  EmployeeSupportData,
  Project,
  UserAccount,
} from '../types';
import {
  MONTHS,
  buildCumulativeMonthlyKPI,
  calculateEmployeeKPI,
  getMonthSupportData,
} from '../utils';
import { getUserByPicKey } from '../auth/users';
import {
  SECTION_HEAD_INDICATOR_SPECS,
  buildSectionHeadMonthlyKPI,
  isSectionHeadUser,
} from '../sectionHeadKpi';
import {
  IMP_STAFF_INDICATOR_SPECS,
  buildImpStaffMonthlyKPI,
  isImpStaffUser,
} from '../impStaffKpi';
import {
  RTL_STAFF_INDICATOR_SPECS,
  buildRtlStaffMonthlyKPI,
  isRtlStaffUser,
} from '../rtlStaffKpi';
import {
  RTL_SH_INDICATOR_SPECS,
  buildRtlSectionHeadMonthlyKPI,
  isRtlSectionHeadUser,
} from '../rtlSectionHeadKpi';
import {
  NPL_STAFF_INDICATOR_SPECS,
  buildNplStaffMonthlyKPI,
  isNplStaffUser,
} from '../nplStaffKpi';
import {
  ActiveKPISnapshotInfo,
  resolveEffectiveKPIProjects,
} from '../ippReconcile';

export type EmployeeKpiProfile =
  | 'rtl-section-head'
  | 'section-head'
  | 'rtl-staff'
  | 'imp-staff'
  | 'npl-staff'
  | 'mtpp-staff';

export interface ResolvedEmployeeKpiProfile {
  profile: EmployeeKpiProfile;
  profileLabel: string;
  user?: UserAccount;
  isSectionHead: boolean;
}

export interface UnifiedKPIMonthCell {
  val: string;
  valueNum: number | null;
  achPct: number | null;
  active: boolean;
}

export interface UnifiedKPIIndicatorRow {
  key: string;
  label: string;
  weightLabel: string;
  category: 'Project' | 'Support' | 'Behavior';
  months: Record<string, UnifiedKPIMonthCell>;
}

export interface UnifiedEmployeeMonthlyKPI {
  picKey: string;
  profile: EmployeeKpiProfile;
  profileLabel: string;
  snapshotInfo: ActiveKPISnapshotInfo;
  effectiveProjects: Project[];
  rows: UnifiedKPIIndicatorRow[];
  cumulativeTotalByMonth: Record<string, number>;
  cumulativeTotalLabelByMonth: Record<string, string>;
  monthlyTotalByMonth: Record<string, number>;
}

const BEHAVIOR_ROWS = [
  { key: 'resp', label: 'Responsiveness', weightLabel: '20% (of 20%)', maxPoints: 4 },
  { key: 'pos', label: 'Positivity', weightLabel: '20% (of 20%)', maxPoints: 4 },
  { key: 'exc', label: 'Excellence', weightLabel: '20% (of 20%)', maxPoints: 4 },
  { key: 'compas', label: 'Compassion', weightLabel: '20% (of 20%)', maxPoints: 4 },
  { key: 'team', label: 'Teamwork', weightLabel: '20% (of 20%)', maxPoints: 4 },
] as const;

const MTPP_STAFF_ROWS = [
  { key: 'timeline', label: 'Timeline Accuracy', weightLabel: '15%', category: 'Project' as const },
  { key: 'benefit', label: 'Benefit', weightLabel: '15%', category: 'Project' as const },
  { key: 'sensoric', label: 'Sensoric Test Level', weightLabel: '10%', category: 'Project' as const },
  { key: 'speed', label: 'Speed', weightLabel: '10%', category: 'Project' as const },
  { key: 'prod', label: 'Productivity Level', weightLabel: '10%', category: 'Project' as const },
  { key: 'imp', label: 'Improvement Level (Kaizen)', weightLabel: '5%', category: 'Support' as const },
  { key: 'sla', label: 'SLA', weightLabel: '5%', category: 'Support' as const },
  { key: 'comp', label: 'Sistem Compliance', weightLabel: '10%', category: 'Project' as const },
  { key: 'basic', label: 'Basic Principle', weightLabel: '10%', category: 'Project' as const },
  { key: 'doc', label: 'Documentation', weightLabel: '10%', category: 'Support' as const },
] as const;

function parsePercentNum(raw: string): number | null {
  if (!raw || raw === '-' || raw === '—') return null;
  const parsed = parseFloat(String(raw).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : null;
}

function formatScoreVal(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return val.toFixed(2);
}

function classifyGoalCategory(key: string): 'Project' | 'Support' {
  const lower = key.toLowerCase();
  if (
    lower.includes('doc') ||
    lower.includes('kaizen') ||
    lower.includes('imp') ||
    lower === 'sla' ||
    lower.includes('disciplinary') ||
    lower.includes('reporting') ||
    lower.includes('penyelarasan') ||
    lower.includes('alignment') ||
    lower.includes('culinary') ||
    lower.includes('recommendation')
  ) {
    return 'Support';
  }
  return 'Project';
}

export function resolveEmployeeKpiProfile(
  picKey: string,
  teamUsers: UserAccount[] = []
): ResolvedEmployeeKpiProfile {
  const user = picKey ? getUserByPicKey(picKey, teamUsers) : undefined;
  if (isRtlSectionHeadUser(user)) {
    return {
      profile: 'rtl-section-head',
      profileLabel: 'Section Head RTL (17 Indikator)',
      user,
      isSectionHead: true,
    };
  }
  if (isSectionHeadUser(user)) {
    return {
      profile: 'section-head',
      profileLabel: `Section Head ${user?.section && user.section !== 'All' ? user.section : 'R&D'} (17 Indikator)`,
      user,
      isSectionHead: true,
    };
  }
  if (isRtlStaffUser(user)) {
    return {
      profile: 'rtl-staff',
      profileLabel: 'Staff RTL (16 Indikator)',
      user,
      isSectionHead: false,
    };
  }
  if (isImpStaffUser(user)) {
    return {
      profile: 'imp-staff',
      profileLabel: 'Staff IMP / PPRI (15 Indikator)',
      user,
      isSectionHead: false,
    };
  }
  if (isNplStaffUser(user)) {
    return {
      profile: 'npl-staff',
      profileLabel: 'Staff NPL (16 Indikator)',
      user,
      isSectionHead: false,
    };
  }
  return {
    profile: 'mtpp-staff',
    profileLabel:
      user?.section && user.section !== 'All'
        ? `Staff ${user.section} (15 Indikator)`
        : 'Staff R&D / MTPP (15 Indikator)',
    user,
    isSectionHead: false,
  };
}

/**
 * Single source of truth for computing role- & section-accurate KPI across
 * Performance KPI, Dashboard (Trend, Workload Matrix, Section Scorecard, Governance Audit),
 * PPT Export (BOD / Section / PIC), and KPI PDF Export.
 *
 * Always respects isolated IPP KPI snapshots via `resolveEffectiveKPIProjects`.
 */
export function buildUnifiedEmployeeMonthlyKPI(params: {
  projects: Project[];
  picKey: string;
  manualKPIs: Record<string, EmployeeSupportData>;
  selectedYear: string;
  teamUsers?: UserAccount[];
  monthsList?: string[];
}): UnifiedEmployeeMonthlyKPI {
  const {
    projects,
    picKey,
    manualKPIs,
    selectedYear,
    teamUsers = [],
    monthsList = MONTHS,
  } = params;

  const cleanPic = picKey.trim().toUpperCase();
  const resolved = resolveEmployeeKpiProfile(cleanPic, teamUsers);
  const { projects: effectiveProjects, snapshotInfo } = resolveEffectiveKPIProjects(
    projects,
    cleanPic,
    manualKPIs,
    selectedYear,
    { isSectionHead: resolved.isSectionHead }
  );

  const cumulativeTotalByMonth: Record<string, number> = {};
  const cumulativeTotalLabelByMonth: Record<string, string> = {};
  const monthlyTotalByMonth: Record<string, number> = {};
  const rows: UnifiedKPIIndicatorRow[] = [];

  if (resolved.profile === 'rtl-section-head' && resolved.user) {
    const monthly = buildRtlSectionHeadMonthlyKPI(
      effectiveProjects,
      resolved.user,
      manualKPIs,
      selectedYear,
      teamUsers,
      monthsList
    );

    RTL_SH_INDICATOR_SPECS.forEach((spec) => {
      const mCells: Record<string, UnifiedKPIMonthCell> = {};
      monthsList.forEach((m) => {
        const cell = monthly[m]?.[spec.key];
        const active = cell?.value !== null && cell?.value !== undefined;
        mCells[m] = {
          val: formatScoreVal(cell?.value),
          valueNum: cell?.value ?? null,
          achPct: cell?.achPct ?? null,
          active,
        };
      });
      rows.push({
        key: spec.key,
        label: spec.label,
        weightLabel: `${spec.weightPct}%`,
        category: classifyGoalCategory(spec.key),
        months: mCells,
      });
    });

    BEHAVIOR_ROWS.forEach((b) => {
      const mCells: Record<string, UnifiedKPIMonthCell> = {};
      monthsList.forEach((m) => {
        const cell = monthly[m]?.[b.key];
        const active = cell?.value !== null && cell?.value !== undefined;
        mCells[m] = {
          val: formatScoreVal(cell?.value),
          valueNum: cell?.value ?? null,
          achPct: cell?.achPct ?? null,
          active,
        };
      });
      rows.push({
        key: b.key,
        label: b.label,
        weightLabel: b.weightLabel,
        category: 'Behavior',
        months: mCells,
      });
    });

    monthsList.forEach((m) => {
      const rec = monthly[m];
      const cum = rec ? Number(rec.totalScore.toFixed(2)) : 0;
      cumulativeTotalByMonth[m] = cum;
      cumulativeTotalLabelByMonth[m] = cum.toFixed(2);

      let singleMonthScore = 0;
      if (rec) {
        RTL_SH_INDICATOR_SPECS.forEach((spec) => {
          const mp = rec[spec.key]?.monthlyPct;
          if (mp !== null && mp !== undefined) {
            singleMonthScore += (Math.min(100, Math.max(0, mp)) / 100) * spec.maxPoints;
          }
        });
        BEHAVIOR_ROWS.forEach((b) => {
          const mp = rec[b.key]?.monthlyPct;
          if (mp !== null && mp !== undefined) {
            singleMonthScore += (Math.min(100, Math.max(0, mp)) / 100) * b.maxPoints;
          }
        });
      }
      monthlyTotalByMonth[m] = Number(singleMonthScore.toFixed(2));
    });
  } else if (resolved.profile === 'section-head' && resolved.user) {
    const monthly = buildSectionHeadMonthlyKPI(
      effectiveProjects,
      resolved.user,
      manualKPIs,
      selectedYear,
      teamUsers,
      monthsList
    );

    SECTION_HEAD_INDICATOR_SPECS.forEach((spec) => {
      const mCells: Record<string, UnifiedKPIMonthCell> = {};
      monthsList.forEach((m) => {
        const cell = monthly[m]?.metrics?.[spec.key];
        mCells[m] = {
          val: cell?.active ? cell.val : '—',
          valueNum: cell?.active ? cell.value : null,
          achPct: cell?.active ? cell.achPct : null,
          active: Boolean(cell?.active),
        };
      });
      rows.push({
        key: spec.key,
        label: spec.label,
        weightLabel: spec.group === 'behavior' ? '20% (of 20%)' : `${spec.weightPct}%`,
        category:
          spec.group === 'behavior' ? 'Behavior' : classifyGoalCategory(spec.key),
        months: mCells,
      });
    });

    monthsList.forEach((m) => {
      const rec = monthly[m];
      const cum = rec ? Number(rec.totalScoreNum.toFixed(2)) : 0;
      cumulativeTotalByMonth[m] = cum;
      cumulativeTotalLabelByMonth[m] = rec?.totalScore || cum.toFixed(2);

      const singleRec = buildSectionHeadMonthlyKPI(
        effectiveProjects,
        resolved.user!,
        manualKPIs,
        selectedYear,
        teamUsers,
        [m]
      )[m];
      monthlyTotalByMonth[m] = singleRec ? Number(singleRec.totalScoreNum.toFixed(2)) : 0;
    });
  } else if (resolved.profile === 'rtl-staff') {
    const monthly = buildRtlStaffMonthlyKPI(
      effectiveProjects,
      cleanPic,
      manualKPIs,
      selectedYear,
      monthsList
    );

    RTL_STAFF_INDICATOR_SPECS.forEach((spec) => {
      const mCells: Record<string, UnifiedKPIMonthCell> = {};
      monthsList.forEach((m) => {
        const cell = monthly[m]?.[spec.key];
        const active = cell?.value !== null && cell?.value !== undefined;
        mCells[m] = {
          val: formatScoreVal(cell?.value),
          valueNum: cell?.value ?? null,
          achPct: cell?.achPct ?? null,
          active,
        };
      });
      rows.push({
        key: spec.key,
        label: spec.label,
        weightLabel: `${spec.weightPct}%`,
        category: classifyGoalCategory(spec.key),
        months: mCells,
      });
    });

    BEHAVIOR_ROWS.forEach((b) => {
      const mCells: Record<string, UnifiedKPIMonthCell> = {};
      monthsList.forEach((m) => {
        const cell = monthly[m]?.[b.key];
        const active = cell?.value !== null && cell?.value !== undefined;
        mCells[m] = {
          val: formatScoreVal(cell?.value),
          valueNum: cell?.value ?? null,
          achPct: cell?.achPct ?? null,
          active,
        };
      });
      rows.push({
        key: b.key,
        label: b.label,
        weightLabel: b.weightLabel,
        category: 'Behavior',
        months: mCells,
      });
    });

    monthsList.forEach((m) => {
      const rec = monthly[m];
      const cum = rec ? Number(rec.totalScore.toFixed(2)) : 0;
      cumulativeTotalByMonth[m] = cum;
      cumulativeTotalLabelByMonth[m] = cum.toFixed(2);

      let singleMonthScore = 0;
      if (rec) {
        RTL_STAFF_INDICATOR_SPECS.forEach((spec) => {
          const mp = rec[spec.key]?.monthlyPct;
          if (mp !== null && mp !== undefined) {
            singleMonthScore += (Math.min(100, Math.max(0, mp)) / 100) * spec.maxPoints;
          }
        });
        BEHAVIOR_ROWS.forEach((b) => {
          const mp = rec[b.key]?.monthlyPct;
          if (mp !== null && mp !== undefined) {
            singleMonthScore += (Math.min(100, Math.max(0, mp)) / 100) * b.maxPoints;
          }
        });
      }
      monthlyTotalByMonth[m] = Number(singleMonthScore.toFixed(2));
    });
  } else if (resolved.profile === 'imp-staff') {
    const monthly = buildImpStaffMonthlyKPI(
      effectiveProjects,
      cleanPic,
      manualKPIs,
      selectedYear,
      monthsList
    );

    IMP_STAFF_INDICATOR_SPECS.forEach((spec) => {
      const mCells: Record<string, UnifiedKPIMonthCell> = {};
      monthsList.forEach((m) => {
        const cell = monthly[m]?.metrics?.[spec.key];
        const active = cell?.value !== null && cell?.value !== undefined;
        mCells[m] = {
          val: active ? cell!.valueLabel : '—',
          valueNum: cell?.value ?? null,
          achPct: cell?.achPct !== null && cell?.achPct !== undefined ? Math.min(100, cell.achPct) : null,
          active,
        };
      });
      rows.push({
        key: spec.key,
        label: spec.shortLabel || spec.label,
        weightLabel: `${spec.weightPct}%`,
        category: classifyGoalCategory(spec.key),
        months: mCells,
      });
    });

    BEHAVIOR_ROWS.forEach((b) => {
      const mCells: Record<string, UnifiedKPIMonthCell> = {};
      monthsList.forEach((m) => {
        const cell = monthly[m]?.metrics?.[b.key];
        const active = cell?.value !== null && cell?.value !== undefined;
        mCells[m] = {
          val: active ? cell!.valueLabel : '—',
          valueNum: cell?.value ?? null,
          achPct: cell?.achPct !== null && cell?.achPct !== undefined ? Math.min(100, cell.achPct) : null,
          active,
        };
      });
      rows.push({
        key: b.key,
        label: b.label,
        weightLabel: b.weightLabel,
        category: 'Behavior',
        months: mCells,
      });
    });

    monthsList.forEach((m) => {
      const rec = monthly[m];
      const cum = rec ? Number(rec.totalScore.toFixed(2)) : 0;
      cumulativeTotalByMonth[m] = cum;
      cumulativeTotalLabelByMonth[m] = cum.toFixed(2);

      let singleMonthScore = 0;
      if (rec) {
        IMP_STAFF_INDICATOR_SPECS.forEach((spec) => {
          const mp = rec.metrics?.[spec.key]?.monthlyPct;
          if (mp !== null && mp !== undefined) {
            singleMonthScore += (Math.min(100, Math.max(0, mp)) / 100) * spec.maxPoints;
          }
        });
        BEHAVIOR_ROWS.forEach((b) => {
          const mp = rec.metrics?.[b.key]?.monthlyPct;
          if (mp !== null && mp !== undefined) {
            singleMonthScore += (Math.min(100, Math.max(0, mp)) / 100) * b.maxPoints;
          }
        });
      }
      monthlyTotalByMonth[m] = Number(singleMonthScore.toFixed(2));
    });
  } else if (resolved.profile === 'npl-staff') {
    const monthly = buildNplStaffMonthlyKPI(
      effectiveProjects,
      cleanPic,
      manualKPIs,
      selectedYear,
      monthsList
    );

    NPL_STAFF_INDICATOR_SPECS.forEach((spec) => {
      const mCells: Record<string, UnifiedKPIMonthCell> = {};
      monthsList.forEach((m) => {
        const cell = monthly[m]?.[spec.key];
        const active = cell?.value !== null && cell?.value !== undefined;
        mCells[m] = {
          val: formatScoreVal(cell?.value),
          valueNum: cell?.value ?? null,
          achPct: cell?.achPct ?? null,
          active,
        };
      });
      rows.push({
        key: spec.key,
        label: spec.label,
        weightLabel: `${spec.weightPct}%`,
        category: classifyGoalCategory(spec.key),
        months: mCells,
      });
    });

    BEHAVIOR_ROWS.forEach((b) => {
      const mCells: Record<string, UnifiedKPIMonthCell> = {};
      monthsList.forEach((m) => {
        const cell = monthly[m]?.[b.key];
        const active = cell?.value !== null && cell?.value !== undefined;
        mCells[m] = {
          val: formatScoreVal(cell?.value),
          valueNum: cell?.value ?? null,
          achPct: cell?.achPct ?? null,
          active,
        };
      });
      rows.push({
        key: b.key,
        label: b.label,
        weightLabel: b.weightLabel,
        category: 'Behavior',
        months: mCells,
      });
    });

    monthsList.forEach((m) => {
      const rec = monthly[m];
      const cum = rec ? Number(rec.totalScore.toFixed(2)) : 0;
      cumulativeTotalByMonth[m] = cum;
      cumulativeTotalLabelByMonth[m] = cum.toFixed(2);

      let singleMonthScore = 0;
      if (rec) {
        NPL_STAFF_INDICATOR_SPECS.forEach((spec) => {
          const mp = rec[spec.key]?.monthlyPct;
          if (mp !== null && mp !== undefined) {
            singleMonthScore += (Math.min(100, Math.max(0, mp)) / 100) * (spec.weightPct * 0.8);
          }
        });
        BEHAVIOR_ROWS.forEach((b) => {
          const mp = rec[b.key]?.monthlyPct;
          if (mp !== null && mp !== undefined) {
            singleMonthScore += (Math.min(100, Math.max(0, mp)) / 100) * b.maxPoints;
          }
        });
      }
      monthlyTotalByMonth[m] = Number(singleMonthScore.toFixed(2));
    });
  } else {
    // Default MTPP Staff / general 15-indicator KPI engine
    const cumulative = buildCumulativeMonthlyKPI(
      effectiveProjects,
      cleanPic,
      manualKPIs,
      selectedYear,
      monthsList
    );

    MTPP_STAFF_ROWS.forEach((item) => {
      const mCells: Record<string, UnifiedKPIMonthCell> = {};
      monthsList.forEach((m) => {
        const cell = cumulative[m]?.[item.key];
        const achNum = parsePercentNum(cell?.ach || '');
        const valNum = cell ? parseFloat(cell.val) : NaN;
        const active = Number.isFinite(valNum) && (achNum !== null || valNum > 0);
        mCells[m] = {
          val: cell?.val ?? '0.00',
          valueNum: Number.isFinite(valNum) ? valNum : 0,
          achPct: achNum,
          active,
        };
      });
      rows.push({
        key: item.key,
        label: item.label,
        weightLabel: item.weightLabel,
        category: item.category,
        months: mCells,
      });
    });

    BEHAVIOR_ROWS.forEach((b) => {
      const mCells: Record<string, UnifiedKPIMonthCell> = {};
      monthsList.forEach((m) => {
        const cell = cumulative[m]?.[b.key];
        const achNum = parsePercentNum(cell?.ach || '');
        const valNum = cell ? parseFloat(cell.val) : NaN;
        mCells[m] = {
          val: cell?.val ?? '0.00',
          valueNum: Number.isFinite(valNum) ? valNum : 0,
          achPct: achNum,
          active: Number.isFinite(valNum) && valNum > 0,
        };
      });
      rows.push({
        key: b.key,
        label: b.label,
        weightLabel: b.weightLabel,
        category: 'Behavior',
        months: mCells,
      });
    });

    monthsList.forEach((m) => {
      const rec = cumulative[m];
      const cum = rec ? Number(rec.totalScoreNum.toFixed(2)) : 0;
      cumulativeTotalByMonth[m] = cum;
      cumulativeTotalLabelByMonth[m] = rec?.totalScore || cum.toFixed(2);

      const support = getMonthSupportData(manualKPIs, cleanPic, selectedYear, m);
      monthlyTotalByMonth[m] = Number(
        calculateEmployeeKPI(effectiveProjects, cleanPic, support, m, selectedYear).totalScore.toFixed(2)
      );
    });
  }

  return {
    picKey: cleanPic,
    profile: resolved.profile,
    profileLabel: resolved.profileLabel,
    snapshotInfo,
    effectiveProjects,
    rows,
    cumulativeTotalByMonth,
    cumulativeTotalLabelByMonth,
    monthlyTotalByMonth,
  };
}
