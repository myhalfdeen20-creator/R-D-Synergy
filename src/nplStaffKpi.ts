import {
  BehaviorScores,
  EmployeeSupportData,
  MonthData,
  NplAuditPeriodKey,
  NplComplianceStageRecord,
  NplCostTrialForm,
  NplDocAuditEntry,
  NplLaunchEntry,
  NplProjectEvaluation,
  NplRecommendationEntry,
  NplReportAccuracyEntry,
  NplSensoryTestEntry,
  Project,
  UserAccount,
} from './types';
import {
  MONTHS,
  extractPICs,
  getEffectiveProjectStatus,
  getMonthSupportData,
  resolveProjectKpiDate,
} from './utils';

export const NPL_MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const NPL_COMPLIANCE_STAGES = [
  'Product Knowledge',
  'Trial Intermediate Produk (Lab Scale)',
  'Benchtop Produksi',
  'Production Trial',
  'Evaluasi Produk (Hasil Panel)',
  'Benchtop Store',
  'Update Komposisi',
  'Surat Informasi',
  'Pengajuan Kode Barang',
  'Rancangan Mutu Produksi',
  'Rancangan Mutu Store',
] as const;

export type NplComplianceStageName = (typeof NPL_COMPLIANCE_STAGES)[number];

export const NPL_AUDIT_PERIODS: {
  key: NplAuditPeriodKey;
  months: [number, number]; // 0-based month indices
  startMonthKey: string;
  label: string;
}[] = [
  { key: 'Jan-Feb', months: [0, 1], startMonthKey: 'Jan', label: 'Jan-Feb' },
  { key: 'Mar-Apr', months: [2, 3], startMonthKey: 'Mar', label: 'Mar-Apr' },
  { key: 'Mei-Jun', months: [4, 5], startMonthKey: 'May', label: 'Mei-Jun' },
  { key: 'Jul-Ags', months: [6, 7], startMonthKey: 'Jul', label: 'Jul-Ags' },
  { key: 'Sep-Okt', months: [8, 9], startMonthKey: 'Sep', label: 'Sep-Okt' },
  { key: 'Nov-Des', months: [10, 11], startMonthKey: 'Nov', label: 'Nov-Des' },
];

export const NPL_DEFAULT_WORKING_DAYS = 21;
export const NPL_PRODUCTIVITY_TARGET_RATIO = 0.05; // 5% (1/20)
export const NPL_MAX_REPORT_REVISIONS = 2;

export type NplStaffMetricKey =
  | 'timelineAccuracy'
  | 'recommendation'
  | 'closedProject'
  | 'productivity'
  | 'kaizen'
  | 'sla'
  | 'sensoryQuality'
  | 'reportAccuracy'
  | 'systemCompliance'
  | 'complain'
  | 'documentation'
  | 'resp'
  | 'pos'
  | 'exc'
  | 'compas'
  | 'team';

export interface NplIndicatorSpec {
  key: NplStaffMetricKey;
  code: string;
  group: 'npl-dev-project' | 'npl-dev-operation' | 'sensory-report' | 'maintaining-std';
  groupTitle: string;
  label: string;
  weightPct: number;
  targetPct: number;
}

export const NPL_STAFF_INDICATOR_SPECS: NplIndicatorSpec[] = [
  {
    key: 'timelineAccuracy',
    code: 'BR1a',
    group: 'npl-dev-project',
    groupTitle: 'Effectiveness NPL Development Project',
    label: 'Project Timeline Accuracy',
    weightPct: 20,
    targetPct: 100,
  },
  {
    key: 'recommendation',
    code: 'BR1b',
    group: 'npl-dev-project',
    groupTitle: 'Effectiveness NPL Development Project',
    label: 'Recommendation (New IIP/RM/Tools/Packaging)',
    weightPct: 10,
    targetPct: 100,
  },
  {
    key: 'closedProject',
    code: 'BR1c',
    group: 'npl-dev-project',
    groupTitle: 'Effectiveness NPL Development Project',
    label: 'Closed Project',
    weightPct: 10,
    targetPct: 100,
  },
  {
    key: 'productivity',
    code: 'BR2a',
    group: 'npl-dev-operation',
    groupTitle: 'Effectiveness NPL Development Operation',
    label: 'Productivity Level',
    weightPct: 10,
    targetPct: 100,
  },
  {
    key: 'kaizen',
    code: 'BR2b',
    group: 'npl-dev-operation',
    groupTitle: 'Effectiveness NPL Development Operation',
    label: 'Improvement Level (Kaizen)',
    weightPct: 5,
    targetPct: 100,
  },
  {
    key: 'sla',
    code: 'BR2c',
    group: 'npl-dev-operation',
    groupTitle: 'Effectiveness NPL Development Operation',
    label: 'SLA Completed',
    weightPct: 5,
    targetPct: 100,
  },
  {
    key: 'sensoryQuality',
    code: 'BR3a',
    group: 'sensory-report',
    groupTitle: 'Accuracy of Sensory Analysis & Report',
    label: 'Sensory Analysis Quality',
    weightPct: 5,
    targetPct: 100,
  },
  {
    key: 'reportAccuracy',
    code: 'BR3b',
    group: 'sensory-report',
    groupTitle: 'Accuracy of Sensory Analysis & Report',
    label: 'Accuracy of Report',
    weightPct: 5,
    targetPct: 100,
  },
  {
    key: 'systemCompliance',
    code: 'BP1a',
    group: 'maintaining-std',
    groupTitle: 'Maintaining NPL Process Standard',
    label: 'System Compliance',
    weightPct: 15,
    targetPct: 100,
  },
  {
    key: 'complain',
    code: 'BP1b',
    group: 'maintaining-std',
    groupTitle: 'Maintaining NPL Process Standard',
    label: 'Number of Complain',
    weightPct: 5,
    targetPct: 100,
  },
  {
    key: 'documentation',
    code: 'BP1c',
    group: 'maintaining-std',
    groupTitle: 'Maintaining NPL Process Standard',
    label: 'Documentation & Filling',
    weightPct: 10,
    targetPct: 100,
  },
];

