import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, FolderOpen, X } from 'lucide-react';
import { MONTHS, cn, getWibDateParts } from '../utils';
import {
  KPIPeriodRange,
  KPIQuarterId,
  KPI_PERIOD_MONTHS,
  KPI_QUARTER_MONTHS,
  getQuarterForMonthIndex,
} from '../utils/kpiViewHelpers';
import { KpiDetailBadgeTone, KpiIndicatorDetailPayload } from '../utils/kpiDetailRows';

export interface KpiMatrixCell {
  actual: string;
  ach: string;
  value: string;
  achNum: number | null;
}

export interface KpiMatrixIndicatorItem {
  key: string;
  label: string;
  weight: string;
  mobileWeight?: string;
  indented?: boolean;
}

export interface KpiMatrixGroup {
  id: string;
  section: 'goals' | 'behavior';
  title: string;
  weightLabel: string;
  items: KpiMatrixIndicatorItem[];
}

export interface KpiMatrixMonthSummary {
  totalLabel: string;
  totalNum: number;
  hasAnyData: boolean;
}

export interface KpiMatrixViewProps {
  groups: KpiMatrixGroup[];
  periodRange: KPIPeriodRange;
  selectedYear: string;
  employeeDisplayName: string;
  getCell: (month: string, indicatorKey: string) => KpiMatrixCell;
  getMonthSummary: (month: string) => KpiMatrixMonthSummary;
  onBuildIndicatorDetail: (item: KpiMatrixIndicatorItem) => KpiIndicatorDetailPayload;
  viewTestId?: string;
  totalTestIdPrefix?: string;
  periodNoteText?: string;
}

const QUARTER_LABELS: Record<KPIQuarterId, string> = {
  Q1: 'Jan–Mar',
  Q2: 'Apr–Jun',
  Q3: 'Jul–Sep',
  Q4: 'Okt–Des',
};

function getAchColorClass(achNum: number | null): string {
  if (achNum === null || Number.isNaN(achNum) || achNum <= 0) {
    return 'text-slate-400 font-normal';
  }
  if (achNum >= 80) return 'text-emerald-700 font-semibold';
  if (achNum >= 50) return 'text-amber-700 font-semibold';
  return 'text-rose-600 font-semibold';
}

function getScoreTone(summary: KpiMatrixMonthSummary): {
  text: string;
  bar: string;
  label: string;
} {
  if (!summary.hasAnyData || summary.totalNum <= 0) {
    return { text: 'text-slate-400', bar: 'bg-slate-200', label: 'Belum Ada Data' };
  }
  if (summary.totalNum >= 80) {
    return { text: 'text-emerald-700', bar: 'bg-emerald-500', label: 'Memenuhi Target' };
  }
  if (summary.totalNum >= 60) {
    return { text: 'text-amber-700', bar: 'bg-[#FDB913]', label: 'Cukup' };
  }
  return { text: 'text-[#B91C26]', bar: 'bg-[#D9232E]', label: 'Perlu Perbaikan' };
}

function getBadgeToneClasses(tone: KpiDetailBadgeTone): string {
  switch (tone) {
    case 'success':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
    case 'warning':
      return 'bg-amber-50 text-amber-700 border-amber-200/80';
    case 'danger':
      return 'bg-rose-50 text-rose-700 border-rose-200/80';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200/80';
  }
}

