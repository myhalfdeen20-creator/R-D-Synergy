import {
  BehaviorScores,
  EmployeeSupportData,
  MonthData,
  Project,
  RtlAlignmentSubRow,
  RtlAuditQuarterEntry,
  RtlDisciplinaryEntry,
  RtlProjectEvaluation,
  RtlSlaActivityEntry,
  UserAccount,
} from './types';
import {
  MONTHS,
  extractYearFromDate,
  getMonthSupportData,
  resolveProjectKpiDate,
} from './utils';
import {
  RTL_MONTHS_ID,
  RtlBehaviorKey,
  RtlMetricCell,
  evaluateRtlFormQualityIndex,
  evaluateRtlReportDocIndices,
  evaluateRtlSopStageIndices,
  evaluateRtlTimelineIndex,
  getRtlActualClosedDate,
  getRtlTargetAcuan,
  hasOverApprovedTag,
  normalizeRtlIsoDate,
} from './rtlStaffKpi';

export type RtlSectionHeadGoalKey =
  | 'timelineAccuracy'
  | 'projectCost'
  | 'acceptanceLevel'
  | 'disciplinary'
  | 'productivity'
  | 'improvement'
  | 'sla'
  | 'sistemCompliance'
  | 'reportAccuracy'
  | 'documentation'
  | 'culinaryInnovation'
  | 'alignment';

export type RtlSectionHeadMetricKey = RtlSectionHeadGoalKey | RtlBehaviorKey;

export interface RtlSectionHeadIndicatorSpec {
  key: RtlSectionHeadGoalKey;
  code: string;
  group: 'rtl-project' | 'rtl-operation' | 'rtl-process';
  label: string;
  weightPct: number;
  maxPoints: number;
  targetPct: number;
  scorecardRow: number;
}

export const RTL_SH_INDICATOR_SPECS: RtlSectionHeadIndicatorSpec[] = [
  {
    key: 'timelineAccuracy',
    code: '1A',
    group: 'rtl-project',
    label: 'a. Timeline Accuracy',
    weightPct: 12.5,
    maxPoints: 10.0,
    targetPct: 100,
    scorecardRow: 13,
  },
  {
    key: 'projectCost',
    code: '1B',
    group: 'rtl-project',
    label: 'b. RTL Dev Project Cost',
    weightPct: 7,
    maxPoints: 5.6,
    targetPct: 100,
    scorecardRow: 14,
  },
  {
    key: 'acceptanceLevel',
    code: '1C',
    group: 'rtl-project',
    label: 'c. Acceptance Level',
    weightPct: 12.5,
    maxPoints: 10.0,
    targetPct: 100,
    scorecardRow: 15,
  },
  {
    key: 'disciplinary',
    code: '2A',
    group: 'rtl-operation',
    label: 'a. Disciplinary & Absenteeism Level',
    weightPct: 5,
    maxPoints: 4.0,
    targetPct: 100,
    scorecardRow: 17,
  },
  {
    key: 'productivity',
    code: '2B',
    group: 'rtl-operation',
    label: 'b. Productivity Level',
    weightPct: 7.5,
    maxPoints: 6.0,
    targetPct: 100,
    scorecardRow: 18,
  },
  {
    key: 'improvement',
    code: '2C',
    group: 'rtl-operation',
    label: 'c. Improvement Level',
    weightPct: 6.5,
    maxPoints: 5.2,
    targetPct: 100,
    scorecardRow: 19,
  },
  {
    key: 'sla',
    code: '2D',
    group: 'rtl-operation',
    label: 'd. SLA',
    weightPct: 7,
    maxPoints: 5.6,
    targetPct: 100,
    scorecardRow: 20,
  },
  {
    key: 'sistemCompliance',
    code: '3A',
    group: 'rtl-process',
    label: 'a. Sistem Compliance',
    weightPct: 12.5,
    maxPoints: 10.0,
    targetPct: 100,
    scorecardRow: 23,
  },
  {
    key: 'reportAccuracy',
    code: '3B',
    group: 'rtl-process',
    label: 'b. Basic Principle Operational Compliance',
    weightPct: 7.5,
    maxPoints: 6.0,
    targetPct: 100,
    scorecardRow: 24,
  },
  {
    key: 'documentation',
    code: '3C',
    group: 'rtl-process',
    label: 'c. Documentation & Filing',
    weightPct: 7,
    maxPoints: 5.6,
    targetPct: 100,
    scorecardRow: 25,
  },
  {
    key: 'culinaryInnovation',
    code: '4',
    group: 'rtl-process',
    label: 'Culinary Innovation',
    weightPct: 7.5,
    maxPoints: 6.0,
    targetPct: 100,
    scorecardRow: 26,
  },
  {
    key: 'alignment',
    code: '5',
    group: 'rtl-process',
    label: 'Penyelarasan Performance Sr. Staff s/d Manager',
    weightPct: 7.5,
    maxPoints: 6.0,
    targetPct: 100,
    scorecardRow: 27,
  },
];

