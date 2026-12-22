import {
  BehaviorScores,
  EmployeeSupportData,
  MonthData,
  Project,
  RtlAuditQuarterEntry,
  RtlProjectEvaluation,
  RtlReportDocRecord,
  RtlSlaActivityEntry,
  RtlSopStageRecord,
  UserAccount,
} from './types';
import {
  MONTHS,
  extractPICs,
  extractYearFromDate,
  getMonthSupportData,
  isProjectIncludedInPicKPI,
  resolveProjectKpiDate,
} from './utils';

export const RTL_MONTHS_ID = [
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

export const RTL_SOP_STAGES = [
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

export const RTL_REPORT_DOC_TYPES = [
  'LHP',
  'Surat Informasi',
  'Kode Item',
  'Laporan Hasil Production Trial',
  'Laporan Hasil Panel Test',
  'Rancangan Mutu',
] as const;

/** Maps each of the 11 RTL SOP stages to its corresponding SLA_STEPS index (0..13) when falling back to Hub projects */
const RTL_SOP_TO_SLA_INDEX: Record<number, number> = {
  0: 0,  // Product Knowledge -> Brief PRF & Timeline Planning
  1: 3,  // Trial Intermediate Produk (Lab Scale)
  2: 4,  // Benchtop Produksi
  3: 5,  // Production Trial
  4: 6,  // Evaluasi Produk (Hasil Panel)
  5: 7,  // Benchtop Store
  6: 8,  // Update Komposisi
  7: 9,  // Surat Informasi
  8: 10, // Pengajuan Kode Barang
  9: 11, // Rancangan Mutu Produksi
  10: 12, // Rancangan Mutu Store
};

export type RtlStaffGoalKey =
  | 'formQuality'
  | 'formRep'
  | 'sensoryQuality'
  | 'sensoryRep'
  | 'productivity'
  | 'improvement'
  | 'sla'
  | 'sistemCompliance'
  | 'timelineAccuracy'
  | 'reportAccuracy'
  | 'documentation';

export type RtlBehaviorKey = 'resp' | 'pos' | 'exc' | 'compas' | 'team';
export type RtlStaffMetricKey = RtlStaffGoalKey | RtlBehaviorKey;

export interface RtlStaffIndicatorSpec {
  key: RtlStaffGoalKey;
  code: string;
  group: 'formulation-sensory' | 'productivity-imp' | 'maintaining-std';
  subGroup?: 'basic-principle';
  label: string;
  weightPct: number;
  maxPoints: number;
  targetPct: number;
  scorecardRow: number;
}

export const RTL_STAFF_INDICATOR_SPECS: RtlStaffIndicatorSpec[] = [
  {
    key: 'formQuality',
    code: '1A',
    group: 'formulation-sensory',
    label: 'a. Formulation Quality (acceptance level)',
    weightPct: 10,
    maxPoints: 8.0,
    targetPct: 100,
    scorecardRow: 13,
  },
  {
    key: 'formRep',
    code: '1B',
    group: 'formulation-sensory',
    label: 'b. Repetition of Formulation',
    weightPct: 10,
    maxPoints: 8.0,
    targetPct: 100,
    scorecardRow: 14,
  },
  {
    key: 'sensoryQuality',
    code: '1C',
    group: 'formulation-sensory',
    label: 'c. Sensory Analysis Quality',
    weightPct: 5,
    maxPoints: 4.0,
    targetPct: 100,
    scorecardRow: 15,
  },
  {
    key: 'sensoryRep',
    code: '1D',
    group: 'formulation-sensory',
    label: 'd. Repetition of Sensory Analysis',
    weightPct: 5,
    maxPoints: 4.0,
    targetPct: 100,
    scorecardRow: 16,
  },
  {
    key: 'productivity',
    code: '2A',
    group: 'productivity-imp',
    label: 'a. Productivity Level',
    weightPct: 17.5,
    maxPoints: 14.0,
    targetPct: 100,
    scorecardRow: 18,
  },
  {
    key: 'improvement',
    code: '2B',
    group: 'productivity-imp',
    label: 'b. Improvement Level (Kaizen)',
    weightPct: 7.5,
    maxPoints: 6.0,
    targetPct: 100,
    scorecardRow: 19,
  },
  {
    key: 'sla',
    code: '2C',
    group: 'productivity-imp',
    label: 'c. SLA',
    weightPct: 5,
    maxPoints: 4.0,
    targetPct: 100,
    scorecardRow: 20,
  },
  {
    key: 'sistemCompliance',
    code: '3A',
    group: 'maintaining-std',
    label: 'a. Sistem Compliance',
    weightPct: 17.5,
    maxPoints: 14.0,
    targetPct: 100,
    scorecardRow: 23,
  },
  {
    key: 'timelineAccuracy',
    code: '3B1',
    group: 'maintaining-std',
    subGroup: 'basic-principle',
    label: 'b1. Timeline Accuracy',
    weightPct: 8.75,
    maxPoints: 7.0,
    targetPct: 100,
    scorecardRow: 25,
  },
  {
    key: 'reportAccuracy',
    code: '3B2',
    group: 'maintaining-std',
    subGroup: 'basic-principle',
    label: 'b2. Report Accuracy',
    weightPct: 8.75,
    maxPoints: 7.0,
    targetPct: 100,
    scorecardRow: 26,
  },
  {
    key: 'documentation',
    code: '3C',
    group: 'maintaining-std',
    label: 'c. Documentation & Filing',
    weightPct: 5,
    maxPoints: 4.0,
    targetPct: 100,
    scorecardRow: 27,
  },
];

export interface RtlMetricCell {
  /** Monthly single-month average percentage (0..100) or null if blank/carry-forward */
  monthlyPct: number | null;
  /** Cumulative YTD Actual percentage (0..100) shown on Scorecard, or null if blank slot */
  actualPct: number | null;
  /** % Ach = MIN(100, actualPct / targetPct * 100), or null if blank slot */
  achPct: number | null;
  /** Scorecard weighted Value (points), or null if blank slot */
  value: number | null;
  /** True when month had 0 closed projects explicitly scored 0% (e.g. July) */
  isZeroClosedMonth?: boolean;
  /** True when value contains any unverified Default 100% entries */
  hasDefault100?: boolean;
}

export interface RtlStaffClosedProjectRow {
  seqNo: number;
  project: Project;
  monthIndex: number; // 0..11
  monthName: string;
  monthLabelId: string;
  targetAwal: string;
  targetPerubahan: string;
  targetAcuan: string;
  actualClosedDate: string;
  timelineNote: string;
  timelineIndex: 0 | 1;
  isExternalExemption: boolean;
  evalMeta: RtlProjectEvaluation;
}

export interface RtlStaffMonthlyKPI {
  month: string;
  monthIndex: number;
  monthLabelId: string;
  closedCount: number;
  isZeroClosedMonth: boolean;
  formQuality: RtlMetricCell;
  formRep: RtlMetricCell;
  sensoryQuality: RtlMetricCell;
  sensoryRep: RtlMetricCell;
  productivity: RtlMetricCell;
  improvement: RtlMetricCell;
  sla: RtlMetricCell;
  sistemCompliance: RtlMetricCell;
  timelineAccuracy: RtlMetricCell;
  reportAccuracy: RtlMetricCell;
  documentation: RtlMetricCell;
  resp: RtlMetricCell;
  pos: RtlMetricCell;
  exc: RtlMetricCell;
  compas: RtlMetricCell;
  team: RtlMetricCell;
  goalsTotal: number;
  behaviorTotal: number;
  totalScore: number;
}

/**
 * Automatically routes ALL PIC / Staff users in Section RTL to the 5-sheet RTL Sr. Staff IPP format.
 */
export function isRtlStaffUser(user?: UserAccount | null): boolean {
  if (!user) return false;
  return user.role === 'PIC / Staff' && user.section === 'RTL';
}

export function normalizeRtlIsoDate(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  return '';
}

export function getRtlTargetAcuan(project: Project, override?: RtlProjectEvaluation): {
  targetAwal: string;
  targetPerubahan: string;
  targetAcuan: string;
} {
  const meta = { ...(project.rtlMeta || {}), ...(override || {}) };
  const targetAwal = normalizeRtlIsoDate(project.initialTargetDate || project.targetPenyelesaian);
  const targetPerubahan = normalizeRtlIsoDate(
    meta.revisedTargetDate ||
      (project.initialTargetDate &&
      project.targetPenyelesaian &&
      project.initialTargetDate !== project.targetPenyelesaian
        ? project.targetPenyelesaian
        : '')
  );
  const targetAcuan = targetPerubahan || targetAwal;
  return { targetAwal, targetPerubahan, targetAcuan };
}

export function getRtlActualClosedDate(project: Project, override?: RtlProjectEvaluation): string {
  const meta = { ...(project.rtlMeta || {}), ...(override || {}) };
  if (meta.rtlStatus === 'ON GOING' && !normalizeRtlIsoDate(meta.actualClosedDate)) {
    return '';
  }
  const explicit = normalizeRtlIsoDate(meta.actualClosedDate);
  if (explicit) return explicit;
  if (project.status !== 'Completed') return '';
  return normalizeRtlIsoDate(resolveProjectKpiDate(project));
}

export function hasExternalTag(text?: string | null): boolean {
  return /\[eksternal\]/i.test(String(text || ''));
}

export function hasOverApprovedTag(text?: string | null): boolean {
  return /\[over\s+approved\]/i.test(String(text || ''));
}

export function isLikelyNonFormulationRtlProject(namaProject: string): boolean {
  const upper = String(namaProject || '').toUpperCase();
  return (
    /^IK\./i.test(upper.trim()) ||
    /\b(KEMASAN|TRAY|BOX|PLASTIK|SELONGSONG|SLEAVE|CARTON|KARTON|TAKE AWAY BAG|MACHINE|MESIN|WBS 800|LITERATUR|REHEATING|ABUSED TEST.*MACHINE)\b/.test(
      upper
    )
  );
}

/**
 * Evaluates 3B1 / 1A Timeline Accuracy index:
 * - Target Acuan = Target Perubahan if filled, else Target Awal
 * - Indeks = 1 if Tgl Closed <= Target Acuan OR justification/notes contains `[EKSTERNAL]`, else 0
 */
export function evaluateRtlTimelineIndex(
  project: Project,
  override?: RtlProjectEvaluation
): { index: 0 | 1; isExternal: boolean; note: string } {
  const meta = { ...(project.rtlMeta || {}), ...(override || {}) };
  const note = String(meta.timelineNote ?? project.notes ?? '').trim();
  const isExternal = hasExternalTag(note);
  if (meta.timelineIndex === 0 || meta.timelineIndex === 1) {
    return { index: meta.timelineIndex, isExternal, note };
  }
  if (isExternal) {
    return { index: 1, isExternal: true, note };
  }
  const { targetAcuan } = getRtlTargetAcuan(project, override);
  const actualClosed = getRtlActualClosedDate(project, override);
  if (!actualClosed || !targetAcuan) {
    return { index: project.delayDays > 0 ? 0 : 1, isExternal: false, note };
  }
  return {
    index: actualClosed <= targetAcuan ? 1 : 0,
    isExternal: false,
    note,
  };
}

/**
 * Evaluates 1A (Staff) / 1C (SH) Formulation Quality (Acceptance Level):
 * - Explicit index wins (handles May #23 IK row or imported index)
 * - '-' => N/A (null)
 * - Numeric standard & actual => actual >= standard ? 1 : 0
 * - Text 'Tersedia Hasil Analisa' => 1
 */
export function evaluateRtlFormQualityIndex(
  project: Project,
  override?: RtlProjectEvaluation
): { index: 0 | 1 | null; isDefault100: boolean } {
  const meta = { ...(project.rtlMeta || {}), ...(override || {}) };
  const isDefault100 = Boolean(
    meta.formQualityDefault100 || /default\s*100%/i.test(meta.formQualityNote || '')
  );
  if (meta.formQualityIndex === 0 || meta.formQualityIndex === 1) {
    return { index: meta.formQualityIndex, isDefault100 };
  }
  const std = String(meta.formQualityStandard ?? '').trim();
  const act = String(meta.formQualityActual ?? '').trim();
  if (std === '-' || act === '-') {
    return { index: null, isDefault100 };
  }
  if (std || act) {
    const stdNum = Number(std.replace('%', '').replace(',', '.'));
    const actNum = Number(act.replace('%', '').replace(',', '.'));
    if (std !== '' && act !== '' && Number.isFinite(stdNum) && Number.isFinite(actNum)) {
      return { index: actNum >= stdNum ? 1 : 0, isDefault100 };
    }
    if (act === '') return { index: null, isDefault100 };
    // Per Lampiran A (3a): non-numeric non-empty text actual scores 1 (IF(F<>"",1,0))
    return { index: 1, isDefault100 };
  }
  // Fallback for Hub projects without explicit rtlMeta
  if (isLikelyNonFormulationRtlProject(project.namaProject)) {
    return { index: null, isDefault100: false };
  }
  return { index: 1, isDefault100: true };
}

/** Evaluates 1B Repetition of Formulation (std <= 3) */
export function evaluateRtlFormRepIndex(
  project: Project,
  override?: RtlProjectEvaluation
): { index: 0 | 1 | null; isDefault100: boolean } {
  const meta = { ...(project.rtlMeta || {}), ...(override || {}) };
  const isDefault100 = Boolean(
    meta.formRepDefault100 || /default\s*100%/i.test(meta.formRepNote || '')
  );
  if (meta.formRepIndex === 0 || meta.formRepIndex === 1) {
    return { index: meta.formRepIndex, isDefault100 };
  }
  if (meta.formRepStandard === null || meta.formRepActual === null) {
    return { index: null, isDefault100 };
  }
  if (
    typeof meta.formRepStandard === 'number' &&
    typeof meta.formRepActual === 'number' &&
    Number.isFinite(meta.formRepStandard) &&
    Number.isFinite(meta.formRepActual)
  ) {
    return { index: meta.formRepActual <= meta.formRepStandard ? 1 : 0, isDefault100 };
  }
  if (isLikelyNonFormulationRtlProject(project.namaProject)) {
    return { index: null, isDefault100: false };
  }
  return { index: 1, isDefault100: true };
}

/** Evaluates 1C Sensory Analysis Quality (2 sub-rows per project: Metode Uji & Atribut Panel) */
export function evaluateRtlSensoryQualityIndices(
  project: Project,
  override?: RtlProjectEvaluation
): { indices: (0 | 1)[]; isDefault100: boolean } {
  const meta = { ...(project.rtlMeta || {}), ...(override || {}) };
  const isDefault100 = Boolean(
    meta.sensoryQualityDefault100 || /default\s*100%/i.test(meta.sensoryQualityNote || '')
  );
  const out: (0 | 1)[] = [];

  const evalSub = (
    explicitIdx: 0 | 1 | null | undefined,
    stdRaw: string | undefined,
    actRaw: string | undefined
  ): 0 | 1 | null => {
    if (explicitIdx === 0 || explicitIdx === 1) return explicitIdx;
    const std = String(stdRaw ?? '').trim();
    const act = String(actRaw ?? '').trim();
    if (std === '-' || act === '-') return null;
    if (!std && !act) return null;
    // Per Lampiran A (3c): index 1 if actual is filled and standard is not '-'
    if (std && act) {
      return 1;
    }
    return null;
  };

  const hasExplicitAny =
    meta.sensoryMethodIndex !== undefined ||
    meta.sensoryAttrIndex !== undefined ||
    meta.sensoryMethodStandard !== undefined ||
    meta.sensoryAttrStandard !== undefined;

  if (hasExplicitAny) {
    const mIdx = evalSub(
      meta.sensoryMethodIndex,
      meta.sensoryMethodStandard,
      meta.sensoryMethodActual
    );
    const aIdx = evalSub(meta.sensoryAttrIndex, meta.sensoryAttrStandard, meta.sensoryAttrActual);
    if (mIdx !== null) out.push(mIdx);
    if (aIdx !== null) out.push(aIdx);
    return { indices: out, isDefault100 };
  }

  if (isLikelyNonFormulationRtlProject(project.namaProject)) {
    return { indices: [], isDefault100: false };
  }
  return { indices: [1, 1], isDefault100: true };
}

/** Evaluates 1D Repetition of Sensory Analysis (std <= 1) */
export function evaluateRtlSensoryRepIndex(
  project: Project,
  override?: RtlProjectEvaluation
): { index: 0 | 1 | null; isDefault100: boolean } {
  const meta = { ...(project.rtlMeta || {}), ...(override || {}) };
  const isDefault100 = Boolean(
    meta.sensoryRepDefault100 || /default\s*100%/i.test(meta.sensoryRepNote || '')
  );
  if (meta.sensoryRepIndex === 0 || meta.sensoryRepIndex === 1) {
    return { index: meta.sensoryRepIndex, isDefault100 };
  }
  if (meta.sensoryRepStandard === null || meta.sensoryRepActual === null) {
    return { index: null, isDefault100 };
  }
  if (
    typeof meta.sensoryRepStandard === 'number' &&
    typeof meta.sensoryRepActual === 'number' &&
    Number.isFinite(meta.sensoryRepStandard) &&
    Number.isFinite(meta.sensoryRepActual)
  ) {
    return { index: meta.sensoryRepActual <= meta.sensoryRepStandard ? 1 : 0, isDefault100 };
  }
  if (isLikelyNonFormulationRtlProject(project.namaProject)) {
    return { index: null, isDefault100: false };
  }
  return { index: 1, isDefault100: true };
}

/** Builds the 11 normalized SOP stage records for a project */
export function getNormalizedRtlSopStages(
  project: Project,
  override?: RtlProjectEvaluation
): RtlSopStageRecord[] {
  const meta = { ...(project.rtlMeta || {}), ...(override || {}) };
  if (Array.isArray(meta.sopStages) && meta.sopStages.length > 0) {
    const byName = new Map<string, RtlSopStageRecord>();
    meta.sopStages.forEach((st) => {
      byName.set(st.stageName.trim().toLowerCase(), st);
    });
    return RTL_SOP_STAGES.map((stageName) => {
      const found = byName.get(stageName.toLowerCase());
      if (found) return found;
      return { stageName, targetDate: '', actualDate: '', index: null };
    });
  }

  // Fallback: map from Hub project targetDates / actualDates
  const actualMap = Array.isArray(project.actualDates)
    ? Object.fromEntries(project.actualDates.map((d, i) => [i, d]))
    : project.actualDates || {};
  const targetMap = project.targetDates || {};

  const mapped: RtlSopStageRecord[] = RTL_SOP_STAGES.map((stageName, idx) => {
    const slaIdx = RTL_SOP_TO_SLA_INDEX[idx];
    const isSkipped = Boolean(project.skippedSteps?.[slaIdx]);
    if (isSkipped) {
      return { stageName, targetDate: '', actualDate: '', index: null as 0 | 1 | null };
    }
    const targetDate = normalizeRtlIsoDate(targetMap[slaIdx]);
    const actualDate = normalizeRtlIsoDate(actualMap[slaIdx]);
    if (!targetDate && !actualDate) {
      return { stageName, targetDate: '', actualDate: '', index: null as 0 | 1 | null };
    }
    const idxVal: 0 | 1 =
      targetDate && actualDate ? (actualDate <= targetDate ? 1 : 0) : actualDate ? 1 : 0;
    return { stageName, targetDate, actualDate, index: idxVal };
  });

  // If Hub project is Completed without detailed step dates, provide default 3 core stages (Lab, Evaluasi, Surat Info)
  const hasAny = mapped.some((s) => s.index !== null);
  if (!hasAny && project.status === 'Completed') {
    const closed = getRtlActualClosedDate(project, override);
    const { targetAcuan } = getRtlTargetAcuan(project, override);
    const fallbackDate = closed || targetAcuan;
    if (fallbackDate) {
      [1, 4, 7].forEach((pos) => {
        mapped[pos] = {
          stageName: RTL_SOP_STAGES[pos],
          targetDate: fallbackDate,
          actualDate: fallbackDate,
          index: 1,
          note: 'Default 100%',
        };
      });
    }
  }
  return mapped;
}

/** Evaluates 3A Sistem Compliance stage indices */
export function evaluateRtlSopStageIndices(
  project: Project,
  override?: RtlProjectEvaluation
): { indices: (0 | 1)[]; isDefault100: boolean } {
  const stages = getNormalizedRtlSopStages(project, override);
  const indices: (0 | 1)[] = [];
  let isDefault100 = false;
  stages.forEach((st) => {
    if (/default\s*100%/i.test(st.note || '')) isDefault100 = true;
    if (st.index === 0 || st.index === 1) {
      indices.push(st.index);
      return;
    }
    const t = normalizeRtlIsoDate(st.targetDate);
    const a = normalizeRtlIsoDate(st.actualDate);
    if (t && a) {
      indices.push(a <= t ? 1 : 0);
    }
  });
  return { indices, isDefault100 };
}

/** Builds the 6 normalized Report Accuracy document records for a project */
export function getNormalizedRtlReportDocs(
  project: Project,
  override?: RtlProjectEvaluation
): RtlReportDocRecord[] {
  const meta = { ...(project.rtlMeta || {}), ...(override || {}) };
  if (Array.isArray(meta.reportDocs) && meta.reportDocs.length > 0) {
    const byType = new Map<string, RtlReportDocRecord>();
    meta.reportDocs.forEach((d) => {
      byType.set(d.docType.trim().toLowerCase(), d);
    });
    return RTL_REPORT_DOC_TYPES.map((docType) => {
      const found = byType.get(docType.toLowerCase());
      if (found) return found;
      return { docType, revisions: null, index: null };
    });
  }

  // Fallback: map from project.reportDocuments or project.documentRevisions
  const result: RtlReportDocRecord[] = RTL_REPORT_DOC_TYPES.map((docType) => ({
    docType,
    revisions: null,
    index: null,
  }));

  if (Array.isArray(project.reportDocuments) && project.reportDocuments.length > 0) {
    project.reportDocuments.forEach((doc) => {
      const lower = doc.name.trim().toLowerCase();
      let targetIdx = 0; // default LHP
      if (lower.includes('surat informasi')) targetIdx = 1;
      else if (lower.includes('kode item') || lower.includes('kode barang')) targetIdx = 2;
      else if (lower.includes('production trial')) targetIdx = 3;
      else if (lower.includes('panel')) targetIdx = 4;
      else if (lower.includes('rancangan mutu')) targetIdx = 5;
      const rev = Number.isFinite(doc.revisions) ? doc.revisions : 0;
      result[targetIdx] = {
        docType: RTL_REPORT_DOC_TYPES[targetIdx],
        revisions: rev,
        index: rev <= 2 ? 1 : 0,
      };
    });
    return result;
  }

  if (project.status === 'Completed') {
    const rev = typeof project.documentRevisions === 'number' ? project.documentRevisions : 0;
    result[0] = {
      docType: 'LHP',
      revisions: rev,
      index: rev <= 2 ? 1 : 0,
      isDefault100: project.documentRevisions === undefined,
      note: project.documentRevisions === undefined ? 'Default 100% (<2 revisi — Perlu verifikasi)' : '',
    };
  }
  return result;
}

/** Evaluates 3B2 / 3B Report Accuracy indices (revisions <= 2 => 1, >= 3 => 0) */
export function evaluateRtlReportDocIndices(
  project: Project,
  override?: RtlProjectEvaluation
): { indices: (0 | 1)[]; isDefault100: boolean } {
  const docs = getNormalizedRtlReportDocs(project, override);
  const indices: (0 | 1)[] = [];
  let isDefault100 = false;
  docs.forEach((doc) => {
    if (doc.isDefault100 || /default\s*100%/i.test(doc.note || '')) {
      isDefault100 = true;
    }
    if (doc.index === 0 || doc.index === 1) {
      indices.push(doc.index);
      return;
    }
    if (typeof doc.revisions === 'number' && Number.isFinite(doc.revisions)) {
      indices.push(doc.revisions <= 2 ? 1 : 0);
    }
  });
  return { indices, isDefault100 };
}

function resolveProjectMonthIndexForYear(
  project: Project,
  year: string,
  override?: RtlProjectEvaluation
): number | null {
  const meta = { ...(project.rtlMeta || {}), ...(override || {}) };
  if (meta.rtlStatus === 'ON GOING' && !normalizeRtlIsoDate(meta.actualClosedDate)) {
    return null;
  }
  if (project.ippMonth && /^\d{4}-\d{2}$/.test(project.ippMonth)) {
    const [y, m] = project.ippMonth.split('-');
    if (year !== 'All' && y !== year) return null;
    const idx = Number(m) - 1;
    return idx >= 0 && idx < 12 ? idx : null;
  }
  const closed = getRtlActualClosedDate(project, override);
  if (!closed) return null;
  const y = extractYearFromDate(closed);
  if (year !== 'All' && y !== year) return null;
  const idx = Number(closed.slice(5, 7)) - 1;
  return idx >= 0 && idx < 12 ? idx : null;
}

/**
 * Selects closed RTL projects assigned to `picKey` for `year` (up to `upToMonth`, 1..12),
 * sorted chronologically by month, sequence number (`ippSeqNo`), and actual closed date.
 */
export function selectRtlStaffClosedProjects(
  projects: Project[],
  picKey: string,
  year: string,
  upToMonth = 12,
  manualKPIs?: Record<string, EmployeeSupportData>
): RtlStaffClosedProjectRow[] {
  const cleanPic = picKey.trim().toUpperCase();
  const rows: RtlStaffClosedProjectRow[] = [];

  // Collect any per-project overrides stored in rtlStaff monthly data
  const overrideMap = new Map<string, RtlProjectEvaluation>();
  if (manualKPIs && year !== 'All') {
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, cleanPic, year, m);
      const ov = mData?.rtlStaff?.projectOverrides;
      if (ov) {
        Object.entries(ov).forEach(([projId, evalData]) => {
          overrideMap.set(projId, evalData);
        });
      }
    });
  }

  projects.forEach((p) => {
    if (p.section !== 'RTL') return;
    if (!isProjectIncludedInPicKPI(p, cleanPic)) return;
    const pics = extractPICs(p.pic);
    if (!pics.includes(cleanPic)) return;

    const override = overrideMap.get(p.id);
    const meta = { ...(p.rtlMeta || {}), ...(override || {}) };
    if (meta.rtlStatus === 'ON GOING' && !normalizeRtlIsoDate(meta.actualClosedDate)) return;
    if (p.status !== 'Completed' && meta.rtlStatus !== 'CLOSED') return;

    const mIdx = resolveProjectMonthIndexForYear(p, year, override);
    if (mIdx === null || mIdx + 1 > upToMonth) return;

    const { targetAwal, targetPerubahan, targetAcuan } = getRtlTargetAcuan(p, override);
    const actualClosedDate = getRtlActualClosedDate(p, override);
    const tl = evaluateRtlTimelineIndex(p, override);

    rows.push({
      seqNo: meta.ippSeqNo ?? 0,
      project: p,
      monthIndex: mIdx,
      monthName: MONTHS[mIdx],
      monthLabelId: RTL_MONTHS_ID[mIdx],
      targetAwal,
      targetPerubahan,
      targetAcuan,
      actualClosedDate,
      timelineNote: tl.note,
      timelineIndex: tl.index,
      isExternalExemption: tl.isExternal,
      evalMeta: meta,
    });
  });

  rows.sort((a, b) => {
    if (a.monthIndex !== b.monthIndex) return a.monthIndex - b.monthIndex;
    if (a.seqNo > 0 && b.seqNo > 0 && a.seqNo !== b.seqNo) return a.seqNo - b.seqNo;
    if (a.actualClosedDate !== b.actualClosedDate) {
      return a.actualClosedDate.localeCompare(b.actualClosedDate);
    }
    return a.project.namaProject.localeCompare(b.project.namaProject);
  });

  return rows.map((row, idx) => ({
    ...row,
    seqNo: row.seqNo > 0 ? row.seqNo : idx + 1,
  }));
}