export interface NplMetricCell {
  /** Monthly achievement % (0..100) or null if blank/pending */
  monthlyPct: number | null;
  /** Cumulative YTD actual % (0..100) or null if blank/pending */
  ytdPct: number | null;
  /** % Achievement capped at 100% (MIN(1, ytd / target) * 100) */
  achPct: number | null;
  /** Weighted Scorecard Value = (achPct/100) * weightPct * categoryWeight */
  value: number | null;
  weightPct: number;
  isBlankSlot?: boolean;
}

export interface NplClosedProjectRow {
  seqNo: number;
  project: Project;
  monthIndex: number; // 0..11
  monthKey: string;
  monthLabelId: string;
  projectType: 'Main Project' | 'Additional Project';
  targetDate: string;
  actualDate: string;
  timelineIndex: 0 | 1;
  timelineNote: string;
  complianceCode: string;
  complianceNote: string;
  complianceStages: EvaluatedNplStage[];
  complianceIndex: number; // 0..1
  evalMeta: NplProjectEvaluation;
}

export interface EvaluatedNplStage {
  stageName: string;
  targetDate: string;
  actualDate: string;
  index: 0 | 1;
  note: string;
}

export interface NplProductivityRow {
  monthIndex: number;
  monthKey: string;
  monthLabelId: string;
  outputDocs: number;
  closedProjects: number;
  workingDays: number | null;
  achievementPct: number | null; // e.g. 56.0
  index: 0 | 1 | null;
  ytdPct: number | null;
  note: string;
}

export interface NplStaffMonthlyKPI {
  month: string;
  monthIndex: number;
  monthLabelId: string;
  closedCount: number;
  recommendationCount: number;
  workingDays: number | null;
  productivityRatioPct: number | null;
  kaizenCount: number;
  slaCount: number;
  sensoryTestCount: number;
  reportDocCount: number;
  complainCount: number | null;
  auditPeriod: NplAuditPeriodKey;
  timelineAccuracy: NplMetricCell;
  recommendation: NplMetricCell;
  closedProject: NplMetricCell;
  productivity: NplMetricCell;
  kaizen: NplMetricCell;
  sla: NplMetricCell;
  sensoryQuality: NplMetricCell;
  reportAccuracy: NplMetricCell;
  systemCompliance: NplMetricCell;
  complain: NplMetricCell;
  documentation: NplMetricCell;
  resp: NplMetricCell;
  pos: NplMetricCell;
  exc: NplMetricCell;
  compas: NplMetricCell;
  team: NplMetricCell;
  goalsTotal: number;
  behaviorTotal: number;
  totalScore: number;
}

/**
 * Scope detector: returns true ONLY for PIC / Staff members in Section NPL
 * (Esa, Jafar, Fifi, and any future NPL Sr. Staff / PIC).
 * Section Head NPL (Rini Hapsari) returns false and stays on the SH workflow.
 */
export function isNplStaffUser(user?: UserAccount | null): boolean {
  if (!user) return false;
  return user.section === 'NPL' && user.role === 'PIC / Staff';
}

export function getAuditPeriodForMonth(monthIndex: number): NplAuditPeriodKey {
  const found = NPL_AUDIT_PERIODS.find(
    (p) => p.months[0] === monthIndex || p.months[1] === monthIndex
  );
  return found ? found.key : 'Jan-Feb';
}

export function normalizeIsoDate(raw?: string | null): string {
  if (!raw) return '';
  const s = String(raw).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return '';
}

function compareIsoDateOnTime(actualIso: string, targetIso: string): 0 | 1 {
  if (!targetIso) return 1;
  if (!actualIso) return 0;
  return actualIso <= targetIso ? 1 : 0;
}

function getStageDateFromRecord(
  record: Record<number, string> | string[] | undefined,
  idx: number
): string {
  if (!record) return '';
  if (Array.isArray(record)) return normalizeIsoDate(record[idx]);
  return normalizeIsoDate(record[idx]);
}

/**
 * Resolves the active NPL System Compliance stages (subset of the 11 official stages)
 * for a project, falling back gracefully to standard Tracker `targetDates`/`actualDates`
 * when `nplMeta.complianceStages` has not been populated explicitly.
 */