export const RTL_SH_ALIGNMENT_DEFAULT_INDICATORS = [
  'IPP Sr. Staff',
  'Kelengkapan Tools Measurements - Basic Principle Operational Compliance',
  'Kelengkapan Tools Measurements - Improvement Level',
  'Kelengkapan Tools Measurements - Formulation Quality (Acceptance Level)',
  'Report to Manager',
] as const;

export interface RtlSectionHeadProjectRow {
  seqNo: number;
  project: Project;
  isOnGoingSlot: boolean;
  monthIndex: number | null; // 0..11 for CLOSED, null for ON GOING
  monthName: string;
  monthLabelId: string;
  targetAwal: string;
  targetPerubahan: string;
  targetAcuan: string;
  actualClosedDate: string;
  timelineNote: string;
  timelineIndex: 0 | 1 | null;
  isExternalExemption: boolean;
  costBudgetRp: number | null;
  costActualRp: number | null;
  costIndex: 0 | 1 | null;
  costNote: string;
  isOverApproved: boolean;
  evalMeta: RtlProjectEvaluation;
}

export interface RtlSectionHeadMonthlyKPI {
  month: string;
  monthIndex: number;
  monthLabelId: string;
  closedCount: number;
  onGoingCount: number;
  headcount: number;
  stdProductivity: number;
  actualProductivity: number;
  timelineAccuracy: RtlMetricCell;
  projectCost: RtlMetricCell;
  acceptanceLevel: RtlMetricCell;
  disciplinary: RtlMetricCell;
  productivity: RtlMetricCell;
  improvement: RtlMetricCell;
  sla: RtlMetricCell;
  sistemCompliance: RtlMetricCell;
  reportAccuracy: RtlMetricCell;
  documentation: RtlMetricCell;
  culinaryInnovation: RtlMetricCell;
  alignment: RtlMetricCell;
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
 * Automatically routes ALL Section Head users in Section RTL to the 1-sheet Section Head RTL IPP format.
 * Leaves MTPP / IMP / NPL Section Heads completely untouched.
 */
export function isRtlSectionHeadUser(user?: UserAccount | null): boolean {
  if (!user) return false;
  return user.role === 'Section Head' && user.section === 'RTL';
}

/**
 * Evaluates 1B RTL Dev Project Cost:
 * - budget === 0 or null => N/A (-) (vendor sample)
 * - actual <= budget OR notes contains `[OVER APPROVED]` => 1 (100%)
 * - otherwise => 0
 */
export function evaluateRtlProjectCostIndex(
  project: Project,
  override?: RtlProjectEvaluation
): {
  budget: number | null;
  actual: number | null;
  index: 0 | 1 | null;
  note: string;
  isOverApproved: boolean;
} {
  const meta = { ...(project.rtlMeta || {}), ...(override || {}) };
  const note = String(meta.costNote ?? '').trim();
  const isOverApproved = hasOverApprovedTag(note);
  const budget =
    typeof meta.costBudgetRp === 'number' && Number.isFinite(meta.costBudgetRp)
      ? meta.costBudgetRp
      : null;
  const actual =
    typeof meta.costActualRp === 'number' && Number.isFinite(meta.costActualRp)
      ? meta.costActualRp
      : null;

  if (meta.costIndex === 0 || meta.costIndex === 1) {
    return { budget, actual, index: meta.costIndex, note, isOverApproved };
  }
  if (budget === null || budget <= 0) {
    return { budget, actual, index: null, note, isOverApproved };
  }
  if (actual === null) {
    return { budget, actual, index: null, note, isOverApproved };
  }
  if (actual <= budget || isOverApproved) {
    return { budget, actual, index: 1, note, isOverApproved };
  }
  return { budget, actual, index: 0, note, isOverApproved };
}

function resolveRtlSHProjectMonthIndex(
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
 * Selects all Section RTL projects for 1A Master Table:
 * - Closed projects in `year` (up to `upToMonth`)
 * - Active `On-Going` RTL projects for `year` (appended as dynamic green slot rows in Excel when `includeOnGoingSlots = true`)
 */
export function selectRtlSectionHeadProjects(
  projects: Project[],
  year: string,
  upToMonth = 12,
  options?: {
    includeOnGoingSlots?: boolean;
    manualKPIs?: Record<string, EmployeeSupportData>;
    shPicKey?: string;
  }
): { closedRows: RtlSectionHeadProjectRow[]; onGoingRows: RtlSectionHeadProjectRow[] } {
  const includeOnGoing = options?.includeOnGoingSlots !== false;
  const overrideMap = new Map<string, RtlProjectEvaluation>();
  if (options?.manualKPIs && options.shPicKey && year !== 'All') {
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(options.manualKPIs!, options.shPicKey!, year, m);
      const ov = mData?.rtlSectionHead?.projectOverrides;
      if (ov) {
        Object.entries(ov).forEach(([pid, evalData]) => overrideMap.set(pid, evalData));
      }
    });
  }

