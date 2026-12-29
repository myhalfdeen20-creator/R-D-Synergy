import ExcelJS from 'exceljs';
import {
  EmployeeSupportData,
  MonthData,
  NplAuditPeriodKey,
  NplCostTrialForm,
  NplDocAuditEntry,
  NplLaunchEntry,
  NplRecommendationEntry,
  NplReportAccuracyEntry,
  NplSensoryTestEntry,
  Project,
  UserAccount,
} from './types';
import { MONTHS, getMonthSupportData } from './utils';
import { sanitizeWorkbookForExport } from './utils/excelSanitize';
import {
  CLEAN_THIN_BORDER,
  CLEAN_TOTAL_BORDER,
  MTPP_EXCEL_THEME,
  cleanSolidFill,
  estimateAdaptiveRowHeight,
} from './ippExcelTheme';
import {
  NPL_AUDIT_PERIODS,
  NPL_DEFAULT_WORKING_DAYS,
  NPL_MAX_REPORT_REVISIONS,
  NPL_MONTHS_ID,
  NPL_STAFF_INDICATOR_SPECS,
  NplClosedProjectRow,
  buildNplStaffMonthlyKPI,
  collectNplCostTrialForms,
  collectNplLaunchEntries,
  computeCostTrialFormTotal,
  evaluateSensoryEntryIndices,
  getAuditPeriodForMonth,
  selectNplStaffClosedProjects,
} from './nplStaffKpi';

export interface BuildNplStaffIPPWorkbookParams {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  picKey: string;
  year: string;
  upToMonth?: number;
  employee?: UserAccount;
  sectionHeadName?: string;
  managerName?: string;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = CLEAN_THIN_BORDER;

const HEADER_BLUE_FILL: ExcelJS.Fill = cleanSolidFill(MTPP_EXCEL_THEME.headerBg);
const SECTION_STRIP_FILL: ExcelJS.Fill = cleanSolidFill(MTPP_EXCEL_THEME.sectionStripBg);
const TOTAL_FILL: ExcelJS.Fill = cleanSolidFill(MTPP_EXCEL_THEME.totalBg);
const META_FILL: ExcelJS.Fill = cleanSolidFill(MTPP_EXCEL_THEME.metaBg);

const FONT_NAME = MTPP_EXCEL_THEME.fontName;
const BODY_FONT: Partial<ExcelJS.Font> = { name: FONT_NAME, size: 9.5, color: { argb: MTPP_EXCEL_THEME.textDark } };
const BOLD_FONT: Partial<ExcelJS.Font> = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: MTPP_EXCEL_THEME.textTitle } };
const HEADER_FONT: Partial<ExcelJS.Font> = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: MTPP_EXCEL_THEME.headerText } };
const SECTION_TITLE_FONT: Partial<ExcelJS.Font> = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: MTPP_EXCEL_THEME.textTitle } };
const SHEET_TITLE_FONT: Partial<ExcelJS.Font> = { name: FONT_NAME, size: 12, bold: true, color: { argb: MTPP_EXCEL_THEME.textTitle } };
const TOTAL_FONT: Partial<ExcelJS.Font> = { name: FONT_NAME, size: 10, bold: true, color: { argb: MTPP_EXCEL_THEME.textTitle } };
const MUTED_FONT: Partial<ExcelJS.Font> = { name: FONT_NAME, size: 9, color: { argb: MTPP_EXCEL_THEME.textMuted } };

// Aliases kept concise for all 7 sheets (unified Arial Clean Blue typography)
const TNR_BODY = BODY_FONT;
const TNR_BOLD = BOLD_FONT;
const TNR_HEADER_14 = SECTION_TITLE_FONT;
const TNR_HEADER_14_WHITE = HEADER_FONT;
const CALIBRI_12_BOLD_WHITE = HEADER_FONT;
const CALIBRI_11 = BODY_FONT;
const CALIBRI_10_BOLD = BOLD_FONT;
const CALIBRI_10 = BODY_FONT;
const YELLOW_FILL = HEADER_BLUE_FILL;
const THEME_BLUE_FILL = HEADER_BLUE_FILL;
const THEME_SUB_FILL = SECTION_STRIP_FILL;

const COL_LETTERS_CACHE: string[] = [];
function colLetter(colNum: number): string {
  if (COL_LETTERS_CACHE[colNum]) return COL_LETTERS_CACHE[colNum];
  let n = colNum;
  let s = '';
  while (n > 0) {
    const mod = (n - 1) % 26;
    s = String.fromCharCode(65 + mod) + s;
    n = Math.floor((n - mod) / 26);
  }
  COL_LETTERS_CACHE[colNum] = s;
  return s;
}

function isoToExcelDateOrString(iso: string): Date | string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso || '';
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

const DETAIL_COL_WIDTHS = [3, 6, 32, 46, 30, 20, 14, 20, 11, 10, 16, 16, 40];

function setDetailSheetColumns(ws: ExcelJS.Worksheet) {
  DETAIL_COL_WIDTHS.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });
}

function writeDetailTableHeader(
  ws: ExcelJS.Worksheet,
  startRow: number,
  sectionTitle: string,
  headers: string[],
  useHeaderFill: boolean
): number {
  const endCol = 2 + headers.length - 1;
  safeMerge(ws, startRow, 2, startRow, endCol);
  const titleCell = ws.getCell(startRow, 2);
  titleCell.value = sectionTitle;
  for (let c = 2; c <= endCol; c++) {
    const cur = ws.getCell(startRow, c);
    cur.font = SECTION_TITLE_FONT;
    cur.fill = SECTION_STRIP_FILL;
    cur.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    cur.border = THIN_BORDER;
  }
  ws.getRow(startRow).height = 22;

  const hdrRow = startRow + 1;
  ws.getRow(hdrRow).height = 26;
  headers.forEach((label, idx) => {
    const cell = ws.getCell(hdrRow, 2 + idx);
    cell.value = label;
    cell.font = HEADER_FONT;
    cell.fill = useHeaderFill ? HEADER_BLUE_FILL : SECTION_STRIP_FILL;
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER;
  });

  return hdrRow + 1;
}

function styleDetailDataRow(
  ws: ExcelJS.Worksheet,
  rowNum: number,
  alignOverrides?: Record<number, Partial<ExcelJS.Alignment>>
) {
  const adaptiveH = estimateAdaptiveRowHeight(
    [
      { value: ws.getCell(rowNum, 3).value, colWidth: DETAIL_COL_WIDTHS[2] },
      { value: ws.getCell(rowNum, 4).value, colWidth: DETAIL_COL_WIDTHS[3] },
      { value: ws.getCell(rowNum, 5).value, colWidth: DETAIL_COL_WIDTHS[4] },
      { value: ws.getCell(rowNum, 13).value, colWidth: DETAIL_COL_WIDTHS[12] },
    ],
    20,
    13.5
  );
  const row = ws.getRow(rowNum);
  row.height = Math.max(row.height || 0, adaptiveH);
  for (let c = 2; c <= 13; c++) {
    const cell = ws.getCell(rowNum, c);
    if (!cell.font) cell.font = TNR_BODY;
    cell.border = THIN_BORDER;
    const defaultAlign: Partial<ExcelJS.Alignment> =
      c === 2 || c === 6 || c === 7 || c === 8 || c === 9 || c === 10 || c === 11 || c === 12
        ? { horizontal: 'center', vertical: 'middle', wrapText: true }
        : { horizontal: 'left', vertical: 'middle', wrapText: true };
    cell.alignment = alignOverrides?.[c] ? { ...defaultAlign, ...alignOverrides[c] } : defaultAlign;
  }
}

function safeMerge(ws: ExcelJS.Worksheet, r1: number, c1: number, r2: number, c2: number) {
  if (r1 === r2 && c1 === c2) return;
  ws.mergeCells(r1, c1, r2, c2);
}

interface DetailSheetRefs {
  br1aYtdCells: (string | null)[]; // 12 months
  br1bYtdCells: (string | null)[];
  br1cYtdCells: (string | null)[];
  br2aYtdCells: (string | null)[];
  br2bYtdCells: (string | null)[];
  br2cYtdCells: (string | null)[];
  br3aYtdCells: (string | null)[];
  br3bYtdCells: (string | null)[];
  bp1aYtdCells: (string | null)[];
  bp1bYtdCells: (string | null)[];
  bp1cYtdCells: (string | null)[];
}

/**
 * Builds the official 7-sheet NPL Sr. Staff IPP Excel Workbook strictly following
 * Lampiran A (formulas) and Lampiran B (fonts, header fills, column widths, layout).
 */
