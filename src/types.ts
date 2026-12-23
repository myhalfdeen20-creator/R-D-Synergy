export type Role = 'Manager R&D' | 'Admin R&D' | 'Section Head' | 'PIC / Staff';
export type Section = 'All' | 'NPL' | 'RTL' | 'IMP' | 'MTPP' | 'LAB' | 'ADM';
export type WorkSection = Exclude<Section, 'All'>;
export type Complexity = 'Heavy' | 'Medium' | 'Easy';
export type Status = 'Completed' | 'On-Going' | 'Hold/Cancel' | 'Overdue';
export type AccountStatus = 'active' | 'inactive';
export type AppView = 'dashboard' | 'tracker' | 'kpi' | 'support' | 'team' | 'system';

export interface UserAccount {
  id: string;
  username?: string;
  fullName: string;
  picKey: string;
  role: Role;
  section: Section;
  title: string;
  initials: string;
  nik?: string;
  email?: string;
  whatsappNumber?: string;
  status?: AccountStatus;
  resignedAt?: string;
  joinedAt?: string;
  mustChangePassword?: boolean;
}

export interface UserPermissions {
  canViewAllSections: boolean;
  canCreateProject: boolean;
  canImportExcel: boolean;
  canReplaceExcelImport: boolean;
  canDeleteProject: boolean;
  canEditSupportData: boolean;
  canEditBehaviorScore: boolean;
  canManageYears: boolean;
  canManageTeam: boolean;
  canManageSystem: boolean;
  canViewActivityLog: boolean;
  canExportBackupJSON: boolean;
}

export interface ActivityLogEntry {
  id: string;
  actionType: string;
  actorUserId: string;
  actorName: string;
  year?: string;
  section?: string;
  summary: Record<string, unknown>;
  createdAt: string;
}

export interface WaReminderAckInfo {
  weekKey: string;
  sentAt: string;
  sentBy: string;
  note?: string;
}

export interface SystemHealthStatus {
  ok: boolean;
  engine: 'cloudflare-d1';
  dbLatencyMs: number;
  databaseBytes: number;
  storageLimitBytes: number;
  totalProjects: number;
  totalKpiDocs: number;
  activeUsers: number;
  inactiveUsers: number;
  defaultPasswordConfigured: boolean;
  waReminderAck: WaReminderAckInfo | null;
  checkedAt: string;
}

export interface HandoverResult {
  updatedCount: number;
  skippedClosedCount: number;
  updatedProjects: Project[];
}

export const SLA_STEPS = [
  "Brief PRF & Timeline Planning",
  "Review PRF, Proses & Planning",
  "Pemenuhan Bahan Baku (& Alat)",
  "Trial Intermediate Produk (Lab Scale)",
  "Benchtop Produksi",
  "Production Trial",
  "Evaluasi Produk",
  "Benchtop Store",
  "Informasi Update Komposisi (Cost Control)",
  "Surat Informasi/LHP/Resume Internal",
  "Pengajuan Kode Barang (Logistik)",
  "Rancangan Mutu",
  "Serah Terima Dokumen",
  "Koordinasi dengan LDC"
];

export interface ProjectExtendRecord {
  rev: string;
  targetDate?: string;
  targetDates?: Record<number, string>;
  pt2TargetDate?: string;
  initialTarget?: string;
  revisedTarget?: string;
  delayDays?: number;
}

export interface ReportDocumentEntry {
  id: string;
  name: string;
  revisions: number;
}

export type ProjectSheetGroup = 'MAIN' | 'ADDITIONAL' | 'ADDITIONAL_PANEL_MI';

export interface ImportedSlaEntry {
  month: string; // 'Jan'..'Dec'
  date?: string; // ISO YYYY-MM-DD or ''
  pic: string; // normalized PIC key
  activity: string;
  rowNumber?: number;
}

