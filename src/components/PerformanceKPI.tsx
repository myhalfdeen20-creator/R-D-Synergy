import React, { useMemo, useEffect, useState, useCallback } from 'react';
import { Layers, RotateCcw, Upload } from 'lucide-react';
import { Project, EmployeeSupportData, Section, UserAccount } from '../types';
import { buildCumulativeMonthlyKPI, cn, getMasterPICs } from '../utils';
import {
  USER_ACCOUNTS,
  filterEmployeesBySection,
  formatEmployeeLabelWithSection,
  getEmployeeSectionOptions,
  getUserByPicKey,
  isRegisteredPic,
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
import {
  KpiMatrixCell,
  KpiMatrixGroup,
  KpiMatrixIndicatorItem,
  KpiMatrixMonthSummary,
  KpiMatrixView,
} from './KpiMatrixView';
import { buildMtppStaffIndicatorDetail } from '../utils/kpiDetailRows';
import { ExportDropdown, ExportDropdownItem } from './ExportDropdown';
import { KPIPeriodRange, selectDefaultEmployeeWithData } from '../utils/kpiViewHelpers';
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

type MtppIndicatorKey =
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

const MTPP_GROUPS: KpiMatrixGroup[] = [
  {
    id: 'business-result',
    section: 'goals',
    title: 'Business Result',
    weightLabel: '50%',
    items: [
      { key: 'timeline', label: 'Timeline Accuracy', weight: '15%' },
      { key: 'benefit', label: 'Benefit', weight: '15%' },
      { key: 'sensoric', label: 'Sensoric Test level', weight: '10%' },
      { key: 'speed', label: 'Speed', weight: '10%' },
    ],
  },
  {
    id: 'productivity',
    section: 'goals',
    title: 'Productivity',
    weightLabel: '20%',
    items: [
      { key: 'prod', label: 'Productivity level', weight: '10%' },
      { key: 'imp', label: 'Improvement level', weight: '5%' },
      { key: 'sla', label: 'SLA', weight: '5%' },
    ],
  },
  {
    id: 'business-process',
    section: 'goals',
    title: 'Business Process',
    weightLabel: '30%',
    items: [
      { key: 'comp', label: 'Sistem Compliance', weight: '10%' },
      { key: 'basic', label: 'Basic Principle', weight: '10%' },
      { key: 'doc', label: 'Documentation', weight: '10%' },
    ],
  },
  {
    id: 'behavior',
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

const PERIOD_TAB_META: { id: KPIPeriodRange; label: string; title: string }[] = [
  { id: 'ALL', label: 'Full Year', title: 'Setahun penuh (Jan–Des), skor kumulatif YTD' },
  { id: 'Q1', label: 'Q1', title: 'Kuartal 1 (Jan–Mar), skor kumulatif YTD' },
  { id: 'Q2', label: 'Q2', title: 'Kuartal 2 (Apr–Jun), skor kumulatif YTD' },
  { id: 'Q3', label: 'Q3', title: 'Kuartal 3 (Jul–Sep), skor kumulatif YTD' },
  { id: 'Q4', label: 'Q4', title: 'Kuartal 4 (Okt–Des), skor kumulatif YTD' },
  { id: 'H1', label: 'H1', title: 'Semester 1 (Jan–Jun), skor kumulatif YTD' },
  { id: 'H2', label: 'H2', title: 'Semester 2 (Jul–Des), skor kumulatif YTD' },
];

function parseAchNumber(rawAch: string): number | null {
  const num = parseFloat(String(rawAch).replace(/[^0-9.-]/g, ''));
  return Number.isNaN(num) ? null : num;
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
  const [periodRange, setPeriodRange] = useState<KPIPeriodRange>('ALL');

  const allEmployees = useMemo(() => {
    if (allowedEmployees && allowedEmployees.length > 0) return allowedEmployees;
    const directory = teamUsers && teamUsers.length > 0 ? teamUsers : USER_ACCOUNTS;
    return getMasterPICs(projects).filter((pk) => isRegisteredPic(pk, directory));
  }, [allowedEmployees, projects, teamUsers]);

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

  const getMtppCell = useCallback(
    (month: string, indicatorKey: string): KpiMatrixCell => {
      const mRow = dataByMonth[month];
      const metric = mRow?.[indicatorKey as MtppIndicatorKey];
      if (!metric) {
        return { actual: '—', ach: '—', value: '—', achNum: null };
      }
      return {
        actual: metric.act,
        ach: metric.ach,
        value: metric.val,
        achNum: parseAchNumber(metric.ach),
      };
    },
    [dataByMonth]
  );

  const getMtppMonthSummary = useCallback(
    (month: string): KpiMatrixMonthSummary => {
      const row = dataByMonth[month];
      if (!row) {
        return { totalLabel: '—', totalNum: 0, hasAnyData: false };
      }
      return {
        totalLabel: row.totalScore,
        totalNum: row.totalScoreNum,
        hasAnyData: row.totalScoreNum > 0,
      };
    },
    [dataByMonth]
  );

  const handleBuildMtppDetail = useCallback(
    (item: KpiMatrixIndicatorItem) =>
      buildMtppStaffIndicatorDetail({
        indicatorKey: item.key,
        title: item.label,
        weightLabel: item.weight,
        projects: effectiveProjects,
        manualKPIs,
        picKey: activeEmployee,
        year: selectedYear,
      }),
    [effectiveProjects, manualKPIs, activeEmployee, selectedYear]
  );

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

          {/* Right Controls (Section + Employee Selector + Import/Export) */}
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
        <RtlSectionHeadPerformanceView
          projects={effectiveProjects}
          manualKPIs={manualKPIs}
          sectionHeadUser={activeUserAccount}
          teamUsers={teamUsers || []}
          selectedYear={selectedYear}
          periodRange={periodRange}
        />
      ) : isActiveRtlStaff ? (
        <RtlStaffPerformanceView
          projects={effectiveProjects}
          manualKPIs={manualKPIs}
          employeePicKey={activeEmployee}
          employeeUser={activeUserAccount}
          selectedYear={selectedYear}
          periodRange={periodRange}
        />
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
        <KpiMatrixView
          groups={MTPP_GROUPS}
          periodRange={periodRange}
          selectedYear={selectedYear}
          employeeDisplayName={activeUserAccount?.fullName || activeEmployee}
          getCell={getMtppCell}
          getMonthSummary={getMtppMonthSummary}
          onBuildIndicatorDetail={handleBuildMtppDetail}
          viewTestId="mtpp-staff-kpi-view"
        />
      )}
    </div>
  );
}