export function evaluateNplComplianceStages(
  project: Project,
  override?: NplProjectEvaluation
): { stages: EvaluatedNplStage[]; projectIndex: number } {
  const meta: NplProjectEvaluation = { ...(project.nplMeta || {}), ...(override || {}) };
  const explicitStages = meta.complianceStages;

  if (Array.isArray(explicitStages) && explicitStages.length > 0) {
    const evaluated: EvaluatedNplStage[] = [];
    explicitStages.forEach((st) => {
      const targetIso = normalizeIsoDate(st.targetDate);
      const actualIso = normalizeIsoDate(st.actualDate);
      const hasExplicitIdx = st.index === 0 || st.index === 1;
      if (!targetIso && !actualIso && !hasExplicitIdx) return;
      const idx: 0 | 1 = hasExplicitIdx
        ? (st.index as 0 | 1)
        : targetIso && actualIso
          ? compareIsoDateOnTime(actualIso, targetIso)
          : actualIso
            ? 1
            : 0;
      evaluated.push({
        stageName: st.stageName || 'Tahapan',
        targetDate: targetIso,
        actualDate: actualIso,
        index: idx,
        note: st.note || '',
      });
    });

    if (evaluated.length > 0) {
      const sum = evaluated.reduce((acc, s) => acc + s.index, 0);
      return { stages: evaluated, projectIndex: sum / evaluated.length };
    }
  }

  // Fallback mapping from standard 14-step Tracker SLA_STEPS -> 11 official NPL stages
  const stepToNplStage: { stepIdx: number; stageName: NplComplianceStageName }[] = [
    { stepIdx: 0, stageName: 'Product Knowledge' },
    { stepIdx: 3, stageName: 'Trial Intermediate Produk (Lab Scale)' },
    { stepIdx: 4, stageName: 'Benchtop Produksi' },
    { stepIdx: 5, stageName: 'Production Trial' },
    { stepIdx: 6, stageName: 'Evaluasi Produk (Hasil Panel)' },
    { stepIdx: 7, stageName: 'Benchtop Store' },
    { stepIdx: 8, stageName: 'Update Komposisi' },
    { stepIdx: 9, stageName: 'Surat Informasi' },
    { stepIdx: 10, stageName: 'Pengajuan Kode Barang' },
    { stepIdx: 11, stageName: 'Rancangan Mutu Store' },
  ];

  const evaluated: EvaluatedNplStage[] = [];
  stepToNplStage.forEach(({ stepIdx, stageName }) => {
    if (project.skippedSteps?.[stepIdx]) return;
    const tDate = getStageDateFromRecord(project.targetDates, stepIdx);
    const aDate = getStageDateFromRecord(project.actualDates, stepIdx);
    if (!tDate && !aDate) return;
    const idx: 0 | 1 =
      tDate && aDate ? compareIsoDateOnTime(aDate, tDate) : aDate ? 1 : 0;
    evaluated.push({
      stageName,
      targetDate: tDate,
      actualDate: aDate,
      index: idx,
      note: project.stageComments?.[stepIdx] || '',
    });
  });

  if (evaluated.length > 0) {
    const sum = evaluated.reduce((acc, s) => acc + s.index, 0);
    return { stages: evaluated, projectIndex: sum / evaluated.length };
  }

  // Final fallback: single Surat Informasi stage from project target/actual close date
  const tDate = normalizeIsoDate(meta.timelineTargetDate || project.initialTargetDate || project.targetPenyelesaian);
  const aDate = normalizeIsoDate(meta.timelineActualDate || project.actualCloseDate || project.targetPenyelesaian);
  const idx: 0 | 1 =
    meta.timelineIndex === 0 || meta.timelineIndex === 1
      ? meta.timelineIndex
      : compareIsoDateOnTime(aDate, tDate);
  return {
    stages: tDate || aDate
      ? [
          {
            stageName: 'Surat Informasi',
            targetDate: tDate,
            actualDate: aDate,
            index: idx,
            note: '',
          },
        ]
      : [],
    projectIndex: idx,
  };
}

/**
 * Selects closed NPL Sr. Staff projects (Main + Additional) for a given PIC and year up to `upToMonth`.
 */