  const closedRows: RtlSectionHeadProjectRow[] = [];
  const onGoingRows: RtlSectionHeadProjectRow[] = [];

  projects.forEach((p) => {
    if (p.section !== 'RTL') return;
    const override = overrideMap.get(p.id);
    const meta = { ...(p.rtlMeta || {}), ...(override || {}) };
    const { targetAwal, targetPerubahan, targetAcuan } = getRtlTargetAcuan(p, override);
    const actualClosedDate = getRtlActualClosedDate(p, override);

    const isExplicitOnGoing =
      meta.rtlStatus === 'ON GOING' ||
      (p.status === 'On-Going' && !actualClosedDate) ||
      (p.status === 'Overdue' && !actualClosedDate);

    if (isExplicitOnGoing) {
      if (!includeOnGoing) return;
      const targetYear = extractYearFromDate(targetAcuan || p.targetPenyelesaian) || p.year || '';
      if (year !== 'All' && targetYear && targetYear !== year) return;
      const costEval = evaluateRtlProjectCostIndex(p, override);
      onGoingRows.push({
        seqNo: meta.ippSeqNo ?? 0,
        project: p,
        isOnGoingSlot: true,
        monthIndex: null,
        monthName: '',
        monthLabelId: '',
        targetAwal,
        targetPerubahan,
        targetAcuan,
        actualClosedDate: '',
        timelineNote: meta.timelineNote || 'Slot Dinamis On-Going Des (Isi Tgl Closed jika selesai)',
        timelineIndex: null,
        isExternalExemption: false,
        costBudgetRp: costEval.budget,
        costActualRp: costEval.actual,
        costIndex: null,
        costNote: costEval.note || 'Slot Dinamis On-Going Des',
        isOverApproved: false,
        evalMeta: meta,
      });
      return;
    }

    if (p.status !== 'Completed' && meta.rtlStatus !== 'CLOSED') return;
    const mIdx = resolveRtlSHProjectMonthIndex(p, year, override);
    if (mIdx === null || mIdx + 1 > upToMonth) return;

    const tl = evaluateRtlTimelineIndex(p, override);
    const costEval = evaluateRtlProjectCostIndex(p, override);
    closedRows.push({
      seqNo: meta.ippSeqNo ?? 0,
      project: p,
      isOnGoingSlot: false,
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
      costBudgetRp: costEval.budget,
      costActualRp: costEval.actual,
      costIndex: costEval.index,
      costNote: costEval.note,
      isOverApproved: costEval.isOverApproved,
      evalMeta: meta,
    });
  });

  closedRows.sort((a, b) => {
    if ((a.monthIndex ?? 99) !== (b.monthIndex ?? 99)) {
      return (a.monthIndex ?? 99) - (b.monthIndex ?? 99);
    }
    if (a.seqNo > 0 && b.seqNo > 0 && a.seqNo !== b.seqNo) return a.seqNo - b.seqNo;
    if (a.actualClosedDate !== b.actualClosedDate) {
      return a.actualClosedDate.localeCompare(b.actualClosedDate);
    }
    return a.project.namaProject.localeCompare(b.project.namaProject);
  });