export interface Project {
  id: string;
  kodeProject: string;
  namaProject: string;
  section: Section;
  kategori: Complexity;
  requestBy: string;
  pic: string;
  /** Indexed uppercase PIC keys for Firestore array-contains queries */
  picKeys?: string[];
  targetPenyelesaian: string;
  /** Optional initial planned target before Extend/revision (Excel col H/X/Y) */
  initialTargetDate?: string;
  /** Optional explicit actual close/completion date (Excel col AG) — never copied from Target */
  actualCloseDate?: string;
  /** Optional compatibility alias for actualCloseDate used in RTL views/importers */
  completedDate?: string;
  /** Optional text note when target date is empty (e.g. 'Planning 2027', 'Inisiasi Trial in 2026') */
  targetNote?: string;
  /** Optional sheet classification for standardized Excel export (4-tab or 5-tab for IMP) */
  sheetGroup?: ProjectSheetGroup;
  /** Optional project sub-group code (e.g. MTP, PACK, MTADD, PACKADD, NUTFACTS, IMP A/B/C) */
  projectGroup?: string;
  /** Indexed 4-digit year derived from targetPenyelesaian or explicit project year */
  year?: string;
  progress: number;
  status: Status;
  delayDays: number;
  notes: string;
  steps: boolean[];
  actualDates?: Record<number, string> | string[];
  targetDates?: Record<number, string>;
  /** Optional pre-extend planned stage target dates (0..13) preserved for Excel Rencana row & Extend history */
  initialTargetDates?: Record<number, string>;
  /** Optional Stage 6 PT2 date alongside targetDates[5] (PT1) */
  pt2TargetDate?: string;
  skippedSteps?: Record<number, boolean>;
  extendedSteps?: Record<number, boolean>;
  /** Optional revision rows for Extend Process (Excel rows directly beneath Rencana) */
  extendHistory?: ProjectExtendRecord[];
  /** Optional cell comments or shelf-life milestone text per stage index (0..13) */
  stageComments?: Record<number, string>;
  benefitResult?: string;
  sensoricResult?: string;
  documentRevisions?: number;
  /** Detailed list of quality documents (LHP, IK, Rancangan Mutu, etc.) for IPP 3B Report Accuracy */
  reportDocuments?: ReportDocumentEntry[];
  /** Optional explicit IPP reporting month (YYYY-MM) when IPP workbook groups a cross-month project in a specific month */
  ippMonth?: string;
  /** Optional explicit IPP 1D Speed standard target days imported from IPP workbook */
  ippSpeedStdDays?: number;
  /** Optional explicit IPP 1D Speed actual duration days imported from IPP workbook */
  ippSpeedActualDays?: number;
  /** Optional official Excel 3A Sistem Compliance stage index (0 or 1) preserved for MTPP Sr. Staff IPP parity */
  ippComplianceStageIndices?: Record<number, 0 | 1>;
  /** Optional official Excel 3A Sistem Compliance PT2 stage index (0 or 1) preserved for MTPP Sr. Staff IPP parity */
  ippCompliancePt2Index?: 0 | 1;
  /** Optional list of uppercase PIC keys for which this legacy/Tracker project is excluded from KPI scoring after IPP final sync */
  ippExcludedPics?: string[];
  /** Optional IPP Excel title alias remembered when an IPP row is linked to an official Hub project with a slightly different name */
  ippAliasName?: string;
  /** Optional Section RTL IPP evaluation details (1A-1D Formulation/Sensory, 1B Cost, 3A 11 SOP, 3B1 [EKSTERNAL], 3B2 6 Docs) */
  rtlMeta?: RtlProjectEvaluation;
  /** Optional Section NPL IPP evaluation details (2a Timeline, 2c Closed Main/Additional, 5a 11-stage System Compliance) */
  nplMeta?: NplProjectEvaluation;
  updatedAt?: string;
}

export interface BehaviorScores {
  resp: number;
  pos: number;
  exc: number;
  compas: number;
  team: number;
}

export interface KaizenEntry {
  id: string;
  desc: string;
  impact: string;
  /** Optional entry date (YYYY-MM-DD) used in RTL/section imports */
  date?: string;
  /** Optional structured narrative ("Contoh : ...") for IMP Sheet 6 Improvement table */
  contoh?: string;
  /** Optional structured objective ("Tujuan : ...") for IMP Sheet 6 Improvement table */
  tujuan?: string;
}

