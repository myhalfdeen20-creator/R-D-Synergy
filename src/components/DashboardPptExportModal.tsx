import React, { useEffect, useMemo, useState } from 'react';
import {
  STALE_CHUNK_USER_MESSAGE,
  isDynamicImportError,
  recoverFromStaleChunk,
} from '../utils/chunkRecovery';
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
import { USER_ACCOUNTS, formatEmployeeLabel, hasAllSectionAccess, isRegisteredPic } from '../auth/users';
import {
  DashboardPeriodFilter,
  DashboardScopeFilter,
  KPITrendMode,
  classifySheetGroup,
} from '../utils/dashboardAnalytics';
import {
  MAX_CONCISE_WATCHLIST_ITEMS,
  PPT_HIERARCHY_META,
  PPT_PERIOD_LABELS,
  PPT_STYLE_META,
  PptHierarchyLevel,
  PptPresentationStyle,
  PptSlideSectionKey,
  PptWatchlistMode,
  buildDashboardPptReportData,
  getAllowedHierarchyLevels,
  getAvailableSlideSections,
  getDefaultHierarchyLevel,
  getDefaultSlideSelection,
  getKeynoteStoryOutline,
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
  const [watchlistMode, setWatchlistMode] = useState<PptWatchlistMode>(() =>
    getDefaultHierarchyLevel(currentUser.role) === 'BOD' ? 'concise' : 'full'
  );
  const [presentationStyle, setPresentationStyle] = useState<PptPresentationStyle>(() =>
    getDefaultHierarchyLevel(currentUser.role) === 'BOD' ? 'keynote' : 'boardroom'
  );
  const [includeKeynoteAppendix, setIncludeKeynoteAppendix] = useState<boolean>(true);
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
    setWatchlistMode(nextLevel === 'BOD' ? 'concise' : 'full');
    setPresentationStyle(nextLevel === 'BOD' ? 'keynote' : 'boardroom');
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

    const directory = teamUsers.length > 0 ? teamUsers : USER_ACCOUNTS;
    const picSet = new Set<string>();
    projects.forEach((p) => {
      if (secScope !== 'All' && p.section !== secScope) return;
      extractPICs(p.pic).forEach((pic) => {
        if (isRegisteredPic(pic, directory)) picSet.add(pic);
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

  const keynoteOutline = useMemo(
    () => getKeynoteStoryOutline(hierarchyLevel),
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
      watchlistMode,
      presentationStyle,
      includeKeynoteAppendix,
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
    watchlistMode,
    presentationStyle,
    includeKeynoteAppendix,
    includedSections,
  ]);

  if (!isOpen || !reportPreview) return null;

  const handleHierarchyChange = (nextLevel: PptHierarchyLevel) => {
    setHierarchyLevel(nextLevel);
    setWatchlistMode(nextLevel === 'BOD' ? 'concise' : 'full');
    setPresentationStyle(nextLevel === 'BOD' ? 'keynote' : 'boardroom');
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
      if (isDynamicImportError(err)) {
        const reloading = await recoverFromStaleChunk(err);
        if (reloading) return;
        setExportError(STALE_CHUNK_USER_MESSAGE);
      } else {
        setExportError(
          err instanceof Error
            ? err.message
            : 'Gagal membuat file PowerPoint (.pptx). Silakan coba lagi.'
        );
      }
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
            <div className="w-8 h-8 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C26] flex items-center justify-center shrink-0">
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
                className="p-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2]/50"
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
                          ? 'border-[#D9232E] bg-[#FEF2F2]/60 ring-1 ring-[#D9232E]/20'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      )}
                    >
                      <div
                        className={cn(
                          'text-xs font-semibold',
                          active ? 'text-[#B91C26]' : 'text-slate-900'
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

          {/* 1B. Presentation Style Selector (Boardroom Detail vs Keynote TEDx) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600">
                Gaya Presentasi
              </span>
              <span className="text-[11px] text-slate-500">
                {presentationStyle === 'keynote'
                  ? 'Minimalis · 1 pesan utama per slide'
                  : 'Laporan rapat kerja lengkap'}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Pilih gaya presentasi PowerPoint"
              data-testid="ppt-style-selector"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2"
            >
              {(['boardroom', 'keynote'] as PptPresentationStyle[]).map((styleId) => {
                const styleMeta = PPT_STYLE_META[styleId];
                const active = presentationStyle === styleId;
                return (
                  <button
                    key={styleId}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`ppt-style-${styleId}`}
                    onClick={() => {
                      setPresentationStyle(styleId);
                      setExportedFile('');
                    }}
                    className={cn(
                      'p-3 rounded-lg border text-left transition-colors cursor-pointer',
                      active
                        ? 'border-[#D9232E] bg-[#FEF2F2]/60 ring-1 ring-[#D9232E]/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'text-xs font-semibold',
                          active ? 'text-[#B91C26]' : 'text-slate-900'
                        )}
                      >
                        {styleMeta.label}
                      </span>
                      <span className="text-[10.5px] font-medium text-slate-500 whitespace-nowrap">
                        {styleId === 'keynote' ? 'TEDx Rhythm' : 'Detail Tabel'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 leading-snug">
                      {styleMeta.description}
                    </div>
                  </button>
                );
              })}
            </div>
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
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 cursor-pointer"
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
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 cursor-pointer"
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
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 cursor-pointer"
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
                  className={cn(
                    'grid bg-slate-100/90 p-0.5 rounded-lg',
                    targetSection === 'IMP' ||
                      projects.some((p) => classifySheetGroup(p) === 'ADDITIONAL_PANEL_MI')
                      ? 'grid-cols-4'
                      : 'grid-cols-3'
                  )}
                >
                  {[
                    ...SCOPE_OPTIONS,
                    ...(targetSection === 'IMP' ||
                    projects.some((p) => classifySheetGroup(p) === 'ADDITIONAL_PANEL_MI')
                      ? [{ id: 'ADDITIONAL_PANEL_MI' as const, label: 'MI' }]
                      : []),
                  ].map((item) => (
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
                {reportPreview.panelMiCount > 0 ? ` · MI ${reportPreview.panelMiCount}` : ''}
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
                className="text-lg font-bold text-[#B91C26] mt-0.5"
              >
                {reportPreview.estimatedSlideCount} slide
              </div>
              <div className="text-[10px] text-slate-400">
                {presentationStyle === 'keynote'
                  ? reportPreview.keynoteAppendixSlideCount > 0
                    ? `${reportPreview.keynoteStorySlideCount} inti + ${reportPreview.keynoteAppendixSlideCount} lampiran`
                    : `${reportPreview.keynoteStorySlideCount} slide cerita inti`
                  : `Cover + ${selectedOptionalCount} modul`}
              </div>
            </div>
          </div>

          {/* 4. Slide Modules Checklist (Boardroom) or Story Outline + Appendix (Keynote) */}
          {presentationStyle === 'keynote' ? (
            <div className="space-y-2.5 pt-1" data-testid="ppt-keynote-outline">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-slate-600">
                  Alur Cerita Keynote ({reportPreview.keynoteStorySlideCount} Slide Inti)
                </span>
                <span className="text-slate-400">
                  Gelap &amp; terang bergantian · fokus visual
                </span>
              </div>

              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200/80 bg-white overflow-hidden">
                {keynoteOutline.map((item) => (
                  <div
                    key={item.index}
                    className="px-3.5 py-2 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="font-mono text-[11px] font-semibold text-[#B91C26] tabular-nums mt-0.5 shrink-0">
                        {item.index}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 leading-snug">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-500 whitespace-nowrap shrink-0 mt-0.5">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'w-2 h-2 rounded-full shrink-0',
                          item.tone === 'dark'
                            ? 'bg-slate-900'
                            : 'bg-white ring-1 ring-slate-300'
                        )}
                      />
                      {item.tone === 'dark' ? 'Gelap' : 'Terang'}
                    </span>
                  </div>
                ))}
              </div>

              {/* Optional Appendix Q&A Toggle */}
              <div className="rounded-lg border border-slate-200/80 bg-[#FBFBFD] px-3.5 py-2.5">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeKeynoteAppendix}
                    data-testid="ppt-keynote-appendix-toggle"
                    onChange={() => {
                      setIncludeKeynoteAppendix((prev) => !prev);
                      setExportedFile('');
                    }}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E] cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 leading-snug">
                        Sertakan Lampiran Data (Appendix Q&amp;A)
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                        {includeKeynoteAppendix && reportPreview.keynoteAppendixSlideCount > 0
                          ? `+${reportPreview.keynoteAppendixSlideCount} slide`
                          : 'Nonaktif'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                      {hierarchyLevel === 'BOD'
                        ? 'Menambahkan pembatas Lampiran diikuti Scorecard Section, Watchlist Risiko, dan Beban Tim setelah slide penutup.'
                        : hierarchyLevel === 'SECTION'
                        ? 'Menambahkan pembatas Lampiran diikuti Watchlist Risiko dan Beban Tim Section setelah slide penutup.'
                        : 'Menambahkan pembatas Lampiran diikuti Daftar Project PIC dan Watchlist Risiko setelah slide penutup.'}
                    </div>
                  </div>
                </label>

                {includeKeynoteAppendix &&
                  reportPreview.watchlist.counts.all > MAX_CONCISE_WATCHLIST_ITEMS && (
                    <div
                      data-testid="ppt-watchlist-mode-control"
                      className="mt-2.5 ml-6 flex flex-wrap items-center justify-between gap-2 rounded-md bg-white border border-slate-200/80 px-2.5 py-1.5"
                    >
                      <span className="text-[11px] text-slate-600 tabular-nums">
                        Watchlist Lampiran:{' '}
                        {reportPreview.watchlistOmittedCount > 0 ? (
                          <>
                            <strong className="text-slate-800">
                              Top {reportPreview.watchlistDisplayedCount}
                            </strong>{' '}
                            ({reportPreview.watchlistPages.length} slide)
                          </>
                        ) : (
                          <>
                            semua{' '}
                            <strong className="text-slate-800">
                              {reportPreview.watchlistDisplayedCount}
                            </strong>{' '}
                            project ({reportPreview.watchlistPages.length} slide)
                          </>
                        )}
                      </span>
                      <div
                        role="group"
                        aria-label="Mode tampilan daftar Watchlist di Lampiran Keynote"
                        className="inline-flex bg-slate-200/70 p-0.5 rounded-md shrink-0"
                      >
                        <button
                          type="button"
                          aria-pressed={watchlistMode === 'concise'}
                          data-testid="ppt-watchlist-mode-concise"
                          onClick={() => {
                            setWatchlistMode('concise');
                            setExportedFile('');
                          }}
                          className={cn(
                            'px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                            watchlistMode === 'concise'
                              ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          )}
                        >
                          Ringkas (Top {MAX_CONCISE_WATCHLIST_ITEMS})
                        </button>
                        <button
                          type="button"
                          aria-pressed={watchlistMode === 'full'}
                          data-testid="ppt-watchlist-mode-full"
                          onClick={() => {
                            setWatchlistMode('full');
                            setExportedFile('');
                          }}
                          className={cn(
                            'px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                            watchlistMode === 'full'
                              ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          )}
                        >
                          Lengkap ({reportPreview.watchlist.counts.all})
                        </button>
                      </div>
                    </div>
                  )}
              </div>
            </div>
          ) : (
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
                  const showWatchlistModeToggle =
                    opt.key === 'watchlistRisk' &&
                    checked &&
                    reportPreview.watchlist.counts.all > MAX_CONCISE_WATCHLIST_ITEMS;

                  return (
                    <div
                      key={opt.key}
                      className="px-3.5 py-2.5 hover:bg-slate-50/80 transition-colors"
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleSlide(opt.key)}
                          className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E] cursor-pointer"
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

                      {showWatchlistModeToggle && (
                        <div
                          data-testid="ppt-watchlist-mode-control"
                          className="mt-2 ml-6 flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 border border-slate-200/80 px-2.5 py-1.5"
                        >
                          <span className="text-[11px] text-slate-600 tabular-nums">
                            {reportPreview.watchlistOmittedCount > 0 ? (
                              <>
                                Menampilkan <strong className="text-slate-800">Top {reportPreview.watchlistDisplayedCount}</strong> ({reportPreview.watchlistPages.length} slide) · {reportPreview.watchlistOmittedCount} lainnya di Projects Hub
                              </>
                            ) : (
                              <>
                                Menampilkan semua <strong className="text-slate-800">{reportPreview.watchlistDisplayedCount}</strong> project berisiko ({reportPreview.watchlistPages.length} slide)
                              </>
                            )}
                          </span>
                          <div
                            role="group"
                            aria-label="Mode tampilan daftar Watchlist di PPT"
                            className="inline-flex bg-slate-200/70 p-0.5 rounded-md shrink-0"
                          >
                            <button
                              type="button"
                              aria-pressed={watchlistMode === 'concise'}
                              data-testid="ppt-watchlist-mode-concise"
                              onClick={() => {
                                setWatchlistMode('concise');
                                setExportedFile('');
                              }}
                              className={cn(
                                'px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                                watchlistMode === 'concise'
                                  ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              )}
                            >
                              Ringkas (Top {MAX_CONCISE_WATCHLIST_ITEMS})
                            </button>
                            <button
                              type="button"
                              aria-pressed={watchlistMode === 'full'}
                              data-testid="ppt-watchlist-mode-full"
                              onClick={() => {
                                setWatchlistMode('full');
                                setExportedFile('');
                              }}
                              className={cn(
                                'px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                                watchlistMode === 'full'
                                  ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              )}
                            >
                              Lengkap ({reportPreview.watchlist.counts.all})
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#D9232E] hover:bg-[#B91C26] disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
