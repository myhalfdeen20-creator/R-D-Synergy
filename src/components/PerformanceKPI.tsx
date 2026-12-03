import React, { useMemo, useEffect } from 'react';
import { Project, EmployeeSupportData, UserAccount } from '../types';
import { buildCumulativeMonthlyKPI, getMasterPICs, MONTHS } from '../utils';
import { formatEmployeeLabel } from '../auth/users';

interface PerformanceKPIProps {
  projects: Project[];
  manualKPIs?: Record<string, EmployeeSupportData>;
  selectedYear: string;
  selectedEmployee: string;
  onSelectEmployee: (emp: string) => void;
  allowedEmployees?: string[];
  teamUsers?: UserAccount[];
}

type PeriodRange = 'ALL' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'H1' | 'H2';

const PERIOD_MONTHS: Record<PeriodRange, string[]> = {
  ALL: MONTHS,
  Q1: ['Jan', 'Feb', 'Mar'],
  Q2: ['Apr', 'May', 'Jun'],
  Q3: ['Jul', 'Aug', 'Sep'],
  Q4: ['Oct', 'Nov', 'Dec'],
  H1: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
  H2: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

export function PerformanceKPI({
  projects,
  manualKPIs = {},
  selectedYear,
  selectedEmployee,
  onSelectEmployee,
  allowedEmployees,
  teamUsers,
}: PerformanceKPIProps) {
  const [periodRange, setPeriodRange] = React.useState<PeriodRange>('ALL');
  const employees = useMemo(
    () => (allowedEmployees && allowedEmployees.length > 0 ? allowedEmployees : getMasterPICs(projects)),
    [allowedEmployees, projects]
  );
  const visibleMonths = PERIOD_MONTHS[periodRange];
  const currentMonthName = MONTHS[new Date().getMonth()];

  useEffect(() => {
    if (employees.length > 0 && (!selectedEmployee || !employees.includes(selectedEmployee))) {
      onSelectEmployee(employees[0]);
    }
  }, [employees, selectedEmployee, onSelectEmployee]);

  const activeEmployee =
    selectedEmployee && employees.includes(selectedEmployee)
      ? selectedEmployee
      : employees[0] || '';

  const dataByMonth = useMemo(() => {
    return buildCumulativeMonthlyKPI(projects, activeEmployee, manualKPIs, selectedYear);
  }, [projects, activeEmployee, manualKPIs, selectedYear]);

  return (
    <div className="flex-1 p-4 md:p-5 overflow-hidden flex flex-col min-h-0 w-full bg-[#F7F8FA]">
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col flex-1 h-full w-full overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 bg-[#FBFBFD] flex flex-col lg:flex-row gap-3 justify-between items-start lg:items-center shrink-0">
          <div>
            <h2 className="text-base md:text-lg font-bold text-slate-900 tracking-tight">
              Individual Performance Dashboard
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Key Performance Indicator Matrix ·{' '}
              {selectedYear === 'All' ? 'Semua Tahun' : `Tahun ${selectedYear}`} (Kumulatif
              Bulanan)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex bg-slate-100/90 p-0.5 rounded-lg border border-slate-200/80">
              {(['ALL', 'Q1', 'Q2', 'Q3', 'Q4', 'H1', 'H2'] as PeriodRange[]).map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => setPeriodRange(range)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                    periodRange === range
                      ? 'bg-white text-[#4338CA] shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {range === 'ALL' ? 'Jan–Dec' : range}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <label
                htmlFor="kpi-employee-select"
                className="text-[11px] font-bold text-slate-500 uppercase tracking-wider"
              >
                Employee
              </label>
              {employees.length <= 1 ? (
                <div
                  id="kpi-employee-select"
                  className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 bg-white"
                >
                  {activeEmployee ? formatEmployeeLabel(activeEmployee, teamUsers) : '—'}
                </div>
              ) : (
                <select
                  id="kpi-employee-select"
                  value={activeEmployee}
                  onChange={(e) => onSelectEmployee(e.target.value)}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15"
                >
                  {employees.map((emp) => (
                    <option key={emp} value={emp}>
                      {formatEmployeeLabel(emp, teamUsers)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>

        {/* Table Container */}
        <div className="flex-1 overflow-x-auto overflow-y-auto">
          <table className="w-full text-xs text-left whitespace-nowrap min-w-max border-collapse tabular-nums">
            <thead className="bg-[#FBFBFD] text-slate-600 font-semibold sticky top-0 z-10 shadow-[0_1px_0_0_#e2e8f0]">
              <tr>
                <th
                  rowSpan={2}
                  className="px-4 py-2.5 border-r border-b border-slate-200/90 sticky left-0 z-20 bg-[#FBFBFD] min-w-[240px] text-[11px] uppercase tracking-wider text-slate-500"
                >
                  Category &amp; Indicators
                </th>
                <th rowSpan={2} className="px-3 py-2.5 border-r border-b border-slate-200/90 text-center text-[11px] uppercase tracking-wider text-slate-500">
                  Weight
                </th>
                {visibleMonths.map((month) => (
                  <th
                    key={month}
                    colSpan={3}
                    className={`px-4 py-2 border-r border-b border-slate-200/90 text-center ${
                      month === currentMonthName ? 'bg-[#EEF0FF] text-[#4338CA]' : ''
                    }`}
                  >
                    {month}
                  </th>
                ))}
              </tr>
              <tr>
                {visibleMonths.map((month) => (
                  <React.Fragment key={month}>
                    <th className="px-3 py-1.5 border-r border-b border-slate-200/90 text-center bg-slate-50/70 text-[10px] uppercase tracking-wider text-slate-500">
                      Actual
                    </th>
                    <th className="px-3 py-1.5 border-r border-b border-slate-200/90 text-center bg-slate-50/70 text-[10px] uppercase tracking-wider text-slate-500">
                      % Ach
                    </th>
                    <th className="px-3 py-1.5 border-r border-b border-slate-200/90 text-center bg-slate-50/70 text-[10px] uppercase tracking-wider text-slate-500">
                      Value
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {/* Category 1: Goals */}
              <tr className="bg-[#EEF0FF]/70">
                <td className="px-4 py-2 font-bold text-[#3730A3] border-r border-slate-100 sticky left-0 z-10 bg-[#EEF0FF]">
                  Goals (80%)
                </td>
                <td colSpan={visibleMonths.length * 3 + 1} className="bg-[#EEF0FF]/40" />
              </tr>
              <tr className="bg-slate-50">
                <td className="px-4 py-1.5 font-bold text-slate-700 pl-6 border-r border-slate-100 sticky left-0 z-10 bg-slate-50">
                  Business Result (50%)
                </td>
                <td colSpan={visibleMonths.length * 3 + 1} className="bg-slate-50" />
              </tr>
              {(
                [
                  { label: 'Timeline Accuracy', weight: '15%', k: 'timeline' },
                  { label: 'Benefit', weight: '15%', k: 'benefit' },
                  { label: 'Sensoric Test level', weight: '10%', k: 'sensoric' },
                  { label: 'Speed', weight: '10%', k: 'speed' },
                ] as const
              ).map((item) => (
                <tr key={item.label} className="hover:bg-slate-50/50">
                  <td className="px-4 py-2 pl-10 border-r border-slate-100 sticky left-0 z-10 bg-white">
                    {item.label}
                  </td>
                  <td className="px-3 py-2 text-center border-r border-slate-100 font-medium">
                    {item.weight}
                  </td>
                  {visibleMonths.map((month) => (
                    <React.Fragment key={month}>
                      <td className="px-3 py-2 text-center border-r border-slate-100">
                        {dataByMonth[month][item.k].act}
                      </td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 text-emerald-600 font-medium">
                        {dataByMonth[month][item.k].ach}
                      </td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 font-bold">
                        {dataByMonth[month][item.k].val}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>
              ))}

              <tr className="bg-slate-50">
                <td className="px-4 py-1.5 font-bold text-slate-700 pl-6 border-r border-slate-100 sticky left-0 z-10 bg-slate-50">
                  Productivity (20%)
                </td>
                <td colSpan={visibleMonths.length * 3 + 1} className="bg-slate-50" />
              </tr>
              {(
                [
                  { label: 'Productivity level', weight: '10%', k: 'prod' },
                  { label: 'Improvement level', weight: '5%', k: 'imp' },
                  { label: 'SLA', weight: '5%', k: 'sla' },
                ] as const
              ).map((item) => (
                <tr key={item.label} className="hover:bg-slate-50/50">
                  <td className="px-4 py-2 pl-10 border-r border-slate-100 sticky left-0 z-10 bg-white">
                    {item.label}
                  </td>
                  <td className="px-3 py-2 text-center border-r border-slate-100 font-medium">
                    {item.weight}
                  </td>
                  {visibleMonths.map((month) => (
                    <React.Fragment key={month}>
                      <td className="px-3 py-2 text-center border-r border-slate-100">
                        {dataByMonth[month][item.k].act}
                      </td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 text-emerald-600 font-medium">
                        {dataByMonth[month][item.k].ach}
                      </td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 font-bold">
                        {dataByMonth[month][item.k].val}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>
              ))}

              <tr className="bg-slate-50">
                <td className="px-4 py-1.5 font-bold text-slate-700 pl-6 border-r border-slate-100 sticky left-0 z-10 bg-slate-50">
                  Business Process (30%)
                </td>
                <td colSpan={visibleMonths.length * 3 + 1} className="bg-slate-50" />
              </tr>
              {(
                [
                  { label: 'Sistem Compliance', weight: '10%', k: 'comp' },
                  { label: 'Basic Principle', weight: '10%', k: 'basic' },
                  { label: 'Documentation', weight: '10%', k: 'doc' },
                ] as const
              ).map((item) => (
                <tr key={item.label} className="hover:bg-slate-50/50">
                  <td className="px-4 py-2 pl-10 border-r border-slate-100 sticky left-0 z-10 bg-white">
                    {item.label}
                  </td>
                  <td className="px-3 py-2 text-center border-r border-slate-100 font-medium">
                    {item.weight}
                  </td>
                  {visibleMonths.map((month) => (
                    <React.Fragment key={month}>
                      <td className="px-3 py-2 text-center border-r border-slate-100">
                        {dataByMonth[month][item.k].act}
                      </td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 text-emerald-600 font-medium">
                        {dataByMonth[month][item.k].ach}
                      </td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 font-bold">
                        {dataByMonth[month][item.k].val}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>
              ))}

              {/* Category 2: Behavior */}
              <tr className="bg-amber-50/70">
                <td className="px-4 py-2 font-bold text-amber-900 border-r border-slate-100 sticky left-0 z-10 bg-amber-50">
                  Behavior Review (20%)
                </td>
                <td colSpan={visibleMonths.length * 3 + 1} className="bg-amber-50/40" />
              </tr>
              {(
                [
                  { label: 'Responsiveness', weight: '20%', k: 'resp' },
                  { label: 'Positivity', weight: '20%', k: 'pos' },
                  { label: 'Excellence', weight: '20%', k: 'exc' },
                  { label: 'Compassion', weight: '20%', k: 'compas' },
                  { label: 'Teamwork', weight: '20%', k: 'team' },
                ] as const
              ).map((item) => (
                <tr key={item.label} className="hover:bg-slate-50/50">
                  <td className="px-4 py-2 pl-6 border-r border-slate-100 sticky left-0 z-10 bg-white">
                    {item.label}
                  </td>
                  <td className="px-3 py-2 text-center border-r border-slate-100 font-medium text-slate-500">
                    {item.weight} (of 20%)
                  </td>
                  {visibleMonths.map((month) => (
                    <React.Fragment key={month}>
                      <td className="px-3 py-2 text-center border-r border-slate-100">
                        {dataByMonth[month][item.k].act}
                      </td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 text-emerald-600 font-medium">
                        {dataByMonth[month][item.k].ach}
                      </td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 font-bold">
                        {dataByMonth[month][item.k].val}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-900 text-white font-bold sticky bottom-0 z-20">
              <tr>
                <td className="px-4 py-3 border-r border-slate-700 sticky left-0 bg-slate-900 text-right uppercase tracking-wider">
                  Total Final Score
                </td>
                <td className="px-3 py-3 text-center border-r border-slate-700">100%</td>
                {visibleMonths.map((month) => (
                  <React.Fragment key={month}>
                    <td
                      colSpan={2}
                      className="px-3 py-3 text-right border-r border-slate-700 bg-slate-800 text-slate-400"
                    >
                      Total
                    </td>
                    <td className="px-3 py-3 text-center border-r border-slate-700 text-emerald-400 text-sm">
                      {dataByMonth[month].totalScore}
                    </td>
                  </React.Fragment>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
