import React, { useCallback, useMemo } from 'react';
import { EmployeeSupportData, Project, UserAccount } from '../types';
import { MONTHS } from '../utils';
import {
  IMP_STAFF_INDICATOR_SPECS,
  ImpStaffMetricKey,
  ImpStaffMonthlyKPI,
  buildImpStaffMonthlyKPI,
} from '../impStaffKpi';
import { KPIPeriodRange } from '../utils/kpiViewHelpers';
import { buildImpStaffIndicatorDetail } from '../utils/kpiDetailRows';
import {
  KpiMatrixCell,
  KpiMatrixGroup,
  KpiMatrixIndicatorItem,
  KpiMatrixMonthSummary,
  KpiMatrixView,
} from './KpiMatrixView';

interface ImpStaffPerformanceViewProps {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  employeePicKey: string;
  employeeUser?: UserAccount;
  selectedYear: string;
  periodRange: KPIPeriodRange;
}

const IMP_GROUPS: KpiMatrixGroup[] = [
  {
    id: 'imp-quality-ppri',
    section: 'goals',
    title: '1. Quality of Product & Process Research Improvement (PPRI)',
    weightLabel: '30%',
    items: IMP_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'quality-ppri').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'imp-productivity',
    section: 'goals',
    title: '2. Productivity & Improvement Level',
    weightLabel: '30%',
    items: IMP_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'productivity-imp').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'imp-maintaining-std',
    section: 'goals',
    title: '3. Maintaining "Product & Process Research Improvement System" Standard',
    weightLabel: '40%',
    items: IMP_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'maintaining-std').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
      indented: s.subGroup === 'basic-principle',
    })),
  },
  {
    id: 'imp-behavior',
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

function formatImpPct(val: number | null): string {
  if (val === null) return '—';
  return `${val.toFixed(1)}%`;
}

function formatImpVal(val: number | null): string {
  if (val === null) return '—';
  return val.toFixed(2);
}

export const ImpStaffPerformanceView: React.FC<ImpStaffPerformanceViewProps> = ({
  projects,
  manualKPIs,
  employeePicKey,
  employeeUser,
  selectedYear,
  periodRange,
}) => {
  const dataByMonth: Record<string, ImpStaffMonthlyKPI> = useMemo(
    () => buildImpStaffMonthlyKPI(projects, employeePicKey, manualKPIs, selectedYear, MONTHS),
    [projects, employeePicKey, manualKPIs, selectedYear]
  );

  const getCell = useCallback(
    (month: string, indicatorKey: string): KpiMatrixCell => {
      const cell = dataByMonth[month]?.metrics[indicatorKey as ImpStaffMetricKey];
      if (!cell) {
        return { actual: '—', ach: '—', value: '—', achNum: null };
      }
      return {
        actual: formatImpPct(cell.actualPct),
        ach: formatImpPct(cell.achPct),
        value: formatImpVal(cell.value),
        achNum: cell.achPct,
      };
    },
    [dataByMonth]
  );

  const getMonthSummary = useCallback(
    (month: string): KpiMatrixMonthSummary => {
      const row = dataByMonth[month];
      if (!row || !row.hasAnyData) {
        return { totalLabel: '—', totalNum: 0, hasAnyData: false };
      }
      return {
        totalLabel: row.totalScore.toFixed(2),
        totalNum: row.totalScore,
        hasAnyData: true,
      };
    },
    [dataByMonth]
  );

  const handleBuildDetail = useCallback(
    (item: KpiMatrixIndicatorItem) =>
      buildImpStaffIndicatorDetail({
        indicatorKey: item.key as ImpStaffMetricKey,
        title: item.label,
        weightLabel: item.weight,
        projects,
        manualKPIs,
        picKey: employeePicKey,
        year: selectedYear,
      }),
    [projects, manualKPIs, employeePicKey, selectedYear]
  );

  return (
    <KpiMatrixView
      groups={IMP_GROUPS}
      periodRange={periodRange}
      selectedYear={selectedYear}
      employeeDisplayName={employeeUser?.fullName || employeePicKey}
      getCell={getCell}
      getMonthSummary={getMonthSummary}
      onBuildIndicatorDetail={handleBuildDetail}
      viewTestId="imp-staff-kpi-view"
      totalTestIdPrefix="imp-kpi-total"
    />
  );
};