function makeMetricCell(
  monthlyPct: number | null,
  actualPct: number | null,
  weightPct: number,
  categoryWeight: number,
  targetPct = 100,
  extra?: { isZeroClosedMonth?: boolean; hasDefault100?: boolean }
): RtlMetricCell {
  if (actualPct === null) {
    return {
      monthlyPct,
      actualPct: null,
      achPct: null,
      value: null,
      ...extra,
    };
  }
  const achPct = Math.min(100, Math.max(0, (actualPct / targetPct) * 100));
  const value = (achPct / 100) * (weightPct / 100) * categoryWeight * 100;
  return {
    monthlyPct,
    actualPct,
    achPct,
    value,
    ...extra,
  };
}

function averageNullable(nums: (number | null)[]): number | null {
  const valid = nums.filter((n): n is number => n !== null && Number.isFinite(n));
  if (valid.length === 0) return null;
  return valid.reduce((sum, n) => sum + n, 0) / valid.length;
}

function resolveAuditQuarterMap(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string
): Record<'Q1' | 'Q2' | 'Q3' | 'Q4', RtlAuditQuarterEntry | null> {
  const map: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', RtlAuditQuarterEntry | null> = {
    Q1: null,
    Q2: null,
    Q3: null,
    Q4: null,
  };
  if (year === 'All') return map;

  const quarterMonthMap: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', number[]> = {
    Q1: [0, 1, 2],
    Q2: [3, 4, 5],
    Q3: [6, 7, 8],
    Q4: [9, 10, 11],
  };

  (['Q1', 'Q2', 'Q3', 'Q4'] as const).forEach((q) => {
    for (const mIdx of quarterMonthMap[q]) {
      const mData = getMonthSupportData(manualKPIs, picKey, year, MONTHS[mIdx]);
      if (mData?.rtlStaff?.auditEntry && mData.rtlStaff.auditEntry.quarter === q) {
        map[q] = mData.rtlStaff.auditEntry;
        break;
      }
    }
    if (!map[q]) {
      // Fallback to docScore if user entered docScore in Support Data without rtlStaff.auditEntry
      for (const mIdx of quarterMonthMap[q]) {
        const mData = getMonthSupportData(manualKPIs, picKey, year, MONTHS[mIdx]);
        if (mData && typeof mData.docScore === 'number' && mData.docScore > 0) {
          map[q] = {
            quarter: q,
            auditedProject: `Audit Project - ${q}`,
            actual: mData.docScore >= 100 ? 1 : mData.docScore / 100,
          };
          break;
        }
      }
    }
  });

  return map;
}

