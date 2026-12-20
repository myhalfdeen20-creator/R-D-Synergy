import ExcelJS from 'exceljs';
import {
  EmployeeSupportData,
  Project,
  SectionHeadAlignmentEntry,
  SectionHeadDisciplinaryEntry,
  SectionHeadProjectCostItem,
  SectionHeadReportingSkillEntry,
  UserAccount,
  WorkSection,
} from './types';
import {
  COMPLIANCE_STAGE_INDICES,
  MONTHS,
  extractPICs,
  getDefaultTargetDates,
  getEffectiveProjectStatus,
  getMonthSupportData,
  getProjectKPI,
  isValidISODate,
  normalizeActualDates,
  resolveProjectCompletionDate,
  resolveProjectKpiDate,
} from './utils';
import { IPP_MONTHS_ID, writeSynergyMetaSheet } from './ippHelpers';
import {
  H1_MONTHS,
  H2_MONTHS,
  SectionHeadMonthlyKPI,
  buildSectionHeadMonthlyKPI,
  evaluateAbsenteeismRowIndex,
  evaluateAlignmentEntryStatus,
  evaluateDisciplinaryRowIndex,
  evaluateReportingSkillEntryPct,
  getSectionHeadcountConfig,
  selectSectionClosedProjects,
} from './sectionHeadKpi';
import { SECTION_LABELS } from './auth/users';

export interface SectionHeadIPPExportOptions {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  shUser: UserAccount;
  year: string;
  upToMonth: number;
  teamUsers: UserAccount[];
  managerName?: string;
}

const FONT_NAME = 'Arial';
const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF475569' } },
  left: { style: 'thin', color: { argb: 'FF475569' } },
  bottom: { style: 'thin', color: { argb: 'FF475569' } },
  right: { style: 'thin', color: { argb: 'FF475569' } },
};

const HEADER_BLUE_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF9BC2E6' },
};

const DETAIL_YELLOW_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFFF00' },
};

const TOTAL_PEACH_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8CBAD' },
};

const SUBHEADER_GRAY_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF1F5F9' },
};

const COMPLIANCE_SHORT_NAMES: Record<number, string> = {
  0: 'a. Briefing PRF & Timeline',
  1: 'b. Review PRF, Process & Planning',
  2: 'c. Pemenuhan Bahan Baku & Alat',
  3: 'd. Trial Produk',
  4: 'e. Benchtop Produksi',
  5: 'f. PT',
  6: 'g. Evaluasi Produk',
  7: 'h. Benchtop Store',
  9: 'i. Surat Informasi/LHP/Resume Internal',
  12: 'j. Serah Terima Dok LHP ke req',
};

function colLetter(colNum: number): string {
  let n = colNum;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function getSectionDomainLabel(section: WorkSection): string {
  if (section === 'MTPP') return 'Machine & Tools';
  return SECTION_LABELS[section] || section;
}

function formatDayOrDateForSheet(isoDate: string | undefined, monthIdx1Based: number): string | number {
  if (!isoDate || !isValidISODate(isoDate)) return '';
  const m = Number(isoDate.slice(5, 7));
  const d = Number(isoDate.slice(8, 10));
  if (m === monthIdx1Based) return d;
  return isoDate.slice(0, 10);
}

function applyBoxBorder(
  ws: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number
) {
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      const cell = ws.getCell(r, c);
      cell.border = THIN_BORDER;
    }
  }
}

