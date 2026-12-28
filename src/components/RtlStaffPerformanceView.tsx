import React, { useCallback, useMemo } from 'react';
import { EmployeeSupportData, Project, UserAccount } from '../types';
import { MONTHS } from '../utils';
import {
  RTL_STAFF_INDICATOR_SPECS,
  RtlStaffMetricKey,
  RtlStaffMonthlyKPI,
  buildRtlStaffMonthlyKPI,
} from '../rtlStaffKpi';
import { KPIPeriodRange } from '../utils/kpiViewHelpers';
import { buildRtlStaffIndicatorDetail } from '../utils/kpiDetailRows';
import {
  KpiMatrixCell,
  KpiMatrixGroup,
  KpiMatrixIndicatorItem,
  KpiMatrixMonthSummary,
  KpiMatrixView,
} from './KpiMatrixView';

interface RtlStaffPerformanceViewProps {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  employeePicKey: string;
  employeeUser?: UserAccount;
  selectedYear: string;
  periodRange: KPIPeriodRange;
}

const RTL_STAFF_GROUPS: KpiMatrixGroup[] = [
  {
    id: 'rtl-form-sensory',
    section: 'goals',
    title: '1. Quality of Formulation & Sensory Analysis',
    weightLabel: '30%',
    items: RTL_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'formulation-sensory').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'rtl-prod-imp',
    section: 'goals',
    title: '2. Productivity & Improvement Level',
    weightLabel: '30%',
    items: RTL_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'productivity-imp').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'rtl-maintaining-std',
    section: 'goals',
    title: '3. Maintaining "RTL Research System" Standard',
    weightLabel: '40%',
    items: RTL_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'maintaining-std').map((s) => ({
      key: s.key,
      label: s.label,
      weight: `${s.weightPct}%`,
      indented: s.subGroup === 'basic-principle',
    })),
  },
  {
    id: 'rtl-behavior',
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

export const RtlStaffPerformanceView: React.FC<RtlStaffPerformanceViewProps> = ({
  projects,
  manualKPIs,
  employeePicKey,
  employeeUser,
  selectedYear,
  periodRange,
}) => {
  const monthlyData: Record<string, RtlStaffMonthlyKPI> = useMemo(
    () => buildRtlStaffMonthlyKPI(projects, employeePicKey, manualKPIs, selectedYear, MONTHS),
    [projects, employeePicKey, manualKPIs, selectedYear]
  );

  const getCell = useCallback(
    (month: string, indicatorKey: string): KpiMatrixCell => {
      const cell = monthlyData[month]?.[indicatorKey as RtlStaffMetricKey];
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
      buildRtlStaffIndicatorDetail({
        indicatorKey: item.key as RtlStaffMetricKey,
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
      groups={RTL_STAFF_GROUPS}
      periodRange={periodRange}
      selectedYear={selectedYear}
      employeeDisplayName={employeeUser?.fullName || employeePicKey}
      getCell={getCell}
      getMonthSummary={getMonthSummary}
      onBuildIndicatorDetail={handleBuildDetail}
      viewTestId="rtl-staff-kpi-view"
    />
  );
};
