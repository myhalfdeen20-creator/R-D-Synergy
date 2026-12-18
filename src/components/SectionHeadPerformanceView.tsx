import React, { useMemo, useRef, useState, useCallback, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { EmployeeSupportData, Project, UserAccount } from '../types';
import { cn, MONTHS } from '../utils';
import {
  SECTION_HEAD_INDICATOR_SPECS,
  SectionHeadMetricKey,
  SectionHeadMonthlyKPI,
  buildSectionHeadMonthlyKPI,
} from '../sectionHeadKpi';
import {
  KPIPeriodRange,
  KPIQuarterId,
  KPI_PERIOD_MONTHS,
  KPI_QUARTER_MONTHS,
  getQuarterForMonthIndex,
} from '../utils/kpiViewHelpers';

interface SectionHeadPerformanceViewProps {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  sectionHeadUser: UserAccount;
  teamUsers: UserAccount[];
  selectedYear: string;
  periodRange: KPIPeriodRange;
}

const QUARTER_LABELS: Record<KPIQuarterId, string> = {
  Q1: 'Jan–Mar',
  Q2: 'Apr–Jun',
  Q3: 'Jul–Sep',
  Q4: 'Okt–Des',
};

interface SHGroup {
  id: string;
  section: 'goals' | 'behavior';
  title: string;
  weightLabel: string;
  items: {
    key: SectionHeadMetricKey;
    label: string;
    weight: string;
    target: string;
  }[];
}

const SH_GROUPS: SHGroup[] = [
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
      target: `${s.targetPct}%`,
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
      target: `${s.targetPct}%`,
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
      target: `${s.targetPct}%`,
    })),
  },
  {
    id: 'sh-behavior',
    section: 'behavior',
    title: 'Behavior Review',
    weightLabel: '20%',
    items: [
      { key: 'resp', label: 'Responsiveness', weight: '20% (of 20%)', target: '100%' },
      { key: 'pos', label: 'Positivity', weight: '20% (of 20%)', target: '100%' },
      { key: 'exc', label: 'Excellence', weight: '20% (of 20%)', target: '100%' },
      { key: 'compas', label: 'Compassion', weight: '20% (of 20%)', target: '100%' },
      { key: 'team', label: 'Teamwork', weight: '20% (of 20%)', target: '100%' },
    ],
  },
];

function getAchColorClass(rawAch: string): string {
  const num = parseFloat(String(rawAch).replace(/[^0-9.-]/g, ''));
  if (Number.isNaN(num) || num <= 0) return 'text-slate-400 font-normal';
  if (num >= 80) return 'text-emerald-700 font-semibold';
  if (num >= 50) return 'text-amber-700 font-semibold';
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
    return { text: 'text-[#B91C26]', bar: 'bg-[#D9232E]', label: 'Perlu Perbaikan' };
  }
  return { text: 'text-slate-400', bar: 'bg-slate-200', label: 'Belum Ada Data' };
}