function writeScorecardBlock(
  ws: ExcelJS.Worksheet,
  startRow: number,
  monthNames: readonly string[],
  monthIndices1Based: number[],
  monthlyMap: Record<string, SectionHeadMonthlyKPI>,
  upToMonth: number,
  sectionLabel: string
) {
  // Header rows: startRow & startRow+1
  ws.mergeCells(startRow, 2, startRow + 1, 2);
  ws.getCell(startRow, 2).value = 'No';

  ws.mergeCells(startRow, 3, startRow + 1, 3);
  ws.getCell(startRow, 3).value = 'Category';

  ws.mergeCells(startRow, 4, startRow + 1, 4);
  ws.getCell(startRow, 4).value = 'Weighing\n(%)';

  ws.mergeCells(startRow, 5, startRow + 1, 6);
  ws.getCell(startRow, 5).value = 'Performance Parameter';

  ws.mergeCells(startRow, 7, startRow + 1, 7);
  ws.getCell(startRow, 7).value = 'Weighing\n(%)';

  ws.mergeCells(startRow, 8, startRow + 1, 8);
  ws.getCell(startRow, 8).value = 'Target';

  monthNames.forEach((mLabel, i) => {
    const baseCol = 9 + i * 3;
    ws.mergeCells(startRow, baseCol, startRow, baseCol + 2);
    ws.getCell(startRow, baseCol).value = mLabel;
    ws.getCell(startRow + 1, baseCol).value = 'Actual';
    ws.getCell(startRow + 1, baseCol + 1).value = '% Ach';
    ws.getCell(startRow + 1, baseCol + 2).value = 'Value';
  });

  for (let r = startRow; r <= startRow + 1; r++) {
    ws.getRow(r).height = 18;
    for (let c = 2; c <= 26; c++) {
      const cell = ws.getCell(r, c);
      cell.fill = HEADER_BLUE_FILL;
      cell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: 'FF0F172A' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = THIN_BORDER;
    }
  }

  const goalsStartRow = startRow + 2; // Row 11 (H1) or Row 37 (H2)
  const goalsEndRow = startRow + 18; // Row 27 (H1) or Row 53 (H2)
  const behaviorStartRow = startRow + 19; // Row 28 (H1) or Row 54 (H2)
  const behaviorEndRow = startRow + 23; // Row 32 (H1) or Row 58 (H2)
  const totalRow = startRow + 24; // Row 33 (H1) or Row 59 (H2)

  // Category merges: Goals (80%) & Behavior Review (20%)
  ws.mergeCells(goalsStartRow, 2, goalsEndRow, 2);
  ws.getCell(goalsStartRow, 2).value = 1;
  ws.mergeCells(goalsStartRow, 3, goalsEndRow, 3);
  ws.getCell(goalsStartRow, 3).value = 'Goals';
  ws.mergeCells(goalsStartRow, 4, goalsEndRow, 4);
  ws.getCell(goalsStartRow, 4).value = 0.8;
  ws.getCell(goalsStartRow, 4).numFmt = '0%';

  ws.mergeCells(behaviorStartRow, 2, behaviorEndRow, 2);
  ws.getCell(behaviorStartRow, 2).value = 2;
  ws.mergeCells(behaviorStartRow, 3, behaviorEndRow, 3);
  ws.getCell(behaviorStartRow, 3).value = 'Behavior Review';
  ws.mergeCells(behaviorStartRow, 4, behaviorEndRow, 4);
  ws.getCell(behaviorStartRow, 4).value = 0.2;
  ws.getCell(behaviorStartRow, 4).numFmt = '0%';

  [goalsStartRow, behaviorStartRow].forEach((r) => {
    for (let c = 2; c <= 4; c++) {
      const cell = ws.getCell(r, c);
      cell.font = { name: FONT_NAME, size: 9, bold: true };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    }
  });

  type ScorecardRowDef = {
    offset: number;
    code?: string;
    label: string;
    isHeader?: boolean;
    weight?: number;
    target?: number;
    metricKey?: keyof SectionHeadMonthlyKPI['metrics'];
    isBehavior?: boolean;
  };

  const rows: ScorecardRowDef[] = [
    { offset: 0, label: 'Business Result', isHeader: true },
    {
      offset: 1,
      code: '1',
      label: `Effectiveness of ${sectionLabel} Research Improvement Project-machine, tools, packaging`,
      isHeader: true,
    },
    { offset: 2, label: 'a. Timeline accuracy', weight: 0.2, target: 0.95, metricKey: 'timeline' },
    {
      offset: 3,
      label: `b. ${sectionLabel} Project Cost`,
      weight: 0.1,
      target: 1,
      metricKey: 'projectCost',
    },
    {
      offset: 4,
      label: 'c. Improvement Benefit Level',
      weight: 0.1,
      target: 1,
      metricKey: 'benefit',
    },
    {
      offset: 5,
      code: '2',
      label: `Effectiveness of ${sectionLabel} Research Improvement Operation`,
      isHeader: true,
    },
    {
      offset: 6,
      label: 'a. Disciplinary & absenteeism level',
      weight: 0.05,
      target: 0.95,
      metricKey: 'disciplinary',
    },
    { offset: 7, label: 'b. Productivity level', weight: 0.05, target: 1, metricKey: 'productivity' },
    { offset: 8, label: 'c. Improvement level', weight: 0.05, target: 1, metricKey: 'improvement' },
    { offset: 9, code: '3', label: 'SLA', weight: 0.05, target: 1, metricKey: 'sla' },
    { offset: 10, label: 'Business Process/Initiatives', isHeader: true },
    {
      offset: 11,
      code: '1',
      label: `${sectionLabel} Research Improvement System Compliance`,
      isHeader: true,
    },
    {
      offset: 12,
      label: 'a. Sistem Compliance',
      weight: 0.1,
      target: 1,
      metricKey: 'sistemCompliance',
    },
    {
      offset: 13,
      label: 'b. Basic Principle Operational compliance',
      weight: 0.1,
      target: 1,
      metricKey: 'basicPrinciple',
    },
    {
      offset: 14,
      label: 'c. Documentation & Filing',
      weight: 0.1,
      target: 1,
      metricKey: 'documentation',
    },
    {
      offset: 15,
      code: '2',
      label: 'Improvement-1 (Reporting Skill)',
      weight: 0.05,
      target: 1,
      metricKey: 'reportingSkill',
    },
    {
      offset: 16,
      code: '3',
      label: 'Improvement-2 (Penyelarasan Performance Sr staff sd Manager)',
      weight: 0.05,
      target: 1,
      metricKey: 'penyelarasan',
    },
    { offset: 17, code: '1', label: 'Responsiveness', weight: 0.2, target: 1, metricKey: 'resp', isBehavior: true },
    { offset: 18, code: '2', label: 'Positivity', weight: 0.2, target: 1, metricKey: 'pos', isBehavior: true },
    { offset: 19, code: '3', label: 'Excellence', weight: 0.2, target: 1, metricKey: 'exc', isBehavior: true },
    { offset: 20, code: '4', label: 'Compassion', weight: 0.2, target: 1, metricKey: 'compas', isBehavior: true },
    { offset: 21, code: '5', label: 'Teamwork', weight: 0.2, target: 1, metricKey: 'team', isBehavior: true },
  ];

  for (const def of rows) {
    const r = goalsStartRow + def.offset;
    ws.getRow(r).height = 17;

    if (def.code) {
      ws.getCell(r, 5).value = def.code;
      ws.getCell(r, 5).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(r, 5).font = { name: FONT_NAME, size: 8.5, bold: Boolean(def.isHeader) };
      ws.getCell(r, 6).value = def.label;
      ws.getCell(r, 6).alignment = { horizontal: 'left', vertical: 'middle' };
      ws.getCell(r, 6).font = { name: FONT_NAME, size: 8.5, bold: Boolean(def.isHeader) };
    } else {
      ws.mergeCells(r, 5, r, 6);
      ws.getCell(r, 5).value = def.label;
      ws.getCell(r, 5).alignment = { horizontal: 'left', vertical: 'middle' };
      ws.getCell(r, 5).font = { name: FONT_NAME, size: 8.5, bold: Boolean(def.isHeader) };
    }

    if (def.isHeader) {
      ws.mergeCells(r, 7, r, 26);
      for (let c = 5; c <= 26; c++) {
        ws.getCell(r, c).fill = SUBHEADER_GRAY_FILL;
      }
      continue;
    }

    if (def.weight !== undefined) {
      ws.getCell(r, 7).value = def.weight;
      ws.getCell(r, 7).numFmt = '0%';
      ws.getCell(r, 7).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(r, 7).font = { name: FONT_NAME, size: 8.5 };
    }
    if (def.target !== undefined) {
      ws.getCell(r, 8).value = def.target;
      ws.getCell(r, 8).numFmt = '0%';
      ws.getCell(r, 8).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(r, 8).font = { name: FONT_NAME, size: 8.5 };
    }

    if (def.metricKey) {
      const catWeightRef = def.isBehavior ? `$D$${behaviorStartRow}` : `$D$${goalsStartRow}`;
      monthIndices1Based.forEach((mNum, idx) => {
        const baseCol = 9 + idx * 3;
        const actColL = colLetter(baseCol);
        const achColL = colLetter(baseCol + 1);
        const monthShort = MONTHS[mNum - 1];
        const mKpi = monthlyMap[monthShort];
        const metricCell = mKpi?.metrics[def.metricKey!];

        const actCell = ws.getCell(r, baseCol);
        const achCell = ws.getCell(r, baseCol + 1);
        const valCell = ws.getCell(r, baseCol + 2);

        if (mNum <= upToMonth && metricCell && metricCell.active) {
          const actualDecimal = Number((metricCell.actualPct / 100).toFixed(6));
          const achDecimal = Number((metricCell.achPct / 100).toFixed(6));
          const valRounded = Number(metricCell.value.toFixed(2));

          actCell.value = actualDecimal;
          actCell.numFmt = '0.00%';

          achCell.value = {
            formula: `IF(${actColL}${r}="","",MIN(1,${actColL}${r}/$H${r}))`,
            result: achDecimal,
          };
          achCell.numFmt = '0.00%';

          valCell.value = {
            formula: `IF(${achColL}${r}="","",${achColL}${r}*$G${r}*${catWeightRef}*100)`,
            result: valRounded,
          };
          valCell.numFmt = '0.00';
        }

        [actCell, achCell, valCell].forEach((c, ci) => {
          c.font = { name: FONT_NAME, size: 8.5, bold: ci === 2 };
          c.alignment = { horizontal: 'right', vertical: 'middle' };
        });
      });
    }
  }

  // TOTAL row
  ws.getRow(totalRow).height = 19;
  ws.mergeCells(totalRow, 2, totalRow, 3);
  ws.getCell(totalRow, 2).value = 'TOTAL';
  ws.getCell(totalRow, 2).font = { name: FONT_NAME, size: 9, bold: true };
  ws.getCell(totalRow, 2).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.getCell(totalRow, 4).value = 1;
  ws.getCell(totalRow, 4).numFmt = '0%';
  ws.getCell(totalRow, 4).font = { name: FONT_NAME, size: 9, bold: true };
  ws.getCell(totalRow, 4).alignment = { horizontal: 'center', vertical: 'middle' };

  monthIndices1Based.forEach((mNum, idx) => {
    const valCol = 9 + idx * 3 + 2;
    const valColL = colLetter(valCol);
    const monthShort = MONTHS[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const totalCell = ws.getCell(totalRow, valCol);
    if (mNum <= upToMonth && mKpi && mKpi.totalScoreExact > 0) {
      totalCell.value = {
        formula: `SUM(${valColL}${goalsStartRow}:${valColL}${behaviorEndRow})`,
        result: mKpi.totalScoreExact,
      };
      totalCell.numFmt = '0.00';
      totalCell.fill = TOTAL_PEACH_FILL;
    }
    totalCell.font = { name: FONT_NAME, size: 9, bold: true };
    totalCell.alignment = { horizontal: 'right', vertical: 'middle' };
  });

  applyBoxBorder(ws, goalsStartRow, 2, totalRow, 26);
}

interface DetailBandContext {
  ws: ExcelJS.Worksheet;
  startCol: number;
  semester: 'H1' | 'H2';
  monthNames: readonly string[];
  monthIndices: number[];
  year: string;
  upToMonth: number;
  sectionLabel: string;
  shUser: UserAccount;
  teamUsers: UserAccount[];
  sectionProjects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  monthlyMap: Record<string, SectionHeadMonthlyKPI>;
}

function styleDetailHeaderRow(ws: ExcelJS.Worksheet, rowNum: number, startCol: number, headers: string[]) {
  ws.getRow(rowNum).height = 24;
  headers.forEach((h, i) => {
    const cell = ws.getCell(rowNum, startCol + i);
    cell.value = h;
    cell.fill = DETAIL_YELLOW_FILL;
    cell.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER;
  });
}

function writeDetailBand(ctx: DetailBandContext): number {
  const {
    ws,
    startCol,
    semester,
    monthNames,
    monthIndices,
    year,
    upToMonth,
    sectionLabel,
    shUser,
    teamUsers,
    sectionProjects,
    manualKPIs,
    monthlyMap,
  } = ctx;

  const periodTitle =
    semester === 'H1' ? `PERIODE JANUARY - JUNE ${year}` : `PERIODE JULY - DECEMBER ${year}`;
  const headConfig = getSectionHeadcountConfig(shUser, teamUsers);
  let r = 3;

  ws.getCell(r, startCol).value = 'DEFINISI PARAMETER';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 10, bold: true };
  r += 2;

  ws.getCell(r, startCol).value = 'BUSINESS RESULT';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9.5, bold: true };
  r += 1;

  ws.getCell(r, startCol).value = `1. Effectiveness of ${sectionLabel} Research Improvement Project-machine & tools, Packaging`;
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  ws.getCell(r, startCol).value = periodTitle;
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 8.5, italic: true };
  r += 1;

  ws.getCell(r, startCol).value = 'TOOLS';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 8.5, bold: true };
  r += 1;

  // Gather semester completed projects sorted by month
  const semProjectsByMonth = monthIndices.map((mNum) => {
    if (mNum > upToMonth) return { mNum, monthShort: MONTHS[mNum - 1], projects: [] as Project[] };
    const mStr = String(mNum).padStart(2, '0');
    const projs = sectionProjects.filter((p) => {
      if (getEffectiveProjectStatus(p) !== 'Completed') return false;
      const d = resolveProjectKpiDate(p);
      return Boolean(d && d.slice(5, 7) === mStr);
    });
    return { mNum, monthShort: MONTHS[mNum - 1], projects: projs };
  });

  // 1A. TIMELINE ACCURACY
  ws.getCell(r, startCol).value = 'A. TIMELINE ACCURACY';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Standard/Target (Tgl Pelaks)',
    'Bulan',
    'Ach (tgl Pelaks)',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Act Performance',
    'Keterangan',
  ]);
  r += 1;

  let seq = 1;
  for (const grp of semProjectsByMonth) {
    const mLabel = IPP_MONTHS_ID[grp.mNum - 1];
    const mKpi = monthlyMap[grp.monthShort];
    if (grp.projects.length === 0) continue;
    const monthOnTimeAvg =
      grp.projects.reduce((acc, p) => acc + getProjectKPI(p).timeline, 0) / grp.projects.length;

    grp.projects.forEach((p, idx) => {
      const kpi = getProjectKPI(p);
      const refTarget = p.initialTargetDate || p.targetPenyelesaian;
      const actualComp = resolveProjectCompletionDate(p);
      const pass = kpi.timeline >= 100 ? 1 : 0;

      ws.getCell(r, startCol).value = seq++;
      ws.getCell(r, startCol + 1).value = p.namaProject;
      ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
      ws.getCell(r, startCol + 3).value = formatDayOrDateForSheet(refTarget, grp.mNum);
      ws.getCell(r, startCol + 4).value = mLabel;
      ws.getCell(r, startCol + 5).value = formatDayOrDateForSheet(actualComp, grp.mNum);
      ws.getCell(r, startCol + 6).value = pass;
      ws.getCell(r, startCol + 6).numFmt = '0%';
      ws.getCell(r, startCol + 7).value = pass;
      if (idx === 0) {
        ws.getCell(r, startCol + 8).value = Number((monthOnTimeAvg / 100).toFixed(4));
        ws.getCell(r, startCol + 8).numFmt = '0%';
        ws.getCell(r, startCol + 9).value = Number(
          ((mKpi?.metrics.timeline.actualPct || 0) / 100).toFixed(4)
        );
        ws.getCell(r, startCol + 9).numFmt = '0%';
      }
      ws.getCell(r, startCol + 10).value = '';
      applyBoxBorder(ws, r, startCol, r, startCol + 10);
      r += 1;
    });
  }
  r += 1;

  // 1B. PROJECT COST
  ws.getCell(r, startCol).value = `B. ${sectionLabel.toUpperCase()} PROJECT COST`;
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Standard/Target Besaran Biaya',
    'Bulan',
    'Achievement Besaran Biaya',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Keterangan',
    'Act Performance',
  ]);
  r += 1;

  let costSeq = 1;
  for (const mNum of monthIndices) {
    if (mNum > upToMonth) continue;
    const monthShort = MONTHS[mNum - 1];
    const mLabel = IPP_MONTHS_ID[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const costItems: SectionHeadProjectCostItem[] = mKpi?.detail.projectCostItems || [];
    if (costItems.length === 0) continue;

    const passAvg =
      costItems.reduce((acc, item) => acc + (item.actualCost <= item.budget ? 1 : 0), 0) /
      costItems.length;

    costItems.forEach((item, idx) => {
      const pass = item.actualCost <= item.budget ? 1 : 0;
      ws.getCell(r, startCol).value = costSeq++;
      ws.getCell(r, startCol + 1).value = item.projectName;
      ws.getCell(r, startCol + 2).value = item.pic;
      ws.getCell(r, startCol + 3).value = item.budget;
      ws.getCell(r, startCol + 3).numFmt = '"Rp"#,##0.00';
      ws.getCell(r, startCol + 4).value = mLabel;
      ws.getCell(r, startCol + 5).value = item.actualCost;
      ws.getCell(r, startCol + 5).numFmt = '"Rp"#,##0.00';
      ws.getCell(r, startCol + 6).value = pass;
      ws.getCell(r, startCol + 6).numFmt = '0%';
      ws.getCell(r, startCol + 7).value = pass;
      if (idx === 0) {
        ws.getCell(r, startCol + 8).value = Number(passAvg.toFixed(4));
        ws.getCell(r, startCol + 8).numFmt = '0%';
        ws.getCell(r, startCol + 10).value = Number(
          ((mKpi?.metrics.projectCost.actualPct || 0) / 100).toFixed(4)
        );
        ws.getCell(r, startCol + 10).numFmt = '0%';
      }
      ws.getCell(r, startCol + 9).value = item.note || '';
      applyBoxBorder(ws, r, startCol, r, startCol + 10);
      r += 1;
    });
  }
  r += 1;

  // 1C. IMPROVEMENT BENEFIT LEVEL
  ws.getCell(r, startCol).value = 'C. IMPROVEMENT BENEFIT LEVEL';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Standard/Target',
    'Bulan',
    'Actual',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Act Performance',
    'Keterangan',
  ]);
  r += 1;

  let benSeq = 1;
  for (const grp of semProjectsByMonth) {
    const mLabel = IPP_MONTHS_ID[grp.mNum - 1];
    const mKpi = monthlyMap[grp.monthShort];
    if (grp.projects.length === 0) continue;
    const monthBenAvg =
      grp.projects.reduce((acc, p) => acc + getProjectKPI(p).benefit, 0) / grp.projects.length;

    grp.projects.forEach((p, idx) => {
      const pass = getProjectKPI(p).benefit >= 100 ? 1 : 0;
      ws.getCell(r, startCol).value = benSeq++;
      ws.getCell(r, startCol + 1).value = p.namaProject;
      ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
      ws.getCell(r, startCol + 3).value = 'Applicable';
      ws.getCell(r, startCol + 4).value = mLabel;
      ws.getCell(r, startCol + 5).value = p.benefitResult || '';
      ws.getCell(r, startCol + 6).value = pass;
      ws.getCell(r, startCol + 6).numFmt = '0%';
      ws.getCell(r, startCol + 7).value = pass;
      if (idx === 0) {
        ws.getCell(r, startCol + 8).value = Number((monthBenAvg / 100).toFixed(4));
        ws.getCell(r, startCol + 8).numFmt = '0%';
        ws.getCell(r, startCol + 9).value = Number(
          ((mKpi?.metrics.benefit.actualPct || 0) / 100).toFixed(4)
        );
        ws.getCell(r, startCol + 9).numFmt = '0%';
      }
      ws.getCell(r, startCol + 10).value = '';
      applyBoxBorder(ws, r, startCol, r, startCol + 10);
      r += 1;
    });
  }
  r += 1;

  // 2A. DISCIPLINARY & ABSENTEEISM LEVEL
  ws.getCell(r, startCol).value = 'A. DISCIPLINARY & ABSENTEEISM LEVEL*';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Standard/Target',
    'Bulan',
    'Ach',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Act Performance',
    'Keterangan',
  ]);
  r += 1;

  for (const mNum of monthIndices) {
    if (mNum > upToMonth) continue;
    const monthShort = MONTHS[mNum - 1];
    const mLabel = IPP_MONTHS_ID[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const entries: SectionHeadDisciplinaryEntry[] =
      mKpi?.detail.disciplinaryEntries && mKpi.detail.disciplinaryEntries.length > 0
        ? mKpi.detail.disciplinaryEntries
        : headConfig.allMemberPicKeys.map((pk) => ({
            picKey: pk,
            lateCount: null,
            absentCount: null,
          }));

    const discVals = entries
      .map((e) => evaluateDisciplinaryRowIndex(e))
      .filter((v): v is 0 | 1 => v !== null);
    const absVals = entries
      .map((e) => evaluateAbsenteeismRowIndex(e))
      .filter((v): v is 0 | 1 => v !== null);

    const discAvg =
      discVals.length > 0 ? discVals.reduce((a, b) => a + b, 0) / discVals.length : null;
    const absAvg =
      absVals.length > 0 ? absVals.reduce((a, b) => a + b, 0) / absVals.length : null;

    entries.forEach((e, idx) => {
      const dIdx = evaluateDisciplinaryRowIndex(e);
      if (idx === 0) {
        ws.getCell(r, startCol).value = 1;
        ws.getCell(r, startCol + 1).value = 'DISCIPLINARY';
        if (discAvg !== null) {
          ws.getCell(r, startCol + 8).value = Number(discAvg.toFixed(4));
          ws.getCell(r, startCol + 8).numFmt = '0%';
        }
        if (mKpi?.metrics.disciplinary.active) {
          ws.getCell(r, startCol + 9).value = Number(
            (mKpi.metrics.disciplinary.actualPct / 100).toFixed(4)
          );
          ws.getCell(r, startCol + 9).numFmt = '0%';
        }
      }
      ws.getCell(r, startCol + 2).value = e.picKey;
      ws.getCell(r, startCol + 3).value = '<2';
      ws.getCell(r, startCol + 4).value = mLabel;
      if (e.lateCount !== null && e.lateCount !== undefined) {
        ws.getCell(r, startCol + 5).value = e.lateCount;
      }
      if (dIdx !== null) {
        ws.getCell(r, startCol + 6).value = dIdx;
        ws.getCell(r, startCol + 6).numFmt = '0%';
        ws.getCell(r, startCol + 7).value = dIdx;
      }
      applyBoxBorder(ws, r, startCol, r, startCol + 10);
      r += 1;
    });

    entries.forEach((e, idx) => {
      const aIdx = evaluateAbsenteeismRowIndex(e);
      if (idx === 0) {
        ws.getCell(r, startCol).value = 2;
        ws.getCell(r, startCol + 1).value = 'ABSENTEEISM';
        if (absAvg !== null) {
          ws.getCell(r, startCol + 8).value = Number(absAvg.toFixed(4));
          ws.getCell(r, startCol + 8).numFmt = '0%';
        }
      }
      ws.getCell(r, startCol + 2).value = e.picKey;
      ws.getCell(r, startCol + 3).value = 0;
      ws.getCell(r, startCol + 4).value = mLabel;
      if (e.absentCount !== null && e.absentCount !== undefined) {
        ws.getCell(r, startCol + 5).value = e.absentCount;
      }
      if (aIdx !== null) {
        ws.getCell(r, startCol + 6).value = aIdx;
        ws.getCell(r, startCol + 6).numFmt = '0%';
        ws.getCell(r, startCol + 7).value = aIdx;
      }
      applyBoxBorder(ws, r, startCol, r, startCol + 10);
      r += 1;
    });
  }
  r += 1;

  // 2B. PRODUCTIVITY LEVEL
  ws.getCell(r, startCol).value = 'B. PRODUCTIVITY LEVEL';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Standard/Target Productivity',
    'Bulan',
    'Achievement',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Act Performance',
    'Keterangan',
  ]);
  r += 1;

  monthIndices.forEach((mNum, idx) => {
    const monthShort = MONTHS[mNum - 1];
    const mLabel = monthNames[idx];
    const mKpi = monthlyMap[monthShort];
    const d = mKpi?.detail;

    ws.getCell(r, startCol).value = idx + 1;
    ws.getCell(r, startCol + 1).value = 'Productivity level';
    ws.getCell(r, startCol + 2).value = headConfig.allMemberPicKeys.join(', ');
    ws.getCell(r, startCol + 3).value = d?.stdProductivity ?? headConfig.stdProductivity;
    ws.getCell(r, startCol + 4).value = mLabel;
    if (mNum <= upToMonth && d && d.closedProjectsCount > 0) {
      const pass = d.actualProductivity >= d.stdProductivity ? 1 : 0;
      ws.getCell(r, startCol + 5).value = d.actualProductivity;
      ws.getCell(r, startCol + 6).value = pass;
      ws.getCell(r, startCol + 6).numFmt = '0%';
      ws.getCell(r, startCol + 7).value = pass;
      ws.getCell(r, startCol + 8).value = pass;
      ws.getCell(r, startCol + 8).numFmt = '0%';
      ws.getCell(r, startCol + 9).value = Number(
        ((mKpi?.metrics.productivity.actualPct || 0) / 100).toFixed(4)
      );
      ws.getCell(r, startCol + 9).numFmt = '0%';
    }
    applyBoxBorder(ws, r, startCol, r, startCol + 10);
    r += 1;
  });
  ws.getCell(r, startCol).value = `Std Productivitas : ${headConfig.staffPicKeys.length * 3}/${headConfig.headcountWeight} = ${headConfig.stdProductivity}`;
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 8, italic: true };
  r += 2;

  // 2C. IMPROVEMENT LEVEL (KAIZEN)
  ws.getCell(r, startCol).value = 'C. IMPROVEMENT LEVEL';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Bulan',
    'Std / Target',
    'Actual',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Keterangan',
    'Act Performance',
  ]);
  r += 1;

  let impSeq = 1;
  for (const mNum of monthIndices) {
    if (mNum > upToMonth) continue;
    const monthShort = MONTHS[mNum - 1];
    const mLabel = IPP_MONTHS_ID[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const kaizens = mKpi?.detail.teamKaizens || [];
    kaizens.forEach((kz, idx) => {
      ws.getCell(r, startCol).value = impSeq++;
      ws.getCell(r, startCol + 1).value = kz.impact ? `${kz.desc}\n${kz.impact}` : kz.desc;
      ws.getCell(r, startCol + 2).value = kz.picKey;
      ws.getCell(r, startCol + 3).value = mLabel;
      ws.getCell(r, startCol + 4).value = 1;
      ws.getCell(r, startCol + 5).value = 1;
      ws.getCell(r, startCol + 6).value = 1;
      ws.getCell(r, startCol + 6).numFmt = '0%';
      ws.getCell(r, startCol + 7).value = 1;
      ws.getCell(r, startCol + 8).value = 1;
      ws.getCell(r, startCol + 8).numFmt = '0%';
      if (idx === 0) {
        ws.getCell(r, startCol + 10).value = Number(
          ((mKpi?.metrics.improvement.actualPct || 0) / 100).toFixed(4)
        );
        ws.getCell(r, startCol + 10).numFmt = '0%';
      }
      applyBoxBorder(ws, r, startCol, r, startCol + 10);
      r += 1;
    });
  }
  r += 1;

  // 3. SLA
  ws.getCell(r, startCol).value = '3. SLA';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Bulan',
    'Std / Target (hari)',
    'Actual (hari)',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Keterangan',
    'Act Performance',
  ]);
  r += 1;

  let slaSeq = 1;
  for (const mNum of monthIndices) {
    if (mNum > upToMonth) continue;
    const monthShort = MONTHS[mNum - 1];
    const mLabel = IPP_MONTHS_ID[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const slas = mKpi?.detail.teamSlas || [];
    slas.forEach((sl, idx) => {
      ws.getCell(r, startCol).value = slaSeq++;
      ws.getCell(r, startCol + 1).value = sl.desc;
      ws.getCell(r, startCol + 2).value = sl.picKey;
      ws.getCell(r, startCol + 3).value = mLabel;
      ws.getCell(r, startCol + 4).value = 1;
      ws.getCell(r, startCol + 5).value = 1;
      ws.getCell(r, startCol + 6).value = 1;
      ws.getCell(r, startCol + 6).numFmt = '0%';
      ws.getCell(r, startCol + 7).value = 1;
      if (idx === 0) {
        ws.getCell(r, startCol + 8).value = 1;
        ws.getCell(r, startCol + 8).numFmt = '0%';
        ws.getCell(r, startCol + 10).value = Number(
          ((mKpi?.metrics.sla.actualPct || 0) / 100).toFixed(4)
        );
        ws.getCell(r, startCol + 10).numFmt = '0%';
      }
      applyBoxBorder(ws, r, startCol, r, startCol + 10);
      r += 1;
    });
  }
  r += 1;

  // BUSINESS PROCESS/INITIATIVES — A. SISTEM COMPLIANCE
  ws.getCell(r, startCol).value = 'BUSINESS PROCESS/INITIATIVES';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9.5, bold: true };
  r += 1;
  ws.getCell(r, startCol).value = 'A. SISTEM COMPLIANCE';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Bulan',
    'Std / Target',
    'Ach (tgl Pelaks)',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Keterangan',
    'Act Performance',
  ]);
  r += 1;

  let compSeq = 1;
  for (const grp of semProjectsByMonth) {
    const mKpi = monthlyMap[grp.monthShort];
    grp.projects.forEach((p, pIdx) => {
      const kpi = getProjectKPI(p);
      ws.getCell(r, startCol).value = compSeq++;
      ws.getCell(r, startCol + 1).value = p.namaProject;
      ws.getCell(r, startCol + 1).font = { name: FONT_NAME, size: 8.5, bold: true };
      ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
      if (pIdx === 0) {
        ws.getCell(r, startCol + 10).value = Number(
          ((mKpi?.metrics.sistemCompliance.actualPct || 0) / 100).toFixed(4)
        );
        ws.getCell(r, startCol + 10).numFmt = '0%';
      }
      applyBoxBorder(ws, r, startCol, r, startCol + 10);
      r += 1;

      const actualDates = normalizeActualDates(p.actualDates);
      const defaultTargets = getDefaultTargetDates(p.targetPenyelesaian);
      const skipped = p.skippedSteps || {};
      let firstStageRow = true;

      for (const sIdx of COMPLIANCE_STAGE_INDICES) {
        if (skipped[sIdx] || !p.steps[sIdx]) continue;
        const plan = p.initialTargetDates?.[sIdx] || p.targetDates?.[sIdx] || defaultTargets[sIdx];
        const act = actualDates[sIdx];
        if (!plan || !act) continue;
        const onTime = act <= plan ? 1 : 0;
        const stageMonth = Number(plan.slice(5, 7));

        ws.getCell(r, startCol + 1).value = COMPLIANCE_SHORT_NAMES[sIdx] || `Stage ${sIdx + 1}`;
        ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
        ws.getCell(r, startCol + 3).value = IPP_MONTHS_ID[stageMonth - 1] || IPP_MONTHS_ID[grp.mNum - 1];
        ws.getCell(r, startCol + 4).value = Number(plan.slice(8, 10));
        ws.getCell(r, startCol + 5).value = Number(act.slice(8, 10));
        ws.getCell(r, startCol + 6).value = onTime;
        ws.getCell(r, startCol + 6).numFmt = '0%';
        ws.getCell(r, startCol + 7).value = onTime;
        if (firstStageRow) {
          ws.getCell(r, startCol + 8).value = Number((kpi.comp / 100).toFixed(4));
          ws.getCell(r, startCol + 8).numFmt = '0%';
          firstStageRow = false;
        }
        applyBoxBorder(ws, r, startCol, r, startCol + 10);
        r += 1;
      }
    });
  }
  r += 1;

  // B. BASIC PRINCIPLE OPERATIONAL COMPLIANCE
  ws.getCell(r, startCol).value = 'B. BASIC PRINCIPLE OPERATIONAL COMPLIANCE';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Bulan',
    'Std / Target',
    'Ach',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Keterangan',
    'Act Performance',
  ]);
  r += 1;

  let bpSeq = 1;
  for (const grp of semProjectsByMonth) {
    const mLabel = IPP_MONTHS_ID[grp.mNum - 1];
    const mKpi = monthlyMap[grp.monthShort];
    grp.projects.forEach((p, pIdx) => {
      ws.getCell(r, startCol).value = bpSeq++;
      ws.getCell(r, startCol + 1).value = p.namaProject;
      ws.getCell(r, startCol + 1).font = { name: FONT_NAME, size: 8.5, bold: true };
      ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
      if (pIdx === 0) {
        ws.getCell(r, startCol + 8).value = Number(
          ((mKpi?.metrics.basicPrinciple.actualPct || 0) / 100).toFixed(4)
        );
        ws.getCell(r, startCol + 8).numFmt = '0%';
        ws.getCell(r, startCol + 10).value = Number(
          ((mKpi?.metrics.basicPrinciple.actualPct || 0) / 100).toFixed(4)
        );
        ws.getCell(r, startCol + 10).numFmt = '0%';
      }
      applyBoxBorder(ws, r, startCol, r, startCol + 10);
      r += 1;

      const docs =
        Array.isArray(p.reportDocuments) && p.reportDocuments.length > 0
          ? p.reportDocuments
          : [{ id: 'default', name: 'LHP', revisions: p.documentRevisions || 0 }];
      for (const doc of docs) {
        const pass = (doc.revisions || 0) <= 2 ? 1 : 0;
        ws.getCell(r, startCol + 1).value = doc.name || 'LHP';
        ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
        ws.getCell(r, startCol + 3).value = mLabel;
        ws.getCell(r, startCol + 4).value = '<2 revisi';
        ws.getCell(r, startCol + 5).value = doc.revisions || 0;
        ws.getCell(r, startCol + 6).value = pass;
        ws.getCell(r, startCol + 6).numFmt = '0%';
        ws.getCell(r, startCol + 7).value = pass;
        applyBoxBorder(ws, r, startCol, r, startCol + 10);
        r += 1;
      }
    });
  }
  r += 1;

  // C. DOCUMENTATION & FILING
  ws.getCell(r, startCol).value = 'C. DOCUMENTATION & FILLING';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Bulan',
    'Std / Target',
    'Ach',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Keterangan',
    'Act Performance',
  ]);
  r += 1;

  const quarters =
    semester === 'H1'
      ? [
          { no: 1, title: 'AUDIT KELENGKAPAN DOKUMEN - PERIODE Q1 (JAN, FEB, MAR)', label: 'JAN - MAR', months: ['Jan', 'Feb', 'Mar'] },
          { no: 2, title: 'AUDIT KELENGKAPAN DOKUMEN - PERIODE Q2 (APR, MEI, JUNI)', label: 'APR - JUNI', months: ['Apr', 'May', 'Jun'] },
        ]
      : [
          { no: 1, title: 'AUDIT KELENGKAPAN DOKUMEN - PERIODE Q3 (JUL, AGS, SEPT)', label: 'JUL - SEPT', months: ['Jul', 'Aug', 'Sep'] },
          { no: 2, title: 'AUDIT KELENGKAPAN DOKUMEN - PERIODE Q4 (OKT, NOV, DES)', label: 'OKT - DES', months: ['Oct', 'Nov', 'Dec'] },
        ];

  const docMembers = headConfig.staffPicKeys.length > 0 ? headConfig.staffPicKeys : headConfig.allMemberPicKeys;
  for (const q of quarters) {
    const repMonth = q.months[q.months.length - 1];
    const mKpi = monthlyMap[repMonth];
    docMembers.forEach((pic, idx) => {
      const scores = q.months
        .map((m) => getMonthSupportData(manualKPIs, pic, year, m)?.docScore || 0)
        .filter((v) => v > 0);
      const avgPicDoc = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
      ws.getCell(r, startCol).value = q.no;
      ws.getCell(r, startCol + 1).value = q.title;
      ws.getCell(r, startCol + 2).value = pic;
      ws.getCell(r, startCol + 3).value = q.label;
      if (idx === 0) {
        ws.getCell(r, startCol + 4).value = 1;
        ws.getCell(r, startCol + 4).numFmt = '0%';
      }
      if (avgPicDoc !== null) {
        ws.getCell(r, startCol + 5).value = Number((avgPicDoc / 100).toFixed(4));
        ws.getCell(r, startCol + 5).numFmt = '0.0%';
        ws.getCell(r, startCol + 6).value = Number((avgPicDoc / 100).toFixed(4));
        ws.getCell(r, startCol + 6).numFmt = '0%';
        ws.getCell(r, startCol + 7).value = avgPicDoc >= 100 ? 1 : Number((avgPicDoc / 100).toFixed(2));
      }
      if (idx === 0 && mKpi?.metrics.documentation.active) {
        ws.getCell(r, startCol + 8).value = Number(
          (mKpi.metrics.documentation.actualPct / 100).toFixed(4)
        );
        ws.getCell(r, startCol + 8).numFmt = '0%';
        ws.getCell(r, startCol + 10).value = Number(
          (mKpi.metrics.documentation.actualPct / 100).toFixed(4)
        );
        ws.getCell(r, startCol + 10).numFmt = '0.0%';
      }
      applyBoxBorder(ws, r, startCol, r, startCol + 10);
      r += 1;
    });
  }
  r += 1;

  // 2. IMPROVEMENT 1 - REPORTING SKILL
  ws.getCell(r, startCol).value = '2. IMPROVEMENT 1 - REPORTING SKILL';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Periode',
    'Std / Target',
    'Ach',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Keterangan',
    'Act Performance',
  ]);
  r += 1;

  const repSeen = new Set<string>();
  const semReportingEntries: SectionHeadReportingSkillEntry[] = [];
  for (const mNum of monthIndices) {
    if (mNum > upToMonth) continue;
    const mKpi = monthlyMap[MONTHS[mNum - 1]];
    for (const e of mKpi?.detail.reportingSkillEntries || []) {
      const k = `${e.title}|${e.periodLabel}`;
      if (!repSeen.has(k)) {
        repSeen.add(k);
        semReportingEntries.push(e);
      }
    }
  }
  const sysText =
    'Sistematika :\n1. Background\n2. Objective/Tujuan\n3. Metodologi\n4. Hasil Uji\n5. Analisa Pembahasan\n6. Conclusion\n7. Next Action';
  semReportingEntries.forEach((e, idx) => {
    const revPass = e.revisions < 2 ? 1 : 0;
    const sysPass = e.sistematikaOk ? 1 : 0;
    const entryPct = evaluateReportingSkillEntryPct(e) / 100;

    // Row 1: Revision check
    ws.getCell(r, startCol).value = idx + 1;
    ws.getCell(r, startCol + 1).value = e.title;
    ws.getCell(r, startCol + 2).value = e.pic;
    ws.getCell(r, startCol + 3).value = e.periodLabel;
    ws.getCell(r, startCol + 4).value = '<2 revisi';
    ws.getCell(r, startCol + 5).value = e.revisions;
    ws.getCell(r, startCol + 6).value = revPass;
    ws.getCell(r, startCol + 6).numFmt = '0.0%';
    ws.getCell(r, startCol + 7).value = revPass;
    ws.getCell(r, startCol + 8).value = entryPct;
    ws.getCell(r, startCol + 8).numFmt = '0%';
    if (idx === 0) {
      ws.getCell(r, startCol + 10).value = entryPct;
      ws.getCell(r, startCol + 10).numFmt = '0%';
    }
    applyBoxBorder(ws, r, startCol, r, startCol + 10);
    r += 1;

    // Row 2: Sistematika 7 poin
    ws.getCell(r, startCol).value = idx + 1;
    ws.getCell(r, startCol + 1).value = e.title;
    ws.getCell(r, startCol + 2).value = e.pic;
    ws.getCell(r, startCol + 3).value = e.periodLabel;
    ws.getCell(r, startCol + 4).value = sysText;
    ws.getCell(r, startCol + 5).value = e.sistematikaOk ? 'OK' : 'NOT OK';
    ws.getCell(r, startCol + 6).value = sysPass;
    ws.getCell(r, startCol + 6).numFmt = '0.0%';
    ws.getCell(r, startCol + 7).value = sysPass;
    applyBoxBorder(ws, r, startCol, r, startCol + 10);
    r += 1;
  });
  r += 1;

  // 3. IMPROVEMENT 2 - PENYELARASAN PERFORMANCE SR.STAFF sd MANAGER
  ws.getCell(r, startCol).value = '3. IMPROVEMENT 2 - PENYELARASAN PERFORMANCE SR.STAFF sd MANAGER';
  ws.getCell(r, startCol).font = { name: FONT_NAME, size: 9, bold: true };
  r += 1;

  styleDetailHeaderRow(ws, r, startCol, [
    'No',
    'INDIKATOR',
    'PIC',
    'Periode',
    'Std / Target',
    'Ach',
    '%-Ach',
    'Indeks',
    'Achievement per bulan',
    'Keterangan',
    'Act Performance',
  ]);
  r += 1;

  let alignGroupSeq = semester === 'H1' ? 1 : 7;
  for (const mNum of monthIndices) {
    if (mNum > upToMonth) continue;
    const monthShort = MONTHS[mNum - 1];
    const mLabel = IPP_MONTHS_ID[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const alignEntries: SectionHeadAlignmentEntry[] = mKpi?.detail.alignmentEntries || [];
    if (alignEntries.length === 0) continue;

    alignEntries.forEach((e, idx) => {
      const status = evaluateAlignmentEntryStatus(e);
      if (idx === 0) {
        ws.getCell(r, startCol).value = alignGroupSeq++;
      }
      ws.getCell(r, startCol + 1).value = e.label;
      ws.getCell(r, startCol + 2).value = e.pic || shUser.picKey;
      ws.getCell(r, startCol + 3).value = e.periodLabel || mLabel;
      ws.getCell(r, startCol + 4).value = e.targetDay ? (Number(e.targetDay) || e.targetDay) : '';
      ws.getCell(r, startCol + 5).value = e.actualDay ? (Number(e.actualDay) || e.actualDay) : '';
      if (status !== 'pending') {
        const pass = status === 'on-time' ? 1 : 0;
        ws.getCell(r, startCol + 6).value = pass;
        ws.getCell(r, startCol + 6).numFmt = '0%';
        ws.getCell(r, startCol + 7).value = pass;
        if (idx === 0 && mKpi?.metrics.penyelarasan.active) {
          ws.getCell(r, startCol + 8).value = Number(
            (mKpi.metrics.penyelarasan.actualPct / 100).toFixed(4)
          );
          ws.getCell(r, startCol + 8).numFmt = '0%';
          ws.getCell(r, startCol + 10).value = Number(
            (mKpi.metrics.penyelarasan.actualPct / 100).toFixed(4)
          );
          ws.getCell(r, startCol + 10).numFmt = '0%';
        }
      }
      applyBoxBorder(ws, r, startCol, r, startCol + 10);
      r += 1;
    });
  }

  return r;
}