  onGoingRows.sort((a, b) => {
    if (a.seqNo > 0 && b.seqNo > 0 && a.seqNo !== b.seqNo) return a.seqNo - b.seqNo;
    if (a.targetAcuan !== b.targetAcuan) return a.targetAcuan.localeCompare(b.targetAcuan);
    return a.project.namaProject.localeCompare(b.project.namaProject);
  });

  const numberedClosed = closedRows.map((row, idx) => ({
    ...row,
    seqNo: row.seqNo > 0 ? row.seqNo : idx + 1,
  }));
  const maxClosedSeq = numberedClosed.reduce((max, r) => Math.max(max, r.seqNo), 0);
  const numberedOnGoing = onGoingRows.map((row, idx) => ({
    ...row,
    seqNo: row.seqNo > maxClosedSeq ? row.seqNo : maxClosedSeq + idx + 1,
  }));

  return { closedRows: numberedClosed, onGoingRows: numberedOnGoing };
}

function makeMetricCell(
  monthlyPct: number | null,
  actualPct: number | null,
  weightPct: number,
  categoryWeight: number,
  targetPct = 100,
  extra?: { hasDefault100?: boolean }
): RtlMetricCell {
  if (actualPct === null) {
    return { monthlyPct, actualPct: null, achPct: null, value: null, ...extra };
  }
  const achPct = Math.min(100, Math.max(0, (actualPct / targetPct) * 100));
  const value = (achPct / 100) * (weightPct / 100) * categoryWeight * 100;
  return { monthlyPct, actualPct, achPct, value, ...extra };
}

function averageNullable(nums: (number | null)[]): number | null {
  const valid = nums.filter((n): n is number => n !== null && Number.isFinite(n));
  if (valid.length === 0) return null;
  return valid.reduce((sum, n) => sum + n, 0) / valid.length;
}

function resolveShAuditQuarterMap(
  manualKPIs: Record<string, EmployeeSupportData>,
  shPicKey: string,
  year: string,
  teamUsers: UserAccount[]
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

  // Check Section Head's own rtlSectionHead.auditEntry first, then sync from RTL staff (Gerry)
  const rtlStaffPics = teamUsers
    .filter((u) => u.section === 'RTL' && u.role === 'PIC / Staff' && u.status !== 'inactive')
    .map((u) => u.picKey.trim().toUpperCase());

  (['Q1', 'Q2', 'Q3', 'Q4'] as const).forEach((q) => {
    for (const mIdx of quarterMonthMap[q]) {
      const mData = getMonthSupportData(manualKPIs, shPicKey, year, MONTHS[mIdx]);
      if (mData?.rtlSectionHead?.auditEntry && mData.rtlSectionHead.auditEntry.quarter === q) {
        map[q] = mData.rtlSectionHead.auditEntry;
        break;
      }
    }
    if (!map[q]) {
      for (const staffPic of rtlStaffPics) {
        for (const mIdx of quarterMonthMap[q]) {
          const staffM = getMonthSupportData(manualKPIs, staffPic, year, MONTHS[mIdx]);
          if (staffM?.rtlStaff?.auditEntry && staffM.rtlStaff.auditEntry.quarter === q) {
            map[q] = staffM.rtlStaff.auditEntry;
            break;
          }
        }
        if (map[q]) break;
      }
    }
  });

  return map;
}

/**
 * Computes the complete 12-month Section Head RTL IPP Scorecard (Rifky Dwi Ananda specification):
 * - 12 Goals indicators (80%) + 5 Behavior Review indicators (20%)
 * - Continuous cumulative Jan–Des (NO July semester reset)
 * - Sem 2 / Q3–Q4 blank input slots remain blank (`null`, zero fallback)
 * - Supports `[EKSTERNAL]` in 1A, `[OVER APPROVED]` & budget=0 N/A in 1B, `<=2x` late in 2A,
 *   HC `1.5` (std `1/1.5 = 0.67`) in 2B, Culinary Innovation in 4, and 5 sub-rows/month in 5.
 */
