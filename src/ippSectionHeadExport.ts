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
  MONTHS,
  getEffectiveProjectStatus,
  getMonthSupportData,
  getProjectKPI,
  isValidISODate,
  resolveProjectCompletionDate,
  resolveProjectKpiDate,
} from './utils';
import { IPP_MONTHS_ID, writeSynergyMetaSheet } from './ippHelpers';
import { sanitizeWorkbookForExport } from './utils/excelSanitize';
import {
  SectionHeadMetricKey,
  SectionHeadMonthlyKPI,
  buildSectionHeadMonthlyKPI,
  evaluateAbsenteeismRowIndex,
  evaluateAlignmentEntryStatus,
  evaluateDisciplinaryRowIndex,
  evaluateReportingSkillEntryPct,
  evaluateSectionHeadBenefitScore,
  evaluateSectionHeadComplianceScore,
  getSectionHeadcountConfig,
  resolveSectionHeadComplianceSteps,
  selectSectionClosedProjects,
} from './sectionHeadKpi';
import { SECTION_LABELS } from './auth/users';
import {
  CLEAN_THIN_BORDER,
  CLEAN_TOTAL_BORDER,
  MTPP_EXCEL_THEME,
  SH_DETAIL_HEADER_YELLOW_BG,
  cleanSolidFill,
  getShMonthPastelFill,
} from './ippExcelTheme';

export interface SectionHeadIPPExportOptions {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  shUser: UserAccount;
  year: string;
  upToMonth: number;
  teamUsers: UserAccount[];
  managerName?: string;
}

interface DetailBandRefs {
  endRow: number;
  actPerfRefs: Partial<Record<SectionHeadMetricKey, Record<number, string>>>;
  q1DocRef?: string;
  q2DocRef?: string;
  q3DocRef?: string;
  q4DocRef?: string;
}

const FONT_NAME = MTPP_EXCEL_THEME.fontName;
const THIN_BORDER: Partial<ExcelJS.Borders> = CLEAN_THIN_BORDER;

const HEADER_BLUE_FILL: ExcelJS.Fill = cleanSolidFill(MTPP_EXCEL_THEME.headerBg);
const DETAIL_YELLOW_FILL: ExcelJS.Fill = cleanSolidFill(SH_DETAIL_HEADER_YELLOW_BG);
const TOTAL_PEACH_FILL: ExcelJS.Fill = cleanSolidFill(MTPP_EXCEL_THEME.totalBg);
const SUBHEADER_GRAY_FILL: ExcelJS.Fill = cleanSolidFill(MTPP_EXCEL_THEME.sectionStripBg);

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

function cellAddr(colNum: number, rowNum: number): string {
  return `${colLetter(colNum)}${rowNum}`;
}

function getSectionDomainLabel(section: WorkSection): string {
  if (section === 'MTPP') return 'Machine & Tools';
  return SECTION_LABELS[section] || section;
}

/**
 * Spec Modul D.3: Always export full Excel Date objects (YYYY-MM-DD) rather than bare day integers
 * so cross-month formula comparisons (`actualDate <= targetDate`) evaluate accurately in Excel.
 */
