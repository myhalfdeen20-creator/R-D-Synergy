import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  Project,
  Role,
  Section,
  EmployeeSupportData,
  UserAccount,
} from '../types';
import {
  PieChart,
  Pie,
  ResponsiveContainer,
  Tooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  Filter,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  FolderKanban,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import {
  calculateDashboardStats,
  calculateOverallSLACompliance,
  cn,
  extractPICs,
  MONTHS,
} from '../utils';
import { USER_ACCOUNTS, isRegisteredPic } from '../auth/users';
import {
  DashboardPeriodFilter,
  DashboardScopeFilter,
  KPITrendMode,
  buildActionWatchlist,
  buildExecutiveSummaryInsight,
  buildKPIGovernanceAudit,
  buildKPITrendSeries,
  buildLightweightTeamLoadSummary,
  buildPortfolioMixAndRequesters,
  buildSectionHealthScorecard,
  buildStageBottleneckAnalysis,
  buildTeamWorkloadMatrix,
  classifySheetGroup,
  filterProjectsByScopeAndPeriod,
  getPeriodMonthBounds,
} from '../utils/dashboardAnalytics';
import { ActionWatchlistPanel } from './dashboard/ActionWatchlistPanel';
import { TeamWorkloadPanel } from './dashboard/TeamWorkloadPanel';
import { SectionScorecardPanel } from './dashboard/SectionScorecardPanel';
import { BottleneckPanel } from './dashboard/BottleneckPanel';
import { PortfolioMixPanel } from './dashboard/PortfolioMixPanel';
import { KPIGovernancePanel } from './dashboard/KPIGovernancePanel';
import { DashboardPptExportModal } from './DashboardPptExportModal';
import { ExportDropdown, ExportDropdownItem } from './ExportDropdown';

type DashboardTab = 'overview' | 'team' | 'governance';

interface DashboardProps {
  projects: Project[];
  currentUser: UserAccount;
  role: Role;
  selectedYear: string;
  accessibleSections: Section[];
  currentSection: Section;
  onSectionChange: (section: Section) => void;
  manualKPIs?: Record<string, EmployeeSupportData>;
  teamUsers?: UserAccount[];
  onExport?: (format: 'excel' | 'pdf') => void;
  isExporting?: boolean;
  onNavigateToProjects?: (
    filter: string | null,
    section?: Section,
    pic?: string
  ) => void;
  onOpenProject?: (project: Project) => void;
  onNavigateToSupport?: (picKey: string, month: string) => void;
}

const PERIOD_LABELS: { id: DashboardPeriodFilter; label: string; shortLabel: string }[] = [
  { id: 'FULL_YEAR', label: 'Setahun Penuh', shortLabel: 'YTD' },
  { id: 'Q1', label: 'Q1 (Jan–Mar)', shortLabel: 'Q1' },
  { id: 'Q2', label: 'Q2 (Apr–Jun)', shortLabel: 'Q2' },
  { id: 'Q3', label: 'Q3 (Jul–Sep)', shortLabel: 'Q3' },
  { id: 'Q4', label: 'Q4 (Okt–Des)', shortLabel: 'Q4' },
  { id: 'CURRENT_MONTH', label: 'Bulan Ini', shortLabel: 'Bulan Ini' },
];

export function Dashboard({
  projects,
  currentUser,
  role,
  selectedYear,
  accessibleSections,
  currentSection,
  onSectionChange,
  manualKPIs = {},
  teamUsers = [],
  onExport,
  isExporting = false,
  onNavigateToProjects,
  onOpenProject,
  onNavigateToSupport,
}: DashboardProps) {
  const [selectedPIC, setSelectedPIC] = useState<string>('All');
  const [scopeFilter, setScopeFilter] = useState<DashboardScopeFilter>('ALL');
  const [periodFilter, setPeriodFilter] = useState<DashboardPeriodFilter>('FULL_YEAR');
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [kpiTrendMode, setKpiTrendMode] = useState<KPITrendMode>('cumulative');
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState<boolean>(false);
  const [isPptModalOpen, setIsPptModalOpen] = useState<boolean>(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const watchlistSectionRef = useRef<HTMLDivElement>(null);
  const governanceSectionRef = useRef<HTMLDivElement>(null);

  const isManagerOrLead = role !== 'PIC / Staff';
  const canCompareSections = accessibleSections.length > 1;

  useEffect(() => {
    if (!isManagerOrLead && activeTab === 'team') {
      setActiveTab('overview');
    }
  }, [isManagerOrLead, activeTab]);

  const hasPanelMiInScope = useMemo(
    () =>
      currentSection === 'IMP' ||
      projects.some(
        (p) =>
          (currentSection === 'All' || p.section === currentSection) &&
          classifySheetGroup(p) === 'ADDITIONAL_PANEL_MI'
      ),
    [currentSection, projects]
  );

  useEffect(() => {
    if (scopeFilter === 'ADDITIONAL_PANEL_MI' && !hasPanelMiInScope) {
      setScopeFilter('ALL');
    }
  }, [scopeFilter, hasPanelMiInScope]);

  // Apply Scope (Main/Additional/Panel MI) and Period (Full Year/Quarter/Month) first across accessible sections
  const scopedAndPeriodProjects = useMemo(
    () => filterProjectsByScopeAndPeriod(projects, scopeFilter, periodFilter),
    [projects, scopeFilter, periodFilter]
  );

  // Then scope to active section
  const sectionProjects = useMemo(() => {
    if (currentSection === 'All') return scopedAndPeriodProjects;
    return scopedAndPeriodProjects.filter((p) => p.section === currentSection);
  }, [scopedAndPeriodProjects, currentSection]);

  const registeredUserDirectory = useMemo(
    () => (teamUsers.length > 0 ? teamUsers : USER_ACCOUNTS),
    [teamUsers]
  );

  const allPICsList = useMemo(() => {
    const pics = new Set<string>();
    sectionProjects.forEach((p) => {
      extractPICs(p.pic).forEach((individualPic) => {
        if (isRegisteredPic(individualPic, registeredUserDirectory)) {
          pics.add(individualPic);
        }
      });
    });
    return Array.from(pics).sort();
  }, [sectionProjects, registeredUserDirectory]);

  useEffect(() => {
    if (selectedPIC !== 'All' && !allPICsList.includes(selectedPIC)) {
      setSelectedPIC('All');
    }
  }, [allPICsList, selectedPIC]);

  const filteredProjects = useMemo(() => {
    if (!isManagerOrLead || selectedPIC === 'All') {
      return sectionProjects;
    }
    return sectionProjects.filter((p) => extractPICs(p.pic).includes(selectedPIC));
  }, [sectionProjects, selectedPIC, isManagerOrLead]);

  const activePICs = useMemo(() => {
    const allPICs: string[] = Array.from(
      new Set<string>(filteredProjects.flatMap((p) => extractPICs(p.pic)))
    ).filter((pic) => isRegisteredPic(pic, registeredUserDirectory));
    return isManagerOrLead && selectedPIC !== 'All' ? [selectedPIC] : allPICs;
  }, [filteredProjects, isManagerOrLead, selectedPIC, registeredUserDirectory]);

  // Lightweight overview metrics (computed only when overview tab is active)
  const stats = useMemo(
    () =>
      activeTab === 'overview'
        ? calculateDashboardStats(filteredProjects)
        : calculateDashboardStats([]),
    [activeTab, filteredProjects]
  );

  const onTimeSlaRate = useMemo(
    () =>
      activeTab === 'overview'
        ? calculateOverallSLACompliance(filteredProjects)
        : 0,
    [activeTab, filteredProjects]
  );

  const mainAdditionalCounts = useMemo(() => {
    if (activeTab !== 'overview') return { mainCount: 0, additionalCount: 0, panelMiCount: 0 };
    let mainCount = 0;
    let additionalCount = 0;
    let panelMiCount = 0;
    filteredProjects.forEach((p) => {
      const sg = classifySheetGroup(p);
      if (sg === 'ADDITIONAL_PANEL_MI') panelMiCount += 1;
      else if (sg === 'ADDITIONAL') additionalCount += 1;
      else mainCount += 1;
    });
    return { mainCount, additionalCount, panelMiCount };
  }, [activeTab, filteredProjects]);

  const watchlist = useMemo(
    () =>
      activeTab === 'overview'
        ? buildActionWatchlist(filteredProjects)
        : buildActionWatchlist([]),
    [activeTab, filteredProjects]
  );

  // Lazy-computed analytics for Tab 2 (Tim & Section)
  const teamWorkload = useMemo(
    () =>
      isManagerOrLead && activeTab === 'team'
        ? buildTeamWorkloadMatrix(
            filteredProjects,
            manualKPIs,
            selectedYear,
            teamUsers,
            undefined,
            periodFilter
          )
        : [],
    [isManagerOrLead, activeTab, filteredProjects, manualKPIs, selectedYear, teamUsers, periodFilter]
  );

  const sectionScorecard = useMemo(
    () =>
      canCompareSections && activeTab === 'team'
        ? buildSectionHealthScorecard(
            scopedAndPeriodProjects,
            manualKPIs,
            selectedYear,
            accessibleSections,
            undefined,
            periodFilter,
            teamUsers
          )
        : [],
    [
      canCompareSections,
      activeTab,
      scopedAndPeriodProjects,
      manualKPIs,
      selectedYear,
      accessibleSections,
      periodFilter,
      teamUsers,
    ]
  );

  // Lazy-computed analytics for Tab 3 (Proses & Analisa)
  const trendSeries = useMemo(
    () =>
      activeTab === 'governance'
        ? buildKPITrendSeries(
            filteredProjects,
            manualKPIs,
            selectedYear,
            activePICs,
            kpiTrendMode,
            undefined,
            periodFilter,
            teamUsers
          )
        : { points: [], latestScore: 0, cutoffMonthIndex: 11 },
    [
      activeTab,
      filteredProjects,
      manualKPIs,
      selectedYear,
      activePICs,
      kpiTrendMode,
      periodFilter,
      teamUsers,
    ]
  );

  const bottleneckRows = useMemo(
    () =>
      activeTab === 'governance'
        ? buildStageBottleneckAnalysis(filteredProjects)
        : [],
    [activeTab, filteredProjects]
  );

  const portfolioMix = useMemo(
    () =>
      activeTab === 'governance'
        ? buildPortfolioMixAndRequesters(filteredProjects)
        : {
            mainCount: 0,
            additionalCount: 0,
            panelMiCount: 0,
            mainPct: 0,
            additionalPct: 0,
            panelMiPct: 0,
            groupBreakdown: [],
            topRequesters: [],
          },
    [activeTab, filteredProjects]
  );

  const kpiAudit = useMemo(
    () =>
      activeTab === 'governance'
        ? buildKPIGovernanceAudit(
            filteredProjects,
            manualKPIs,
            selectedYear,
            activePICs,
            teamUsers,
            undefined,
            periodFilter
          )
        : {
            referenceMonthName: 'Jan',
            missingQualitativeProjects: [],
            missingBenefitCount: 0,
            missingSensoricCount: 0,
            missingSupportEmployees: [],
            weakestComponents: [],
          },
    [
      activeTab,
      filteredProjects,
      manualKPIs,
      selectedYear,
      activePICs,
      teamUsers,
      periodFilter,
    ]
  );

  const donutData = useMemo(
    () => [
      { name: 'Selesai', value: stats.completedProjects, fill: '#10b981' },
      { name: 'Berjalan', value: stats.ongoingProjects, fill: '#f59e0b' },
      { name: 'Terlambat', value: stats.overdueProjects, fill: '#f43f5e' },
      { name: 'Ditunda / Batal', value: stats.holdCancelProjects, fill: '#94a3b8' },
    ],
    [stats]
  );

  const lightweightTeamLoad = useMemo(
    () =>
      activeTab === 'overview' && isManagerOrLead
        ? buildLightweightTeamLoadSummary(filteredProjects, teamUsers)
        : [],
    [activeTab, isManagerOrLead, filteredProjects, teamUsers]
  );

  const summaryInsight = useMemo(
    () =>
      buildExecutiveSummaryInsight({
        totalProjects: stats.totalProjects,
        completedProjects: stats.completedProjects,
        onTimeSlaRate,
        watchlist,
        teamWorkload: lightweightTeamLoad,
        isManagerOrLead,
      }),
    [
      stats.totalProjects,
      stats.completedProjects,
      onTimeSlaRate,
      watchlist,
      lightweightTeamLoad,
      isManagerOrLead,
    ]
  );

  const handleResetFilters = () => {
    setScopeFilter('ALL');
    setPeriodFilter('FULL_YEAR');
    setSelectedPIC('All');
    if (canCompareSections && currentSection !== 'All') {
      onSectionChange('All');
    }
  };

  const handleFocusWatchlist = () => {
    if (watchlist.counts.all === 0) {
      navigateWithContext('Active');
      return;
    }
    watchlistSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const navigateWithContext = (
    statusFilter: string | null,
    overrideSection?: Section,
    overridePic?: string
  ) => {
    if (onNavigateToProjects) {
      onNavigateToProjects(
        statusFilter,
        overrideSection ?? currentSection,
        overridePic !== undefined
          ? overridePic
          : isManagerOrLead && selectedPIC !== 'All'
          ? selectedPIC
          : ''
      );
    }
  };

  const handleOpenProject = (project: Project) => {
    if (onOpenProject) {
      onOpenProject(project);
    } else {
      navigateWithContext(null, project.section);
    }
  };

  const handleNavigateSupport = (picKey: string, month: string) => {
    if (onNavigateToSupport) {
      onNavigateToSupport(picKey, month);
    }
  };

  const slaTone =
    stats.totalProjects === 0
      ? { text: 'text-slate-500', label: 'Belum ada data' }
      : onTimeSlaRate >= 85
      ? { text: 'text-emerald-700', label: 'Sesuai target ≥ 85%' }
      : onTimeSlaRate >= 70
      ? { text: 'text-amber-700', label: 'Di bawah target 85%' }
      : { text: 'text-rose-700', label: 'Perlu evaluasi (< 70%)' };

  const dashboardTabs: { id: DashboardTab; label: string; desktopLabel: string }[] = [
    {
      id: 'overview',
      label: 'Ringkasan',
      desktopLabel: 'Ringkasan',
    },
    ...(isManagerOrLead
      ? [
          {
            id: 'team' as const,
            label: 'Tim',
            desktopLabel: 'Tim & Section',
          },
        ]
      : []),
    {
      id: 'governance',
      label: 'Analisa',
      desktopLabel: 'Proses & Analisa',
    },
  ];

  const periodBounds = useMemo(() => getPeriodMonthBounds(periodFilter), [periodFilter]);
  const startMonthLabel = MONTHS[periodBounds.startMonth] || 'Jan';
  const cutoffMonthLabel = MONTHS[trendSeries.cutoffMonthIndex] || 'Des';
  const periodRangeText =
    selectedYear === 'All'
      ? periodFilter === 'FULL_YEAR'
        ? 'Semua Tahun'
        : `${PERIOD_LABELS.find((p) => p.id === periodFilter)?.label ?? ''} · Semua Tahun`
      : `${startMonthLabel} – ${cutoffMonthLabel} ${selectedYear}`;

  const activeFilterCount =
    (scopeFilter !== 'ALL' ? 1 : 0) +
    (periodFilter !== 'FULL_YEAR' ? 1 : 0) +
    (isManagerOrLead && selectedPIC !== 'All' ? 1 : 0) +
    (canCompareSections && currentSection !== 'All' ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0;

  const activePeriodMeta =
    PERIOD_LABELS.find((p) => p.id === periodFilter) ?? PERIOD_LABELS[0];
  const activePeriodLabel = activePeriodMeta.label;
  const periodBadgeLabel = activePeriodMeta.shortLabel;
  const activeScopeLabel =
    scopeFilter === 'ALL'
      ? 'Semua'
      : scopeFilter === 'MAIN'
      ? 'Main'
      : scopeFilter === 'ADDITIONAL_PANEL_MI'
      ? 'Panel MI'
      : 'Additional';

  const mobileFilterSummaryParts = [
    currentSection === 'All' ? 'Semua Section' : `Section ${currentSection}`,
    ...(isManagerOrLead && selectedPIC !== 'All' ? [selectedPIC] : []),
    activePeriodLabel,
    ...(scopeFilter !== 'ALL' ? [activeScopeLabel] : []),
  ];

  const dashboardExportItems: ExportDropdownItem[] = [
    {
      id: 'dashboard-ppt',
      label: 'Export Slide PPT',
      description: 'Presentasi eksekutif per section',
      icon: 'ppt',
      onClick: () => setIsPptModalOpen(true),
    },
    ...(onExport
      ? [
          {
            id: 'dashboard-excel',
            label: 'Export Projects (Excel)',
            description: 'Rekap proyek section aktif',
            icon: 'excel' as const,
            onClick: () => onExport('excel'),
          },
          {
            id: 'dashboard-pdf',
            label: 'Export Projects (PDF)',
            description: 'Laporan ringkas PDF',
            icon: 'pdf' as const,
            onClick: () => onExport('pdf'),
          },
        ]
      : []),
  ];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F8F9FB]">
      {/* Flush Single-Row View & Filter Bar (Full-width matching Projects Hub & Performance KPI) */}
      <div className="bg-white border-b border-slate-200/80 px-4 xl:px-6 shrink-0">
        <div className="w-full flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          {/* Left: Clean Underline View Tabs */}
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div
              role="tablist"
              aria-label="Tampilan Dashboard"
              className="flex items-center gap-4 xl:gap-6 overflow-x-auto"
            >
              {dashboardTabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'relative py-3 text-[12.5px] xl:text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#D9232E]',
                      isSelected
                        ? 'font-semibold text-slate-900'
                        : 'font-medium text-slate-500 hover:text-slate-800'
                    )}
                  >
                    <span className="xl:hidden">{tab.label}</span>
                    <span className="hidden xl:inline">{tab.desktopLabel}</span>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D9232E] rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Mobile Filter Drawer & Export Trigger (< lg) */}
            <div className="flex lg:hidden items-center gap-1.5 shrink-0 py-1.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-medium text-[#D9232E] hover:text-[#B91C26] px-1.5 py-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Reset
                </button>
              )}
              <div data-tour="dashboard-export" className="shrink-0">
                <ExportDropdown
                  label="Export"
                  mobileLabel="Export"
                  testId="dashboard-export-mobile-btn"
                  isExporting={isExporting}
                  items={dashboardExportItems}
                />
              </div>
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen((prev) => !prev)}
                aria-expanded={isMobileFilterOpen}
                aria-controls="dashboard-filter-panel"
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  isMobileFilterOpen || activeFilterCount > 0
                    ? 'border-[#D9232E]/40 bg-[#FEF2F2]/70 text-[#B91C26]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                )}
              >
                <Filter className="w-3.5 h-3.5 shrink-0" />
                <span className="tabular-nums">
                  Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </span>
                <ChevronDown
                  className={cn(
                    'w-3.5 h-3.5 transition-transform',
                    isMobileFilterOpen && 'rotate-180'
                  )}
                />
              </button>
            </div>
          </div>

          {/* Right (Desktop lg+): Quiet Single-Row Inline Filter Controls */}
          <div
            id="dashboard-filter-panel"
            className={cn(
              'py-2.5 lg:py-0 border-t border-slate-100 lg:border-t-0 flex-col lg:flex-row lg:items-center gap-1.5 xl:gap-2 min-w-0',
              isMobileFilterOpen ? 'flex' : 'hidden lg:flex'
            )}
          >
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap lg:flex-nowrap items-center gap-1.5 xl:gap-2 w-full lg:w-auto">
              <label htmlFor="dashboard-section-filter" className="sr-only">
                Section
              </label>
              <select
                id="dashboard-section-filter"
                aria-label="Section"
                value={currentSection}
                disabled={accessibleSections.length <= 1}
                onChange={(e) => onSectionChange(e.target.value as Section)}
                className="bg-white hover:bg-slate-50 border border-slate-200/80 rounded-lg px-2 xl:px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {accessibleSections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec === 'All' ? 'Semua Section' : `Section ${sec}`}
                  </option>
                ))}
              </select>

              {isManagerOrLead && (
                <>
                  <label htmlFor="dashboard-pic-filter" className="sr-only">
                    PIC
                  </label>
                  <select
                    id="dashboard-pic-filter"
                    aria-label="PIC"
                    value={selectedPIC}
                    onChange={(e) => setSelectedPIC(e.target.value)}
                    className="bg-white hover:bg-slate-50 border border-slate-200/80 rounded-lg px-2 xl:px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-colors cursor-pointer"
                  >
                    <option value="All">Semua PIC</option>
                    {allPICsList.map((pic) => (
                      <option key={pic} value={pic}>
                        {pic}
                      </option>
                    ))}
                  </select>
                </>
              )}

              <label htmlFor="dashboard-period-filter" className="sr-only">
                Periode
              </label>
              <select
                id="dashboard-period-filter"
                aria-label="Periode"
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value as DashboardPeriodFilter)}
                className={cn(
                  'bg-white hover:bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5 min-w-[140px] text-xs font-medium text-slate-600 hover:text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E] transition-colors cursor-pointer',
                  isManagerOrLead && 'col-span-2 sm:col-span-1'
                )}
              >
                {PERIOD_LABELS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <div className="hidden xl:block h-4 w-px bg-slate-200 mx-0.5" />

              {/* Compact Scope Switcher */}
              <div
                role="group"
                aria-label="Filter tipe project Main, Additional, atau Panel MI"
                data-testid="dashboard-scope-switcher"
                className={cn(
                  'col-span-2 sm:col-span-1 sm:inline-flex items-center gap-0.5 bg-slate-100/80 p-0.5 rounded-lg shrink-0 grid',
                  hasPanelMiInScope ? 'grid-cols-4' : 'grid-cols-3'
                )}
              >
                {(
                  [
                    { id: 'ALL', label: 'Semua' },
                    { id: 'MAIN', label: 'Main' },
                    { id: 'ADDITIONAL', label: 'Additional' },
                    ...(hasPanelMiInScope
                      ? [{ id: 'ADDITIONAL_PANEL_MI' as const, label: 'Panel MI' }]
                      : []),
                  ] as { id: DashboardScopeFilter; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={scopeFilter === item.id}
                    onClick={() => setScopeFilter(item.id)}
                    className={cn(
                      'px-2 xl:px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 text-center cursor-pointer',
                      scopeFilter === item.id
                        ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="hidden lg:inline-block text-xs font-semibold text-[#D9232E] hover:text-[#B91C26] whitespace-nowrap shrink-0 cursor-pointer ml-0.5"
              >
                Reset
              </button>
            )}

            <div className="hidden xl:block h-4 w-px bg-slate-200 mx-0.5" />

            <div data-tour="dashboard-export" className="hidden lg:block shrink-0">
              <ExportDropdown
                label="Export"
                testId="dashboard-export-btn"
                isExporting={isExporting}
                items={dashboardExportItems}
              />
            </div>
          </div>
        </div>

        {/* Mobile quiet active filter summary when collapsed */}
        {!isMobileFilterOpen && activeFilterCount > 0 && (
          <div className="lg:hidden pb-2 text-[11px] text-slate-500 truncate">
            Aktif: {mobileFilterSummaryParts.join(' · ')}
          </div>
        )}
      </div>

      {/* Main Scrollable Content Canvas */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto min-h-0 px-4 sm:px-6 py-4 sm:py-5"
      >
        <div className="w-full flex flex-col gap-5">
          {/* TAB 1: RINGKASAN & RISIKO */}
          {activeTab === 'overview' && (
            <>
              {/* Calm Executive Summary Strip */}
              <div
                role="status"
                aria-label="Ringkasan harian dashboard"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-0.5"
              >
                <div className="flex items-start sm:items-center gap-2 min-w-0 text-[13px] text-slate-600 leading-snug flex-wrap">
                  {summaryInsight.tone === 'healthy' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                  ) : (
                    <AlertTriangle
                      className={cn(
                        'w-4 h-4 shrink-0 mt-0.5 sm:mt-0',
                        summaryInsight.tone === 'critical' ? 'text-rose-500' : 'text-amber-500'
                      )}
                    />
                  )}
                  <span className="font-medium text-slate-800">
                    {summaryInsight.headline}
                  </span>
                  {summaryInsight.detail && (
                    <>
                      <span aria-hidden="true" className="hidden lg:inline text-slate-300">
                        ·
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {summaryInsight.detail}
                      </span>
                    </>
                  )}
                </div>

                {isManagerOrLead && activePICs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('team')}
                    className="self-start sm:self-center inline-flex items-center gap-1 text-xs font-semibold text-[#D9232E] hover:text-[#B91C26] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Cek beban tim
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* 4 EXECUTIVE KPI CARDS (Scoped strictly to Ringkasan tab) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => navigateWithContext(null)}
                  className="bg-white border border-slate-200/80 rounded-xl p-3.5 sm:p-5 flex flex-col justify-between text-left cursor-pointer hover:border-slate-300 hover:shadow-xs transition-all group min-w-0"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 min-w-0">
                      <FolderKanban className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">Total Project</span>
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#D9232E] transition-colors shrink-0" />
                  </div>
                  <div className="mt-3">
                    <div className="flex items-baseline gap-1.5 sm:gap-2">
                      <span className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 tabular-nums leading-none">
                        {stats.totalProjects}
                      </span>
                      <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                        project
                      </span>
                    </div>
                    <div className="mt-2.5 text-xs text-slate-500 tabular-nums truncate">
                      <span className="sm:hidden">
                        Main {mainAdditionalCounts.mainCount} · Add {mainAdditionalCounts.additionalCount}
                        {(hasPanelMiInScope || mainAdditionalCounts.panelMiCount > 0) &&
                          ` · MI ${mainAdditionalCounts.panelMiCount}`}
                      </span>
                      <span className="hidden sm:inline">
                        Main {mainAdditionalCounts.mainCount} · Additional{' '}
                        {mainAdditionalCounts.additionalCount}
                        {(hasPanelMiInScope || mainAdditionalCounts.panelMiCount > 0) &&
                          ` · Panel MI ${mainAdditionalCounts.panelMiCount}`}
                      </span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => navigateWithContext('Completed')}
                  className="bg-white border border-slate-200/80 rounded-xl p-3.5 sm:p-5 flex flex-col justify-between text-left cursor-pointer hover:border-slate-300 hover:shadow-xs transition-all group min-w-0"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 min-w-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="whitespace-nowrap">Project Selesai</span>
                    </span>
                    <span className="hidden sm:inline text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {stats.completedPercentage}%
                    </span>
                  </div>
                  <div className="mt-3">
                    <div className="flex items-baseline justify-between sm:justify-start gap-2">
                      <div className="flex items-baseline gap-1.5 sm:gap-2">
                        <span className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 tabular-nums leading-none">
                          {stats.completedProjects}
                        </span>
                        <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                          selesai
                        </span>
                      </div>
                      <span className="sm:hidden text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {stats.completedPercentage}%
                      </span>
                    </div>
                    <div className="mt-2.5 text-xs text-slate-500 tabular-nums truncate">
                      Aktif {stats.ongoingProjects + stats.overdueProjects} · Ditunda {stats.holdCancelProjects}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleFocusWatchlist}
                  className="bg-white border border-slate-200/80 rounded-xl p-3.5 sm:p-5 flex flex-col justify-between text-left cursor-pointer hover:border-slate-300 hover:shadow-xs transition-all group min-w-0"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 min-w-0">
                      <Clock
                        className={cn(
                          'w-3.5 h-3.5 shrink-0',
                          watchlist.counts.overdue > 0 ? 'text-rose-500' : 'text-slate-400'
                        )}
                      />
                      <span className="whitespace-nowrap">Perlu Perhatian</span>
                    </span>
                    <span
                      className={cn(
                        'hidden xl:inline text-xs font-semibold tabular-nums whitespace-nowrap',
                        watchlist.counts.overdue > 0 ? 'text-rose-600' : 'text-emerald-700'
                      )}
                    >
                      {watchlist.counts.overdue > 0
                        ? `${watchlist.counts.overdue} terlambat`
                        : 'Aman'}
                    </span>
                  </div>
                  <div className="mt-3">
                    <div className="flex items-baseline gap-1.5 sm:gap-2">
                      <span
                        className={cn(
                          'text-2xl sm:text-[28px] font-bold tracking-tight tabular-nums leading-none',
                          watchlist.counts.all > 0 ? 'text-rose-600' : 'text-slate-900'
                        )}
                      >
                        {watchlist.counts.all}
                      </span>
                      <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                        berisiko
                      </span>
                    </div>
                    <div className="mt-2.5 text-xs text-slate-500 tabular-nums truncate">
                      <span className="xl:hidden">
                        Telat {watchlist.counts.overdue} · ≤14h {watchlist.counts.dueSoon} · Ext {watchlist.counts.extended}
                      </span>
                      <span className="hidden xl:inline">
                        Jatuh tempo ≤ 14h: {watchlist.counts.dueSoon} · Extend: {watchlist.counts.extended}
                      </span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => navigateWithContext('Critical Delays')}
                  className="bg-white border border-slate-200/80 rounded-xl p-3.5 sm:p-5 flex flex-col justify-between text-left cursor-pointer hover:border-slate-300 hover:shadow-xs transition-all group min-w-0"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 min-w-0">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#D9232E] shrink-0" />
                      <span className="whitespace-nowrap">On-Time SLA</span>
                    </span>
                    <span className="hidden xl:inline text-xs font-medium text-slate-400 tabular-nums whitespace-nowrap">
                      Target 85%
                    </span>
                  </div>
                  <div className="mt-3">
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 tabular-nums leading-none">
                        {onTimeSlaRate.toFixed(1)}%
                      </span>
                    </div>
                    <div className={cn('mt-2.5 text-xs font-medium truncate', slaTone.text)}>
                      {slaTone.label}
                    </div>
                  </div>
                </button>
              </div>

              {/* Priority 1: Action Watchlist */}
              <div ref={watchlistSectionRef}>
                <ActionWatchlistPanel
                  watchlist={watchlist}
                  onOpenProject={handleOpenProject}
                  onNavigateFilter={(filter) => navigateWithContext(filter)}
                />
              </div>

              {/* 2-COLUMN ANALYTICS ROW */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                {/* DONUT CHART */}
                <div className="bg-white border border-slate-200/80 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
                  <div>
                    <h2 className="text-[15px] font-semibold text-slate-900">
                      Rasio Penyelesaian Project
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Target Departemen R&amp;D: 85% Selesai · Ditunda / Batal dihitung terpisah
                    </p>
                  </div>

                  <div className="flex justify-center items-center relative w-full min-w-0 h-52 my-3">
                    <ResponsiveContainer
                      width="100%"
                      height="100%"
                      minWidth={0}
                      minHeight={208}
                      initialDimension={{ width: 260, height: 208 }}
                    >
                      <PieChart>
                        <Pie
                          data={donutData}
                          cx="50%"
                          cy="50%"
                          innerRadius={68}
                          outerRadius={86}
                          paddingAngle={2}
                          dataKey="value"
                          stroke="none"
                          isAnimationActive={false}
                        />
                        <Tooltip
                          formatter={(value: number, name: string) => [`${value} Project`, name]}
                          contentStyle={{
                            borderRadius: '10px',
                            border: '1px solid #e2e8f0',
                            fontSize: '12px',
                            boxShadow: '0 4px 12px rgb(15 23 42 / 0.08)',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-2xl font-bold text-slate-900 tabular-nums">
                        {stats.completedPercentage}%
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 mt-0.5">
                        Selesai
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => navigateWithContext('Completed')}
                      className="w-full flex items-center justify-between text-xs px-2.5 py-2 rounded-lg hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-2.5 h-2.5 rounded-xs bg-[#10b981]" />
                        <span className="text-slate-600 font-medium">Selesai (Completed)</span>
                      </div>
                      <div className="font-semibold text-slate-900 tabular-nums">
                        {stats.completedProjects} Project{' '}
                        <span className="font-normal text-slate-400">
                          ({stats.completedPercentage}%)
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateWithContext('On-Going')}
                      className="w-full flex items-center justify-between text-xs px-2.5 py-2 rounded-lg hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-2.5 h-2.5 rounded-xs bg-[#f59e0b]" />
                        <span className="text-slate-600 font-medium">Berjalan (On-Going)</span>
                      </div>
                      <div className="font-semibold text-slate-900 tabular-nums">
                        {stats.ongoingProjects} Project{' '}
                        <span className="font-normal text-slate-400">
                          ({stats.ongoingPercentage}%)
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateWithContext('Overdue')}
                      className="w-full flex items-center justify-between text-xs px-2.5 py-2 rounded-lg hover:bg-rose-50/60 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-2.5 h-2.5 rounded-xs bg-[#f43f5e]" />
                        <span className="text-slate-600 font-medium">Terlambat (Overdue)</span>
                      </div>
                      <div className="font-semibold text-rose-600 tabular-nums">
                        {stats.overdueProjects} Project{' '}
                        <span className="font-normal text-rose-400">
                          ({stats.overduePercentage}%)
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateWithContext('Hold/Cancel')}
                      className="w-full flex items-center justify-between text-xs px-2.5 py-2 rounded-lg hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-2.5 h-2.5 rounded-xs bg-[#94a3b8]" />
                        <span className="text-slate-600 font-medium">Ditunda / Batal (Hold/Cancel)</span>
                      </div>
                      <div className="font-semibold text-slate-900 tabular-nums">
                        {stats.holdCancelProjects} Project{' '}
                        <span className="font-normal text-slate-400">
                          ({stats.holdCancelPercentage}%)
                        </span>
                      </div>
                    </button>
                  </div>
                </div>

                {/* COMPLEXITY BREAKDOWN */}
                <div className="bg-white border border-slate-200/80 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
                  <div>
                    <h2 className="text-[15px] font-semibold text-slate-900">
                      Rincian Berdasarkan Kategori Project
                    </h2>
                    <p className="text-xs text-slate-500 mt-1 mb-5">
                      Klik kategori untuk melihat daftar project di Projects Hub
                    </p>

                    <div className="space-y-3">
                      {(
                        [
                          {
                            key: 'Heavy',
                            title: 'Heavy Project',
                            subtitle: 'Tingkat Tinggi',
                            desc: 'Pengembangan produk baru, formulasi kompleks, validasi penuh',
                            completed: stats.heavyCompleted,
                            total: stats.heavyCount,
                            barBg: 'bg-red-500',
                          },
                          {
                            key: 'Medium',
                            title: 'Medium Project',
                            subtitle: 'Tingkat Menengah',
                            desc: 'Modifikasi proses, uji mesin/kemasan, peningkatan performa',
                            completed: stats.mediumCompleted,
                            total: stats.mediumCount,
                            barBg: 'bg-blue-500',
                          },
                          {
                            key: 'Easy',
                            title: 'Easy Project',
                            subtitle: 'Sederhana',
                            desc: 'Alternatif material minor, evaluasi cepat, penyesuaian spesifikasi',
                            completed: stats.easyCompleted,
                            total: stats.easyCount,
                            barBg: 'bg-pink-500',
                          },
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => navigateWithContext(cat.key)}
                          className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 transition-colors group cursor-pointer"
                        >
                          <div className="flex justify-between items-baseline mb-2 gap-2">
                            <span className="text-[13px] font-semibold text-slate-800 group-hover:text-[#D9232E] transition-colors inline-flex items-center gap-2">
                              <span
                                className={cn('w-1.5 h-3.5 rounded-xs shrink-0 inline-block', cat.barBg)}
                                aria-hidden="true"
                              />
                              <span>{cat.title}</span>
                              <span className="text-xs font-normal text-slate-400">
                                · {cat.subtitle}
                              </span>
                            </span>
                            <span className="text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                              {cat.completed}{' '}
                              <span className="font-normal text-slate-400">
                                / {cat.total} selesai
                              </span>
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-300',
                                cat.barBg
                              )}
                              style={{
                                width: `${cat.total > 0 ? (cat.completed / cat.total) * 100 : 0}%`,
                              }}
                            />
                          </div>
                          <div className="flex justify-between items-center mt-1.5 text-[11px] text-slate-500">
                            <span className="truncate">{cat.desc}</span>
                            <span className="tabular-nums text-slate-400 shrink-0 ml-2">
                              {cat.total > 0 ? Math.round((cat.completed / cat.total) * 100) : 0}%
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500">
                    <div className="flex gap-4">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-xs bg-red-500" />
                        <span>Heavy</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-xs bg-blue-500" />
                        <span>Medium</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-xs bg-pink-500" />
                        <span>Easy</span>
                      </div>
                    </div>
                    <span className="text-slate-400">Sisa bar: Aktif &amp; Ditunda</span>
                  </div>
                </div>
              </div>

              {/* Quiet Bridge to Analisa Tab */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 px-0.5 text-xs text-slate-500">
                <span>
                  Ingin lihat grafik tren KPI bulanan, bottleneck 14 tahap SLA, dan audit kelengkapan review?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('governance');
                    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#D9232E] hover:text-[#B91C26] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
                >
                  Buka tab Analisa
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {/* TAB 2: TIM & SECTION (Full viewport space without redundant overview cards) */}
          {activeTab === 'team' && isManagerOrLead && (
            <div className="flex flex-col gap-5 sm:gap-6">
              <TeamWorkloadPanel
                rows={teamWorkload}
                periodLabel={periodBadgeLabel}
                onInspectPIC={(picKey, sec) =>
                  navigateWithContext(
                    null,
                    sec && accessibleSections.includes(sec) ? sec : currentSection,
                    picKey
                  )
                }
              />

              {canCompareSections && (
                <SectionScorecardPanel
                  rows={sectionScorecard}
                  currentSection={currentSection}
                  periodLabel={periodBadgeLabel}
                  onSelectSection={(sec) => onSectionChange(sec)}
                />
              )}
            </div>
          )}

          {/* TAB 3: PROSES & ANALISA */}
          {activeTab === 'governance' && (
            <div className="flex flex-col gap-5 sm:gap-6">
              <section
                aria-label="Trend Pencapaian Kinerja R&D"
                className="bg-white border border-slate-200/80 rounded-xl p-5 sm:p-6 flex flex-col gap-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-semibold text-slate-900">
                      Trend Pencapaian Kinerja R&amp;D{' '}
                      {isManagerOrLead && selectedPIC !== 'All'
                        ? `(${selectedPIC})`
                        : currentSection !== 'All'
                        ? `(${currentSection})`
                        : ''}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                      {kpiTrendMode === 'cumulative'
                        ? 'Nilai Akhir KPI Terbobot Kumulatif'
                        : 'Nilai Akhir KPI Terbobot Per Bulan'}{' '}
                      · {periodRangeText}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between sm:justify-start gap-3">
                    <div
                      role="group"
                      aria-label="Mode grafik tren KPI"
                      className="grid grid-cols-2 sm:inline-flex items-center gap-0.5 bg-slate-100/80 p-0.5 rounded-lg w-full sm:w-auto"
                    >
                      <button
                        type="button"
                        aria-pressed={kpiTrendMode === 'cumulative'}
                        onClick={() => setKpiTrendMode('cumulative')}
                        className={cn(
                          'px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer text-center',
                          kpiTrendMode === 'cumulative'
                            ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                            : 'text-slate-500 hover:text-slate-800'
                        )}
                      >
                        Kumulatif ({periodBadgeLabel})
                      </button>
                      <button
                        type="button"
                        aria-pressed={kpiTrendMode === 'monthly'}
                        onClick={() => setKpiTrendMode('monthly')}
                        className={cn(
                          'px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer text-center',
                          kpiTrendMode === 'monthly'
                            ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                            : 'text-slate-500 hover:text-slate-800'
                        )}
                      >
                        Bulanan
                      </button>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums shrink-0">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                        <span className="w-3 h-0.5 bg-[#D9232E] inline-block rounded-full" />
                        Skor ({trendSeries.latestScore.toFixed(1)})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-0.5 border-t-2 border-dashed border-rose-500 inline-block" />
                        Target 80.0
                      </span>
                    </div>
                  </div>
                </div>

                <div className="h-56 sm:h-68 w-full min-w-0 relative">
                  <ResponsiveContainer
                    width="100%"
                    height="100%"
                    minWidth={0}
                    minHeight={224}
                    initialDimension={{ width: 640, height: 224 }}
                  >
                    <LineChart
                      data={trendSeries.points}
                      margin={{ top: 10, right: 16, left: -8, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="name"
                        axisLine={{ stroke: '#e2e8f0' }}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        dy={8}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        dx={-4}
                        domain={[0, 100]}
                        ticks={[0, 20, 40, 60, 80, 100]}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                          boxShadow: '0 4px 12px rgb(15 23 42 / 0.08)',
                        }}
                        itemStyle={{ color: '#1e293b', fontWeight: 600 }}
                        formatter={(value: number | null, name: string) => [
                          value === null ? 'Di luar periode' : `${value}`,
                          name === 'ideal'
                            ? 'Target Ideal'
                            : kpiTrendMode === 'cumulative'
                            ? `KPI Kumulatif (${periodBadgeLabel})`
                            : 'KPI Bulanan',
                        ]}
                      />
                      <Line
                        type="monotone"
                        dataKey="ideal"
                        stroke="#f43f5e"
                        strokeWidth={1.5}
                        strokeDasharray="5 5"
                        dot={false}
                        activeDot={false}
                        name="ideal"
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="score"
                        stroke="#D9232E"
                        strokeWidth={2.5}
                        connectNulls={false}
                        dot={{ r: 3.5, strokeWidth: 2, fill: '#D9232E' }}
                        activeDot={{ r: 5.5 }}
                        name="score"
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* Coaching Strip: Weakest KPI Components */}
                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 tabular-nums">
                    <span className="font-semibold text-slate-800">Fokus perbaikan KPI:</span>
                    {kpiAudit.weakestComponents.slice(0, 3).map((comp, idx) => (
                      <React.Fragment key={comp.key}>
                        {idx > 0 && (
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                        )}
                        <span>
                          {comp.label}{' '}
                          <strong
                            className={
                              comp.avgAch >= 80
                                ? 'text-emerald-700'
                                : comp.avgAch >= 50
                                ? 'text-amber-700'
                                : 'text-rose-700'
                            }
                          >
                            {comp.avgAch}%
                          </strong>
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      governanceSectionRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      })
                    }
                    className="text-xs font-semibold text-[#D9232E] hover:text-[#B91C26] whitespace-nowrap shrink-0 cursor-pointer text-left"
                  >
                    Lihat audit kelengkapan KPI ↓
                  </button>
                </div>
              </section>

              <div className="space-y-4 sm:space-y-5">
                <BottleneckPanel
                  rows={bottleneckRows}
                  onFilterByStage={(stageIndex) => navigateWithContext(`Stage:${stageIndex}`)}
                />

                <PortfolioMixPanel
                  mix={portfolioMix}
                  onFilterSheetGroup={(group) => navigateWithContext(group)}
                />
              </div>

              <div ref={governanceSectionRef}>
                <KPIGovernancePanel
                  audit={kpiAudit}
                  onOpenProject={handleOpenProject}
                  onNavigateToSupport={handleNavigateSupport}
                  onFilterMissingReview={() => navigateWithContext('Missing Review')}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <DashboardPptExportModal
        isOpen={isPptModalOpen}
        onClose={() => setIsPptModalOpen(false)}
        currentUser={currentUser}
        accessibleSections={accessibleSections}
        projects={projects}
        manualKPIs={manualKPIs}
        teamUsers={teamUsers}
        selectedYear={selectedYear}
        initialSection={currentSection}
        initialPic={selectedPIC}
        initialPeriod={periodFilter}
        initialScope={scopeFilter}
        initialKpiTrendMode={kpiTrendMode}
      />
    </div>
  );
}
