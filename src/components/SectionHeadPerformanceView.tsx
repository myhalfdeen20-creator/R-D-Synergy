import React, { useCallback, useMemo } from 'react';
import { EmployeeSupportData, Project, UserAccount, WorkSection } from '../types';
import { MONTHS } from '../utils';
import {
  SECTION_HEAD_INDICATOR_SPECS,
  SectionHeadMetricKey,
  SectionHeadMonthlyKPI,
  buildSectionHeadMonthlyKPI,
} from '../sectionHeadKpi';
import { KPIPeriodRange } from '../utils/kpiViewHelpers';
import { buildSectionHeadIndicatorDetail } from '../utils/kpiDetailRows';
import {
  KpiMatrixCell,
  KpiMatrixGroup,
  KpiMatrixIndicatorItem,
  KpiMatrixMonthSummary,
  KpiMatrixView,
} from './KpiMatrixView';

interface SectionHeadPerformanceViewProps {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  sectionHeadUser: UserAccount;
  teamUsers: UserAccount[];
  selectedYear: string;
  periodRange: KPIPeriodRange;
}

const SH_GROUPS: KpiMatrixGroup[] = [
  {
    id: 'sh-result-project',
    section: 'goals',
    title: '1. Business Result · Project Improvement',
    weightLabel: '40%',
    items: SECTION_HEAD_INDICATOR_SPECS.filter(
      (s) => s.group === 'business-result-project'
    ).map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'sh-result-operation',
    section: 'goals',
    title: '2. Business Result · Operation & SLA',
    weightLabel: '20%',
    items: SECTION_HEAD_INDICATOR_SPECS.filter(
      (s) => s.group === 'business-result-operation'
    ).map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'sh-process',
    section: 'goals',
    title: '3. Business Process / Initiatives',
    weightLabel: '40%',
    items: SECTION_HEAD_INDICATOR_SPECS.filter(
      (s) => s.group === 'business-process'
    ).map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'sh-behavior',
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

function parseAchNumber(rawAch: string): number | null {
  const num = parseFloat(String(rawAch).replace(/[^0-9.-]/g, ''));
  return Number.isNaN(num) ? null : num;
}

export const SectionHeadPerformanceView: React.FC<SectionHeadPerformanceViewProps> = ({
  projects,
  manualKPIs,
  sectionHeadUser,
  teamUsers,
  selectedYear,
  periodRange,
}) => {
  const dataByMonth: Record<string, SectionHeadMonthlyKPI> = useMemo(
    () =>
      buildSectionHeadMonthlyKPI(
        projects,
        sectionHeadUser,
        manualKPIs,
        selectedYear,
        teamUsers,
        MONTHS
      ),
    [projects, manualKPIs, sectionHeadUser, teamUsers, selectedYear]
  );

  const getCell = useCallback(
    (month: string, indicatorKey: string): KpiMatrixCell => {
      const metric = dataByMonth[month]?.metrics[indicatorKey as SectionHeadMetricKey];
      if (!metric) {
        return { actual: '—', ach: '—', value: '—', achNum: null };
      }
      return {
        actual: metric.act,
        ach: metric.ach,
        value: metric.val,
        achNum: parseAchNumber(metric.ach),
      };
    },
    [dataByMonth]
  );

  const getMonthSummary = useCallback(
    (month: string): KpiMatrixMonthSummary => {
      const row = dataByMonth[month];
      if (!row || row.totalScoreNum <= 0) {
        return { totalLabel: row?.totalScore || '—', totalNum: 0, hasAnyData: false };
      }
      return {
        totalLabel: row.totalScore,
        totalNum: row.totalScoreNum,
        hasAnyData: true,
      };
    },
    [dataByMonth]
  );

  const handleBuildDetail = useCallback(
    (item: KpiMatrixIndicatorItem) =>
      buildSectionHeadIndicatorDetail({
        indicatorKey: item.key as SectionHeadMetricKey,
        title: item.label,
        weightLabel: item.weight,
        projects,
        manualKPIs,
        sectionHeadPicKey: sectionHeadUser.picKey,
        section: sectionHeadUser.section as WorkSection,
        year: selectedYear,
      }),
    [projects, manualKPIs, sectionHeadUser.picKey, sectionHeadUser.section, selectedYear]
  );

  return (
    <KpiMatrixView
      groups={SH_GROUPS}
      periodRange={periodRange}
      selectedYear={selectedYear}
      employeeDisplayName={sectionHeadUser.fullName}
      getCell={getCell}
      getMonthSummary={getMonthSummary}
      onBuildIndicatorDetail={handleBuildDetail}
      viewTestId="sh-performance-kpi-view"
      periodNoteText="setiap angka merupakan nilai kumulatif per semester (Jan–Jun & Jul–Des, reset Juli)."
    />
  );
};
