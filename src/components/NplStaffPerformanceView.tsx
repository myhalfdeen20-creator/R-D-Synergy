import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { EmployeeSupportData, Project, UserAccount } from '../types';
import { MONTHS, cn, getMonthSupportData } from '../utils';
import {
  NPL_AUDIT_PERIODS,
  NPL_MONTHS_ID,
  NPL_STAFF_INDICATOR_SPECS,
  NplMetricCell,
  NplStaffMetricKey,
  NplStaffMonthlyKPI,
  buildNplStaffMonthlyKPI,
  collectNplCostTrialForms,
  collectNplLaunchEntries,
  computeCostTrialFormTotal,
  selectNplStaffClosedProjects,
} from '../nplStaffKpi';
import {
  KPIPeriodRange,
  KPIQuarterId,
  KPI_PERIOD_MONTHS,
  KPI_QUARTER_MONTHS,
  getQuarterForMonthIndex,
} from '../utils/kpiViewHelpers';

interface NplStaffPerformanceViewProps {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  employeePicKey: string;
  employeeUser?: UserAccount;
  selectedYear: string;
  periodRange: KPIPeriodRange;
}

interface NplGroup {
  id: string;
  section: 'goals' | 'behavior';
  title: string;
  weightLabel: string;
  items: {
    key: NplStaffMetricKey;
    code: string;
    label: string;
    weight: string;
    mobileWeight?: string;
  }[];
}