export async function buildNplStaffIPPWorkbook(
  params: BuildNplStaffIPPWorkbookParams
): Promise<ExcelJS.Workbook> {
  const {
    projects,
    manualKPIs,
    picKey,
    year,
    upToMonth = 12,
    employee,
    sectionHeadName = 'Rini Hapsari',
    managerName = 'Diyah Tantri Fridahni',
  } = params;

  const normPic = picKey.trim().toUpperCase();
  const fullName = employee?.fullName || normPic;
  const nik = employee?.nik || '-';
  const position = employee?.title
    ? `${employee.title} (Product Research)`
    : 'NPL Sr Staff (Product Research)';

  const closedRows = selectNplStaffClosedProjects(projects, normPic, year, upToMonth, manualKPIs);
  const kpiByMonth = buildNplStaffMonthlyKPI(projects, normPic, manualKPIs, year, MONTHS);

  const byMonth: NplClosedProjectRow[][] = Array.from({ length: 12 }, () => []);
  closedRows.forEach((r) => {
    byMonth[r.monthIndex].push(r);
  });

  const monthSupports: (MonthData | undefined)[] = MONTHS.map((m) =>
    getMonthSupportData(manualKPIs, normPic, year, m)
  );

  const wb = new ExcelJS.Workbook();
  wb.creator = 'R&D Synergy 2.0';
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  // Create the 7 visible worksheets in official order with clean tab accents
  const wsScorecard = wb.addWorksheet('Scorecard', {
    views: [{ state: 'frozen', xSplit: 9, ySplit: 10 }],
    properties: { tabColor: { argb: MTPP_EXCEL_THEME.headerBg } },
  });
  const wsDevProj = wb.addWorksheet('1. NPL Dev Project', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 4 }],
    properties: { tabColor: { argb: MTPP_EXCEL_THEME.sectionStripBg } },
  });
  const wsDevOp = wb.addWorksheet('2. NPL Dev Operation', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 4 }],
    properties: { tabColor: { argb: MTPP_EXCEL_THEME.sectionStripBg } },
  });
  const wsSensRep = wb.addWorksheet('3. Sensory & Report', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 4 }],
    properties: { tabColor: { argb: MTPP_EXCEL_THEME.sectionStripBg } },
  });
  const wsMaintStd = wb.addWorksheet('4. Maintaining NPL System Std.', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 4 }],
    properties: { tabColor: { argb: MTPP_EXCEL_THEME.sectionStripBg } },
  });
  const wsLaunch = wb.addWorksheet('NPL Launch', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 4 }],
    properties: { tabColor: { argb: MTPP_EXCEL_THEME.sectionStripBg } },
  });
  const wsCostTrial = wb.addWorksheet('Cost Trial', {
    properties: { tabColor: { argb: MTPP_EXCEL_THEME.sectionStripBg } },
  });

  const refs: DetailSheetRefs = {
    br1aYtdCells: Array(12).fill(null),
    br1bYtdCells: Array(12).fill(null),
    br1cYtdCells: Array(12).fill(null),
    br2aYtdCells: Array(12).fill(null),
    br2bYtdCells: Array(12).fill(null),
    br2cYtdCells: Array(12).fill(null),
    br3aYtdCells: Array(12).fill(null),
    br3bYtdCells: Array(12).fill(null),
    bp1aYtdCells: Array(12).fill(null),
    bp1bYtdCells: Array(12).fill(null),
    bp1cYtdCells: Array(12).fill(null),
  };

  const STANDARD_DETAIL_HEADERS = [
    'No',
    'Goals (Section)',
    'Indikator',
    'Tahapan / Atribut',
    'Standard / Target',
    'Bulan',
    'Achievement',
    '%-Ach',
    'Indeks',
    'Rata-rata Indeks',
    'Act Performance (YTD)',
    'Keterangan',
  ];

  // ============================================================================
  // SHEET 2: 1. NPL Dev Project (Yellow #FFFF00 headers, Times New Roman 14)
  // ============================================================================
  setDetailSheetColumns(wsDevProj);
  wsDevProj.getCell(1, 2).value = `1. EFFECTIVENESS NPL DEVELOPMENT PROJECT — ${fullName} (${year})`;
  wsDevProj.getCell(1, 2).font = TNR_HEADER_14;
  wsDevProj.getRow(1).height = 24;

  // --- Table 2a: Timeline Accuracy ---
  let curRow = writeDetailTableHeader(
    wsDevProj,
    3,
    '2a. Project Timeline Accuracy (BR1a)',
    STANDARD_DETAIL_HEADERS,
    true
  );
  const br1aMonthKCells: string[] = [];
  let seq2a = 1;

  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mRows = byMonth[mIdx];
    const mLabel = NPL_MONTHS_ID[mIdx];
    const kpiM = kpiByMonth[MONTHS[mIdx]];
    if (mRows.length === 0 && kpiM.timelineAccuracy.monthlyPct === null) continue;

    const startR = curRow;
    if (mRows.length > 0) {
      mRows.forEach((item) => {
        wsDevProj.getCell(curRow, 2).value = seq2a++;
        wsDevProj.getCell(curRow, 3).value = 'Effectiveness NPL Development Project';
        const suffix = item.projectType === 'Main Project' ? '(Main Project)' : '(Additional Project)';
        const displayTitle = /\((main|additional)/i.test(item.project.namaProject)
          ? item.project.namaProject
          : `Timeline ${item.project.namaProject} ${suffix}`;
        wsDevProj.getCell(curRow, 4).value = displayTitle;
        wsDevProj.getCell(curRow, 5).value = item.projectType;
        const targetVal = isoToExcelDateOrString(item.targetDate);
        const actualVal = isoToExcelDateOrString(item.actualDate);
        wsDevProj.getCell(curRow, 6).value = targetVal;
        if (targetVal instanceof Date) wsDevProj.getCell(curRow, 6).numFmt = 'yyyy-mm-dd';
        wsDevProj.getCell(curRow, 7).value = mLabel;
        wsDevProj.getCell(curRow, 8).value = actualVal;
        if (actualVal instanceof Date) wsDevProj.getCell(curRow, 8).numFmt = 'yyyy-mm-dd';
        wsDevProj.getCell(curRow, 9).value = {
          formula: `IF(J${curRow}=1,1,0)`,
          result: item.timelineIndex,
        };
        wsDevProj.getCell(curRow, 9).numFmt = '0%';
        wsDevProj.getCell(curRow, 10).value = {
          formula: `IF(H${curRow}<=F${curRow},1,0)`,
          result: item.timelineIndex,
        };
        wsDevProj.getCell(curRow, 10).numFmt = '0';
        wsDevProj.getCell(curRow, 13).value = item.timelineNote || '';
        styleDetailDataRow(wsDevProj, curRow);
        curRow++;
      });
    } else {
      wsDevProj.getCell(curRow, 2).value = seq2a++;
      wsDevProj.getCell(curRow, 3).value = 'Effectiveness NPL Development Project';
      wsDevProj.getCell(curRow, 4).value = `Tidak ada project selesai (${mLabel})`;
      wsDevProj.getCell(curRow, 5).value = '-';
      wsDevProj.getCell(curRow, 6).value = '-';
      wsDevProj.getCell(curRow, 7).value = mLabel;
      wsDevProj.getCell(curRow, 8).value = '-';
      wsDevProj.getCell(curRow, 9).value = 0;
      wsDevProj.getCell(curRow, 9).numFmt = '0%';
      wsDevProj.getCell(curRow, 10).value = 0;
      wsDevProj.getCell(curRow, 10).numFmt = '0';
      styleDetailDataRow(wsDevProj, curRow);
      curRow++;
    }
    const endR = curRow - 1;
    safeMerge(wsDevProj, startR, 7, endR, 7);
    safeMerge(wsDevProj, startR, 11, endR, 11);
    safeMerge(wsDevProj, startR, 12, endR, 12);

    const kVal = (kpiM.timelineAccuracy.monthlyPct ?? 0) / 100;
    const kCell = wsDevProj.getCell(startR, 11);
    kCell.value = { formula: `AVERAGE(J${startR}:J${endR})`, result: kVal };
    kCell.numFmt = '0.0%';
    br1aMonthKCells.push(`K${startR}`);

    const lVal = (kpiM.timelineAccuracy.ytdPct ?? 0) / 100;
    const lCell = wsDevProj.getCell(startR, 12);
    lCell.value = {
      formula: `AVERAGE(${br1aMonthKCells.join(',')})`,
      result: lVal,
    };
    lCell.numFmt = '0.0%';
    lCell.font = TNR_BOLD;
    refs.br1aYtdCells[mIdx] = `'1. NPL Dev Project'!L${startR}`;
  }

  // --- Table 2b: Recommendation (New IIP/RM/Tools/Packaging) ---
  curRow += 2;
  curRow = writeDetailTableHeader(
    wsDevProj,
    curRow,
    '2b. Recommendation (New IIP/RM/Tools/Packaging) (BR1b)',
    STANDARD_DETAIL_HEADERS,
    true
  );
  const start2bDataRow = curRow;
  const br1bMonthKCells: string[] = [];
  let seq2b = 1;

  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mSup = monthSupports[mIdx];
    const recs: NplRecommendationEntry[] = (mSup?.nplStaff?.recommendations || []).filter(
      (r) => r.indicator.trim().length > 0
    );
    const mLabel = NPL_MONTHS_ID[mIdx];
    const kpiM = kpiByMonth[MONTHS[mIdx]];
    if (recs.length === 0 && kpiM.recommendation.monthlyPct === null) continue;

    const startR = curRow;
    if (recs.length > 0) {
      recs.forEach((rec, rIdx) => {
        wsDevProj.getCell(curRow, 2).value = seq2b++;
        wsDevProj.getCell(curRow, 3).value = 'Recommendation (New IIP/RM/Tools/Packaging)';
        wsDevProj.getCell(curRow, 4).value = rec.indicator;
        wsDevProj.getCell(curRow, 5).value = 'Dokumen SI / LHP';
        wsDevProj.getCell(curRow, 6).value = 'Min. 1 / bulan';
        // Keep col G unmerged in 2b so COUNTIF('1. NPL Dev Project'!$G$start:$G$end, G{r}) counts EVERY row!
        wsDevProj.getCell(curRow, 7).value = mLabel;
        if (rIdx === 0) {
          wsDevProj.getCell(curRow, 8).value = `${recs.length} recommendation`;
          wsDevProj.getCell(curRow, 9).value = 1;
          wsDevProj.getCell(curRow, 9).numFmt = '0%';
          wsDevProj.getCell(curRow, 10).value = {
            formula: `IF(COUNTA(D${startR}:D${startR + recs.length - 1})>=1,1,0)`,
            result: 1,
          };
          wsDevProj.getCell(curRow, 10).numFmt = '0';
        }
        wsDevProj.getCell(curRow, 13).value = rec.note || '';
        styleDetailDataRow(wsDevProj, curRow);
        curRow++;
      });
    } else {
      wsDevProj.getCell(curRow, 2).value = seq2b++;
      wsDevProj.getCell(curRow, 3).value = 'Recommendation (New IIP/RM/Tools/Packaging)';
      wsDevProj.getCell(curRow, 4).value = '';
      wsDevProj.getCell(curRow, 5).value = 'Dokumen SI / LHP';
      wsDevProj.getCell(curRow, 6).value = 'Min. 1 / bulan';
      // Leave col G empty when 0 docs so COUNTIF accurately returns 0!
      wsDevProj.getCell(curRow, 7).value = `${mLabel} (0)`;
      wsDevProj.getCell(curRow, 8).value = '0 recommendation';
      wsDevProj.getCell(curRow, 9).value = 0;
      wsDevProj.getCell(curRow, 9).numFmt = '0%';
      wsDevProj.getCell(curRow, 10).value = 0;
      wsDevProj.getCell(curRow, 10).numFmt = '0';
      styleDetailDataRow(wsDevProj, curRow);
      curRow++;
    }
    const endR = curRow - 1;
    safeMerge(wsDevProj, startR, 8, endR, 8);
    safeMerge(wsDevProj, startR, 11, endR, 11);
    safeMerge(wsDevProj, startR, 12, endR, 12);

    const kVal = (kpiM.recommendation.monthlyPct ?? 0) / 100;
    const kCell = wsDevProj.getCell(startR, 11);
    kCell.value = { formula: `J${startR}`, result: kVal };
    kCell.numFmt = '0.0%';
    br1bMonthKCells.push(`K${startR}`);

    const lVal = (kpiM.recommendation.ytdPct ?? 0) / 100;
    const lCell = wsDevProj.getCell(startR, 12);
    lCell.value = { formula: `AVERAGE(${br1bMonthKCells.join(',')})`, result: lVal };
    lCell.numFmt = '0.0%';
    lCell.font = TNR_BOLD;
    refs.br1bYtdCells[mIdx] = `'1. NPL Dev Project'!L${startR}`;
  }
  const end2bDataRow = Math.max(start2bDataRow, curRow - 1);

  // --- Table 2c: Closed Project ---
  curRow += 2;
  curRow = writeDetailTableHeader(
    wsDevProj,
    curRow,
    '2c. Closed Project (BR1c)',
    STANDARD_DETAIL_HEADERS,
    true
  );
  const start2cDataRow = curRow;
  const br1cMonthKCells: string[] = [];
  let seq2c = 1;

  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mRows = byMonth[mIdx];
    const mLabel = NPL_MONTHS_ID[mIdx];
    const kpiM = kpiByMonth[MONTHS[mIdx]];
    if (mRows.length === 0 && kpiM.closedProject.monthlyPct === null) continue;

    const startR = curRow;
    if (mRows.length > 0) {
      mRows.forEach((item, rIdx) => {
        wsDevProj.getCell(curRow, 2).value = seq2c++;
        wsDevProj.getCell(curRow, 3).value = 'Closed Project';
        const prefix = item.projectType === 'Main Project' ? 'Main Project - ' : 'Additional Project - ';
        const cleanName = item.project.namaProject.replace(/^Timeline\s+/i, '');
        wsDevProj.getCell(curRow, 4).value = /^(main|additional)\s+project/i.test(cleanName)
          ? cleanName
          : `${prefix}${cleanName}`;
        wsDevProj.getCell(curRow, 5).value = item.projectType;
        wsDevProj.getCell(curRow, 6).value = 'Min. 1 closed / bulan';
        // Keep col G unmerged in 2c so COUNTIF in 3a counts EVERY closed project in that month!
        wsDevProj.getCell(curRow, 7).value = mLabel;
        if (rIdx === 0) {
          wsDevProj.getCell(curRow, 8).value = `${mRows.length} closed project`;
        }
        wsDevProj.getCell(curRow, 9).value = 1;
        wsDevProj.getCell(curRow, 9).numFmt = '0%';
        wsDevProj.getCell(curRow, 10).value = 1;
        wsDevProj.getCell(curRow, 10).numFmt = '0';
        wsDevProj.getCell(curRow, 13).value = item.timelineNote || '';
        styleDetailDataRow(wsDevProj, curRow);
        curRow++;
      });
    } else {
      wsDevProj.getCell(curRow, 2).value = seq2c++;
      wsDevProj.getCell(curRow, 3).value = 'Closed Project';
      wsDevProj.getCell(curRow, 4).value = '';
      wsDevProj.getCell(curRow, 5).value = '-';
      wsDevProj.getCell(curRow, 6).value = 'Min. 1 closed / bulan';
      wsDevProj.getCell(curRow, 7).value = `${mLabel} (0)`;
      wsDevProj.getCell(curRow, 8).value = '0 closed project';
      wsDevProj.getCell(curRow, 9).value = 0;
      wsDevProj.getCell(curRow, 9).numFmt = '0%';
      wsDevProj.getCell(curRow, 10).value = 0;
      wsDevProj.getCell(curRow, 10).numFmt = '0';
      styleDetailDataRow(wsDevProj, curRow);
      curRow++;
    }
    const endR = curRow - 1;
    safeMerge(wsDevProj, startR, 8, endR, 8);
    safeMerge(wsDevProj, startR, 11, endR, 11);
    safeMerge(wsDevProj, startR, 12, endR, 12);

    const kVal = (kpiM.closedProject.monthlyPct ?? 0) / 100;
    const kCell = wsDevProj.getCell(startR, 11);
    kCell.value = {
      formula: mRows.length > 0 ? `IF(COUNTA(D${startR}:D${endR})>=1,1,0)` : '0',
      result: kVal,
    };
    kCell.numFmt = '0.0%';
    br1cMonthKCells.push(`K${startR}`);

    const lVal = (kpiM.closedProject.ytdPct ?? 0) / 100;
    const lCell = wsDevProj.getCell(startR, 12);
    lCell.value = { formula: `AVERAGE(${br1cMonthKCells.join(',')})`, result: lVal };
    lCell.numFmt = '0.0%';
    lCell.font = TNR_BOLD;
    refs.br1cYtdCells[mIdx] = `'1. NPL Dev Project'!L${startR}`;
  }
  const end2cDataRow = Math.max(start2cDataRow, curRow - 1);

  // ============================================================================
  // SHEET 3: 2. NPL Dev Operation (NO FILL headers, Times New Roman 14)
  // ============================================================================
  setDetailSheetColumns(wsDevOp);
  wsDevOp.getCell(1, 2).value = `2. EFFECTIVENESS NPL DEVELOPMENT OPERATION — ${fullName} (${year})`;
  wsDevOp.getCell(1, 2).font = TNR_HEADER_14;
  wsDevOp.getRow(1).height = 24;

  // --- Table 3a: Productivity Level (COUNTIF referencing 2b & 2c!) ---
  const prodHeaders = [
    'No',
    'Goals (Section)',
    'Output Dokumen (2b)',
    'Closed Project (2c)',
    'Hari Kerja',
    'Bulan',
    'Achievement',
    '%-Ach',
    'Indeks',
    'Rata-rata Indeks',
    'Act Performance (YTD)',
    'Keterangan',
  ];
  let opRow = writeDetailTableHeader(
    wsDevOp,
    3,
    '3a. Productivity Level (BR2a — Target >= 5% / 1 per 20 Hari Kerja)',
    prodHeaders,
    false // Lampiran B: tanpa isian!
  );
  const start3aRow = opRow;
  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mLabel = NPL_MONTHS_ID[mIdx];
    const mSup = monthSupports[mIdx];
    const kpiM = kpiByMonth[MONTHS[mIdx]];
    const wDays =
      typeof mSup?.nplStaff?.workingDays === 'number' && mSup.nplStaff.workingDays > 0
        ? mSup.nplStaff.workingDays
        : kpiM.workingDays ?? NPL_DEFAULT_WORKING_DAYS;
    const outDocs = kpiM.recommendationCount;
    const closedCnt = kpiM.closedCount;
    const achRatio = wDays > 0 ? Math.max(outDocs, closedCnt) / wDays : 0;
    const idxVal = kpiM.productivity.monthlyPct !== null ? (kpiM.productivity.monthlyPct >= 100 ? 1 : 0) : null;

    wsDevOp.getCell(opRow, 2).value = mIdx + 1;
    wsDevOp.getCell(opRow, 3).value = 'Productivity Level';
    wsDevOp.getCell(opRow, 4).value = {
      formula: `COUNTIF('1. NPL Dev Project'!$G$${start2bDataRow}:$G$${end2bDataRow},G${opRow})`,
      result: outDocs,
    };
    wsDevOp.getCell(opRow, 4).numFmt = '0';
    wsDevOp.getCell(opRow, 5).value = {
      formula: `COUNTIF('1. NPL Dev Project'!$G$${start2cDataRow}:$G$${end2cDataRow},G${opRow})`,
      result: closedCnt,
    };
    wsDevOp.getCell(opRow, 5).numFmt = '0';
    wsDevOp.getCell(opRow, 6).value = kpiM.workingDays !== null ? wDays : null;
    wsDevOp.getCell(opRow, 6).numFmt = '0';
    wsDevOp.getCell(opRow, 7).value = mLabel;

    if (kpiM.productivity.ytdPct !== null && idxVal !== null) {
      wsDevOp.getCell(opRow, 8).value = {
        formula: `IF(F${opRow}>0,MAX(D${opRow},E${opRow})/F${opRow},0)`,
        result: achRatio,
      };
      wsDevOp.getCell(opRow, 8).numFmt = '0.0%';
      wsDevOp.getCell(opRow, 9).value = {
        formula: `MIN(1,H${opRow}/0.05)`,
        result: Math.min(1, achRatio / 0.05),
      };
      wsDevOp.getCell(opRow, 9).numFmt = '0%';
      wsDevOp.getCell(opRow, 10).value = {
        formula: `IF(H${opRow}>=0.05,1,0)`,
        result: idxVal,
      };
      wsDevOp.getCell(opRow, 10).numFmt = '0';
      wsDevOp.getCell(opRow, 11).value = { formula: `J${opRow}`, result: idxVal };
      wsDevOp.getCell(opRow, 11).numFmt = '0.0%';
      wsDevOp.getCell(opRow, 12).value = {
        formula: `AVERAGE($K$${start3aRow}:K${opRow})`,
        result: kpiM.productivity.ytdPct / 100,
      };
      wsDevOp.getCell(opRow, 12).numFmt = '0.0%';
      wsDevOp.getCell(opRow, 12).font = TNR_BOLD;
      refs.br2aYtdCells[mIdx] = `'2. NPL Dev Operation'!L${opRow}`;
    }
    wsDevOp.getCell(opRow, 13).value =
      mSup?.nplStaff?.workingDaysNote || (mIdx === 11 ? 'Hari kerja 21 estimasi' : '');
    styleDetailDataRow(wsDevOp, opRow, {
      4: { horizontal: 'center' },
      5: { horizontal: 'center' },
    });
    opRow++;
  }

  // --- Table 3b: Improvement Level (Kaizen) ---
  opRow += 2;
  opRow = writeDetailTableHeader(
    wsDevOp,
    opRow,
    '3b. Improvement Level (Kaizen) (BR2b — Target 1 Kaizen / Bulan)',
    STANDARD_DETAIL_HEADERS,
    false // Lampiran B: tanpa isian
  );
  const start3bRow = opRow;
  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mLabel = NPL_MONTHS_ID[mIdx];
    const mSup = monthSupports[mIdx];
    const npl = mSup?.nplStaff;
    const kpiM = kpiByMonth[MONTHS[mIdx]];
    const validKaizens = (mSup?.kaizenEntries || []).filter(
      (k) => k.desc.trim().length > 0 && !/^\[input kaizen/i.test(k.desc.trim())
    );
    const isBlank = Boolean(kpiM.kaizen.isBlankSlot);

    wsDevOp.getCell(opRow, 2).value = mIdx + 1;
    wsDevOp.getCell(opRow, 3).value = 'Improvement Level (Kaizen)';
    wsDevOp.getCell(opRow, 4).value = isBlank
      ? `[Input Kaizen ${mLabel} ${year}]`
      : validKaizens.length > 0
        ? validKaizens.map((k) => k.desc).join('; ')
        : kpiM.kaizen.monthlyPct === 0
          ? 'Belum ada Kaizen'
          : '';
    wsDevOp.getCell(opRow, 5).value = 'Kaizen';
    wsDevOp.getCell(opRow, 6).value = 1;
    wsDevOp.getCell(opRow, 6).numFmt = '0';
    wsDevOp.getCell(opRow, 7).value = mLabel;

    if (!isBlank && kpiM.kaizen.ytdPct !== null) {
      const achCount = kpiM.kaizenCount;
      const idxVal = achCount >= 1 ? 1 : 0;
      wsDevOp.getCell(opRow, 8).value = achCount;
      wsDevOp.getCell(opRow, 8).numFmt = '0';
      wsDevOp.getCell(opRow, 9).value = {
        formula: `IF(H${opRow}="","",MIN(1,H${opRow}/F${opRow}))`,
        result: idxVal,
      };
      wsDevOp.getCell(opRow, 9).numFmt = '0%';
      wsDevOp.getCell(opRow, 10).value = {
        formula: `IF(H${opRow}="","",IF(H${opRow}>=F${opRow},1,0))`,
        result: idxVal,
      };
      wsDevOp.getCell(opRow, 10).numFmt = '0';
      wsDevOp.getCell(opRow, 11).value = { formula: `IF(J${opRow}="","",J${opRow})`, result: idxVal };
      wsDevOp.getCell(opRow, 11).numFmt = '0.0%';
      wsDevOp.getCell(opRow, 12).value = {
        formula: `IF(K${opRow}="","",AVERAGE($K$${start3bRow}:K${opRow}))`,
        result: kpiM.kaizen.ytdPct / 100,
      };
      wsDevOp.getCell(opRow, 12).numFmt = '0.0%';
      wsDevOp.getCell(opRow, 12).font = TNR_BOLD;
      refs.br2bYtdCells[mIdx] = `'2. NPL Dev Operation'!L${opRow}`;
    } else if (isBlank) {
      // Leave H, I, J, K, L blank (with dynamic formula ready if user fills H in Excel!)
      wsDevOp.getCell(opRow, 9).value = { formula: `IF(H${opRow}="","",MIN(1,H${opRow}/F${opRow}))` };
      wsDevOp.getCell(opRow, 9).numFmt = '0%';
      wsDevOp.getCell(opRow, 10).value = { formula: `IF(H${opRow}="","",IF(H${opRow}>=F${opRow},1,0))` };
      wsDevOp.getCell(opRow, 10).numFmt = '0';
      wsDevOp.getCell(opRow, 11).value = { formula: `IF(J${opRow}="","",J${opRow})` };
      wsDevOp.getCell(opRow, 11).numFmt = '0.0%';
      wsDevOp.getCell(opRow, 12).value = { formula: `IF(K${opRow}="","",AVERAGE($K$${start3bRow}:K${opRow}))` };
      wsDevOp.getCell(opRow, 12).numFmt = '0.0%';
      wsDevOp.getCell(opRow, 13).value =
        npl?.kaizenNote || `Slot input ${mLabel} ${year} — isi angka 1 pada Achievement jika Kaizen selesai`;
      refs.br2bYtdCells[mIdx] = null;
    }

    if (!wsDevOp.getCell(opRow, 13).value) {
      wsDevOp.getCell(opRow, 13).value = npl?.kaizenNote || '';
    }
    styleDetailDataRow(wsDevOp, opRow);
    opRow++;
  }

  // --- Table 3c: SLA Completed ---
  opRow += 2;
  opRow = writeDetailTableHeader(
    wsDevOp,
    opRow,
    '3c. SLA Completed (BR2c — Target 1 SLA / Bulan)',
    STANDARD_DETAIL_HEADERS,
    false // Lampiran B: tanpa isian
  );
  const br2cMonthKCells: string[] = [];
  let seq3c = 1;

  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mLabel = NPL_MONTHS_ID[mIdx];
    const mSup = monthSupports[mIdx];
    const npl = mSup?.nplStaff;
    const kpiM = kpiByMonth[MONTHS[mIdx]];
    const validSlas = (mSup?.slaEntries || []).filter(
      (s) => s.desc.trim().length > 0 && !/^\[input aktivitas sla/i.test(s.desc.trim())
    );
    const isBlank = Boolean(kpiM.sla.isBlankSlot);

    if (validSlas.length === 0 && !isBlank && kpiM.sla.monthlyPct === null) continue;

    const startR = opRow;
    if (isBlank) {
      wsDevOp.getCell(opRow, 2).value = seq3c++;
      wsDevOp.getCell(opRow, 3).value = 'SLA Completed';
      wsDevOp.getCell(opRow, 4).value = `[Input Aktivitas SLA ${mLabel} ${year}]`;
      wsDevOp.getCell(opRow, 5).value = 'SLA';
      wsDevOp.getCell(opRow, 6).value = 'Min. 1 SLA / bulan';
      wsDevOp.getCell(opRow, 7).value = mLabel;
      wsDevOp.getCell(opRow, 13).value =
        npl?.slaNote || `Slot input ${mLabel} ${year} — isi aktivitas SLA yang diselesaikan`;
      styleDetailDataRow(wsDevOp, opRow);
      refs.br2cYtdCells[mIdx] = null;
      opRow++;
      continue;
    }

    if (validSlas.length > 0) {
      validSlas.forEach((s, rIdx) => {
        wsDevOp.getCell(opRow, 2).value = seq3c++;
        wsDevOp.getCell(opRow, 3).value = 'SLA Completed';
        wsDevOp.getCell(opRow, 4).value = s.desc;
        wsDevOp.getCell(opRow, 5).value = 'SLA';
        wsDevOp.getCell(opRow, 6).value = 'Min. 1 SLA / bulan';
        wsDevOp.getCell(opRow, 7).value = mLabel;
        if (rIdx === 0) {
          wsDevOp.getCell(opRow, 8).value = validSlas.length;
          wsDevOp.getCell(opRow, 8).numFmt = '0';
          wsDevOp.getCell(opRow, 9).value = 1;
          wsDevOp.getCell(opRow, 9).numFmt = '0%';
          wsDevOp.getCell(opRow, 10).value = {
            formula: `IF(H${startR}>=1,1,0)`,
            result: 1,
          };
          wsDevOp.getCell(opRow, 10).numFmt = '0';
        }
        styleDetailDataRow(wsDevOp, opRow);
        opRow++;
      });
    } else {
      wsDevOp.getCell(opRow, 2).value = seq3c++;
      wsDevOp.getCell(opRow, 3).value = 'SLA Completed';
      wsDevOp.getCell(opRow, 4).value = '-';
      wsDevOp.getCell(opRow, 5).value = 'SLA';
      wsDevOp.getCell(opRow, 6).value = 'Min. 1 SLA / bulan';
      wsDevOp.getCell(opRow, 7).value = mLabel;
      wsDevOp.getCell(opRow, 8).value = 0;
      wsDevOp.getCell(opRow, 9).value = 0;
      wsDevOp.getCell(opRow, 9).numFmt = '0%';
      wsDevOp.getCell(opRow, 10).value = 0;
      styleDetailDataRow(wsDevOp, opRow);
      opRow++;
    }
    const endR = opRow - 1;
    safeMerge(wsDevOp, startR, 7, endR, 7);
    safeMerge(wsDevOp, startR, 8, endR, 8);
    safeMerge(wsDevOp, startR, 11, endR, 11);
    safeMerge(wsDevOp, startR, 12, endR, 12);

    const kVal = (kpiM.sla.monthlyPct ?? 0) / 100;
    const kCell = wsDevOp.getCell(startR, 11);
    kCell.value = { formula: `J${startR}`, result: kVal };
    kCell.numFmt = '0.0%';
    br2cMonthKCells.push(`K${startR}`);

    const lVal = (kpiM.sla.ytdPct ?? 0) / 100;
    const lCell = wsDevOp.getCell(startR, 12);
    lCell.value = { formula: `AVERAGE(${br2cMonthKCells.join(',')})`, result: lVal };
    lCell.numFmt = '0.0%';
    lCell.font = TNR_BOLD;
    refs.br2cYtdCells[mIdx] = `'2. NPL Dev Operation'!L${startR}`;
  }

  // ============================================================================
  // SHEET 4: 3. Sensory & Report (Yellow #FFFF00 headers, Times New Roman 14)
  // ============================================================================
  setDetailSheetColumns(wsSensRep);
  wsSensRep.getCell(1, 2).value = `3. ACCURACY OF SENSORY ANALYSIS & REPORT — ${fullName} (${year})`;
  wsSensRep.getCell(1, 2).font = TNR_HEADER_14;
  wsSensRep.getRow(1).height = 24;

  // --- Table 4a: Sensory Analysis Quality ---
  let srRow = writeDetailTableHeader(
    wsSensRep,
    3,
    '4a. Sensory Analysis Quality (BR3a)',
    STANDARD_DETAIL_HEADERS,
    true
  );
  const br3aMonthKCells: string[] = [];
  let seq4a = 1;

  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mLabel = NPL_MONTHS_ID[mIdx];
    const mSup = monthSupports[mIdx];
    const npl = mSup?.nplStaff;
    const kpiM = kpiByMonth[MONTHS[mIdx]];
    const isBlank = Boolean(kpiM.sensoryQuality.isBlankSlot);

    if (isBlank) {
      wsSensRep.getCell(srRow, 2).value = seq4a++;
      wsSensRep.getCell(srRow, 3).value = 'Sensory Analysis Quality';
      wsSensRep.getCell(srRow, 4).value = `[Input Uji Sensori ${mLabel} ${year}]`;
      wsSensRep.getCell(srRow, 5).value = 'Metode';
      wsSensRep.getCell(srRow, 6).value = 'Uji Hedonik';
      wsSensRep.getCell(srRow, 7).value = mLabel;
      wsSensRep.getCell(srRow, 13).value =
        npl?.sensoryBlankNote ||
        `Slot input ${mLabel} ${year} — isi metode pada Achievement jika ada uji sensori, atau "-" jika tidak ada`;
      styleDetailDataRow(wsSensRep, srRow);
      refs.br3aYtdCells[mIdx] = null;
      srRow++;
      continue;
    }

    if (kpiM.sensoryQuality.monthlyPct === null) continue;

    const tests: NplSensoryTestEntry[] =
      (npl?.sensoryTests || []).filter((st) => !/^\[input uji sensori/i.test((st.testName || '').trim())).length > 0
        ? (npl?.sensoryTests || []).filter((st) => !/^\[input uji sensori/i.test((st.testName || '').trim()))
        : [
            {
              id: `empty-${mIdx}`,
              testName: '',
              methodStandard: 'Uji Hedonik',
              methodActual: '',
              attributeStandard: '5 Parameter',
              attributeActual: '',
            },
          ];

    const startR = srRow;
    tests.forEach((st) => {
      const [mIndexVal, aIndexVal] = evaluateSensoryEntryIndices(st);
      const tStart = srRow;
      // Row 1: Metode
      wsSensRep.getCell(srRow, 2).value = seq4a++;
      wsSensRep.getCell(srRow, 3).value = 'Sensory Analysis Quality';
      wsSensRep.getCell(srRow, 4).value = st.testName;
      wsSensRep.getCell(srRow, 5).value = 'Metode';
      wsSensRep.getCell(srRow, 6).value = st.methodStandard || 'Uji Hedonik';
      wsSensRep.getCell(srRow, 7).value = mLabel;
      wsSensRep.getCell(srRow, 8).value = st.methodActual || '';
      wsSensRep.getCell(srRow, 9).value = { formula: `IF(J${srRow}=1,1,0)`, result: mIndexVal };
      wsSensRep.getCell(srRow, 9).numFmt = '0%';
      wsSensRep.getCell(srRow, 10).value = {
        formula: `IF(AND(TRIM(H${srRow})<>"",TRIM(H${srRow})<>"-"),1,0)`,
        result: mIndexVal,
      };
      wsSensRep.getCell(srRow, 10).numFmt = '0';
      wsSensRep.getCell(srRow, 13).value = st.note || '';
      styleDetailDataRow(wsSensRep, srRow);
      srRow++;

      // Row 2: Atribut Mutu
      wsSensRep.getCell(srRow, 2).value = '';
      wsSensRep.getCell(srRow, 3).value = 'Sensory Analysis Quality';
      wsSensRep.getCell(srRow, 4).value = st.testName;
      wsSensRep.getCell(srRow, 5).value = 'Atribut Mutu';
      wsSensRep.getCell(srRow, 6).value = st.attributeStandard || '5 Parameter';
      wsSensRep.getCell(srRow, 7).value = mLabel;
      wsSensRep.getCell(srRow, 8).value = st.attributeActual || '';
      wsSensRep.getCell(srRow, 9).value = { formula: `IF(J${srRow}=1,1,0)`, result: aIndexVal };
      wsSensRep.getCell(srRow, 9).numFmt = '0%';
      wsSensRep.getCell(srRow, 10).value = {
        formula: `IF(AND(TRIM(H${srRow})<>"",TRIM(H${srRow})<>"-"),1,0)`,
        result: aIndexVal,
      };
      wsSensRep.getCell(srRow, 10).numFmt = '0';
      wsSensRep.getCell(srRow, 13).value = '';
      styleDetailDataRow(wsSensRep, srRow);
      safeMerge(wsSensRep, tStart, 4, srRow, 4);
      srRow++;
    });

    const endR = srRow - 1;
    safeMerge(wsSensRep, startR, 7, endR, 7);
    safeMerge(wsSensRep, startR, 11, endR, 11);
    safeMerge(wsSensRep, startR, 12, endR, 12);

    const kVal = (kpiM.sensoryQuality.monthlyPct ?? 0) / 100;
    const kCell = wsSensRep.getCell(startR, 11);
    kCell.value = { formula: `AVERAGE(J${startR}:J${endR})`, result: kVal };
    kCell.numFmt = '0.0%';
    br3aMonthKCells.push(`K${startR}`);

    const lVal = (kpiM.sensoryQuality.ytdPct ?? 0) / 100;
    const lCell = wsSensRep.getCell(startR, 12);
    lCell.value = { formula: `AVERAGE(${br3aMonthKCells.join(',')})`, result: lVal };
    lCell.numFmt = '0.0%';
    lCell.font = TNR_BOLD;
    refs.br3aYtdCells[mIdx] = `'3. Sensory & Report'!L${startR}`;
  }

  // --- Table 4b: Accuracy of Report ---
  srRow += 2;
  srRow = writeDetailTableHeader(
    wsSensRep,
    srRow,
    '4b. Accuracy of Report (BR3b — Indeks 1 jika Revisi <= 2)',
    STANDARD_DETAIL_HEADERS,
    true
  );
  const br3bMonthKCells: string[] = [];
  let seq4b = 1;

  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mLabel = NPL_MONTHS_ID[mIdx];
    const mSup = monthSupports[mIdx];
    const kpiM = kpiByMonth[MONTHS[mIdx]];
    const docs: NplReportAccuracyEntry[] = (mSup?.nplStaff?.reportDocs || []).filter(
      (d) => d.documentName.trim().length > 0
    );
    if (docs.length === 0) continue;

    const startR = srRow;
    docs.forEach((doc) => {
      const maxRev =
        typeof doc.maxRevisions === 'number' && Number.isFinite(doc.maxRevisions)
          ? doc.maxRevisions
          : NPL_MAX_REPORT_REVISIONS;
      const idxVal = doc.revisions <= maxRev ? 1 : 0;
      wsSensRep.getCell(srRow, 2).value = seq4b++;
      wsSensRep.getCell(srRow, 3).value = 'Accuracy of Report';
      wsSensRep.getCell(srRow, 4).value = doc.documentName;
      wsSensRep.getCell(srRow, 5).value = 'Revisi Dokumen';
      wsSensRep.getCell(srRow, 6).value = maxRev;
      wsSensRep.getCell(srRow, 6).numFmt = '0';
      wsSensRep.getCell(srRow, 7).value = mLabel;
      wsSensRep.getCell(srRow, 8).value = doc.revisions;
      wsSensRep.getCell(srRow, 8).numFmt = '0';
      wsSensRep.getCell(srRow, 9).value = { formula: `IF(J${srRow}=1,1,0)`, result: idxVal };
      wsSensRep.getCell(srRow, 9).numFmt = '0%';
      wsSensRep.getCell(srRow, 10).value = {
        formula: `IF(H${srRow}<=F${srRow},1,0)`,
        result: idxVal,
      };
      wsSensRep.getCell(srRow, 10).numFmt = '0';
      wsSensRep.getCell(srRow, 13).value = doc.note || '';
      styleDetailDataRow(wsSensRep, srRow);
      srRow++;
    });

    const endR = srRow - 1;
    safeMerge(wsSensRep, startR, 7, endR, 7);
    safeMerge(wsSensRep, startR, 11, endR, 11);
    safeMerge(wsSensRep, startR, 12, endR, 12);

    const kVal = (kpiM.reportAccuracy.monthlyPct ?? 0) / 100;
    const kCell = wsSensRep.getCell(startR, 11);
    kCell.value = { formula: `AVERAGE(J${startR}:J${endR})`, result: kVal };
    kCell.numFmt = '0.0%';
    br3bMonthKCells.push(`K${startR}`);

    const lVal = (kpiM.reportAccuracy.ytdPct ?? 0) / 100;
    const lCell = wsSensRep.getCell(startR, 12);
    lCell.value = { formula: `AVERAGE(${br3bMonthKCells.join(',')})`, result: lVal };
    lCell.numFmt = '0.0%';
    lCell.font = TNR_BOLD;
    refs.br3bYtdCells[mIdx] = `'3. Sensory & Report'!L${startR}`;
  }

  // ============================================================================
  // SHEET 5: 4. Maintaining NPL System Std. (Yellow #FFFF00 headers, TNR 14)
  // ============================================================================
  setDetailSheetColumns(wsMaintStd);
  wsMaintStd.getCell(1, 2).value = `4. MAINTAINING NPL SYSTEM STANDARD — ${fullName} (${year})`;
  wsMaintStd.getCell(1, 2).font = TNR_HEADER_14;
  wsMaintStd.getRow(1).height = 24;

  // --- Table 5a: System Compliance (ALL-PROJECTS YTD!) ---
  let msRow = writeDetailTableHeader(
    wsMaintStd,
    3,
    '5a. System Compliance (BP1a — 11 Tahapan NPL, YTD Rata-rata Semua Project)',
    STANDARD_DETAIL_HEADERS,
    true
  );
  const first5aDataRow = msRow;

  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mRows = byMonth[mIdx];
    const mLabel = NPL_MONTHS_ID[mIdx];
    const kpiM = kpiByMonth[MONTHS[mIdx]];
    if (mRows.length === 0) continue;

    const monthStartR = msRow;
    mRows.forEach((item) => {
      const stages =
        item.complianceStages.length > 0
          ? item.complianceStages
          : [
              {
                stageName: 'Surat Informasi',
                targetDate: item.targetDate,
                actualDate: item.actualDate,
                index: item.timelineIndex,
                note: '',
              },
            ];
      const pStart = msRow;
      const projLabel = `${item.project.namaProject} - ${item.projectType}`;
      stages.forEach((st, sIdx) => {
        wsMaintStd.getCell(msRow, 2).value = sIdx === 0 ? item.complianceCode : '';
        wsMaintStd.getCell(msRow, 3).value = 'System Compliance';
        wsMaintStd.getCell(msRow, 4).value = projLabel;
        wsMaintStd.getCell(msRow, 5).value = st.stageName;
        const tVal = isoToExcelDateOrString(st.targetDate);
        const aVal = isoToExcelDateOrString(st.actualDate);
        wsMaintStd.getCell(msRow, 6).value = tVal;
        if (tVal instanceof Date) wsMaintStd.getCell(msRow, 6).numFmt = 'yyyy-mm-dd';
        wsMaintStd.getCell(msRow, 7).value = mLabel;
        wsMaintStd.getCell(msRow, 8).value = aVal;
        if (aVal instanceof Date) wsMaintStd.getCell(msRow, 8).numFmt = 'yyyy-mm-dd';
        wsMaintStd.getCell(msRow, 9).value = { formula: `IF(J${msRow}=1,1,0)`, result: st.index };
        wsMaintStd.getCell(msRow, 9).numFmt = '0%';
        wsMaintStd.getCell(msRow, 10).value = {
          formula: `IF(H${msRow}<=F${msRow},1,0)`,
          result: st.index,
        };
        wsMaintStd.getCell(msRow, 10).numFmt = '0';
        wsMaintStd.getCell(msRow, 13).value = sIdx === 0 ? item.complianceNote || st.note || '' : st.note || '';
        styleDetailDataRow(wsMaintStd, msRow);
        msRow++;
      });
      const pEnd = msRow - 1;
      safeMerge(wsMaintStd, pStart, 2, pEnd, 2);
      safeMerge(wsMaintStd, pStart, 4, pEnd, 4);
      safeMerge(wsMaintStd, pStart, 11, pEnd, 11);
      // K holds THIS project's compliance index (only top-left cell in merged K range has value!)
      const kCell = wsMaintStd.getCell(pStart, 11);
      kCell.value = { formula: `AVERAGE(J${pStart}:J${pEnd})`, result: item.complianceIndex };
      kCell.numFmt = '0.0%';
    });

    const monthEndR = msRow - 1;
    safeMerge(wsMaintStd, monthStartR, 7, monthEndR, 7);
    safeMerge(wsMaintStd, monthStartR, 12, monthEndR, 12);

    // L holds ALL-PROJECTS YTD average: AVERAGE($K$first5aDataRow:K{monthEndR}) ignores blank merged cells!
    const lVal = (kpiM.systemCompliance.ytdPct ?? 0) / 100;
    const lCell = wsMaintStd.getCell(monthStartR, 12);
    lCell.value = {
      formula: `AVERAGE($K$${first5aDataRow}:K${monthEndR})`,
      result: lVal,
    };
    lCell.numFmt = '0.0%';
    lCell.font = TNR_BOLD;
    refs.bp1aYtdCells[mIdx] = `'4. Maintaining NPL System Std.'!L${monthStartR}`;
  }

  // --- Table 5b: Number of Complain ---
  msRow += 2;
  msRow = writeDetailTableHeader(
    wsMaintStd,
    msRow,
    '5b. Number of Complain (BP1b — Target 0 Complain / Bulan)',
    STANDARD_DETAIL_HEADERS,
    true
  );
  const start5bRow = msRow;
  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mLabel = NPL_MONTHS_ID[mIdx];
    const mSup = monthSupports[mIdx];
    const kpiM = kpiByMonth[MONTHS[mIdx]];
    if (kpiM.complain.ytdPct === null) continue;

    const compCnt = kpiM.complainCount ?? 0;
    const idxVal = compCnt <= 0 ? 1 : 0;

    wsMaintStd.getCell(msRow, 2).value = mIdx + 1;
    wsMaintStd.getCell(msRow, 3).value = 'Number of Complain';
    wsMaintStd.getCell(msRow, 4).value = `Complain Bulan ${mLabel}`;
    wsMaintStd.getCell(msRow, 5).value = 'Complain';
    wsMaintStd.getCell(msRow, 6).value = 0;
    wsMaintStd.getCell(msRow, 6).numFmt = '0';
    wsMaintStd.getCell(msRow, 7).value = mLabel;
    wsMaintStd.getCell(msRow, 8).value = compCnt;
    wsMaintStd.getCell(msRow, 8).numFmt = '0';
    wsMaintStd.getCell(msRow, 9).value = { formula: `IF(J${msRow}=1,1,0)`, result: idxVal };
    wsMaintStd.getCell(msRow, 9).numFmt = '0%';
    wsMaintStd.getCell(msRow, 10).value = {
      formula: `IF(H${msRow}<=F${msRow},1,0)`,
      result: idxVal,
    };
    wsMaintStd.getCell(msRow, 10).numFmt = '0';
    wsMaintStd.getCell(msRow, 11).value = { formula: `J${msRow}`, result: idxVal };
    wsMaintStd.getCell(msRow, 11).numFmt = '0.0%';
    wsMaintStd.getCell(msRow, 12).value = {
      formula: `AVERAGE($K$${start5bRow}:K${msRow})`,
      result: kpiM.complain.ytdPct / 100,
    };
    wsMaintStd.getCell(msRow, 12).numFmt = '0.0%';
    wsMaintStd.getCell(msRow, 12).font = TNR_BOLD;
    wsMaintStd.getCell(msRow, 13).value =
      mSup?.nplStaff?.complainNote || (compCnt === 0 ? 'No Complain' : `${compCnt} Complain`);
    styleDetailDataRow(wsMaintStd, msRow);
    refs.bp1bYtdCells[mIdx] = `'4. Maintaining NPL System Std.'!L${msRow}`;
    msRow++;
  }

  // --- Table 5c: Documentation & Filling (Bi-monthly per 2 bulan) ---
  msRow += 2;
  msRow = writeDetailTableHeader(
    wsMaintStd,
    msRow,
    '5c. Documentation & Filling (BP1c — Audit per 2 Bulan)',
    STANDARD_DETAIL_HEADERS,
    true
  );

  // Collect audits by period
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
      if (auditsByPeriod[e.period]) auditsByPeriod[e.period].push(e);
    });
  });

  const bp1cPeriodKCells: string[] = [];
  let seq5c = 1;
  const periodLRefMap: Record<NplAuditPeriodKey, string | null> = {
    'Jan-Feb': null,
    'Mar-Apr': null,
    'Mei-Jun': null,
    'Jul-Ags': null,
    'Sep-Okt': null,
    'Nov-Des': null,
  };

  NPL_AUDIT_PERIODS.forEach((pDef) => {
    if (pDef.months[0] + 1 > upToMonth) return;
    const entries = auditsByPeriod[pDef.key];
    const startR = msRow;

    if (entries.length > 0) {
      entries.forEach((entry) => {
        const targetDec = (entry.targetPct > 0 ? entry.targetPct : 100) / 100;
        const actualDec = entry.actualPct !== null ? entry.actualPct / 100 : null;
        const idxVal = actualDec !== null ? Math.min(1, Math.max(0, actualDec / targetDec)) : null;

        wsMaintStd.getCell(msRow, 2).value = seq5c++;
        wsMaintStd.getCell(msRow, 3).value = 'Documentation & Filling';
        wsMaintStd.getCell(msRow, 4).value = entry.auditName;
        wsMaintStd.getCell(msRow, 5).value = 'Audit Dokumen';
        wsMaintStd.getCell(msRow, 6).value = targetDec;
        wsMaintStd.getCell(msRow, 6).numFmt = '0%';
        wsMaintStd.getCell(msRow, 7).value = pDef.label;
        wsMaintStd.getCell(msRow, 8).value = actualDec;
        wsMaintStd.getCell(msRow, 8).numFmt = '0%';
        if (idxVal !== null) {
          wsMaintStd.getCell(msRow, 9).value = {
            formula: `IF(H${msRow}="","",MIN(1,H${msRow}/F${msRow}))`,
            result: idxVal,
          };
          wsMaintStd.getCell(msRow, 9).numFmt = '0%';
          wsMaintStd.getCell(msRow, 10).value = {
            formula: `IF(H${msRow}="","",MIN(1,H${msRow}/F${msRow}))`,
            result: idxVal,
          };
          wsMaintStd.getCell(msRow, 10).numFmt = '0.00';
        }
        wsMaintStd.getCell(msRow, 13).value = entry.note || '';
        styleDetailDataRow(wsMaintStd, msRow);
        msRow++;
      });
    } else {
      // Fallback row if docScore exists for either month in the period
      const fallbackScores = pDef.months
        .map((mi) => monthSupports[mi]?.docScore)
        .filter((v): v is number => typeof v === 'number' && v > 0);
      const actualDec =
        fallbackScores.length > 0
          ? fallbackScores.reduce((a, b) => a + b, 0) / fallbackScores.length / 100
          : null;
      const idxVal = actualDec !== null ? Math.min(1, actualDec) : null;

      wsMaintStd.getCell(msRow, 2).value = seq5c++;
      wsMaintStd.getCell(msRow, 3).value = 'Documentation & Filling';
      wsMaintStd.getCell(msRow, 4).value = `Audit Periode ${pDef.label}`;
      wsMaintStd.getCell(msRow, 5).value = 'Audit Dokumen';
      wsMaintStd.getCell(msRow, 6).value = 1;
      wsMaintStd.getCell(msRow, 6).numFmt = '0%';
      wsMaintStd.getCell(msRow, 7).value = pDef.label;
      wsMaintStd.getCell(msRow, 8).value = actualDec;
      wsMaintStd.getCell(msRow, 8).numFmt = '0%';
      if (idxVal !== null) {
        wsMaintStd.getCell(msRow, 9).value = { formula: `MIN(1,H${msRow}/F${msRow})`, result: idxVal };
        wsMaintStd.getCell(msRow, 9).numFmt = '0%';
        wsMaintStd.getCell(msRow, 10).value = { formula: `MIN(1,H${msRow}/F${msRow})`, result: idxVal };
        wsMaintStd.getCell(msRow, 10).numFmt = '0.00';
      }
      styleDetailDataRow(wsMaintStd, msRow);
      msRow++;
    }

    const endR = msRow - 1;
    safeMerge(wsMaintStd, startR, 7, endR, 7);
    safeMerge(wsMaintStd, startR, 11, endR, 11);
    safeMerge(wsMaintStd, startR, 12, endR, 12);

    const kpiForPeriod = kpiByMonth[MONTHS[pDef.months[0]]];
    if (kpiForPeriod.documentation.monthlyPct !== null) {
      const kCell = wsMaintStd.getCell(startR, 11);
      kCell.value = {
        formula: `AVERAGE(J${startR}:J${endR})`,
        result: kpiForPeriod.documentation.monthlyPct / 100,
      };
      kCell.numFmt = '0.0%';
      bp1cPeriodKCells.push(`K${startR}`);

      const lCell = wsMaintStd.getCell(startR, 12);
      lCell.value = {
        formula: `AVERAGE(${bp1cPeriodKCells.join(',')})`,
        result: (kpiForPeriod.documentation.ytdPct ?? 0) / 100,
      };
      lCell.numFmt = '0.0%';
      lCell.font = TNR_BOLD;
      periodLRefMap[pDef.key] = `'4. Maintaining NPL System Std.'!L${startR}`;
    }
  });

  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const pKey = getAuditPeriodForMonth(mIdx);
    refs.bp1cYtdCells[mIdx] = periodLRefMap[pKey];
  }

  // ============================================================================
  // SHEET 1: Scorecard (Unified MTPP Clean Blue theme, Arial, A..I + Jan..Des)
  // ============================================================================
  const scWidths = [5, 8, 28, 10, 2, 52, 9, 9, 11];
  scWidths.forEach((w, idx) => {
    wsScorecard.getColumn(idx + 1).width = w;
  });
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const baseC = 10 + mIdx * 3;
    wsScorecard.getColumn(baseC).width = 10;
    wsScorecard.getColumn(baseC + 1).width = 9.5;
    wsScorecard.getColumn(baseC + 2).width = 9;
  }

  // Header Identity Block (Rows 1..6)
  safeMerge(wsScorecard, 1, 2, 1, 9);
  wsScorecard.getCell(1, 2).value = 'PT. EKA BOGAINTI — INDIVIDUAL PERFORMANCE PLAN (IPP)';
  wsScorecard.getCell(1, 2).font = SHEET_TITLE_FONT;
  wsScorecard.getCell(1, 2).alignment = { horizontal: 'left', vertical: 'middle' };
  wsScorecard.getRow(1).height = 24;

  const metaRows: [string, string, string, string][] = [
    ['Nama', fullName, 'Periode', year],
    ['NIK', nik, 'Section Head', sectionHeadName],
    ['Posisi', position, 'Manager', managerName],
    ['Perusahaan', 'PT. Eka Bogainti', 'Section', 'NPL (New Product Launch)'],
  ];
  metaRows.forEach(([k1, v1, k2, v2], idx) => {
    const r = 3 + idx;
    wsScorecard.getRow(r).height = 19;
    safeMerge(wsScorecard, r, 2, r, 3);
    safeMerge(wsScorecard, r, 4, r, 6);
    safeMerge(wsScorecard, r, 8, r, 9);

    wsScorecard.getCell(r, 2).value = k1;
    wsScorecard.getCell(r, 4).value = `: ${v1}`;
    wsScorecard.getCell(r, 7).value = k2;
    wsScorecard.getCell(r, 8).value = `: ${v2}`;

    for (let c = 2; c <= 9; c++) {
      const cell = wsScorecard.getCell(r, c);
      const isLabel = c === 2 || c === 3 || c === 7;
      cell.font = isLabel ? TNR_BOLD : TNR_BODY;
      cell.fill = isLabel ? META_FILL : cleanSolidFill(MTPP_EXCEL_THEME.dataWhite);
      cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      cell.border = THIN_BORDER;
    }
  });

  // Table Headers (Rows 9..10) — D:E merged seamlessly so there is zero awkward blank column
  const scHdrTop = 9;
  const scHdrSub = 10;
  wsScorecard.getRow(scHdrTop).height = 24;
  wsScorecard.getRow(scHdrSub).height = 21;

  const leftHeaderSpans: Array<{ c1: number; c2: number; label: string }> = [
    { c1: 1, c2: 1, label: 'No' },
    { c1: 2, c2: 2, label: 'Kode' },
    { c1: 3, c2: 3, label: 'Kelompok' },
    { c1: 4, c2: 5, label: 'Kategori' },
    { c1: 6, c2: 6, label: 'Parameter / KPI Indicator' },
    { c1: 7, c2: 7, label: 'Bobot' },
    { c1: 8, c2: 8, label: 'Target' },
    { c1: 9, c2: 9, label: 'Kategori %' },
  ];
  leftHeaderSpans.forEach(({ c1, c2, label }) => {
    safeMerge(wsScorecard, scHdrTop, c1, scHdrSub, c2);
    const cell = wsScorecard.getCell(scHdrTop, c1);
    cell.value = label;
    for (let r = scHdrTop; r <= scHdrSub; r++) {
      for (let c = c1; c <= c2; c++) {
        const cur = wsScorecard.getCell(r, c);
        cur.font = TNR_HEADER_14_WHITE;
        cur.fill = THEME_BLUE_FILL;
        cur.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cur.border = THIN_BORDER;
      }
    }
  });

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const baseC = 10 + mIdx * 3;
    safeMerge(wsScorecard, scHdrTop, baseC, scHdrTop, baseC + 2);
    const mCell = wsScorecard.getCell(scHdrTop, baseC);
    mCell.value = NPL_MONTHS_ID[mIdx];
    for (let k = 0; k < 3; k++) {
      const topC = wsScorecard.getCell(scHdrTop, baseC + k);
      topC.font = TNR_HEADER_14_WHITE;
      topC.fill = THEME_BLUE_FILL;
      topC.alignment = { horizontal: 'center', vertical: 'middle' };
      topC.border = THIN_BORDER;

      const subCell = wsScorecard.getCell(scHdrSub, baseC + k);
      subCell.value = k === 0 ? 'Actual' : k === 1 ? '% Ach' : 'Value';
      subCell.font = TNR_BOLD;
      subCell.fill = THEME_SUB_FILL;
      subCell.alignment = { horizontal: 'center', vertical: 'middle' };
      subCell.border = THIN_BORDER;
    }
  }

  // Goals Rows (11 indicators)
  let scRow = 11;
  const firstScoreRow = scRow;
  const refLookup: Record<string, (string | null)[]> = {
    timelineAccuracy: refs.br1aYtdCells,
    recommendation: refs.br1bYtdCells,
    closedProject: refs.br1cYtdCells,
    productivity: refs.br2aYtdCells,
    kaizen: refs.br2bYtdCells,
    sla: refs.br2cYtdCells,
    sensoryQuality: refs.br3aYtdCells,
    reportAccuracy: refs.br3bYtdCells,
    systemCompliance: refs.bp1aYtdCells,
    complain: refs.bp1bYtdCells,
    documentation: refs.bp1cYtdCells,
  };

  const goalsGroupSpans: Array<{ group: string; startR: number; endR: number }> = [];

  NPL_STAFF_INDICATOR_SPECS.forEach((spec, idx) => {
    wsScorecard.getRow(scRow).height = estimateAdaptiveRowHeight(
      [
        { value: spec.label, colWidth: scWidths[5] },
        { value: spec.groupTitle, colWidth: scWidths[2] },
      ],
      21,
      13.5
    );
    wsScorecard.getCell(scRow, 1).value = idx + 1;
    wsScorecard.getCell(scRow, 2).value = spec.code;
    wsScorecard.getCell(scRow, 3).value = spec.groupTitle;
    safeMerge(wsScorecard, scRow, 4, scRow, 5);
    wsScorecard.getCell(scRow, 4).value = 'Goals';
    wsScorecard.getCell(scRow, 6).value = spec.label;
    wsScorecard.getCell(scRow, 7).value = spec.weightPct / 100;
    wsScorecard.getCell(scRow, 7).numFmt = '0%';
    wsScorecard.getCell(scRow, 8).value = spec.targetPct / 100;
    wsScorecard.getCell(scRow, 8).numFmt = '0%';
    wsScorecard.getCell(scRow, 9).value = 0.8;
    wsScorecard.getCell(scRow, 9).numFmt = '0%';

    const lastSpan = goalsGroupSpans[goalsGroupSpans.length - 1];
    if (lastSpan && lastSpan.group === spec.groupTitle) {
      lastSpan.endR = scRow;
    } else {
      goalsGroupSpans.push({ group: spec.groupTitle, startR: scRow, endR: scRow });
    }

    for (let c = 1; c <= 9; c++) {
      const cell = wsScorecard.getCell(scRow, c);
      cell.font = c === 2 || c === 3 ? TNR_BOLD : TNR_BODY;
      cell.border = THIN_BORDER;
      if (c === 3 || c === 4 || c === 5) {
        cell.fill = META_FILL;
      }
      cell.alignment = {
        horizontal: c === 3 || c === 6 ? 'left' : 'center',
        vertical: 'middle',
        wrapText: true,
      };
    }

    const detailRefArr = refLookup[spec.key] || [];
    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const baseC = 10 + mIdx * 3;
      const actCol = colLetter(baseC);
      const achCol = colLetter(baseC + 1);
      const kpiCell = kpiByMonth[MONTHS[mIdx]][spec.key];
      const detailRef = mIdx < upToMonth ? detailRefArr[mIdx] : null;

      const cAct = wsScorecard.getCell(scRow, baseC);
      const cAch = wsScorecard.getCell(scRow, baseC + 1);
      const cVal = wsScorecard.getCell(scRow, baseC + 2);

      if (detailRef && kpiCell.ytdPct !== null) {
        cAct.value = { formula: detailRef, result: kpiCell.ytdPct / 100 };
        cAch.value = {
          formula: `IF(${actCol}${scRow}="","",MIN(1,${actCol}${scRow}/$H${scRow}))`,
          result: (kpiCell.achPct ?? 0) / 100,
        };
        cVal.value = {
          formula: `IF(${achCol}${scRow}="","",${achCol}${scRow}*$G${scRow}*$I${scRow}*100)`,
          result: kpiCell.value ?? 0,
        };
      } else {
        // Leave Actual blank (e.g., Dec Kaizen/SLA/Sensory empty slot) and keep formulas safe
        cAct.value = null;
        cAch.value = { formula: `IF(${actCol}${scRow}="","",MIN(1,${actCol}${scRow}/$H${scRow}))` };
        cVal.value = { formula: `IF(${achCol}${scRow}="","",${achCol}${scRow}*$G${scRow}*$I${scRow}*100)` };
      }

      cAct.numFmt = '0.0%';
      cAch.numFmt = '0.0%';
      cVal.numFmt = '0.00';
      [cAct, cAch, cVal].forEach((cell) => {
        cell.font = TNR_BODY;
        cell.border = THIN_BORDER;
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      });
    }
    scRow++;
  });

  // Merge identical consecutive Kelompok cells for clean vertical grouping
  goalsGroupSpans.forEach(({ startR, endR }) => {
    safeMerge(wsScorecard, startR, 3, endR, 3);
  });

  // Behavior Review Rows (5 indicators x 20% of 20%)
  const behaviorSpecs: { key: 'resp' | 'pos' | 'exc' | 'compas' | 'team'; code: string; label: string }[] = [
    { key: 'resp', code: 'BH1', label: 'Responsiveness' },
    { key: 'pos', code: 'BH2', label: 'Positivity' },
    { key: 'exc', code: 'BH3', label: 'Excellence' },
    { key: 'compas', code: 'BH4', label: 'Compassion' },
    { key: 'team', code: 'BH5', label: 'Teamwork' },
  ];

  const behaviorStartRow = scRow;
  behaviorSpecs.forEach((bSpec, bIdx) => {
    wsScorecard.getRow(scRow).height = 20;
    wsScorecard.getCell(scRow, 1).value = 12 + bIdx;
    wsScorecard.getCell(scRow, 2).value = bSpec.code;
    wsScorecard.getCell(scRow, 3).value = 'Behavior Review';
    safeMerge(wsScorecard, scRow, 4, scRow, 5);
    wsScorecard.getCell(scRow, 4).value = 'Behavior';
    wsScorecard.getCell(scRow, 6).value = bSpec.label;
    wsScorecard.getCell(scRow, 7).value = 0.2;
    wsScorecard.getCell(scRow, 7).numFmt = '0%';
    wsScorecard.getCell(scRow, 8).value = 1;
    wsScorecard.getCell(scRow, 8).numFmt = '0%';
    wsScorecard.getCell(scRow, 9).value = 0.2;
    wsScorecard.getCell(scRow, 9).numFmt = '0%';

    for (let c = 1; c <= 9; c++) {
      const cell = wsScorecard.getCell(scRow, c);
      cell.font = c === 2 || c === 3 ? TNR_BOLD : TNR_BODY;
      cell.border = THIN_BORDER;
      if (c === 3 || c === 4 || c === 5) {
        cell.fill = META_FILL;
      }
      cell.alignment = {
        horizontal: c === 3 || c === 6 ? 'left' : 'center',
        vertical: 'middle',
        wrapText: true,
      };
    }

    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const baseC = 10 + mIdx * 3;
      const actCol = colLetter(baseC);
      const achCol = colLetter(baseC + 1);
      const bCell = kpiByMonth[MONTHS[mIdx]][bSpec.key];

      const cAct = wsScorecard.getCell(scRow, baseC);
      const cAch = wsScorecard.getCell(scRow, baseC + 1);
      const cVal = wsScorecard.getCell(scRow, baseC + 2);

      if (mIdx < upToMonth && bCell.ytdPct !== null) {
        cAct.value = bCell.ytdPct / 100;
        cAch.value = {
          formula: `IF(${actCol}${scRow}="","",MIN(1,${actCol}${scRow}/$H${scRow}))`,
          result: (bCell.achPct ?? 0) / 100,
        };
        cVal.value = {
          formula: `IF(${achCol}${scRow}="","",${achCol}${scRow}*$G${scRow}*$I${scRow}*100)`,
          result: bCell.value ?? 0,
        };
      } else {
        cAct.value = null;
        cAch.value = { formula: `IF(${actCol}${scRow}="","",MIN(1,${actCol}${scRow}/$H${scRow}))` };
        cVal.value = { formula: `IF(${achCol}${scRow}="","",${achCol}${scRow}*$G${scRow}*$I${scRow}*100)` };
      }

      cAct.numFmt = '0.0%';
      cAch.numFmt = '0.0%';
      cVal.numFmt = '0.00';
      [cAct, cAch, cVal].forEach((cell) => {
        cell.font = TNR_BODY;
        cell.border = THIN_BORDER;
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      });
    }
    scRow++;
  });
  safeMerge(wsScorecard, behaviorStartRow, 3, scRow - 1, 3);

  const lastScoreRow = scRow - 1;

  // TOTAL Row (Clean Blue accent #D9E1F2 + CLEAN_TOTAL_BORDER)
  wsScorecard.getRow(scRow).height = 24;
  safeMerge(wsScorecard, scRow, 1, scRow, 6);
  wsScorecard.getCell(scRow, 1).value = 'TOTAL SCORE';
  wsScorecard.getCell(scRow, 7).value = 1;
  wsScorecard.getCell(scRow, 7).numFmt = '0%';
  wsScorecard.getCell(scRow, 8).value = 1;
  wsScorecard.getCell(scRow, 8).numFmt = '0%';
  wsScorecard.getCell(scRow, 9).value = 1;
  wsScorecard.getCell(scRow, 9).numFmt = '0%';
  for (let c = 1; c <= 9; c++) {
    const cell = wsScorecard.getCell(scRow, c);
    cell.fill = TOTAL_FILL;
    cell.border = CLEAN_TOTAL_BORDER;
    cell.font = TOTAL_FONT;
    cell.alignment = { horizontal: c === 1 ? 'left' : 'center', vertical: 'middle' };
  }

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const baseC = 10 + mIdx * 3;
    const valCol = colLetter(baseC + 2);
    const totalVal = mIdx < upToMonth ? kpiByMonth[MONTHS[mIdx]].totalScore : 0;

    wsScorecard.getCell(scRow, baseC).value = '';
    wsScorecard.getCell(scRow, baseC + 1).value = '';
    const totCell = wsScorecard.getCell(scRow, baseC + 2);
    totCell.value = {
      formula: `SUM(${valCol}${firstScoreRow}:${valCol}${lastScoreRow})`,
      result: Number(totalVal.toFixed(2)),
    };
    totCell.numFmt = '0.00';
    for (let k = 0; k < 3; k++) {
      const cell = wsScorecard.getCell(scRow, baseC + k);
      cell.font = TOTAL_FONT;
      cell.fill = TOTAL_FILL;
      cell.border = CLEAN_TOTAL_BORDER;
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    }
  }

  // Clean 3-party approval block below Scorecard
  const sigRow = scRow + 3;
  const sigBlocks: Array<{ c1: number; c2: number; title: string; name: string; role: string }> = [
    { c1: 2, c2: 4, title: 'Dibuat Oleh,', name: fullName, role: position },
    { c1: 6, c2: 6, title: 'Diperiksa Oleh,', name: sectionHeadName, role: 'Section Head NPL' },
    { c1: 8, c2: 12, title: 'Disetujui Oleh,', name: managerName, role: 'Manager Product Research' },
  ];
  sigBlocks.forEach(({ c1, c2, title, name, role }) => {
    safeMerge(wsScorecard, sigRow, c1, sigRow, c2);
    safeMerge(wsScorecard, sigRow + 4, c1, sigRow + 4, c2);
    safeMerge(wsScorecard, sigRow + 5, c1, sigRow + 5, c2);
    const tCell = wsScorecard.getCell(sigRow, c1);
    tCell.value = title;
    tCell.font = TNR_BOLD;
    tCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const nCell = wsScorecard.getCell(sigRow + 4, c1);
    nCell.value = name;
    nCell.font = { ...TNR_BOLD, underline: true };
    nCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const rCell = wsScorecard.getCell(sigRow + 5, c1);
    rCell.value = role;
    rCell.font = MUTED_FONT;
    rCell.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  wsScorecard.getRow(sigRow).height = 20;
  wsScorecard.getRow(sigRow + 4).height = 20;
  wsScorecard.getRow(sigRow + 5).height = 18;

  // ============================================================================
  // SHEET 6: NPL Launch (Unified MTPP Clean Blue theme, Arial)
  // ============================================================================
  wsLaunch.getColumn(1).width = 3;
  wsLaunch.getColumn(2).width = 7;
  wsLaunch.getColumn(3).width = 52;
  wsLaunch.getColumn(4).width = 24;

  safeMerge(wsLaunch, 2, 2, 2, 4);
  wsLaunch.getCell(2, 2).value = `NPL LAUNCH ${year} — ${fullName}`;
  wsLaunch.getCell(2, 2).font = SHEET_TITLE_FONT;
  wsLaunch.getCell(2, 2).alignment = { horizontal: 'left', vertical: 'middle' };
  wsLaunch.getRow(2).height = 24;

  const launchHeaders = ['No', 'Nama Menu', 'Tanggal Launch'];
  wsLaunch.getRow(4).height = 24;
  launchHeaders.forEach((h, idx) => {
    const cell = wsLaunch.getCell(4, 2 + idx);
    cell.value = h;
    cell.font = HEADER_FONT;
    cell.fill = HEADER_BLUE_FILL;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = THIN_BORDER;
  });

  const launchEntries: NplLaunchEntry[] = collectNplLaunchEntries(manualKPIs, normPic, year);
  let lRow = 5;
  launchEntries.forEach((item, idx) => {
    wsLaunch.getRow(lRow).height = estimateAdaptiveRowHeight(
      [{ value: item.menuName, colWidth: 52 }],
      20,
      13.5
    );
    wsLaunch.getCell(lRow, 2).value = idx + 1;
    wsLaunch.getCell(lRow, 3).value = item.menuName;
    wsLaunch.getCell(lRow, 4).value = item.launchDate;
    for (let c = 2; c <= 4; c++) {
      const cell = wsLaunch.getCell(lRow, c);
      cell.font = BODY_FONT;
      cell.border = THIN_BORDER;
      cell.alignment = {
        horizontal: c === 3 ? 'left' : 'center',
        vertical: 'middle',
        wrapText: true,
      };
    }
    lRow++;
  });

  // ============================================================================
  // SHEET 7: Cost Trial (Unified MTPP Clean Blue theme, Main E..J & Additional O..T)
  // ============================================================================
  // Narrow unused spacer cols A..D and K..N so Main (E..J) & Additional (O..T) sit neatly while
  // preserving exact column coordinates for lossless import round-trip.
  [1, 2, 3, 4].forEach((colIdx) => {
    wsCostTrial.getColumn(colIdx).width = 2;
  });
  [11, 12, 13, 14].forEach((colIdx) => {
    wsCostTrial.getColumn(colIdx).width = 3;
  });
  const costMainWidths: [number, number][] = [
    [5, 18],
    [6, 40],
    [7, 16],
    [8, 19],
    [9, 42],
    [10, 20],
    [15, 18],
    [16, 40],
    [17, 16],
    [18, 19],
    [19, 42],
    [20, 20],
  ];
  costMainWidths.forEach(([colIdx, w]) => {
    wsCostTrial.getColumn(colIdx).width = w;
  });

  const allForms: NplCostTrialForm[] = collectNplCostTrialForms(manualKPIs, normPic, year);
  const mainForms = allForms.filter((f) => f.formType === 'main');
  const additionalForms = allForms.filter((f) => f.formType === 'additional');

  const rekapRefs: {
    projectName: string;
    formLabel: string;
    targetFinish: string;
    pic: string;
    totalCellRef: string;
    totalVal: number;
  }[] = [];

  const writeCostTrialFormColumn = (
    forms: NplCostTrialForm[],
    baseCol: number, // 5 (E) for main, 15 (O) for additional
    formLabel: string
  ): number => {
    let r = 2;
    const costColLetter = colLetter(baseCol + 3); // H or R

    forms.forEach((form) => {
      // Title banner
      safeMerge(wsCostTrial, r, baseCol, r, baseCol + 5);
      const tCell = wsCostTrial.getCell(r, baseCol);
      tCell.value = `FORM COST TRIAL — ${formLabel.toUpperCase()}`;
      for (let c = baseCol; c <= baseCol + 5; c++) {
        const cur = wsCostTrial.getCell(r, c);
        cur.font = SECTION_TITLE_FONT;
        cur.fill = SECTION_STRIP_FILL;
        cur.alignment = { horizontal: 'center', vertical: 'middle' };
        cur.border = THIN_BORDER;
      }
      wsCostTrial.getRow(r).height = 22;
      r++;

      // Metadata lines
      const formMeta: [string, string][] = [
        ['Nama Project', form.projectName],
        ['Target Selesai', form.targetFinish || ''],
        ['PIC', form.pic || fullName],
      ];
      formMeta.forEach(([label, val]) => {
        wsCostTrial.getCell(r, baseCol).value = label;
        wsCostTrial.getCell(r, baseCol).font = BOLD_FONT;
        wsCostTrial.getCell(r, baseCol).fill = META_FILL;
        wsCostTrial.getCell(r, baseCol).alignment = { horizontal: 'left', vertical: 'middle' };
        safeMerge(wsCostTrial, r, baseCol + 1, r, baseCol + 5);
        wsCostTrial.getCell(r, baseCol + 1).value = val;
        wsCostTrial.getCell(r, baseCol + 1).font = BODY_FONT;
        wsCostTrial.getCell(r, baseCol + 1).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        for (let c = baseCol; c <= baseCol + 5; c++) wsCostTrial.getCell(r, c).border = THIN_BORDER;
        wsCostTrial.getRow(r).height = Math.max(wsCostTrial.getRow(r).height || 0, 19);
        r++;
      });

      // Column headers (MTPP Clean Blue)
      const cHeaders = ['No', 'Aktivitas', 'Tanggal', 'Cost', 'Keterangan', 'Status'];
      cHeaders.forEach((h, idx) => {
        const cell = wsCostTrial.getCell(r, baseCol + idx);
        cell.value = h;
        cell.font = HEADER_FONT;
        cell.fill = HEADER_BLUE_FILL;
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = THIN_BORDER;
      });
      wsCostTrial.getRow(r).height = Math.max(wsCostTrial.getRow(r).height || 0, 22);
      r++;

      // Activity rows: minimum 16 rows, expands dynamically so ZERO rows are ever truncated
      const rows = form.rows || [];
      const rowCount = Math.max(16, rows.length);
      const firstActRow = r;
      for (let i = 0; i < rowCount; i++) {
        const item = rows[i];
        wsCostTrial.getCell(r, baseCol).value = i + 1;
        wsCostTrial.getCell(r, baseCol + 1).value = item?.activity || '';
        const dVal = item?.date ? isoToExcelDateOrString(item.date) : '';
        wsCostTrial.getCell(r, baseCol + 2).value = dVal;
        if (dVal instanceof Date) wsCostTrial.getCell(r, baseCol + 2).numFmt = 'yyyy-mm-dd';
        wsCostTrial.getCell(r, baseCol + 3).value =
          typeof item?.cost === 'number' && Number.isFinite(item.cost) ? item.cost : null;
        wsCostTrial.getCell(r, baseCol + 3).numFmt = '"Rp "#,##0';
        wsCostTrial.getCell(r, baseCol + 4).value = item?.note || '';
        wsCostTrial.getCell(r, baseCol + 5).value = item?.status || '';

        for (let c = 0; c < 6; c++) {
          const cell = wsCostTrial.getCell(r, baseCol + c);
          cell.font = BODY_FONT;
          cell.border = THIN_BORDER;
          cell.alignment = {
            horizontal: c === 0 || c === 2 || c === 5 ? 'center' : c === 3 ? 'right' : 'left',
            vertical: 'middle',
            wrapText: true,
          };
        }
        const actH = estimateAdaptiveRowHeight(
          [
            { value: item?.activity, colWidth: 40 },
            { value: item?.note, colWidth: 42 },
          ],
          19,
          13
        );
        wsCostTrial.getRow(r).height = Math.max(wsCostTrial.getRow(r).height || 0, actH);
        r++;
      }
      const lastActRow = r - 1;

      // Total row with dynamic SUM covering ALL rows
      const totalVal = computeCostTrialFormTotal(form);
      safeMerge(wsCostTrial, r, baseCol, r, baseCol + 2);
      wsCostTrial.getCell(r, baseCol).value = 'Total';
      wsCostTrial.getCell(r, baseCol).alignment = { horizontal: 'center', vertical: 'middle' };

      const totCell = wsCostTrial.getCell(r, baseCol + 3);
      totCell.value = {
        formula: `SUM(${costColLetter}${firstActRow}:${costColLetter}${lastActRow})`,
        result: totalVal,
      };
      totCell.numFmt = '"Rp "#,##0';
      totCell.alignment = { horizontal: 'right', vertical: 'middle' };

      for (let c = baseCol; c <= baseCol + 5; c++) {
        const cur = wsCostTrial.getCell(r, c);
        cur.font = BOLD_FONT;
        cur.fill = TOTAL_FILL;
        cur.border = CLEAN_TOTAL_BORDER;
      }
      wsCostTrial.getRow(r).height = Math.max(wsCostTrial.getRow(r).height || 0, 21);

      rekapRefs.push({
        projectName: form.projectName,
        formLabel,
        targetFinish: form.targetFinish || '',
        pic: form.pic || '',
        totalCellRef: `${costColLetter}${r}`,
        totalVal,
      });
      r++;

      // Signature block
      wsCostTrial.getCell(r, baseCol).value = `Dibuat oleh: ${sectionHeadName} (NPL Sect Head)`;
      wsCostTrial.getCell(r, baseCol).font = MUTED_FONT;
      wsCostTrial.getCell(r, baseCol + 3).value = `Diperiksa oleh: ${managerName} (Product Research Manager)`;
      wsCostTrial.getCell(r, baseCol + 3).font = MUTED_FONT;
      wsCostTrial.getRow(r).height = Math.max(wsCostTrial.getRow(r).height || 0, 18);
      r += 3;
    });

    return r;
  };

  const mainEndRow = writeCostTrialFormColumn(mainForms, 5, 'Main Menu, Side Dish & Ala Carte');
  const addEndRow = writeCostTrialFormColumn(additionalForms, 15, 'Additional Non Sampel');

  // Rekap Cost Summary table beneath the forms (cols E..I)
  let rekRow = Math.max(mainEndRow, addEndRow, 4) + 1;
  safeMerge(wsCostTrial, rekRow, 5, rekRow, 9);
  wsCostTrial.getCell(rekRow, 5).value = `REKAP COST TRIAL ${year} — ${fullName}`;
  for (let c = 5; c <= 9; c++) {
    const cur = wsCostTrial.getCell(rekRow, c);
    cur.font = SECTION_TITLE_FONT;
    cur.fill = SECTION_STRIP_FILL;
    cur.alignment = { horizontal: 'left', vertical: 'middle' };
    cur.border = THIN_BORDER;
  }
  wsCostTrial.getRow(rekRow).height = 22;
  rekRow++;

  const rekHeaders = ['Project', 'Form', 'Target Selesai', 'PIC', 'Total Cost'];
  rekHeaders.forEach((h, idx) => {
    const cell = wsCostTrial.getCell(rekRow, 5 + idx);
    cell.value = h;
    cell.font = HEADER_FONT;
    cell.fill = HEADER_BLUE_FILL;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = THIN_BORDER;
  });
  wsCostTrial.getRow(rekRow).height = 22;
  rekRow++;

  const rekFirstData = rekRow;
  rekapRefs.forEach((item) => {
    wsCostTrial.getCell(rekRow, 5).value = item.projectName;
    wsCostTrial.getCell(rekRow, 6).value = item.formLabel;
    wsCostTrial.getCell(rekRow, 7).value = item.targetFinish;
    wsCostTrial.getCell(rekRow, 8).value = item.pic;
    const costCell = wsCostTrial.getCell(rekRow, 9);
    costCell.value = { formula: item.totalCellRef, result: item.totalVal };
    costCell.numFmt = '"Rp "#,##0';
    for (let c = 5; c <= 9; c++) {
      const cell = wsCostTrial.getCell(rekRow, c);
      cell.font = BODY_FONT;
      cell.border = THIN_BORDER;
      cell.alignment = {
        horizontal: c === 9 ? 'right' : c === 7 || c === 8 ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
    }
    wsCostTrial.getRow(rekRow).height = estimateAdaptiveRowHeight(
      [
        { value: item.projectName, colWidth: 18 },
        { value: item.formLabel, colWidth: 40 },
      ],
      20,
      13
    );
    rekRow++;
  });
  const rekLastData = rekRow - 1;

  safeMerge(wsCostTrial, rekRow, 5, rekRow, 8);
  wsCostTrial.getCell(rekRow, 5).value = 'Total Semua';
  wsCostTrial.getCell(rekRow, 5).alignment = { horizontal: 'center', vertical: 'middle' };
  const grandTotalVal = rekapRefs.reduce((sum, x) => sum + x.totalVal, 0);
  const grandCell = wsCostTrial.getCell(rekRow, 9);
  grandCell.value =
    rekapRefs.length > 0
      ? { formula: `SUM(I${rekFirstData}:I${rekLastData})`, result: grandTotalVal }
      : 0;
  grandCell.numFmt = '"Rp "#,##0';
  grandCell.alignment = { horizontal: 'right', vertical: 'middle' };
  for (let c = 5; c <= 9; c++) {
    const cur = wsCostTrial.getCell(rekRow, c);
    cur.font = BOLD_FONT;
    cur.fill = TOTAL_FILL;
    cur.border = CLEAN_TOTAL_BORDER;
  }
  wsCostTrial.getRow(rekRow).height = 22;

  // Print-ready landscape setup for all 7 visible sheets
  [wsScorecard, wsDevProj, wsDevOp, wsSensRep, wsMaintStd, wsLaunch, wsCostTrial].forEach(
    (sheet) => {
      sheet.pageSetup = {
        orientation: 'landscape',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      };
    }
  );

  // ============================================================================
  // Hidden metadata sheet `_SYNERGY_META` for lossless round-trip identification
  // ============================================================================
  const wsMeta = wb.addWorksheet('_SYNERGY_META', { state: 'veryHidden' });
  wsMeta.getCell('A1').value = 'format';
  wsMeta.getCell('B1').value = 'npl-staff';
  wsMeta.getCell('A2').value = 'picKey';
  wsMeta.getCell('B2').value = normPic;
  wsMeta.getCell('A3').value = 'fullName';
  wsMeta.getCell('B3').value = fullName;
  wsMeta.getCell('A4').value = 'nik';
  wsMeta.getCell('B4').value = nik;
  wsMeta.getCell('A5').value = 'year';
  wsMeta.getCell('B5').value = year;
  wsMeta.getCell('A6').value = 'upToMonth';
  wsMeta.getCell('B6').value = upToMonth;

  sanitizeWorkbookForExport(wb);
  return wb;
}

export async function exportNplStaffIPPToExcel(
  params: BuildNplStaffIPPWorkbookParams
): Promise<string> {
  const wb = await buildNplStaffIPPWorkbook(params);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const safeName = (params.employee?.fullName || params.picKey)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_');
  const nikPart = params.employee?.nik ? `${params.employee.nik}_-_` : '';
  const filename = `IPP_${nikPart}${safeName}__JAN_-_DES_${params.year}__SR_STAFF_NPL.xlsx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}