/**
 * Computes the complete 12-month RTL Sr. Staff IPP Scorecard (Gerry Sandy Yudita specification):
 * - Continuous cumulative Jan–Des (no July semester reset)
 * - 11 Goals indicators (80%) + 5 Behavior Review indicators (20%)
 * - Months with 0 closed projects (e.g. July) explicitly score 0% in 1A–1D, 2A, 3A, 3B1, 3B2
 * - 2C SLA skips months with no requests (carry-forward) while leaving empty future slots blank
 */
export function buildRtlStaffMonthlyKPI(
  projects: Project[],
  picKey: string,
  manualKPIs: Record<string, EmployeeSupportData>,
  selectedYear: string,
  monthsList: string[] = MONTHS
): Record<string, RtlStaffMonthlyKPI> {
  const cleanPic = picKey.trim().toUpperCase();
  const closedRows = selectRtlStaffClosedProjects(projects, cleanPic, selectedYear, 12, manualKPIs);

  const byMonth: RtlStaffClosedProjectRow[][] = Array.from({ length: 12 }, () => []);
  closedRows.forEach((row) => {
    if (row.monthIndex >= 0 && row.monthIndex < 12) {
      byMonth[row.monthIndex].push(row);
    }
  });

  const lastClosedMonthIdx = closedRows.reduce((max, r) => Math.max(max, r.monthIndex), -1);

  const monthSupports: (MonthData | undefined)[] = Array.from({ length: 12 }, (_, mIdx) =>
    selectedYear !== 'All'
      ? getMonthSupportData(manualKPIs, cleanPic, selectedYear, MONTHS[mIdx])
      : undefined
  );

  const auditMap = resolveAuditQuarterMap(manualKPIs, cleanPic, selectedYear);

  // Per-month raw percentages (0..100 or null)
  const m1a: (number | null)[] = [];
  const m1b: (number | null)[] = [];
  const m1c: (number | null)[] = [];
  const m1d: (number | null)[] = [];
  const m2a: (number | null)[] = [];
  const m2b: (number | null)[] = [];
  const m2c: (number | null)[] = [];
  const m3a: (number | null)[] = [];
  const m3b1: (number | null)[] = [];
  const m3b2: (number | null)[] = [];

  const mHasDefault = {
    formQuality: Array(12).fill(false) as boolean[],
    formRep: Array(12).fill(false) as boolean[],
    sensoryQuality: Array(12).fill(false) as boolean[],
    sensoryRep: Array(12).fill(false) as boolean[],
    sistemCompliance: Array(12).fill(false) as boolean[],
    reportAccuracy: Array(12).fill(false) as boolean[],
  };
  const mZeroClosed = Array(12).fill(false) as boolean[];
  const mSlaCarryForward = Array(12).fill(false) as boolean[];

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mRows = byMonth[mIdx];
    const mSup = monthSupports[mIdx];
    const rtlSup = mSup?.rtlStaff;
    const isZeroClosed =
      mRows.length === 0 &&
      (Boolean(rtlSup?.zeroClosedProjectMonth) || (lastClosedMonthIdx > mIdx && mIdx > 0));
    mZeroClosed[mIdx] = isZeroClosed;

    if (mRows.length > 0) {
      // 1A Formulation Quality (null when all projects in month are N/A '-')
      const fqIndices: number[] = [];
      mRows.forEach((r) => {
        const res = evaluateRtlFormQualityIndex(r.project, r.evalMeta);
        if (res.isDefault100) mHasDefault.formQuality[mIdx] = true;
        if (res.index !== null) fqIndices.push(res.index);
      });
      m1a.push(fqIndices.length > 0 ? (fqIndices.reduce((a, b) => a + b, 0) / fqIndices.length) * 100 : null);

      // 1B Repetition of Formulation
      const frIndices: number[] = [];
      mRows.forEach((r) => {
        const res = evaluateRtlFormRepIndex(r.project, r.evalMeta);
        if (res.isDefault100) mHasDefault.formRep[mIdx] = true;
        if (res.index !== null) frIndices.push(res.index);
      });
      m1b.push(frIndices.length > 0 ? (frIndices.reduce((a, b) => a + b, 0) / frIndices.length) * 100 : null);

      // 1C Sensory Analysis Quality (2 rows/project)
      const sqIndices: number[] = [];
      mRows.forEach((r) => {
        const res = evaluateRtlSensoryQualityIndices(r.project, r.evalMeta);
        if (res.isDefault100) mHasDefault.sensoryQuality[mIdx] = true;
        sqIndices.push(...res.indices);
      });
      m1c.push(sqIndices.length > 0 ? (sqIndices.reduce((a, b) => a + b, 0) / sqIndices.length) * 100 : null);

      // 1D Repetition of Sensory Analysis
      const srIndices: number[] = [];
      mRows.forEach((r) => {
        const res = evaluateRtlSensoryRepIndex(r.project, r.evalMeta);
        if (res.isDefault100) mHasDefault.sensoryRep[mIdx] = true;
        if (res.index !== null) srIndices.push(res.index);
      });
      m1d.push(srIndices.length > 0 ? (srIndices.reduce((a, b) => a + b, 0) / srIndices.length) * 100 : null);

      // 2A Productivity (target 1 closed/month)
      m2a.push(mRows.length >= 1 ? 100 : 0);

      // 3A Sistem Compliance (11 SOP stages)
      const sopIndices: number[] = [];
      mRows.forEach((r) => {
        const res = evaluateRtlSopStageIndices(r.project, r.evalMeta);
        if (res.isDefault100) mHasDefault.sistemCompliance[mIdx] = true;
        sopIndices.push(...res.indices);
      });
      m3a.push(
        sopIndices.length > 0 ? (sopIndices.reduce((a, b) => a + b, 0) / sopIndices.length) * 100 : null
      );

      // 3B1 Timeline Accuracy
      const tlSum = mRows.reduce((sum, r) => sum + r.timelineIndex, 0);
      m3b1.push((tlSum / mRows.length) * 100);

      // 3B2 Report Accuracy (6 doc types)
      const repIndices: number[] = [];
      mRows.forEach((r) => {
        const res = evaluateRtlReportDocIndices(r.project, r.evalMeta);
        if (res.isDefault100) mHasDefault.reportAccuracy[mIdx] = true;
        repIndices.push(...res.indices);
      });
      m3b2.push(
        repIndices.length > 0 ? (repIndices.reduce((a, b) => a + b, 0) / repIndices.length) * 100 : null
      );
    } else if (isZeroClosed) {
      // Zero-closed month (e.g. July): ONLY 2A Productivity scores 0%; other project metrics carry forward YTD
      m1a.push(null);
      m1b.push(null);
      m1c.push(null);
      m1d.push(null);
      m2a.push(0);
      m3a.push(null);
      m3b1.push(null);
      m3b2.push(null);
    } else {
      m1a.push(null);
      m1b.push(null);
      m1c.push(null);
      m1d.push(null);
      m2a.push(null);
      m3a.push(null);
      m3b1.push(null);
      m3b2.push(null);
    }

    // 2B Improvement Level (Kaizen): target 1 ide/month
    if (rtlSup && rtlSup.kaizenActualOverride !== undefined) {
      if (rtlSup.kaizenActualOverride === null) {
        m2b.push(null);
      } else {
        m2b.push(rtlSup.kaizenActualOverride >= 1 ? 100 : 0);
      }
    } else {
      const kaizenCount = (mSup?.kaizenEntries || []).filter((k) => k.desc.trim().length > 0).length;
      if (kaizenCount > 0) {
        m2b.push(100);
      } else {
        m2b.push(null);
      }
    }

    // 2C SLA
    const rtlSlaList: RtlSlaActivityEntry[] = rtlSup?.slaActivities || [];
    const scoredSla = rtlSlaList.filter(
      (s) => s.standard !== null && s.actual !== null && Number.isFinite(s.standard) && Number.isFinite(s.actual)
    );
    if (scoredSla.length > 0) {
      const idxAvg =
        scoredSla.reduce((sum, s) => sum + ((s.actual as number) >= (s.standard as number) ? 1 : 0), 0) /
        scoredSla.length;
      m2c.push(idxAvg * 100);
    } else if (rtlSup?.slaNoRequestCarryForward) {
      m2c.push(null);
      mSlaCarryForward[mIdx] = true;
    } else {
      const legacySla = (mSup?.slaEntries || []).filter((s) => s.desc.trim().length > 0);
      if (legacySla.length > 0) {
        m2c.push(100);
      } else {
        m2c.push(null);
      }
    }
  }

  // Quarterly cumulative values for 3C Documentation & Filing
  const quarterScores: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', number | null> = {
    Q1: auditMap.Q1 && auditMap.Q1.actual !== null ? Math.min(1, auditMap.Q1.actual) * 100 : null,
    Q2: auditMap.Q2 && auditMap.Q2.actual !== null ? Math.min(1, auditMap.Q2.actual) * 100 : null,
    Q3: auditMap.Q3 && auditMap.Q3.actual !== null ? Math.min(1, auditMap.Q3.actual) * 100 : null,
    Q4: auditMap.Q4 && auditMap.Q4.actual !== null ? Math.min(1, auditMap.Q4.actual) * 100 : null,
  };
  const quarterCum: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', number | null> = {
    Q1: quarterScores.Q1,
    Q2: quarterScores.Q2 !== null ? averageNullable([quarterScores.Q1, quarterScores.Q2]) : null,
    Q3:
      quarterScores.Q3 !== null
        ? averageNullable([quarterScores.Q1, quarterScores.Q2, quarterScores.Q3])
        : null,
    Q4:
      quarterScores.Q4 !== null
        ? averageNullable([quarterScores.Q1, quarterScores.Q2, quarterScores.Q3, quarterScores.Q4])
        : null,
  };

  const result: Record<string, RtlStaffMonthlyKPI> = {};

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const monthKey = MONTHS[mIdx];
    const qKey: 'Q1' | 'Q2' | 'Q3' | 'Q4' =
      mIdx < 3 ? 'Q1' : mIdx < 6 ? 'Q2' : mIdx < 9 ? 'Q3' : 'Q4';

    const hasProjectActivity = byMonth[mIdx].length > 0 || mZeroClosed[mIdx];

    const cumIfPresent = (arr: (number | null)[]) =>
      arr[mIdx] === null ? null : averageNullable(arr.slice(0, mIdx + 1));

    const cumProject = (arr: (number | null)[]) =>
      hasProjectActivity ? averageNullable(arr.slice(0, mIdx + 1)) : null;

    const cum2c =
      m2c[mIdx] !== null || mSlaCarryForward[mIdx]
        ? averageNullable(m2c.slice(0, mIdx + 1))
        : null;

    const formQuality = makeMetricCell(m1a[mIdx], cumProject(m1a), 10, 0.8, 100, {
      isZeroClosedMonth: mZeroClosed[mIdx],
      hasDefault100: mHasDefault.formQuality[mIdx],
    });
    const formRep = makeMetricCell(m1b[mIdx], cumProject(m1b), 10, 0.8, 100, {
      isZeroClosedMonth: mZeroClosed[mIdx],
      hasDefault100: mHasDefault.formRep[mIdx],
    });
    const sensoryQuality = makeMetricCell(m1c[mIdx], cumProject(m1c), 5, 0.8, 100, {
      isZeroClosedMonth: mZeroClosed[mIdx],
      hasDefault100: mHasDefault.sensoryQuality[mIdx],
    });
    const sensoryRep = makeMetricCell(m1d[mIdx], cumProject(m1d), 5, 0.8, 100, {
      isZeroClosedMonth: mZeroClosed[mIdx],
      hasDefault100: mHasDefault.sensoryRep[mIdx],
    });
    const productivity = makeMetricCell(m2a[mIdx], cumIfPresent(m2a), 17.5, 0.8, 100, {
      isZeroClosedMonth: mZeroClosed[mIdx],
    });
    const improvement = makeMetricCell(m2b[mIdx], cumIfPresent(m2b), 7.5, 0.8, 100);
    const sla = makeMetricCell(m2c[mIdx], cum2c, 5, 0.8, 100);
    const sistemCompliance = makeMetricCell(m3a[mIdx], cumProject(m3a), 17.5, 0.8, 100, {
      isZeroClosedMonth: mZeroClosed[mIdx],
      hasDefault100: mHasDefault.sistemCompliance[mIdx],
    });
    const timelineAccuracy = makeMetricCell(m3b1[mIdx], cumProject(m3b1), 8.75, 0.8, 100, {
      isZeroClosedMonth: mZeroClosed[mIdx],
    });
    const reportAccuracy = makeMetricCell(m3b2[mIdx], cumProject(m3b2), 8.75, 0.8, 100, {
      isZeroClosedMonth: mZeroClosed[mIdx],
      hasDefault100: mHasDefault.reportAccuracy[mIdx],
    });
    const documentation = makeMetricCell(quarterScores[qKey], quarterCum[qKey], 5, 0.8, 100);

    // Behavior Review (20% total, 5 criteria x 20% = 4.00 max each; blank when all 0)
    const beh: BehaviorScores | undefined = monthSupports[mIdx]?.behavior;
    const makeBeh = (val?: number): RtlMetricCell => {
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
      formQuality,
      formRep,
      sensoryQuality,
      sensoryRep,
      productivity,
      improvement,
      sla,
      sistemCompliance,
      timelineAccuracy,
      reportAccuracy,
      documentation,
    ].reduce((sum, cell) => sum + (cell.value ?? 0), 0);

    const behaviorTotal = [resp, pos, exc, compas, team].reduce(
      (sum, cell) => sum + (cell.value ?? 0),
      0
    );

    result[monthKey] = {
      month: monthKey,
      monthIndex: mIdx,
      monthLabelId: RTL_MONTHS_ID[mIdx],
      closedCount: byMonth[mIdx].length,
      isZeroClosedMonth: mZeroClosed[mIdx],
      formQuality,
      formRep,
      sensoryQuality,
      sensoryRep,
      productivity,
      improvement,
      sla,
      sistemCompliance,
      timelineAccuracy,
      reportAccuracy,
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

  // Filter to requested monthsList if subset
  const filtered: Record<string, RtlStaffMonthlyKPI> = {};
  monthsList.forEach((m) => {
    if (result[m]) filtered[m] = result[m];
  });
  return filtered;
}