const NPL_STAFF_GROUPS: NplGroup[] = [
  {
    id: 'npl-dev-project',
    section: 'goals',
    title: '1. Effectiveness NPL Development Project',
    weightLabel: '40%',
    items: NPL_STAFF_INDICATOR_SPECS.filter((s) => s.group === 'npl-dev-project').map((s) => ({
      key: s.key,
      code: s.code,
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
      code: s.code,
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
      code: s.code,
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
      code: s.code,
      label: s.label,
      weight: `${s.weightPct}%`,
    })),
  },
  {
    id: 'npl-behavior',
    section: 'behavior',
    title: 'Behavior Review (360-Degree)',
    weightLabel: '20%',
    items: [
      { key: 'resp', code: 'BH1', label: 'Responsiveness', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'pos', code: 'BH2', label: 'Positivity', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'exc', code: 'BH3', label: 'Excellence', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'compas', code: 'BH4', label: 'Compassion', weight: '20% (of 20%)', mobileWeight: '4%' },
      { key: 'team', code: 'BH5', label: 'Teamwork', weight: '20% (of 20%)', mobileWeight: '4%' },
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

function getAchColorClass(cell: NplMetricCell): string {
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
    return { text: 'text-[#B91C26]', bar: 'bg-[#D9232E]', label: 'Perlu Perhatian' };
  }
  return { text: 'text-slate-400', bar: 'bg-slate-200', label: 'Belum Ada Data' };
}

export const NplStaffPerformanceView: React.FC<NplStaffPerformanceViewProps> = ({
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
  const [selectedMetric, setSelectedMetric] = useState<NplStaffMetricKey | null>(null);

  const visibleMonths = useMemo(() => KPI_PERIOD_MONTHS[periodRange] || MONTHS, [periodRange]);

  const monthlyData: Record<string, NplStaffMonthlyKPI> = useMemo(
    () => buildNplStaffMonthlyKPI(projects, employeePicKey, manualKPIs, selectedYear, MONTHS),
    [projects, employeePicKey, manualKPIs, selectedYear]
  );

  const closedRows = useMemo(
    () => selectNplStaffClosedProjects(projects, employeePicKey, selectedYear, 12, manualKPIs),
    [projects, employeePicKey, selectedYear, manualKPIs]
  );

  const launchEntries = useMemo(
    () => collectNplLaunchEntries(manualKPIs, employeePicKey, selectedYear),
    [manualKPIs, employeePicKey, selectedYear]
  );

  const costTrialForms = useMemo(
    () => collectNplCostTrialForms(manualKPIs, employeePicKey, selectedYear),
    [manualKPIs, employeePicKey, selectedYear]
  );

  const totalCostTrialRp = useMemo(
    () => costTrialForms.reduce((sum, f) => sum + computeCostTrialFormTotal(f), 0),
    [costTrialForms]
  );

  const latestActiveMonth = useMemo(() => {
    for (let i = visibleMonths.length - 1; i >= 0; i--) {
      const m = visibleMonths[i];
      if ((monthlyData[m]?.totalScore ?? 0) > 0) return m;
    }
    return visibleMonths[0] || 'Jan';
  }, [visibleMonths, monthlyData]);

  const latestKpi = monthlyData[latestActiveMonth] || monthlyData.Jan;
  const latestTone = getScoreTone(latestKpi?.totalScore || 0);

  const mobileMonthIdx = Math.max(0, MONTHS.indexOf(mobileMonth));
  const activeMobileData = monthlyData[mobileMonth] || monthlyData.Jan;
  const mobileQuarterMonths = KPI_QUARTER_MONTHS[mobileQuarter];

  const selectedMetricSpec = useMemo(
    () => NPL_STAFF_INDICATOR_SPECS.find((s) => s.key === selectedMetric) || null,
    [selectedMetric]
  );

  return (
    <div
      data-testid="npl-staff-kpi-view"
      className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-4 space-y-4"
    >
      {/* Compact Executive Summary Strip */}
      <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
              {employeeUser?.fullName || employeePicKey}
            </h2>
            <span className="text-[11px] font-semibold text-sky-800 bg-sky-50 border border-sky-200/80 px-2 py-0.5 rounded-md">
              NPL Sr. Staff · 11 Indikator (YTD Jan–Des)
            </span>
            {employeeUser?.nik && (
              <span className="text-[11px] font-mono text-slate-500">
                NIK {employeeUser.nik}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Goals 80% (BR1a–BP1c, tanpa reset Juli) + Behavior 20% · Klik baris indikator untuk inspeksi detail per bulan/project.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0 tabular-nums">
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/70">
            <div className="text-[10.5px] text-slate-500 font-medium">
              Skor {latestKpi?.monthLabelId || latestActiveMonth}
            </div>
            <div className={cn('text-base font-bold', latestTone.text)}>
              {(latestKpi?.totalScore || 0).toFixed(2)}
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/70">
            <div className="text-[10.5px] text-slate-500 font-medium">Closed Project</div>
            <div className="text-base font-bold text-slate-900">{closedRows.length}</div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/70">
            <div className="text-[10.5px] text-slate-500 font-medium">NPL Launch</div>
            <div className="text-base font-bold text-slate-900">{launchEntries.length}</div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/70">
            <div className="text-[10.5px] text-slate-500 font-medium">Total Cost Trial</div>
            <div className="text-xs font-bold text-emerald-700 mt-1">
              Rp {totalCostTrialRp.toLocaleString('id-ID')}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Scorecard Matrix Table */}
      <div className="hidden md:block bg-white border border-slate-200/80 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs tabular-nums">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th
                  rowSpan={2}
                  className="sticky left-0 z-20 bg-slate-900 text-left px-3 py-2.5 font-semibold border-r border-slate-700 min-w-[260px]"
                >
                  Indikator KPI NPL Sr. Staff
                </th>
                <th
                  rowSpan={2}
                  className="px-2.5 py-2.5 text-center font-semibold border-r border-slate-700 whitespace-nowrap"
                >
                  Bobot
                </th>
                {visibleMonths.map((m) => (
                  <th
                    key={m}
                    colSpan={2}
                    className="px-2 py-2 text-center font-semibold border-r border-slate-700 last:border-r-0"
                  >
                    {m}
                  </th>
                ))}
              </tr>
              <tr className="bg-slate-800 text-slate-200 text-[10.5px]">
                {visibleMonths.map((m) => (
                  <React.Fragment key={`${m}-sub`}>
                    <th className="px-1.5 py-1.5 text-center font-medium border-r border-slate-700/70">
                      YTD %
                    </th>
                    <th className="px-1.5 py-1.5 text-center font-medium border-r border-slate-700 last:border-r-0">
                      Val
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {NPL_STAFF_GROUPS.map((group) => (
                <React.Fragment key={group.id}>
                  <tr className="bg-slate-100/90 border-y border-slate-200">
                    <td
                      colSpan={2 + visibleMonths.length * 2}
                      className="sticky left-0 px-3 py-1.5 font-bold text-[11px] uppercase tracking-wider text-slate-700"
                    >
                      {group.title}{' '}
                      <span className="font-normal text-slate-500">({group.weightLabel})</span>
                    </td>
                  </tr>
                  {group.items.map((item) => {
                    const isClickable = group.section === 'goals';
                    return (
                      <tr
                        key={item.key}
                        onClick={() => isClickable && setSelectedMetric(item.key)}
                        className={cn(
                          'border-b border-slate-100 transition-colors',
                          isClickable ? 'hover:bg-sky-50/50 cursor-pointer' : 'hover:bg-slate-50/70'
                        )}
                      >
                        <td className="sticky left-0 z-10 bg-white px-3 py-2 border-r border-slate-200/80">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                              {item.code}
                            </span>
                            <span className="font-medium text-slate-800">{item.label}</span>
                          </div>
                        </td>
                        <td className="px-2.5 py-2 text-center text-slate-500 font-medium border-r border-slate-200/80 whitespace-nowrap">
                          {item.weight}
                        </td>
                        {visibleMonths.map((m) => {
                          const cell = monthlyData[m]?.[item.key];
                          return (
                            <React.Fragment key={`${item.key}-${m}`}>
                              <td
                                className={cn(
                                  'px-1.5 py-2 text-center border-r border-slate-100',
                                  cell ? getAchColorClass(cell) : 'text-slate-300'
                                )}
                                title={
                                  cell?.isBlankSlot
                                    ? 'Slot input kosong (belum diisi)'
                                    : cell?.monthlyPct !== null && cell?.monthlyPct !== undefined
                                      ? `Bulanan: ${cell.monthlyPct.toFixed(1)}% · YTD: ${formatPct(cell.ytdPct)}`
                                      : 'Belum ada data'
                                }
                              >
                                {cell?.isBlankSlot ? '·' : formatPct(cell?.achPct ?? null)}
                              </td>
                              <td className="px-1.5 py-2 text-center text-slate-700 font-medium border-r border-slate-200/70 last:border-r-0">
                                {cell?.isBlankSlot ? '·' : formatVal(cell?.value ?? null)}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    );
                  })}
                </React.Fragment>
              ))}

              {/* TOTAL SCORE ROW */}
              <tr className="bg-slate-900 text-white font-bold">
                <td className="sticky left-0 z-10 bg-slate-900 px-3 py-2.5 border-r border-slate-700">
                  TOTAL SCORE (Goals 80% + Behavior 20%)
                </td>
                <td className="px-2.5 py-2.5 text-center border-r border-slate-700">100%</td>
                {visibleMonths.map((m) => {
                  const tot = monthlyData[m]?.totalScore ?? 0;
                  return (
                    <td
                      key={`tot-${m}`}
                      colSpan={2}
                      className="px-2 py-2.5 text-center border-r border-slate-700 last:border-r-0 text-sm"
                    >
                      {tot > 0 ? tot.toFixed(2) : '—'}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Compact View */}
      <div className="md:hidden space-y-3">
        <div className="bg-white border border-slate-200/80 rounded-xl p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setMobileMode('month')}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer',
                mobileMode === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              )}
            >
              Bulanan
            </button>
            <button
              type="button"
              onClick={() => setMobileMode('quarter')}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer',
                mobileMode === 'quarter' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              )}
            >
              Kuartal
            </button>
          </div>

          {mobileMode === 'month' ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={() => setMobileMonth(MONTHS[(mobileMonthIdx + 11) % 12])}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-bold text-slate-900 min-w-[72px] text-center">
                {NPL_MONTHS_ID[mobileMonthIdx]}
              </span>
              <button
                type="button"
                aria-label="Bulan berikutnya"
                onClick={() => setMobileMonth(MONTHS[(mobileMonthIdx + 1) % 12])}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <select
              aria-label="Pilih kuartal"
              value={mobileQuarter}
              onChange={(e) => setMobileQuarter(e.target.value as KPIQuarterId)}
              className="px-2.5 py-1 border border-slate-200 rounded-lg text-xs font-semibold bg-white"
            >
              {(Object.keys(QUARTER_LABELS) as KPIQuarterId[]).map((q) => (
                <option key={q} value={q}>
                  {q} ({QUARTER_LABELS[q]})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl divide-y divide-slate-100">
          {(mobileMode === 'month' ? [mobileMonth] : mobileQuarterMonths).map((m) => {
            const mKpi = monthlyData[m] || activeMobileData;
            return (
              <div key={m} className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    {mKpi.monthLabelId} {selectedYear}
                  </span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    Total: {mKpi.totalScore > 0 ? mKpi.totalScore.toFixed(2) : '—'}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {NPL_STAFF_INDICATOR_SPECS.map((spec) => {
                    const cell = mKpi[spec.key];
                    return (
                      <button
                        key={spec.key}
                        type="button"
                        onClick={() => setSelectedMetric(spec.key)}
                        className="w-full flex items-center justify-between text-left py-1 px-2 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-mono text-[10px] font-bold text-slate-500 mr-1.5">
                            {spec.code}
                          </span>
                          <span className="text-xs text-slate-700">{spec.label}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className={cn('text-xs', getAchColorClass(cell))}>
                            {cell.isBlankSlot ? 'Kosong' : formatPct(cell.achPct)}
                          </span>
                          <span className="text-xs font-semibold text-slate-800 w-10 text-right">
                            {cell.isBlankSlot ? '—' : formatVal(cell.value)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Indicator Detail Inspection Drawer */}
      {selectedMetric && selectedMetricSpec && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail ${selectedMetricSpec.label}`}
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setSelectedMetric(null)}
        >
          <div
            className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-sky-800 bg-sky-100 px-2 py-0.5 rounded">
                    {selectedMetricSpec.code}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">
                    {selectedMetricSpec.label}
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {selectedMetricSpec.groupTitle} · Bobot {selectedMetricSpec.weightPct}% (dari 80% Goals)
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup panel detail indikator"
                onClick={() => setSelectedMetric(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {/* Monthly YTD breakdown */}
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full border-collapse tabular-nums">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600 text-[11px]">
                      <th className="px-3 py-2 text-left">Bulan</th>
                      <th className="px-3 py-2 text-center">Bulanan</th>
                      <th className="px-3 py-2 text-center">YTD</th>
                      <th className="px-3 py-2 text-center">Value</th>
                      <th className="px-3 py-2 text-left">Ringkasan Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {MONTHS.map((m, idx) => {
                      const kpiM = monthlyData[m];
                      const cell = kpiM[selectedMetric];
                      const mSup = getMonthSupportData(manualKPIs, employeePicKey, selectedYear, m);
                      let summary = '';
                      if (selectedMetric === 'timelineAccuracy' || selectedMetric === 'closedProject') {
                        summary = `${kpiM.closedCount} closed project`;
                      } else if (selectedMetric === 'recommendation') {
                        summary = `${kpiM.recommendationCount} dokumen SI/LHP`;
                      } else if (selectedMetric === 'productivity') {
                        summary =
                          kpiM.workingDays !== null
                            ? `MAX(${kpiM.recommendationCount}, ${kpiM.closedCount}) / ${kpiM.workingDays} HK = ${kpiM.productivityRatioPct?.toFixed(1) ?? '0.0'}%`
                            : 'Belum ada data';
                      } else if (selectedMetric === 'kaizen') {
                        summary = cell.isBlankSlot
                          ? 'Slot kosong (belum diisi)'
                          : `${kpiM.kaizenCount} Kaizen`;
                      } else if (selectedMetric === 'sla') {
                        summary = cell.isBlankSlot
                          ? 'Slot kosong (belum diisi)'
                          : `${kpiM.slaCount} aktivitas SLA`;
                      } else if (selectedMetric === 'sensoryQuality') {
                        summary = cell.isBlankSlot
                          ? 'Slot kosong (belum diisi)'
                          : `${kpiM.sensoryTestCount} uji sensori`;
                      } else if (selectedMetric === 'reportAccuracy') {
                        summary = `${kpiM.reportDocCount} dokumen laporan`;
                      } else if (selectedMetric === 'systemCompliance') {
                        summary = `${kpiM.closedCount} project (${mSup?.nplStaff ? '11 tahapan NPL' : 'Tracker'})`;
                      } else if (selectedMetric === 'complain') {
                        summary =
                          kpiM.complainCount !== null ? `${kpiM.complainCount} complain` : '—';
                      } else if (selectedMetric === 'documentation') {
                        summary = `Periode audit ${kpiM.auditPeriod}`;
                      }
                      return (
                        <tr key={m} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-semibold text-slate-800">
                            {NPL_MONTHS_ID[idx]}
                          </td>
                          <td className="px-3 py-2 text-center text-slate-600">
                            {cell.isBlankSlot ? 'Kosong' : formatPct(cell.monthlyPct)}
                          </td>
                          <td className={cn('px-3 py-2 text-center', getAchColorClass(cell))}>
                            {cell.isBlankSlot ? 'Kosong' : formatPct(cell.ytdPct)}
                          </td>
                          <td className="px-3 py-2 text-center font-semibold text-slate-800">
                            {cell.isBlankSlot ? '—' : formatVal(cell.value)}
                          </td>
                          <td className="px-3 py-2 text-slate-600">{summary}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Project list when inspecting BR1a / BR1c / BP1a */}
              {(selectedMetric === 'timelineAccuracy' ||
                selectedMetric === 'closedProject' ||
                selectedMetric === 'systemCompliance') && (
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-800">
                    Daftar Project Closed ({closedRows.length})
                  </h4>
                  {closedRows.length === 0 ? (
                    <p className="text-slate-400">Belum ada project selesai di tahun {selectedYear}.</p>
                  ) : (
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-80 overflow-y-auto">
                      {closedRows.map((row) => (
                        <div key={row.project.id} className="px-3 py-2 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800">
                              {row.seqNo}. {row.project.namaProject}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {row.monthLabelId} · {row.projectType} · Target {row.targetDate || '—'} · Aktual {row.actualDate || '—'}
                            </div>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            {selectedMetric === 'systemCompliance' ? (
                              <span
                                className={cn(
                                  'font-bold px-2 py-0.5 rounded',
                                  row.complianceIndex >= 1
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                                )}
                              >
                                {(row.complianceIndex * 100).toFixed(1)}% ({row.complianceStages.length} tahap)
                              </span>
                            ) : (
                              <span
                                className={cn(
                                  'font-bold px-2 py-0.5 rounded',
                                  row.timelineIndex === 1
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-rose-50 text-rose-700'
                                )}
                              >
                                Indeks {row.timelineIndex}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Bi-monthly audit breakdown when inspecting BP1c */}
              {selectedMetric === 'documentation' && (
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-800">Audit Dokumentasi per 2 Bulan</h4>
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {NPL_AUDIT_PERIODS.map((pDef) => {
                      const mSup = getMonthSupportData(
                        manualKPIs,
                        employeePicKey,
                        selectedYear,
                        pDef.startMonthKey
                      );
                      const audits = (mSup?.nplStaff?.docAudits || []).filter(
                        (a) => a.period === pDef.key
                      );
                      return (
                        <div key={pDef.key} className="px-3 py-2 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-800">{pDef.label}</div>
                            <div className="text-[11px] text-slate-500">
                              {audits.length > 0
                                ? audits.map((a) => a.auditName).join(' · ')
                                : 'Belum ada catatan audit spesifik'}
                            </div>
                          </div>
                          <span className="font-bold text-emerald-700 tabular-nums">
                            {formatPct(monthlyData[pDef.startMonthKey]?.documentation.monthlyPct ?? null)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
