import React, { useMemo, useEffect, useRef, useState, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Layers, RotateCcw, Upload } from 'lucide-react';
import { Project, EmployeeSupportData, Section, UserAccount } from '../types';
import { buildCumulativeMonthlyKPI, cn, getMasterPICs, getWibDateParts, MONTHS } from '../utils';
import {
  filterEmployeesBySection,
  formatEmployeeLabelWithSection,
  getEmployeeSectionOptions,
  getUserByPicKey,
} from '../auth/users';
import { isSectionHeadUser } from '../sectionHeadKpi';
import { isImpStaffUser } from '../impStaffKpi';
import { isRtlStaffUser } from '../rtlStaffKpi';
import { isRtlSectionHeadUser } from '../rtlSectionHeadKpi';
import { isNplStaffUser } from '../nplStaffKpi';
import { resolveEffectiveKPIProjects } from '../ippReconcile';
import { SectionHeadPerformanceView } from './SectionHeadPerformanceView';
import { ImpStaffPerformanceView } from './ImpStaffPerformanceView';
import { RtlStaffPerformanceView } from './RtlStaffPerformanceView';
import { RtlSectionHeadPerformanceView } from './RtlSectionHeadPerformanceView';
import { NplStaffPerformanceView } from './NplStaffPerformanceView';
import { ExportDropdown, ExportDropdownItem } from './ExportDropdown';
import {
  KPIPeriodRange,
  KPIQuarterId,
  KPI_PERIOD_MONTHS,
  KPI_QUARTER_MONTHS,
  getQuarterForMonthIndex,
  selectDefaultEmployeeWithData,
} from '../utils/kpiViewHelpers';
import { useFeedback } from './FeedbackProvider';

interface PerformanceKPIProps {
  projects: Project[];
  manualKPIs?: Record<string, EmployeeSupportData>;
  selectedYear: string;
  selectedEmployee: string;
  onSelectEmployee: (emp: string) => void;
  allowedEmployees?: string[];
  teamUsers?: UserAccount[];
  onOpenIPPExport?: () => void;
  onOpenIPPImport?: () => void;
  onClearKPISnapshot?: (picKey: string, year: string) => void | Promise<void>;
  onExport?: (format: 'excel' | 'pdf') => void;
  isExporting?: boolean;
}

type IndicatorKey =
  | 'timeline'
  | 'benefit'
  | 'sensoric'
  | 'speed'
  | 'prod'
  | 'imp'
  | 'sla'
  | 'comp'
  | 'basic'
  | 'doc'
  | 'resp'
  | 'pos'
  | 'exc'
  | 'compas'
  | 'team';

interface IndicatorGroup {
  id: string;
  section: 'goals' | 'behavior';
  title: string;
  weightLabel: string;
  items: { label: string; weight: string; mobileWeight?: string; k: IndicatorKey }[];
}

const INDICATOR_GROUPS: IndicatorGroup[] = [
  {
    id: 'business-result',
    section: 'goals',
    title: 'Business Result',
    weightLabel: '50%',
    items: [
      { label: 'Timeline Accuracy', weight: '15%', k: 'timeline' },
      { label: 'Benefit', weight: '15%', k: 'benefit' },
      { label: 'Sensoric Test level', weight: '10%', k: 'sensoric' },
      { label: 'Speed', weight: '10%', k: 'speed' },
    ],
  },
  {
    id: 'productivity',
    section: 'goals',
    title: 'Productivity',
    weightLabel: '20%',
    items: [
      { label: 'Productivity level', weight: '10%', k: 'prod' },
      { label: 'Improvement level', weight: '5%', k: 'imp' },
      { label: 'SLA', weight: '5%', k: 'sla' },
    ],
  },
  {
    id: 'business-process',
    section: 'goals',
    title: 'Business Process',
    weightLabel: '30%',
    items: [
      { label: 'Sistem Compliance', weight: '10%', k: 'comp' },
      { label: 'Basic Principle', weight: '10%', k: 'basic' },
      { label: 'Documentation', weight: '10%', k: 'doc' },
    ],
  },
  {
    id: 'behavior',
    section: 'behavior',
    title: 'Behavior Review',
    weightLabel: '20%',
    items: [
      { label: 'Responsiveness', weight: '20% (of 20%)', mobileWeight: '4%', k: 'resp' },
      { label: 'Positivity', weight: '20% (of 20%)', mobileWeight: '4%', k: 'pos' },
      { label: 'Excellence', weight: '20% (of 20%)', mobileWeight: '4%', k: 'exc' },
      { label: 'Compassion', weight: '20% (of 20%)', mobileWeight: '4%', k: 'compas' },
      { label: 'Teamwork', weight: '20% (of 20%)', mobileWeight: '4%', k: 'team' },
    ],
  },
];

