import {
  EmployeeSupportData,
  Project,
  ProjectSheetGroup,
  Role,
  SLA_STEPS,
  Section,
  UserAccount,
  WorkSection,
} from '../types';
import {
  DashboardStats,
  MONTHS,
  calculateDashboardStats,
  calculateOverallSLACompliance,
  extractPICs,
  getActiveStepCounts,
  getEffectiveProjectStatus,
} from '../utils';
import {
  SECTION_LABELS,
  WORK_SECTIONS,
  formatEmployeeLabel,
  getUserByPicKey,
  hasAllSectionAccess,
  isRegisteredPic,
} from '../auth/users';
import {
  ActionWatchlistResult,
  DashboardPeriodFilter,
  DashboardScopeFilter,
  ExecutiveSummaryInsight,
  KPIGovernanceAudit,
  KPITrendMode,
  KPITrendPoint,
  PortfolioMixResult,
  SectionHealthRow,
  StageBottleneckRow,
  TeamWorkloadRow,
  WatchlistItem,
  buildActionWatchlist,
  buildExecutiveSummaryInsight,
  buildKPIGovernanceAudit,
  buildKPITrendSeries,
  buildPortfolioMixAndRequesters,
  buildSectionHealthScorecard,
  buildStageBottleneckAnalysis,
  buildTeamWorkloadMatrix,
  classifySheetGroup,
  filterProjectsByScopeAndPeriod,
  getCurrentActiveStage,
  getPeriodMonthBounds,
} from './dashboardAnalytics';

export type PptHierarchyLevel = 'BOD' | 'SECTION' | 'PIC';

export type PptPresentationStyle = 'boardroom' | 'keynote';

export interface PptStyleMeta {
  style: PptPresentationStyle;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
}

export const PPT_STYLE_META: Record<PptPresentationStyle, PptStyleMeta> = {
  boardroom: {
    style: 'boardroom',
    label: 'Boardroom Detail',
    shortLabel: 'Boardroom Detail',
    tagline: 'Rapat kerja & laporan rinci',
    description:
      'Format laporan korporat lengkap dengan kartu KPI, scorecard multi-kolom, dan tabel watchlist langsung di slide utama.',
  },
  keynote: {
    style: 'keynote',
    label: 'Keynote (TEDx Style)',
    shortLabel: 'Keynote (TEDx)',
    tagline: 'Presentasi panggung & BOD singkat',
    description:
      'Minimalis & sinematik: 1 pesan besar per slide, angka hero raksasa, jeda bab gelap, serta lampiran tabel untuk sesi Q&A.',
  },
};

export interface KeynoteOutlineItem {
  index: string;
  title: string;
  subtitle: string;
  tone: 'dark' | 'light';
}

export function getKeynoteStoryOutline(level: PptHierarchyLevel): KeynoteOutlineItem[] {
  const perfTitle =
    level === 'BOD'
      ? 'Peta Performa Lintas Section'
      : level === 'SECTION'
      ? 'Performa & Kapasitas Tim Section'
      : 'Komposisi & Prioritas Project Pribadi';
  const closingTitle =
    level === 'BOD'
      ? '3 Keputusan Strategis untuk BOD'
      : level === 'SECTION'
      ? '3 Fokus Mitigasi & Dukungan Manager'
      : '3 Prioritas Kerja & Dukungan Atasan';

  return [
    { index: '01', title: 'Cover Sinematik', subtitle: 'Judul utama, cakupan, dan konteks periode', tone: 'dark' },
    { index: '02', title: 'Sorotan Angka Utama', subtitle: 'Satu angka hero raksasa & 3 metrik bukti utama', tone: 'light' },
    { index: '03', title: perfTitle, subtitle: 'Satu visual utama tanpa kepadatan tabel', tone: 'light' },
    { index: '04', title: 'Tantangan Utama & Risiko', subtitle: 'Slide kontras gelap menyorot bottleneck & risiko inti', tone: 'dark' },
    { index: '05', title: 'Lintasan Tren KPI', subtitle: 'Grafik tren lega vs target 80.0 & fokus perbaikan', tone: 'light' },
    { index: '06', title: closingTitle, subtitle: 'Penutup tegas berisi 3 pilar aksi utama', tone: 'dark' },
  ];
}

export type PptSlideSectionKey =
  | 'executiveSummary'
  | 'sectionScorecard'
  | 'teamWorkload'
  | 'picProjects'
  | 'watchlistRisk'
  | 'kpiTrendGovernance'
  | 'bottleneckPortfolio'
  | 'actionPlan';

export interface PptSlideSectionOption {
  key: PptSlideSectionKey;
  label: string;
  description: string;
  defaultEnabled: boolean;
}

export interface PptHierarchyMeta {
  level: PptHierarchyLevel;
  label: string;
  shortLabel: string;
  audienceLabel: string;
  presentationTitle: string;
  description: string;
}

export const PPT_HIERARCHY_META: Record<PptHierarchyLevel, PptHierarchyMeta> = {
  BOD: {
    level: 'BOD',
    label: 'Presentasi ke BOD (Seluruh Departemen R&D)',
    shortLabel: 'Manager → BOD',
    audienceLabel: 'Board of Directors (BOD)',
    presentationTitle: 'Laporan Kinerja & Portofolio Departemen R&D',
    description:
      'Ringkasan eksekutif seluruh section, scorecard perbandingan antar section, eskalasi risiko kritis, bottleneck utama, dan keputusan strategis.',
  },
  SECTION: {
    level: 'SECTION',
    label: 'Presentasi ke Manager R&D (Per Section)',
    shortLabel: 'Section Head → Manager',
    audienceLabel: 'Manager R&D',
    presentationTitle: 'Laporan Progres & Performa Section R&D',
    description:
      'Ringkasan pencapaian section, matriks beban kerja & skor tiap PIC, daftar project berisiko/extend, bottleneck tahap SLA, dan rencana mitigasi.',
  },
  PIC: {
    level: 'PIC',
    label: 'Presentasi ke Atasan (Data PIC Pribadi)',
    shortLabel: 'PIC → Atasan',
    audienceLabel: 'Section Head / Atasan Langsung',
    presentationTitle: 'Laporan Progres & Pencapaian Kinerja PIC',
    description:
      'Ringkasan KPI & On-Time SLA pribadi, rincian seluruh project yang ditangani, kendala tahap SLA, audit kelengkapan data, dan dukungan yang dibutuhkan.',
  },
};

export const PPT_PERIOD_LABELS: Record<DashboardPeriodFilter, string> = {
  FULL_YEAR: 'Setahun Penuh (YTD)',
  Q1: 'Kuartal 1 (Jan–Mar)',
  Q2: 'Kuartal 2 (Apr–Jun)',
  Q3: 'Kuartal 3 (Jul–Sep)',
  Q4: 'Kuartal 4 (Okt–Des)',
  CURRENT_MONTH: 'Bulan Ini',
};

export const PPT_SCOPE_LABELS: Record<DashboardScopeFilter, string> = {
  ALL: 'Semua Project (Main & Additional)',
  MAIN: 'Main Project',
  ADDITIONAL: 'Additional Project',
  ADDITIONAL_PANEL_MI: 'Additional Panel MI',
};

export type PptWatchlistMode = 'concise' | 'full';

export const PPT_SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export function toIndonesianShortMonth(monthName: string): string {
  const idx = MONTHS.indexOf(monthName);
  if (idx >= 0) return PPT_SHORT_MONTHS_ID[idx];
  return monthName;
}

export const MAX_WATCHLIST_ROWS_PER_SLIDE = 8;
export const MAX_WATCHLIST_ROWS_NEXT_PAGE = 11;
export const MAX_CONCISE_WATCHLIST_PAGES = 2; // Top 16 highest-priority risks for executive BOD decks
export const MAX_CONCISE_WATCHLIST_ITEMS =
  MAX_WATCHLIST_ROWS_PER_SLIDE * MAX_CONCISE_WATCHLIST_PAGES;
export const MAX_PIC_PROJECT_ROWS_PER_SLIDE = 8;
export const MAX_TEAM_ROWS_PER_SLIDE = 10;

export function formatIdNumber(value: number): string {
  return Math.round(value).toLocaleString('id-ID');
}

