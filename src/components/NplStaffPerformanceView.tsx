import React, { useCallback, useMemo } from 'react';
import { EmployeeSupportData, Project, UserAccount } from '../types';
import { MONTHS } from '../utils';
import {
  NPL_STAFF_INDICATOR_SPECS,
  NplStaffMetricKey,
  NplStaffMonthlyKPI,
  buildNplStaffMonthlyKPI,
} from '../nplStaffKpi';
import { KPIPeriodRange } from '../utils/kpiViewHelpers';
import { buildNplStaffIndicatorDetail } from '../utils/kpiDetailRows';
import {
  KpiMatrixCell,
  KpiMatrixGroup,
  KpiMatrixIndicatorItem,
  KpiMatrixMonthSummary,
  KpiMatrixView,
} from './KpiMatrixView';

interface NplStaffPerformanceViewProps {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  employeePicKey: string;
  employeeUser?: UserAccount;
  selectedYear: string;
  periodRange: KPIPeriodRange;
}

const NPL_STAFF_GROUPS: KpiMatrixGroup[] = [
  {
    id: 'npl-dev-project',
    section: 'goals',
    title: '1. Effectiveness NPL Development Project',
    weightLabel: '40%',
    items: NPL_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'npl-dev-project').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'npl-dev-operation',
    section: 'goals',
    title: '2. Effectiveness NPL Development Operation',
    weightLabel: '20%',
    items: NPL_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'npl-dev-operation').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'npl-sensory-report',
    section: 'goals',
    title: '3. Accuracy of Sensory Analysis & Report',
    weightLabel: '10%',
    items: NPL_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'sensory-report').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'npl-maintaining-std',
    section: 'goals',
    title: '4. Maintaining NPL Process Standard',
    weightLabel: '30%',
    items: NPL_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'maintaining-std').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'npl-behavior',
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

export const NplStaffPerformanceView: React.FC<NplStaffPerformanceViewProps> = ({
  projects,
  manualKPIs,
  employeePicKey,
  employeeUser,
  selectedYear,
  periodRange,
}) => {
  const monthlyData: Record<string, NplStaffMonthlyKPI> = useMemo(
    () => buildNplStaffMonthlyKPI(projects, employeePicKey, manualKPIs, selectedYear, MONTHS),
    [projects, employeePicKey, manualKPIs, selectedYear]
  );

  const getCell = useCallback(
    (month: string, indicatorKey: string): KpiMatrixCell => {
      const cell = monthlyData[month]?.[indicatorKey as NplStaffMetricKey];
      if (!cell || cell.isBlankSlot) {
        return { actual: '—', ach: '—', value: '—', achNum: null };
      }
      return {
        actual: formatPct(cell.ytdPct ?? cell.monthlyPct),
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
      buildNplStaffIndicatorDetail({
        indicatorKey: item.key as NplStaffMetricKey,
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
      groups={NPL_STAFF_GROUPS}
      periodRange={periodRange}
      selectedYear={selectedYear}
      employeeDisplayName={employeeUser?.fullName || employeePicKey}
      getCell={getCell}
      getMonthSummary={getMonthSummary}
      onBuildIndicatorDetail={handleBuildDetail}
      viewTestId="npl-staff-kpi-view"
    />
  );
};