const PERIOD_TAB_META: { id: KPIPeriodRange; label: string; title: string }[] = [
  { id: 'ALL', label: 'Full Year', title: 'Setahun penuh (Jan–Des), skor kumulatif YTD' },
  { id: 'Q1', label: 'Q1', title: 'Kuartal 1 (Jan–Mar), skor kumulatif YTD' },
  { id: 'Q2', label: 'Q2', title: 'Kuartal 2 (Apr–Jun), skor kumulatif YTD' },
  { id: 'Q3', label: 'Q3', title: 'Kuartal 3 (Jul–Sep), skor kumulatif YTD' },
  { id: 'Q4', label: 'Q4', title: 'Kuartal 4 (Okt–Des), skor kumulatif YTD' },
  { id: 'H1', label: 'H1', title: 'Semester 1 (Jan–Jun), skor kumulatif YTD' },
  { id: 'H2', label: 'H2', title: 'Semester 2 (Jul–Des), skor kumulatif YTD' },
];

const QUARTER_LABELS: Record<KPIQuarterId, string> = {
  Q1: 'Jan–Mar',
  Q2: 'Apr–Jun',
  Q3: 'Jul–Sep',
  Q4: 'Okt–Des',
};

function getAchColorClass(rawAch: string): string {
  const num = parseFloat(String(rawAch).replace(/[^0-9.-]/g, ''));
  if (Number.isNaN(num) || num <= 0) return 'text-slate-400 font-normal';
  if (num >= 80) return 'text-emerald-700 font-semibold';
  if (num >= 50) return 'text-amber-700 font-semibold';
  return 'text-rose-600 font-semibold';
}