export interface SLAEntry {
  id: string;
  desc: string;
  /** Optional activity date (YYYY-MM-DD) used in RTL/section imports */
  date?: string;
  targetDays?: number;
  actualDays?: number;
  status?: string;
}

export interface CostTrialMaterial {
  id: string;
  name: string;
  qty: string;
  unit: string;
  unitPrice?: number;
  totalPrice: number;
  note?: string;
}

export interface CostTrialEntry {
  id: string;
  projectCode?: string;
  projectName: string;
  materials: CostTrialMaterial[];
}

export interface SectionHeadDisciplinaryEntry {
  picKey: string;
  /** null = belum diisi (diabaikan dari rata-rata seperti Feb–Des Melia); angka = jumlah terlambat (<2 = 100%) */
  lateCount: number | null;
  /** Optional explicit index (0 or 1) preserved when imported from official IPP Excel */
  disciplinaryIndex?: 0 | 1 | null;
  /** null = belum diisi; 0 = tidak ada mangkir (100%), >0 = 0% */
  absentCount: number | null;
  /** Optional explicit index (0 or 1) preserved when imported from official IPP Excel */
  absenteeismIndex?: 0 | 1 | null;
}

export interface SectionHeadProjectCostItem {
  id: string;
  projectName: string;
  pic: string;
  budget: number;
  actualCost: number;
  note?: string;
}

export interface SectionHeadReportingSkillEntry {
  id: string;
  title: string;
  pic: string;
  periodLabel: string;
  revisions: number;
  sistematikaOk: boolean;
  note?: string;
}

export interface SectionHeadAlignmentEntry {
  id: string;
  label: string;
  pic: string;
  periodLabel?: string;
  targetDay: string;
  actualDay: string;
  note?: string;
}

export interface SectionHeadMonthData {
  disciplinaryEntries?: SectionHeadDisciplinaryEntry[];
  projectCostItems?: SectionHeadProjectCostItem[];
  reportingSkillEntries?: SectionHeadReportingSkillEntry[];
  alignmentEntries?: SectionHeadAlignmentEntry[];
  /** Explicit alignment active score override (0..100) for months covered by multi-month milestones */
  alignmentScoreOverride?: number | null;
  /** Explicit Documentation & Filing override (0..100) honoring Scorecard (e.g., Okt–Des 100%) */
  docScoreOverride?: number | null;
  /** Optional explicit Improvement Level monthly actual % (e.g. 137.5, 200, 183.33; %Ach stays capped at 100%) */
  improvementActualOverride?: number | null;
  /** Optional custom headcount weight override for Section Productivity (default: SH=0.5 + activeStaff*1.0) */
  headcountWeightOverride?: number | null;
  /** Optional custom productivity standard override (default: (3*staffCount)/headcountWeight) */
  stdProductivityOverride?: number | null;
}

export type ImpSensoryResult =
  | 'Sama dengan Standar'
  | 'Lebih baik dari standar'
  | 'Tersedia hasil analisa'
  | 'Tidak sama dengan standar';

export interface ImpSensoryEntry {
  id: string;
  testName: string;
  result: ImpSensoryResult;
  note?: string;
}

export interface ImpReportAccuracyEntry {
  id: string;
  documentName: string;
  revisions: number;
  note?: string;
}

export interface ImpStaffMonthData {
  sensoryEntries?: ImpSensoryEntry[];
  reportAccuracyEntries?: ImpReportAccuracyEntry[];
  /** Explicit audit document scope/project audited for the quarter (Sheet 3 Tabel C) */
  docAuditSubject?: string;
  /** Optional note for quarterly audit documentation (Sheet 3 Tabel C) */
  docAuditNote?: string;
  /** Explicit quarterly audit score (0..100) or null if pending/not yet audited */
  docAuditScore?: number | null;
}

export interface RtlSopStageRecord {
  stageName: string;
  targetDate?: string;
  actualDate?: string;
  /** Explicit index override (0 | 1 | null) when imported from official RTL IPP */
  index?: 0 | 1 | null;
  note?: string;
}