export async function buildSectionHeadIPPWorkbook(
  options: SectionHeadIPPExportOptions
): Promise<{ workbook: ExcelJS.Workbook; filename: string }> {
  const { projects, manualKPIs, shUser, year, upToMonth, teamUsers } = options;
  const clampedMonth = Math.max(1, Math.min(12, Math.round(upToMonth || 12)));
  const section = (shUser.section === 'All' ? 'MTPP' : shUser.section) as WorkSection;
  const sectionLabel = getSectionDomainLabel(section);
  const managerName =
    options.managerName ||
    teamUsers.find((u) => u.role === 'Manager R&D')?.fullName ||
    'Diyah Tantri Fridahni';

  const monthlyMap = buildSectionHeadMonthlyKPI(
    projects,
    shUser,
    manualKPIs,
    year,
    teamUsers,
    MONTHS
  );
  const sectionClosedProjects = selectSectionClosedProjects(projects, section, year);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'HokBen R&D Synergy 2.0';
  wb.created = new Date();

  const ws = wb.addWorksheet('SH', {
    views: [{ showGridLines: true }],
  });

  // Column widths for left Scorecard (A..Z) + H1 detail band (AD..AN) + H2 detail band (AQ..BA)
  ws.getColumn(1).width = 2.5;
  ws.getColumn(2).width = 5;
  ws.getColumn(3).width = 14;
  ws.getColumn(4).width = 10;
  ws.getColumn(5).width = 4.5;
  ws.getColumn(6).width = 44;
  ws.getColumn(7).width = 10;
  ws.getColumn(8).width = 8;
  for (let c = 9; c <= 26; c++) {
    ws.getColumn(c).width = 9.5;
  }
  ws.getColumn(27).width = 3;
  ws.getColumn(28).width = 3;
  ws.getColumn(29).width = 3;

  const setDetailBandWidths = (baseCol: number) => {
    const widths = [5, 42, 14, 15, 11, 15, 9, 8, 12, 12, 18];
    widths.forEach((w, idx) => {
      ws.getColumn(baseCol + idx).width = w;
    });
  };
  const H1_START_COL = 30; // AD
  const H2_START_COL = 43; // AQ
  setDetailBandWidths(H1_START_COL);
  ws.getColumn(41).width = 3;
  ws.getColumn(42).width = 3;
  setDetailBandWidths(H2_START_COL);

  // Header Identity (Rows 1..7)
  ws.getCell('B1').value = 'PT. EKA BOGAINTI';
  ws.getCell('B1').font = { name: FONT_NAME, size: 9, bold: true };

  ws.getCell('B3').value = 'ACHIEVEMENT PERFORMANCE';
  ws.getCell('B3').font = { name: FONT_NAME, size: 12, bold: true };

  ws.getCell('B5').value = 'NAME';
  ws.getCell('F5').value = `: ${shUser.fullName}`;
  ws.getCell('B6').value = 'DEPARTMENT/POSITION';
  ws.getCell('F6').value = `: ${shUser.title || `${sectionLabel} SH`}`;
  ws.getCell('B7').value = 'NIK';
  ws.getCell('F7').value = `: ${shUser.nik || '-'}`;
  ['B5', 'B6', 'B7', 'F5', 'F6', 'F7'].forEach((ref) => {
    ws.getCell(ref).font = { name: FONT_NAME, size: 9.5, bold: ref.startsWith('F') };
  });

  // Left Scorecard Table 1: Jan–Jun (Rows 9..33)
  writeScorecardBlock(
    ws,
    9,
    ['Januari', 'Februari', 'Maret', 'April', 'May', 'June'],
    [1, 2, 3, 4, 5, 6],
    monthlyMap,
    clampedMonth,
    sectionLabel
  );

  // Left Scorecard Table 2: Jul–Des (Rows 35..59)
  writeScorecardBlock(
    ws,
    35,
    ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
    [7, 8, 9, 10, 11, 12],
    monthlyMap,
    clampedMonth,
    sectionLabel
  );

  // Pengesahan Block (Rows 62..67)
  ws.getCell('C62').value = 'Disusun oleh,';
  ws.getCell('C63').value = 'Section Head Product Research';
  ws.getCell('C67').value = shUser.fullName;
  ws.getCell('I62').value = 'Disetujui oleh,';
  ws.getCell('I63').value = 'Manager Product Research';
  ws.getCell('I67').value = managerName;
  ['C62', 'C63', 'C67', 'I62', 'I63', 'I67'].forEach((ref) => {
    ws.getCell(ref).font = {
      name: FONT_NAME,
      size: 9,
      bold: ref.endsWith('67'),
    };
  });

  // Right Side-by-Side Detail Bands: H1 (AD..AN) and H2 (AQ..BA)
  writeDetailBand({
    ws,
    startCol: H1_START_COL,
    semester: 'H1',
    monthNames: ['Januari', 'Feb', 'Maret', 'April', 'May', 'June'],
    monthIndices: [1, 2, 3, 4, 5, 6],
    year,
    upToMonth: clampedMonth,
    sectionLabel,
    shUser,
    teamUsers,
    sectionProjects: sectionClosedProjects,
    manualKPIs,
    monthlyMap,
  });

  writeDetailBand({
    ws,
    startCol: H2_START_COL,
    semester: 'H2',
    monthNames: ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
    monthIndices: [7, 8, 9, 10, 11, 12],
    year,
    upToMonth: clampedMonth,
    sectionLabel,
    shUser,
    teamUsers,
    sectionProjects: sectionClosedProjects,
    manualKPIs,
    monthlyMap,
  });

  const cleanName = shUser.fullName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const cleanNik = (shUser.nik || shUser.picKey).replace(/[^A-Za-z0-9]+/g, '');
  const monthUpper = IPP_MONTHS_ID[clampedMonth - 1].slice(0, 3).toUpperCase();
  const filename = `IPP_${cleanNik}_-_${cleanName}_-_PR_-_SECT_HEAD_-_JAN-${monthUpper}_${year}.xlsx`;

  writeSynergyMetaSheet(
    wb,
    sectionClosedProjects.map((proj) => {
      const kpiDate = resolveProjectKpiDate(proj) || proj.targetPenyelesaian || '';
      const monthKey =
        proj.ippMonth && /^\d{4}-\d{2}$/.test(proj.ippMonth)
          ? proj.ippMonth
          : kpiDate.length >= 7
          ? kpiDate.slice(0, 7)
          : '';
      return {
        projectId: proj.id,
        kodeProject: proj.kodeProject,
        namaProject: proj.namaProject,
        section: proj.section,
        year,
        monthKey,
        picKey: (proj.picKeys && proj.picKeys[0]) || shUser.picKey,
      };
    })
  );

  return { workbook: wb, filename };
}

export async function exportSectionHeadIPPToExcel(
  options: SectionHeadIPPExportOptions
): Promise<string> {
  const { workbook, filename } = await buildSectionHeadIPPWorkbook(options);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return filename;
}
