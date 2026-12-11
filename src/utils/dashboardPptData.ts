import {
  EmployeeSupportData,
  Project,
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
};

export const MAX_WATCHLIST_ROWS_PER_SLIDE = 8;
export const MAX_PIC_PROJECT_ROWS_PER_SLIDE = 8;
export const MAX_TEAM_ROWS_PER_SLIDE = 9;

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
  includedSections?: Partial<Record<PptSlideSectionKey, boolean>>;
  referenceDate?: Date;
}

export interface PicProjectDetailRow {
  kodeProject: string;
  namaProject: string;
  section: Section;
  kategori: Project['kategori'];
  sheetGroup: 'MAIN' | 'ADDITIONAL';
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
  bullets: string[];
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
  portfolioMix: PortfolioMixResult;
  kpiAudit: KPIGovernanceAudit;
  summaryInsight: ExecutiveSummaryInsight;
  picProjectRows: PicProjectDetailRow[];

  // Paginated slices & synthesized narrative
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
}): string {
  const yearToken = params.selectedYear === 'All' ? 'SemuaTahun' : sanitizeFileToken(params.selectedYear);
  const periodToken =
    params.periodFilter === 'FULL_YEAR'
      ? 'YTD'
      : params.periodFilter === 'CURRENT_MONTH'
      ? 'BulanIni'
      : params.periodFilter;
  const scopeSuffix = params.scopeFilter === 'ALL' ? '' : `_${params.scopeFilter}`;

  if (params.hierarchyLevel === 'BOD') {
    return `Laporan_Dashboard_RD_BOD_${yearToken}_${periodToken}${scopeSuffix}.pptx`;
  }
  if (params.hierarchyLevel === 'SECTION') {
    const secToken = sanitizeFileToken(params.sectionScope === 'All' ? 'ALL' : params.sectionScope);
    return `Laporan_Dashboard_Section_${secToken}_${yearToken}_${periodToken}${scopeSuffix}.pptx`;
  }
  const picToken = sanitizeFileToken(params.targetPicKey || 'PIC');
  return `Laporan_Dashboard_PIC_${picToken}_${yearToken}_${periodToken}${scopeSuffix}.pptx`;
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
  stats: DashboardStats;
  onTimeSlaRate: number;
  watchlist: ActionWatchlistResult;
  sectionScorecard: SectionHealthRow[];
  teamWorkload: TeamWorkloadRow[];
  topBottlenecks: StageBottleneckRow[];
  kpiAudit: KPIGovernanceAudit;
  latestKpiScore: number;
}): ActionPlanBlock[] {
  const {
    hierarchyLevel,
    stats,
    onTimeSlaRate,
    watchlist,
    sectionScorecard,
    teamWorkload,
    topBottlenecks,
    kpiAudit,
    latestKpiScore,
  } = params;

  const topStage = topBottlenecks[0];
  const overloadedPics = teamWorkload.filter((r) => r.loadLevel === 'Tinggi');
  const weakestComp = kpiAudit.weakestComponents[0];

  if (hierarchyLevel === 'BOD') {
    const sectionsBelowSla = sectionScorecard.filter(
      (s) => s.totalProjects > 0 && s.onTimeSlaRate < 85
    );
    const highestOverdueSec = [...sectionScorecard]
      .filter((s) => s.overdueCount > 0)
      .sort((a, b) => b.overdueCount - a.overdueCount || b.activeDelayDays - a.activeDelayDays)[0];

    const highlights: string[] = [
      `Realisasi penyelesaian mencapai ${stats.completedProjects}/${stats.totalProjects} project (${stats.completedPercentage}%) dengan On-Time SLA ${onTimeSlaRate.toFixed(1)}% (target departemen 85%) dan skor KPI ${latestKpiScore.toFixed(1)} (target 80.0).`,
      watchlist.counts.overdue > 0
        ? `Terdapat ${watchlist.counts.overdue} project terlambat dan ${watchlist.counts.dueSoon} project jatuh tempo ≤14 hari yang menjadi fokus percepatan tim.`
        : `Tidak ada project berstatus terlambat; fokus diarahkan pada ${watchlist.counts.dueSoon} project yang akan jatuh tempo dalam 14 hari ke depan.`,
      watchlist.scheduleCreep.extendedProjectsCount > 0
        ? `Tercatat ${watchlist.scheduleCreep.extendedProjectsCount} project mengalami perpanjangan jadwal (rata-rata geser +${watchlist.scheduleCreep.avgShiftDays} hari).`
        : 'Disiplin jadwal terjaga tanpa pergeseran target signifikan pada periode ini.',
    ];

    const escalations: string[] = [
      topStage && (topStage.activeWaitingCount > 0 || topStage.delayedOccurrences > 0)
        ? `Hambatan terbesar terjadi di Tahap ${topStage.stageNumber} (${topStage.stageName}) — ${topStage.activeWaitingCount} project menunggu & rata-rata delay ${topStage.avgDelayWorkingDays} hari kerja.`
        : 'Alur 14 tahap SLA berjalan seimbang tanpa penumpukan antrean kritis.',
      highestOverdueSec
        ? `Section ${highestOverdueSec.section} membutuhkan perhatian prioritas (${highestOverdueSec.overdueCount} project terlambat, SLA ${highestOverdueSec.onTimeSlaRate.toFixed(1)}%).`
        : sectionsBelowSla.length > 0
        ? `${sectionsBelowSla.length} section (${sectionsBelowSla.map((s) => s.section).join(', ')}) masih di bawah target SLA 85%.`
        : 'Seluruh section aktif telah mencapai target On-Time SLA ≥ 85%.',
      overloadedPics.length > 0
        ? `Kapasitas tim: ${overloadedPics.length} PIC berada pada beban kerja Tinggi (${overloadedPics.slice(0, 3).map((p) => p.picKey).join(', ')}); direkomendasikan redistribusi prioritas.`
        : 'Distribusi beban kerja tim lintas section berada dalam kategori Normal/seimbang.',
    ];

    const decisions: string[] = [
      'Penyelarasan prioritas project Additional vs Main bersama unit requester agar kapasitas R&D tetap fokus pada target strategis.',
      topStage && topStage.stageNumber <= 6
        ? `Dukungan koordinasi lintas departemen (Procurement/Produksi/PPIC) untuk mempercepat Tahap ${topStage.stageNumber} (${topStage.stageName}).`
        : 'Dukungan percepatan approval lintas departemen (Cost Control, Logistik, QA/QC) pada tahap finalisasi dokumen.',
      weakestComp
        ? `Program penguatan KPI departemen difokuskan pada komponen ${weakestComp.label} (rata-rata capaian saat ini ${weakestComp.avgAch}%).`
        : 'Pertahankan konsistensi pengisian review Benefit, Sensorik, dan Data Pendukung tiap akhir bulan.',
    ];

    return [
      { title: '1. Highlight Kinerja Strategis', bullets: highlights },
      { title: '2. Risiko & Bottleneck Lintas Section', bullets: escalations },
      { title: '3. Usulan Keputusan & Dukungan BOD', bullets: decisions },
    ];
  }

  if (hierarchyLevel === 'SECTION') {
    const mitigation: string[] = [
      watchlist.counts.overdue > 0
        ? `Recovery plan mingguan untuk ${watchlist.counts.overdue} project terlambat dengan review harian bersama PIC terkait.`
        : 'Pertahankan status nol keterlambatan dengan monitoring ketat pada project jatuh tempo ≤14 hari.',
      topStage && (topStage.activeWaitingCount > 0 || topStage.delayedOccurrences > 0)
        ? `Percepatan Tahap ${topStage.stageNumber} (${topStage.stageName}) yang saat ini menahan ${topStage.activeWaitingCount} project aktif.`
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
        ? `Melengkapi input Data Pendukung (${kpiAudit.referenceMonthName}) untuk ${kpiAudit.missingSupportEmployees.length} anggota tim.`
        : `Input Data Pendukung periode ${kpiAudit.referenceMonthName} sudah lengkap untuk seluruh PIC.`,
      weakestComp
        ? `Coaching rutin tim difokuskan pada komponen KPI ${weakestComp.label} (capaian rata-rata ${weakestComp.avgAch}%).`
        : 'Skor seluruh komponen KPI section berada pada tren positif.',
    ];

    const managerSupport: string[] = [
      'Konfirmasi urutan prioritas jika terdapat penambahan project Additional mendadak dari unit lain.',
      topStage && topStage.activeWaitingCount > 0
        ? `Eskalasi lintas departemen melalui Manager R&D untuk membuka hambatan pada Tahap ${topStage.stageNumber} (${topStage.stageName}).`
        : 'Penyelarasan target kuartal berikutnya serta kebutuhan peralatan/bahan trial section.',
      'Tambahkan catatan khusus atau keputusan rapat review Manager di bagian ini (editable di PowerPoint).',
    ];

    return [
      { title: '1. Rencana Mitigasi Risiko & Beban Tim', bullets: mitigation },
      { title: '2. Perbaikan KPI & Tata Kelola Section', bullets: governance },
      { title: '3. Dukungan yang Dibutuhkan dari Manager R&D', bullets: managerSupport },
    ];
  }

  // PIC level
  const topWatch = watchlist.items[0];
  const priorities: string[] = [
    watchlist.counts.overdue > 0
      ? `Fokus utama menyelesaikan ${watchlist.counts.overdue} project terlambat (prioritas: ${topWatch?.project.kodeProject || '-'} — ${topWatch?.project.namaProject || ''}).`
      : watchlist.counts.dueSoon > 0
      ? `Mengawal ${watchlist.counts.dueSoon} project yang akan jatuh tempo dalam ≤14 hari agar selesai tepat waktu.`
      : `Menjaga progres ${stats.ongoingProjects} project aktif sesuai timeline 14 tahap SLA.`,
    `Menjaga tingkat On-Time SLA pribadi (saat ini ${onTimeSlaRate.toFixed(1)}% vs target 85%) dan skor KPI (${latestKpiScore.toFixed(1)} vs target 80.0).`,
    kpiAudit.missingQualitativeProjects.length > 0
      ? `Segera melengkapi review Benefit/Sensorik pada ${kpiAudit.missingQualitativeProjects.length} project yang sudah selesai.`
      : 'Memastikan dokumentasi LHP, Rancangan Mutu, dan data pendukung bulanan terisi tepat waktu.',
  ];

  const supportNeeded: string[] = [
    topWatch
      ? `Bantuan koordinasi/eskalasi pada Tahap ${topWatch.activeStage.stageNumber} (${topWatch.activeStage.stageName}) untuk project ${topWatch.project.kodeProject}.`
      : 'Konfirmasi prioritas pengerjaan project aktif untuk minggu/bulan berjalan.',
    watchlist.counts.extended > 0
      ? `Review & persetujuan revisi jadwal pada ${watchlist.counts.extended} project yang mengalami extend.`
      : 'Validasi kebutuhan bahan baku, jadwal mesin produksi, atau uji laboratorium lebih awal.',
    'Tambahkan kendala teknis spesifik atau masukan dari Section Head di kotak ini (editable).',
  ];

  const kpiFocus: string[] = [
    weakestComp
      ? `Peningkatan skor komponen ${weakestComp.label} (saat ini ${weakestComp.avgAch}%) pada evaluasi bulan berikutnya.`
      : 'Mempertahankan konsistensi capaian di seluruh komponen KPI.',
    kpiAudit.missingSupportEmployees.length > 0
      ? `Melengkapi input Kaizen, SLA, dan Dokumen pendukung untuk bulan ${kpiAudit.referenceMonthName}.`
      : `Data pendukung bulan ${kpiAudit.referenceMonthName} sudah tercatat lengkap.`,
    'Dokumentasikan inisiatif Kaizen & efisiensi biaya trial sebagai nilai tambah penilaian kinerja.',
  ];

  return [
    { title: '1. Prioritas Penyelesaian Project', bullets: priorities },
    { title: '2. Dukungan yang Dibutuhkan dari Atasan', bullets: supportNeeded },
    { title: '3. Fokus Peningkatan KPI Pribadi', bullets: kpiFocus },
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

  // Determine available PICs in requested section to validate PIC selection safely
  const preSectionForPicList =
    input.currentUser.role === 'Section Head' || input.currentUser.role === 'PIC / Staff'
      ? input.currentUser.section
      : input.targetSection;

  const picsInCandidateSection = Array.from(
    new Set(
      scopedAndPeriodProjects
        .filter((p) => preSectionForPicList === 'All' || p.section === preSectionForPicList)
        .flatMap((p) => extractPICs(p.pic))
        .filter((pic) => pic && pic !== 'TBD')
    )
  ).sort();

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
              .filter((pic) => pic && pic !== 'TBD')
          )
        ).sort();

  // 3. Compute all dashboard analytics using single-source-of-truth helpers
  const stats = calculateDashboardStats(filteredProjects, referenceDate);
  const onTimeSlaRate = calculateOverallSLACompliance(filteredProjects, referenceDate);

  let mainCount = 0;
  let additionalCount = 0;
  filteredProjects.forEach((p) => {
    if (classifySheetGroup(p) === 'ADDITIONAL') additionalCount += 1;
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
          input.periodFilter
        )
      : [];

  const trendSeries = buildKPITrendSeries(
    filteredProjects,
    input.manualKPIs,
    input.selectedYear,
    activePICs,
    input.kpiTrendMode,
    referenceDate,
    input.periodFilter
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

  // 6. Paginate long lists so tables never overflow slide height
  const watchlistPages =
    watchlist.items.length > 0
      ? paginateRows(watchlist.items, MAX_WATCHLIST_ROWS_PER_SLIDE)
      : [[]];
  const picProjectPages =
    picProjectRows.length > 0
      ? paginateRows(picProjectRows, MAX_PIC_PROJECT_ROWS_PER_SLIDE)
      : [[]];
  const teamWorkloadPages =
    teamWorkload.length > 0
      ? paginateRows(teamWorkload, MAX_TEAM_ROWS_PER_SLIDE)
      : [[]];

  // 7. Labels & presenter metadata
  const periodBounds = getPeriodMonthBounds(input.periodFilter, referenceDate);
  const startMonthLabel = MONTHS[periodBounds.startMonth] || 'Jan';
  const cutoffMonthLabel = MONTHS[trendSeries.cutoffMonthIndex] || 'Des';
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

  const actionPlanBlocks = buildActionPlanBlocks({
    hierarchyLevel: resolved.hierarchyLevel,
    sectionScope: resolved.sectionScope,
    targetPicLabel,
    stats,
    onTimeSlaRate,
    watchlist,
    sectionScorecard,
    teamWorkload,
    topBottlenecks,
    kpiAudit,
    latestKpiScore: trendSeries.latestScore,
  });

  // 8. Calculate exact slide count (1 Cover + enabled sections including pagination)
  let estimatedSlideCount = 1; // Cover slide always included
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

  const fileName = buildDashboardPptFilename({
    hierarchyLevel: resolved.hierarchyLevel,
    sectionScope: resolved.sectionScope,
    targetPicKey: resolved.targetPicKey,
    selectedYear: input.selectedYear,
    periodFilter: input.periodFilter,
    scopeFilter: input.scopeFilter,
  });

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
    generatedDateLabel,
    fileName,
    includedSections,

    filteredProjects,
    activePICs,
    stats,
    onTimeSlaRate,
    mainCount,
    additionalCount,
    watchlist,
    teamWorkload,
    sectionScorecard,
    trendSeries,
    bottleneckRows,
    topBottlenecks,
    portfolioMix,
    kpiAudit,
    summaryInsight,
    picProjectRows,

    watchlistPages,
    picProjectPages,
    teamWorkloadPages,
    actionPlanBlocks,
    estimatedSlideCount,
  };
}