export interface RtlReportDocRecord {
  docType: string;
  /** null = N/A (-) */
  revisions: number | null;
  /** Explicit index override (0 | 1 | null) */
  index?: 0 | 1 | null;
  isDefault100?: boolean;
  note?: string;
}

export interface RtlProjectEvaluation {
  /** Sequence number from RTL IPP master table (3B1 / 1A) */
  ippSeqNo?: number;
  /** Target Perubahan (revised target date YYYY-MM-DD) for 3B1 / 1A Target Acuan */
  revisedTargetDate?: string;
  /** Actual closed date YYYY-MM-DD (empty when ON GOING dynamic slot) */
  actualClosedDate?: string;
  /** Explicit RTL status ('CLOSED' | 'ON GOING') */
  rtlStatus?: 'CLOSED' | 'ON GOING';
  /** Justification/notes for 3B1 / 1A (supports [EKSTERNAL] and [DELAY PR]) */
  timelineNote?: string;
  /** Explicit 3B1 / 1A Timeline index override */
  timelineIndex?: 0 | 1 | null;
  /** 1A / 1C Formulation Quality (Acceptance Level): 'Tersedia Hasil Analisa', numeric string e.g. '0.75', or '-' (N/A) */
  formQualityParam?: string;
  formQualityStandard?: string;
  formQualityActual?: string;
  formQualityIndex?: 0 | 1 | null;
  formQualityNote?: string;
  formQualityDefault100?: boolean;
  /** 1B Repetition of Formulation (Staff, std <= 3): null = N/A (-) */
  formRepStandard?: number | null;
  formRepActual?: number | null;
  formRepIndex?: 0 | 1 | null;
  formRepNote?: string;
  formRepDefault100?: boolean;
  /** 1C Sensory Analysis Quality (Staff, 2 sub-rows: Metode Uji & Atribut Panel) */
  sensoryMethodStandard?: string;
  sensoryMethodActual?: string;
  sensoryMethodIndex?: 0 | 1 | null;
  sensoryAttrStandard?: string;
  sensoryAttrActual?: string;
  sensoryAttrIndex?: 0 | 1 | null;
  sensoryQualityNote?: string;
  sensoryQualityDefault100?: boolean;
  /** 1D Repetition of Sensory Analysis (Staff, std <= 1): null = N/A (-) */
  sensoryRepStandard?: number | null;
  sensoryRepActual?: number | null;
  sensoryRepIndex?: 0 | 1 | null;
  sensoryRepNote?: string;
  sensoryRepDefault100?: boolean;
  /** 1B RTL Dev Project Cost (Section Head): budget=0 => N/A (-); [OVER APPROVED] => index 1 */
  costBudgetRp?: number | null;
  costActualRp?: number | null;
  costIndex?: 0 | 1 | null;
  costNote?: string;
  /** 3A Sistem Compliance (11 SOP RTL stages) */
  sopStages?: RtlSopStageRecord[];
  /** 3B2 / 3B Report Accuracy (6 official RTL doc types) */
  reportDocs?: RtlReportDocRecord[];
}

export interface RtlSlaActivityEntry {
  id: string;
  date?: string;
  pic?: string;
  activity: string;
  /** null = N/A / no request in this month */
  standard: number | null;
  actual: number | null;
  note?: string;
}

export interface RtlAuditQuarterEntry {
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  auditedProject: string;
  /** null = empty input slot (e.g. Q3/Q4) */
  actual: number | null;
  note?: string;
}

export interface RtlDisciplinaryEntry {
  id: string;
  personLabel?: string;
  employeeName?: string;
  picKey?: string;
  nik?: string;
  /** null = empty Sem 2 input slot; <= 2 => 100% */
  lateCount: number | null;
  lateNote?: string;
  /** null = empty Sem 2 input slot; = 0 => 100% */
  absentCount: number | null;
  absentNote?: string;
  note?: string;
}

export interface RtlCulinaryEntry {
  id?: string;
  specTitle?: string;
  productSpec?: string;
  standard: number;
  /** null = empty Sem 2 input slot */
  actual: number | null;
  note?: string;
}