function isoToExcelDate(isoDate?: string): Date | string {
  if (!isoDate || !isValidISODate(isoDate)) return '';
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function setFormulaCell(
  cell: ExcelJS.Cell,
  formula: string,
  result: number | string,
  numFmt?: string
) {
  cell.value = { formula, result };
  if (numFmt) cell.numFmt = numFmt;
}

function safeMerge(
  ws: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number
) {
  if (r2 > r1 || c2 > c1) {
    ws.mergeCells(r1, c1, r2, c2);
  }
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

function estimateWrappedRowHeight(
  texts: Array<{ value: unknown; colWidth: number }>,
  minHeight = 19,
  lineHeight = 13.5
): number {
  let maxLines = 1;
  for (const item of texts) {
    if (typeof item.value !== 'string' || !item.value) continue;
    const widthChars = Math.max(8, Math.floor(item.colWidth - 2));
    let lines = 0;
    for (const part of item.value.split('\n')) {
      lines += Math.max(1, Math.ceil(part.length / widthChars));
    }
    if (lines > maxLines) maxLines = lines;
  }
  return Math.max(minHeight, Math.ceil(maxLines * lineHeight + 6));
}

function writeDetailSectionTitle(
  ws: ExcelJS.Worksheet,
  r: number,
  startCol: number,
  text: string,
  font: Partial<ExcelJS.Font>,
  rowHeight = 19
) {
  safeMerge(ws, r, startCol, r, startCol + 10);
  const cell = ws.getCell(r, startCol);
  cell.value = text;
  cell.font = { name: FONT_NAME, ...font };
  cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  ws.getRow(r).height = Math.max(ws.getRow(r).height || 0, rowHeight);
}

interface DetailRowStyleOptions {
  /** Column offsets (0..10) that should be left-aligned (default: [1] and notesColOffset) */
  leftOffsets?: number[];
  /** Column offsets (0..10) that should be right-aligned (e.g., currency Rp columns) */
  rightOffsets?: number[];
  /** Column offsets (0..10) that should be bold */
  boldOffsets?: number[];
  /** Optional subtle fill for header/group rows (overrides all columns) */
  rowFill?: ExcelJS.Fill;
  /** Optional 1-based month number (1..12) to apply soft pastel shading on data columns (No..Indeks) */
  monthNum?: number;
  /** Last column offset (inclusive) to receive monthly pastel fill (default: 7 = Indeks) */
  pastelMaxOffset?: number;
  /** Minimum row height */
  minHeight?: number;
}

function styleDetailDataRow(
  ws: ExcelJS.Worksheet,
  r: number,
  startCol: number,
  opts: DetailRowStyleOptions = {}
) {
  const leftSet = new Set(opts.leftOffsets ?? [1, 10]);
  const rightSet = new Set(opts.rightOffsets ?? []);
  const boldSet = new Set(opts.boldOffsets ?? []);
  const colWidths = [5, 42, 14, 15, 13, 15, 9, 8, 12, 14, 18];
  const wrapCandidates: Array<{ value: unknown; colWidth: number }> = [];
  const monthFill = opts.monthNum ? getShMonthPastelFill(opts.monthNum) : undefined;
  const pastelMaxOffset = opts.pastelMaxOffset ?? 7;

  for (let offset = 0; offset <= 10; offset++) {
    const cell = ws.getCell(r, startCol + offset);
    const existingBold = Boolean(cell.font?.bold);
    cell.font = {
      name: FONT_NAME,
      size: 8.5,
      bold: existingBold || boldSet.has(offset),
      color: cell.font?.color || { argb: 'FF0F172A' },
    };
    const horizontal: ExcelJS.Alignment['horizontal'] = rightSet.has(offset)
      ? 'right'
      : leftSet.has(offset)
      ? 'left'
      : 'center';
    cell.alignment = { horizontal, vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER;
    if (opts.rowFill) {
      cell.fill = opts.rowFill;
    } else if (monthFill && offset <= pastelMaxOffset) {
      cell.fill = monthFill;
    }
    if (typeof cell.value === 'string' && cell.value.length > 0) {
      wrapCandidates.push({ value: cell.value, colWidth: colWidths[offset] || 14 });
    }
  }

  const computedHeight = estimateWrappedRowHeight(wrapCandidates, opts.minHeight ?? 19);
  const currentHeight = ws.getRow(r).height || 0;
  ws.getRow(r).height = Math.max(currentHeight, computedHeight);
}

function writeScorecardBlock(
  ws: ExcelJS.Worksheet,
  startRow: number,
  semester: 'H1' | 'H2',
  monthNames: readonly string[],
  monthIndices1Based: number[],
  monthlyMap: Record<string, SectionHeadMonthlyKPI>,
  upToMonth: number,
  sectionLabel: string,
  detailRefs: DetailBandRefs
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
    ws.getRow(r).height = Math.max(ws.getRow(r).height || 0, 18);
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
    metricKey?: SectionHeadMetricKey;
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
    const paramWidth = def.code ? 44 : 48.5;
    ws.getRow(r).height = Math.max(
      ws.getRow(r).height || 0,
      estimateWrappedRowHeight([{ value: def.label, colWidth: paramWidth }], 18, 13)
    );

    if (def.code) {
      ws.getCell(r, 5).value = def.code;
      ws.getCell(r, 5).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(r, 5).font = { name: FONT_NAME, size: 8.5, bold: Boolean(def.isHeader) };
      ws.getCell(r, 6).value = def.label;
      ws.getCell(r, 6).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getCell(r, 6).font = { name: FONT_NAME, size: 8.5, bold: Boolean(def.isHeader) };
    } else {
      ws.mergeCells(r, 5, r, 6);
      ws.getCell(r, 5).value = def.label;
      ws.getCell(r, 5).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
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

        const detailRef = detailRefs.actPerfRefs[def.metricKey!]?.[mNum];
        const isH2Q4DocFallback =
          def.metricKey === 'documentation' &&
          semester === 'H2' &&
          mNum >= 10 &&
          Boolean(detailRefs.q3DocRef && detailRefs.q4DocRef);

        if (mNum <= upToMonth) {
          const isActive = Boolean(metricCell && metricCell.active);
          const actualDecimal = isActive ? Number((metricCell!.actualPct / 100).toFixed(6)) : '';
          const achDecimal = isActive ? Number((metricCell!.achPct / 100).toFixed(6)) : '';
          const valRounded = isActive ? Number(metricCell!.value.toFixed(2)) : '';

          if (isH2Q4DocFallback) {
            // Spec Modul E.3: Q4 Documentation falls back to Q3 when Q4 audit is empty
            setFormulaCell(
              actCell,
              `IF(${detailRefs.q4DocRef}="",${detailRefs.q3DocRef},${detailRefs.q4DocRef})`,
              actualDecimal,
              '0.00%'
            );
            setFormulaCell(
              achCell,
              `IF(${actColL}${r}="","",MIN(1,${actColL}${r}/$H${r}))`,
              achDecimal,
              '0.00%'
            );
            setFormulaCell(
              valCell,
              `IF(${achColL}${r}="","",${achColL}${r}*$G${r}*${catWeightRef}*100)`,
              valRounded,
              '0.00'
            );
          } else if (detailRef) {
            // Spec Modul E.1: Dynamic cell reference to detail table Act Performance
            setFormulaCell(
              actCell,
              `IF(${detailRef}="","",${detailRef})`,
              actualDecimal,
              '0.00%'
            );
            setFormulaCell(
              achCell,
              `IF(${actColL}${r}="","",MIN(1,${actColL}${r}/$H${r}))`,
              achDecimal,
              '0.00%'
            );
            setFormulaCell(
              valCell,
              `IF(${achColL}${r}="","",${achColL}${r}*$G${r}*${catWeightRef}*100)`,
              valRounded,
              '0.00'
            );
          } else if (isActive) {
            actCell.value = actualDecimal;
            actCell.numFmt = '0.00%';
            setFormulaCell(
              achCell,
              `IF(${actColL}${r}="","",MIN(1,${actColL}${r}/$H${r}))`,
              achDecimal,
              '0.00%'
            );
            setFormulaCell(
              valCell,
              `IF(${achColL}${r}="","",${achColL}${r}*$G${r}*${catWeightRef}*100)`,
              valRounded,
              '0.00'
            );
          }
        }

        [actCell, achCell, valCell].forEach((c, ci) => {
          c.font = { name: FONT_NAME, size: 8.5, bold: ci === 2 };
          c.alignment = { horizontal: 'center', vertical: 'middle' };
        });
      });
    }
  }

  // TOTAL row (Spec Modul E.1: guarded SUM over active Value cells)
  ws.getRow(totalRow).height = Math.max(ws.getRow(totalRow).height || 0, 20);
  ws.mergeCells(totalRow, 2, totalRow, 3);
  ws.getCell(totalRow, 2).value = 'TOTAL';
  ws.getCell(totalRow, 2).font = { name: FONT_NAME, size: 9, bold: true };
  ws.getCell(totalRow, 2).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.getCell(totalRow, 4).value = 1;
  ws.getCell(totalRow, 4).numFmt = '0%';
  ws.getCell(totalRow, 4).font = { name: FONT_NAME, size: 9, bold: true };
  ws.getCell(totalRow, 4).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(totalRow, 5, totalRow, 8);
  ws.getCell(totalRow, 5).alignment = { horizontal: 'center', vertical: 'middle' };

  monthIndices1Based.forEach((mNum, idx) => {
    const baseCol = 9 + idx * 3;
    const valCol = baseCol + 2;
    const valColL = colLetter(valCol);
    const monthShort = MONTHS[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    // Merge the 2 empty Actual/% Ach cells under each month on the TOTAL row so layout is crisp
    ws.mergeCells(totalRow, baseCol, totalRow, baseCol + 1);
    const totalCell = ws.getCell(totalRow, valCol);
    if (mNum <= upToMonth && mKpi && mKpi.totalScoreExact > 0) {
      setFormulaCell(
        totalCell,
        `IF(COUNT(${valColL}${goalsStartRow}:${valColL}${behaviorEndRow})=0,"",SUM(${valColL}${goalsStartRow}:${valColL}${behaviorEndRow}))`,
        mKpi.totalScoreExact,
        '0.00'
      );
      totalCell.fill = TOTAL_PEACH_FILL;
    }
    totalCell.font = { name: FONT_NAME, size: 9, bold: true };
    totalCell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  applyBoxBorder(ws, goalsStartRow, 2, totalRow, 26);
  for (let c = 2; c <= 26; c++) {
    const cell = ws.getCell(totalRow, c);
    cell.fill = TOTAL_PEACH_FILL;
    cell.border = CLEAN_TOTAL_BORDER;
  }
}

interface DetailBandContext {
  ws: ExcelJS.Worksheet;
  startCol: number;
  semester: 'H1' | 'H2';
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
  ws.getRow(rowNum).height = Math.max(ws.getRow(rowNum).height || 0, 24);
  headers.forEach((h, i) => {
    const cell = ws.getCell(rowNum, startCol + i);
    cell.value = h;
    cell.fill = DETAIL_YELLOW_FILL;
    cell.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER;
  });
}

function createDetailBandWriters(ctx: DetailBandContext) {
  const {
    ws,
    startCol,
    semester,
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

  const actPerfRefs: Partial<Record<SectionHeadMetricKey, Record<number, string>>> = {};
  const setActRef = (key: SectionHeadMetricKey, mNum: number, ref: string) => {
    if (!actPerfRefs[key]) actPerfRefs[key] = {};
    actPerfRefs[key]![mNum] = ref;
  };

  const periodTitle =
    semester === 'H1' ? `PERIODE JANUARY - JUNE ${year}` : `PERIODE JULY - DECEMBER ${year}`;
  const firstMonthSample = monthlyMap[MONTHS[monthIndices[0] - 1]];
  const baseHeadConfig = getSectionHeadcountConfig(shUser, teamUsers);
  const effHeadcountWeight =
    firstMonthSample?.detail.headcountWeight || baseHeadConfig.headcountWeight;
  const effStdProductivity =
    firstMonthSample?.detail.stdProductivity || baseHeadConfig.stdProductivity;

  // Shared cross-section coordinates inside this semester band
  let tlDataStartRow = 0;
  let tlDataEndRow = -1;
  let q1DocRef: string | undefined;
  let q2DocRef: string | undefined;
  let q3DocRef: string | undefined;
  let q4DocRef: string | undefined;

  const writeBanner = (): number => {
    let r = 3;

    writeDetailSectionTitle(ws, r, startCol, 'DEFINISI PARAMETER', { size: 10, bold: true }, 20);
    r += 2;

    writeDetailSectionTitle(ws, r, startCol, 'BUSINESS RESULT', { size: 9.5, bold: true }, 19);
    r += 1;

    writeDetailSectionTitle(
      ws,
      r,
      startCol,
      `1. Effectiveness of ${sectionLabel} Research Improvement Project-machine & tools, Packaging`,
      { size: 9, bold: true },
      19
    );
    r += 1;

    writeDetailSectionTitle(ws, r, startCol, periodTitle, { size: 8.5, italic: true }, 18);
    r += 1;

    writeDetailSectionTitle(ws, r, startCol, 'TOOLS', { size: 8.5, bold: true }, 18);
    r += 1;

    return r;
  };

  // Single Source of Truth: exact Completed projects per month in this semester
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

  // =========================================================================
  // 1A. TIMELINE ACCURACY
  // =========================================================================
  const write1ATimeline = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(ws, r, startCol, 'A. TIMELINE ACCURACY', { size: 9, bold: true }, 19);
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

  tlDataStartRow = r;
  let seq = 1;
  const tlMonRefs: string[] = [];
  for (const grp of semProjectsByMonth) {
    const mLabel = IPP_MONTHS_ID[grp.mNum - 1];
    const mKpi = monthlyMap[grp.monthShort];
    if (grp.projects.length === 0) continue;

    const monthStartRow = r;
    const monthEndRow = r + grp.projects.length - 1;
    const monthOnTimeAvg =
      grp.projects.reduce((acc, p) => acc + getProjectKPI(p).timeline, 0) / grp.projects.length;
    const monRef = cellAddr(startCol + 8, monthStartRow);
    tlMonRefs.push(monRef);

    grp.projects.forEach((p, idx) => {
      const kpi = getProjectKPI(p);
      const refTarget = p.initialTargetDate || p.targetPenyelesaian;
      const actualComp = resolveProjectCompletionDate(p);
      const pass = kpi.timeline >= 100 ? 1 : 0;

      const stdRef = cellAddr(startCol + 3, r);
      const achRef = cellAddr(startCol + 5, r);
      const pctRef = cellAddr(startCol + 6, r);
      const idxColL = colLetter(startCol + 7);

      ws.getCell(r, startCol).value = seq++;
      ws.getCell(r, startCol + 1).value = p.namaProject;
      ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
      const stdCell = ws.getCell(r, startCol + 3);
      stdCell.value = isoToExcelDate(refTarget);
      if (stdCell.value instanceof Date) stdCell.numFmt = 'dd-mmm-yy';
      ws.getCell(r, startCol + 4).value = mLabel;
      const achCell = ws.getCell(r, startCol + 5);
      achCell.value = isoToExcelDate(actualComp);
      if (achCell.value instanceof Date) achCell.numFmt = 'dd-mmm-yy';

      setFormulaCell(
        ws.getCell(r, startCol + 6),
        `IF(OR(ISBLANK(${achRef}),ISBLANK(${stdRef})),"",IF(${achRef}<=${stdRef},1,0))`,
        pass,
        '0%'
      );
      setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, pass);

      if (idx === 0) {
        setFormulaCell(
          ws.getCell(r, startCol + 8),
          `IF(COUNT(${idxColL}${monthStartRow}:${idxColL}${monthEndRow})=0,"",AVERAGE(${idxColL}${monthStartRow}:${idxColL}${monthEndRow}))`,
          Number((monthOnTimeAvg / 100).toFixed(4)),
          '0%'
        );
        const actRef = cellAddr(startCol + 9, r);
        setFormulaCell(
          ws.getCell(r, startCol + 9),
          `IF(COUNT(${tlMonRefs.join(',')})=0,"",AVERAGE(${tlMonRefs.join(',')}))`,
          Number(((mKpi?.metrics.timeline.actualPct || 0) / 100).toFixed(4)),
          '0.00%'
        );
        setActRef('timeline', grp.mNum, actRef);
      }
      ws.getCell(r, startCol + 10).value = '';
      styleDetailDataRow(ws, r, startCol, {
        leftOffsets: [1, 10],
        boldOffsets: idx === 0 ? [8, 9] : [],
        monthNum: grp.mNum,
      });
      r += 1;
    });
    safeMerge(ws, monthStartRow, startCol + 8, monthEndRow, startCol + 8);
    safeMerge(ws, monthStartRow, startCol + 9, monthEndRow, startCol + 9);
  }
  tlDataEndRow = r - 1;
  return r;
  };

  // =========================================================================
  // 1B. PROJECT COST (Unlimited dynamic rows — supports 18+ H1 & 23+ H2)
  // =========================================================================
  const write1BProjectCost = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(ws, r, startCol, `B. ${sectionLabel.toUpperCase()} PROJECT COST`, { size: 9, bold: true }, 19);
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
  const costMonRefs: string[] = [];
  for (const mNum of monthIndices) {
    if (mNum > upToMonth) continue;
    const monthShort = MONTHS[mNum - 1];
    const mLabel = IPP_MONTHS_ID[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const costItems: SectionHeadProjectCostItem[] = mKpi?.detail.projectCostItems || [];
    if (costItems.length === 0) continue;

    const monthStartRow = r;
    const monthEndRow = r + costItems.length - 1;
    const passAvg =
      costItems.reduce((acc, item) => {
        const b = Number(item.budget || 0);
        const a = Number(item.actualCost || 0);
        return acc + ((b > 0 ? a <= b : a === 0) ? 1 : 0);
      }, 0) / costItems.length;
    costMonRefs.push(cellAddr(startCol + 8, monthStartRow));

    costItems.forEach((item, idx) => {
      const budget = Number(item.budget || 0);
      const actual = Number(item.actualCost || 0);
      const pass = (budget > 0 ? actual <= budget : actual === 0) ? 1 : 0;
      const stdRef = cellAddr(startCol + 3, r);
      const achRef = cellAddr(startCol + 5, r);
      const pctRef = cellAddr(startCol + 6, r);
      const idxColL = colLetter(startCol + 7);

      ws.getCell(r, startCol).value = costSeq++;
      ws.getCell(r, startCol + 1).value = item.projectName;
      ws.getCell(r, startCol + 2).value = item.pic;
      ws.getCell(r, startCol + 3).value = budget;
      ws.getCell(r, startCol + 3).numFmt = '"Rp"#,##0.00';
      ws.getCell(r, startCol + 4).value = mLabel;
      ws.getCell(r, startCol + 5).value = actual;
      ws.getCell(r, startCol + 5).numFmt = '"Rp"#,##0.00';

      setFormulaCell(
        ws.getCell(r, startCol + 6),
        `IF(AND(ISBLANK(${stdRef}),ISBLANK(${achRef})),"",IF(${stdRef}>0,IF(${achRef}<=${stdRef},1,0),IF(${achRef}=0,1,0)))`,
        pass,
        '0%'
      );
      setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, pass);

      if (idx === 0) {
        setFormulaCell(
          ws.getCell(r, startCol + 8),
          `IF(COUNT(${idxColL}${monthStartRow}:${idxColL}${monthEndRow})=0,"",AVERAGE(${idxColL}${monthStartRow}:${idxColL}${monthEndRow}))`,
          Number(passAvg.toFixed(4)),
          '0%'
        );
        const actRef = cellAddr(startCol + 10, r);
        setFormulaCell(
          ws.getCell(r, startCol + 10),
          `IF(COUNT(${costMonRefs.join(',')})=0,"",AVERAGE(${costMonRefs.join(',')}))`,
          Number(((mKpi?.metrics.projectCost.actualPct || 0) / 100).toFixed(4)),
          '0.00%'
        );
        setActRef('projectCost', mNum, actRef);
      }
      ws.getCell(r, startCol + 9).value = item.note || '';
      styleDetailDataRow(ws, r, startCol, {
        leftOffsets: [1, 9],
        rightOffsets: [3, 5],
        boldOffsets: idx === 0 ? [8, 10] : [],
        monthNum: mNum,
      });
      r += 1;
    });
    safeMerge(ws, monthStartRow, startCol + 8, monthEndRow, startCol + 8);
    safeMerge(ws, monthStartRow, startCol + 10, monthEndRow, startCol + 10);
  }
  return r;
  };

  // =========================================================================
  // 1C. IMPROVEMENT BENEFIT LEVEL (Spec Modul C)
  // =========================================================================
  const write1CBenefit = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(ws, r, startCol, 'C. IMPROVEMENT BENEFIT LEVEL', { size: 9, bold: true }, 19);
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
  const benMonRefs: string[] = [];
  for (const grp of semProjectsByMonth) {
    const mLabel = IPP_MONTHS_ID[grp.mNum - 1];
    const mKpi = monthlyMap[grp.monthShort];
    if (grp.projects.length === 0) continue;

    const monthStartRow = r;
    const monthEndRow = r + grp.projects.length - 1;
    const evals = grp.projects.map((p) => evaluateSectionHeadBenefitScore(p));
    const activeEvals = evals.filter((e) => e.active);
    const monthBenAvg =
      activeEvals.length > 0
        ? activeEvals.reduce((acc, e) => acc + e.score, 0) / activeEvals.length
        : 0;
    benMonRefs.push(cellAddr(startCol + 8, monthStartRow));

    grp.projects.forEach((p, idx) => {
      const ev = evals[idx];
      const pass = ev.active ? (ev.score >= 100 ? 1 : 0) : '';
      const achRef = cellAddr(startCol + 5, r);
      const pctRef = cellAddr(startCol + 6, r);
      const idxColL = colLetter(startCol + 7);

      ws.getCell(r, startCol).value = benSeq++;
      ws.getCell(r, startCol + 1).value = p.namaProject;
      ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
      ws.getCell(r, startCol + 3).value = 'Applicable';
      ws.getCell(r, startCol + 4).value = mLabel;
      ws.getCell(r, startCol + 5).value = ev.displayLabel;

      setFormulaCell(
        ws.getCell(r, startCol + 6),
        `IF(TRIM(${achRef})="","",IF(OR(ISNUMBER(SEARCH("tidak tercapai",LOWER(${achRef}))),ISNUMBER(SEARCH("not acceptable",LOWER(${achRef}))),ISNUMBER(SEARCH("rejected",LOWER(${achRef}))),ISNUMBER(SEARCH("gagal",LOWER(${achRef})))),0,1))`,
        pass,
        '0%'
      );
      setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, pass);

      if (idx === 0) {
        setFormulaCell(
          ws.getCell(r, startCol + 8),
          `IF(COUNT(${idxColL}${monthStartRow}:${idxColL}${monthEndRow})=0,"",AVERAGE(${idxColL}${monthStartRow}:${idxColL}${monthEndRow}))`,
          activeEvals.length > 0 ? Number((monthBenAvg / 100).toFixed(4)) : '',
          '0%'
        );
        const actRef = cellAddr(startCol + 9, r);
        setFormulaCell(
          ws.getCell(r, startCol + 9),
          `IF(COUNT(${benMonRefs.join(',')})=0,"",AVERAGE(${benMonRefs.join(',')}))`,
          Number(((mKpi?.metrics.benefit.actualPct || 0) / 100).toFixed(4)),
          '0.00%'
        );
        setActRef('benefit', grp.mNum, actRef);
      }
      ws.getCell(r, startCol + 10).value = '';
      styleDetailDataRow(ws, r, startCol, {
        leftOffsets: [1, 10],
        boldOffsets: idx === 0 ? [8, 9] : [],
        monthNum: grp.mNum,
      });
      r += 1;
    });
    safeMerge(ws, monthStartRow, startCol + 8, monthEndRow, startCol + 8);
    safeMerge(ws, monthStartRow, startCol + 9, monthEndRow, startCol + 9);
  }
  return r;
  };

  // =========================================================================
  // 2A. DISCIPLINARY & ABSENTEEISM LEVEL
  // =========================================================================
  const write2ADisciplinary = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(ws, r, startCol, 'A. DISCIPLINARY & ABSENTEEISM LEVEL*', { size: 9, bold: true }, 19);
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

  const discSubBlockRefs: string[] = [];
  for (const mNum of monthIndices) {
    if (mNum > upToMonth) continue;
    const monthShort = MONTHS[mNum - 1];
    const mLabel = IPP_MONTHS_ID[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const entries: SectionHeadDisciplinaryEntry[] =
      mKpi?.detail.disciplinaryEntries && mKpi.detail.disciplinaryEntries.length > 0
        ? mKpi.detail.disciplinaryEntries
        : baseHeadConfig.allMemberPicKeys.map((pk) => ({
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

    const discStartRow = r;
    const discEndRow = r + entries.length - 1;
    const absStartRow = discEndRow + 1;
    const absEndRow = absStartRow + entries.length - 1;
    const idxColL = colLetter(startCol + 7);

    discSubBlockRefs.push(cellAddr(startCol + 8, discStartRow));
    discSubBlockRefs.push(cellAddr(startCol + 8, absStartRow));

    entries.forEach((e, idx) => {
      const dIdx = evaluateDisciplinaryRowIndex(e);
      const achRef = cellAddr(startCol + 5, r);
      const pctRef = cellAddr(startCol + 6, r);

      if (idx === 0) {
        ws.getCell(r, startCol).value = 1;
        ws.getCell(r, startCol + 1).value = 'DISCIPLINARY';
        setFormulaCell(
          ws.getCell(r, startCol + 8),
          `IF(COUNT(${idxColL}${discStartRow}:${idxColL}${discEndRow})=0,"",AVERAGE(${idxColL}${discStartRow}:${idxColL}${discEndRow}))`,
          discAvg !== null ? Number(discAvg.toFixed(4)) : '',
          '0%'
        );
        const actRef = cellAddr(startCol + 9, r);
        setFormulaCell(
          ws.getCell(r, startCol + 9),
          `IF(COUNT(${discSubBlockRefs.join(',')})=0,"",AVERAGE(${discSubBlockRefs.join(',')}))`,
          mKpi?.metrics.disciplinary.active
            ? Number((mKpi.metrics.disciplinary.actualPct / 100).toFixed(4))
            : '',
          '0.00%'
        );
        setActRef('disciplinary', mNum, actRef);
      }
      ws.getCell(r, startCol + 2).value = e.picKey;
      ws.getCell(r, startCol + 3).value = '<2';
      ws.getCell(r, startCol + 4).value = mLabel;
      if (e.lateCount !== null && e.lateCount !== undefined) {
        ws.getCell(r, startCol + 5).value = e.lateCount;
        setFormulaCell(
          ws.getCell(r, startCol + 6),
          `IF(ISBLANK(${achRef}),"",IF(${achRef}<2,1,0))`,
          dIdx ?? '',
          '0%'
        );
        setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, dIdx ?? '');
      } else if (dIdx !== null) {
        ws.getCell(r, startCol + 6).value = dIdx;
        ws.getCell(r, startCol + 6).numFmt = '0%';
        setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, dIdx);
      } else {
        setFormulaCell(
          ws.getCell(r, startCol + 6),
          `IF(ISBLANK(${achRef}),"",IF(${achRef}<2,1,0))`,
          '',
          '0%'
        );
        setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, '');
      }
      styleDetailDataRow(ws, r, startCol, {
        leftOffsets: [10],
        boldOffsets: idx === 0 ? [1, 8, 9] : [],
        monthNum: mNum,
      });
      r += 1;
    });
    safeMerge(ws, discStartRow, startCol, discEndRow, startCol);
    safeMerge(ws, discStartRow, startCol + 1, discEndRow, startCol + 1);
    safeMerge(ws, discStartRow, startCol + 4, discEndRow, startCol + 4);
    safeMerge(ws, discStartRow, startCol + 8, discEndRow, startCol + 8);

    entries.forEach((e, idx) => {
      const aIdx = evaluateAbsenteeismRowIndex(e);
      const achRef = cellAddr(startCol + 5, r);
      const pctRef = cellAddr(startCol + 6, r);

      if (idx === 0) {
        ws.getCell(r, startCol).value = 2;
        ws.getCell(r, startCol + 1).value = 'ABSENTEEISM';
        setFormulaCell(
          ws.getCell(r, startCol + 8),
          `IF(COUNT(${idxColL}${absStartRow}:${idxColL}${absEndRow})=0,"",AVERAGE(${idxColL}${absStartRow}:${idxColL}${absEndRow}))`,
          absAvg !== null ? Number(absAvg.toFixed(4)) : '',
          '0%'
        );
      }
      ws.getCell(r, startCol + 2).value = e.picKey;
      ws.getCell(r, startCol + 3).value = 0;
      ws.getCell(r, startCol + 4).value = mLabel;
      if (e.absentCount !== null && e.absentCount !== undefined) {
        ws.getCell(r, startCol + 5).value = e.absentCount;
        setFormulaCell(
          ws.getCell(r, startCol + 6),
          `IF(ISBLANK(${achRef}),"",IF(${achRef}<=0,1,0))`,
          aIdx ?? '',
          '0%'
        );
        setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, aIdx ?? '');
      } else if (aIdx !== null) {
        ws.getCell(r, startCol + 6).value = aIdx;
        ws.getCell(r, startCol + 6).numFmt = '0%';
        setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, aIdx);
      } else {
        setFormulaCell(
          ws.getCell(r, startCol + 6),
          `IF(ISBLANK(${achRef}),"",IF(${achRef}<=0,1,0))`,
          '',
          '0%'
        );
        setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, '');
      }
      styleDetailDataRow(ws, r, startCol, {
        leftOffsets: [10],
        boldOffsets: idx === 0 ? [1, 8] : [],
        monthNum: mNum,
      });
      r += 1;
    });
    safeMerge(ws, absStartRow, startCol, absEndRow, startCol);
    safeMerge(ws, absStartRow, startCol + 1, absEndRow, startCol + 1);
    safeMerge(ws, absStartRow, startCol + 4, absEndRow, startCol + 4);
    safeMerge(ws, absStartRow, startCol + 8, absEndRow, startCol + 8);
    // Merge Act Performance across the full month block (Disciplinary + Absenteeism)
    safeMerge(ws, discStartRow, startCol + 9, absEndRow, startCol + 9);
  }
  return r;
  };

  // =========================================================================
  // 2B. PRODUCTIVITY LEVEL (Spec Modul A.3: COUNTIF directly from 1A Timeline!)
  // =========================================================================
  const write2BProductivity = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(ws, r, startCol, 'B. PRODUCTIVITY LEVEL', { size: 9, bold: true }, 19);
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

  const prodStartRow = r;
  const tlBulanColL = colLetter(startCol + 4);
  const prodMonColL = colLetter(startCol + 8);
  const hasTimelineRows = tlDataEndRow >= tlDataStartRow;

  monthIndices.forEach((mNum, idx) => {
    const monthShort = MONTHS[mNum - 1];
    // Use IPP_MONTHS_ID so Bulan matches 1A. Timeline Accuracy identically for COUNTIF!
    const mLabel = IPP_MONTHS_ID[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const d = mKpi?.detail;
    const rowStd = d?.stdProductivity ?? effStdProductivity;
    const rowHc = d?.headcountWeight ?? effHeadcountWeight;

    const stdRef = cellAddr(startCol + 3, r);
    const bulRef = cellAddr(startCol + 4, r);
    const achRef = cellAddr(startCol + 5, r);
    const pctRef = cellAddr(startCol + 6, r);
    const idxRef = cellAddr(startCol + 7, r);
    const actRef = cellAddr(startCol + 9, r);

    ws.getCell(r, startCol).value = idx + 1;
    ws.getCell(r, startCol + 1).value = 'Productivity level';
    ws.getCell(r, startCol + 2).value = baseHeadConfig.allMemberPicKeys.join(', ');
    ws.getCell(r, startCol + 3).value = rowStd;
    ws.getCell(r, startCol + 4).value = mLabel;

    if (mNum <= upToMonth && d && d.closedProjectsCount > 0) {
      const pass = d.actualProductivity >= rowStd ? 1 : 0;
      if (hasTimelineRows) {
        const countExpr = `COUNTIF($${tlBulanColL}$${tlDataStartRow}:$${tlBulanColL}$${tlDataEndRow},${bulRef})`;
        setFormulaCell(
          ws.getCell(r, startCol + 5),
          `IF(${countExpr}=0,"",ROUND(${countExpr}/${rowHc},2))`,
          d.actualProductivity,
          '0.00'
        );
      } else {
        ws.getCell(r, startCol + 5).value = d.actualProductivity;
        ws.getCell(r, startCol + 5).numFmt = '0.00';
      }
      setFormulaCell(
        ws.getCell(r, startCol + 6),
        `IF(${achRef}="","",IF(${achRef}>=${stdRef},1,0))`,
        pass,
        '0%'
      );
      setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, pass);
      setFormulaCell(ws.getCell(r, startCol + 8), `IF(${idxRef}="","",${idxRef})`, pass, '0%');
      setFormulaCell(
        ws.getCell(r, startCol + 9),
        `IF(COUNT(${prodMonColL}${prodStartRow}:${prodMonColL}${r})=0,"",AVERAGE(${prodMonColL}${prodStartRow}:${prodMonColL}${r}))`,
        Number(((mKpi?.metrics.productivity.actualPct || 0) / 100).toFixed(4)),
        '0.00%'
      );
      setActRef('productivity', mNum, actRef);
    }
    styleDetailDataRow(ws, r, startCol, {
      leftOffsets: [1, 10],
      boldOffsets: [8, 9],
      monthNum: mNum,
    });
    r += 1;
  });
  writeDetailSectionTitle(
    ws,
    r,
    startCol,
    `Std Productivitas : ${baseHeadConfig.staffPicKeys.length * 3}/${effHeadcountWeight} = ${effStdProductivity}`,
    { size: 8, italic: true },
    17
  );
  return r + 1;
  };

  // =========================================================================
  // 2C. IMPROVEMENT LEVEL (KAIZEN)
  // =========================================================================
  const write2CImprovement = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(ws, r, startCol, 'C. IMPROVEMENT LEVEL', { size: 9, bold: true }, 19);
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
  const impMonRefs: string[] = [];
  for (const mNum of monthIndices) {
    if (mNum > upToMonth) continue;
    const monthShort = MONTHS[mNum - 1];
    const mLabel = IPP_MONTHS_ID[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const kaizens = mKpi?.detail.teamKaizens || [];
    if (kaizens.length === 0) continue;

    const monthStartRow = r;
    const monthEndRow = r + kaizens.length - 1;
    const idxColL = colLetter(startCol + 7);
    const shOverride = getMonthSupportData(manualKPIs, shUser.picKey, year, monthShort)?.sectionHead
      ?.improvementActualOverride;
    const hasOverride = typeof shOverride === 'number' && Number.isFinite(shOverride) && shOverride > 0;
    impMonRefs.push(cellAddr(startCol + 8, monthStartRow));

    kaizens.forEach((kz, idx) => {
      const stdRef = cellAddr(startCol + 4, r);
      const achRef = cellAddr(startCol + 5, r);
      const pctRef = cellAddr(startCol + 6, r);

      ws.getCell(r, startCol).value = impSeq++;
      ws.getCell(r, startCol + 1).value = kz.impact ? `${kz.desc}\n${kz.impact}` : kz.desc;
      ws.getCell(r, startCol + 2).value = kz.picKey;
      ws.getCell(r, startCol + 3).value = mLabel;
      ws.getCell(r, startCol + 4).value = 1;
      ws.getCell(r, startCol + 5).value = 1;
      setFormulaCell(
        ws.getCell(r, startCol + 6),
        `IF(ISBLANK(${achRef}),"",IF(${stdRef}>0,${achRef}/${stdRef},1))`,
        1,
        '0%'
      );
      setFormulaCell(
        ws.getCell(r, startCol + 7),
        `IF(${pctRef}="","",IF(${pctRef}>=1,1,0))`,
        1
      );
      if (idx === 0) {
        if (hasOverride) {
          ws.getCell(r, startCol + 8).value = Number((shOverride! / 100).toFixed(4));
          ws.getCell(r, startCol + 8).numFmt = '0.00%';
        } else {
          setFormulaCell(
            ws.getCell(r, startCol + 8),
            `IF(COUNT(${idxColL}${monthStartRow}:${idxColL}${monthEndRow})=0,"",AVERAGE(${idxColL}${monthStartRow}:${idxColL}${monthEndRow}))`,
            1,
            '0%'
          );
        }
        const actRef = cellAddr(startCol + 10, r);
        setFormulaCell(
          ws.getCell(r, startCol + 10),
          `IF(COUNT(${impMonRefs.join(',')})=0,"",AVERAGE(${impMonRefs.join(',')}))`,
          Number(((mKpi?.metrics.improvement.actualPct || 0) / 100).toFixed(4)),
          '0.00%'
        );
        setActRef('improvement', mNum, actRef);
      }
      styleDetailDataRow(ws, r, startCol, {
        leftOffsets: [1, 9],
        boldOffsets: idx === 0 ? [8, 10] : [],
        monthNum: mNum,
      });
      r += 1;
    });
    safeMerge(ws, monthStartRow, startCol + 8, monthEndRow, startCol + 8);
    safeMerge(ws, monthStartRow, startCol + 10, monthEndRow, startCol + 10);
  }
  return r;
  };

  // =========================================================================
  // 3. SLA
  // =========================================================================
  const write3Sla = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(ws, r, startCol, '3. SLA', { size: 9, bold: true }, 19);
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
  const slaMonRefs: string[] = [];
  for (const mNum of monthIndices) {
    if (mNum > upToMonth) continue;
    const monthShort = MONTHS[mNum - 1];
    const mLabel = IPP_MONTHS_ID[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const slas = mKpi?.detail.teamSlas || [];
    if (slas.length === 0) continue;

    const monthStartRow = r;
    const monthEndRow = r + slas.length - 1;
    const idxColL = colLetter(startCol + 7);
    slaMonRefs.push(cellAddr(startCol + 8, monthStartRow));

    slas.forEach((sl, idx) => {
      const stdRef = cellAddr(startCol + 4, r);
      const achRef = cellAddr(startCol + 5, r);
      const pctRef = cellAddr(startCol + 6, r);

      ws.getCell(r, startCol).value = slaSeq++;
      ws.getCell(r, startCol + 1).value = sl.desc;
      ws.getCell(r, startCol + 2).value = sl.picKey;
      ws.getCell(r, startCol + 3).value = mLabel;
      ws.getCell(r, startCol + 4).value = 1;
      ws.getCell(r, startCol + 5).value = 1;
      setFormulaCell(
        ws.getCell(r, startCol + 6),
        `IF(ISBLANK(${achRef}),"",IF(${achRef}<=${stdRef},1,0))`,
        1,
        '0%'
      );
      setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, 1);
      if (idx === 0) {
        setFormulaCell(
          ws.getCell(r, startCol + 8),
          `IF(COUNT(${idxColL}${monthStartRow}:${idxColL}${monthEndRow})=0,"",AVERAGE(${idxColL}${monthStartRow}:${idxColL}${monthEndRow}))`,
          1,
          '0%'
        );
        const actRef = cellAddr(startCol + 10, r);
        setFormulaCell(
          ws.getCell(r, startCol + 10),
          `IF(COUNT(${slaMonRefs.join(',')})=0,"",AVERAGE(${slaMonRefs.join(',')}))`,
          Number(((mKpi?.metrics.sla.actualPct || 0) / 100).toFixed(4)),
          '0.00%'
        );
        setActRef('sla', mNum, actRef);
      }
      styleDetailDataRow(ws, r, startCol, {
        leftOffsets: [1, 9],
        boldOffsets: idx === 0 ? [8, 10] : [],
        monthNum: mNum,
      });
      r += 1;
    });
    safeMerge(ws, monthStartRow, startCol + 8, monthEndRow, startCol + 8);
    safeMerge(ws, monthStartRow, startCol + 10, monthEndRow, startCol + 10);
  }
  return r;
  };

  // =========================================================================
  // BUSINESS PROCESS/INITIATIVES — BP-1A. SISTEM COMPLIANCE (Spec Modul D)
  // =========================================================================
  const writeBp1ACompliance = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(ws, r, startCol, 'BUSINESS PROCESS/INITIATIVES', { size: 9.5, bold: true }, 19);
  r += 1;
  writeDetailSectionTitle(ws, r, startCol, 'A. SISTEM COMPLIANCE', { size: 9, bold: true }, 19);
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

  const compFirstRow = r;
  const compMonColL = colLetter(startCol + 8);
  const compIdxColL = colLetter(startCol + 7);
  let compSeq = 1;

  for (const grp of semProjectsByMonth) {
    if (grp.projects.length === 0) continue;
    const mKpi = monthlyMap[grp.monthShort];
    const monthFirstHeaderRow = r;
    let monthLastHeaderRow = r;

    grp.projects.forEach((p) => {
      const projHeaderRow = r;
      monthLastHeaderRow = projHeaderRow;
      const steps = resolveSectionHeadComplianceSteps(p);
      const projScore = evaluateSectionHeadComplianceScore(p);

      ws.getCell(r, startCol).value = compSeq++;
      ws.getCell(r, startCol + 1).value = p.namaProject;
      ws.getCell(r, startCol + 1).font = { name: FONT_NAME, size: 8.5, bold: true };
      ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
      ws.getCell(r, startCol + 3).value = IPP_MONTHS_ID[grp.mNum - 1];
      styleDetailDataRow(ws, r, startCol, {
        leftOffsets: [1, 9],
        boldOffsets: [0, 1, 8, 10],
        monthNum: grp.mNum,
      });
      r += 1;

      const stageStartRow = r;
      for (const st of steps) {
        const stdRef = cellAddr(startCol + 4, r);
        const achRef = cellAddr(startCol + 5, r);
        const pctRef = cellAddr(startCol + 6, r);
        const stageMonth = st.planIso ? Number(st.planIso.slice(5, 7)) : grp.mNum;

        ws.getCell(r, startCol + 1).value =
          COMPLIANCE_SHORT_NAMES[st.stageIdx] || `Stage ${st.stageIdx + 1}`;
        ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
        ws.getCell(r, startCol + 3).value =
          IPP_MONTHS_ID[stageMonth - 1] || IPP_MONTHS_ID[grp.mNum - 1];

        const stdCell = ws.getCell(r, startCol + 4);
        stdCell.value = isoToExcelDate(st.planIso);
        if (stdCell.value instanceof Date) stdCell.numFmt = 'dd-mmm-yy';

        const achCell = ws.getCell(r, startCol + 5);
        achCell.value = isoToExcelDate(st.actualIso);
        if (achCell.value instanceof Date) achCell.numFmt = 'dd-mmm-yy';

        const dateMatchesIndex =
          Boolean(st.planIso && st.actualIso) &&
          (st.actualIso <= st.planIso ? 1 : 0) === st.index;

        if (!st.isExplicitOverride || dateMatchesIndex) {
          setFormulaCell(
            ws.getCell(r, startCol + 6),
            `IF(OR(ISBLANK(${stdRef}),ISBLANK(${achRef})),"",IF(${achRef}<=${stdRef},1,0))`,
            st.index,
            '0%'
          );
        } else {
          // Preserve official Staff IPP stage index when it intentionally overrides raw date diff
          ws.getCell(r, startCol + 6).value = st.index;
          ws.getCell(r, startCol + 6).numFmt = '0%';
          ws.getCell(r, startCol + 9).value = 'Indeks IPP Staff';
        }
        setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, st.index);

        styleDetailDataRow(ws, r, startCol, {
          leftOffsets: [1, 9],
          monthNum: grp.mNum,
        });
        r += 1;
      }
      const stageEndRow = r - 1;

      // Put project-level score formula ONLY on project header rows in col+8 so cumulative semester
      // Act Performance is a single clean range AVERAGE across all projects from semester start!
      if (stageEndRow >= stageStartRow) {
        setFormulaCell(
          ws.getCell(projHeaderRow, startCol + 8),
          `IF(COUNT(${compIdxColL}${stageStartRow}:${compIdxColL}${stageEndRow})=0,"",AVERAGE(${compIdxColL}${stageStartRow}:${compIdxColL}${stageEndRow}))`,
          Number((projScore / 100).toFixed(4)),
          '0.0%'
        );
      } else {
        ws.getCell(projHeaderRow, startCol + 8).value = Number((projScore / 100).toFixed(4));
        ws.getCell(projHeaderRow, startCol + 8).numFmt = '0.0%';
      }
      safeMerge(ws, projHeaderRow, startCol + 8, Math.max(projHeaderRow, stageEndRow), startCol + 8);
    });

    const monthLastRow = r - 1;
    const actRef = cellAddr(startCol + 10, monthFirstHeaderRow);
    setFormulaCell(
      ws.getCell(monthFirstHeaderRow, startCol + 10),
      `IF(COUNT(${compMonColL}${compFirstRow}:${compMonColL}${monthLastHeaderRow})=0,"",AVERAGE(${compMonColL}${compFirstRow}:${compMonColL}${monthLastHeaderRow}))`,
      Number(((mKpi?.metrics.sistemCompliance.actualPct || 0) / 100).toFixed(4)),
      '0.00%'
    );
    safeMerge(ws, monthFirstHeaderRow, startCol + 10, monthLastRow, startCol + 10);
    setActRef('sistemCompliance', grp.mNum, actRef);
  }
  return r;
  };

  // =========================================================================
  // BP-1B. BASIC PRINCIPLE OPERATIONAL COMPLIANCE
  // =========================================================================
  const writeBp1BBasicPrinciple = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(ws, r, startCol, 'B. BASIC PRINCIPLE OPERATIONAL COMPLIANCE', { size: 9, bold: true }, 19);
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
  const bpMonRefs: string[] = [];
  const bpIdxColL = colLetter(startCol + 7);

  for (const grp of semProjectsByMonth) {
    if (grp.projects.length === 0) continue;
    const mLabel = IPP_MONTHS_ID[grp.mNum - 1];
    const mKpi = monthlyMap[grp.monthShort];
    const monthFirstRow = r;
    let docPassSum = 0;
    let docTotalCount = 0;

    grp.projects.forEach((p, pIdx) => {
      ws.getCell(r, startCol).value = bpSeq++;
      ws.getCell(r, startCol + 1).value = p.namaProject;
      ws.getCell(r, startCol + 1).font = { name: FONT_NAME, size: 8.5, bold: true };
      ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
      styleDetailDataRow(ws, r, startCol, {
        leftOffsets: [1, 9],
        boldOffsets: pIdx === 0 ? [0, 1, 8, 10] : [0, 1],
        monthNum: grp.mNum,
      });
      r += 1;

      const docs =
        Array.isArray(p.reportDocuments) && p.reportDocuments.length > 0
          ? p.reportDocuments
          : [{ id: 'default', name: 'LHP', revisions: p.documentRevisions || 0 }];
      for (const doc of docs) {
        const rev = Number(doc.revisions || 0);
        const pass = rev <= 2 ? 1 : 0;
        docPassSum += pass;
        docTotalCount += 1;
        const achRef = cellAddr(startCol + 5, r);
        const pctRef = cellAddr(startCol + 6, r);

        ws.getCell(r, startCol + 1).value = doc.name || 'LHP';
        ws.getCell(r, startCol + 2).value = p.pic || (p.picKeys || []).join(', ');
        ws.getCell(r, startCol + 3).value = mLabel;
        ws.getCell(r, startCol + 4).value = '<=2 revisi';
        ws.getCell(r, startCol + 5).value = rev;
        setFormulaCell(
          ws.getCell(r, startCol + 6),
          `IF(ISBLANK(${achRef}),"",IF(${achRef}<=2,1,0))`,
          pass,
          '0%'
        );
        setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, pass);
        styleDetailDataRow(ws, r, startCol, {
          leftOffsets: [1, 9],
          monthNum: grp.mNum,
        });
        r += 1;
      }
    });

    const monthLastRow = r - 1;
    const monthBpAvg = docTotalCount > 0 ? docPassSum / docTotalCount : 0;
    bpMonRefs.push(cellAddr(startCol + 8, monthFirstRow));

    setFormulaCell(
      ws.getCell(monthFirstRow, startCol + 8),
      `IF(COUNT(${bpIdxColL}${monthFirstRow}:${bpIdxColL}${monthLastRow})=0,"",AVERAGE(${bpIdxColL}${monthFirstRow}:${bpIdxColL}${monthLastRow}))`,
      Number(monthBpAvg.toFixed(4)),
      '0%'
    );
    const actRef = cellAddr(startCol + 10, monthFirstRow);
    setFormulaCell(
      ws.getCell(monthFirstRow, startCol + 10),
      `IF(COUNT(${bpMonRefs.join(',')})=0,"",AVERAGE(${bpMonRefs.join(',')}))`,
      Number(((mKpi?.metrics.basicPrinciple.actualPct || 0) / 100).toFixed(4)),
      '0.00%'
    );
    safeMerge(ws, monthFirstRow, startCol + 8, monthLastRow, startCol + 8);
    safeMerge(ws, monthFirstRow, startCol + 10, monthLastRow, startCol + 10);
    setActRef('basicPrinciple', grp.mNum, actRef);
  }
  return r;
  };

  // =========================================================================
  // BP-1C. DOCUMENTATION & FILING (Spec Modul E.3: Q4 -> Q3 fallback ref)
  // =========================================================================
  const writeBp1CDocumentation = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(ws, r, startCol, 'C. DOCUMENTATION & FILLING', { size: 9, bold: true }, 19);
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
          {
            key: 'Q1' as const,
            no: 1,
            title: 'AUDIT KELENGKAPAN DOKUMEN - PERIODE Q1 (JAN, FEB, MAR)',
            label: 'JAN - MAR',
            months: ['Jan', 'Feb', 'Mar'],
            monthNums: [1, 2, 3],
          },
          {
            key: 'Q2' as const,
            no: 2,
            title: 'AUDIT KELENGKAPAN DOKUMEN - PERIODE Q2 (APR, MEI, JUNI)',
            label: 'APR - JUNI',
            months: ['Apr', 'May', 'Jun'],
            monthNums: [4, 5, 6],
          },
        ]
      : [
          {
            key: 'Q3' as const,
            no: 1,
            title: 'AUDIT KELENGKAPAN DOKUMEN - PERIODE Q3 (JUL, AGS, SEPT)',
            label: 'JUL - SEPT',
            months: ['Jul', 'Aug', 'Sep'],
            monthNums: [7, 8, 9],
          },
          {
            key: 'Q4' as const,
            no: 2,
            title: 'AUDIT KELENGKAPAN DOKUMEN - PERIODE Q4 (OKT, NOV, DES)',
            label: 'OKT - DES',
            months: ['Oct', 'Nov', 'Dec'],
            monthNums: [10, 11, 12],
          },
        ];

  const docMembers =
    baseHeadConfig.staffPicKeys.length > 0
      ? baseHeadConfig.staffPicKeys
      : baseHeadConfig.allMemberPicKeys;
  const docIdxColL = colLetter(startCol + 7);
  const qMonRefs: string[] = [];

  for (const q of quarters) {
    const qStartRow = r;
    const qEndRow = r + docMembers.length - 1;
    const qMonRef = cellAddr(startCol + 8, qStartRow);
    const qActRef = cellAddr(startCol + 10, qStartRow);

    // Check whether this quarter has direct staff docScore entries OR an explicit SH docScoreOverride
    const picAverages = docMembers.map((pic) => {
      const scores = q.months
        .map((m) => getMonthSupportData(manualKPIs, pic, year, m)?.docScore || 0)
        .filter((v) => v > 0);
      return scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
    });
    const filledPicAvgs = picAverages.filter((v): v is number => v !== null);
    const explicitQOverrides = q.months
      .map((m) => getMonthSupportData(manualKPIs, shUser.picKey, year, m)?.sectionHead?.docScoreOverride)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
    const repMonth = q.months.find((m) => monthlyMap[m]?.metrics.documentation.active) || q.months[0];
    const repKpi = monthlyMap[repMonth];
    const hasDirectQData = filledPicAvgs.length > 0 || explicitQOverrides.length > 0;
    const qDirectAvg =
      filledPicAvgs.length > 0
        ? filledPicAvgs.reduce((a, b) => a + b, 0) / filledPicAvgs.length
        : explicitQOverrides.length > 0
        ? explicitQOverrides.reduce((a, b) => a + b, 0) / explicitQOverrides.length
        : null;

    qMonRefs.push(qMonRef);

    docMembers.forEach((pic, idx) => {
      const avgPicDoc = picAverages[idx];
      const stdRef = cellAddr(startCol + 4, r);
      const achRef = cellAddr(startCol + 5, r);
      const pctRef = cellAddr(startCol + 6, r);

      ws.getCell(r, startCol).value = q.no;
      ws.getCell(r, startCol + 1).value = q.title;
      ws.getCell(r, startCol + 2).value = pic;
      ws.getCell(r, startCol + 3).value = q.label;
      ws.getCell(r, startCol + 4).value = 1;
      ws.getCell(r, startCol + 4).numFmt = '0%';

      if (avgPicDoc !== null) {
        const dec = Number((avgPicDoc / 100).toFixed(4));
        ws.getCell(r, startCol + 5).value = dec;
        ws.getCell(r, startCol + 5).numFmt = '0.0%';
        setFormulaCell(
          ws.getCell(r, startCol + 6),
          `IF(ISBLANK(${achRef}),"",IF(${stdRef}>0,${achRef}/${stdRef},${achRef}))`,
          dec,
          '0%'
        );
        setFormulaCell(
          ws.getCell(r, startCol + 7),
          `IF(${pctRef}="","",MIN(1,${pctRef}))`,
          Math.min(1, dec)
        );
      } else {
        setFormulaCell(
          ws.getCell(r, startCol + 6),
          `IF(ISBLANK(${achRef}),"",IF(${stdRef}>0,${achRef}/${stdRef},${achRef}))`,
          '',
          '0%'
        );
        setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",MIN(1,${pctRef}))`, '');
      }

      if (idx === 0) {
        if (filledPicAvgs.length > 0) {
          setFormulaCell(
            ws.getCell(r, startCol + 8),
            `IF(COUNT(${docIdxColL}${qStartRow}:${docIdxColL}${qEndRow})=0,"",AVERAGE(${docIdxColL}${qStartRow}:${docIdxColL}${qEndRow}))`,
            Number(((qDirectAvg || 0) / 100).toFixed(4)),
            '0%'
          );
        } else if (explicitQOverrides.length > 0) {
          ws.getCell(r, startCol + 8).value = Number(((qDirectAvg || 0) / 100).toFixed(4));
          ws.getCell(r, startCol + 8).numFmt = '0%';
        } else {
          setFormulaCell(
            ws.getCell(r, startCol + 8),
            `IF(COUNT(${docIdxColL}${qStartRow}:${docIdxColL}${qEndRow})=0,"",AVERAGE(${docIdxColL}${qStartRow}:${docIdxColL}${qEndRow}))`,
            '',
            '0%'
          );
        }

        const actResult = hasDirectQData && repKpi?.metrics.documentation.active
          ? Number((repKpi.metrics.documentation.actualPct / 100).toFixed(4))
          : '';
        if (q.no === 1) {
          setFormulaCell(ws.getCell(r, startCol + 10), `IF(${qMonRef}="","",${qMonRef})`, actResult, '0.0%');
        } else {
          setFormulaCell(
            ws.getCell(r, startCol + 10),
            `IF(${qMonRef}="","",IF(COUNT(${qMonRefs.join(',')})=0,"",AVERAGE(${qMonRefs.join(',')})))`,
            actResult,
            '0.0%'
          );
        }
      }
      styleDetailDataRow(ws, r, startCol, {
        leftOffsets: [1, 9],
        boldOffsets: idx === 0 ? [8, 10] : [],
        monthNum: q.monthNums[0],
      });
      r += 1;
    });
    safeMerge(ws, qStartRow, startCol, qEndRow, startCol);
    safeMerge(ws, qStartRow, startCol + 1, qEndRow, startCol + 1);
    safeMerge(ws, qStartRow, startCol + 3, qEndRow, startCol + 3);
    safeMerge(ws, qStartRow, startCol + 8, qEndRow, startCol + 8);
    safeMerge(ws, qStartRow, startCol + 10, qEndRow, startCol + 10);

    if (q.key === 'Q1') q1DocRef = qActRef;
    else if (q.key === 'Q2') q2DocRef = qActRef;
    else if (q.key === 'Q3') q3DocRef = qActRef;
    else if (q.key === 'Q4') q4DocRef = qActRef;

    for (const mNum of q.monthNums) {
      if (mNum <= upToMonth) {
        setActRef('documentation', mNum, qActRef);
      }
    }
  }
  return r;
  };

  // =========================================================================
  // BP-2. IMPROVEMENT 1 - REPORTING SKILL
  // =========================================================================
  const writeBp2ReportingSkill = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(ws, r, startCol, '2. IMPROVEMENT 1 - REPORTING SKILL', { size: 9, bold: true }, 19);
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
  const repIdxColL = colLetter(startCol + 7);
  const repEntryMonRefs: string[] = [];
  let repFirstActRef: string | undefined;

  const repFirstRow = r;
  semReportingEntries.forEach((e, idx) => {
    const revPass = e.revisions < 2 ? 1 : 0;
    const sysPass = e.sistematikaOk ? 1 : 0;
    const entryPct = evaluateReportingSkillEntryPct(e) / 100;
    const r1 = r;
    const r2 = r + 1;
    repEntryMonRefs.push(cellAddr(startCol + 8, r1));

    // Row 1: Revision check
    const achRef1 = cellAddr(startCol + 5, r1);
    const pctRef1 = cellAddr(startCol + 6, r1);
    ws.getCell(r1, startCol).value = idx + 1;
    ws.getCell(r1, startCol + 1).value = e.title;
    ws.getCell(r1, startCol + 2).value = e.pic;
    ws.getCell(r1, startCol + 3).value = e.periodLabel;
    ws.getCell(r1, startCol + 4).value = '<2 revisi';
    ws.getCell(r1, startCol + 5).value = e.revisions;
    setFormulaCell(
      ws.getCell(r1, startCol + 6),
      `IF(ISBLANK(${achRef1}),"",IF(${achRef1}<2,1,0))`,
      revPass,
      '0.0%'
    );
    setFormulaCell(ws.getCell(r1, startCol + 7), `IF(${pctRef1}="","",${pctRef1})`, revPass);
    setFormulaCell(
      ws.getCell(r1, startCol + 8),
      `IF(COUNT(${repIdxColL}${r1}:${repIdxColL}${r2})=0,"",AVERAGE(${repIdxColL}${r1}:${repIdxColL}${r2}))`,
      entryPct,
      '0%'
    );
    if (idx === 0) {
      repFirstActRef = cellAddr(startCol + 10, r1);
    }
    const repPastelMonth = semester === 'H1' ? (idx % 6) + 1 : (idx % 6) + 7;
    styleDetailDataRow(ws, r1, startCol, {
      leftOffsets: [1, 9],
      boldOffsets: idx === 0 ? [8, 10] : [8],
      monthNum: repPastelMonth,
      minHeight: 20,
    });

    // Row 2: Sistematika 7 poin
    const achRef2 = cellAddr(startCol + 5, r2);
    const pctRef2 = cellAddr(startCol + 6, r2);
    ws.getCell(r2, startCol + 4).value = sysText;
    ws.getCell(r2, startCol + 5).value = e.sistematikaOk ? 'OK' : 'NOT OK';
    setFormulaCell(
      ws.getCell(r2, startCol + 6),
      `IF(${achRef2}="","",IF(UPPER(TRIM(${achRef2}))="OK",1,0))`,
      sysPass,
      '0.0%'
    );
    setFormulaCell(ws.getCell(r2, startCol + 7), `IF(${pctRef2}="","",${pctRef2})`, sysPass);
    styleDetailDataRow(ws, r2, startCol, {
      leftOffsets: [1, 4, 9],
      monthNum: repPastelMonth,
      minHeight: 112,
    });

    safeMerge(ws, r1, startCol, r2, startCol);
    safeMerge(ws, r1, startCol + 1, r2, startCol + 1);
    safeMerge(ws, r1, startCol + 2, r2, startCol + 2);
    safeMerge(ws, r1, startCol + 3, r2, startCol + 3);
    safeMerge(ws, r1, startCol + 8, r2, startCol + 8);
    r += 2;
  });
  const repLastRow = r - 1;

  if (repFirstActRef && repEntryMonRefs.length > 0) {
    const avgRep =
      semReportingEntries.reduce((acc, e) => acc + evaluateReportingSkillEntryPct(e) / 100, 0) /
      semReportingEntries.length;
    setFormulaCell(
      ws.getCell(repFirstActRef),
      `IF(COUNT(${repEntryMonRefs.join(',')})=0,"",AVERAGE(${repEntryMonRefs.join(',')}))`,
      Number(avgRep.toFixed(4)),
      '0%'
    );
    safeMerge(ws, repFirstRow, startCol + 10, repLastRow, startCol + 10);
    for (const mNum of monthIndices) {
      if (mNum <= upToMonth && monthlyMap[MONTHS[mNum - 1]]?.metrics.reportingSkill.active) {
        setActRef('reportingSkill', mNum, repFirstActRef);
      }
    }
  }
  return r;
  };

  // =========================================================================
  // BP-3. IMPROVEMENT 2 - PENYELARASAN PERFORMANCE SR.STAFF sd MANAGER
  // =========================================================================
  const writeBp3Penyelarasan = (startRow: number): number => {
  let r = startRow;
  writeDetailSectionTitle(
    ws,
    r,
    startCol,
    '3. IMPROVEMENT 2 - PENYELARASAN PERFORMANCE SR.STAFF sd MANAGER',
    { size: 9, bold: true },
    19
  );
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
  const alignMonRefs: string[] = [];
  const alignIdxColL = colLetter(startCol + 7);

  for (const mNum of monthIndices) {
    if (mNum > upToMonth) continue;
    const monthShort = MONTHS[mNum - 1];
    const mLabel = IPP_MONTHS_ID[mNum - 1];
    const mKpi = monthlyMap[monthShort];
    const alignEntries: SectionHeadAlignmentEntry[] = mKpi?.detail.alignmentEntries || [];
    if (alignEntries.length === 0) continue;

    const monthStartRow = r;
    const monthEndRow = r + alignEntries.length - 1;
    const monRef = cellAddr(startCol + 8, monthStartRow);
    const statuses = alignEntries.map((e) => evaluateAlignmentEntryStatus(e));
    const filledStatuses = statuses.filter((st) => st !== 'pending');
    const monthAlignAvg =
      filledStatuses.length > 0
        ? filledStatuses.filter((st) => st === 'on-time').length / filledStatuses.length
        : null;
    alignMonRefs.push(monRef);

    alignEntries.forEach((e, idx) => {
      const status = statuses[idx];
      const stdRef = cellAddr(startCol + 4, r);
      const achRef = cellAddr(startCol + 5, r);
      const pctRef = cellAddr(startCol + 6, r);

      if (idx === 0) {
        ws.getCell(r, startCol).value = alignGroupSeq++;
      }
      ws.getCell(r, startCol + 1).value = e.label;
      ws.getCell(r, startCol + 2).value = e.pic || shUser.picKey;
      ws.getCell(r, startCol + 3).value = e.periodLabel || mLabel;
      ws.getCell(r, startCol + 4).value = e.targetDay ? Number(e.targetDay) || e.targetDay : '';
      ws.getCell(r, startCol + 5).value = e.actualDay ? Number(e.actualDay) || e.actualDay : '';

      const passVal = status === 'pending' ? '' : status === 'on-time' ? 1 : 0;
      setFormulaCell(
        ws.getCell(r, startCol + 6),
        `IF(OR(ISBLANK(${achRef}),${achRef}=""),"",IF(${achRef}<=${stdRef},1,0))`,
        passVal,
        '0%'
      );
      setFormulaCell(ws.getCell(r, startCol + 7), `IF(${pctRef}="","",${pctRef})`, passVal);

      if (idx === 0) {
        setFormulaCell(
          ws.getCell(r, startCol + 8),
          `IF(COUNT(${alignIdxColL}${monthStartRow}:${alignIdxColL}${monthEndRow})=0,"",AVERAGE(${alignIdxColL}${monthStartRow}:${alignIdxColL}${monthEndRow}))`,
          monthAlignAvg !== null ? Number(monthAlignAvg.toFixed(4)) : '',
          '0%'
        );
        const actRef = cellAddr(startCol + 10, r);
        // Spec Modul E.3: If current month is pending (blank Achievement per bulan), keep Act Performance blank ("")
        setFormulaCell(
          ws.getCell(r, startCol + 10),
          `IF(${monRef}="","",IF(COUNT(${alignMonRefs.join(',')})=0,"",AVERAGE(${alignMonRefs.join(',')})))`,
          mKpi?.metrics.penyelarasan.active
            ? Number((mKpi.metrics.penyelarasan.actualPct / 100).toFixed(4))
            : '',
          '0.00%'
        );
        setActRef('penyelarasan', mNum, actRef);
      }
      styleDetailDataRow(ws, r, startCol, {
        leftOffsets: [1, 9],
        boldOffsets: idx === 0 ? [8, 10] : [],
        monthNum: mNum,
      });
      r += 1;
    });
    safeMerge(ws, monthStartRow, startCol, monthEndRow, startCol);
    safeMerge(ws, monthStartRow, startCol + 3, monthEndRow, startCol + 3);
    safeMerge(ws, monthStartRow, startCol + 8, monthEndRow, startCol + 8);
    safeMerge(ws, monthStartRow, startCol + 10, monthEndRow, startCol + 10);
  }

  return r;
  };

  return {
    writeBanner,
    sections: [
      write1ATimeline,
      write1BProjectCost,
      write1CBenefit,
      write2ADisciplinary,
      write2BProductivity,
      write2CImprovement,
      write3Sla,
      writeBp1ACompliance,
      writeBp1BBasicPrinciple,
      writeBp1CDocumentation,
      writeBp2ReportingSkill,
      writeBp3Penyelarasan,
    ],
    getRefs: (endRow: number): DetailBandRefs => ({
      endRow,
      actPerfRefs,
      q1DocRef,
      q2DocRef,
      q3DocRef,
      q4DocRef,
    }),
  };
}

