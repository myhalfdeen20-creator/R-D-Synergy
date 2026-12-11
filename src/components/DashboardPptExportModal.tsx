import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Presentation,
  X,
} from 'lucide-react';
import { EmployeeSupportData, Project, Section, UserAccount } from '../types';
import { cn, extractPICs } from '../utils';
import { formatEmployeeLabel, hasAllSectionAccess } from '../auth/users';
import {
  DashboardPeriodFilter,
  DashboardScopeFilter,
  KPITrendMode,
} from '../utils/dashboardAnalytics';
import {
  PPT_HIERARCHY_META,
  PPT_PERIOD_LABELS,
  PptHierarchyLevel,
  PptSlideSectionKey,
  buildDashboardPptReportData,
  getAllowedHierarchyLevels,
  getAvailableSlideSections,
  getDefaultHierarchyLevel,
  getDefaultSlideSelection,
} from '../utils/dashboardPptData';

interface DashboardPptExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  accessibleSections: Section[];
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  teamUsers: UserAccount[];
  selectedYear: string;
  initialSection: Section;
  initialPic: string;
  initialPeriod: DashboardPeriodFilter;
  initialScope: DashboardScopeFilter;
  initialKpiTrendMode: KPITrendMode;
}

const PERIOD_OPTIONS: DashboardPeriodFilter[] = [
  'FULL_YEAR',
  'Q1',
  'Q2',
  'Q3',
  'Q4',
  'CURRENT_MONTH',
];

const SCOPE_OPTIONS: { id: DashboardScopeFilter; label: string }[] = [
  { id: 'ALL', label: 'Semua' },
  { id: 'MAIN', label: 'Main' },
  { id: 'ADDITIONAL', label: 'Additional' },
];