export function formatPicDisplayLabel(fullName: string, picKey: string): string {
  const cleanKey = (picKey || '').trim().toUpperCase();
  const cleanName = (fullName || '').trim();
  if (!cleanName || cleanName.toUpperCase() === cleanKey) {
    const titleCased = cleanKey
      .toLowerCase()
      .replace(/(^|\s|[-/])([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
    return cleanKey ? `${titleCased} (${cleanKey})` : '-';
  }
  return cleanKey ? `${cleanName} (${cleanKey})` : cleanName;
}

export function getAllowedHierarchyLevels(role: Role): PptHierarchyLevel[] {
  if (hasAllSectionAccess(role)) {
    return ['BOD', 'SECTION', 'PIC'];
  }
  if (role === 'Section Head') {
    return ['SECTION', 'PIC'];
  }
  return ['PIC'];
}

export function getDefaultHierarchyLevel(role: Role): PptHierarchyLevel {
  if (hasAllSectionAccess(role)) return 'BOD';
  if (role === 'Section Head') return 'SECTION';
  return 'PIC';
}

export function getAvailableSlideSections(level: PptHierarchyLevel): PptSlideSectionOption[] {
  if (level === 'BOD') {
    return [
      {
        key: 'executiveSummary',
        label: 'Ringkasan Eksekutif & Status Project',
        description: '4 KPI utama, grafik rasio penyelesaian, & kompleksitas',
        defaultEnabled: true,
      },
      {
        key: 'sectionScorecard',
        label: 'Scorecard Perbandingan Antar Section',
        description: 'Grafik & tabel performa NPL, RTL, IMP, MTPP, LAB, ADM',
        defaultEnabled: true,
      },
      {
        key: 'watchlistRisk',
        label: 'Eskalasi Risiko & Project Kritis',
        description: 'Daftar project terlambat, jatuh tempo ≤14h, dan extend',
        defaultEnabled: true,
      },
      {
        key: 'kpiTrendGovernance',
        label: 'Tren KPI Departemen & Fokus Perbaikan',
        description: 'Grafik garis KPI vs target 80.0 & komponen terlemah',
        defaultEnabled: true,
      },
      {
        key: 'bottleneckPortfolio',
        label: 'Bottleneck 14 Tahap SLA & Portofolio',
        description: 'Tahap antrean terbesar, Main vs Additional, & Top Requester',
        defaultEnabled: true,
      },
      {
        key: 'teamWorkload',
        label: 'Kapasitas & Beban Kerja Tim R&D',
        description: 'Distribusi beban kerja PIC berbeban tinggi lintas section',
        defaultEnabled: true,
      },
      {
        key: 'actionPlan',
        label: 'Keputusan Strategis & Tindak Lanjut BOD',
        description: 'Poin eskalasi dan rekomendasi manajemen yang siap diedit',
        defaultEnabled: true,
      },
    ];
  }

  if (level === 'SECTION') {
    return [
      {
        key: 'executiveSummary',
        label: 'Ringkasan Kinerja Section & Status Project',
        description: 'KPI utama section, grafik rasio penyelesaian, & kompleksitas',
        defaultEnabled: true,
      },
      {
        key: 'teamWorkload',
        label: 'Matriks Beban Kerja & Skor PIC',
        description: 'Perbandingan beban aktif, On-Time SLA, dan KPI tiap PIC',
        defaultEnabled: true,
      },
      {
        key: 'watchlistRisk',
        label: 'Watchlist Risiko, Keterlambatan & Extend',
        description: 'Project terlambat, jatuh tempo ≤14h, dan pergeseran jadwal',
        defaultEnabled: true,
      },
      {
        key: 'kpiTrendGovernance',
        label: 'Tren KPI Section & Audit Kelengkapan',
        description: 'Tren bulanan/kumulatif vs target 80.0 & audit review/support',
        defaultEnabled: true,
      },
      {
        key: 'bottleneckPortfolio',
        label: 'Analisa Bottleneck SLA & Portofolio Section',
        description: 'Tahap hambatan utama section, Main/Additional, & requester',
        defaultEnabled: true,
      },
      {
        key: 'actionPlan',
        label: 'Rencana Mitigasi & Dukungan ke Manager',
        description: 'Prioritas perbaikan section & dukungan lintas unit yang diminta',
        defaultEnabled: true,
      },
    ];
  }

  // PIC level
  return [
    {
      key: 'executiveSummary',
      label: 'Ringkasan Pencapaian & KPI Pribadi',
      description: 'Total project, rasio selesai, On-Time SLA, & skor KPI pribadi',
      defaultEnabled: true,
    },
    {
      key: 'picProjects',
      label: 'Daftar Rinci & Progres Project Pribadi',
      description: 'Kode, nama project, tahap SLA aktif, progres %, target, & status',
      defaultEnabled: true,
    },
    {
      key: 'watchlistRisk',
      label: 'Risiko Jadwal, Keterlambatan & Extend',
      description: 'Daftar project yang terlambat/kritis beserta tahap kendala',
      defaultEnabled: true,
    },
    {
      key: 'kpiTrendGovernance',
      label: 'Tren KPI Pribadi & Kelengkapan Review',
      description: 'Grafik tren KPI vs target 80.0, audit benefit/sensorik & support',
      defaultEnabled: true,
    },
    {
      key: 'bottleneckPortfolio',
      label: 'Hambatan Tahap SLA & Sebaran Permintaan',
      description: 'Tahap SLA dengan antrean/delay terbesar & unit requester',
      defaultEnabled: false,
    },
    {
      key: 'actionPlan',
      label: 'Rencana Kerja & Dukungan Atasan',
      description: 'Prioritas tindak lanjut & poin dukungan yang dibutuhkan',
      defaultEnabled: true,
    },
  ];
}

export function getDefaultSlideSelection(
  level: PptHierarchyLevel
): Record<PptSlideSectionKey, boolean> {
  const map: Record<PptSlideSectionKey, boolean> = {
    executiveSummary: false,
    sectionScorecard: false,
    teamWorkload: false,
    picProjects: false,
    watchlistRisk: false,
    kpiTrendGovernance: false,
    bottleneckPortfolio: false,
    actionPlan: false,
  };
  getAvailableSlideSections(level).forEach((opt) => {
    map[opt.key] = opt.defaultEnabled;
  });
  return map;
}

export interface DashboardPptBuildInput {
  currentUser: UserAccount;
  accessibleSections: Section[];
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  teamUsers: UserAccount[];
  selectedYear: string;
  hierarchyLevel: PptHierarchyLevel;
  targetSection: Section;
  targetPic: string;
  periodFilter: DashboardPeriodFilter;
  scopeFilter: DashboardScopeFilter;
  kpiTrendMode: KPITrendMode;
  presentationStyle?: PptPresentationStyle;
  includeKeynoteAppendix?: boolean;
  watchlistMode?: PptWatchlistMode;
  includedSections?: Partial<Record<PptSlideSectionKey, boolean>>;
  referenceDate?: Date;
}

export interface PicProjectDetailRow {
  kodeProject: string;
  namaProject: string;
  section: Section;
  kategori: Project['kategori'];
  sheetGroup: ProjectSheetGroup;
  requestBy: string;
  activeStageLabel: string;
  completedSteps: number;
  totalSteps: number;
  progress: number;
  targetDate: string;
  effectiveStatus: Project['status'];
  delayDays: number;
  notes: string;
}

export interface ActionPlanBlock {
  title: string;
  keynoteTitle?: string;
  keynoteTakeaway?: string;
  bullets: string[];
}

export interface SlaPhaseSummary {
  phaseNumber: 1 | 2 | 3 | 4;
  stageRange: string;
  title: string;
  shortTitle: string;
  stageNumbers: number[];
  activeQueueCount: number;
  delayedOccurrences: number;
  avgDelayWorkingDays: number;
  peakStageNumber: number | null;
  peakStageName: string | null;
  queueSharePct: number;
  isHotspot: boolean;
  isDelayHotspot: boolean;
}

export interface KpiReadinessBar {
  id: 'benefit' | 'sensoric' | 'support';
  label: string;
  shortLabel: string;
  filledCount: number;
  totalCount: number;
  missingCount: number;
  completionPct: number;
  status: 'complete' | 'partial' | 'empty';
}

export interface KpiGapAnatomy {
  targetScore: number;
  recordedScore: number;
  gapToTarget: number;
  surplusAboveTarget: number;
  isOnTarget: boolean;
  readinessStatus: 'empty' | 'complete' | 'incomplete';
  overallReadinessPct: number;
  readinessBars: KpiReadinessBar[];
}

export interface DashboardPptReportData {
  hierarchyLevel: PptHierarchyLevel;
  meta: PptHierarchyMeta;
  presenterName: string;
  presenterRole: string;
  presenterTitle: string;
  scopeLabel: string;
  sectionScope: Section;
  sectionFullName: string;
  targetPicKey: string | null;
  targetPicLabel: string | null;
  selectedYear: string;
  periodFilter: DashboardPeriodFilter;
  periodLabel: string;
  periodRangeText: string;
  scopeFilter: DashboardScopeFilter;
  scopeFilterLabel: string;
  kpiTrendMode: KPITrendMode;
  presentationStyle: PptPresentationStyle;
  includeKeynoteAppendix: boolean;
  keynoteStorySlideCount: number;
  keynoteAppendixSlideCount: number;
  generatedDateLabel: string;
  fileName: string;
  includedSections: Record<PptSlideSectionKey, boolean>;

  // Core analytics (100% consistent with Dashboard)
  filteredProjects: Project[];
  activePICs: string[];
  stats: DashboardStats;
  onTimeSlaRate: number;
  mainCount: number;
  additionalCount: number;
  panelMiCount: number;
  watchlist: ActionWatchlistResult;
  teamWorkload: TeamWorkloadRow[];
  sectionScorecard: SectionHealthRow[];
  trendSeries: {
    points: KPITrendPoint[];
    latestScore: number;
    cutoffMonthIndex: number;
  };
  bottleneckRows: StageBottleneckRow[];
  topBottlenecks: StageBottleneckRow[];
  slaFourPhases: SlaPhaseSummary[];
  portfolioMix: PortfolioMixResult;
  kpiAudit: KPIGovernanceAudit;
  kpiGapAnatomy: KpiGapAnatomy;
  summaryInsight: ExecutiveSummaryInsight;
  picProjectRows: PicProjectDetailRow[];

  // Paginated slices & synthesized narrative
  watchlistMode: PptWatchlistMode;
  watchlistDisplayedCount: number;
  watchlistOmittedCount: number;
  watchlistPages: WatchlistItem[][];
  picProjectPages: PicProjectDetailRow[][];
  teamWorkloadPages: TeamWorkloadRow[][];
  actionPlanBlocks: ActionPlanBlock[];
  estimatedSlideCount: number;
}

export function paginateRows<T>(rows: T[], maxPerPage: number): T[][] {
  if (rows.length === 0) return [];
  const size = Math.max(1, maxPerPage);
  const pages: T[][] = [];
  for (let i = 0; i < rows.length; i += size) {
    pages.push(rows.slice(i, i + size));
  }
  return pages;
}

/**
 * Balanced Watchlist pagination:
 * - Page 1 holds up to `firstPageMax` (8) rows beneath the 4 summary risk KPI cards.
 * - Pages 2..N omit the repeated summary header cards and hold up to `nextPageMax` (11) rows.
 * - Rebalances the trailing 2 pages whenever the last slide would contain < 3 orphan rows.
 */
export function paginateWatchlistRows<T>(
  rows: T[],
  firstPageMax: number = MAX_WATCHLIST_ROWS_PER_SLIDE,
  nextPageMax: number = MAX_WATCHLIST_ROWS_NEXT_PAGE
): T[][] {
  if (rows.length === 0) return [];
  const p1Max = Math.max(1, firstPageMax);
  const pNMax = Math.max(1, nextPageMax);
  if (rows.length <= p1Max) return [rows];

  const pages: T[][] = [rows.slice(0, p1Max)];
  const rest = rows.slice(p1Max);
  for (let i = 0; i < rest.length; i += pNMax) {
    pages.push(rest.slice(i, i + pNMax));
  }

  // Eliminate 1-row or 2-row trailing orphan slides by rebalancing the final two pages
  if (pages.length >= 2) {
    const lastIdx = pages.length - 1;
    const prevIdx = pages.length - 2;
    const lastPage = pages[lastIdx];
    const prevPage = pages[prevIdx];
    if (lastPage.length < 3) {
      const combined = [...prevPage, ...lastPage];
      const prevCap = prevIdx === 0 ? p1Max : pNMax;
      if (combined.length <= prevCap) {
        pages.splice(prevIdx, 2, combined);
      } else {
        const firstSplit = Math.min(prevCap, Math.ceil(combined.length / 2));
        pages[prevIdx] = combined.slice(0, firstSplit);
        pages[lastIdx] = combined.slice(firstSplit);
      }
    }
  }

  return pages;
}

const SLA_PHASE_DEFINITIONS: {
  phaseNumber: 1 | 2 | 3 | 4;
  stageRange: string;
  title: string;
  shortTitle: string;
  stageNumbers: number[];
}[] = [
  {
    phaseNumber: 1,
    stageRange: 'T1–3',
    title: 'Inisiasi & Bahan',
    shortTitle: 'Inisiasi',
    stageNumbers: [1, 2, 3],
  },
  {
    phaseNumber: 2,
    stageRange: 'T4–6',
    title: 'Uji Lab & Produksi',
    shortTitle: 'Uji & Trial',
    stageNumbers: [4, 5, 6],
  },
  {
    phaseNumber: 3,
    stageRange: 'T7–9',
    title: 'Evaluasi & Costing',
    shortTitle: 'Evaluasi',
    stageNumbers: [7, 8, 9],
  },
  {
    phaseNumber: 4,
    stageRange: 'T10–14',
    title: 'Dokumen & Launch',
    shortTitle: 'Launch',
    stageNumbers: [10, 11, 12, 13, 14],
  },
];

/**
 * Aggregates the 14 SLA stages into 4 executive operational phases for end-to-end
 * bottleneck hotspot visualization without forcing executives to memorize step 1..14.
 */
export function buildSlaFourPhaseSummary(
  bottleneckRows: StageBottleneckRow[]
): SlaPhaseSummary[] {
  const rowByStage = new Map<number, StageBottleneckRow>();
  bottleneckRows.forEach((r) => rowByStage.set(r.stageNumber, r));

  const rawPhases = SLA_PHASE_DEFINITIONS.map((def) => {
    const matched = def.stageNumbers
      .map((n) => rowByStage.get(n))
      .filter((r): r is StageBottleneckRow => Boolean(r));

    const activeQueueCount = matched.reduce((sum, r) => sum + r.activeWaitingCount, 0);
    const delayedOccurrences = matched.reduce((sum, r) => sum + r.delayedOccurrences, 0);
    const weightedDelaySum = matched.reduce(
      (sum, r) => sum + r.avgDelayWorkingDays * Math.max(1, r.delayedOccurrences),
      0
    );
    const delayedRows = matched.filter((r) => r.avgDelayWorkingDays > 0);
    const delayDenominator = delayedRows.reduce(
      (sum, r) => sum + Math.max(1, r.delayedOccurrences),
      0
    );
    const avgDelayWorkingDays =
      delayDenominator > 0 ? Math.round(weightedDelaySum / delayDenominator) : 0;

    const peakStage = [...matched].sort(
      (a, b) =>
        b.activeWaitingCount - a.activeWaitingCount ||
        b.avgDelayWorkingDays - a.avgDelayWorkingDays ||
        b.delayedOccurrences - a.delayedOccurrences
    )[0];

    const hasSignal =
      peakStage &&
      (peakStage.activeWaitingCount > 0 ||
        peakStage.avgDelayWorkingDays > 0 ||
        peakStage.delayedOccurrences > 0);

    return {
      ...def,
      activeQueueCount,
      delayedOccurrences,
      avgDelayWorkingDays,
      peakStageNumber: hasSignal ? peakStage.stageNumber : null,
      peakStageName: hasSignal ? peakStage.stageName : null,
      queueSharePct: 0,
      isHotspot: false,
      isDelayHotspot: false,
    };
  });

  const totalQueue = rawPhases.reduce((sum, p) => sum + p.activeQueueCount, 0);
  rawPhases.forEach((p) => {
    p.queueSharePct = totalQueue > 0 ? Math.round((p.activeQueueCount / totalQueue) * 100) : 0;
  });

  const hotspotCandidate = [...rawPhases]
    .filter((p) => p.activeQueueCount > 0 || p.avgDelayWorkingDays > 0 || p.delayedOccurrences > 0)
    .sort(
      (a, b) =>
        b.activeQueueCount - a.activeQueueCount ||
        b.avgDelayWorkingDays - a.avgDelayWorkingDays ||
        b.delayedOccurrences - a.delayedOccurrences
    )[0];

  if (hotspotCandidate) {
    const found = rawPhases.find((p) => p.phaseNumber === hotspotCandidate.phaseNumber);
    if (found) found.isHotspot = true;
  }

  const delayCandidate = [...rawPhases]
    .filter((p) => p.avgDelayWorkingDays > 0)
    .sort(
      (a, b) =>
        b.avgDelayWorkingDays - a.avgDelayWorkingDays ||
        b.delayedOccurrences - a.delayedOccurrences
    )[0];

  if (delayCandidate) {
    const foundDelay = rawPhases.find((p) => p.phaseNumber === delayCandidate.phaseNumber);
    if (foundDelay) foundDelay.isDelayHotspot = true;
  }

  return rawPhases;
}

/**
 * Computes exact, transparent KPI Gap Anatomy metrics (Target 80.0 gauge + 3 exact
 * data-readiness bars) without fabricating speculative KPI point estimates.
 */
export function buildKpiGapAnatomy(
  latestScore: number,
  kpiAudit: KPIGovernanceAudit,
  stats: Pick<DashboardStats, 'totalProjects' | 'completedProjects'>,
  activePicsCount: number
): KpiGapAnatomy {
  const targetScore = 80;
  const safeScore = Number.isFinite(latestScore)
    ? Math.max(0, Math.min(100, Number(latestScore.toFixed(1))))
    : 0;
  const gapToTarget = Number(Math.max(0, targetScore - safeScore).toFixed(1));
  const surplusAboveTarget = Number(Math.max(0, safeScore - targetScore).toFixed(1));
  const isOnTarget = safeScore >= targetScore;

  const isEmpty = stats.totalProjects === 0 && safeScore === 0;
  const completedTotal = Math.max(0, stats.completedProjects);
  const supportTotal = Math.max(0, activePicsCount);

  const makeBar = (
    id: KpiReadinessBar['id'],
    label: string,
    shortLabel: string,
    missingCount: number,
    totalCount: number
  ): KpiReadinessBar => {
    const clampedMissing = Math.max(0, Math.min(totalCount, missingCount));
    const filledCount = Math.max(0, totalCount - clampedMissing);
    const completionPct =
      totalCount > 0 ? Math.round((filledCount / totalCount) * 100) : isEmpty ? 0 : 100;
    const status: KpiReadinessBar['status'] =
      totalCount === 0
        ? isEmpty
          ? 'empty'
          : 'complete'
        : clampedMissing === 0
        ? 'complete'
        : filledCount === 0
        ? 'empty'
        : 'partial';
    return {
      id,
      label,
      shortLabel,
      filledCount,
      totalCount,
      missingCount: clampedMissing,
      completionPct,
      status,
    };
  };

  const refMonth = toIndonesianShortMonth(kpiAudit.referenceMonthName);
  const readinessBars: KpiReadinessBar[] = [
    makeBar('benefit', 'Review Benefit', 'Benefit', kpiAudit.missingBenefitCount, completedTotal),
    makeBar('sensoric', 'Review Sensorik', 'Sensorik', kpiAudit.missingSensoricCount, completedTotal),
    makeBar(
      'support',
      `Data Pendukung (${refMonth})`,
      `Support ${refMonth}`,
      kpiAudit.missingSupportEmployees.length,
      supportTotal
    ),
  ];

  const hasIncomplete =
    !isEmpty &&
    (kpiAudit.missingBenefitCount > 0 ||
      kpiAudit.missingSensoricCount > 0 ||
      kpiAudit.missingSupportEmployees.length > 0);

  const readinessStatus: KpiGapAnatomy['readinessStatus'] = isEmpty
    ? 'empty'
    : hasIncomplete
    ? 'incomplete'
    : 'complete';

  const overallReadinessPct =
    readinessBars.length > 0
      ? Math.round(
          readinessBars.reduce((sum, b) => sum + b.completionPct, 0) / readinessBars.length
        )
      : 0;

  return {
    targetScore,
    recordedScore: safeScore,
    gapToTarget,
    surplusAboveTarget,
    isOnTarget,
    readinessStatus,
    overallReadinessPct,
    readinessBars,
  };
}

function sanitizeFileToken(value: string): string {
  return value
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'RD';
}

export function buildDashboardPptFilename(params: {
  hierarchyLevel: PptHierarchyLevel;
  sectionScope: Section;
  targetPicKey: string | null;
  selectedYear: string;
  periodFilter: DashboardPeriodFilter;
  scopeFilter: DashboardScopeFilter;
  presentationStyle?: PptPresentationStyle;
}): string {
  const yearToken = params.selectedYear === 'All' ? 'SemuaTahun' : sanitizeFileToken(params.selectedYear);
  const periodToken =
    params.periodFilter === 'FULL_YEAR'
      ? 'YTD'
      : params.periodFilter === 'CURRENT_MONTH'
      ? 'BulanIni'
      : params.periodFilter;
  const scopeSuffix = params.scopeFilter === 'ALL' ? '' : `_${params.scopeFilter}`;
  const styleSuffix = params.presentationStyle === 'keynote' ? '_Keynote' : '';

  if (params.hierarchyLevel === 'BOD') {
    return `Laporan_Dashboard_RD_BOD_${yearToken}_${periodToken}${scopeSuffix}${styleSuffix}.pptx`;
  }
  if (params.hierarchyLevel === 'SECTION') {
    const secToken = sanitizeFileToken(params.sectionScope === 'All' ? 'ALL' : params.sectionScope);
    return `Laporan_Dashboard_Section_${secToken}_${yearToken}_${periodToken}${scopeSuffix}${styleSuffix}.pptx`;
  }
  const picToken = sanitizeFileToken(params.targetPicKey || 'PIC');
  return `Laporan_Dashboard_PIC_${picToken}_${yearToken}_${periodToken}${scopeSuffix}${styleSuffix}.pptx`;
}

/**
 * Enforces strict role-based data isolation regardless of caller parameters:
 * - PIC / Staff: always locked to `PIC` level, their own section, and their own `picKey`.
 * - Section Head: locked to their own section, allowed levels `SECTION` or `PIC` (within their section).
 * - Manager R&D / Admin R&D: allowed `BOD` (all sections), `SECTION` (any section), or `PIC` (any PIC).
 */
export function resolveAuthorizedScope(input: {
  currentUser: UserAccount;
  accessibleSections: Section[];
  requestedLevel: PptHierarchyLevel;
  requestedSection: Section;
  requestedPic: string;
  availablePicsInSection: string[];
}): {
  hierarchyLevel: PptHierarchyLevel;
  sectionScope: Section;
  targetPicKey: string | null;
} {
  const allowedLevels = getAllowedHierarchyLevels(input.currentUser.role);
  const hierarchyLevel: PptHierarchyLevel = allowedLevels.includes(input.requestedLevel)
    ? input.requestedLevel
    : allowedLevels[0];

  // PIC / Staff: strictly own data
  if (input.currentUser.role === 'PIC / Staff') {
    return {
      hierarchyLevel: 'PIC',
      sectionScope: input.currentUser.section,
      targetPicKey: input.currentUser.picKey.trim().toUpperCase(),
    };
  }

  // Section Head: strictly own section
  if (input.currentUser.role === 'Section Head') {
    const lockedSection = input.currentUser.section;
    if (hierarchyLevel === 'PIC') {
      const normalizedReq = input.requestedPic.trim().toUpperCase();
      const validPic =
        normalizedReq &&
        normalizedReq !== 'ALL' &&
        input.availablePicsInSection.includes(normalizedReq)
          ? normalizedReq
          : input.availablePicsInSection[0] || input.currentUser.picKey.trim().toUpperCase();
      return {
        hierarchyLevel: 'PIC',
        sectionScope: lockedSection,
        targetPicKey: validPic,
      };
    }
    return {
      hierarchyLevel: 'SECTION',
      sectionScope: lockedSection,
      targetPicKey: null,
    };
  }

  // Manager R&D / Admin R&D
  if (hierarchyLevel === 'BOD') {
    return {
      hierarchyLevel: 'BOD',
      sectionScope: 'All',
      targetPicKey: null,
    };
  }

  const allowedWorkSections: Section[] = input.accessibleSections.filter((s) => s !== 'All');
  if (hierarchyLevel === 'SECTION') {
    const resolvedSection: Section =
      input.requestedSection !== 'All' && input.accessibleSections.includes(input.requestedSection)
        ? input.requestedSection
        : allowedWorkSections[0] || WORK_SECTIONS[0];
    return {
      hierarchyLevel: 'SECTION',
      sectionScope: resolvedSection,
      targetPicKey: null,
    };
  }

  // Manager drilling down to a specific PIC
  const resolvedSection: Section =
    input.accessibleSections.includes(input.requestedSection) ? input.requestedSection : 'All';
  const normalizedReq = input.requestedPic.trim().toUpperCase();
  const validPic =
    normalizedReq && normalizedReq !== 'ALL' && input.availablePicsInSection.includes(normalizedReq)
      ? normalizedReq
      : input.availablePicsInSection[0] || input.currentUser.picKey.trim().toUpperCase();

  return {
    hierarchyLevel: 'PIC',
    sectionScope: resolvedSection,
    targetPicKey: validPic,
  };
}

function buildActionPlanBlocks(params: {
  hierarchyLevel: PptHierarchyLevel;
  sectionScope: Section;
  targetPicLabel: string | null;
  periodFilter: DashboardPeriodFilter;
  stats: DashboardStats;
  onTimeSlaRate: number;
  watchlist: ActionWatchlistResult;
  sectionScorecard: SectionHealthRow[];
  teamWorkload: TeamWorkloadRow[];
  topBottlenecks: StageBottleneckRow[];
  slaFourPhases: SlaPhaseSummary[];
  kpiAudit: KPIGovernanceAudit;
  latestKpiScore: number;
}): ActionPlanBlock[] {
  const {
    hierarchyLevel,
    periodFilter,
    stats,
    onTimeSlaRate,
    watchlist,
    sectionScorecard,
    teamWorkload,
    topBottlenecks,
    slaFourPhases,
    kpiAudit,
    latestKpiScore,
  } = params;

  const topStage = topBottlenecks[0];
  const topDelayStage = [...topBottlenecks]
    .filter((b) => b.avgDelayWorkingDays > 0)
    .sort((a, b) => b.avgDelayWorkingDays - a.avgDelayWorkingDays || b.delayedOccurrences - a.delayedOccurrences)[0];
  const queueHotspotPhase = slaFourPhases.find((p) => p.isHotspot);
  const overloadedPics = teamWorkload.filter((r) => r.loadLevel === 'Tinggi');
  const weakestComp = kpiAudit.weakestComponents[0];
  const refMonthId = toIndonesianShortMonth(kpiAudit.referenceMonthName);

  const hasIncompleteKpi =
    stats.totalProjects > 0 &&
    (kpiAudit.missingBenefitCount > 0 ||
      kpiAudit.missingSensoricCount > 0 ||
      kpiAudit.missingSupportEmployees.length > 0);
  const isZeroReviewInput =
    stats.completedProjects > 0 &&
    (kpiAudit.missingBenefitCount >= stats.completedProjects ||
      kpiAudit.missingSensoricCount >= stats.completedProjects);
  const isWeakestDrivenByUnfilledInput =
    Boolean(weakestComp) &&
    ((weakestComp.key === 'benefit' && kpiAudit.missingBenefitCount > 0) ||
      (weakestComp.key === 'sensoric' && kpiAudit.missingSensoricCount > 0) ||
      (weakestComp.category === 'Support' && kpiAudit.missingSupportEmployees.length > 0));
  const shouldFrameAsReviewClosure = hasIncompleteKpi && (isZeroReviewInput || isWeakestDrivenByUnfilledInput);

  const stageEscalationText = (() => {
    if (!topStage || (topStage.activeWaitingCount === 0 && topStage.delayedOccurrences === 0)) {
      return 'Alur 14 tahap SLA berjalan seimbang tanpa penumpukan antrean kritis.';
    }
    const queueInDifferentPhase =
      queueHotspotPhase &&
      queueHotspotPhase.activeQueueCount > 0 &&
      !queueHotspotPhase.stageNumbers.includes(topStage.stageNumber);

    if (queueInDifferentPhase && topDelayStage) {
      return `Hotspot volume antrean di Fase ${queueHotspotPhase.stageRange} (${queueHotspotPhase.activeQueueCount} antrean), sedangkan durasi delay tertinggi di Tahap ${topDelayStage.stageNumber} (${topDelayStage.stageName}, rata-rata ${topDelayStage.avgDelayWorkingDays} hari kerja).`;
    }
    if (topStage.avgDelayWorkingDays > 0) {
      return `Hambatan utama di Tahap ${topStage.stageNumber} (${topStage.stageName}) — ${topStage.activeWaitingCount} antrean aktif & rata-rata delay ${topStage.avgDelayWorkingDays} hari kerja.`;
    }
    return `Antrean aktif terbanyak berada di Tahap ${topStage.stageNumber} (${topStage.stageName}) sebanyak ${topStage.activeWaitingCount} project aktif.`;
  })();

  if (hierarchyLevel === 'BOD') {
    if (stats.totalProjects === 0) {
      return [
        {
          title: '1. Highlight Kinerja Strategis',
          keynoteTitle: 'Kinerja Strategis',
          keynoteTakeaway: 'Belum ada project tercatat; metrik SLA dan KPI terisi otomatis saat data masuk.',
          bullets: [
            'Belum ada project tercatat pada periode dan filter yang dipilih.',
            'Seluruh metrik penyelesaian, SLA, dan KPI akan terisi otomatis begitu data project masuk.',
            'Pastikan penugasan awal project dan target penyelesaian tahun berjalan telah diinput di Projects Hub.',
          ],
        },
        {
          title: '2. Risiko & Bottleneck Lintas Section',
          keynoteTitle: 'Risiko & Bottleneck',
          keynoteTakeaway: 'Tidak ada antrean kritis; kapasitas seluruh section siap menerima penugasan baru.',
          bullets: [
            'Tidak terdapat project berisiko atau keterlambatan pada cakupan periode ini.',
            'Belum ada antrean aktif pada 14 tahap SLA departemen R&D.',
            'Kapasitas seluruh section siap menerima alokasi penugasan project baru.',
          ],
        },
        {
          title: '3. Usulan Keputusan & Dukungan BOD',
          keynoteTitle: 'Usulan Dukungan BOD',
          keynoteTakeaway: 'Tetapkan prioritas Main Project tahunan dan disiplin input review sejak awal.',
          bullets: [
            'Konfirmasi daftar prioritas Main Project tahunan dari manajemen dan unit requester.',
            'Penyelarasan target kapasitas per section sebelum gelombang permintaan baru dimulai.',
            'Standarisasi input review Benefit, Sensorik, dan Data Pendukung sejak awal periode.',
          ],
        },
      ];
    }

    const sectionsBelowSla = sectionScorecard.filter(
      (s) => s.totalProjects > 0 && s.onTimeSlaRate < 85
    );
    const highestOverdueSec = [...sectionScorecard]
      .filter((s) => s.overdueCount > 0)
      .sort((a, b) => b.overdueCount - a.overdueCount || b.overdueTargetDays - a.overdueTargetDays || b.activeDelayDays - a.activeDelayDays)[0];

    const highlights: string[] = [
      `Realisasi penyelesaian mencapai ${formatIdNumber(stats.completedProjects)}/${formatIdNumber(stats.totalProjects)} project (${stats.completedPercentage}%) dengan On-Time SLA ${onTimeSlaRate.toFixed(1)}% (target 85%) dan skor KPI ${latestKpiScore.toFixed(1)}${hasIncompleteKpi ? ' — Skor Parsial (belum termasuk review Benefit, Sensorik & Support)' : ' (target 80.0)'}.`,
      watchlist.counts.overdue > 0
        ? `Terdapat ${watchlist.counts.overdue} project terlambat dan ${watchlist.counts.dueSoon} project jatuh tempo ≤14 hari yang menjadi fokus percepatan tim.`
        : `Tidak ada project berstatus terlambat; fokus diarahkan pada ${watchlist.counts.dueSoon} project yang akan jatuh tempo dalam 14 hari ke depan.`,
      watchlist.scheduleCreep.extendedProjectsCount > 0
        ? `Total Extend (${periodFilter === 'FULL_YEAR' ? 'YTD' : periodFilter === 'CURRENT_MONTH' ? 'Bulan Ini' : periodFilter}): ${watchlist.scheduleCreep.extendedProjectsCount} project mengalami revisi jadwal termasuk yang selesai (${watchlist.counts.extended} masih aktif, rata-rata geser +${watchlist.scheduleCreep.avgShiftDays} hari).`
        : 'Disiplin jadwal terjaga tanpa pergeseran target signifikan pada periode ini.',
    ];

    const escalations: string[] = [
      stageEscalationText,
      highestOverdueSec
        ? `Section ${highestOverdueSec.section} membutuhkan perhatian prioritas (${highestOverdueSec.overdueCount} project terlambat, SLA ${highestOverdueSec.onTimeSlaRate.toFixed(1)}%).`
        : sectionsBelowSla.length > 0
        ? `${sectionsBelowSla.length} section (${sectionsBelowSla.map((s) => s.section).join(', ')}) masih di bawah target SLA 85%.`
        : 'Seluruh section aktif telah mencapai target On-Time SLA ≥ 85%.',
      overloadedPics.length > 0
        ? `Kapasitas tim: ${overloadedPics.length} PIC berada pada beban kerja Tinggi (${overloadedPics.slice(0, 3).map((p) => p.picKey).join(', ')}); direkomendasikan redistribusi prioritas.`
        : 'Distribusi beban kerja tim lintas section berada dalam kategori Normal/seimbang.',
    ];

    const kpiDecisionBullet = shouldFrameAsReviewClosure
      ? `Percepatan penutupan input review KPI (Benefit, Sensorik & Data Pendukung ${refMonthId}) agar skor parsial ${latestKpiScore.toFixed(1)} mencerminkan kinerja aktual secara utuh.`
      : weakestComp
      ? `Program penguatan KPI departemen difokuskan pada komponen ${weakestComp.label} (rata-rata capaian saat ini ${weakestComp.avgAch}%).`
      : 'Pertahankan konsistensi pengisian review Benefit, Sensorik, dan Data Pendukung tiap akhir bulan.';

    const decisions: string[] = [
      'Penyelarasan prioritas project Additional vs Main bersama unit requester agar kapasitas R&D tetap fokus pada target strategis.',
      topStage && topStage.stageNumber <= 6
        ? `Dukungan koordinasi lintas departemen (Procurement/Produksi/PPIC) untuk mempercepat Tahap ${topStage.stageNumber} (${topStage.stageName}).`
        : 'Dukungan percepatan approval lintas departemen (Cost Control, Logistik, QA/QC) pada tahap finalisasi dokumen.',
      kpiDecisionBullet,
    ];

    const knHighlight = hasIncompleteKpi
      ? `Selesai ${stats.completedPercentage}% dan SLA ${onTimeSlaRate.toFixed(1)}%; skor KPI ${latestKpiScore.toFixed(1)} masih parsial.`
      : `Realisasi selesai ${stats.completedPercentage}% dengan On-Time SLA ${onTimeSlaRate.toFixed(1)}% dan KPI ${latestKpiScore.toFixed(1)}.`;

    const knRisk =
      queueHotspotPhase && topDelayStage && !queueHotspotPhase.stageNumbers.includes(topDelayStage.stageNumber)
        ? `Antrean padat di ${queueHotspotPhase.stageRange} (${queueHotspotPhase.activeQueueCount}) dan delay tertinggi di Tahap ${topDelayStage.stageNumber}.`
        : topStage
        ? `Fokus percepatan pada Tahap ${topStage.stageNumber} dengan ${topStage.activeWaitingCount} project aktif.`
        : 'Alur 14 tahap SLA terkendali tanpa penumpukan antrean kritis.';

    const knDecision = shouldFrameAsReviewClosure
      ? 'Selaraskan prioritas Main vs Additional dan percepat penutupan input review KPI.'
      : 'Selaraskan prioritas Main vs Additional dan percepat approval lintas unit.';

    return [
      {
        title: '1. Highlight Kinerja Strategis',
        keynoteTitle: 'Kinerja Strategis',
        keynoteTakeaway: knHighlight,
        bullets: highlights,
      },
      {
        title: '2. Risiko & Bottleneck Lintas Section',
        keynoteTitle: 'Risiko & Bottleneck',
        keynoteTakeaway: knRisk,
        bullets: escalations,
      },
      {
        title: '3. Usulan Keputusan & Dukungan BOD',
        keynoteTitle: 'Usulan Dukungan BOD',
        keynoteTakeaway: knDecision,
        bullets: decisions,
      },
    ];
  }

  if (hierarchyLevel === 'SECTION') {
    if (stats.totalProjects === 0) {
      return [
        {
          title: '1. Status Penugasan & Kapasitas Section',
          keynoteTitle: 'Status & Kapasitas',
          keynoteTakeaway: `Belum ada penugasan pada Section ${params.sectionScope}; kapasitas tim siap dialokasikan.`,
          bullets: [
            `Belum ada project tercatat untuk Section ${params.sectionScope} pada periode dan cakupan filter ini.`,
            'Tidak terdapat keterlambatan jadwal ataupun antrean bottleneck pada 14 tahap SLA.',
            'Seluruh kapasitas PIC dalam section tersedia untuk alokasi project baru atau dukungan lintas section.',
          ],
        },
        {
          title: '2. Tata Kelola Data & KPI Section',
          keynoteTitle: 'Tata Kelola KPI',
          keynoteTakeaway: `Lengkapi data pendukung ${refMonthId} dan pastikan project baru tercatat real-time.`,
          bullets: [
            `Pastikan data pendukung bulanan (${refMonthId}) tetap dilengkapi apabila terdapat aktivitas non-project (Kaizen, SLA, Dokumen).`,
            'Verifikasi pencatatan project baru di Projects Hub agar seluruh penugasan section termonitor secara real-time.',
            'Review kesiapan template timeline 14 tahap SLA bersama anggota tim sebelum kickoff project berikutnya.',
          ],
        },
        {
          title: '3. Dukungan yang Dibutuhkan dari Manager R&D',
          keynoteTitle: 'Dukungan Manager R&D',
          keynoteTakeaway: 'Konfirmasi pipeline penugasan baru dan target kapasitas periode berjalan.',
          bullets: [
            'Konfirmasi pipeline penugasan project baru untuk periode berjalan dari Manager R&D.',
            'Penyelarasan peran dukungan teknis section terhadap kebutuhan prioritas departemen R&D.',
            'Sinkronisasi target evaluasi KPI bulanan sesuai beban penugasan aktual section.',
          ],
        },
      ];
    }

    const mitigation: string[] = [
      watchlist.counts.overdue > 0
        ? `Recovery plan mingguan untuk ${watchlist.counts.overdue} project terlambat dengan review harian bersama PIC terkait.`
        : 'Pertahankan status nol keterlambatan dengan monitoring ketat pada project jatuh tempo ≤14 hari.',
      topStage && (topStage.activeWaitingCount > 0 || topStage.delayedOccurrences > 0)
        ? topStage.avgDelayWorkingDays > 0
          ? `Percepatan Tahap ${topStage.stageNumber} (${topStage.stageName}) yang menahan ${topStage.activeWaitingCount} project aktif (rata-rata delay ${topStage.avgDelayWorkingDays} hari kerja).`
          : `Percepatan Tahap ${topStage.stageNumber} (${topStage.stageName}) yang saat ini menahan ${topStage.activeWaitingCount} project aktif.`
        : 'Alur pengerjaan tahap SLA section berjalan lancar sesuai jadwal.',
      overloadedPics.length > 0
        ? `Rebalancing beban kerja PIC beban Tinggi (${overloadedPics.map((p) => p.picKey).join(', ')}) melalui pembagian sub-task atau penyesuaian urutan prioritas.`
        : 'Kapasitas seluruh PIC dalam section seimbang dan terkendali.',
    ];

    const governance: string[] = [
      kpiAudit.missingQualitativeProjects.length > 0
        ? `Melengkapi ${kpiAudit.missingQualitativeProjects.length} project selesai yang belum memiliki review Benefit/Sensorik.`
        : 'Seluruh project selesai telah dilengkapi review Benefit dan Sensorik.',
      kpiAudit.missingSupportEmployees.length > 0
        ? `Melengkapi input Data Pendukung (${refMonthId}) untuk ${kpiAudit.missingSupportEmployees.length} anggota tim.`
        : `Input Data Pendukung periode ${refMonthId} sudah lengkap untuk seluruh PIC.`,
      shouldFrameAsReviewClosure
        ? `Skor KPI ${latestKpiScore.toFixed(1)} bersifat parsial; prioritas utama menutup input review Benefit, Sensorik & Support ${refMonthId}.`
        : weakestComp
        ? `Coaching rutin tim difokuskan pada komponen KPI ${weakestComp.label} (capaian rata-rata ${weakestComp.avgAch}%).`
        : 'Skor seluruh komponen KPI section berada pada tren positif.',
    ];

    const managerSupport: string[] = [
      'Konfirmasi urutan prioritas jika terdapat penambahan project Additional mendadak dari unit lain.',
      topStage && topStage.activeWaitingCount > 0
        ? `Eskalasi lintas departemen melalui Manager R&D untuk membuka hambatan pada Tahap ${topStage.stageNumber} (${topStage.stageName}).`
        : 'Penyelarasan target kuartal berikutnya serta kebutuhan peralatan/bahan trial section.',
      overloadedPics.length > 0
        ? `Dukungan alokasi kapasitas lintas section untuk membantu PIC berbeban Tinggi (${overloadedPics.slice(0, 3).map((p) => p.picKey).join(', ')}).`
        : 'Sinkronisasi jadwal review bulanan bersama Manager R&D guna menjaga target SLA ≥ 85% dan KPI ≥ 80.0.',
    ];

    return [
      {
        title: '1. Rencana Mitigasi Risiko & Beban Tim',
        keynoteTitle: 'Mitigasi & Beban Tim',
        keynoteTakeaway:
          watchlist.counts.overdue > 0
            ? `Jalankan recovery plan mingguan untuk ${watchlist.counts.overdue} project terlambat bersama PIC.`
            : 'Pertahankan nol keterlambatan dengan pemantauan ketat project jatuh tempo dekat.',
        bullets: mitigation,
      },
      {
        title: '2. Perbaikan KPI & Tata Kelola Section',
        keynoteTitle: 'Tata Kelola KPI',
        keynoteTakeaway: shouldFrameAsReviewClosure
          ? `Tutup kelengkapan review Benefit, Sensorik dan Data Pendukung ${refMonthId} untuk skor penuh.`
          : 'Jaga disiplin review KPI bulanan dan coaching pada komponen terendah.',
        bullets: governance,
      },
      {
        title: '3. Dukungan yang Dibutuhkan dari Manager R&D',
        keynoteTitle: 'Dukungan Manager R&D',
        keynoteTakeaway: 'Konfirmasi urutan prioritas Additional dan eskalasi lintas unit pada bottleneck.',
        bullets: managerSupport,
      },
    ];
  }

  // PIC level
  if (stats.totalProjects === 0) {
    return [
      {
        title: '1. Status Penugasan Project',
        keynoteTitle: 'Status Penugasan',
        keynoteTakeaway: 'Belum ada penugasan pada periode ini; siap menerima alokasi project baru.',
        bullets: [
          'Belum ada penugasan project yang tercatat pada periode dan filter yang dipilih.',
          'Tidak terdapat project terlambat maupun tenggat jatuh tempo pada rentang ini.',
          'Siap menerima penugasan project baru atau membantu dukungan teknis di dalam section.',
        ],
      },
      {
        title: '2. Dukungan yang Dibutuhkan dari Atasan',
        keynoteTitle: 'Dukungan Atasan',
        keynoteTakeaway: 'Konfirmasi alokasi penugasan baru dan jadwal kebutuhan pengujian bersama Section Head.',
        bullets: [
          'Konfirmasi alokasi penugasan project atau prioritas aktivitas pendukung bersama Section Head.',
          'Penyelarasan jadwal pengujian, persiapan dokumen, atau kebutuhan fasilitas kerja periode berjalan.',
          'Sinkronisasi ekspektasi target kerja mingguan dan bulanan bersama atasan langsung.',
        ],
      },
      {
        title: '3. Fokus Kelengkapan Data & KPI',
        keynoteTitle: 'Kelengkapan KPI',
        keynoteTakeaway: `Lengkapi input data pendukung ${refMonthId} serta dokumentasi inisiatif Kaizen.`,
        bullets: [
          kpiAudit.missingSupportEmployees.length > 0
            ? `Melengkapi input Data Pendukung (Kaizen, SLA, Dokumen) untuk bulan ${refMonthId} bila ada kontribusi non-project.`
            : `Data pendukung bulan ${refMonthId} sudah tercatat lengkap.`,
          'Pastikan setiap penugasan baru segera tercatat lengkap beserta target penyelesaiannya di Projects Hub.',
          'Dokumentasikan inisiatif perbaikan proses (Kaizen) sebagai kontribusi tambahan penilaian kinerja.',
        ],
      },
    ];
  }

  const topWatch = watchlist.items[0];
  const priorities: string[] = [
    watchlist.counts.overdue > 0
      ? `Fokus utama menyelesaikan ${watchlist.counts.overdue} project terlambat (prioritas: ${topWatch?.project.kodeProject || '-'} — ${topWatch?.project.namaProject || ''}).`
      : watchlist.counts.dueSoon > 0
      ? `Mengawal ${watchlist.counts.dueSoon} project yang akan jatuh tempo dalam ≤14 hari agar selesai tepat waktu.`
      : `Menjaga progres ${stats.ongoingProjects} project aktif sesuai timeline 14 tahap SLA.`,
    `Menjaga tingkat On-Time SLA pribadi (saat ini ${onTimeSlaRate.toFixed(1)}% vs target 85%) dan skor KPI ${latestKpiScore.toFixed(1)}${hasIncompleteKpi ? ' (parsial)' : ''} vs target 80.0.`,
    kpiAudit.missingQualitativeProjects.length > 0
      ? `Segera melengkapi review Benefit/Sensorik pada ${kpiAudit.missingQualitativeProjects.length} project yang sudah selesai.`
      : 'Memastikan dokumentasi LHP, Rancangan Mutu, dan data pendukung bulanan terisi tepat waktu.',
  ];

  const supportNeeded: string[] = [
    topWatch
      ? `Bantuan koordinasi/eskalasi pada Tahap ${topWatch.activeStage.stageNumber} (${topWatch.activeStage.stageName}) untuk project ${topWatch.project.kodeProject}.`
      : 'Konfirmasi prioritas pengerjaan project aktif untuk minggu/bulan berjalan.',
    watchlist.counts.extended > 0
      ? `Review & persetujuan revisi jadwal pada ${watchlist.counts.extended} project aktif yang mengalami extend.`
      : 'Validasi kebutuhan bahan baku, jadwal mesin produksi, atau uji laboratorium lebih awal.',
    'Review mingguan bersama Section Head untuk memastikan kendala teknis dan dependensi lintas unit segera terselesaikan.',
  ];

  const kpiFocus: string[] = [
    shouldFrameAsReviewClosure
      ? `Percepatan pengisian review Benefit, Sensorik dan Data Pendukung (${refMonthId}) agar skor KPI mencerminkan hasil aktual.`
      : weakestComp
      ? `Peningkatan skor komponen ${weakestComp.label} (saat ini ${weakestComp.avgAch}%) pada evaluasi bulan berikutnya.`
      : 'Mempertahankan konsistensi capaian di seluruh komponen KPI.',
    kpiAudit.missingSupportEmployees.length > 0
      ? `Melengkapi input Kaizen, SLA, dan Dokumen pendukung untuk bulan ${refMonthId}.`
      : `Data pendukung bulan ${refMonthId} sudah tercatat lengkap.`,
    'Dokumentasikan inisiatif Kaizen & efisiensi biaya trial sebagai nilai tambah penilaian kinerja.',
  ];

  return [
    {
      title: '1. Prioritas Penyelesaian Project',
      keynoteTitle: 'Prioritas Project',
      keynoteTakeaway:
        watchlist.counts.overdue > 0
          ? `Prioritaskan penyelesaian ${watchlist.counts.overdue} project terlambat mulai dari ${topWatch?.project.kodeProject || 'terdekat'}.`
          : `Kawal ${stats.ongoingProjects} project aktif agar tuntas sesuai target jadwal.`,
      bullets: priorities,
    },
    {
      title: '2. Dukungan yang Dibutuhkan dari Atasan',
      keynoteTitle: 'Dukungan Atasan',
      keynoteTakeaway: topWatch
        ? `Koordinasi eskalasi Tahap ${topWatch.activeStage.stageNumber} dan validasi jadwal bersama Section Head.`
        : 'Review rutin prioritas dan validasi kebutuhan trial bersama Section Head.',
      bullets: supportNeeded,
    },
    {
      title: '3. Fokus Peningkatan KPI Pribadi',
      keynoteTitle: 'Peningkatan KPI',
      keynoteTakeaway: shouldFrameAsReviewClosure
        ? `Lengkapi review Benefit, Sensorik dan Data Pendukung ${refMonthId} agar skor KPI penuh.`
        : 'Jaga konsistensi seluruh komponen KPI dan dokumentasikan inisiatif Kaizen.',
      bullets: kpiFocus,
    },
  ];
}

export function buildDashboardPptReportData(input: DashboardPptBuildInput): DashboardPptReportData {
  const referenceDate = input.referenceDate ?? new Date();

  // 1. Apply Period + Scope filters first on already role-authorized projects
  // Note: Defense-in-depth — always enforce section/PIC boundary from `currentUser` even if caller passes wider projects.
  const roleScopedBaseProjects = input.projects.filter((project) => {
    if (hasAllSectionAccess(input.currentUser.role)) return true;
    if (input.currentUser.role === 'Section Head') {
      return project.section === input.currentUser.section;
    }
    if (project.section !== input.currentUser.section) return false;
    return extractPICs(project.pic).includes(input.currentUser.picKey.trim().toUpperCase());
  });

  const scopedAndPeriodProjects = filterProjectsByScopeAndPeriod(
    roleScopedBaseProjects,
    input.scopeFilter,
    input.periodFilter,
    referenceDate
  );

  // Determine available PICs in requested section to validate PIC selection safely.
  // Include active teamUsers in the authorized section so selecting an active PIC with 0 projects
  // in the filtered period NEVER silently falls back to another employee's data.
  const preSectionForPicList =
    input.currentUser.role === 'Section Head' || input.currentUser.role === 'PIC / Staff'
      ? input.currentUser.section
      : input.targetSection;

  const picCandidateSet = new Set<string>();
  scopedAndPeriodProjects
    .filter((p) => preSectionForPicList === 'All' || p.section === preSectionForPicList)
    .forEach((p) => {
      extractPICs(p.pic).forEach((pic) => {
        if (isRegisteredPic(pic, input.teamUsers)) picCandidateSet.add(pic);
      });
    });
  input.teamUsers.forEach((u) => {
    if (u.status === 'inactive') return;
    if (u.role === 'Manager R&D') return;
    if (preSectionForPicList !== 'All' && u.section !== preSectionForPicList) return;
    const normPic = u.picKey.trim().toUpperCase();
    if (normPic && normPic !== 'TBD') picCandidateSet.add(normPic);
  });
  const picsInCandidateSection = Array.from(picCandidateSet).sort();

  const resolved = resolveAuthorizedScope({
    currentUser: input.currentUser,
    accessibleSections: input.accessibleSections,
    requestedLevel: input.hierarchyLevel,
    requestedSection: input.targetSection,
    requestedPic: input.targetPic,
    availablePicsInSection: picsInCandidateSection,
  });

  // 2. Scope projects strictly to resolved hierarchy
  const sectionProjects =
    resolved.sectionScope === 'All'
      ? scopedAndPeriodProjects
      : scopedAndPeriodProjects.filter((p) => p.section === resolved.sectionScope);

  const filteredProjects =
    resolved.hierarchyLevel === 'PIC' && resolved.targetPicKey
      ? sectionProjects.filter((p) => extractPICs(p.pic).includes(resolved.targetPicKey!))
      : sectionProjects;

  const activePICs =
    resolved.hierarchyLevel === 'PIC' && resolved.targetPicKey
      ? [resolved.targetPicKey]
      : Array.from(
          new Set(
            filteredProjects
              .flatMap((p) => extractPICs(p.pic))
              .filter((pic) => isRegisteredPic(pic, input.teamUsers))
          )
        ).sort();

  // 3. Compute all dashboard analytics using single-source-of-truth helpers
  const stats = calculateDashboardStats(filteredProjects, referenceDate);
  const onTimeSlaRate = calculateOverallSLACompliance(filteredProjects, referenceDate);

  let mainCount = 0;
  let additionalCount = 0;
  let panelMiCount = 0;
  filteredProjects.forEach((p) => {
    const sg = classifySheetGroup(p);
    if (sg === 'ADDITIONAL_PANEL_MI') panelMiCount += 1;
    else if (sg === 'ADDITIONAL') additionalCount += 1;
    else mainCount += 1;
  });

  const watchlist = buildActionWatchlist(filteredProjects, referenceDate);

  const teamWorkload =
    resolved.hierarchyLevel === 'PIC'
      ? []
      : buildTeamWorkloadMatrix(
          filteredProjects,
          input.manualKPIs,
          input.selectedYear,
          input.teamUsers,
          referenceDate,
          input.periodFilter
        );

  const sectionScorecard =
    resolved.hierarchyLevel === 'BOD'
      ? buildSectionHealthScorecard(
          scopedAndPeriodProjects,
          input.manualKPIs,
          input.selectedYear,
          input.accessibleSections,
          referenceDate,
          input.periodFilter,
          input.teamUsers,
          resolved.sectionScope === 'All' ? teamWorkload : undefined
        )
      : [];

  const trendSeries = buildKPITrendSeries(
    filteredProjects,
    input.manualKPIs,
    input.selectedYear,
    activePICs,
    input.kpiTrendMode,
    referenceDate,
    input.periodFilter,
    input.teamUsers
  );

  const bottleneckRows = buildStageBottleneckAnalysis(filteredProjects);
  const topBottlenecks = [...bottleneckRows]
    .filter((r) => r.activeWaitingCount > 0 || r.delayedOccurrences > 0)
    .sort(
      (a, b) =>
        b.activeWaitingCount - a.activeWaitingCount ||
        b.delayedOccurrences - a.delayedOccurrences ||
        b.avgDelayWorkingDays - a.avgDelayWorkingDays
    )
    .slice(0, 6);

  const portfolioMix = buildPortfolioMixAndRequesters(filteredProjects);

  const kpiAudit = buildKPIGovernanceAudit(
    filteredProjects,
    input.manualKPIs,
    input.selectedYear,
    activePICs,
    input.teamUsers,
    referenceDate,
    input.periodFilter
  );

  const summaryInsight = buildExecutiveSummaryInsight({
    totalProjects: stats.totalProjects,
    completedProjects: stats.completedProjects,
    onTimeSlaRate,
    watchlist,
    teamWorkload,
    isManagerOrLead: resolved.hierarchyLevel !== 'PIC',
  });

  // 4. Build detailed project list for PIC level (sorted: Overdue -> On-Going -> Hold/Cancel -> Completed)
  const statusPriority: Record<Project['status'], number> = {
    Overdue: 0,
    'On-Going': 1,
    'Hold/Cancel': 2,
    Completed: 3,
  };

  const allPicProjectRows: PicProjectDetailRow[] = [...filteredProjects]
    .map((p) => {
      const effectiveStatus = getEffectiveProjectStatus(p, referenceDate);
      const activeStage = getCurrentActiveStage(p);
      const { completed: completedSteps, active: totalSteps } = getActiveStepCounts(p);
      const stageLabel =
        effectiveStatus === 'Completed'
          ? 'Selesai (100%)'
          : effectiveStatus === 'Hold/Cancel'
          ? 'Ditunda / Batal'
          : activeStage.stageNumber > 0
          ? `T${activeStage.stageNumber}: ${activeStage.stageName}`
          : SLA_STEPS[0];
      return {
        kodeProject: p.kodeProject || '-',
        namaProject: p.namaProject || '-',
        section: p.section,
        kategori: p.kategori,
        sheetGroup: classifySheetGroup(p),
        requestBy: p.requestBy || '-',
        activeStageLabel: stageLabel,
        completedSteps,
        totalSteps,
        progress: p.progress || 0,
        targetDate: p.targetPenyelesaian || p.targetNote || 'Belum diatur',
        effectiveStatus,
        delayDays: p.delayDays || 0,
        notes: (p.notes || '').replace(/\s+/g, ' ').trim(),
      };
    })
    .sort(
      (a, b) =>
        statusPriority[a.effectiveStatus] - statusPriority[b.effectiveStatus] ||
        b.delayDays - a.delayDays ||
        b.targetDate.localeCompare(a.targetDate)
    );

  // Include 100% of active (Overdue & On-Going) projects so nothing urgent is missed,
  // plus up to 8 most recent Completed/Hold highlights so decks stay focused and scannable.
  const activePicRows = allPicProjectRows.filter(
    (r) => r.effectiveStatus === 'Overdue' || r.effectiveStatus === 'On-Going'
  );
  const closedPicRows = allPicProjectRows
    .filter((r) => r.effectiveStatus === 'Completed' || r.effectiveStatus === 'Hold/Cancel')
    .slice(0, 8);
  const picProjectRows: PicProjectDetailRow[] = [...activePicRows, ...closedPicRows];

  // 5. Merge included slide selections cleanly (restrict to sections available for this level)
  const defaults = getDefaultSlideSelection(resolved.hierarchyLevel);
  const availableKeys = new Set(getAvailableSlideSections(resolved.hierarchyLevel).map((s) => s.key));
  const includedSections: Record<PptSlideSectionKey, boolean> = { ...defaults };
  if (input.includedSections) {
    (Object.keys(includedSections) as PptSlideSectionKey[]).forEach((key) => {
      if (!availableKeys.has(key)) {
        includedSections[key] = false;
      } else if (typeof input.includedSections?.[key] === 'boolean') {
        includedSections[key] = input.includedSections[key]!;
      }
    });
  }

  // 6. Paginate long lists so tables never overflow slide height.
  // For BOD presentations, default to 'concise' mode (Top 16 highest-priority risks = max 2 slides)
  // so 700+ project datasets stay crisp and boardroom-ready unless 'full' mode is explicitly chosen.
  const watchlistMode: PptWatchlistMode =
    input.watchlistMode ?? (resolved.hierarchyLevel === 'BOD' ? 'concise' : 'full');
  const cappedWatchlistItems =
    watchlistMode === 'concise'
      ? watchlist.items.slice(0, MAX_CONCISE_WATCHLIST_ITEMS)
      : watchlist.items;
  const watchlistDisplayedCount = cappedWatchlistItems.length;
  const watchlistOmittedCount = Math.max(0, watchlist.items.length - watchlistDisplayedCount);

  const watchlistPages =
    cappedWatchlistItems.length > 0
      ? paginateWatchlistRows(
          cappedWatchlistItems,
          MAX_WATCHLIST_ROWS_PER_SLIDE,
          MAX_WATCHLIST_ROWS_NEXT_PAGE
        )
      : [[]];
  const picProjectPages =
    picProjectRows.length > 0
      ? paginateRows(picProjectRows, MAX_PIC_PROJECT_ROWS_PER_SLIDE)
      : [[]];
  const teamWorkloadPages =
    teamWorkload.length > 0
      ? paginateRows(teamWorkload, MAX_TEAM_ROWS_PER_SLIDE)
      : [[]];

  // 7. Labels & presenter metadata (Indonesian short month names for consistent presentation copy)
  const periodBounds = getPeriodMonthBounds(input.periodFilter, referenceDate);
  const startMonthLabel = PPT_SHORT_MONTHS_ID[periodBounds.startMonth] || 'Jan';
  const cutoffMonthLabel = PPT_SHORT_MONTHS_ID[trendSeries.cutoffMonthIndex] || 'Des';
  const periodRangeText =
    input.selectedYear === 'All'
      ? `${PPT_PERIOD_LABELS[input.periodFilter]} · Semua Tahun`
      : `${startMonthLabel} – ${cutoffMonthLabel} ${input.selectedYear}`;

  const sectionFullName =
    resolved.sectionScope === 'All'
      ? 'Seluruh Section (NPL, RTL, IMP, MTPP, LAB, ADM)'
      : `Section ${resolved.sectionScope} (${SECTION_LABELS[resolved.sectionScope as WorkSection] || resolved.sectionScope})`;

  const targetPicUser = resolved.targetPicKey
    ? getUserByPicKey(resolved.targetPicKey, input.teamUsers)
    : undefined;
  const targetPicLabel = resolved.targetPicKey
    ? formatEmployeeLabel(resolved.targetPicKey, input.teamUsers)
    : null;

  const scopeLabel =
    resolved.hierarchyLevel === 'BOD'
      ? 'Seluruh Departemen R&D'
      : resolved.hierarchyLevel === 'SECTION'
      ? sectionFullName
      : targetPicUser
      ? `${targetPicUser.fullName} (${targetPicUser.picKey}) · ${targetPicUser.section}`
      : `${resolved.targetPicKey || input.currentUser.fullName} · ${resolved.sectionScope}`;

  const generatedDateLabel = referenceDate.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const slaFourPhases = buildSlaFourPhaseSummary(bottleneckRows);

  const actionPlanBlocks = buildActionPlanBlocks({
    hierarchyLevel: resolved.hierarchyLevel,
    sectionScope: resolved.sectionScope,
    targetPicLabel,
    periodFilter: input.periodFilter,
    stats,
    onTimeSlaRate,
    watchlist,
    sectionScorecard,
    teamWorkload,
    topBottlenecks,
    slaFourPhases,
    kpiAudit,
    latestKpiScore: trendSeries.latestScore,
  });

  // 8. Calculate exact slide count for active presentation style
  const presentationStyle: PptPresentationStyle = input.presentationStyle ?? 'boardroom';
  const includeKeynoteAppendix: boolean =
    presentationStyle === 'keynote' ? (input.includeKeynoteAppendix ?? true) : false;

  const keynoteStorySlideCount = 6; // Cover + Hero Stat + Performance Visual + Dark Challenge + KPI Trajectory + 3-Pillar Closing
  let keynoteAppendixSlideCount = 0;

  let estimatedSlideCount = 1; // Cover slide always included
  if (presentationStyle === 'keynote') {
    if (includeKeynoteAppendix) {
      let appendixTables = 0;
      if (resolved.hierarchyLevel === 'BOD' && includedSections.sectionScorecard) {
        appendixTables += 1;
      }
      if (resolved.hierarchyLevel === 'PIC' && includedSections.picProjects) {
        appendixTables += Math.max(1, picProjectPages.length);
      }
      if (includedSections.watchlistRisk) {
        appendixTables += Math.max(1, watchlistPages.length);
      }
      if (resolved.hierarchyLevel !== 'PIC' && includedSections.teamWorkload) {
        appendixTables += Math.max(1, teamWorkloadPages.length);
      }
      if (appendixTables > 0) {
        keynoteAppendixSlideCount = 1 + appendixTables; // 1 Dark Appendix Divider + detail tables
      }
    }
    estimatedSlideCount = keynoteStorySlideCount + keynoteAppendixSlideCount;
  } else {
    if (includedSections.executiveSummary) estimatedSlideCount += 1;
    if (includedSections.sectionScorecard && resolved.hierarchyLevel === 'BOD') {
      estimatedSlideCount += 1;
    }
    if (includedSections.teamWorkload && resolved.hierarchyLevel !== 'PIC') {
      estimatedSlideCount += Math.max(1, teamWorkloadPages.length);
    }
    if (includedSections.picProjects && resolved.hierarchyLevel === 'PIC') {
      estimatedSlideCount += Math.max(1, picProjectPages.length);
    }
    if (includedSections.watchlistRisk) {
      estimatedSlideCount += Math.max(1, watchlistPages.length);
    }
    if (includedSections.kpiTrendGovernance) estimatedSlideCount += 1;
    if (includedSections.bottleneckPortfolio) estimatedSlideCount += 1;
    if (includedSections.actionPlan) estimatedSlideCount += 1;
  }

  const fileName = buildDashboardPptFilename({
    hierarchyLevel: resolved.hierarchyLevel,
    sectionScope: resolved.sectionScope,
    targetPicKey: resolved.targetPicKey,
    selectedYear: input.selectedYear,
    periodFilter: input.periodFilter,
    scopeFilter: input.scopeFilter,
    presentationStyle,
  });

  const kpiGapAnatomy = buildKpiGapAnatomy(
    trendSeries.latestScore,
    kpiAudit,
    stats,
    activePICs.length
  );

  return {
    hierarchyLevel: resolved.hierarchyLevel,
    meta: PPT_HIERARCHY_META[resolved.hierarchyLevel],
    presenterName: input.currentUser.fullName,
    presenterRole: input.currentUser.role,
    presenterTitle: input.currentUser.title,
    scopeLabel,
    sectionScope: resolved.sectionScope,
    sectionFullName,
    targetPicKey: resolved.targetPicKey,
    targetPicLabel,
    selectedYear: input.selectedYear,
    periodFilter: input.periodFilter,
    periodLabel: PPT_PERIOD_LABELS[input.periodFilter],
    periodRangeText,
    scopeFilter: input.scopeFilter,
    scopeFilterLabel: PPT_SCOPE_LABELS[input.scopeFilter],
    kpiTrendMode: input.kpiTrendMode,
    presentationStyle,
    includeKeynoteAppendix,
    keynoteStorySlideCount,
    keynoteAppendixSlideCount,
    generatedDateLabel,
    fileName,
    includedSections,

    filteredProjects,
    activePICs,
    stats,
    onTimeSlaRate,
    mainCount,
    additionalCount,
    panelMiCount,
    watchlist,
    teamWorkload,
    sectionScorecard,
    trendSeries,
    bottleneckRows,
    topBottlenecks,
    slaFourPhases,
    portfolioMix,
    kpiAudit,
    kpiGapAnatomy,
    summaryInsight,
    picProjectRows,

    watchlistMode,
    watchlistDisplayedCount,
    watchlistOmittedCount,
    watchlistPages,
    picProjectPages,
    teamWorkloadPages,
    actionPlanBlocks,
    estimatedSlideCount,
  };
}