export const SectionHeadPerformanceView: React.FC<SectionHeadPerformanceViewProps> = ({
  projects,
  manualKPIs,
  sectionHeadUser,
  teamUsers,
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
  const [inspectedMonth, setInspectedMonth] = useState<string | null>(null);

  const tableScrollRef = useRef<HTMLDivElement>(null);
  const [isScrolledX, setIsScrolledX] = useState(false);

  const visibleMonths = KPI_PERIOD_MONTHS[periodRange];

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

  const updateScrollShadow = useCallback(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    setIsScrolledX(el.scrollLeft > 2);
  }, []);

  useEffect(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    updateScrollShadow();
    window.addEventListener('resize', updateScrollShadow);
    return () => window.removeEventListener('resize', updateScrollShadow);
  }, [periodRange, sectionHeadUser.id, updateScrollShadow]);

  const stickyShadowClass = isScrolledX
    ? 'shadow-[6px_0_12px_-4px_rgba(15,23,42,0.14)]'
    : '';

  const mobileMonthIndex = Math.max(0, MONTHS.indexOf(mobileMonth));
  const activeMobileMonthData = dataByMonth[mobileMonth] || dataByMonth[MONTHS[0]];
  const mobileQuarterMonths = KPI_QUARTER_MONTHS[mobileQuarter];
  const mobileMonthTone = getScoreTone(activeMobileMonthData.totalScoreNum);

  const inspectedRow = inspectedMonth ? dataByMonth[inspectedMonth] : null;

  const handleStepMobileMonth = (delta: number) => {
    const nextIdx = (mobileMonthIndex + delta + MONTHS.length) % MONTHS.length;
    setMobileMonth(MONTHS[nextIdx]);
  };

  return (
    <div
      data-testid="sh-performance-kpi-view"
      className="flex-1 overflow-hidden flex flex-col min-h-0 w-full"
    >
      {/* Compact Section Head Context Strip */}
      <div className="bg-[#FAFAFC] border-b border-slate-200/80 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600">
          <Users className="w-3.5 h-3.5 text-[#D9232E] shrink-0" />
          <span className="font-semibold text-slate-900">{sectionHeadUser.fullName}</span>
          {sectionHeadUser.nik && (
            <>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-[11px] tabular-nums">NIK {sectionHeadUser.nik}</span>
            </>
          )}
          <span className="text-slate-300">·</span>
          <span>
            Section <strong className="font-semibold text-slate-800">{sectionHeadUser.section}</strong>
          </span>
          <span className="text-slate-300 hidden sm:inline">·</span>
          <span className="hidden sm:inline text-slate-500">
            Format Section Head (12 Indikator Goals 80% + Behavior 20%) · Reset Semester di Juli
          </span>
        </div>
        <span className="text-[11px] text-slate-500 tabular-nums">
          Agregasi Tim Cloudflare D1 (
          {dataByMonth[MONTHS[0]]?.detail.headcountWeight.toFixed(1) || '2.5'} HC · Std{' '}
          {dataByMonth[MONTHS[0]]?.detail.stdProductivity.toFixed(1) || '2.4'})
        </span>
      </div>

      {/* MOBILE CARD VIEW (< md) */}
      <div
        data-testid="kpi-mobile-cards"
        className="block md:hidden flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5"
      >
        <div className="space-y-3.5 pb-4">
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Mode tampilan KPI Section Head mobile"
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
                {activeMobileMonthData.semester} · {selectedYear}
              </span>
            </div>

            {mobileMode === 'month' ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStepMobileMonth(-1)}
                  aria-label="Bulan sebelumnya"
                  className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="overflow-x-auto flex items-center gap-1 py-0.5 flex-1">
                  {MONTHS.map((month) => {
                    const isSelected = mobileMonth === month;
                    return (
                      <button
                        key={month}
                        type="button"
                        onClick={() => setMobileMonth(month)}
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
                  className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-1.5">
                {(['Q1', 'Q2', 'Q3', 'Q4'] as KPIQuarterId[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setMobileQuarter(q)}
                    className={cn(
                      'py-2 px-2 rounded-lg text-center border cursor-pointer',
                      mobileQuarter === q
                        ? 'bg-[#D9232E] border-[#D9232E] text-white'
                        : 'bg-slate-50 border-slate-200/80 text-slate-700'
                    )}
                  >
                    <div className="text-xs font-bold">{q}</div>
                    <div className="text-[10px] opacity-80">{QUARTER_LABELS[q]}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {mobileMode === 'month' ? (
            <section className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Total Final Score · {activeMobileMonthData.semester} s.d. {mobileMonth}
                  </p>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className={cn('text-2xl font-bold tracking-tight', mobileMonthTone.text)}>
                      {activeMobileMonthData.totalScore}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      · {mobileMonthTone.label}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {activeMobileMonthData.detail.closedProjectsCount} proyek tim
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={cn('h-full rounded-full', mobileMonthTone.bar)}
                  style={{
                    width: `${Math.min(100, Math.max(0, activeMobileMonthData.totalScoreNum))}%`,
                  }}
                />
              </div>
            </section>
          ) : (
            <section className="bg-white border border-slate-200/80 rounded-xl p-3.5 space-y-2">
              <p className="text-xs font-semibold text-slate-800">
                Total Final Score · {mobileQuarter} ({QUARTER_LABELS[mobileQuarter]})
              </p>
              <div className="grid grid-cols-3 gap-2 tabular-nums">
                {mobileQuarterMonths.map((month) => {
                  const row = dataByMonth[month];
                  const tone = getScoreTone(row.totalScoreNum);
                  return (
                    <div
                      key={month}
                      className="rounded-lg border border-slate-200/75 bg-slate-50/70 p-2.5 text-center"
                    >
                      <div className="text-[11px] font-semibold text-slate-600">{month}</div>
                      <div className={cn('text-base font-bold mt-0.5', tone.text)}>
                        {row.totalScore}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {SH_GROUPS.map((group) => (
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
                <span className="text-[11px] font-medium opacity-75">
                  {group.section === 'behavior' ? 'Behavior 20%' : 'Goals 80%'}
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {group.items.map((item) => {
                  if (mobileMode === 'month') {
                    const metric = activeMobileMonthData.metrics[item.key];
                    return (
                      <div
                        key={item.key}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800">{item.label}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            Bobot {item.weight} · Target {item.target} · Actual: {metric.act}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-sm font-bold text-slate-900">{metric.val}</div>
                          <div className={cn('text-[11px]', getAchColorClass(metric.ach))}>
                            {metric.ach}
                          </div>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={item.key} className="px-4 py-3 space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">{item.label}</span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {item.weight}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                        {mobileQuarterMonths.map((month) => {
                          const metric = dataByMonth[month].metrics[item.key];
                          return (
                            <div
                              key={month}
                              className="rounded-lg bg-slate-50/90 border border-slate-100 px-2 py-1.5 text-center"
                            >
                              <div className="text-[10px] font-medium text-slate-400">{month}</div>
                              <div className="text-xs font-bold text-slate-800">{metric.val}</div>
                              <div className={cn('text-[10px]', getAchColorClass(metric.ach))}>
                                {metric.ach}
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
      <div className="hidden md:flex flex-1 p-4 lg:p-5 overflow-hidden flex-col min-h-0 gap-3">
        {inspectedRow && inspectedMonth && (
          <div
            data-testid="sh-month-inspector"
            className="bg-white border border-slate-200/80 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
              <span className="font-semibold text-slate-900">
                Rincian Tim {sectionHeadUser.section} · {inspectedMonth} {selectedYear} (
                {inspectedRow.semester})
              </span>
              <span className="text-slate-600">
                Proyek Selesai:{' '}
                <strong className="text-slate-900">{inspectedRow.detail.closedProjectsCount}</strong>
              </span>
              <span className="text-slate-600">
                Produktivitas:{' '}
                <strong className="text-slate-900">
                  {inspectedRow.detail.actualProductivity.toFixed(2)} /{' '}
                  {inspectedRow.detail.stdProductivity.toFixed(1)}
                </strong>
              </span>
              <span className="text-slate-600">
                Kaizen Tim:{' '}
                <strong className="text-slate-900">{inspectedRow.detail.teamKaizens.length}</strong>
              </span>
              <span className="text-slate-600">
                SLA Tim:{' '}
                <strong className="text-slate-900">{inspectedRow.detail.teamSlas.length}</strong>
              </span>
              <span className="text-slate-600">
                Total Skor: <strong className="text-[#B91C26]">{inspectedRow.totalScore}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setInspectedMonth(null)}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        <div className="bg-white border border-slate-200/80 rounded-xl flex flex-col flex-1 min-h-0 overflow-hidden">
          <div
            ref={tableScrollRef}
            onScroll={updateScrollShadow}
            data-testid="kpi-desktop-table-scroll"
            className="flex-1 overflow-x-auto overflow-y-auto"
          >
            <table className="w-full text-xs text-left whitespace-nowrap min-w-max border-collapse tabular-nums">
              <thead className="bg-[#FAFAFC] text-slate-600 font-medium sticky top-0 z-10 shadow-[0_1px_0_0_#e2e8f0]">
                <tr>
                  <th
                    rowSpan={2}
                    data-testid="kpi-sticky-col-header"
                    data-scrolled={isScrolledX ? 'true' : 'false'}
                    className={cn(
                      'px-4 py-2.5 border-r border-b border-slate-200/80 sticky left-0 z-20 bg-[#FAFAFC] min-w-[270px] text-[11px] font-semibold text-slate-500 transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Performance Parameter (Section Head)
                  </th>
                  <th
                    rowSpan={2}
                    className="px-3 py-2.5 border-r border-b border-slate-200/80 text-center text-[11px] font-semibold text-slate-500"
                  >
                    Weight
                  </th>
                  <th
                    rowSpan={2}
                    className="px-2.5 py-2.5 border-r border-b border-slate-200/80 text-center text-[11px] font-semibold text-slate-500"
                  >
                    Target
                  </th>
                  {visibleMonths.map((month) => {
                    const isSemester2Start = month === 'Jul' && visibleMonths.includes('Jun');
                    const isSelected = inspectedMonth === month;
                    return (
                      <th
                        key={month}
                        colSpan={3}
                        className={cn(
                          'px-3 py-2 border-r border-b border-slate-200/80 text-center text-xs font-semibold',
                          isSemester2Start && 'border-l-2 border-l-[#D9232E]/50',
                          isSelected
                            ? 'bg-[#FEF2F2] text-[#B91C26]'
                            : month === currentMonthName
                            ? 'bg-[#FEF2F2]/60 text-[#B91C26]'
                            : 'text-slate-700'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setInspectedMonth((prev) => (prev === month ? null : month))
                          }
                          title={`Klik untuk melihat rincian sumber tim bulan ${month}`}
                          className="inline-flex items-center gap-1.5 hover:underline cursor-pointer"
                        >
                          <span>{month}</span>
                          {isSemester2Start && (
                            <span className="text-[10px] font-medium text-[#B91C26]">(Reset H2)</span>
                          )}
                        </button>
                      </th>
                    );
                  })}
                </tr>
                <tr>
                  {visibleMonths.map((month) => {
                    const isSemester2Start = month === 'Jul' && visibleMonths.includes('Jun');
                    return (
                      <React.Fragment key={month}>
                        <th
                          className={cn(
                            'px-2.5 py-1.5 border-r border-b border-slate-200/80 text-center bg-slate-50/70 text-[10px] font-medium text-slate-500',
                            isSemester2Start && 'border-l-2 border-l-[#D9232E]/50'
                          )}
                        >
                          Actual
                        </th>
                        <th className="px-2.5 py-1.5 border-r border-b border-slate-200/80 text-center bg-slate-50/70 text-[10px] font-medium text-slate-500">
                          % Ach
                        </th>
                        <th className="px-2.5 py-1.5 border-r border-b border-slate-200/80 text-center bg-slate-50/70 text-[10px] font-medium text-slate-500">
                          Value
                        </th>
                      </React.Fragment>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                <tr className="bg-[#FEF2F2]/70">
                  <td
                    className={cn(
                      'px-4 py-2 font-semibold text-[#991B1B] border-r border-slate-200/70 sticky left-0 z-10 bg-[#FFF5F5] min-w-[270px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Goals (80%) · 12 Indikator Section Head
                  </td>
                  <td className="bg-[#FEF2F2]/40" />
                  <td className="bg-[#FEF2F2]/40" />
                  <td colSpan={visibleMonths.length * 3} className="bg-[#FEF2F2]/40" />
                </tr>

                {SH_GROUPS.filter((g) => g.section === 'goals').map((group) => (
                  <React.Fragment key={group.id}>
                    <tr className="bg-slate-50/80">
                      <td
                        className={cn(
                          'px-4 py-1.5 font-semibold text-slate-700 pl-6 border-r border-slate-200/70 sticky left-0 z-10 bg-slate-50 min-w-[270px] transition-shadow duration-150',
                          stickyShadowClass
                        )}
                      >
                        {group.title} ({group.weightLabel})
                      </td>
                      <td className="bg-slate-50/80" />
                      <td className="bg-slate-50/80" />
                      <td colSpan={visibleMonths.length * 3} className="bg-slate-50/80" />
                    </tr>

                    {group.items.map((item) => (
                      <tr key={item.key} className="hover:bg-slate-50/60 transition-colors">
                        <td
                          className={cn(
                            'px-4 py-2.5 pl-9 border-r border-slate-200/70 sticky left-0 z-10 bg-white text-slate-700 min-w-[270px] transition-shadow duration-150',
                            stickyShadowClass
                          )}
                        >
                          {item.label}
                        </td>
                        <td className="px-3 py-2.5 text-center border-r border-slate-100 text-slate-500 font-medium">
                          {item.weight}
                        </td>
                        <td className="px-2.5 py-2.5 text-center border-r border-slate-100 text-slate-500">
                          {item.target}
                        </td>
                        {visibleMonths.map((month) => {
                          const isSemester2Start = month === 'Jul' && visibleMonths.includes('Jun');
                          const metric = dataByMonth[month].metrics[item.key];
                          return (
                            <React.Fragment key={month}>
                              <td
                                className={cn(
                                  'px-2.5 py-2.5 text-right border-r border-slate-100 text-slate-600',
                                  isSemester2Start && 'border-l-2 border-l-[#D9232E]/40'
                                )}
                              >
                                {metric.act}
                              </td>
                              <td
                                className={cn(
                                  'px-2.5 py-2.5 text-right border-r border-slate-100',
                                  getAchColorClass(metric.ach)
                                )}
                              >
                                {metric.ach}
                              </td>
                              <td className="px-2.5 py-2.5 text-right border-r border-slate-100 font-semibold text-slate-800">
                                {metric.val}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}

                {/* Behavior Review (20%) */}
                <tr className="bg-[#FFFBEB]">
                  <td
                    className={cn(
                      'px-4 py-2 font-semibold text-[#92400E] border-r border-slate-200/70 sticky left-0 z-10 bg-[#FFFBEB] min-w-[270px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Behavior Review (20%)
                  </td>
                  <td className="bg-[#FFFBEB]/60" />
                  <td className="bg-[#FFFBEB]/60" />
                  <td colSpan={visibleMonths.length * 3} className="bg-[#FFFBEB]/60" />
                </tr>

                {SH_GROUPS.find((g) => g.section === 'behavior')!.items.map((item) => (
                  <tr key={item.key} className="hover:bg-slate-50/60 transition-colors">
                    <td
                      className={cn(
                        'px-4 py-2.5 pl-6 border-r border-slate-200/70 sticky left-0 z-10 bg-white text-slate-700 min-w-[270px] transition-shadow duration-150',
                        stickyShadowClass
                      )}
                    >
                      {item.label}
                    </td>
                    <td className="px-3 py-2.5 text-center border-r border-slate-100 font-medium text-slate-500">
                      {item.weight}
                    </td>
                    <td className="px-2.5 py-2.5 text-center border-r border-slate-100 text-slate-500">
                      {item.target}
                    </td>
                    {visibleMonths.map((month) => {
                      const isSemester2Start = month === 'Jul' && visibleMonths.includes('Jun');
                      const metric = dataByMonth[month].metrics[item.key];
                      return (
                        <React.Fragment key={month}>
                          <td
                            className={cn(
                              'px-2.5 py-2.5 text-right border-r border-slate-100 text-slate-600',
                              isSemester2Start && 'border-l-2 border-l-[#D9232E]/40'
                            )}
                          >
                            {metric.act}
                          </td>
                          <td
                            className={cn(
                              'px-2.5 py-2.5 text-right border-r border-slate-100',
                              getAchColorClass(metric.ach)
                            )}
                          >
                            {metric.ach}
                          </td>
                          <td className="px-2.5 py-2.5 text-right border-r border-slate-100 font-semibold text-slate-800">
                            {metric.val}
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
                      'px-4 py-3 border-r border-slate-200/90 sticky left-0 bg-[#F8F6F4] text-right text-[11px] font-semibold uppercase tracking-wider text-slate-600 min-w-[270px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Total Final Score
                  </td>
                  <td className="px-3 py-3 text-center border-r border-slate-200/90 text-slate-700">
                    100%
                  </td>
                  <td className="px-2.5 py-3 text-center border-r border-slate-200/90 text-slate-400">
                    —
                  </td>
                  {visibleMonths.map((month) => {
                    const isSemester2Start = month === 'Jul' && visibleMonths.includes('Jun');
                    const score = dataByMonth[month].totalScoreNum;
                    const scoreColor =
                      score >= 75
                        ? 'text-emerald-700'
                        : score >= 60
                        ? 'text-amber-700'
                        : score > 0
                        ? 'text-[#B91C26]'
                        : 'text-slate-400';
                    return (
                      <React.Fragment key={month}>
                        <td
                          colSpan={2}
                          className={cn(
                            'px-2.5 py-3 text-right border-r border-slate-200/80 text-[11px] text-slate-400 font-medium',
                            isSemester2Start && 'border-l-2 border-l-[#D9232E]/50'
                          )}
                        >
                          {dataByMonth[month].semester}
                        </td>
                        <td
                          className={cn(
                            'px-2.5 py-3 text-right border-r border-slate-200/90 text-[13px] font-bold',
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
};