export function selectNplStaffClosedProjects(
  projects: Project[],
  picKey: string,
  year: string,
  upToMonth = 12,
  manualKPIs?: Record<string, EmployeeSupportData>
): NplClosedProjectRow[] {
  const normPic = picKey.trim().toUpperCase();
  if (!normPic) return [];

  // Collect per-project overrides from nplStaff monthly support data
  const overridesByProjectId: Record<string, NplProjectEvaluation> = {};
  if (manualKPIs) {
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      const ov = mData?.nplStaff?.projectOverrides;
      if (ov) {
        Object.entries(ov).forEach(([pid, val]) => {
          overridesByProjectId[pid] = { ...(overridesByProjectId[pid] || {}), ...val };
        });
      }
    });
  }

  const rows: NplClosedProjectRow[] = [];
  let autoSeq = 1;

  projects.forEach((p) => {
    if (p.section && p.section !== 'NPL' && p.section !== 'All') return;
    const pics = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
    if (!pics.includes(normPic)) return;
    if (Array.isArray(p.ippExcludedPics) && p.ippExcludedPics.map((x) => x.toUpperCase()).includes(normPic)) {
      return;
    }

    const effStatus = getEffectiveProjectStatus(p);
    if (effStatus !== 'Completed' && effStatus !== 'Hold/Cancel') return;

    const override = overridesByProjectId[p.id];
    const meta: NplProjectEvaluation = { ...(p.nplMeta || {}), ...(override || {}) };

    // Resolve reporting month & year
    let mIdx = -1;
    let pYear = '';
    if (p.ippMonth && /^\d{4}-\d{2}$/.test(p.ippMonth)) {
      pYear = p.ippMonth.slice(0, 4);
      mIdx = Number(p.ippMonth.slice(5, 7)) - 1;
    } else {
      const dateStr =
        normalizeIsoDate(meta.timelineActualDate) ||
        normalizeIsoDate(p.actualCloseDate) ||
        normalizeIsoDate(resolveProjectKpiDate(p)) ||
        normalizeIsoDate(p.targetPenyelesaian);
      if (dateStr) {
        pYear = dateStr.slice(0, 4);
        mIdx = Number(dateStr.slice(5, 7)) - 1;
      }
    }

    if (year && year !== 'All' && pYear && pYear !== year) return;
    if (mIdx < 0 || mIdx > 11 || mIdx + 1 > upToMonth) return;

    const targetDate = normalizeIsoDate(
      meta.timelineTargetDate || p.initialTargetDate || p.targetPenyelesaian
    );
    const actualDate = normalizeIsoDate(
      meta.timelineActualDate || p.actualCloseDate || resolveProjectKpiDate(p) || p.targetPenyelesaian
    );
    const timelineIndex: 0 | 1 =
      meta.timelineIndex === 0 || meta.timelineIndex === 1
        ? meta.timelineIndex
        : targetDate && actualDate
          ? compareIsoDateOnTime(actualDate, targetDate)
          : p.delayDays > 0
            ? 0
            : 1;

    const projectType: 'Main Project' | 'Additional Project' =
      meta.projectType ||
      (p.sheetGroup === 'MAIN'
        ? 'Main Project'
        : p.sheetGroup === 'ADDITIONAL'
          ? 'Additional Project'
          : /\(main project\)|main project/i.test(`${p.namaProject} ${meta.timelineNote || ''}`)
            ? 'Main Project'
            : 'Additional Project');

    const { stages, projectIndex } = evaluateNplComplianceStages(p, override);

    rows.push({
      seqNo: meta.ippSeqNo || autoSeq++,
      project: p,
      monthIndex: mIdx,
      monthKey: MONTHS[mIdx],
      monthLabelId: NPL_MONTHS_ID[mIdx],
      projectType,
      targetDate,
      actualDate,
      timelineIndex,
      timelineNote: meta.timelineNote || '',
      complianceCode: meta.complianceCode || '',
      complianceNote: meta.complianceNote || '',
      complianceStages: stages,
      complianceIndex: projectIndex,
      evalMeta: meta,
    });
  });

  rows.sort((a, b) => {
    if (a.monthIndex !== b.monthIndex) return a.monthIndex - b.monthIndex;
    if (a.seqNo !== b.seqNo) return a.seqNo - b.seqNo;
    return a.project.namaProject.localeCompare(b.project.namaProject);
  });

  // Assign deterministic sequential numbers & SC codes if missing
  return rows.map((r, idx) => ({
    ...r,
    seqNo: idx + 1,
    complianceCode: r.complianceCode || `SC${String(idx + 1).padStart(2, '0')}`,
  }));
}

export function evaluateSensoryEntryIndices(entry: NplSensoryTestEntry): [0 | 1, 0 | 1] {
  const methodIdx: 0 | 1 =
    entry.methodIndex === 0 || entry.methodIndex === 1
      ? entry.methodIndex
      : entry.methodActual.trim() && entry.methodActual.trim() !== '-'
        ? 1
        : 0;
  const attrIdx: 0 | 1 =
    entry.attributeIndex === 0 || entry.attributeIndex === 1
      ? entry.attributeIndex
      : entry.attributeActual.trim() && entry.attributeActual.trim() !== '-'
        ? 1
        : 0;
  return [methodIdx, attrIdx];
}

export function collectNplLaunchEntries(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string
): NplLaunchEntry[] {
  const result: NplLaunchEntry[] = [];
  const seenIds = new Set<string>();
  MONTHS.forEach((m) => {
    const mSup = getMonthSupportData(manualKPIs, picKey, year, m);
    const items = mSup?.nplStaff?.launchEntries || [];
    items.forEach((item) => {
      if (!item.menuName.trim()) return;
      const key = item.id || `${item.menuName}__${item.launchDate}`;
      if (seenIds.has(key)) return;
      seenIds.add(key);
      result.push(item);
    });
  });
  return result;
}

export function collectNplCostTrialForms(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string
): NplCostTrialForm[] {
  const result: NplCostTrialForm[] = [];
  const seenIds = new Set<string>();
  MONTHS.forEach((m) => {
    const mSup = getMonthSupportData(manualKPIs, picKey, year, m);
    const forms = mSup?.nplStaff?.costTrialForms || [];
    forms.forEach((form) => {
      if (!form.projectName.trim() && (!form.rows || form.rows.length === 0)) return;
      const key = form.id || `${form.formType}__${form.projectName}`;
      if (seenIds.has(key)) return;
      seenIds.add(key);
      result.push(form);
    });
  });
  return result;
}

export function computeCostTrialFormTotal(form: NplCostTrialForm): number {
  return (form.rows || []).reduce((sum, row) => {
    const val = typeof row.cost === 'number' && Number.isFinite(row.cost) ? row.cost : 0;
    return sum + val;
  }, 0);
}

function makeMetricCell(
  monthlyPct: number | null,
  ytdPct: number | null,
  weightPct: number,
  categoryWeight: number,
  targetPct = 100,
  isBlankSlot = false
): NplMetricCell {
  if (ytdPct === null) {
    return {
      monthlyPct,
      ytdPct: null,
      achPct: null,
      value: null,
      weightPct,
      isBlankSlot,
    };
  }
  const achRatio = targetPct > 0 ? Math.min(1, Math.max(0, ytdPct / targetPct)) : 0;
  const achPct = achRatio * 100;
  const value = achRatio * weightPct * categoryWeight;
  return {
    monthlyPct,
    ytdPct,
    achPct,
    value,
    weightPct,
    isBlankSlot,
  };
}

