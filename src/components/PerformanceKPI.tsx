import React, { useMemo, useEffect } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { Project, EmployeeSupportData, UserAccount } from '../types';
import { buildCumulativeMonthlyKPI, cn, getMasterPICs, MONTHS } from '../utils';
import { formatEmployeeLabel } from '../auth/users';

interface PerformanceKPIProps {
  projects: Project[];
  manualKPIs?: Record<string, EmployeeSupportData>;
  selectedYear: string;
  selectedEmployee: string;
  onSelectEmployee: (emp: string) => void;
  allowedEmployees?: string[];
  teamUsers?: UserAccount[];
  onOpenIPPExport?: () => void;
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

function getAchColorClass(rawAch: string): string {
  const num = parseFloat(String(rawAch).replace(/[^0-9.-]/g, ''));
  if (Number.isNaN(num) || num <= 0) return 'text-slate-400 font-normal';
  if (num >= 80) return 'text-emerald-700 font-medium';
  if (num >= 50) return 'text-amber-700 font-medium';
  return 'text-rose-600 font-medium';
}

export function PerformanceKPI({
  projects,
  manualKPIs = {},
  selectedYear,
  selectedEmployee,
  onSelectEmployee,
  allowedEmployees,
  teamUsers,
  onOpenIPPExport,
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
    <div className="flex-1 overflow-hidden flex flex-col min-h-0 w-full bg-[#F8F9FB]">
      {/* ClickUp Flush Header & Period Underline Tabs */}
      <div className="bg-white border-b border-slate-200/80 px-4 sm:px-6 shrink-0">
        <div className="min-h-[48px] flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="flex items-center gap-5 overflow-x-auto -mb-px">
            <div
              role="tablist"
              aria-label="Rentang periode KPI"
              className="flex items-center gap-4 sm:gap-5"
            >
              {(['ALL', 'Q1', 'Q2', 'Q3', 'Q4', 'H1', 'H2'] as PeriodRange[]).map((range) => {
                const isSelected = periodRange === range;
                return (
                  <button
                    key={range}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    title="Menampilkan skor KPI kumulatif YTD sampai bulan terkait"
                    onClick={() => setPeriodRange(range)}
                    className={cn(
                      'relative h-12 inline-flex items-center text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                      isSelected
                        ? 'font-semibold text-slate-900'
                        : 'font-medium text-slate-500 hover:text-slate-800'
                    )}
                  >
                    {range === 'ALL' ? 'Jan–Dec' : range}
                    {isSelected && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#5B52F0] rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 py-2 lg:py-0 border-t border-slate-100 lg:border-t-0">
            <span
              className="text-xs text-slate-500 hidden xl:inline tabular-nums"
              title="Setiap kolom bulan menunjukkan skor rata-rata kumulatif sejak Januari hingga bulan tersebut (YTD)"
            >
              Kumulatif YTD s.d. bulan terkait ·{' '}
              {selectedYear === 'All' ? 'Semua Tahun' : `Tahun ${selectedYear}`}
            </span>
            <div className="flex items-center gap-2">
              <label
                htmlFor="kpi-employee-select"
                className="text-xs font-medium text-slate-500"
              >
                PIC
              </label>
              {employees.length <= 1 ? (
                <div
                  id="kpi-employee-select"
                  className="px-3 py-1.5 border border-slate-200/80 rounded-lg text-xs font-semibold text-slate-800 bg-slate-50/70"
                >
                  {activeEmployee ? formatEmployeeLabel(activeEmployee, teamUsers) : '—'}
                </div>
              ) : (
                <select
                  id="kpi-employee-select"
                  value={activeEmployee}
                  onChange={(e) => onSelectEmployee(e.target.value)}
                  className="px-3 py-1.5 border border-slate-200/80 rounded-lg text-xs font-medium text-slate-700 bg-white hover:border-slate-300 focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15 cursor-pointer"
                >
                  {employees.map((emp) => (
                    <option key={emp} value={emp}>
                      {formatEmployeeLabel(emp, teamUsers)}
                    </option>
                  ))}
                </select>
              )}
              {onOpenIPPExport && (
                <button
                  type="button"
                  onClick={onOpenIPPExport}
                  data-testid="kpi-toolbar-export-ipp"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="hidden sm:inline">Export IPP</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Full-Viewport Clean Matrix Canvas */}
      <div className="flex-1 p-3 sm:p-5 overflow-hidden flex flex-col min-h-0">
        {periodRange !== 'ALL' && (
          <div className="mb-2 px-1 text-[11px] text-slate-500">
            Menampilkan bulan <strong className="font-semibold text-slate-700">{periodRange}</strong> — setiap angka merupakan nilai kumulatif (YTD) dari Jan s.d. bulan terkait.
          </div>
        )}
        <div className="bg-white border border-slate-200/80 rounded-xl flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-x-auto overflow-y-auto">
            <table className="w-full text-xs text-left whitespace-nowrap min-w-max border-collapse tabular-nums">
              <thead className="bg-[#FAFAFC] text-slate-600 font-medium sticky top-0 z-10 shadow-[0_1px_0_0_#e2e8f0]">
                <tr>
                  <th
                    rowSpan={2}
                    className="px-2.5 sm:px-4 py-2.5 border-r border-b border-slate-200/80 sticky left-0 z-20 bg-[#FAFAFC] min-w-[138px] max-w-[148px] sm:min-w-[230px] sm:max-w-none whitespace-normal sm:whitespace-nowrap text-[11px] font-semibold text-slate-500"
                  >
                    Category &amp; Indicators
                  </th>
                  <th
                    rowSpan={2}
                    className="hidden sm:table-cell px-3 py-2.5 border-r border-b border-slate-200/80 text-center text-[11px] font-semibold text-slate-500"
                  >
                    Weight
                  </th>
                  {visibleMonths.map((month) => (
                    <th
                      key={month}
                      colSpan={3}
                      className={cn(
                        'px-3 sm:px-4 py-2 border-r border-b border-slate-200/80 text-center text-xs font-semibold',
                        month === currentMonthName
                          ? 'bg-[#EEF0FF]/80 text-[#4338CA]'
                          : 'text-slate-700'
                      )}
                    >
                      {month}
                    </th>
                  ))}
                </tr>
                <tr>
                  {visibleMonths.map((month) => (
                    <React.Fragment key={month}>
                      <th className="px-2.5 sm:px-3 py-1.5 border-r border-b border-slate-200/80 text-center bg-slate-50/70 text-[10px] font-medium text-slate-500">
                        Actual
                      </th>
                      <th className="px-2.5 sm:px-3 py-1.5 border-r border-b border-slate-200/80 text-center bg-slate-50/70 text-[10px] font-medium text-slate-500">
                        % Ach
                      </th>
                      <th className="px-2.5 sm:px-3 py-1.5 border-r border-b border-slate-200/80 text-center bg-slate-50/70 text-[10px] font-medium text-slate-500">
                        Value
                      </th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {/* Category 1: Goals */}
                <tr className="bg-[#EEF0FF]/55">
                  <td className="px-2.5 sm:px-4 py-2 font-semibold text-[#3730A3] border-r border-slate-100 sticky left-0 z-10 bg-[#F2F3FF] min-w-[138px] max-w-[148px] sm:min-w-[230px] sm:max-w-none whitespace-normal sm:whitespace-nowrap">
                    Goals (80%)
                  </td>
                  <td className="hidden sm:table-cell bg-[#EEF0FF]/35" />
                  <td colSpan={visibleMonths.length * 3} className="bg-[#EEF0FF]/35" />
                </tr>
                <tr className="bg-slate-50/80">
                  <td className="px-2.5 sm:px-4 py-1.5 font-semibold text-slate-700 pl-3.5 sm:pl-6 border-r border-slate-100 sticky left-0 z-10 bg-slate-50 min-w-[138px] max-w-[148px] sm:min-w-[230px] sm:max-w-none whitespace-normal sm:whitespace-nowrap">
                    Business Result (50%)
                  </td>
                  <td className="hidden sm:table-cell bg-slate-50/80" />
                  <td colSpan={visibleMonths.length * 3} className="bg-slate-50/80" />
                </tr>
                {(
                  [
                    { label: 'Timeline Accuracy', weight: '15%', k: 'timeline' },
                    { label: 'Benefit', weight: '15%', k: 'benefit' },
                    { label: 'Sensoric Test level', weight: '10%', k: 'sensoric' },
                    { label: 'Speed', weight: '10%', k: 'speed' },
                  ] as const
                ).map((item) => (
                  <tr key={item.label} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-2.5 sm:px-4 py-2 sm:py-2.5 pl-4 sm:pl-10 border-r border-slate-100 sticky left-0 z-10 bg-white text-slate-700 min-w-[138px] max-w-[148px] sm:min-w-[230px] sm:max-w-none whitespace-normal sm:whitespace-nowrap">
                      <div>{item.label}</div>
                      <span className="block sm:hidden text-[10px] text-slate-400 font-medium mt-0.5">
                        Bobot {item.weight}
                      </span>
                    </td>
                    <td className="hidden sm:table-cell px-3 py-2.5 text-center border-r border-slate-100 text-slate-500 font-medium">
                      {item.weight}
                    </td>
                    {visibleMonths.map((month) => (
                      <React.Fragment key={month}>
                        <td className="px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100 text-slate-600">
                          {dataByMonth[month][item.k].act}
                        </td>
                        <td
                          className={cn(
                            'px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100',
                            getAchColorClass(dataByMonth[month][item.k].ach)
                          )}
                        >
                          {dataByMonth[month][item.k].ach}
                        </td>
                        <td className="px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100 font-semibold text-slate-800">
                          {dataByMonth[month][item.k].val}
                        </td>
                      </React.Fragment>
                    ))}
                  </tr>
                ))}

                <tr className="bg-slate-50/80">
                  <td className="px-2.5 sm:px-4 py-1.5 font-semibold text-slate-700 pl-3.5 sm:pl-6 border-r border-slate-100 sticky left-0 z-10 bg-slate-50 min-w-[138px] max-w-[148px] sm:min-w-[230px] sm:max-w-none whitespace-normal sm:whitespace-nowrap">
                    Productivity (20%)
                  </td>
                  <td className="hidden sm:table-cell bg-slate-50/80" />
                  <td colSpan={visibleMonths.length * 3} className="bg-slate-50/80" />
                </tr>
                {(
                  [
                    { label: 'Productivity level', weight: '10%', k: 'prod' },
                    { label: 'Improvement level', weight: '5%', k: 'imp' },
                    { label: 'SLA', weight: '5%', k: 'sla' },
                  ] as const
                ).map((item) => (
                  <tr key={item.label} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-2.5 sm:px-4 py-2 sm:py-2.5 pl-4 sm:pl-10 border-r border-slate-100 sticky left-0 z-10 bg-white text-slate-700 min-w-[138px] max-w-[148px] sm:min-w-[230px] sm:max-w-none whitespace-normal sm:whitespace-nowrap">
                      <div>{item.label}</div>
                      <span className="block sm:hidden text-[10px] text-slate-400 font-medium mt-0.5">
                        Bobot {item.weight}
                      </span>
                    </td>
                    <td className="hidden sm:table-cell px-3 py-2.5 text-center border-r border-slate-100 text-slate-500 font-medium">
                      {item.weight}
                    </td>
                    {visibleMonths.map((month) => (
                      <React.Fragment key={month}>
                        <td className="px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100 text-slate-600">
                          {dataByMonth[month][item.k].act}
                        </td>
                        <td
                          className={cn(
                            'px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100',
                            getAchColorClass(dataByMonth[month][item.k].ach)
                          )}
                        >
                          {dataByMonth[month][item.k].ach}
                        </td>
                        <td className="px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100 font-semibold text-slate-800">
                          {dataByMonth[month][item.k].val}
                        </td>
                      </React.Fragment>
                    ))}
                  </tr>
                ))}

                <tr className="bg-slate-50/80">
                  <td className="px-2.5 sm:px-4 py-1.5 font-semibold text-slate-700 pl-3.5 sm:pl-6 border-r border-slate-100 sticky left-0 z-10 bg-slate-50 min-w-[138px] max-w-[148px] sm:min-w-[230px] sm:max-w-none whitespace-normal sm:whitespace-nowrap">
                    Business Process (30%)
                  </td>
                  <td className="hidden sm:table-cell bg-slate-50/80" />
                  <td colSpan={visibleMonths.length * 3} className="bg-slate-50/80" />
                </tr>
                {(
                  [
                    { label: 'Sistem Compliance', weight: '10%', k: 'comp' },
                    { label: 'Basic Principle', weight: '10%', k: 'basic' },
                    { label: 'Documentation', weight: '10%', k: 'doc' },
                  ] as const
                ).map((item) => (
                  <tr key={item.label} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-2.5 sm:px-4 py-2 sm:py-2.5 pl-4 sm:pl-10 border-r border-slate-100 sticky left-0 z-10 bg-white text-slate-700 min-w-[138px] max-w-[148px] sm:min-w-[230px] sm:max-w-none whitespace-normal sm:whitespace-nowrap">
                      <div>{item.label}</div>
                      <span className="block sm:hidden text-[10px] text-slate-400 font-medium mt-0.5">
                        Bobot {item.weight}
                      </span>
                    </td>
                    <td className="hidden sm:table-cell px-3 py-2.5 text-center border-r border-slate-100 text-slate-500 font-medium">
                      {item.weight}
                    </td>
                    {visibleMonths.map((month) => (
                      <React.Fragment key={month}>
                        <td className="px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100 text-slate-600">
                          {dataByMonth[month][item.k].act}
                        </td>
                        <td
                          className={cn(
                            'px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100',
                            getAchColorClass(dataByMonth[month][item.k].ach)
                          )}
                        >
                          {dataByMonth[month][item.k].ach}
                        </td>
                        <td className="px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100 font-semibold text-slate-800">
                          {dataByMonth[month][item.k].val}
                        </td>
                      </React.Fragment>
                    ))}
                  </tr>
                ))}

                {/* Category 2: Behavior */}
                <tr className="bg-amber-50/55">
                  <td className="px-2.5 sm:px-4 py-2 font-semibold text-amber-900 border-r border-slate-100 sticky left-0 z-10 bg-amber-50/90 min-w-[138px] max-w-[148px] sm:min-w-[230px] sm:max-w-none whitespace-normal sm:whitespace-nowrap">
                    Behavior Review (20%)
                  </td>
                  <td className="hidden sm:table-cell bg-amber-50/35" />
                  <td colSpan={visibleMonths.length * 3} className="bg-amber-50/35" />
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
                  <tr key={item.label} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-2.5 sm:px-4 py-2 sm:py-2.5 pl-3.5 sm:pl-6 border-r border-slate-100 sticky left-0 z-10 bg-white text-slate-700 min-w-[138px] max-w-[148px] sm:min-w-[230px] sm:max-w-none whitespace-normal sm:whitespace-nowrap">
                      <div>{item.label}</div>
                      <span className="block sm:hidden text-[10px] text-slate-400 font-medium mt-0.5">
                        {item.weight} (of 20%)
                      </span>
                    </td>
                    <td className="hidden sm:table-cell px-3 py-2.5 text-center border-r border-slate-100 font-medium text-slate-500">
                      {item.weight} (of 20%)
                    </td>
                    {visibleMonths.map((month) => (
                      <React.Fragment key={month}>
                        <td className="px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100 text-slate-600">
                          {dataByMonth[month][item.k].act}
                        </td>
                        <td
                          className={cn(
                            'px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100',
                            getAchColorClass(dataByMonth[month][item.k].ach)
                          )}
                        >
                          {dataByMonth[month][item.k].ach}
                        </td>
                        <td className="px-2.5 sm:px-3 py-2.5 text-center border-r border-slate-100 font-semibold text-slate-800">
                          {dataByMonth[month][item.k].val}
                        </td>
                      </React.Fragment>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#F4F5FA] text-slate-900 font-semibold sticky bottom-0 z-20 shadow-[0_-1px_0_0_#cbd5e1]">
                <tr>
                  <td className="px-2.5 sm:px-4 py-3 border-r border-slate-200/90 sticky left-0 bg-[#F4F5FA] text-right text-[11px] font-semibold uppercase tracking-wider text-slate-600 min-w-[138px] max-w-[148px] sm:min-w-[230px] sm:max-w-none">
                    Total Final Score
                  </td>
                  <td className="hidden sm:table-cell px-3 py-3 text-center border-r border-slate-200/90 text-slate-700">
                    100%
                  </td>
                  {visibleMonths.map((month) => {
                    const score = dataByMonth[month].totalScoreNum;
                    const scoreColor =
                      score >= 80
                        ? 'text-emerald-700'
                        : score >= 60
                        ? 'text-[#4338CA]'
                        : score > 0
                        ? 'text-rose-700'
                        : 'text-slate-400';
                    return (
                      <React.Fragment key={month}>
                        <td
                          colSpan={2}
                          className="px-2.5 sm:px-3 py-3 text-right border-r border-slate-200/80 text-[11px] text-slate-400 font-medium"
                        >
                          Total
                        </td>
                        <td
                          className={cn(
                            'px-2.5 sm:px-3 py-3 text-center border-r border-slate-200/90 text-[13px] font-bold',
                            scoreColor
                          )}
                        >
                          {dataByMonth[month].totalScore}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
