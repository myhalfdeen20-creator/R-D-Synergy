import React, { useCallback, useMemo } from 'react';
import { EmployeeSupportData, Project, UserAccount } from '../types';
import { MONTHS } from '../utils';
import {
  RTL_SH_INDICATOR_SPECS,
  RtlSectionHeadMetricKey,
  RtlSectionHeadMonthlyKPI,
  buildRtlSectionHeadMonthlyKPI,
} from '../rtlSectionHeadKpi';
import { KPIPeriodRange } from '../utils/kpiViewHelpers';
import { buildRtlSectionHeadIndicatorDetail } from '../utils/kpiDetailRows';
import {
  KpiMatrixCell,
  KpiMatrixGroup,
  KpiMatrixIndicatorItem,
  KpiMatrixMonthSummary,
  KpiMatrixView,
} from './KpiMatrixView';

interface RtlSectionHeadPerformanceViewProps {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  sectionHeadUser: UserAccount;
  teamUsers: UserAccount[];
  selectedYear: string;
  periodRange: KPIPeriodRange;
}

const RTL_SH_GROUPS: KpiMatrixGroup[] = [
  {
    id: 'rtl-sh-project',
    section: 'goals',
    title: 'A.1. Business Result · RTL Project',
    weightLabel: '32%',
    items: RTL_SH_INDICATOR_SPECS.filter((s) => s.group === 'rtl-project').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'rtl-sh-operation',
    section: 'goals',
    title: 'A.2. Business Result · RTL Operation & SLA',
    weightLabel: '26%',
    items: RTL_SH_INDICATOR_SPECS.filter((s) => s.group === 'rtl-operation').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'rtl-sh-process',
    section: 'goals',
    title: 'B. Business Process & Initiatives',
    weightLabel: '42%',
    items: RTL_SH_INDICATOR_SPECS.filter((s) => s.group === 'rtl-process').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'rtl-sh-behavior',
    section: 'behavior',
    title: 'Behavior Review',
    weightLabel: '20%',
    items: [
      { key: 'resp', label: 'Responsiveness', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'pos', label: 'Positivity', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'exc', label: 'Excellence', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'compas', label: 'Compassion', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'team', label: 'Teamwork', weight: '20% (of 20%)', mobileWeight: '4%' },
    ],
  },
];

function formatPct(val: number | null): string {
  if (val === null) return '—';
  return `${val.toFixed(1)}%`;
}

function formatVal(val: number | null): string {
  if (val === null) return '—';
  return val.toFixed(2);
}

export const RtlSectionHeadPerformanceView: React.FC<RtlSectionHeadPerformanceViewProps> = ({
  projects,
  manualKPIs,
  sectionHeadUser,
  teamUsers,
  selectedYear,
  periodRange,
}) => {
  const monthlyData: Record<string, RtlSectionHeadMonthlyKPI> = useMemo(
    () =>
      buildRtlSectionHeadMonthlyKPI(
        projects,
        sectionHeadUser,
        manualKPIs,
        selectedYear,
        teamUsers,
        MONTHS
      ),
    [projects, sectionHeadUser, manualKPIs, selectedYear, teamUsers]
  );

  const getCell = useCallback(
    (month: string, indicatorKey: string): KpiMatrixCell => {
      const cell = monthlyData[month]?.[indicatorKey as RtlSectionHeadMetricKey];
      if (!cell) {
        return { actual: '—', ach: '—', value: '—', achNum: null };
      }
      return {
        actual: formatPct(cell.actualPct),
        ach: formatPct(cell.achPct),
        value: formatVal(cell.value),
        achNum: cell.achPct,
      };
    },
    [monthlyData]
  );

  const getMonthSummary = useCallback(
    (month: string): KpiMatrixMonthSummary => {
      const row = monthlyData[month];
      const tot = row?.totalScore ?? 0;
      if (!row || tot <= 0) {
        return { totalLabel: '—', totalNum: 0, hasAnyData: false };
      }
      return {
        totalLabel: tot.toFixed(2),
        totalNum: tot,
        hasAnyData: true,
      };
    },
    [monthlyData]
  );

  const handleBuildDetail = useCallback(
    (item: KpiMatrixIndicatorItem) =>
      buildRtlSectionHeadIndicatorDetail({
        indicatorKey: item.key as RtlSectionHeadMetricKey,
        title: item.label,
        weightLabel: item.weight,
        projects,
        manualKPIs,
        sectionHeadPicKey: sectionHeadUser.picKey,
        year: selectedYear,
      }),
    [projects, manualKPIs, sectionHeadUser.picKey, selectedYear]
  );

  return (
    <KpiMatrixView
      groups={RTL_SH_GROUPS}
      periodRange={periodRange}
      selectedYear={selectedYear}
      employeeDisplayName={sectionHeadUser.fullName}
      getCell={getCell}
      getMonthSummary={getMonthSummary}
      onBuildIndicatorDetail={handleBuildDetail}
      viewTestId="rtl-sh-kpi-view"
      periodNoteText="setiap angka merupakan nilai kumulatif penuh Jan–Des (tanpa reset Juli)."
    />
  );
};