function getScoreTone(score: number): {
  text: string;
  bar: string;
  label: string;
} {
  if (score >= 80) {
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

export function PerformanceKPI({
  projects,
  manualKPIs = {},
  selectedYear,
  selectedEmployee,
  onSelectEmployee,
  allowedEmployees,
  teamUsers,
  onOpenIPPExport,
  onOpenIPPImport,
  onClearKPISnapshot,
  onExport,
  isExporting = false,
}: PerformanceKPIProps) {
  const { showToast, confirm } = useFeedback();
  const [isClearingSnapshot, setIsClearingSnapshot] = useState(false);
  const currentMonthIdx = getWibDateParts().monthIndex;
  const currentMonthName = MONTHS[currentMonthIdx] || 'Jan';

  // Desktop period filter
  const [periodRange, setPeriodRange] = useState<KPIPeriodRange>('ALL');
  // Mobile card view state (1 month or 1 quarter)
  const [mobileMode, setMobileMode] = useState<'month' | 'quarter'>('month');
  const [mobileMonth, setMobileMonth] = useState<string>(currentMonthName);
  const [mobileQuarter, setMobileQuarter] = useState<KPIQuarterId>(() =>
    getQuarterForMonthIndex(currentMonthIdx)
  );

  // Sticky column horizontal scroll shadow state (Desktop table)
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const [isScrolledX, setIsScrolledX] = useState(false);

  const allEmployees = useMemo(
    () =>
      allowedEmployees && allowedEmployees.length > 0
        ? allowedEmployees
        : getMasterPICs(projects),
    [allowedEmployees, projects]
  );

  const sectionOptions = useMemo(
    () => getEmployeeSectionOptions(allEmployees, teamUsers),
    [allEmployees, teamUsers]
  );
  const showSectionFilter = sectionOptions.length > 2;
  const [sectionFilter, setSectionFilter] = useState<Section>('All');

  const activeSectionFilter: Section =
    showSectionFilter && sectionOptions.includes(sectionFilter) ? sectionFilter : 'All';

  const employees = useMemo(
    () =>
      showSectionFilter
        ? filterEmployeesBySection(allEmployees, activeSectionFilter, teamUsers)
        : allEmployees,
    [showSectionFilter, allEmployees, activeSectionFilter, teamUsers]
  );

  const smartDefaultEmployee = useMemo(
    () =>
      selectDefaultEmployeeWithData({
        employees,
        projects,
        manualKPIs,
        selectedYear,
        currentSection: activeSectionFilter,
      }),
    [employees, projects, manualKPIs, selectedYear, activeSectionFilter]
  );

  const visibleMonths = KPI_PERIOD_MONTHS[periodRange];

  useEffect(() => {
    if (employees.length > 0 && (!selectedEmployee || !employees.includes(selectedEmployee))) {
      onSelectEmployee(smartDefaultEmployee || employees[0]);
    }
  }, [employees, selectedEmployee, smartDefaultEmployee, onSelectEmployee]);

  const handleSectionFilterChange = (nextSection: Section) => {
    setSectionFilter(nextSection);
    const nextEmployees = filterEmployeesBySection(allEmployees, nextSection, teamUsers);
    if (nextEmployees.length === 0) return;
    const nextDefault = selectDefaultEmployeeWithData({
      employees: nextEmployees,
      projects,
      manualKPIs,
      selectedYear,
      currentSection: nextSection,
    });
    onSelectEmployee(nextDefault || nextEmployees[0]);
  };

  const activeEmployee =
    selectedEmployee && employees.includes(selectedEmployee)
      ? selectedEmployee
      : smartDefaultEmployee || employees[0] || '';

  const activeUserAccount = useMemo(
    () => (activeEmployee ? getUserByPicKey(activeEmployee, teamUsers) : undefined),
    [activeEmployee, teamUsers]
  );

  const isActiveRtlSectionHead = isRtlSectionHeadUser(activeUserAccount);
  const isActiveRtlStaff = isRtlStaffUser(activeUserAccount);
  const isActiveSectionHead = !isActiveRtlSectionHead && isSectionHeadUser(activeUserAccount);
  const isActiveImpStaff = isImpStaffUser(activeUserAccount);
  const isActiveNplStaff = isNplStaffUser(activeUserAccount);

  const { projects: effectiveProjects, snapshotInfo } = useMemo(
    () =>
      resolveEffectiveKPIProjects(projects, activeEmployee, manualKPIs, selectedYear, {
        isSectionHead: isActiveSectionHead || isActiveRtlSectionHead,
      }),
    [projects, activeEmployee, manualKPIs, selectedYear, isActiveSectionHead, isActiveRtlSectionHead]
  );

  const dataByMonth = useMemo(() => {
    return buildCumulativeMonthlyKPI(effectiveProjects, activeEmployee, manualKPIs, selectedYear);
  }, [effectiveProjects, activeEmployee, manualKPIs, selectedYear]);

  const handleClearSnapshot = async () => {
    if (!onClearKPISnapshot || !activeEmployee || selectedYear === 'All' || isClearingSnapshot) return;
    const ok = await confirm({
      tone: 'danger',
      title: 'Hapus Snapshot Excel IPP?',
      description:
        'Data snapshot proyek IPP untuk karyawan ini pada tahun terpilih akan dihapus, dan perhitungan KPI akan kembali menggunakan data live dari Project Hub.',
      detail: `${activeEmployee} · Tahun ${selectedYear}`,
      confirmLabel: 'Ya, Hapus Snapshot',
      cancelLabel: 'Batal',
    });
    if (!ok) return;

    setIsClearingSnapshot(true);
    try {
      await onClearKPISnapshot(activeEmployee, selectedYear);
      showToast({
        tone: 'success',
        title: 'KPI dikembalikan ke data Project Hub',
        description: `Snapshot IPP ${activeEmployee} (${selectedYear}) telah dihapus.`,
      });
    } finally {
      setIsClearingSnapshot(false);
    }
  };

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
  }, [periodRange, activeEmployee, updateScrollShadow]);

  const stickyShadowClass = isScrolledX
    ? 'shadow-[6px_0_12px_-4px_rgba(15,23,42,0.14)]'
    : '';

  const mobileMonthIndex = Math.max(0, MONTHS.indexOf(mobileMonth));
  const activeMobileMonthData = dataByMonth[mobileMonth] || dataByMonth[MONTHS[0]];
  const mobileQuarterMonths = KPI_QUARTER_MONTHS[mobileQuarter];
  const mobileMonthTone = getScoreTone(activeMobileMonthData.totalScoreNum);

  const mobileMonthButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (mobileMode !== 'month') return;
    const activeBtn = mobileMonthButtonRefs.current[mobileMonth];
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
    }
  }, [mobileMonth, mobileMode]);

  const handleStepMobileMonth = (delta: number) => {
    const nextIdx = (mobileMonthIndex + delta + MONTHS.length) % MONTHS.length;
    setMobileMonth(MONTHS[nextIdx]);
  };

  return (
    <div className="flex-1 overflow-hidden flex flex-col min-h-0 w-full bg-[#F8F9FB]">
      {/* Top Toolbar: Desktop Quarter/Period Tabs + Employee Selector + Export IPP */}
      <div
        data-tour="kpi-actions"
        className="bg-white border-b border-slate-200/80 px-3.5 sm:px-6 shrink-0"
      >
        <div
          data-tour="kpi-score-summary"
          className="min-h-[48px] flex flex-col md:flex-row md:items-center justify-between gap-2"
        >
          {/* Desktop Period Tabs (md+) */}
          <div className="hidden md:flex items-center gap-5 overflow-x-auto -mb-px">
            <div
              role="tablist"
              aria-label="Filter kuartal dan periode KPI"
              className="flex items-center gap-4 lg:gap-5"
            >
              {PERIOD_TAB_META.map((tab) => {
                const isSelected = periodRange === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    title={tab.title}
                    onClick={() => setPeriodRange(tab.id)}
                    className={cn(
                      'relative h-12 inline-flex items-center text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                      isSelected
                        ? 'font-semibold text-slate-900'
                        : 'font-medium text-slate-500 hover:text-slate-800'
                    )}
                  >
                    {tab.label}
                    {isSelected && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D9232E] rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Controls (Section + Employee Selector + Import/Export — responsive 2-row on mobile, single row on desktop) */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-end gap-2 py-2 md:py-0">
            <span
              className="text-xs text-slate-500 hidden 2xl:inline tabular-nums shrink-0"
              title={
                isActiveRtlSectionHead
                  ? 'Skor Section Head RTL dihitung kumulatif penuh Jan–Des tanpa reset Juli'
                  : isActiveSectionHead
                  ? 'Skor Section Head dihitung kumulatif per semester (Jan–Jun & Jul–Des, reset Juli)'
                  : isActiveNplStaff
                  ? 'Skor NPL Sr. Staff dihitung kumulatif YTD Jan–Des (11 indikator Goals 80% + Behavior 20%)'
                  : 'Setiap kolom bulan menunjukkan skor rata-rata kumulatif sejak Januari hingga bulan tersebut (YTD)'
              }
            >
              {isActiveRtlSectionHead
                ? 'Kumulatif Jan–Des (Tanpa Reset Juli)'
                : isActiveSectionHead
                ? 'Kumulatif Semester (Reset Juli)'
                : isActiveNplStaff
                ? 'NPL Sr. Staff · Kumulatif YTD Jan–Des'
                : 'Kumulatif YTD s.d. bulan terkait'}{' '}
              · {selectedYear === 'All' ? 'Semua Tahun' : `Tahun ${selectedYear}`}
            </span>

            {/* Row 1 on mobile / inline on md+: Section filter + mobile Import/Export */}
            <div className="flex items-center justify-between md:justify-end gap-2 min-w-0">
              {showSectionFilter && (
                <div className="flex items-center gap-1.5 min-w-0 flex-1 md:flex-initial shrink-0">
                  <label
                    htmlFor="kpi-section-filter"
                    className="hidden sm:inline text-xs font-medium text-slate-500 shrink-0"
                  >
                    Section
                  </label>
                  <select
                    id="kpi-section-filter"
                    data-testid="kpi-section-filter"
                    aria-label="Filter Section KPI"
                    value={activeSectionFilter}
                    onChange={(e) => handleSectionFilterChange(e.target.value as Section)}
                    className="w-full md:w-auto px-2.5 py-1.5 border border-slate-200/80 rounded-lg text-xs font-medium text-slate-700 bg-white hover:border-slate-300 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 cursor-pointer"
                  >
                    {sectionOptions.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec === 'All' ? 'Semua Section' : `Section ${sec}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex md:hidden items-center gap-1.5 shrink-0">
                {onOpenIPPImport && (
                  <button
                    type="button"
                    onClick={onOpenIPPImport}
                    data-testid="kpi-toolbar-import-ipp-mobile"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#D9232E]" />
                    <span>Import</span>
                  </button>
                )}
                {(onOpenIPPExport || onExport) && (
                  <ExportDropdown
                    label="Export KPI"
                    mobileLabel="Export"
                    testId="kpi-toolbar-export-mobile"
                    isExporting={isExporting}
                    items={[
                      ...(onOpenIPPExport || onExport
                        ? [
                            {
                              id: 'kpi-excel-m',
                              label: 'Export IPP KPI (Excel)',
                              description: 'Template IPP bulanan & tahunan',
                              icon: 'excel',
                              onClick: () =>
                                onOpenIPPExport ? onOpenIPPExport() : onExport?.('excel'),
                            } as ExportDropdownItem,
                          ]
                        : []),
                      ...(onExport
                        ? [
                            {
                              id: 'kpi-pdf-m',
                              label: 'Export KPI (PDF)',
                              description: 'Ringkasan skor karyawan aktif',
                              icon: 'pdf',
                              onClick: () => onExport('pdf'),
                            } as ExportDropdownItem,
                          ]
                        : []),
                    ]}
                  />
                )}
              </div>
            </div>

            {/* Row 2 on mobile / inline on md+: Full-width PIC selector + desktop Import/Export */}
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0 flex-1 md:flex-initial">
                <label
                  htmlFor="kpi-employee-select"
                  className="text-xs font-medium text-slate-500 shrink-0"
                >
                  PIC
                </label>
                {employees.length <= 1 ? (
                  <div
                    id="kpi-employee-select"
                    className="w-full md:w-auto px-3 py-1.5 border border-slate-200/80 rounded-lg text-xs font-semibold text-slate-800 bg-slate-50/70 truncate"
                  >
                    {activeEmployee
                      ? formatEmployeeLabelWithSection(activeEmployee, teamUsers)
                      : '—'}
                  </div>
                ) : (
                  <select
                    id="kpi-employee-select"
                    data-testid="kpi-employee-select"
                    value={activeEmployee}
                    onChange={(e) => onSelectEmployee(e.target.value)}
                    className="w-full md:w-auto min-w-0 max-w-full md:max-w-[230px] px-3 py-1.5 border border-slate-200/80 rounded-lg text-xs font-medium text-slate-700 bg-white hover:border-slate-300 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 cursor-pointer truncate"
                  >
                    {employees.map((emp) => (
                      <option key={emp} value={emp}>
                        {formatEmployeeLabelWithSection(emp, teamUsers)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="hidden md:flex items-center gap-2 shrink-0">
                {onOpenIPPImport && (
                  <button
                    type="button"
                    onClick={onOpenIPPImport}
                    data-testid="kpi-toolbar-import-ipp"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#D9232E]" />
                    <span>Import IPP</span>
                  </button>
                )}
                {(onOpenIPPExport || onExport) && (
                  <ExportDropdown
                    label="Export KPI"
                    mobileLabel="Export"
                    testId="kpi-toolbar-export"
                    isExporting={isExporting}
                    items={[
                      ...(onOpenIPPExport || onExport
                        ? [
                            {
                              id: 'kpi-excel',
                              label: 'Export IPP KPI (Excel)',
                              description: 'Template IPP bulanan & tahunan',
                              icon: 'excel',
                              onClick: () =>
                                onOpenIPPExport ? onOpenIPPExport() : onExport?.('excel'),
                            } as ExportDropdownItem,
                          ]
                        : []),
                      ...(onExport
                        ? [
                            {
                              id: 'kpi-pdf',
                              label: 'Export KPI (PDF)',
                              description: 'Ringkasan skor karyawan aktif',
                              icon: 'pdf',
                              onClick: () => onExport('pdf'),
                            } as ExportDropdownItem,
                          ]
                        : []),
                    ]}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {snapshotInfo.isActive && (
        <div
          data-testid="kpi-snapshot-banner"
          className="bg-amber-50/85 border-b border-amber-200/80 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span className="truncate">
              Menampilkan skor dari <strong>Snapshot Excel IPP</strong> (
              {snapshotInfo.meta?.totalProjects ?? snapshotInfo.snapshotProjects.length} proyek
              {snapshotInfo.meta?.sourceFileName ? ` · ${snapshotInfo.meta.sourceFileName}` : ''}) — Project Hub tidak diubah.
            </span>
          </div>
          {onClearKPISnapshot && selectedYear !== 'All' && (
            <button
              type="button"
              disabled={isClearingSnapshot}
              onClick={handleClearSnapshot}
              data-testid="kpi-clear-snapshot-btn"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 text-[11px] font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isClearingSnapshot ? 'Mengembalikan...' : 'Gunakan Data Project Hub'}</span>
            </button>
          )}
        </div>
      )}

      {isActiveRtlSectionHead && activeUserAccount ? (
        <div className="flex-1 overflow-y-auto min-h-0 px-3.5 sm:px-6 py-4">
          <RtlSectionHeadPerformanceView
            projects={effectiveProjects}
            manualKPIs={manualKPIs}
            sectionHeadUser={activeUserAccount}
            teamUsers={teamUsers || []}
            selectedYear={selectedYear}
            periodRange={periodRange}
          />
        </div>
      ) : isActiveRtlStaff ? (
        <div className="flex-1 overflow-y-auto min-h-0 px-3.5 sm:px-6 py-4">
          <RtlStaffPerformanceView
            projects={effectiveProjects}
            manualKPIs={manualKPIs}
            employeePicKey={activeEmployee}
            employeeUser={activeUserAccount}
            selectedYear={selectedYear}
            periodRange={periodRange}
          />
        </div>
      ) : isActiveSectionHead && activeUserAccount ? (
        <SectionHeadPerformanceView
          projects={effectiveProjects}
          manualKPIs={manualKPIs}
          sectionHeadUser={activeUserAccount}
          teamUsers={teamUsers || []}
          selectedYear={selectedYear}
          periodRange={periodRange}
        />
      ) : isActiveImpStaff ? (
        <ImpStaffPerformanceView
          projects={effectiveProjects}
          manualKPIs={manualKPIs}
          employeePicKey={activeEmployee}
          employeeUser={activeUserAccount}
          selectedYear={selectedYear}
          periodRange={periodRange}
        />
      ) : isActiveNplStaff ? (
        <NplStaffPerformanceView
          projects={effectiveProjects}
          manualKPIs={manualKPIs}
          employeePicKey={activeEmployee}
          employeeUser={activeUserAccount}
          selectedYear={selectedYear}
          periodRange={periodRange}
        />
      ) : (
      <>
      {/* MOBILE CARD EXPERIENCE (< md): Zero 39-column horizontal scroll */}
      <div
        data-testid="kpi-mobile-cards"
        className="block md:hidden flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5"
      >
        <div className="space-y-3.5 pb-4">
        {/* Mode Switcher: 1 Bulan vs 1 Kuartal */}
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

            <span className="text-[11px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
              YTD · {selectedYear === 'All' ? 'Semua' : selectedYear}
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
              <div className="relative flex-1 min-w-0">
                <div className="overflow-x-auto flex items-center gap-1 py-0.5 px-2">
                  {MONTHS.map((month) => {
                    const isSelected = mobileMonth === month;
                    const isCurrent = month === currentMonthName;
                    return (
                      <button
                        key={month}
                        ref={(el) => {
                          mobileMonthButtonRefs.current[month] = el;
                        }}
                        type="button"
                        onClick={() => setMobileMonth(month)}
                        aria-pressed={isSelected}
                        className={cn(
                          'px-2.5 h-8 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                          isSelected
                            ? 'bg-[#D9232E] text-white'
                            : isCurrent
                            ? 'bg-[#FEF2F2] text-[#B91C26] border border-[#FECACA]'
                            : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                        )}
                      >
                        {month}
                      </button>
                    );
                  })}
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-0 bottom-0 w-3 bg-gradient-to-r from-white to-transparent"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 top-0 bottom-0 w-3 bg-gradient-to-l from-white to-transparent"
                />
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

        {/* Mobile Total Score Summary Card */}
        {mobileMode === 'month' ? (
          <section className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Total Final Score · YTD s.d. {mobileMonth}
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
              <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                Bobot 100%
              </span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all duration-300', mobileMonthTone.bar)}
                style={{
                  width: `${Math.min(100, Math.max(0, activeMobileMonthData.totalScoreNum))}%`,
                }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Goals (80%): Business Result, Productivity, Business Process · Behavior Review (20%)
            </p>
          </section>
        ) : (
          <section className="bg-white border border-slate-200/80 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800">
                Total Final Score · {mobileQuarter} ({QUARTER_LABELS[mobileQuarter]})
              </p>
              <span className="text-[11px] text-slate-500">Kumulatif YTD</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {mobileQuarterMonths.map((month) => {
                const mData = dataByMonth[month];
                const tone = getScoreTone(mData.totalScoreNum);
                return (
                  <div
                    key={month}
                    className={cn(
                      'rounded-lg border p-2.5 text-center tabular-nums',
                      month === currentMonthName
                        ? 'border-[#FECACA] bg-[#FEF2F2]/60'
                        : 'border-slate-200/75 bg-slate-50/70'
                    )}
                  >
                    <div className="text-[11px] font-semibold text-slate-600">{month}</div>
                    <div className={cn('text-base font-bold mt-0.5', tone.text)}>
                      {mData.totalScore}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Mobile Grouped Indicator Cards */}
        {INDICATOR_GROUPS.map((group) => (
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
                  const metric = activeMobileMonthData[item.k];
                  return (
                    <div
                      key={item.k}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 leading-snug">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          Bobot {item.mobileWeight || item.weight} · Actual: {metric.act}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-sm font-bold text-slate-900 leading-tight">
                          {metric.val}
                        </div>
                        <div className={cn('text-[11px] mt-0.5', getAchColorClass(metric.ach))}>
                          {metric.ach}
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={item.k} className="px-4 py-3 space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">{item.label}</span>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        Bobot {item.mobileWeight || item.weight}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                      {mobileQuarterMonths.map((month) => {
                        const metric = dataByMonth[month][item.k];
                        return (
                          <div
                            key={month}
                            className="rounded-lg bg-slate-50/90 border border-slate-100 px-2 py-1.5 text-center"
                          >
                            <div className="text-[10px] font-medium text-slate-400">{month}</div>
                            <div className="text-xs font-bold text-slate-800 mt-0.5">
                              {metric.val}
                            </div>
                            <div className={cn('text-[10px]', getAchColorClass(metric.ach))}>
                              {metric.ach}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate mt-0.5">
                              {metric.act}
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

      {/* DESKTOP MATRIX TABLE (md+): Quarter Filter + Dynamic Sticky-Column Scroll Shadow */}
      <div className="hidden md:flex flex-1 p-4 lg:p-5 overflow-hidden flex-col min-h-0">
        {periodRange !== 'ALL' && (
          <div className="mb-2 px-1 text-[11px] text-slate-500">
            Menampilkan periode <strong className="font-semibold text-slate-700">{periodRange}</strong>{' '}
            ({visibleMonths[0]}–{visibleMonths[visibleMonths.length - 1]}) — setiap angka merupakan
            nilai kumulatif (YTD) dari Jan s.d. bulan terkait.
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
                      'px-4 py-2.5 border-r border-b border-slate-200/80 sticky left-0 z-20 bg-[#FAFAFC] min-w-[235px] text-[11px] font-semibold text-slate-500 transition-shadow duration-150',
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
                {/* Category 1: Goals */}
                <tr className="bg-[#FEF2F2]/70">
                  <td
                    className={cn(
                      'px-4 py-2 font-semibold text-[#991B1B] border-r border-slate-200/70 sticky left-0 z-10 bg-[#FFF5F5] min-w-[235px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Goals (80%)
                  </td>
                  <td className="bg-[#FEF2F2]/40" />
                  <td colSpan={visibleMonths.length * 3} className="bg-[#FEF2F2]/40" />
                </tr>

                {INDICATOR_GROUPS.filter((g) => g.section === 'goals').map((group) => (
                  <React.Fragment key={group.id}>
                    <tr className="bg-slate-50/80">
                      <td
                        className={cn(
                          'px-4 py-1.5 font-semibold text-slate-700 pl-6 border-r border-slate-200/70 sticky left-0 z-10 bg-slate-50 min-w-[235px] transition-shadow duration-150',
                          stickyShadowClass
                        )}
                      >
                        {group.title} ({group.weightLabel})
                      </td>
                      <td className="bg-slate-50/80" />
                      <td colSpan={visibleMonths.length * 3} className="bg-slate-50/80" />
                    </tr>
                    {group.items.map((item) => (
                      <tr key={item.k} className="hover:bg-slate-50/60 transition-colors">
                        <td
                          className={cn(
                            'px-4 py-2.5 pl-10 border-r border-slate-200/70 sticky left-0 z-10 bg-white text-slate-700 min-w-[235px] transition-shadow duration-150',
                            stickyShadowClass
                          )}
                        >
                          {item.label}
                        </td>
                        <td className="px-3 py-2.5 text-center border-r border-slate-100 text-slate-500 font-medium">
                          {item.weight}
                        </td>
                        {visibleMonths.map((month) => (
                          <React.Fragment key={month}>
                            <td className="px-3 py-2.5 text-center border-r border-slate-100 text-slate-600">
                              {dataByMonth[month][item.k].act}
                            </td>
                            <td
                              className={cn(
                                'px-3 py-2.5 text-center border-r border-slate-100',
                                getAchColorClass(dataByMonth[month][item.k].ach)
                              )}
                            >
                              {dataByMonth[month][item.k].ach}
                            </td>
                            <td className="px-3 py-2.5 text-center border-r border-slate-100 font-semibold text-slate-800">
                              {dataByMonth[month][item.k].val}
                            </td>
                          </React.Fragment>
                        ))}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}

                {/* Category 2: Behavior */}
                <tr className="bg-[#FFFBEB]">
                  <td
                    className={cn(
                      'px-4 py-2 font-semibold text-[#92400E] border-r border-slate-200/70 sticky left-0 z-10 bg-[#FFFBEB] min-w-[235px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Behavior Review (20%)
                  </td>
                  <td className="bg-[#FFFBEB]/60" />
                  <td colSpan={visibleMonths.length * 3} className="bg-[#FFFBEB]/60" />
                </tr>
                {INDICATOR_GROUPS.find((g) => g.section === 'behavior')!.items.map((item) => (
                  <tr key={item.k} className="hover:bg-slate-50/60 transition-colors">
                    <td
                      className={cn(
                        'px-4 py-2.5 pl-6 border-r border-slate-200/70 sticky left-0 z-10 bg-white text-slate-700 min-w-[235px] transition-shadow duration-150',
                        stickyShadowClass
                      )}
                    >
                      {item.label}
                    </td>
                    <td className="px-3 py-2.5 text-center border-r border-slate-100 font-medium text-slate-500">
                      {item.weight}
                    </td>
                    {visibleMonths.map((month) => (
                      <React.Fragment key={month}>
                        <td className="px-3 py-2.5 text-center border-r border-slate-100 text-slate-600">
                          {dataByMonth[month][item.k].act}
                        </td>
                        <td
                          className={cn(
                            'px-3 py-2.5 text-center border-r border-slate-100',
                            getAchColorClass(dataByMonth[month][item.k].ach)
                          )}
                        >
                          {dataByMonth[month][item.k].ach}
                        </td>
                        <td className="px-3 py-2.5 text-center border-r border-slate-100 font-semibold text-slate-800">
                          {dataByMonth[month][item.k].val}
                        </td>
                      </React.Fragment>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#F8F6F4] text-slate-900 font-semibold sticky bottom-0 z-20 shadow-[0_-1px_0_0_#cbd5e1]">
                <tr>
                  <td
                    className={cn(
                      'px-4 py-3 border-r border-slate-200/90 sticky left-0 bg-[#F8F6F4] text-right text-[11px] font-semibold uppercase tracking-wider text-slate-600 min-w-[235px] transition-shadow duration-150',
                      stickyShadowClass
                    )}
                  >
                    Total Final Score
                  </td>
                  <td className="px-3 py-3 text-center border-r border-slate-200/90 text-slate-700">
                    100%
                  </td>
                  {visibleMonths.map((month) => {
                    const score = dataByMonth[month].totalScoreNum;
                    const scoreColor =
                      score >= 80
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
                          className="px-3 py-3 text-right border-r border-slate-200/80 text-[11px] text-slate-400 font-medium"
                        >
                          Total
                        </td>
                        <td
                          className={cn(
                            'px-3 py-3 text-center border-r border-slate-200/90 text-[13px] font-bold',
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
      </>
      )}
    </div>
  );
}