/**
 * Pure deterministic NPL Sr. Staff KPI calculation engine (11 Goals 80% + 5 Behavior 20%,
 * continuous Jan–Des YTD without July reset).
 *
 * Key NPL rules implemented with 100% parity to Esa & Jafar IPP 2026 specs:
 * - BR1a (Timeline Accuracy, 20%): monthly avg of closed project indices -> YTD = avg of monthly averages Jan..M.
 * - BR1b (Recommendation, 10%): count >= 1/month -> index 1 else 0 -> YTD = avg of monthly indices Jan..M.
 * - BR1c (Closed Project, 10%): count >= 1/month -> index 1 else 0 -> YTD = avg of monthly indices Jan..M.
 * - BR2a (Productivity Level, 10%): MAX(docs 2b, closed 2c) / workingDays >= 5% -> index 1 else 0 -> YTD avg.
 * - BR2b (Kaizen, 5%): target 1/month; blank slot (e.g. Dec) stays null and excluded from Total.
 * - BR2c (SLA Completed, 5%): target 1/month; blank slot (e.g. Dec) stays null and excluded from Total.
 * - BR3a (Sensory Analysis Quality, 5%): 2 sub-rows per test (Metode & Atribut Mutu); active month without test = 0%;
 *        blank slot (e.g. Dec) stays null and excluded from Total.
 * - BR3b (Accuracy of Report, 5%): per doc revisions <= 2 -> 1 else 0; monthly avg -> YTD = avg of monthly averages.
 * - BP1a (System Compliance, 15%): per project avg across active stages of 11 NPL stages ->
 *        YTD = avg across ALL PROJECTS from Jan through month M (NOT avg of monthly averages!).
 * - BP1b (Number of Complain, 5%): target 0 complain/month (<= 0 -> 1 else 0); default 0 in active months.
 * - BP1c (Documentation & Filling, 10%): bi-monthly audit (Jan-Feb .. Nov-Des); YTD = avg of period scores up to period.
 */