export function buildRtlSectionHeadMonthlyKPI(
  projects: Project[],
  sectionHeadUser: UserAccount,
  manualKPIs: Record<string, EmployeeSupportData>,
  selectedYear: string,
  teamUsers: UserAccount[] = [],
  monthsList: string[] = MONTHS
): Record<string, RtlSectionHeadMonthlyKPI> {
  const shPic = sectionHeadUser.picKey.trim().toUpperCase();
  const { closedRows, onGoingRows } = selectRtlSectionHeadProjects(projects, selectedYear, 12, {
    includeOnGoingSlots: true,
    manualKPIs,
    shPicKey: shPic,
  });

  const byMonth: RtlSectionHeadProjectRow[][] = Array.from({ length: 12 }, () => []);
  closedRows.forEach((row) => {
    if (row.monthIndex !== null && row.monthIndex >= 0 && row.monthIndex < 12) {
      byMonth[row.monthIndex].push(row);
    }
  });

  const lastClosedMonthIdx = closedRows.reduce(
    (max, r) => (r.monthIndex !== null ? Math.max(max, r.monthIndex) : max),
    -1
  );

  const monthSupports: (MonthData | undefined)[] = Array.from({ length: 12 }, (_, mIdx) =>
    selectedYear !== 'All'
      ? getMonthSupportData(manualKPIs, shPic, selectedYear, MONTHS[mIdx])
      : undefined
  );

  const auditMap = resolveShAuditQuarterMap(manualKPIs, shPic, selectedYear, teamUsers);

  const m1a: (number | null)[] = [];
  const m1b: (number | null)[] = [];
  const m1c: (number | null)[] = [];
  const m2a: (number | null)[] = [];
  const m2b: (number | null)[] = [];
  const m2c: (number | null)[] = [];
  const m2d: (number | null)[] = [];
  const m3a: (number | null)[] = [];
  const m3b: (number | null)[] = [];
  const m4: (number | null)[] = [];
  const m5: (number | null)[] = [];

  const mHeadcount: number[] = [];
  const mStdProd: number[] = [];
  const mActProd: number[] = [];
  const mSlaCarryForward = Array(12).fill(false) as boolean[];
  const mHasDefault = {
    acceptanceLevel: Array(12).fill(false) as boolean[],
    sistemCompliance: Array(12).fill(false) as boolean[],
    reportAccuracy: Array(12).fill(false) as boolean[],
  };

  const activeStaffCount = teamUsers.filter(
    (u) => u.section === 'RTL' && u.role === 'PIC / Staff' && u.status !== 'inactive'
  ).length;
  const defaultHeadcount = 0.5 + Math.max(1, activeStaffCount);

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mRows = byMonth[mIdx];
    const mSup = monthSupports[mIdx];
    const rtlSh = mSup?.rtlSectionHead;

    const hc =
      typeof rtlSh?.headcount === 'number' && rtlSh.headcount > 0 ? rtlSh.headcount : defaultHeadcount;
    const stdProd = 1 / hc;
    const actProd = mRows.length / hc;
    mHeadcount.push(hc);
    mStdProd.push(stdProd);
    mActProd.push(actProd);

    if (mRows.length > 0) {
      // 1A Timeline Accuracy
      const tlVals = mRows.map((r) => r.timelineIndex).filter((v): v is 0 | 1 => v !== null);
      m1a.push(tlVals.length > 0 ? (tlVals.reduce((a, b) => a + b, 0) / tlVals.length) * 100 : null);

      // 1B Project Cost (Sem 2 blank if projectCostBlankSlot or no evaluated rows)
      if (rtlSh?.projectCostBlankSlot) {
        m1b.push(null);
      } else {
        const costVals = mRows.map((r) => r.costIndex).filter((v): v is 0 | 1 => v !== null);
        m1b.push(costVals.length > 0 ? (costVals.reduce((a, b) => a + b, 0) / costVals.length) * 100 : null);
      }

      // 1C Acceptance Level
      const accVals: number[] = [];
      mRows.forEach((r) => {
        const res = evaluateRtlFormQualityIndex(r.project, r.evalMeta);
        if (res.isDefault100) mHasDefault.acceptanceLevel[mIdx] = true;
        if (res.index !== null) accVals.push(res.index);
      });
      m1c.push(accVals.length > 0 ? (accVals.reduce((a, b) => a + b, 0) / accVals.length) * 100 : 100);

      // 2B Productivity Level (Actual = Closed / HC >= Standard = 1 / HC)
      m2b.push(actProd + 1e-9 >= stdProd ? 100 : 0);

      // 3A Sistem Compliance (11 SOP stages)
      const sopVals: number[] = [];
      mRows.forEach((r) => {
        const res = evaluateRtlSopStageIndices(r.project, r.evalMeta);
        if (res.isDefault100) mHasDefault.sistemCompliance[mIdx] = true;
        sopVals.push(...res.indices);
      });
      m3a.push(sopVals.length > 0 ? (sopVals.reduce((a, b) => a + b, 0) / sopVals.length) * 100 : 100);

      // 3B Basic Principle Operational Compliance (Report Accuracy 6 docs)
      const repVals: number[] = [];
      mRows.forEach((r) => {
        const res = evaluateRtlReportDocIndices(r.project, r.evalMeta);
        if (res.isDefault100) mHasDefault.reportAccuracy[mIdx] = true;
        repVals.push(...res.indices);
      });
      m3b.push(repVals.length > 0 ? (repVals.reduce((a, b) => a + b, 0) / repVals.length) * 100 : 100);
    } else {
      m1a.push(null);
      m1b.push(null);
      m1c.push(null);
      m2b.push(lastClosedMonthIdx >= mIdx ? 0 : null);
      m3a.push(null);
      m3b.push(null);
    }

    // 2A Disciplinary & Absenteeism (4 rows/month: late <= 2 => 1, absent === 0 => 1; blank Sem 2 => null)
    const discEntries: RtlDisciplinaryEntry[] = rtlSh?.disciplinaryEntries || [];
    const discScores: number[] = [];
    discEntries.forEach((entry) => {
      if (entry.lateCount !== null && Number.isFinite(entry.lateCount)) {
        discScores.push(entry.lateCount <= 2 ? 1 : 0);
      }
      if (entry.absentCount !== null && Number.isFinite(entry.absentCount)) {
        discScores.push(entry.absentCount === 0 ? 1 : 0);
      }
    });
    m2a.push(
      discScores.length > 0
        ? (discScores.reduce((a, b) => a + b, 0) / discScores.length) * 100
        : null
    );

    // 2C Improvement Level (target 1/bln; Sem 2 blank)
    if (rtlSh && rtlSh.improvementActualOverride !== undefined) {
      if (rtlSh.improvementActualOverride === null) {
        m2c.push(null);
      } else {
        m2c.push(rtlSh.improvementActualOverride >= 1 ? 100 : 0);
      }
    } else {
      const kCount = (mSup?.kaizenEntries || []).filter((k) => k.desc.trim().length > 0).length;
      m2c.push(kCount > 0 ? 100 : null);
    }

    // 2D SLA Section RTL (combined team SLA; Oct–Dec blank)
    const slaList: RtlSlaActivityEntry[] = rtlSh?.slaActivities || [];
    const scoredSla = slaList.filter(
      (s) =>
        s.standard !== null &&
        s.actual !== null &&
        Number.isFinite(s.standard) &&
        Number.isFinite(s.actual)
    );
    if (scoredSla.length > 0) {
      const avg =
        scoredSla.reduce(
          (sum, s) => sum + ((s.actual as number) >= (s.standard as number) ? 1 : 0),
          0
        ) / scoredSla.length;
      m2d.push(avg * 100);
    } else if (rtlSh?.slaNoRequestCarryForward) {
      m2d.push(null);
      mSlaCarryForward[mIdx] = true;
    } else {
      const legacySla = (mSup?.slaEntries || []).filter((s) => s.desc.trim().length > 0);
      m2d.push(legacySla.length > 0 ? 100 : null);
    }

    // 4 Culinary Innovation (1 spec/month; Sem 2 blank)
    const cul = rtlSh?.culinaryEntry;
    if (cul && cul.actual !== null && Number.isFinite(cul.actual)) {
      const std = cul.standard > 0 ? cul.standard : 1;
      m4.push(cul.actual >= std ? 100 : 0);
    } else {
      m4.push(null);
    }

    // 5 Penyelarasan Performance Sr. Staff s/d Manager (5 sub-rows/month; Sem 2 blank)
    const alignRows: RtlAlignmentSubRow[] = rtlSh?.alignmentSubRows || [];
    const alignScored = alignRows
      .map((r) => r.index)
      .filter((v): v is 0 | 1 => v === 0 || v === 1);
    m5.push(
      alignScored.length > 0
        ? (alignScored.reduce((a, b) => a + b, 0) / alignScored.length) * 100
        : null
    );
  }

  // 3C Quarterly Audit Q1–Q4 (Q3–Q4 blank, NO fallback!)
  const qScores: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', number | null> = {
    Q1: auditMap.Q1 && auditMap.Q1.actual !== null ? Math.min(1, auditMap.Q1.actual) * 100 : null,
    Q2: auditMap.Q2 && auditMap.Q2.actual !== null ? Math.min(1, auditMap.Q2.actual) * 100 : null,
    Q3: auditMap.Q3 && auditMap.Q3.actual !== null ? Math.min(1, auditMap.Q3.actual) * 100 : null,
    Q4: auditMap.Q4 && auditMap.Q4.actual !== null ? Math.min(1, auditMap.Q4.actual) * 100 : null,
  };
  const qCum: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', number | null> = {
    Q1: qScores.Q1,
    Q2: qScores.Q2 !== null ? averageNullable([qScores.Q1, qScores.Q2]) : null,
    Q3: qScores.Q3 !== null ? averageNullable([qScores.Q1, qScores.Q2, qScores.Q3]) : null,
    Q4:
      qScores.Q4 !== null
        ? averageNullable([qScores.Q1, qScores.Q2, qScores.Q3, qScores.Q4])
        : null,
  };

  const result: Record<string, RtlSectionHeadMonthlyKPI> = {};

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const monthKey = MONTHS[mIdx];
    const qKey: 'Q1' | 'Q2' | 'Q3' | 'Q4' =
      mIdx < 3 ? 'Q1' : mIdx < 6 ? 'Q2' : mIdx < 9 ? 'Q3' : 'Q4';

    const cumIfPresent = (arr: (number | null)[]) =>
      arr[mIdx] === null ? null : averageNullable(arr.slice(0, mIdx + 1));

    const cum2d =
      m2d[mIdx] !== null || mSlaCarryForward[mIdx]
        ? averageNullable(m2d.slice(0, mIdx + 1))
        : null;

    const timelineAccuracy = makeMetricCell(m1a[mIdx], cumIfPresent(m1a), 12.5, 0.8, 100);
    const projectCost = makeMetricCell(m1b[mIdx], cumIfPresent(m1b), 7, 0.8, 100);
    const acceptanceLevel = makeMetricCell(m1c[mIdx], cumIfPresent(m1c), 12.5, 0.8, 100, {
      hasDefault100: mHasDefault.acceptanceLevel[mIdx],
    });
    const disciplinary = makeMetricCell(m2a[mIdx], cumIfPresent(m2a), 5, 0.8, 100);
    const productivity = makeMetricCell(m2b[mIdx], cumIfPresent(m2b), 7.5, 0.8, 100);
    const improvement = makeMetricCell(m2c[mIdx], cumIfPresent(m2c), 6.5, 0.8, 100);
    const sla = makeMetricCell(m2d[mIdx], cum2d, 7, 0.8, 100);
    const sistemCompliance = makeMetricCell(m3a[mIdx], cumIfPresent(m3a), 12.5, 0.8, 100, {
      hasDefault100: mHasDefault.sistemCompliance[mIdx],
    });
    const reportAccuracy = makeMetricCell(m3b[mIdx], cumIfPresent(m3b), 7.5, 0.8, 100, {
      hasDefault100: mHasDefault.reportAccuracy[mIdx],
    });
    const documentation = makeMetricCell(qScores[qKey], qCum[qKey], 7, 0.8, 100);
    const culinaryInnovation = makeMetricCell(m4[mIdx], cumIfPresent(m4), 7.5, 0.8, 100);
    const alignment = makeMetricCell(m5[mIdx], cumIfPresent(m5), 7.5, 0.8, 100);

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
      timelineAccuracy,
      projectCost,
      acceptanceLevel,
      disciplinary,
      productivity,
      improvement,
      sla,
      sistemCompliance,
      reportAccuracy,
      documentation,
      culinaryInnovation,
      alignment,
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
      onGoingCount: onGoingRows.length,
      headcount: mHeadcount[mIdx],
      stdProductivity: mStdProd[mIdx],
      actualProductivity: mActProd[mIdx],
      timelineAccuracy,
      projectCost,
      acceptanceLevel,
      disciplinary,
      productivity,
      improvement,
      sla,
      sistemCompliance,
      reportAccuracy,
      documentation,
      culinaryInnovation,
      alignment,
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

  const filtered: Record<string, RtlSectionHeadMonthlyKPI> = {};
  monthsList.forEach((m) => {
    if (result[m]) filtered[m] = result[m];
  });
  return filtered;
}
