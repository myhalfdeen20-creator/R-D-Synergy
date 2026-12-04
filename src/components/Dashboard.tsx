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
} from 'lucide-react';
import {
  calculateDashboardStats,
  calculateOverallSLACompliance,
  cn,
  extractPICs,
  MONTHS,
} from '../utils';
import {
  DashboardPeriodFilter,
  DashboardScopeFilter,
  KPITrendMode,
  buildActionWatchlist,
  buildExecutiveSummaryInsight,
  buildKPIGovernanceAudit,
  buildKPITrendSeries,
  buildPortfolioMixAndRequesters,
  buildSectionHealthScorecard,
  buildStageBottleneckAnalysis,
  buildTeamWorkloadMatrix,
  filterProjectsByScopeAndPeriod,
} from '../utils/dashboardAnalytics';
import { ActionWatchlistPanel } from './dashboard/ActionWatchlistPanel';
import { TeamWorkloadPanel } from './dashboard/TeamWorkloadPanel';
import { SectionScorecardPanel } from './dashboard/SectionScorecardPanel';
import { BottleneckPanel } from './dashboard/BottleneckPanel';
import { PortfolioMixPanel } from './dashboard/PortfolioMixPanel';
import { KPIGovernancePanel } from './dashboard/KPIGovernancePanel';

type DashboardTab = 'overview' | 'team' | 'governance';

interface DashboardProps {
  projects: Project[];
  role: Role;
  selectedYear: string;
  accessibleSections: Section[];
  currentSection: Section;
  onSectionChange: (section: Section) => void;
  manualKPIs?: Record<string, EmployeeSupportData>;
  teamUsers?: UserAccount[];
  onNavigateToProjects?: (
    filter: string | null,
    section?: Section,
    pic?: string
  ) => void;
  onOpenProject?: (project: Project) => void;
  onNavigateToSupport?: (picKey: string, month: string) => void;
}

const PERIOD_LABELS: { id: DashboardPeriodFilter; label: string }[] = [
  { id: 'FULL_YEAR', label: 'Full Year' },
  { id: 'Q1', label: 'Q1 (Jan–Mar)' },
  { id: 'Q2', label: 'Q2 (Apr–Jun)' },
  { id: 'Q3', label: 'Q3 (Jul–Sep)' },
  { id: 'Q4', label: 'Q4 (Okt–Des)' },
  { id: 'CURRENT_MONTH', label: 'Bulan Ini' },
];