export function buildNplStaffMonthlyKPI(
  projects: Project[],
  picKey: string,
  manualKPIs: Record<string, EmployeeSupportData>,
  year: string,
  monthsList: string[] = MONTHS
): Record<string, NplStaffMonthlyKPI> {
  const normPic = picKey.trim().toUpperCase();
  const closedRows = selectNplStaffClosedProjects(projects, normPic, year, 12, manualKPIs);

  const byMonth: NplClosedProjectRow[][] = Array.from({ length: 12 }, () => []);
  closedRows.forEach((row) => {
    byMonth[row.monthIndex].push(row);
  });

  const monthSupports: (MonthData | undefined)[] = MONTHS.map((m) =>
    getMonthSupportData(manualKPIs, normPic, year, m)
  );

  // Collect bi-monthly audit entries across all months
  const auditsByPeriod: Record<NplAuditPeriodKey, NplDocAuditEntry[]> = {
    'Jan-Feb': [],
    'Mar-Apr': [],
    'Mei-Jun': [],
    'Jul-Ags': [],
    'Sep-Okt': [],
    'Nov-Des': [],
  };
  MONTHS.forEach((_, mIdx) => {
    const entries = monthSupports[mIdx]?.nplStaff?.docAudits || [];
    entries.forEach((e) => {
      if (auditsByPeriod[e.period]) {
        auditsByPeriod[e.period].push(e);
      }
    });
  });

  // Determine active months (months with any project or NPL support data)
  const monthIsActive: boolean[] = Array(12).fill(false);
  let lastActiveMonthIdx = -1;
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mSup = monthSupports[mIdx];
    const npl = mSup?.nplStaff;
    const hasData =
      byMonth[mIdx].length > 0 ||
      (npl?.recommendations && npl.recommendations.length > 0) ||
      (typeof npl?.workingDays === 'number' && npl.workingDays > 0) ||
      (mSup?.kaizenEntries && mSup.kaizenEntries.some((k) => k.desc.trim().length > 0)) ||
      typeof npl?.kaizenActualOverride === 'number' ||
      Boolean(npl?.kaizenBlankSlot) ||
      (mSup?.slaEntries && mSup.slaEntries.some((s) => s.desc.trim().length > 0)) ||
      Boolean(npl?.slaBlankSlot) ||
      (npl?.sensoryTests && npl.sensoryTests.length > 0) ||
      Boolean(npl?.sensoryBlankSlot) ||
      (npl?.reportDocs && npl.reportDocs.length > 0) ||
      typeof npl?.complainCount === 'number' ||
      (npl?.docAudits && npl.docAudits.length > 0) ||
      (mSup?.docScore || 0) > 0;
    if (hasData) {
      monthIsActive[mIdx] = true;
      lastActiveMonthIdx = mIdx;
    }
  }

  // Monthly raw arrays (0..100 or null)
  const mBR1a: (number | null)[] = [];
  const mBR1b: (number | null)[] = [];
  const mBR1c: (number | null)[] = [];
  const mBR2a: (number | null)[] = [];
  const mBR2b: (number | null)[] = [];
  const mBR2c: (number | null)[] = [];
  const mBR3a: (number | null)[] = [];
  const mBR3b: (number | null)[] = [];
  const mBP1aMonthly: (number | null)[] = [];
  const mBP1aYtd: (number | null)[] = [];
  const mBP1b: (number | null)[] = [];

  const blankBR2b = Array(12).fill(false);
  const blankBR2c = Array(12).fill(false);
  const blankBR3a = Array(12).fill(false);

  const prodRatioByMonth: (number | null)[] = [];
  const workingDaysByMonth: (number | null)[] = [];
  const recCountByMonth: number[] = [];
  const kaizenCountByMonth: number[] = [];
  const slaCountByMonth: number[] = [];
  const sensoryCountByMonth: number[] = [];
  const reportDocCountByMonth: number[] = [];
  const complainCountByMonth: (number | null)[] = [];

  // Running project pool for BP1a (all-projects YTD average!)
  const cumulativeProjectComplianceIndices: number[] = [];

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mRows = byMonth[mIdx];
    const mSup = monthSupports[mIdx];
    const npl = mSup?.nplStaff;
    const isActive = monthIsActive[mIdx] || mIdx <= lastActiveMonthIdx;

    // 2a. Timeline Accuracy (BR1a)
    if (mRows.length > 0) {
      const sum = mRows.reduce((acc, r) => acc + r.timelineIndex, 0);
      mBR1a.push((sum / mRows.length) * 100);
    } else if (isActive) {
      mBR1a.push(0);
    } else {
      mBR1a.push(null);
    }

    // 2b. Recommendation (BR1b)
    const recs: NplRecommendationEntry[] = (npl?.recommendations || []).filter(
      (r) => r.indicator.trim().length > 0
    );
    recCountByMonth.push(recs.length);
    if (recs.length > 0) {
      mBR1b.push(100);
    } else if (isActive) {
      mBR1b.push(0);
    } else {
      mBR1b.push(null);
    }

    // 2c. Closed Project (BR1c)
    if (mRows.length > 0) {
      mBR1c.push(100);
    } else if (isActive) {
      mBR1c.push(0);
    } else {
      mBR1c.push(null);
    }

    // 3a. Productivity Level (BR2a): MAX(outputDocs, closedProjects) / workingDays >= 5%
    const wDays =
      typeof npl?.workingDays === 'number' && npl.workingDays > 0
        ? npl.workingDays
        : isActive
          ? NPL_DEFAULT_WORKING_DAYS
          : null;
    workingDaysByMonth.push(wDays);
    if (wDays !== null && wDays > 0 && isActive) {
      const maxOut = Math.max(recs.length, mRows.length);
      const ratio = maxOut / wDays;
      prodRatioByMonth.push(ratio * 100);
      mBR2a.push(ratio >= NPL_PRODUCTIVITY_TARGET_RATIO - 1e-9 ? 100 : 0);
    } else {
      prodRatioByMonth.push(null);
      mBR2a.push(null);
    }

    // 3b. Improvement Level / Kaizen (BR2b)
    const validKaizens = (mSup?.kaizenEntries || []).filter(
      (k) => k.desc.trim().length > 0 && !/^\[input kaizen/i.test(k.desc.trim())
    );
    const hasExplicitKaizenOverride =
      typeof npl?.kaizenActualOverride === 'number' && Number.isFinite(npl.kaizenActualOverride);
    const isKaizenBlank =
      Boolean(npl?.kaizenBlankSlot) && validKaizens.length === 0 && !hasExplicitKaizenOverride;
    blankBR2b[mIdx] = isKaizenBlank;

    if (isKaizenBlank) {
      kaizenCountByMonth.push(0);
      mBR2b.push(null);
    } else if (hasExplicitKaizenOverride) {
      const cnt = Math.max(0, npl!.kaizenActualOverride!);
      kaizenCountByMonth.push(cnt);
      mBR2b.push(cnt >= 1 ? 100 : 0);
    } else if (validKaizens.length > 0) {
      kaizenCountByMonth.push(validKaizens.length);
      mBR2b.push(100);
    } else if (isActive) {
      kaizenCountByMonth.push(0);
      mBR2b.push(0);
    } else {
      kaizenCountByMonth.push(0);
      mBR2b.push(null);
    }

    // 3c. SLA Completed (BR2c)
    const validSlas = (mSup?.slaEntries || []).filter(
      (s) => s.desc.trim().length > 0 && !/^\[input aktivitas sla/i.test(s.desc.trim())
    );
    const isSlaBlank = Boolean(npl?.slaBlankSlot) && validSlas.length === 0;
    blankBR2c[mIdx] = isSlaBlank;
    slaCountByMonth.push(validSlas.length);

    if (isSlaBlank) {
      mBR2c.push(null);
    } else if (validSlas.length > 0) {
      mBR2c.push(100);
    } else if (isActive) {
      mBR2c.push(0);
    } else {
      mBR2c.push(null);
    }

    // 4a. Sensory Analysis Quality (BR3a)
    const sensoryTests = (npl?.sensoryTests || []).filter(
      (st) => !/^\[input uji sensori/i.test((st.testName || '').trim())
    );
    const filledSensoryTests = sensoryTests.filter(
      (st) =>
        st.testName.trim().length > 0 ||
        st.methodActual.trim().length > 0 ||
        st.attributeActual.trim().length > 0
    );
    const isSensoryBlank = Boolean(npl?.sensoryBlankSlot) && filledSensoryTests.length === 0;
    blankBR3a[mIdx] = isSensoryBlank;
    sensoryCountByMonth.push(filledSensoryTests.length);

    if (isSensoryBlank) {
      mBR3a.push(null);
    } else if (sensoryTests.length > 0) {
      const subIndices: number[] = [];
      sensoryTests.forEach((st) => {
        const [mi, ai] = evaluateSensoryEntryIndices(st);
        subIndices.push(mi, ai);
      });
      const avg = subIndices.reduce((a, b) => a + b, 0) / subIndices.length;
      mBR3a.push(avg * 100);
    } else if (isActive) {
      // Active month with no sensory test scores 0% in NPL!
      mBR3a.push(0);
    } else {
      mBR3a.push(null);
    }

    // 4b. Accuracy of Report (BR3b)
    const repDocs: NplReportAccuracyEntry[] = (npl?.reportDocs || []).filter(
      (d) => d.documentName.trim().length > 0
    );
    reportDocCountByMonth.push(repDocs.length);
    if (repDocs.length > 0) {
      const sumIdx = repDocs.reduce((acc, doc) => {
        const maxRev =
          typeof doc.maxRevisions === 'number' && Number.isFinite(doc.maxRevisions)
            ? doc.maxRevisions
            : NPL_MAX_REPORT_REVISIONS;
        return acc + (doc.revisions <= maxRev ? 1 : 0);
      }, 0);
      mBR3b.push((sumIdx / repDocs.length) * 100);
    } else if (isActive && mRows.length > 0) {
      // Fallback: check project.reportDocuments or project.documentRevisions if manual reportDocs empty
      const fallbackIndices: number[] = [];
      mRows.forEach((r) => {
        if (r.project.reportDocuments && r.project.reportDocuments.length > 0) {
          r.project.reportDocuments.forEach((rd) => {
            fallbackIndices.push(rd.revisions <= NPL_MAX_REPORT_REVISIONS ? 1 : 0);
          });
        } else if (typeof r.project.documentRevisions === 'number') {
          fallbackIndices.push(r.project.documentRevisions <= NPL_MAX_REPORT_REVISIONS ? 1 : 0);
        }
      });
      if (fallbackIndices.length > 0) {
        mBR3b.push((fallbackIndices.reduce((a, b) => a + b, 0) / fallbackIndices.length) * 100);
      } else {
        mBR3b.push(null);
      }
    } else {
      mBR3b.push(null);
    }

    // 5a. System Compliance (BP1a) — ALL-PROJECTS YTD!
    if (mRows.length > 0) {
      const mIndices = mRows.map((r) => r.complianceIndex);
      const monthlyAvg = mIndices.reduce((a, b) => a + b, 0) / mIndices.length;
      mBP1aMonthly.push(monthlyAvg * 100);
      cumulativeProjectComplianceIndices.push(...mIndices);
      const ytdAvg =
        cumulativeProjectComplianceIndices.reduce((a, b) => a + b, 0) /
        cumulativeProjectComplianceIndices.length;
      mBP1aYtd.push(ytdAvg * 100);
    } else if (isActive && cumulativeProjectComplianceIndices.length > 0) {
      mBP1aMonthly.push(null);
      const ytdAvg =
        cumulativeProjectComplianceIndices.reduce((a, b) => a + b, 0) /
        cumulativeProjectComplianceIndices.length;
      mBP1aYtd.push(ytdAvg * 100);
    } else {
      mBP1aMonthly.push(null);
      mBP1aYtd.push(null);
    }

    // 5b. Number of Complain (BP1b)
    if (npl?.complainCount === null) {
      complainCountByMonth.push(null);
      mBP1b.push(null);
    } else if (typeof npl?.complainCount === 'number' && Number.isFinite(npl.complainCount)) {
      const cnt = Math.max(0, npl.complainCount);
      complainCountByMonth.push(cnt);
      mBP1b.push(cnt <= 0 ? 100 : 0);
    } else if (isActive) {
      // Default 0 ("No Complain") for active months
      complainCountByMonth.push(0);
      mBP1b.push(100);
    } else {
      complainCountByMonth.push(null);
      mBP1b.push(null);
    }
  }

  // 5c. Bi-monthly Documentation & Filling (BP1c)
  const periodScores: Record<NplAuditPeriodKey, number | null> = {
    'Jan-Feb': null,
    'Mar-Apr': null,
    'Mei-Jun': null,
    'Jul-Ags': null,
    'Sep-Okt': null,
    'Nov-Des': null,
  };
  const periodCum: Record<NplAuditPeriodKey, number | null> = {
    'Jan-Feb': null,
    'Mar-Apr': null,
    'Mei-Jun': null,
    'Jul-Ags': null,
    'Sep-Okt': null,
    'Nov-Des': null,
  };

  const runningPeriodScores: number[] = [];
  NPL_AUDIT_PERIODS.forEach((pDef) => {
    const entries = auditsByPeriod[pDef.key].filter(
      (e) => e.actualPct !== null && Number.isFinite(e.actualPct)
    );
    let score: number | null = null;
    if (entries.length > 0) {
      const avgRatio =
        entries.reduce((sum, e) => {
          const target = e.targetPct > 0 ? e.targetPct : 100;
          return sum + Math.min(1, Math.max(0, (e.actualPct as number) / target));
        }, 0) / entries.length;
      score = avgRatio * 100;
    } else {
      // Fallback to docScore if entered in either month of the pair
      const fallbackScores = pDef.months
        .map((mi) => monthSupports[mi]?.docScore)
        .filter((v): v is number => typeof v === 'number' && v > 0);
      if (fallbackScores.length > 0) {
        score = fallbackScores.reduce((a, b) => a + b, 0) / fallbackScores.length;
      }
    }
    periodScores[pDef.key] = score;
    if (score !== null) {
      runningPeriodScores.push(score);
      periodCum[pDef.key] =
        runningPeriodScores.reduce((a, b) => a + b, 0) / runningPeriodScores.length;
    } else if (runningPeriodScores.length > 0) {
      // Only carry forward if this period has active months
      const periodActive = pDef.months.some((mi) => monthIsActive[mi]);
      periodCum[pDef.key] = periodActive
        ? runningPeriodScores.reduce((a, b) => a + b, 0) / runningPeriodScores.length
        : null;
    }
  });

  // Assemble cumulative YTD monthly KPI records
  const result: Record<string, NplStaffMonthlyKPI> = {};

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const monthKey = MONTHS[mIdx];

    const cumMonthlyAvgIfPresent = (arr: (number | null)[]): number | null => {
      if (arr[mIdx] === null) return null;
      const vals: number[] = [];
      for (let i = 0; i <= mIdx; i++) {
        if (arr[i] !== null) vals.push(arr[i] as number);
      }
      if (vals.length === 0) return null;
      return vals.reduce((a, b) => a + b, 0) / vals.length;
    };

    const auditPeriod = getAuditPeriodForMonth(mIdx);

    const timelineAccuracy = makeMetricCell(
      mBR1a[mIdx],
      cumMonthlyAvgIfPresent(mBR1a),
      20,
      0.8
    );
    const recommendation = makeMetricCell(
      mBR1b[mIdx],
      cumMonthlyAvgIfPresent(mBR1b),
      10,
      0.8
    );
    const closedProject = makeMetricCell(
      mBR1c[mIdx],
      cumMonthlyAvgIfPresent(mBR1c),
      10,
      0.8
    );
    const productivity = makeMetricCell(
      mBR2a[mIdx],
      cumMonthlyAvgIfPresent(mBR2a),
      10,
      0.8
    );
    const kaizen = makeMetricCell(
      mBR2b[mIdx],
      blankBR2b[mIdx] ? null : cumMonthlyAvgIfPresent(mBR2b),
      5,
      0.8,
      100,
      blankBR2b[mIdx]
    );
    const sla = makeMetricCell(
      mBR2c[mIdx],
      blankBR2c[mIdx] ? null : cumMonthlyAvgIfPresent(mBR2c),
      5,
      0.8,
      100,
      blankBR2c[mIdx]
    );
    const sensoryQuality = makeMetricCell(
      mBR3a[mIdx],
      blankBR3a[mIdx] ? null : cumMonthlyAvgIfPresent(mBR3a),
      5,
      0.8,
      100,
      blankBR3a[mIdx]
    );
    const reportAccuracy = makeMetricCell(
      mBR3b[mIdx],
      cumMonthlyAvgIfPresent(mBR3b),
      5,
      0.8
    );
    const systemCompliance = makeMetricCell(
      mBP1aMonthly[mIdx],
      mBP1aYtd[mIdx],
      15,
      0.8
    );
    const complain = makeMetricCell(
      mBP1b[mIdx],
      cumMonthlyAvgIfPresent(mBP1b),
      5,
      0.8
    );
    const documentation = makeMetricCell(
      periodScores[auditPeriod],
      monthIsActive[mIdx] || mIdx <= lastActiveMonthIdx ? periodCum[auditPeriod] : null,
      10,
      0.8
    );

    // Behavior Review (20% total, 5 criteria x 20% = 4.00 max each)
    const beh: BehaviorScores | undefined = monthSupports[mIdx]?.behavior;
    const makeBeh = (val?: number): NplMetricCell => {
      if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) {
        return makeMetricCell(null, null, 20, 0.2, 100);
      }
      return makeMetricCell(val, val, 20, 0.2, 100);
    };
    const resp = makeBeh(beh?.resp);
    const pos = makeBeh(beh?.pos);
    const exc = makeBeh(beh?.exc);
    const compas = makeBeh(beh?.compas);
    const team = makeBeh(beh?.team);

    const goalsTotal = [
      timelineAccuracy,
      recommendation,
      closedProject,
      productivity,
      kaizen,
      sla,
      sensoryQuality,
      reportAccuracy,
      systemCompliance,
      complain,
      documentation,
    ].reduce((sum, c) => sum + (c.value ?? 0), 0);

    const behaviorTotal = [resp, pos, exc, compas, team].reduce(
      (sum, c) => sum + (c.value ?? 0),
      0
    );

    result[monthKey] = {
      month: monthKey,
      monthIndex: mIdx,
      monthLabelId: NPL_MONTHS_ID[mIdx],
      closedCount: byMonth[mIdx].length,
      recommendationCount: recCountByMonth[mIdx],
      workingDays: workingDaysByMonth[mIdx],
      productivityRatioPct: prodRatioByMonth[mIdx],
      kaizenCount: kaizenCountByMonth[mIdx],
      slaCount: slaCountByMonth[mIdx],
      sensoryTestCount: sensoryCountByMonth[mIdx],
      reportDocCount: reportDocCountByMonth[mIdx],
      complainCount: complainCountByMonth[mIdx],
      auditPeriod,
      timelineAccuracy,
      recommendation,
      closedProject,
      productivity,
      kaizen,
      sla,
      sensoryQuality,
      reportAccuracy,
      systemCompliance,
      complain,
      documentation,
      resp,
      pos,
      exc,
      compas,
      team,
      goalsTotal,
      behaviorTotal,
      totalScore: goalsTotal + behaviorTotal,
    };
  }

  const filtered: Record<string, NplStaffMonthlyKPI> = {};
  monthsList.forEach((m) => {
    if (result[m]) filtered[m] = result[m];
  });
  return filtered;
}