export const KpiMatrixView: React.FC<KpiMatrixViewProps> = ({
  groups,
  periodRange,
  selectedYear,
  employeeDisplayName,
  getCell,
  getMonthSummary,
  onBuildIndicatorDetail,
  viewTestId,
  totalTestIdPrefix,
  periodNoteText,
}) => {
  const currentMonthIdx = getWibDateParts().monthIndex;
  const currentMonthName = MONTHS[currentMonthIdx] || 'Jan';

  const [mobileMode, setMobileMode] = useState<'month' | 'quarter'>('month');
  const [mobileMonth, setMobileMonth] = useState<string>(currentMonthName);
  const [mobileQuarter, setMobileQuarter] = useState<KPIQuarterId>(() =>
    getQuarterForMonthIndex(currentMonthIdx)
  );
  const [selectedDetailItem, setSelectedDetailItem] = useState<KpiMatrixIndicatorItem | null>(null);
  const [detailMonthFilter, setDetailMonthFilter] = useState<string>('ALL');

  const tableScrollRef = useRef<HTMLDivElement>(null);
  const [isScrolledX, setIsScrolledX] = useState(false);

  const visibleMonths = KPI_PERIOD_MONTHS[periodRange];

  const updateScrollShadow = useCallback(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    setIsScrolledX(el.scrollLeft > 2);
  }, []);

  useEffect(() => {
    updateScrollShadow();
    window.addEventListener('resize', updateScrollShadow);
    return () => window.removeEventListener('resize', updateScrollShadow);
  }, [periodRange, employeeDisplayName, updateScrollShadow]);

  useEffect(() => {
    if (!selectedDetailItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedDetailItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDetailItem]);

  const stickyShadowClass = isScrolledX
    ? 'shadow-[6px_0_12px_-4px_rgba(15,23,42,0.14)]'
    : '';

  const goalGroups = useMemo(() => groups.filter((g) => g.section === 'goals'), [groups]);
  const behaviorGroup = useMemo(() => groups.find((g) => g.section === 'behavior'), [groups]);

  const mobileMonthIndex = Math.max(0, MONTHS.indexOf(mobileMonth));
  const activeMobileSummary = getMonthSummary(mobileMonth);
  const mobileQuarterMonths = KPI_QUARTER_MONTHS[mobileQuarter];
  const mobileMonthTone = getScoreTone(activeMobileSummary);

  const handleStepMobileMonth = (delta: number) => {
    const nextIdx = (mobileMonthIndex + delta + MONTHS.length) % MONTHS.length;
    setMobileMonth(MONTHS[nextIdx]);
  };

  const handleOpenIndicatorDetail = (item: KpiMatrixIndicatorItem, preferredMonth?: string) => {
    setSelectedDetailItem(item);
    setDetailMonthFilter(preferredMonth || 'ALL');
  };

  const detailPayload = useMemo(
    () => (selectedDetailItem ? onBuildIndicatorDetail(selectedDetailItem) : null),
    [selectedDetailItem, onBuildIndicatorDetail]
  );

  const detailMonthCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (!detailPayload) return counts;
    detailPayload.rows.forEach((r) => {
      counts[r.monthKey] = (counts[r.monthKey] || 0) + 1;
    });
    return counts;
  }, [detailPayload]);

  const filteredDetailRows = useMemo(() => {
    if (!detailPayload) return [];
    if (detailMonthFilter === 'ALL') return detailPayload.rows;
    return detailPayload.rows.filter((r) => r.monthKey === detailMonthFilter);
  }, [detailPayload, detailMonthFilter]);

  return (
    <div
      data-testid={viewTestId}
      className="flex-1 overflow-hidden flex flex-col min-h-0 w-full bg-[#F8F9FB]"
    >
      {/* MOBILE CARD EXPERIENCE (< md) */}
      <div className="block md:hidden flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5">
        <div className="space-y-3.5 pb-4">
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Mode tampilan KPI mobile"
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
                YTD · {selectedYear === 'All' ? 'Semua Tahun' : selectedYear}
              </span>
            </div>

            {mobileMode === 'month' ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-label="Bulan sebelumnya"
                    onClick={() => handleStepMobileMonth(-1)}
                    className="p-1.5 rounded-lg border border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="flex-1 overflow-x-auto no-scrollbar">
                    <div className="flex items-center gap-1 w-max mx-auto">
                      {MONTHS.map((m) => {
                        const isActive = m === mobileMonth;
                        const isCurr = m === currentMonthName;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setMobileMonth(m)}
                            className={cn(
                              'px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                              isActive
                                ? 'bg-[#D9232E] text-white'
                                : isCurr
                                ? 'bg-[#FEF2F2] text-[#B91C26]'
                                : 'text-slate-600 hover:bg-slate-100'
                            )}
                          >
                            {m}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Bulan berikutnya"
                    onClick={() => handleStepMobileMonth(1)}
                    className="p-1.5 rounded-lg border border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="rounded-lg bg-slate-50/90 border border-slate-200/70 p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Total Final Score · {mobileMonth}
                    </span>
                    <span className={cn('text-xs font-semibold', mobileMonthTone.text)}>
                      {mobileMonthTone.label}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 mt-1">
                    <span className={cn('text-2xl font-bold tabular-nums', mobileMonthTone.text)}>
                      {activeMobileSummary.totalLabel}
                    </span>
                    <span className="text-[11px] text-slate-400">dari 100.0</span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className={cn('h-full rounded-full transition-all', mobileMonthTone.bar)}
                      style={{ width: `${Math.min(100, Math.max(0, activeMobileSummary.totalNum))}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-4 gap-1.5">
                  {(['Q1', 'Q2', 'Q3', 'Q4'] as KPIQuarterId[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setMobileQuarter(q)}
                      className={cn(
                        'py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border',
                        mobileQuarter === q
                          ? 'bg-[#D9232E] text-white border-[#D9232E]'
                          : 'bg-white text-slate-600 border-slate-200/80 hover:bg-slate-50'
                      )}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 tabular-nums">
                  {mobileQuarterMonths.map((m) => {
                    const summary = getMonthSummary(m);
                    const tone = getScoreTone(summary);
                    return (
                      <div
                        key={m}
                        className="rounded-lg bg-slate-50/90 border border-slate-200/70 p-2 text-center"
                      >
                        <div className="text-[11px] font-medium text-slate-500">{m}</div>
                        <div className={cn('text-base font-bold mt-0.5', tone.text)}>
                          {summary.totalLabel}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {groups.map((group) => (
            <section
              key={group.id}
              className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
            >
              <div
                className={cn(
                  'px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2',
                  group.section === 'behavior' ? 'bg-[#FFFBEB]' : 'bg-slate-50/80'
                )}
              >
                <h3
                  className={cn(
                    'text-xs font-semibold',
                    group.section === 'behavior' ? 'text-[#92400E]' : 'text-slate-800'
                  )}
                >
                  {group.title}
                </h3>
                <span className="text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                  {group.weightLabel}
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {group.items.map((item) => {
                  if (mobileMode === 'month') {
                    const cell = getCell(mobileMonth, item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleOpenIndicatorDetail(item, mobileMonth)}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-medium text-slate-800 leading-snug">
                            {item.label}
                          </span>
                          <span className="text-[11px] text-slate-400 font-medium tabular-nums shrink-0">
                            {item.mobileWeight || item.weight}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 mt-2 tabular-nums text-center">
                          <div className="rounded-md bg-slate-50 py-1 px-1.5">
                            <div className="text-[10px] text-slate-400">Actual</div>
                            <div className="text-xs font-semibold text-slate-700">{cell.actual}</div>
                          </div>
                          <div className="rounded-md bg-slate-50 py-1 px-1.5">
                            <div className="text-[10px] text-slate-400">% Ach</div>
                            <div className={cn('text-xs', getAchColorClass(cell.achNum))}>
                              {cell.ach}
                            </div>
                          </div>
                          <div className="rounded-md bg-slate-50 py-1 px-1.5">
                            <div className="text-[10px] text-slate-400">Value</div>
                            <div className="text-xs font-bold text-slate-900">{cell.value}</div>
                          </div>
                        </div>
                      </button>
                    );
                  }
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleOpenIndicatorDetail(item)}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="text-xs font-medium text-slate-800 leading-snug">
                          {item.label}
                        </span>
                        <span className="text-[11px] text-slate-400 font-medium tabular-nums shrink-0">
                          {item.mobileWeight || item.weight}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                        {mobileQuarterMonths.map((month) => {
                          const cell = getCell(month, item.key);
                          return (
                            <div
                              key={month}
                              className="rounded-lg bg-slate-50/90 border border-slate-100 px-2 py-1.5 text-center"
                            >
                              <div className="text-[10px] font-medium text-slate-400">{month}</div>
                              <div className="text-xs font-bold text-slate-800 mt-0.5">
                                {cell.value}
                              </div>
                              <div className={cn('text-[10px]', getAchColorClass(cell.achNum))}>
                                {cell.ach}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                {cell.actual}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>

      {/* DESKTOP MATRIX TABLE (md+): Exact MTPP Layout + Clickable Indicator Rows */}
      <div className="hidden md:flex flex-1 p-4 lg:p-5 overflow-hidden flex-col min-h-0">
        {periodRange !== 'ALL' && (
          <div className="mb-2 px-1 text-[11px] text-slate-500">
            Menampilkan periode <strong className="font-semibold text-slate-700">{periodRange}</strong>{' '}
            ({visibleMonths[0]}–{visibleMonths[visibleMonths.length - 1]}) —{' '}
            {periodNoteText || 'setiap angka merupakan nilai kumulatif (YTD) dari Jan s.d. bulan terkait.'}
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
                      'px-4 py-2.5 border-r border-b border-slate-200/80 sticky left-0 z-20 bg-[#FAFAFC] min-w-[260px] text-[11px] font-semibold text-slate-500 transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Category &amp; Indicators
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
                {/* Category 1: Goals (80%) */}
                <tr className="bg-[#FEF2F2]/70">
                  <td
                    className={cn(
                      'px-4 py-2 font-semibold text-[#991B1B] border-r border-slate-200/70 sticky left-0 z-10 bg-[#FFF5F5] min-w-[260px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Goals (80%)
                  </td>
                  <td className="bg-[#FEF2F2]/40" />
                  <td colSpan={visibleMonths.length * 3} className="bg-[#FEF2F2]/40" />
                </tr>

                {goalGroups.map((group) => (
                  <React.Fragment key={group.id}>
                    <tr className="bg-slate-50/80">
                      <td
                        className={cn(
                          'px-4 py-1.5 font-semibold text-slate-700 pl-6 border-r border-slate-200/70 sticky left-0 z-10 bg-slate-50 min-w-[260px] transition-shadow duration-150',
                          stickyShadowClass
                        )}
                      >
                        {group.title} ({group.weightLabel})
                      </td>
                      <td className="bg-slate-50/80" />
                      <td colSpan={visibleMonths.length * 3} className="bg-slate-50/80" />
                    </tr>
                    {group.items.map((item) => (
                      <tr
                        key={item.key}
                        onClick={() => handleOpenIndicatorDetail(item)}
                        title="Klik baris untuk melihat rincian proyek & data pendukung"
                        data-testid={`kpi-indicator-row-${item.key}`}
                        className="group hover:bg-slate-50/90 transition-colors cursor-pointer"
                      >
                        <td
                          className={cn(
                            'px-4 py-2.5 border-r border-slate-200/70 sticky left-0 z-10 bg-white group-hover:bg-slate-50 text-slate-700 min-w-[260px] transition-colors duration-150',
                            item.indented ? 'pl-12' : 'pl-10',
                            stickyShadowClass
                          )}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenIndicatorDetail(item);
                            }}
                            className="w-full text-left inline-flex items-center justify-between gap-2 text-slate-700 group-hover:text-[#B91C26] focus:outline-none focus-visible:underline cursor-pointer"
                          >
                            <span>{item.label}</span>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#D9232E] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-center border-r border-slate-100 text-slate-500 font-medium">
                          {item.weight}
                        </td>
                        {visibleMonths.map((month) => {
                          const cell = getCell(month, item.key);
                          return (
                            <React.Fragment key={month}>
                              <td className="px-3 py-2.5 text-center border-r border-slate-100 text-slate-600">
                                {cell.actual}
                              </td>
                              <td
                                className={cn(
                                  'px-3 py-2.5 text-center border-r border-slate-100',
                                  getAchColorClass(cell.achNum)
                                )}
                              >
                                {cell.ach}
                              </td>
                              <td className="px-3 py-2.5 text-center border-r border-slate-100 font-semibold text-slate-800">
                                {cell.value}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}

                {/* Category 2: Behavior Review (20%) */}
                {behaviorGroup && (
                  <>
                    <tr className="bg-[#FFFBEB]">
                      <td
                        className={cn(
                          'px-4 py-2 font-semibold text-[#92400E] border-r border-slate-200/70 sticky left-0 z-10 bg-[#FFFBEB] min-w-[260px] transition-shadow duration-150',
                          stickyShadowClass
                        )}
                      >
                        Behavior Review (20%)
                      </td>
                      <td className="bg-[#FFFBEB]/60" />
                      <td colSpan={visibleMonths.length * 3} className="bg-[#FFFBEB]/60" />
                    </tr>
                    {behaviorGroup.items.map((item) => (
                      <tr
                        key={item.key}
                        onClick={() => handleOpenIndicatorDetail(item)}
                        title="Klik baris untuk melihat rincian skor Behavior"
                        data-testid={`kpi-indicator-row-${item.key}`}
                        className="group hover:bg-slate-50/90 transition-colors cursor-pointer"
                      >
                        <td
                          className={cn(
                            'px-4 py-2.5 pl-6 border-r border-slate-200/70 sticky left-0 z-10 bg-white group-hover:bg-slate-50 text-slate-700 min-w-[260px] transition-colors duration-150',
                            stickyShadowClass
                          )}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenIndicatorDetail(item);
                            }}
                            className="w-full text-left inline-flex items-center justify-between gap-2 text-slate-700 group-hover:text-[#B91C26] focus:outline-none focus-visible:underline cursor-pointer"
                          >
                            <span>{item.label}</span>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#D9232E] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-center border-r border-slate-100 font-medium text-slate-500">
                          {item.weight}
                        </td>
                        {visibleMonths.map((month) => {
                          const cell = getCell(month, item.key);
                          return (
                            <React.Fragment key={month}>
                              <td className="px-3 py-2.5 text-center border-r border-slate-100 text-slate-600">
                                {cell.actual}
                              </td>
                              <td
                                className={cn(
                                  'px-3 py-2.5 text-center border-r border-slate-100',
                                  getAchColorClass(cell.achNum)
                                )}
                              >
                                {cell.ach}
                              </td>
                              <td className="px-3 py-2.5 text-center border-r border-slate-100 font-semibold text-slate-800">
                                {cell.value}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    ))}
                  </>
                )}
              </tbody>
              <tfoot className="bg-[#F8F6F4] text-slate-900 font-semibold sticky bottom-0 z-20 shadow-[0_-1px_0_0_#cbd5e1]">
                <tr>
                  <td
                    className={cn(
                      'px-4 py-3 border-r border-slate-200/90 sticky left-0 bg-[#F8F6F4] text-right text-[11px] font-semibold uppercase tracking-wider text-slate-600 min-w-[260px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Total Final Score
                  </td>
                  <td className="px-3 py-3 text-center border-r border-slate-200/90 text-slate-700">
                    100%
                  </td>
                  {visibleMonths.map((month) => {
                    const summary = getMonthSummary(month);
                    const scoreColor = !summary.hasAnyData
                      ? 'text-slate-400'
                      : summary.totalNum >= 80
                      ? 'text-emerald-700'
                      : summary.totalNum >= 60
                      ? 'text-amber-700'
                      : summary.totalNum > 0
                      ? 'text-[#B91C26]'
                      : 'text-slate-400';
                    return (
                      <React.Fragment key={month}>
                        <td
                          colSpan={2}
                          className="px-3 py-3 text-right border-r border-slate-200/80 text-[11px] text-slate-400 font-medium"
                        >
                          Total
                        </td>
                        <td
                          data-testid={
                            totalTestIdPrefix ? `${totalTestIdPrefix}-${month}` : undefined
                          }
                          className={cn(
                            'px-3 py-3 text-center border-r border-slate-200/90 text-[13px] font-bold',
                            scoreColor
                          )}
                        >
                          {summary.totalLabel}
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

      {/* UNIFIED INDICATOR DRILL-DOWN MODAL (MTPP Style) */}
      {detailPayload && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Rincian ${detailPayload.title}`}
          data-testid="kpi-indicator-detail-modal"
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
          onClick={() => setSelectedDetailItem(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-200/80 bg-[#FAFAFC] flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900 truncate">
                    {detailPayload.title}
                  </h2>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-[11px] font-semibold text-slate-600 tabular-nums">
                    Bobot {detailPayload.weightLabel}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {employeeDisplayName} · Tahun {selectedYear === 'All' ? 'Semua' : selectedYear} ·{' '}
                  {detailPayload.sourceHint}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailItem(null)}
                aria-label="Tutup rincian indikator"
                data-testid="kpi-detail-close-btn"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Month Filter Bar */}
            <div className="px-5 py-2.5 border-b border-slate-100 bg-white flex items-center justify-between gap-3 flex-wrap shrink-0">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setDetailMonthFilter('ALL')}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer',
                    detailMonthFilter === 'ALL'
                      ? 'bg-[#D9232E] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  )}
                >
                  Semua ({detailPayload.rows.length})
                </button>
                {MONTHS.map((m) => {
                  const cnt = detailMonthCounts[m] || 0;
                  if (cnt === 0) return null;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDetailMonthFilter(m)}
                      className={cn(
                        'px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer tabular-nums',
                        detailMonthFilter === m
                          ? 'bg-[#D9232E] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      )}
                    >
                      {m} ({cnt})
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                Menampilkan <strong className="text-slate-700">{filteredDetailRows.length}</strong> data
              </span>
            </div>

            {/* Modal Table Body */}
            <div className="flex-1 overflow-auto min-h-0">
              {filteredDetailRows.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <FolderOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-700">
                    Belum ada rincian proyek atau data pendukung untuk indikator ini.
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Tambahkan proyek selesai di Project Hub atau lengkapi Support Data KPI pada bulan terkait.
                  </p>
                </div>
              ) : (
                <table className="w-full text-xs text-left border-collapse tabular-nums">
                  <thead className="bg-[#FAFAFC] text-slate-500 sticky top-0 z-10 shadow-[0_1px_0_0_#e2e8f0]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold text-[11px] w-24">Bulan</th>
                      <th className="px-4 py-2.5 font-semibold text-[11px]">Proyek / Uraian</th>
                      <th className="px-3 py-2.5 font-semibold text-[11px] text-center whitespace-nowrap">
                        {detailPayload.targetColumnLabel}
                      </th>
                      <th className="px-3 py-2.5 font-semibold text-[11px] text-center whitespace-nowrap">
                        {detailPayload.actualColumnLabel}
                      </th>
                      <th className="px-4 py-2.5 font-semibold text-[11px] text-center whitespace-nowrap">
                        Status / Nilai
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDetailRows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-2.5 text-slate-600 font-medium whitespace-nowrap align-top">
                          {row.monthLabel}
                        </td>
                        <td className="px-4 py-2.5 text-slate-800 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {row.code && (
                              <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200/70">
                                {row.code}
                              </span>
                            )}
                            <span className="font-medium text-slate-800">{row.title}</span>
                          </div>
                          {(row.subtitle || row.note) && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {[row.subtitle, row.note].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-600 whitespace-nowrap align-top">
                          {row.target || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-700 font-medium whitespace-nowrap align-top">
                          {row.actual || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-center whitespace-nowrap align-top">
                          <span
                            className={cn(
                              'inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold',
                              getBadgeToneClasses(row.statusTone)
                            )}
                          >
                            {row.statusLabel}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