export interface RtlAlignmentSubRow {
  id: string;
  indicator: string;
  /** '-' or numeric string e.g. '20', '25', '30' */
  standard: string;
  /** '' (blank), '-' (N/A), numeric string, or date string */
  achievement?: string;
  /** Optional compatibility alias for achievement used in RTL SH form/import */
  actual?: string;
  /** null = N/A or blank; 0 or 1 when evaluated */
  index: 0 | 1 | null;
  note?: string;
}

export interface RtlStaffMonthData {
  /** True when month explicitly had 0 closed projects (e.g. July) and should score 0% in 1A-1D, 2A, 3A, 3B1, 3B2 */
  zeroClosedProjectMonth?: boolean;
  /** Explicit Kaizen actual count for 2B (null = blank slot in Sem 2; 0 = explicit 0% like June) */
  kaizenActualOverride?: number | null;
  kaizenNote?: string;
  /** Detailed RTL SLA log (2C) */
  slaActivities?: RtlSlaActivityEntry[];
  /** Explicit flag indicating 2C SLA had no requests this month (carry-forward cumulative vs blank Oct-Dec slot) */
  slaNoRequestCarryForward?: boolean;
  /** Quarterly audit entry (stored on Jan/Apr/Jul/Oct or matching month) */
  auditEntry?: RtlAuditQuarterEntry;
  /** Optional explicit monthly 1A-1D/3A/3B1/3B2 project evaluations keyed by projectId or seqNo */
  projectOverrides?: Record<string, RtlProjectEvaluation>;
}

export interface RtlSectionHeadMonthData {
  /** 2A Disciplinary & Absenteeism (4 rows/month: Rifky & Gerry x Terlambat <=2 & Mangkir =0) */
  disciplinaryEntries?: RtlDisciplinaryEntry[];
  /** 2B Headcount (default 1.5 = SH 0.5 + Staff 1.0) */
  headcount?: number;
  /** 2C Improvement actual (null = blank slot in Sem 2) */
  improvementActualOverride?: number | null;
  improvementNote?: string;
  /** 2D Combined RTL Team SLA log */
  slaActivities?: RtlSlaActivityEntry[];
  /** 2D carry-forward flag when a month has no SLA request */
  slaNoRequestCarryForward?: boolean;
  /** 3C Quarterly Audit Q1-Q4 (synced with Gerry) */
  auditEntry?: RtlAuditQuarterEntry;
  /** 4 Culinary Innovation (1 spec/month; null actual = blank Sem 2 slot) */
  culinaryEntry?: RtlCulinaryEntry;
  /** 5 Penyelarasan Performance Sr. Staff s/d Manager (5 sub-rows/month) */
  alignmentSubRows?: RtlAlignmentSubRow[];
  /** Flag marking Sem 2 project cost (1B) as blank input slot */
  projectCostBlankSlot?: boolean;
  /** Optional per-project overrides keyed by projectId */
  projectOverrides?: Record<string, RtlProjectEvaluation>;
}

export interface NplComplianceStageRecord {
  stageName: string;
  targetDate?: string;
  actualDate?: string;
  /** Explicit index override (0 | 1 | null) */
  index?: 0 | 1 | null;
  note?: string;
}

export interface NplProjectEvaluation {
  ippSeqNo?: number;
  projectType?: 'Main Project' | 'Additional Project';
  timelineTargetDate?: string;
  timelineActualDate?: string;
  timelineIndex?: 0 | 1 | null;
  timelineNote?: string;
  complianceCode?: string;
  complianceNote?: string;
  complianceStages?: NplComplianceStageRecord[];
}

export interface NplRecommendationEntry {
  id: string;
  indicator: string;
  note?: string;
}

export interface NplSensoryTestEntry {
  id: string;
  testName: string;
  methodStandard: string;
  methodActual: string;
  methodIndex?: 0 | 1 | null;
  attributeStandard: string;
  attributeActual: string;
  attributeIndex?: 0 | 1 | null;
  note?: string;
}