function writeSynchronizedDetailBands(
  h1Ctx: DetailBandContext,
  h2Ctx: DetailBandContext
): { h1Refs: DetailBandRefs; h2Refs: DetailBandRefs } {
  const h1 = createDetailBandWriters(h1Ctx);
  const h2 = createDetailBandWriters(h2Ctx);

  let currentRow = Math.max(h1.writeBanner(), h2.writeBanner());
  let h1EndRow = currentRow;
  let h2EndRow = currentRow;

  for (let i = 0; i < h1.sections.length; i++) {
    h1EndRow = h1.sections[i](currentRow);
    h2EndRow = h2.sections[i](currentRow);
    if (i < h1.sections.length - 1) {
      currentRow = Math.max(h1EndRow, h2EndRow) + 2;
    }
  }

  return {
    h1Refs: h1.getRefs(h1EndRow),
    h2Refs: h2.getRefs(h2EndRow),
  };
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
  // Single Source of Truth: exact unified Completed projects (excluding Hold/Cancel & deduped)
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
    const widths = [5, 42, 14, 15, 13, 15, 9, 8, 12, 14, 18];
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

  // Header Identity (Rows 1..7) — cleanly merged & aligned
  safeMerge(ws, 1, 2, 1, 6);
  ws.getCell('B1').value = 'PT. EKA BOGAINTI';
  ws.getCell('B1').font = { name: FONT_NAME, size: 9.5, bold: true };
  ws.getCell('B1').alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getRow(1).height = 18;

  safeMerge(ws, 3, 2, 3, 26);
  ws.getCell('B3').value = 'ACHIEVEMENT PERFORMANCE';
  ws.getCell('B3').font = { name: FONT_NAME, size: 13, bold: true, color: { argb: 'FF0F172A' } };
  ws.getCell('B3').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(3).height = 24;

  safeMerge(ws, 5, 2, 5, 5);
  safeMerge(ws, 5, 6, 5, 12);
  safeMerge(ws, 6, 2, 6, 5);
  safeMerge(ws, 6, 6, 6, 12);
  safeMerge(ws, 7, 2, 7, 5);
  safeMerge(ws, 7, 6, 7, 12);

  ws.getCell('B5').value = 'NAME';
  ws.getCell('F5').value = `: ${shUser.fullName}`;
  ws.getCell('B6').value = 'DEPARTMENT/POSITION';
  ws.getCell('F6').value = `: ${shUser.title || `${sectionLabel} SH`}`;
  ws.getCell('B7').value = 'NIK';
  ws.getCell('F7').value = `: ${shUser.nik || '-'}`;
  ['B5', 'B6', 'B7', 'F5', 'F6', 'F7'].forEach((ref) => {
    const cell = ws.getCell(ref);
    cell.font = { name: FONT_NAME, size: 9.5, bold: ref.startsWith('F') };
    cell.alignment = { horizontal: 'left', vertical: 'middle' };
  });
  [5, 6, 7].forEach((rNum) => {
    ws.getRow(rNum).height = Math.max(ws.getRow(rNum).height || 0, 19);
  });

  // Step 1: Write Right Side-by-Side Detail Bands FIRST in lockstep so all 12 table pairs
  // start on the exact same Excel row across H1 (AD..AN) and H2 (AQ..BA), and exact dynamic
  // cell coordinates can be wired into Left Scorecard Actual formulas (Spec Modul B & E).
  const { h1Refs, h2Refs } = writeSynchronizedDetailBands(
    {
      ws,
      startCol: H1_START_COL,
      semester: 'H1',
      monthIndices: [1, 2, 3, 4, 5, 6],
      year,
      upToMonth: clampedMonth,
      sectionLabel,
      shUser,
      teamUsers,
      sectionProjects: sectionClosedProjects,
      manualKPIs,
      monthlyMap,
    },
    {
      ws,
      startCol: H2_START_COL,
      semester: 'H2',
      monthIndices: [7, 8, 9, 10, 11, 12],
      year,
      upToMonth: clampedMonth,
      sectionLabel,
      shUser,
      teamUsers,
      sectionProjects: sectionClosedProjects,
      manualKPIs,
      monthlyMap,
    }
  );

  // Step 2: Write Left Scorecard Tables wired directly to H1 & H2 detail Act Performance cells
  writeScorecardBlock(
    ws,
    9,
    'H1',
    ['Januari', 'Februari', 'Maret', 'April', 'May', 'June'],
    [1, 2, 3, 4, 5, 6],
    monthlyMap,
    clampedMonth,
    sectionLabel,
    h1Refs
  );

  writeScorecardBlock(
    ws,
    35,
    'H2',
    ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
    [7, 8, 9, 10, 11, 12],
    monthlyMap,
    clampedMonth,
    sectionLabel,
    h2Refs
  );

  // Pengesahan Block (Rows 62..67) — cleanly merged & centered
  safeMerge(ws, 62, 3, 62, 6);
  safeMerge(ws, 63, 3, 63, 6);
  safeMerge(ws, 67, 3, 67, 6);
  safeMerge(ws, 62, 9, 62, 14);
  safeMerge(ws, 63, 9, 63, 14);
  safeMerge(ws, 67, 9, 67, 14);

  ws.getCell('C62').value = 'Disusun oleh,';
  ws.getCell('C63').value = 'Section Head Product Research';
  ws.getCell('C67').value = shUser.fullName;
  ws.getCell('I62').value = 'Disetujui oleh,';
  ws.getCell('I63').value = 'Manager Product Research';
  ws.getCell('I67').value = managerName;
  ['C62', 'C63', 'C67', 'I62', 'I63', 'I67'].forEach((ref) => {
    const cell = ws.getCell(ref);
    cell.font = {
      name: FONT_NAME,
      size: 9,
      bold: ref.endsWith('67'),
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  for (let c = 3; c <= 6; c++) {
    ws.getCell(67, c).border = { bottom: { style: 'thin', color: { argb: 'FF334155' } } };
  }
  for (let c = 9; c <= 14; c++) {
    ws.getCell(67, c).border = { bottom: { style: 'thin', color: { argb: 'FF334155' } } };
  }
  [62, 63, 67].forEach((rNum) => {
    ws.getRow(rNum).height = Math.max(ws.getRow(rNum).height || 0, 18);
  });

  ws.pageSetup = {
    orientation: 'landscape',
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
  };

  const cleanName = shUser.fullName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const cleanNik = (shUser.nik || shUser.picKey).replace(/[^A-Za-z0-9]+/g, '');
  const monthUpper = IPP_MONTHS_ID[clampedMonth - 1].slice(0, 3).toUpperCase();
  const filename = `IPP_${cleanNik}_-_${cleanName}_-_PR_-_SECT_HEAD_-_JAN-${monthUpper}_${year}.xlsx`;

  // _SYNERGY_META strictly synced with the exact unified Completed section projects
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

  sanitizeWorkbookForExport(wb);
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