export function DashboardPptExportModal({
  isOpen,
  onClose,
  currentUser,
  accessibleSections,
  projects,
  manualKPIs,
  teamUsers,
  selectedYear,
  initialSection,
  initialPic,
  initialPeriod,
  initialScope,
  initialKpiTrendMode,
}: DashboardPptExportModalProps) {
  const allowedLevels = useMemo(
    () => getAllowedHierarchyLevels(currentUser.role),
    [currentUser.role]
  );

  const workSections = useMemo(
    () => accessibleSections.filter((s) => s !== 'All'),
    [accessibleSections]
  );

  const [hierarchyLevel, setHierarchyLevel] = useState<PptHierarchyLevel>(() =>
    getDefaultHierarchyLevel(currentUser.role)
  );
  const [targetSection, setTargetSection] = useState<Section>(initialSection);
  const [targetPic, setTargetPic] = useState<string>(initialPic);
  const [periodFilter, setPeriodFilter] = useState<DashboardPeriodFilter>(initialPeriod);
  const [scopeFilter, setScopeFilter] = useState<DashboardScopeFilter>(initialScope);
  const [kpiTrendMode, setKpiTrendMode] = useState<KPITrendMode>(initialKpiTrendMode);
  const [includedSections, setIncludedSections] = useState<Record<PptSlideSectionKey, boolean>>(
    () => getDefaultSlideSelection(getDefaultHierarchyLevel(currentUser.role))
  );
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [exportedFile, setExportedFile] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExporting, onClose]);

  // Sync state with active Dashboard filters each time modal opens
  useEffect(() => {
    if (!isOpen) return;

    const defaultLevel = getDefaultHierarchyLevel(currentUser.role);
    let nextLevel: PptHierarchyLevel = defaultLevel;

    // Smart default matching active filter while respecting hierarchy authority
    if (hasAllSectionAccess(currentUser.role)) {
      if (initialPic && initialPic !== 'All') {
        nextLevel = 'PIC';
      } else if (initialSection && initialSection !== 'All') {
        nextLevel = 'SECTION';
      } else {
        nextLevel = 'BOD';
      }
    } else if (currentUser.role === 'Section Head') {
      nextLevel = initialPic && initialPic !== 'All' ? 'PIC' : 'SECTION';
    } else {
      nextLevel = 'PIC';
    }

    const nextSection: Section =
      nextLevel === 'BOD'
        ? 'All'
        : currentUser.role === 'PIC / Staff' || currentUser.role === 'Section Head'
        ? currentUser.section
        : initialSection !== 'All'
        ? initialSection
        : workSections[0] || 'NPL';

    setHierarchyLevel(nextLevel);
    setTargetSection(nextSection);
    setTargetPic(
      currentUser.role === 'PIC / Staff'
        ? currentUser.picKey
        : initialPic && initialPic !== 'All'
        ? initialPic
        : ''
    );
    setPeriodFilter(initialPeriod);
    setScopeFilter(initialScope);
    setKpiTrendMode(initialKpiTrendMode);
    setIncludedSections(getDefaultSlideSelection(nextLevel));
    setExportError('');
    setExportedFile('');
  }, [
    isOpen,
    currentUser,
    initialSection,
    initialPic,
    initialPeriod,
    initialScope,
    initialKpiTrendMode,
    workSections,
  ]);

  // Candidate PICs for PIC drill-down (for Manager / Section Head)
  const selectablePics = useMemo(() => {
    if (currentUser.role === 'PIC / Staff') {
      return [currentUser.picKey];
    }
    const secScope =
      currentUser.role === 'Section Head'
        ? currentUser.section
        : targetSection;

    const picSet = new Set<string>();
    projects.forEach((p) => {
      if (secScope !== 'All' && p.section !== secScope) return;
      extractPICs(p.pic).forEach((pic) => {
        if (pic && pic !== 'TBD') picSet.add(pic);
      });
    });
    teamUsers.forEach((u) => {
      if (u.status === 'inactive') return;
      if (u.role === 'Manager R&D') return;
      if (secScope !== 'All' && u.section !== secScope) return;
      picSet.add(u.picKey);
    });
    return Array.from(picSet).sort();
  }, [currentUser, projects, targetSection, teamUsers]);

  // Keep targetPic valid when switching section or hierarchy
  useEffect(() => {
    if (hierarchyLevel !== 'PIC') return;
    if (currentUser.role === 'PIC / Staff') {
      if (targetPic !== currentUser.picKey) setTargetPic(currentUser.picKey);
      return;
    }
    if (selectablePics.length > 0 && !selectablePics.includes(targetPic)) {
      setTargetPic(selectablePics[0]);
    }
  }, [hierarchyLevel, selectablePics, targetPic, currentUser]);

  const availableSlides = useMemo(
    () => getAvailableSlideSections(hierarchyLevel),
    [hierarchyLevel]
  );

  // Build live preview report (exact same payload that gets exported)
  const reportPreview = useMemo(() => {
    if (!isOpen) return null;
    return buildDashboardPptReportData({
      currentUser,
      accessibleSections,
      projects,
      manualKPIs,
      teamUsers,
      selectedYear,
      hierarchyLevel,
      targetSection,
      targetPic,
      periodFilter,
      scopeFilter,
      kpiTrendMode,
      includedSections,
    });
  }, [
    isOpen,
    currentUser,
    accessibleSections,
    projects,
    manualKPIs,
    teamUsers,
    selectedYear,
    hierarchyLevel,
    targetSection,
    targetPic,
    periodFilter,
    scopeFilter,
    kpiTrendMode,
    includedSections,
  ]);

  if (!isOpen || !reportPreview) return null;

  const handleHierarchyChange = (nextLevel: PptHierarchyLevel) => {
    setHierarchyLevel(nextLevel);
    setIncludedSections(getDefaultSlideSelection(nextLevel));
    setExportError('');
    setExportedFile('');

    if (nextLevel === 'BOD') {
      setTargetSection('All');
    } else if (nextLevel === 'SECTION') {
      if (currentUser.role === 'Section Head') {
        setTargetSection(currentUser.section);
      } else if (targetSection === 'All') {
        setTargetSection(workSections[0] || 'NPL');
      }
    } else if (nextLevel === 'PIC') {
      if (currentUser.role === 'PIC / Staff') {
        setTargetSection(currentUser.section);
        setTargetPic(currentUser.picKey);
      } else if (currentUser.role === 'Section Head') {
        setTargetSection(currentUser.section);
      }
    }
  };

  const handleToggleSlide = (key: PptSlideSectionKey) => {
    setIncludedSections((prev) => ({ ...prev, [key]: !prev[key] }));
    setExportedFile('');
  };

  const handleDownload = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportError('');
    setExportedFile('');
    try {
      const { exportDashboardToPptx } = await import('../utils/dashboardPptExport');
      const fileName = await exportDashboardToPptx(reportPreview);
      setExportedFile(fileName);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : 'Gagal membuat file PowerPoint (.pptx). Silakan coba lagi.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const selectedOptionalCount = availableSlides.filter(
    (s) => includedSections[s.key]
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dashboard-ppt-modal-title"
      data-testid="dashboard-ppt-export-modal"
    >
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 bg-[#FBFBFD] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#EEF0FF] border border-[#C7D2FE] text-[#4338CA] flex items-center justify-center shrink-0">
              <Presentation className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="dashboard-ppt-modal-title"
                className="text-sm sm:text-base font-bold text-slate-900 tracking-tight"
              >
                Export Dashboard ke PowerPoint (.pptx)
              </h2>
              <p className="text-[11px] text-slate-500">
                Slide 16:9 editable lengkap dengan grafik native, tabel, &amp; speaker notes
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup modal export PPT"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-4 overflow-y-auto min-h-0">
          {exportError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{exportError}</span>
            </div>
          )}

          {exportedFile && (
            <div
              role="status"
              data-testid="ppt-export-success"
              className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div>File PowerPoint berhasil dibuat dan diunduh:</div>
                <div className="font-mono text-[11px] text-emerald-900 break-all mt-0.5">
                  {exportedFile}
                </div>
              </div>
            </div>
          )}

          {/* 1. Hierarchy Level Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600">
                Tingkat Hirarki Presentasi
              </span>
              <span className="text-[11px] text-slate-500">
                Audiens: <strong className="text-slate-700">{reportPreview.meta.audienceLabel}</strong>
              </span>
            </div>

            {allowedLevels.length === 1 ? (
              <div
                data-testid="ppt-locked-hierarchy"
                className="p-3 rounded-lg border border-[#C7D2FE] bg-[#EEF0FF]/50"
              >
                <div className="text-xs font-semibold text-slate-900">
                  {reportPreview.meta.label}
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  {reportPreview.meta.description}
                </p>
              </div>
            ) : (
              <div
                role="radiogroup"
                aria-label="Pilih tingkat hirarki presentasi"
                className={cn(
                  'grid gap-2',
                  allowedLevels.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
                )}
              >
                {allowedLevels.map((lvl) => {
                  const meta = PPT_HIERARCHY_META[lvl];
                  const active = hierarchyLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => handleHierarchyChange(lvl)}
                      className={cn(
                        'p-3 rounded-lg border text-left transition-colors cursor-pointer',
                        active
                          ? 'border-[#5B52F0] bg-[#EEF0FF]/60 ring-1 ring-[#5B52F0]/20'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      )}
                    >
                      <div
                        className={cn(
                          'text-xs font-semibold',
                          active ? 'text-[#4338CA]' : 'text-slate-900'
                        )}
                      >
                        {meta.shortLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        Ke {meta.audienceLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Target Scope & Filter Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            {/* Section Selector (for SECTION or Manager PIC drilldown) */}
            {hierarchyLevel !== 'BOD' && (
              <div
                className={cn(
                  hierarchyLevel === 'PIC' ? 'sm:col-span-6' : 'sm:col-span-6'
                )}
              >
                <label
                  htmlFor="ppt-target-section"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Section
                </label>
                {currentUser.role === 'Section Head' || currentUser.role === 'PIC / Staff' ? (
                  <div className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800">
                    Section {currentUser.section}
                  </div>
                ) : (
                  <select
                    id="ppt-target-section"
                    value={targetSection}
                    onChange={(e) => {
                      setTargetSection(e.target.value as Section);
                      setExportedFile('');
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15 cursor-pointer"
                  >
                    {hierarchyLevel === 'PIC' && (
                      <option value="All">Semua Section</option>
                    )}
                    {workSections.map((sec) => (
                      <option key={sec} value={sec}>
                        Section {sec}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* PIC Selector (when hierarchyLevel === 'PIC') */}
            {hierarchyLevel === 'PIC' && (
              <div className="sm:col-span-6">
                <label
                  htmlFor="ppt-target-pic"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  PIC / Karyawan
                </label>
                {currentUser.role === 'PIC / Staff' ? (
                  <div className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 truncate">
                    {formatEmployeeLabel(currentUser.picKey, teamUsers)}
                  </div>
                ) : (
                  <select
                    id="ppt-target-pic"
                    value={targetPic}
                    onChange={(e) => {
                      setTargetPic(e.target.value);
                      setExportedFile('');
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15 cursor-pointer"
                  >
                    {selectablePics.map((pic) => (
                      <option key={pic} value={pic}>
                        {formatEmployeeLabel(pic, teamUsers)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Period Selector */}
            <div className={hierarchyLevel === 'BOD' ? 'sm:col-span-6' : 'sm:col-span-6'}>
              <label
                htmlFor="ppt-period-select"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Periode Data ({selectedYear === 'All' ? 'Semua Tahun' : selectedYear})
              </label>
              <select
                id="ppt-period-select"
                value={periodFilter}
                onChange={(e) => {
                  setPeriodFilter(e.target.value as DashboardPeriodFilter);
                  setExportedFile('');
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#5B52F0] focus:ring-2 focus:ring-[#5B52F0]/15 cursor-pointer"
              >
                {PERIOD_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {PPT_PERIOD_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>

            {/* Scope + Trend Mode */}
            <div className="sm:col-span-6 grid grid-cols-2 gap-2">
              <div>
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Tipe Project
                </span>
                <div
                  role="group"
                  aria-label="Filter tipe project untuk PPT"
                  className="grid grid-cols-3 bg-slate-100/90 p-0.5 rounded-lg"
                >
                  {SCOPE_OPTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={scopeFilter === item.id}
                      onClick={() => {
                        setScopeFilter(item.id);
                        setExportedFile('');
                      }}
                      className={cn(
                        'py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer text-center',
                        scopeFilter === item.id
                          ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      )}
                    >
                      {item.id === 'ADDITIONAL' ? 'Add.' : item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Grafik Tren KPI
                </span>
                <div
                  role="group"
                  aria-label="Mode grafik tren KPI untuk PPT"
                  className="grid grid-cols-2 bg-slate-100/90 p-0.5 rounded-lg"
                >
                  {(
                    [
                      { id: 'cumulative', label: 'Kumulatif' },
                      { id: 'monthly', label: 'Bulanan' },
                    ] as { id: KPITrendMode; label: string }[]
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={kpiTrendMode === mode.id}
                      onClick={() => {
                        setKpiTrendMode(mode.id);
                        setExportedFile('');
                      }}
                      className={cn(
                        'py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer text-center',
                        kpiTrendMode === mode.id
                          ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      )}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Live Data Summary Preview (exact numbers going into the PPT) */}
          <div
            data-testid="ppt-preview-metrics"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums pt-1"
          >
            <div className="p-3 rounded-lg border border-slate-200/80 bg-[#FBFBFD]">
              <div className="text-[10.5px] font-medium text-slate-500">Total Project</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {reportPreview.stats.totalProjects}
              </div>
              <div className="text-[10px] text-slate-400">
                Main {reportPreview.mainCount} · Add {reportPreview.additionalCount}
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200/80 bg-[#FBFBFD]">
              <div className="text-[10.5px] font-medium text-slate-500">Selesai / SLA</div>
              <div className="text-lg font-bold text-emerald-700 mt-0.5">
                {reportPreview.stats.completedPercentage}%
              </div>
              <div className="text-[10px] text-slate-400">
                On-Time {reportPreview.onTimeSlaRate.toFixed(1)}%
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200/80 bg-[#FBFBFD]">
              <div className="text-[10.5px] font-medium text-slate-500">Risiko &amp; KPI</div>
              <div
                className={cn(
                  'text-lg font-bold mt-0.5',
                  reportPreview.watchlist.counts.overdue > 0
                    ? 'text-rose-600'
                    : 'text-slate-900'
                )}
              >
                {reportPreview.watchlist.counts.all}
              </div>
              <div className="text-[10px] text-slate-400">
                Telat {reportPreview.watchlist.counts.overdue} · KPI {reportPreview.trendSeries.latestScore.toFixed(1)}
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200/80 bg-[#FBFBFD]">
              <div className="text-[10.5px] font-medium text-slate-500">Estimasi Deck</div>
              <div
                data-testid="ppt-slide-count"
                className="text-lg font-bold text-[#4338CA] mt-0.5"
              >
                {reportPreview.estimatedSlideCount} slide
              </div>
              <div className="text-[10px] text-slate-400">
                Cover + {selectedOptionalCount} modul
              </div>
            </div>
          </div>

          {/* 4. Slide Modules Checklist */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-600">
                Susunan Slide yang Disertakan (Slide Cover otomatis terpasang)
              </span>
              <span className="text-slate-400 tabular-nums">
                {selectedOptionalCount}/{availableSlides.length} aktif
              </span>
            </div>

            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200/80 bg-white overflow-hidden">
              {availableSlides.map((opt) => {
                const checked = !!includedSections[opt.key];
                return (
                  <label
                    key={opt.key}
                    className="flex items-start gap-3 px-3.5 py-2.5 hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleSlide(opt.key)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#5B52F0] focus:ring-[#5B52F0] cursor-pointer"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-800 leading-snug">
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                        {opt.description}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Output filename preview */}
          <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-1 pt-0.5">
            <span>Nama file otomatis:</span>
            <span className="font-mono text-[11px] font-medium text-slate-700 break-all">
              {reportPreview.fileName}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-[#FBFBFD] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={handleDownload}
            data-testid="ppt-export-download-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#5B52F0] hover:bg-[#4C43DB] disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Menyiapkan PPT...
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                Download PPT ({reportPreview.estimatedSlideCount} Slide)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