export interface NplReportAccuracyEntry {
  id: string;
  documentName: string;
  maxRevisions: number;
  revisions: number;
  note?: string;
}

export type NplAuditPeriodKey =
  | 'Jan-Feb'
  | 'Mar-Apr'
  | 'Mei-Jun'
  | 'Jul-Ags'
  | 'Sep-Okt'
  | 'Nov-Des';

export interface NplDocAuditEntry {
  id: string;
  period: NplAuditPeriodKey;
  auditName: string;
  targetPct: number;
  actualPct: number | null;
  note?: string;
}

export interface NplLaunchEntry {
  id: string;
  menuName: string;
  launchDate: string;
  note?: string;
}

export interface NplCostTrialActivityRow {
  id: string;
  activity: string;
  date: string;
  cost: number | null;
  note?: string;
  status?: string;
}

export interface NplCostTrialForm {
  id: string;
  formType: 'main' | 'additional';
  projectName: string;
  targetFinish?: string;
  pic?: string;
  rows: NplCostTrialActivityRow[];
}

export interface NplStaffMonthData {
  recommendations?: NplRecommendationEntry[];
  workingDays?: number | null;
  workingDaysNote?: string;
  kaizenActualOverride?: number | null;
  kaizenBlankSlot?: boolean;
  kaizenNote?: string;
  slaBlankSlot?: boolean;
  slaNote?: string;
  sensoryTests?: NplSensoryTestEntry[];
  sensoryBlankSlot?: boolean;
  sensoryBlankNote?: string;
  reportDocs?: NplReportAccuracyEntry[];
  complainCount?: number | null;
  complainNote?: string;
  docAudits?: NplDocAuditEntry[];
  launchEntries?: NplLaunchEntry[];
  costTrialForms?: NplCostTrialForm[];
  projectOverrides?: Record<string, NplProjectEvaluation>;
}

export interface KPISnapshotMeta {
  sourceFileName?: string;
  importedAt: string;
  importScope: IPPImportScope;
  totalProjects: number;
}

export interface MonthData {
  kaizenEntries: KaizenEntry[];
  slaEntries: SLAEntry[];
  docScore: number;
  behavior?: BehaviorScores;
  costTrials?: CostTrialEntry[];
  sectionHead?: SectionHeadMonthData;
  impStaff?: ImpStaffMonthData;
  rtlStaff?: RtlStaffMonthData;
  rtlSectionHead?: RtlSectionHeadMonthData;
  nplStaff?: NplStaffMonthData;
  /** Isolated IPP project snapshot for this month when user chooses "Simpan di KPI Saja (Snapshot KPI)" — leaves Project Hub untouched */
  kpiSnapshotProjects?: Project[];
  /** Metadata attached to the first active snapshot month (or Jan) when Snapshot KPI mode is active */
  kpiSnapshotMeta?: KPISnapshotMeta;
}

export type EmployeeSupportData = Record<string, MonthData>;

/**
 * Firestore-optimized KPI document: 1 document per employee per year
 * Document ID format: `${picKey}__${year}` (e.g. `YUDI__2026`).
 * Cuts Firestore KPI read quota by ~92% compared to 1 document per month.
 */
export interface EmployeeYearKPIDoc {
  id: string;
  picKey: string;
  year: string;
  /** Indexed section for Firestore section-scoped queries without hitting 30-item `in` limit */
  section?: Section;
  months: Record<string, MonthData>;
  updatedAt: string;
}

export interface PicProjectCounts {
  active: number;
  closed: number;
}

export interface YearStatSummary {
  projectCount: number;
  kpiDocCount: number;
  kpiEntryCount: number;
  rawBytes: number;
  /** Estimated Cloudflare D1 (SQLite) storage bytes including B-tree/index overhead */
  estimatedD1Bytes?: number;
  /** Backwards-compatible alias mirroring estimatedD1Bytes */
  estimatedFirestoreBytes: number;
}

/**
 * Lightweight metadata document returned by `/api/years` so year dropdowns
 * and YearDataModal summaries display Cloudflare D1 usage cleanly.
 */