export function Dashboard({
  projects,
  role,
  selectedYear,
  accessibleSections,
  currentSection,
  onSectionChange,
  manualKPIs = {},
  teamUsers = [],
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
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const watchlistSectionRef = useRef<HTMLDivElement>(null);
  const governanceSectionRef = useRef<HTMLDivElement>(null);

  const isManagerOrLead = role !== 'PIC / Staff';
  const canCompareSections = accessibleSections.length > 1;

  // Keep activeTab valid when role changes
  useEffect(() => {
    if (!isManagerOrLead && activeTab === 'team') {
      setActiveTab('overview');
    }
  }, [isManagerOrLead, activeTab]);

  // Apply Scope (Main/Additional) and Period (Full Year/Quarter/Month) first across all accessible sections
  const scopedAndPeriodProjects = useMemo(
    () => filterProjectsByScopeAndPeriod(projects, scopeFilter, periodFilter),
    [projects, scopeFilter, periodFilter]
  );

  // Then scope to active section
  const sectionProjects = useMemo(() => {
    if (currentSection === 'All') return scopedAndPeriodProjects;
    return scopedAndPeriodProjects.filter((p) => p.section === currentSection);
  }, [scopedAndPeriodProjects, currentSection]);

  const allPICsList = useMemo(() => {
    const pics = new Set<string>();
    sectionProjects.forEach((p) => {
      extractPICs(p.pic).forEach((individualPic) => {
        if (individualPic && individualPic !== 'TBD') pics.add(individualPic);
      });
    });
    return Array.from(pics).sort();
  }, [sectionProjects]);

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
    ).filter((pic) => pic !== 'TBD');
    return isManagerOrLead && selectedPIC !== 'All' ? [selectedPIC] : allPICs;
  }, [filteredProjects, isManagerOrLead, selectedPIC]);

  const stats = useMemo(
    () => calculateDashboardStats(filteredProjects),
    [filteredProjects]
  );

  const onTimeSlaRate = useMemo(
    () => calculateOverallSLACompliance(filteredProjects),
    [filteredProjects]
  );

  const watchlist = useMemo(
    () => buildActionWatchlist(filteredProjects),
    [filteredProjects]
  );

  const portfolioMix = useMemo(
    () => buildPortfolioMixAndRequesters(filteredProjects),
    [filteredProjects]
  );

  const trendSeries = useMemo(
    () =>
      buildKPITrendSeries(
        filteredProjects,
        manualKPIs,
        selectedYear,
        activePICs,
        kpiTrendMode
      ),
    [filteredProjects, manualKPIs, selectedYear, activePICs, kpiTrendMode]
  );

  const teamWorkload = useMemo(
    () =>
      isManagerOrLead
        ? buildTeamWorkloadMatrix(
            filteredProjects,
            manualKPIs,
            selectedYear,
            teamUsers
          )
        : [],
    [isManagerOrLead, filteredProjects, manualKPIs, selectedYear, teamUsers]
  );

  const sectionScorecard = useMemo(
    () =>
      canCompareSections
        ? buildSectionHealthScorecard(
            scopedAndPeriodProjects,
            manualKPIs,
            selectedYear,
            accessibleSections
          )
        : [],
    [canCompareSections, scopedAndPeriodProjects, manualKPIs, selectedYear, accessibleSections]
  );

  const bottleneckRows = useMemo(
    () => buildStageBottleneckAnalysis(filteredProjects),
    [filteredProjects]
  );

  const kpiAudit = useMemo(
    () =>
      buildKPIGovernanceAudit(
        filteredProjects,
        manualKPIs,
        selectedYear,
        activePICs,
        teamUsers
      ),
    [filteredProjects, manualKPIs, selectedYear, activePICs, teamUsers]
  );

  const donutData = useMemo(
    () => [
      { name: 'Completed', value: stats.completedProjects, fill: '#10b981' },
      { name: 'On-Going', value: stats.ongoingProjects, fill: '#f59e0b' },
      { name: 'Overdue', value: stats.overdueProjects, fill: '#f43f5e' },
      { name: 'Hold/Cancel', value: stats.holdCancelProjects, fill: '#94a3b8' },
    ],
    [stats]
  );

  const summaryInsight = useMemo(
    () =>
      buildExecutiveSummaryInsight({
        totalProjects: stats.totalProjects,
        completedProjects: stats.completedProjects,
        onTimeSlaRate,
        watchlist,
        teamWorkload,
        isManagerOrLead,
      }),
    [stats.totalProjects, stats.completedProjects, onTimeSlaRate, watchlist, teamWorkload, isManagerOrLead]
  );

  const handleFocusWatchlist = () => {
    if (watchlist.counts.all === 0) {
      navigateWithContext('Active');
      return;
    }
    if (activeTab !== 'overview') {
      setActiveTab('overview');
      setTimeout(() => {
        watchlistSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      watchlistSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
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
      ? { text: 'text-emerald-700', label: 'Sesuai target ≥85%' }
      : onTimeSlaRate >= 70
      ? { text: 'text-amber-700', label: 'Di bawah target 85%' }
      : { text: 'text-rose-700', label: 'Kritis (<70%)' };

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

  const cutoffMonthLabel = MONTHS[trendSeries.cutoffMonthIndex] || 'Des';
  const activeFilterCount =
    (scopeFilter !== 'ALL' ? 1 : 0) +
    (periodFilter !== 'FULL_YEAR' ? 1 : 0) +
    (isManagerOrLead && selectedPIC !== 'All' ? 1 : 0) +
    (accessibleSections.length > 1 && currentSection !== 'All' ? 1 : 0);

  const hasActiveFilters =
    scopeFilter !== 'ALL' ||
    periodFilter !== 'FULL_YEAR' ||
    selectedPIC !== 'All';

  const activePeriodLabel =
    PERIOD_LABELS.find((p) => p.id === periodFilter)?.label ?? 'Full Year';
  const activeScopeLabel =
    scopeFilter === 'ALL' ? 'Semua' : scopeFilter === 'MAIN' ? 'Main' : 'Additional';

  const mobileFilterSummaryParts = [
    currentSection === 'All' ? 'All Sections' : currentSection,
    ...(isManagerOrLead && selectedPIC !== 'All' ? [selectedPIC] : []),
    activePeriodLabel,
    ...(scopeFilter !== 'ALL' ? [activeScopeLabel] : []),
  ];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F8F9FB]">
      {/* ClickUp-style Flush Single-Row View & Filter Bar */}
      <div className="bg-white border-b border-slate-200/80 px-4 sm:px-6 shrink-0">
        <div className="max-w-[1360px] mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          {/* Left: Clean Underline View Tabs */}
          <div className="flex items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Tampilan Dashboard"
              className="flex items-center gap-5 sm:gap-6 overflow-x-auto"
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
                      'relative py-3 text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#5B52F0]',
                      isSelected
                        ? 'font-semibold text-slate-900'
                        : 'font-medium text-slate-500 hover:text-slate-800'
                    )}
                  >
                    <span className="sm:hidden">{tab.label}</span>
                    <span className="hidden sm:inline">{tab.desktopLabel}</span>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] bg-[#5B52F0] rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Mobile Filter Drawer Trigger (< lg) */}
            <div className="flex lg:hidden items-center gap-1.5 shrink-0 py-1.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setScopeFilter('ALL');
                    setPeriodFilter('FULL_YEAR');
                    setSelectedPIC('All');
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 px-1.5 py-1 cursor-pointer"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen((prev) => !prev)}
                aria-expanded={isMobileFilterOpen}
                aria-controls="dashboard-filter-panel"
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                  isMobileFilterOpen || activeFilterCount > 0
                    ? 'border-[#5B52F0]/40 bg-[#EEF0FF]/70 text-[#4338CA]'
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

          {/* Right (Desktop lg+): Quiet Inline Filter Controls on Same Row */}
          <div
            id="dashboard-filter-panel"
            className={cn(
              'py-2.5 lg:py-0 border-t border-slate-100 lg:border-t-0 flex-col lg:flex-row lg:items-center gap-2',
              isMobileFilterOpen ? 'flex' : 'hidden lg:flex'
            )}
          >
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
              <label htmlFor="dashboard-section-filter" className="sr-only">
                Section
              </label>
              <select
                id="dashboard-section-filter"
                aria-label="Section"
                value={currentSection}
                disabled={accessibleSections.length <= 1}
                onChange={(e) => onSectionChange(e.target.value as Section)}
                className="bg-white hover:bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0] transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {accessibleSections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec === 'All' ? 'All Sections' : `Section ${sec}`}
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
                    className="bg-white hover:bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0] transition-colors cursor-pointer"
                  >
                    <option value="All">All PICs</option>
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
                  'bg-white hover:bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B52F0]/15 focus:border-[#5B52F0] transition-colors cursor-pointer',
                  isManagerOrLead && 'col-span-2 sm:col-span-1'
                )}
              >
                {PERIOD_LABELS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <div className="hidden lg:block h-4 w-px bg-slate-200 mx-0.5" />

              {/* Compact Scope Switcher */}
              <div
                role="group"
                aria-label="Filter tipe project Main atau Additional"
                className="col-span-2 sm:col-span-1 grid grid-cols-3 sm:inline-flex items-center gap-0.5 bg-slate-100/80 p-0.5 rounded-lg"
              >
                {(
                  [
                    { id: 'ALL', label: 'Semua' },
                    { id: 'MAIN', label: 'Main' },
                    { id: 'ADDITIONAL', label: 'Additional' },
                  ] as { id: DashboardScopeFilter; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={scopeFilter === item.id}
                    onClick={() => setScopeFilter(item.id)}
                    className={cn(
                      'px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 text-center cursor-pointer',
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
                onClick={() => {
                  setScopeFilter('ALL');
                  setPeriodFilter('FULL_YEAR');
                  setSelectedPIC('All');
                }}
                className="hidden lg:inline-block text-xs font-medium text-[#5B52F0] hover:text-[#4338CA] whitespace-nowrap shrink-0 cursor-pointer ml-1"
              >
                Reset
              </button>
            )}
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
        className="flex-1 overflow-y-auto min-h-0 px-4 sm:px-6 py-5 sm:py-6"
      >
        <div className="max-w-[1360px] mx-auto w-full flex flex-col gap-5 sm:gap-6">
          {/* QUIET EXECUTIVE CONTEXT LINE (No boxed banner — calm 1-line orientation) */}
          {activeTab === 'overview' && (
            <div
              role="status"
              aria-label="Ringkasan harian dashboard"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-0.5"
            >
              <div className="flex items-start sm:items-center gap-2 min-w-0 text-[13px] text-slate-600 leading-snug">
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
                <span aria-hidden="true" className="hidden xl:inline text-slate-300">
                  ·
                </span>
                <span className="hidden xl:inline text-xs text-slate-500 tabular-nums">
                  Periode {selectedYear === 'All' ? 'Semua Tahun' : selectedYear} · Target SLA 85%
                </span>
              </div>

              {isManagerOrLead && teamWorkload.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('team')}
                  className="self-start sm:self-center inline-flex items-center gap-1 text-xs font-semibold text-[#5B52F0] hover:text-[#4338CA] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cek beban tim
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* 4 CALM EXECUTIVE KPI CARDS (Zero rainbow icon boxes, crisp typographic hierarchy) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <button
              type="button"
              onClick={() => navigateWithContext(null)}
              className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 flex flex-col justify-between text-left cursor-pointer hover:border-slate-300 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 truncate">
                  Total Project
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#5B52F0] transition-colors shrink-0" />
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 tabular-nums leading-none">
                    {stats.totalProjects}
                  </span>
                  <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                    project
                  </span>
                </div>
                <div className="mt-2.5 text-xs text-slate-500 tabular-nums truncate">
                  Main {portfolioMix.mainCount} · Add {portfolioMix.additionalCount}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateWithContext('Completed')}
              className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 flex flex-col justify-between text-left cursor-pointer hover:border-slate-300 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 truncate">
                  Project Selesai
                </span>
                <span className="text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                  {stats.completedPercentage}%
                </span>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 tabular-nums leading-none">
                    {stats.completedProjects}
                  </span>
                  <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                    closed
                  </span>
                </div>
                <div className="mt-2.5 text-xs text-slate-500 tabular-nums truncate">
                  Aktif {stats.ongoingProjects + stats.overdueProjects} · Hold {stats.holdCancelProjects}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleFocusWatchlist}
              className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 flex flex-col justify-between text-left cursor-pointer hover:border-slate-300 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 truncate">
                  Perlu Perhatian
                </span>
                <span
                  className={cn(
                    'hidden sm:inline text-xs font-semibold tabular-nums whitespace-nowrap',
                    watchlist.counts.overdue > 0 ? 'text-rose-600' : 'text-emerald-700'
                  )}
                >
                  {watchlist.counts.overdue > 0
                    ? `${watchlist.counts.overdue} terlambat`
                    : 'Aman'}
                </span>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span
                    className={cn(
                      'text-2xl sm:text-[28px] font-bold tracking-tight tabular-nums leading-none',
                      watchlist.counts.all > 0 ? 'text-rose-600' : 'text-slate-900'
                    )}
                  >
                    {watchlist.counts.all}
                  </span>
                  <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                    aktif berisiko
                  </span>
                </div>
                <div className="mt-2.5 text-xs text-slate-500 tabular-nums truncate">
                  <span className="sm:hidden">
                    Telat {watchlist.counts.overdue} · Due {watchlist.counts.dueSoon} · Ext {watchlist.counts.extended}
                  </span>
                  <span className="hidden sm:inline">
                    Due ≤14h: {watchlist.counts.dueSoon} · Extend aktif: {watchlist.counts.extended}
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateWithContext('Critical Delays')}
              className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 flex flex-col justify-between text-left cursor-pointer hover:border-slate-300 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 truncate">
                  On-Time SLA
                </span>
                <span className="hidden sm:inline text-xs font-medium text-slate-400 tabular-nums whitespace-nowrap">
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

          {/* TAB 1: RINGKASAN & RISIKO */}
          {activeTab === 'overview' && (
            <>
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
                      Target Departemen R&amp;D: 85% Selesai · Hold/Cancel dihitung terpisah
                    </p>
                  </div>

                  <div className="flex justify-center items-center relative h-52 my-3">
                    <ResponsiveContainer width="100%" height="100%">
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
                        Completed
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => navigateWithContext('Completed')}
                      className="w-full flex items-center justify-between text-xs px-2.5 py-2 -mx-2.5 rounded-lg hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-2.5 h-2.5 rounded-xs bg-[#10b981]" />
                        <span className="text-slate-600 font-medium">Completed / Selesai</span>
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
                      className="w-full flex items-center justify-between text-xs px-2.5 py-2 -mx-2.5 rounded-lg hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-2.5 h-2.5 rounded-xs bg-[#f59e0b]" />
                        <span className="text-slate-600 font-medium">On Going / Berjalan</span>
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
                      className="w-full flex items-center justify-between text-xs px-2.5 py-2 -mx-2.5 rounded-lg hover:bg-rose-50/60 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-2.5 h-2.5 rounded-xs bg-[#f43f5e]" />
                        <span className="text-slate-600 font-medium">Overdue / Terlambat</span>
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
                      className="w-full flex items-center justify-between text-xs px-2.5 py-2 -mx-2.5 rounded-lg hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-2.5 h-2.5 rounded-xs bg-[#94a3b8]" />
                        <span className="text-slate-600 font-medium">Cancel / Hold</span>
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

                {/* COMPLEXITY BREAKDOWN (Neutral tracks for calm contrast, preserved Red/Blue/Pink bars) */}
                <div className="bg-white border border-slate-200/80 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
                  <div>
                    <h2 className="text-[15px] font-semibold text-slate-900">
                      Rincian Berdasarkan Kategori Project
                    </h2>
                    <p className="text-xs text-slate-500 mt-1 mb-5">
                      Klik kategori untuk melihat daftar project di Projects Hub
                    </p>

                    <div className="space-y-4">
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
                          className="w-full text-left p-2.5 -mx-2.5 rounded-lg hover:bg-slate-50 transition-colors group cursor-pointer"
                        >
                          <div className="flex justify-between items-baseline mb-2 gap-2">
                            <span className="text-[13px] font-semibold text-slate-800 group-hover:text-[#5B52F0] transition-colors inline-flex items-center gap-1.5">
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
                    <span className="text-slate-400">Sisa bar: Aktif &amp; Hold</span>
                  </div>
                </div>
              </div>

              {/* Quiet Unboxed Bridge to Analisa Tab */}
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
                  className="inline-flex items-center gap-1 font-semibold text-[#5B52F0] hover:text-[#4338CA] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
                >
                  Buka tab Analisa
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {/* TAB 2: TIM & SECTION */}
          {activeTab === 'team' && isManagerOrLead && (
            <div className="flex flex-col gap-5 sm:gap-6">
              <TeamWorkloadPanel
                rows={teamWorkload}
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
                        ? 'Nilai Akhir KPI Terbobot Kumulatif (YTD)'
                        : 'Nilai Akhir KPI Terbobot Per Bulan (Non-Kumulatif)'}{' '}
                      · {selectedYear === 'All' ? 'Semua Tahun' : `Jan – ${cutoffMonthLabel} ${selectedYear}`}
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
                        Kumulatif (YTD)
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
                        <span className="w-3 h-0.5 bg-[#5B52F0] inline-block rounded-full" />
                        Skor ({trendSeries.latestScore.toFixed(1)})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-0.5 border-t-2 border-dashed border-rose-500 inline-block" />
                        Target 80.0
                      </span>
                    </div>
                  </div>
                </div>

                <div className="h-56 sm:h-68 w-full relative">
              <ResponsiveContainer width="100%" height="100%">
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
                      value === null ? 'Belum berjalan' : `${value}`,
                      name === 'ideal'
                        ? 'Target Ideal'
                        : kpiTrendMode === 'cumulative'
                        ? 'KPI Kumulatif (YTD)'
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
                    stroke="#5B52F0"
                    strokeWidth={2.5}
                    connectNulls={false}
                    dot={{ r: 3.5, strokeWidth: 2, fill: '#5B52F0' }}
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
                    {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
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
                  governanceSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="text-xs font-semibold text-[#5B52F0] hover:text-[#4338CA] whitespace-nowrap shrink-0 cursor-pointer text-left"
              >
                Lihat audit kelengkapan KPI ↓
              </button>
            </div>
          </section>

          <BottleneckPanel
            rows={bottleneckRows}
            onFilterByStage={(stageIndex) => navigateWithContext(`Stage:${stageIndex}`)}
          />

          <PortfolioMixPanel
            mix={portfolioMix}
            onFilterSheetGroup={(group) => navigateWithContext(group)}
          />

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
    </div>
  );
}
