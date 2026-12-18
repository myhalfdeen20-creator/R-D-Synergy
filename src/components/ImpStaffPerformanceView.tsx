import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EmployeeSupportData, Project, UserAccount } from '../types';
import { MONTHS, cn } from '../utils';
import {
  IMP_STAFF_INDICATOR_SPECS,
  ImpMetricCell,
  ImpStaffMetricKey,
  ImpStaffMonthlyKPI,
  buildImpStaffMonthlyKPI,
} from '../impStaffKpi';
import {
  KPIPeriodRange,
  KPIQuarterId,
  KPI_PERIOD_MONTHS,
  KPI_QUARTER_MONTHS,
  getQuarterForMonthIndex,
} from '../utils/kpiViewHelpers';

interface ImpStaffPerformanceViewProps {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  employeePicKey: string;
  employeeUser?: UserAccount;
  selectedYear: string;
  periodRange: KPIPeriodRange;
}

interface ImpGroup {
  id: string;
  section: 'goals' | 'behavior';
  title: string;
  weightLabel: string;
  items: {
    key: ImpStaffMetricKey;
    label: string;
    weight: string;
    mobileWeight?: string;
    indented?: boolean;
  }[];
}

const IMP_GROUPS: ImpGroup[] = [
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
    title: 'Behavior Review (360-Degree)',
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

const QUARTER_LABELS: Record<KPIQuarterId, string> = {
  Q1: 'Jan–Mar',
  Q2: 'Apr–Jun',
  Q3: 'Jul–Sep',
  Q4: 'Okt–Des',
};

function formatImpPct(val: number | null): string {
  if (val === null) return '—';
  return `${val.toFixed(1)}%`;
}

function formatImpVal(val: number | null): string {
  if (val === null) return '—';
  return val.toFixed(2);
}

function getAchColorClass(cell: ImpMetricCell): string {
  if (cell.achPct === null) return 'text-slate-300 font-normal';
  if (cell.achPct >= 95) return 'text-emerald-700 font-semibold';
  if (cell.achPct >= 80) return 'text-amber-700 font-semibold';
  return 'text-rose-600 font-semibold';
}

function getScoreTone(score: number): { text: string; bar: string; label: string } {
  if (score >= 75) {
    return { text: 'text-emerald-700', bar: 'bg-emerald-500', label: 'Memenuhi Target' };
  }
  if (score >= 60) {
    return { text: 'text-amber-700', bar: 'bg-[#FDB913]', label: 'Cukup' };
  }
  if (score > 0) {
    return { text: 'text-[#B91C26]', bar: 'bg-[#D9232E]', label: 'Parsial / Perlu Perbaikan' };
  }
  return { text: 'text-slate-400', bar: 'bg-slate-200', label: 'Belum Ada Data' };
}

export const ImpStaffPerformanceView: React.FC<ImpStaffPerformanceViewProps> = ({
  projects,
  manualKPIs,
  employeePicKey,
  employeeUser,
  selectedYear,
  periodRange,
}) => {
  const currentMonthIdx = new Date().getMonth();
  const currentMonthName = MONTHS[currentMonthIdx] || 'Jan';

  const [mobileMode, setMobileMode] = useState<'month' | 'quarter'>('month');
  const [mobileMonth, setMobileMonth] = useState<string>(currentMonthName);
  const [mobileQuarter, setMobileQuarter] = useState<KPIQuarterId>(() =>
    getQuarterForMonthIndex(currentMonthIdx)
  );

  const tableScrollRef = useRef<HTMLDivElement>(null);
  const [isScrolledX, setIsScrolledX] = useState(false);

  const visibleMonths = KPI_PERIOD_MONTHS[periodRange];

  const dataByMonth: Record<string, ImpStaffMonthlyKPI> = useMemo(
    () => buildImpStaffMonthlyKPI(projects, employeePicKey, manualKPIs, selectedYear, MONTHS),
    [projects, employeePicKey, manualKPIs, selectedYear]
  );

  const updateScrollShadow = useCallback(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    setIsScrolledX(el.scrollLeft > 2);
  }, []);

  useEffect(() => {
    updateScrollShadow();
    window.addEventListener('resize', updateScrollShadow);
    return () => window.removeEventListener('resize', updateScrollShadow);
  }, [periodRange, employeePicKey, updateScrollShadow]);

  const stickyShadowClass = isScrolledX
    ? 'shadow-[6px_0_12px_-4px_rgba(15,23,42,0.14)]'
    : '';

  const mobileMonthIndex = Math.max(0, MONTHS.indexOf(mobileMonth));
  const activeMobileMonthData = dataByMonth[mobileMonth] || dataByMonth[MONTHS[0]];
  const mobileQuarterMonths = KPI_QUARTER_MONTHS[mobileQuarter];
  const mobileMonthTone = getScoreTone(activeMobileMonthData?.totalScore || 0);

  const handleStepMobileMonth = (delta: number) => {
    const nextIdx = (mobileMonthIndex + delta + MONTHS.length) % MONTHS.length;
    setMobileMonth(MONTHS[nextIdx]);
  };

  const totalClosedProjectsYear = useMemo(
    () => MONTHS.reduce((sum, m) => sum + (dataByMonth[m]?.closedProjectCount || 0), 0),
    [dataByMonth]
  );

  return (
    <div
      data-testid="imp-staff-kpi-view"
      className="flex-1 overflow-hidden flex flex-col min-h-0 w-full bg-[#F8F9FB]"
    >
      {/* Subtle IMP PPRI Identity Strip */}
      <div className="px-4 sm:px-6 pt-3 pb-0 shrink-0">
        <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-700">
            <span className="font-semibold text-slate-900">
              Format IMP PPRI (10 Indikator Goals · 80% + Behavior 20%)
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-slate-600">
              {employeeUser?.fullName || employeePicKey}
              {employeeUser?.nik ? ` (NIK ${employeeUser.nik})` : ''}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            Standar Produktivitas: ≥1 proyek/bln · Total Closed {selectedYear}:{' '}
            <strong className="font-semibold text-slate-800">{totalClosedProjectsYear}</strong> proyek
          </div>
        </div>
      </div>

      {/* MOBILE CARD EXPERIENCE (< md) */}
      <div
        data-testid="imp-kpi-mobile-cards"
        className="block md:hidden flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5"
      >
        <div className="space-y-3.5 pb-4">
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Mode tampilan KPI IMP mobile"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileMode === 'month'}
                  onClick={() => setMobileMode('month')}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer',
                    mobileMode === 'month'
                      ? 'bg-white text-[#B91C26] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  Per Bulan
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileMode === 'quarter'}
                  onClick={() => setMobileMode('quarter')}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer',
                    mobileMode === 'quarter'
                      ? 'bg-white text-[#B91C26] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  Per Kuartal
                </button>
              </div>
              <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                YTD · {selectedYear}
              </span>
            </div>

            {mobileMode === 'month' ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStepMobileMonth(-1)}
                  aria-label="Bulan sebelumnya"
                  className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex-1 overflow-x-auto flex items-center gap-1 py-0.5 px-1">
                  {MONTHS.map((month) => {
                    const isSelected = mobileMonth === month;
                    return (
                      <button
                        key={month}
                        type="button"
                        onClick={() => setMobileMonth(month)}
                        aria-pressed={isSelected}
                        className={cn(
                          'px-2.5 h-8 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                          isSelected
                            ? 'bg-[#D9232E] text-white'
                            : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                        )}
                      >
                        {month}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => handleStepMobileMonth(1)}
                  aria-label="Bulan berikutnya"
                  className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-1.5">
                {(['Q1', 'Q2', 'Q3', 'Q4'] as KPIQuarterId[]).map((q) => {
                  const isSelected = mobileQuarter === q;
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setMobileQuarter(q)}
                      aria-pressed={isSelected}
                      className={cn(
                        'py-2 px-2 rounded-lg text-center transition-colors cursor-pointer border',
                        isSelected
                          ? 'bg-[#D9232E] border-[#D9232E] text-white'
                          : 'bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-slate-100'
                      )}
                    >
                      <div className="text-xs font-bold leading-tight">{q}</div>
                      <div
                        className={cn(
                          'text-[10px] leading-tight mt-0.5',
                          isSelected ? 'text-white/85' : 'text-slate-500'
                        )}
                      >
                        {QUARTER_LABELS[q]}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {mobileMode === 'month' && activeMobileMonthData && (
            <section className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Total Final Score · YTD s.d. {mobileMonth}
                  </p>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className={cn('text-2xl font-bold tracking-tight', mobileMonthTone.text)}>
                      {activeMobileMonthData.hasAnyData
                        ? activeMobileMonthData.totalScore.toFixed(2)
                        : '—'}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      · {mobileMonthTone.label}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  Goals {activeMobileMonthData.goalsScore.toFixed(2)} / 80
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={cn('h-full rounded-full transition-all duration-300', mobileMonthTone.bar)}
                  style={{
                    width: `${Math.min(100, Math.max(0, activeMobileMonthData.totalScore))}%`,
                  }}
                />
              </div>
            </section>
          )}

          {IMP_GROUPS.map((group) => (
            <section
              key={group.id}
              className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
            >
              <div
                className={cn(
                  'px-4 py-2.5 border-b border-slate-200/75 flex items-center justify-between gap-2',
                  group.section === 'behavior'
                    ? 'bg-[#FFFBEB] text-[#92400E]'
                    : 'bg-[#FAFAFC] text-slate-800'
                )}
              >
                <h3 className="text-xs font-bold">
                  {group.title} ({group.weightLabel})
                </h3>
                <span className="text-[11px] font-medium opacity-75 shrink-0">
                  {group.section === 'behavior' ? 'Behavior 20%' : 'Goals 80%'}
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {group.items.map((item) => {
                  if (mobileMode === 'month') {
                    const cell = activeMobileMonthData.metrics[item.key];
                    return (
                      <div
                        key={item.key}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800 leading-snug">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            Bobot {item.mobileWeight || item.weight} · Actual:{' '}
                            {formatImpPct(cell.actualPct)}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-sm font-bold text-slate-900 leading-tight">
                            {formatImpVal(cell.value)}
                          </div>
                          <div className={cn('text-[11px] mt-0.5', getAchColorClass(cell))}>
                            {formatImpPct(cell.achPct)}
                          </div>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={item.key} className="px-4 py-3 space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">{item.label}</span>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {item.mobileWeight || item.weight}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                        {mobileQuarterMonths.map((month) => {
                          const cell = dataByMonth[month].metrics[item.key];
                          return (
                            <div
                              key={month}
                              className="rounded-lg bg-slate-50/90 border border-slate-100 px-2 py-1.5 text-center"
                            >
                              <div className="text-[10px] font-medium text-slate-400">{month}</div>
                              <div className="text-xs font-bold text-slate-800 mt-0.5">
                                {formatImpVal(cell.value)}
                              </div>
                              <div className={cn('text-[10px]', getAchColorClass(cell))}>
                                {formatImpPct(cell.achPct)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>

      {/* DESKTOP MATRIX TABLE (md+) */}
      <div className="hidden md:flex flex-1 p-4 lg:p-5 pt-3 overflow-hidden flex-col min-h-0">
        <div className="bg-white border border-slate-200/80 rounded-xl flex flex-col flex-1 min-h-0 overflow-hidden">
          <div
            ref={tableScrollRef}
            onScroll={updateScrollShadow}
            data-testid="imp-kpi-desktop-table-scroll"
            className="flex-1 overflow-x-auto overflow-y-auto"
          >
            <table className="w-full text-xs text-left whitespace-nowrap min-w-max border-collapse tabular-nums">
              <thead className="bg-[#FAFAFC] text-slate-600 font-medium sticky top-0 z-10 shadow-[0_1px_0_0_#e2e8f0]">
                <tr>
                  <th
                    rowSpan={2}
                    className={cn(
                      'px-4 py-2.5 border-r border-b border-slate-200/80 sticky left-0 z-20 bg-[#FAFAFC] min-w-[290px] text-[11px] font-semibold text-slate-500 transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Performance Parameter (IMP PPRI)
                  </th>
                  <th
                    rowSpan={2}
                    className="px-3 py-2.5 border-r border-b border-slate-200/80 text-center text-[11px] font-semibold text-slate-500"
                  >
                    Weight
                  </th>
                  {visibleMonths.map((month) => (
                    <th
                      key={month}
                      colSpan={3}
                      className={cn(
                        'px-4 py-2 border-r border-b border-slate-200/80 text-center text-xs font-semibold',
                        month === currentMonthName
                          ? 'bg-[#FEF2F2] text-[#B91C26]'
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
                      <th className="px-3 py-1.5 border-r border-b border-slate-200/80 text-center bg-slate-50/70 text-[10px] font-medium text-slate-500">
                        Actual
                      </th>
                      <th className="px-3 py-1.5 border-r border-b border-slate-200/80 text-center bg-slate-50/70 text-[10px] font-medium text-slate-500">
                        % Ach
                      </th>
                      <th className="px-3 py-1.5 border-r border-b border-slate-200/80 text-center bg-slate-50/70 text-[10px] font-medium text-slate-500">
                        Value
                      </th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {/* Goals Header */}
                <tr className="bg-[#FEF2F2]/70">
                  <td
                    className={cn(
                      'px-4 py-2 font-semibold text-[#991B1B] border-r border-slate-200/70 sticky left-0 z-10 bg-[#FFF5F5] min-w-[290px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Goals (80%) — Business Result &amp; PPRI System
                  </td>
                  <td className="bg-[#FEF2F2]/40 text-center font-semibold text-[#991B1B]">100%</td>
                  <td colSpan={visibleMonths.length * 3} className="bg-[#FEF2F2]/40" />
                </tr>

                {IMP_GROUPS.filter((g) => g.section === 'goals').map((group) => (
                  <React.Fragment key={group.id}>
                    <tr className="bg-slate-50/80">
                      <td
                        className={cn(
                          'px-4 py-1.5 font-semibold text-slate-700 pl-6 border-r border-slate-200/70 sticky left-0 z-10 bg-slate-50 min-w-[290px] transition-shadow duration-150',
                          stickyShadowClass
                        )}
                      >
                        {group.title}
                      </td>
                      <td className="px-3 py-1.5 text-center font-semibold text-slate-500 bg-slate-50/80">
                        {group.weightLabel}
                      </td>
                      <td colSpan={visibleMonths.length * 3} className="bg-slate-50/80" />
                    </tr>
                    {group.items.map((item) => (
                      <tr key={item.key} className="hover:bg-slate-50/60 transition-colors">
                        <td
                          className={cn(
                            'px-4 py-2.5 border-r border-slate-200/70 sticky left-0 z-10 bg-white text-slate-700 min-w-[290px] transition-shadow duration-150',
                            item.indented ? 'pl-12' : 'pl-9',
                            stickyShadowClass
                          )}
                        >
                          {item.label}
                        </td>
                        <td className="px-3 py-2.5 text-center border-r border-slate-100 text-slate-500 font-medium">
                          {item.weight}
                        </td>
                        {visibleMonths.map((month) => {
                          const cell = dataByMonth[month].metrics[item.key];
                          return (
                            <React.Fragment key={month}>
                              <td className="px-3 py-2.5 text-center border-r border-slate-100 text-slate-600">
                                {formatImpPct(cell.actualPct)}
                              </td>
                              <td
                                className={cn(
                                  'px-3 py-2.5 text-center border-r border-slate-100',
                                  getAchColorClass(cell)
                                )}
                              >
                                {formatImpPct(cell.achPct)}
                              </td>
                              <td className="px-3 py-2.5 text-center border-r border-slate-100 font-semibold text-slate-800">
                                {formatImpVal(cell.value)}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}

                {/* Subtotal Goals Row */}
                <tr className="bg-slate-100/80 font-semibold">
                  <td
                    className={cn(
                      'px-4 py-2.5 border-r border-slate-200/80 sticky left-0 z-10 bg-slate-100 text-right text-[11px] uppercase tracking-wider text-slate-700 min-w-[290px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Subtotal Goals (Maks. 80.00)
                  </td>
                  <td className="px-3 py-2.5 text-center border-r border-slate-200/80 text-slate-700">
                    80%
                  </td>
                  {visibleMonths.map((month) => {
                    const row = dataByMonth[month];
                    return (
                      <React.Fragment key={month}>
                        <td colSpan={2} className="px-3 py-2.5 border-r border-slate-200/60" />
                        <td className="px-3 py-2.5 text-center border-r border-slate-200/80 font-bold text-slate-900">
                          {row.hasAnyGoalsData ? row.goalsScore.toFixed(2) : '—'}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>

                {/* Category 2: Behavior */}
                <tr className="bg-[#FFFBEB]">
                  <td
                    className={cn(
                      'px-4 py-2 font-semibold text-[#92400E] border-r border-slate-200/70 sticky left-0 z-10 bg-[#FFFBEB] min-w-[290px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Behavior Review (20%)
                  </td>
                  <td className="bg-[#FFFBEB]/60 text-center font-semibold text-[#92400E]">20%</td>
                  <td colSpan={visibleMonths.length * 3} className="bg-[#FFFBEB]/60" />
                </tr>
                {IMP_GROUPS.find((g) => g.section === 'behavior')!.items.map((item) => (
                  <tr key={item.key} className="hover:bg-slate-50/60 transition-colors">
                    <td
                      className={cn(
                        'px-4 py-2.5 pl-6 border-r border-slate-200/70 sticky left-0 z-10 bg-white text-slate-700 min-w-[290px] transition-shadow duration-150',
                        stickyShadowClass
                      )}
                    >
                      {item.label}
                    </td>
                    <td className="px-3 py-2.5 text-center border-r border-slate-100 font-medium text-slate-500">
                      {item.weight}
                    </td>
                    {visibleMonths.map((month) => {
                      const cell = dataByMonth[month].metrics[item.key];
                      return (
                        <React.Fragment key={month}>
                          <td className="px-3 py-2.5 text-center border-r border-slate-100 text-slate-600">
                            {formatImpPct(cell.actualPct)}
                          </td>
                          <td
                            className={cn(
                              'px-3 py-2.5 text-center border-r border-slate-100',
                              getAchColorClass(cell)
                            )}
                          >
                            {formatImpPct(cell.achPct)}
                          </td>
                          <td className="px-3 py-2.5 text-center border-r border-slate-100 font-semibold text-slate-800">
                            {formatImpVal(cell.value)}
                          </td>
                        </React.Fragment>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#F8F6F4] text-slate-900 font-semibold sticky bottom-0 z-20 shadow-[0_-1px_0_0_#cbd5e1]">
                <tr>
                  <td
                    className={cn(
                      'px-4 py-3 border-r border-slate-200/90 sticky left-0 bg-[#F8F6F4] text-right text-[11px] font-semibold uppercase tracking-wider text-slate-600 min-w-[290px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Total Final Score (Goals + Behavior)
                  </td>
                  <td className="px-3 py-3 text-center border-r border-slate-200/90 text-slate-700">
                    100%
                  </td>
                  {visibleMonths.map((month) => {
                    const row = dataByMonth[month];
                    const score = row.totalScore;
                    const scoreColor = !row.hasAnyData
                      ? 'text-slate-400'
                      : score >= 75
                      ? 'text-emerald-700'
                      : score >= 60
                      ? 'text-amber-700'
                      : 'text-[#B91C26]';
                    return (
                      <React.Fragment key={month}>
                        <td
                          colSpan={2}
                          className="px-3 py-3 text-right border-r border-slate-200/80 text-[11px] text-slate-400 font-medium"
                        >
                          Total
                        </td>
                        <td
                          data-testid={`imp-kpi-total-${month}`}
                          className={cn(
                            'px-3 py-3 text-center border-r border-slate-200/90 text-[13px] font-bold',
                            scoreColor
                          )}
                        >
                          {row.hasAnyData ? score.toFixed(2) : '—'}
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
};
