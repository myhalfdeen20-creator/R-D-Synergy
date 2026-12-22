import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { EmployeeSupportData, Project, UserAccount } from '../types';
import { MONTHS, cn } from '../utils';
import {
  RTL_MONTHS_ID,
  RTL_STAFF_INDICATOR_SPECS,
  RtlMetricCell,
  RtlStaffMetricKey,
  RtlStaffMonthlyKPI,
  buildRtlStaffMonthlyKPI,
  evaluateRtlFormQualityIndex,
  evaluateRtlFormRepIndex,
  evaluateRtlReportDocIndices,
  evaluateRtlSensoryQualityIndices,
  evaluateRtlSensoryRepIndex,
  evaluateRtlSopStageIndices,
  selectRtlStaffClosedProjects,
} from '../rtlStaffKpi';
import {
  KPIPeriodRange,
  KPIQuarterId,
  KPI_PERIOD_MONTHS,
  KPI_QUARTER_MONTHS,
  getQuarterForMonthIndex,
} from '../utils/kpiViewHelpers';

interface RtlStaffPerformanceViewProps {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  employeePicKey: string;
  employeeUser?: UserAccount;
  selectedYear: string;
  periodRange: KPIPeriodRange;
}

interface RtlGroup {
  id: string;
  section: 'goals' | 'behavior';
  title: string;
  weightLabel: string;
  items: {
    key: RtlStaffMetricKey;
    code: string;
    label: string;
    weight: string;
    mobileWeight?: string;
    indented?: boolean;
  }[];
}

const RTL_STAFF_GROUPS: RtlGroup[] = [
  {
    id: 'rtl-form-sensory',
    section: 'goals',
    title: '1. Quality of Formulation & Sensory Analysis',
    weightLabel: '30%',
    items: RTL_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'formulation-sensory').map((s) => ({
      key: s.key,
      code: s.code,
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
      code: s.code,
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
      code: s.code,
      label: s.label,
      weight: `${s.weightPct}%`,
      indented: s.subGroup === 'basic-principle',
    })),
  },
  {
    id: 'rtl-behavior',
    section: 'behavior',
    title: 'Behavior Review (360-Degree)',
    weightLabel: '20%',
    items: [
      { key: 'resp', code: 'B1', label: 'Responsiveness', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'pos', code: 'B2', label: 'Positivity', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'exc', code: 'B3', label: 'Excellence', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'compas', code: 'B4', label: 'Compassion', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'team', code: 'B5', label: 'Teamwork', weight: '20% (of 20%)', mobileWeight: '4%' },
    ],
  },
];

const QUARTER_LABELS: Record<KPIQuarterId, string> = {
  Q1: 'Jan–Mar',
  Q2: 'Apr–Jun',
  Q3: 'Jul–Sep',
  Q4: 'Okt–Des',
};

function formatPct(val: number | null): string {
  if (val === null) return '—';
  return `${val.toFixed(1)}%`;
}

function formatVal(val: number | null): string {
  if (val === null) return '—';
  return val.toFixed(2);
}

function getAchColorClass(cell: RtlMetricCell): string {
  if (cell.achPct === null) return 'text-slate-300 font-normal';
  if (cell.isZeroClosedMonth && cell.monthlyPct === 0) return 'text-rose-600 font-semibold';
  if (cell.achPct >= 95) return 'text-emerald-700 font-semibold';
  if (cell.achPct >= 80) return 'text-amber-700 font-semibold';
  return 'text-rose-600 font-semibold';
}

function getScoreTone(score: number): { text: string; bar: string; label: string } {
  if (score >= 75) {
    return { text: 'text-emerald-700', bar: 'bg-emerald-500', label: 'Memenuhi Target' };
  }
  if (score >= 58) {
    return { text: 'text-amber-700', bar: 'bg-[#FDB913]', label: 'Cukup' };
  }
  if (score > 0) {
    return { text: 'text-[#B91C26]', bar: 'bg-[#D9232E]', label: 'Perlu Perhatian' };
  }
  return { text: 'text-slate-400', bar: 'bg-slate-200', label: 'Belum Ada Data' };
}