export interface YearsMetadataDoc {
  years: string[];
  customYears: string[];
  yearStats?: Record<string, YearStatSummary>;
  /** Synchronized per-year last JSON backup ISO timestamps stored in D1 app_meta */
  backupHistory?: Record<string, string>;
  storageEngine?: 'cloudflare-d1' | 'local';
  /** Actual SQLite/D1 database size in bytes (via PRAGMA page_count * page_size) when available */
  databaseBytes?: number;
  /** Cloudflare D1 per-database storage limit in bytes (500 MB on Free plan) */
  storageLimitBytes?: number;
  updatedAt: string;
}

export type RestoreMode = 'replace' | 'merge' | 'sync';

export interface BackupRestoreOptions {
  /** Selected existing project IDs to remove during smart sync mode */
  deleteProjectIds?: string[];
  /** Selected existing KPI doc IDs (PIC__YEAR) to remove during smart sync mode */
  deleteKpiDocIds?: string[];
  /** Optional map of incomingBackupProjectId -> existingDbProjectId to prevent code duplicates */
  linkToExistingMap?: Record<string, string>;
}

export interface YearlyBackupPayload {
  schemaVersion: 1;
  app: 'R&D Synergy 2.0';
  year: string;
  sectionScope?: Section;
  exportedAt: string;
  summary: {
    projectCount: number;
    kpiEmployeeCount: number;
    kpiMonthEntryCount: number;
  };
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
}

export interface StorageEstimate {
  rawBytes: number;
  estimatedFirestoreBytes: number;
  limitBytes: number;
  percentUsed: number;
  totalDocuments: number;
  projectDocuments: number;
  kpiDocuments: number;
  status: 'safe' | 'warning' | 'critical';
}

export type IPPImportScope =
  | 'staff'
  | 'imp-staff'
  | 'section-head'
  | 'rtl-staff'
  | 'rtl-section-head'
  | 'npl-staff';

export type IPPProjectSyncMode = 'kpi-only' | 'kpi-snapshot' | 'sync-selected';

export interface IPPImportPayload {
  picKey: string;
  year: string;
  section: WorkSection;
  importScope?: IPPImportScope;
  /** Controls whether Project Hub is touched. Defaults to 'kpi-only' (0 writes to projects table). */
  projectSyncMode?: IPPProjectSyncMode;
  projects: Project[];
  months: Record<string, MonthData>;
  preserveExistingBehavior?: boolean;
  sourceFileName?: string;
  /** Explicit subset of incoming projects approved by user to upsert/sync into Project Hub (only used when projectSyncMode === 'sync-selected') */
  selectedHubSyncProjects?: Project[];
  /** Optional map of incomingProjectId -> existingHubProjectId chosen by user via fuzzy-link selector to avoid duplicates */
  hubLinkMap?: Record<string, string>;
  /** Optional list of stale `ipp-*` ghost project IDs approved by user to delete from Project Hub (only used when projectSyncMode === 'sync-selected') */
  removeHubProjectIds?: string[];
  /** Optional list of non-ipp Hub project IDs approved by user to exclude from this PIC's KPI without deleting them */
  excludeHubProjectIds?: string[];
}

export interface IPPImportResultSummary {
  picKey: string;
  year: string;
  section: WorkSection;
  importScope?: IPPImportScope;
  projectSyncMode?: IPPProjectSyncMode;
  projectsAdded: number;
  projectsUpdated: number;
  projectsExcludedLegacy?: number;
  projectsRemovedStale?: number;
  snapshotProjectCount?: number;
  totalImportedProjects: number;
  monthsUpdated: number;
  kaizenCount: number;
  slaCount: number;
  costTrialTotal: number;
  behaviorPreserved: boolean;
  shProjectCostCount?: number;
  shReportingSkillCount?: number;
  shAlignmentCount?: number;
  impSensoryCount?: number;
  impReportDocCount?: number;
  rtlOnGoingCount?: number;
  rtlCulinaryCount?: number;
  nplRecommendationCount?: number;
  nplLaunchCount?: number;
}