export const RtlStaffPerformanceView: React.FC<RtlStaffPerformanceViewProps> = ({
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
  const [selectedMetric, setSelectedMetric] = useState<RtlStaffMetricKey | null>(null);

  const tableScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const visibleMonths = useMemo(() => KPI_PERIOD_MONTHS[periodRange] || MONTHS, [periodRange]);

  const monthlyData: Record<string, RtlStaffMonthlyKPI> = useMemo(
    () => buildRtlStaffMonthlyKPI(projects, employeePicKey, manualKPIs, selectedYear, MONTHS),
    [projects, employeePicKey, manualKPIs, selectedYear]
  );

  const closedRows = useMemo(
    () => selectRtlStaffClosedProjects(projects, employeePicKey, selectedYear, 12, manualKPIs),
    [projects, employeePicKey, selectedYear, manualKPIs]
  );

  const latestActiveMonth = useMemo(() => {
    for (let i = visibleMonths.length - 1; i >= 0; i--) {
      const m = visibleMonths[i];
      if ((monthlyData[m]?.totalScore ?? 0) > 0) return m;
    }
    return visibleMonths[visibleMonths.length - 1] || 'Jan';
  }, [visibleMonths, monthlyData]);

  const latestKPI = monthlyData[latestActiveMonth] || monthlyData.Jan;
  const zeroClosedMonthNames = useMemo(
    () =>
      MONTHS.filter((m) => monthlyData[m]?.isZeroClosedMonth).map(
        (m) => RTL_MONTHS_ID[MONTHS.indexOf(m)]
      ),
    [monthlyData]
  );
  const externalCount = useMemo(
    () => closedRows.filter((r) => r.isExternalExemption).length,
    [closedRows]
  );

  const updateScrollState = useCallback(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = tableScrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);
    return () => {
      el.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, [updateScrollState, visibleMonths.length]);

  const scrollTable = (dir: 'left' | 'right') => {
    const el = tableScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === 'left' ? -360 : 360, behavior: 'smooth' });
  };

  const scoreTone = getScoreTone(latestKPI?.totalScore ?? 0);

  const activeMobileMonths = useMemo(
    () => (mobileMode === 'month' ? [mobileMonth] : KPI_QUARTER_MONTHS[mobileQuarter]),
    [mobileMode, mobileMonth, mobileQuarter]
  );

  const selectedSpec = useMemo(
    () => RTL_STAFF_INDICATOR_SPECS.find((s) => s.key === selectedMetric) || null,
    [selectedMetric]
  );

  return (
    <div className="space-y-4">
      {/* Executive Identity Strip */}
      <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-[#1e2433] tracking-tight">
              IPP Scorecard RTL Sr. Staff — {employeeUser?.fullName || employeePicKey}
            </h2>
            <p className="text-[12px] text-slate-500 mt-0.5">
              NIK {employeeUser?.nik || '2230995'} · {employeeUser?.title || 'RTL Sr. Staff'} · Section RTL · Periode {selectedYear} · Kumulatif Jan–Des (5 Sheet)
            </p>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
              Skor YTD ({RTL_MONTHS_ID[MONTHS.indexOf(latestActiveMonth)] || latestActiveMonth})
            </div>
            <div className={cn('text-xl font-bold font-mono tabular-nums', scoreTone.text)}>
              {(latestKPI?.totalScore ?? 0).toFixed(2)}
              <span className="text-[12px] font-normal text-slate-400 ml-1">/ 100</span>
            </div>
          </div>
        </div>

        {/* 4 Compact Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-3 pt-3 border-t border-slate-100">
          <div>
            <div className="text-[11px] text-slate-400 font-medium">Goals Score (80%)</div>
            <div className="text-[16px] font-bold text-[#1e2433] font-mono tabular-nums mt-0.5">
              {(latestKPI?.goalsTotal ?? 0).toFixed(2)}
              <span className="text-[11px] font-normal text-slate-400 ml-1">/ 80.00</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-medium">Behavior Review (20%)</div>
            <div className="text-[16px] font-bold text-[#1e2433] font-mono tabular-nums mt-0.5">
              {(latestKPI?.behaviorTotal ?? 0).toFixed(2)}
              <span className="text-[11px] font-normal text-slate-400 ml-1">/ 20.00</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-medium">Proyek RTL Closed</div>
            <div className="text-[16px] font-bold text-[#1e2433] font-mono tabular-nums mt-0.5">
              {closedRows.length}
              {externalCount > 0 && (
                <span className="text-[11px] font-normal text-slate-500 ml-1.5">
                  ({externalCount} [EKSTERNAL])
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-medium">Bulan 0 Proyek Closed</div>
            <div className="text-[13px] font-semibold text-slate-700 mt-1">
              {zeroClosedMonthNames.length > 0
                ? `${zeroClosedMonthNames.join(', ')} (Indeks 0%)`
                : 'Tidak ada'}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop 12-Month Matrix */}
      <div className="hidden md:block bg-white border border-slate-200/80 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200/80 bg-slate-50/70">
          <div className="text-[12px] font-semibold text-slate-600">
            Matriks Scorecard 11 Indikator Goals + 5 Behavior · Klik baris indikator untuk rincian proyek
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollTable('left')}
              disabled={!canScrollLeft}
              aria-label="Geser tabel ke kiri"
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollTable('right')}
              disabled={!canScrollRight}
              aria-label="Geser tabel ke kanan"
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div ref={tableScrollRef} className="overflow-x-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="bg-[#1e3a5f] text-white">
                <th
                  rowSpan={2}
                  className="sticky left-0 z-20 bg-[#1e3a5f] text-left px-3.5 py-2.5 font-semibold min-w-[270px] border-r border-white/15"
                >
                  Performance Parameter
                </th>
                <th
                  rowSpan={2}
                  className="px-2.5 py-2.5 text-center font-semibold w-[64px] border-r border-white/15"
                >
                  Bobot
                </th>
                {visibleMonths.map((m) => {
                  const mIdx = MONTHS.indexOf(m);
                  const isSem2 = mIdx >= 6;
                  const isZero = monthlyData[m]?.isZeroClosedMonth;
                  return (
                    <th
                      key={m}
                      colSpan={2}
                      className={cn(
                        'px-2 py-2 text-center font-semibold border-r border-white/15 whitespace-nowrap',
                        isSem2 ? 'bg-[#2b5278]' : 'bg-[#1e3a5f]'
                      )}
                    >
                      <div>{RTL_MONTHS_ID[mIdx] || m}</div>
                      <div className="text-[10px] font-normal text-white/75">
                        {isZero
                          ? '0 Closed (0%)'
                          : `${monthlyData[m]?.closedCount ?? 0} Closed`}
                      </div>
                    </th>
                  );
                })}
              </tr>
              <tr className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
                {visibleMonths.map((m) => (
                  <React.Fragment key={`${m}-sub`}>
                    <th className="px-2 py-1.5 text-right font-semibold border-r border-slate-200/70">
                      Actual
                    </th>
                    <th className="px-2 py-1.5 text-right font-semibold border-r border-slate-200">
                      Value
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {RTL_STAFF_GROUPS.map((group) => (
                <React.Fragment key={group.id}>
                  <tr className="bg-slate-50/90 border-y border-slate-200/80">
                    <td className="sticky left-0 z-10 bg-slate-50/95 px-3.5 py-2 font-bold text-[#1e2433] border-r border-slate-200/80">
                      {group.title}
                    </td>
                    <td className="px-2.5 py-2 text-center font-bold text-slate-600 font-mono tabular-nums border-r border-slate-200/80">
                      {group.weightLabel}
                    </td>
                    <td colSpan={visibleMonths.length * 2} className="bg-slate-50/50" />
                  </tr>
                  {group.items.map((item) => {
                    const isSelected = selectedMetric === item.key;
                    return (
                      <tr
                        key={item.key}
                        onClick={() =>
                          setSelectedMetric((prev) => (prev === item.key ? null : item.key))
                        }
                        className={cn(
                          'border-b border-slate-100 cursor-pointer transition-colors',
                          isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'
                        )}
                      >
                        <td
                          className={cn(
                            'sticky left-0 z-10 px-3.5 py-2 text-[#1e2433] border-r border-slate-200/80',
                            isSelected ? 'bg-blue-50/90 font-semibold' : 'bg-white',
                            item.indented && 'pl-7 text-slate-600'
                          )}
                        >
                          <span className="inline-block w-9 font-mono text-[11px] font-semibold text-slate-400">
                            {item.code}
                          </span>
                          <span>{item.label}</span>
                        </td>
                        <td className="px-2.5 py-2 text-center font-mono tabular-nums text-slate-500 border-r border-slate-200/80">
                          {item.weight}
                        </td>
                        {visibleMonths.map((m) => {
                          const cell = monthlyData[m]?.[item.key];
                          if (!cell) {
                            return (
                              <React.Fragment key={`${item.key}-${m}`}>
                                <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300 border-r border-slate-100">
                                  —
                                </td>
                                <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300 border-r border-slate-200/80">
                                  —
                                </td>
                              </React.Fragment>
                            );
                          }
                          return (
                            <React.Fragment key={`${item.key}-${m}`}>
                              <td
                                title={
                                  cell.hasDefault100
                                    ? 'Terdapat nilai Default 100% yang perlu verifikasi aktual'
                                    : cell.isZeroClosedMonth
                                    ? 'Bulan dengan 0 proyek closed (dihitung 0%)'
                                    : undefined
                                }
                                className={cn(
                                  'px-2 py-2 text-right font-mono tabular-nums border-r border-slate-100',
                                  getAchColorClass(cell),
                                  cell.hasDefault100 && 'bg-amber-50/50'
                                )}
                              >
                                {formatPct(cell.actualPct)}
                                {cell.hasDefault100 && cell.actualPct !== null ? '*' : ''}
                              </td>
                              <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-700 border-r border-slate-200/80">
                                {formatVal(cell.value)}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    );
                  })}
                </React.Fragment>
              ))}

              {/* Totals */}
              <tr className="bg-slate-50 border-t-2 border-slate-200 font-semibold text-slate-700">
                <td className="sticky left-0 z-10 bg-slate-50 px-3.5 py-2 border-r border-slate-200">
                  Subtotal Goals (80%)
                </td>
                <td className="px-2.5 py-2 text-center font-mono tabular-nums border-r border-slate-200">
                  80%
                </td>
                {visibleMonths.map((m) => (
                  <td
                    key={`goals-${m}`}
                    colSpan={2}
                    className="px-2 py-2 text-right font-mono tabular-nums border-r border-slate-200"
                  >
                    {(monthlyData[m]?.goalsTotal ?? 0).toFixed(2)}
                  </td>
                ))}
              </tr>
              <tr className="bg-slate-50/70 border-t border-slate-200 font-semibold text-slate-600">
                <td className="sticky left-0 z-10 bg-slate-50 px-3.5 py-2 border-r border-slate-200">
                  Subtotal Behavior Review (20%)
                </td>
                <td className="px-2.5 py-2 text-center font-mono tabular-nums border-r border-slate-200">
                  20%
                </td>
                {visibleMonths.map((m) => (
                  <td
                    key={`beh-${m}`}
                    colSpan={2}
                    className="px-2 py-2 text-right font-mono tabular-nums border-r border-slate-200"
                  >
                    {(monthlyData[m]?.behaviorTotal ?? 0).toFixed(2)}
                  </td>
                ))}
              </tr>
              <tr className="bg-[#1e3a5f] text-white font-bold">
                <td className="sticky left-0 z-10 bg-[#1e3a5f] px-3.5 py-2.5 border-r border-white/15">
                  TOTAL PERFORMANCE SCORE (100%)
                </td>
                <td className="px-2.5 py-2.5 text-center font-mono tabular-nums border-r border-white/15">
                  100%
                </td>
                {visibleMonths.map((m) => (
                  <td
                    key={`tot-${m}`}
                    colSpan={2}
                    className="px-2 py-2.5 text-right font-mono tabular-nums text-[13px] border-r border-white/15"
                  >
                    {(monthlyData[m]?.totalScore ?? 0).toFixed(2)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2 text-[11px] text-slate-500 bg-slate-50/60 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <span>
            * Tanda bintang menandakan ada komponen Default 100% (belum diverifikasi di Support Data RTL).
          </span>
          <span>
            Dibuat: {employeeUser?.fullName || employeePicKey} · Diperiksa: Rifky Dwi Ananda (SH RTL) · Disetujui: Manager R&amp;D
          </span>
        </div>
      </div>

      {/* Indicator Drilldown Panel */}
      {selectedSpec && (
        <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-[14px] font-bold text-[#1e2433]">
                Rincian Indikator {selectedSpec.code} — {selectedSpec.label}
              </h3>
              <p className="text-[12px] text-slate-500">
                Bobot {selectedSpec.weightPct}% (Maks {selectedSpec.maxPoints.toFixed(2)} poin) · Total {closedRows.length} proyek closed {selectedYear}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMetric(null)}
              aria-label="Tutup rincian indikator"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 overflow-x-auto max-h-[320px]">
            <table className="w-full text-[12px] border-collapse">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 bg-slate-50">
                  <th className="py-2 px-2.5">No</th>
                  <th className="py-2 px-2.5">Bulan</th>
                  <th className="py-2 px-2.5">Nama Proyek</th>
                  <th className="py-2 px-2.5">Target Acuan</th>
                  <th className="py-2 px-2.5">Tgl Closed</th>
                  <th className="py-2 px-2.5 text-center">Indeks</th>
                  <th className="py-2 px-2.5">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {closedRows.map((row) => {
                  let idxText = '—';
                  let note = row.timelineNote;
                  if (selectedSpec.key === 'timelineAccuracy') {
                    idxText = row.timelineIndex === 1 ? '100%' : '0%';
                    if (row.isExternalExemption) note = `${note || ''} (Pengecualian [EKSTERNAL])`.trim();
                  } else if (selectedSpec.key === 'formQuality') {
                    const r = evaluateRtlFormQualityIndex(row.project, row.evalMeta);
                    idxText = r.index === null ? 'N/A' : r.index === 1 ? '100%' : '0%';
                    note = row.evalMeta.formQualityNote || (r.isDefault100 ? 'Default 100%' : '');
                  } else if (selectedSpec.key === 'formRep') {
                    const r = evaluateRtlFormRepIndex(row.project, row.evalMeta);
                    idxText = r.index === null ? 'N/A' : r.index === 1 ? '100%' : '0%';
                    note = row.evalMeta.formRepNote || (r.isDefault100 ? 'Default 100%' : '');
                  } else if (selectedSpec.key === 'sensoryQuality') {
                    const r = evaluateRtlSensoryQualityIndices(row.project, row.evalMeta);
                    idxText =
                      r.indices.length === 0
                        ? 'N/A'
                        : `${Math.round((r.indices.reduce((a, b) => a + b, 0) / r.indices.length) * 100)}%`;
                    note = row.evalMeta.sensoryQualityNote || (r.isDefault100 ? 'Default 100%' : '');
                  } else if (selectedSpec.key === 'sensoryRep') {
                    const r = evaluateRtlSensoryRepIndex(row.project, row.evalMeta);
                    idxText = r.index === null ? 'N/A' : r.index === 1 ? '100%' : '0%';
                    note = row.evalMeta.sensoryRepNote || (r.isDefault100 ? 'Default 100%' : '');
                  } else if (selectedSpec.key === 'sistemCompliance') {
                    const r = evaluateRtlSopStageIndices(row.project, row.evalMeta);
                    idxText =
                      r.indices.length === 0
                        ? 'N/A'
                        : `${Math.round((r.indices.reduce((a, b) => a + b, 0) / r.indices.length) * 100)}% (${r.indices.length} tahap)`;
                  } else if (selectedSpec.key === 'reportAccuracy') {
                    const r = evaluateRtlReportDocIndices(row.project, row.evalMeta);
                    idxText =
                      r.indices.length === 0
                        ? 'N/A'
                        : `${Math.round((r.indices.reduce((a, b) => a + b, 0) / r.indices.length) * 100)}% (${r.indices.length} dok)`;
                  } else {
                    idxText = '100%';
                  }
                  return (
                    <tr key={row.project.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                      <td className="py-2 px-2.5 font-mono text-slate-400">{row.seqNo}</td>
                      <td className="py-2 px-2.5 text-slate-600">{row.monthLabelId}</td>
                      <td className="py-2 px-2.5 font-medium text-[#1e2433]">{row.project.namaProject}</td>
                      <td className="py-2 px-2.5 font-mono text-slate-600">{row.targetAcuan || '—'}</td>
                      <td className="py-2 px-2.5 font-mono text-slate-600">{row.actualClosedDate || '—'}</td>
                      <td className="py-2 px-2.5 text-center font-mono font-semibold text-slate-700">
                        {idxText}
                      </td>
                      <td className="py-2 px-2.5 text-slate-500 max-w-[240px] truncate">{note || '—'}</td>
                    </tr>
                  );
                })}
                {closedRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400">
                      Belum ada proyek RTL closed pada tahun {selectedYear}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mobile Responsive View */}
      <div className="md:hidden space-y-3">
        <div className="bg-white border border-slate-200/80 rounded-xl p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setMobileMode('month')}
              className={cn(
                'px-2.5 py-1 text-[12px] font-semibold rounded-md transition',
                mobileMode === 'month' ? 'bg-white text-[#1e2433] shadow-sm' : 'text-slate-500'
              )}
            >
              Bulan
            </button>
            <button
              type="button"
              onClick={() => setMobileMode('quarter')}
              className={cn(
                'px-2.5 py-1 text-[12px] font-semibold rounded-md transition',
                mobileMode === 'quarter' ? 'bg-white text-[#1e2433] shadow-sm' : 'text-slate-500'
              )}
            >
              Kuartal
            </button>
          </div>

          {mobileMode === 'month' ? (
            <select
              aria-label="Pilih bulan RTL Staff"
              value={mobileMonth}
              onChange={(e) => setMobileMonth(e.target.value)}
              className="text-[12px] font-semibold border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-[#1e2433]"
            >
              {MONTHS.map((m, idx) => (
                <option key={m} value={m}>
                  {RTL_MONTHS_ID[idx]}
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label="Pilih kuartal RTL Staff"
              value={mobileQuarter}
              onChange={(e) => setMobileQuarter(e.target.value as KPIQuarterId)}
              className="text-[12px] font-semibold border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-[#1e2433]"
            >
              {(['Q1', 'Q2', 'Q3', 'Q4'] as KPIQuarterId[]).map((q) => (
                <option key={q} value={q}>
                  {q} ({QUARTER_LABELS[q]})
                </option>
              ))}
            </select>
          )}
        </div>

        {activeMobileMonths.map((m) => {
          const data = monthlyData[m];
          if (!data) return null;
          return (
            <div key={m} className="bg-white border border-slate-200/80 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div>
                  <div className="text-[14px] font-bold text-[#1e2433]">{data.monthLabelId}</div>
                  <div className="text-[11px] text-slate-500">
                    {data.isZeroClosedMonth ? '0 Proyek Closed (0%)' : `${data.closedCount} Proyek Closed`}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-[16px] font-bold text-[#1e3a5f]">
                    {data.totalScore.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-slate-400">Goals {data.goalsTotal.toFixed(2)}</div>
                </div>
              </div>
              {RTL_STAFF_GROUPS.map((group) => (
                <div key={group.id} className="space-y-1">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider pt-1">
                    {group.title}
                  </div>
                  {group.items.map((item) => {
                    const cell = data[item.key];
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between text-[12px] py-1 border-b border-slate-50"
                      >
                        <span className="text-slate-700 pr-2 truncate">
                          {item.code} {item.label}
                        </span>
                        <span className="font-mono tabular-nums shrink-0 text-right">
                          <span className={getAchColorClass(cell)}>{formatPct(cell.actualPct)}</span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="font-semibold text-[#1e2433]">{formatVal(cell.value)}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
};
