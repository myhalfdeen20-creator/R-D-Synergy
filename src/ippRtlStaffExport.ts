import ExcelJS from 'exceljs';
import { EmployeeSupportData, Project, UserAccount } from './types';
import { MONTHS, getMonthSupportData } from './utils';
import {
  RTL_MONTHS_ID,
  RTL_STAFF_INDICATOR_SPECS,
  RtlStaffClosedProjectRow,
  buildRtlStaffMonthlyKPI,
  evaluateRtlFormQualityIndex,
  evaluateRtlFormRepIndex,
  evaluateRtlSensoryQualityIndices,
  evaluateRtlSensoryRepIndex,
  getNormalizedRtlReportDocs,
  getNormalizedRtlSopStages,
  selectRtlStaffClosedProjects,
} from './rtlStaffKpi';
import { writeSynergyMetaSheet } from './ippHelpers';
import {
  CLEAN_THIN_BORDER,
  CLEAN_TOTAL_BORDER,
  MTPP_EXCEL_THEME,
  estimateAdaptiveRowHeight,
  safeMergeCells,
} from './ippExcelTheme';
import { sanitizeWorkbookForExport } from './utils/excelSanitize';

export interface RtlStaffExportOptions {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  picKey: string;
  year: string;
  upToMonth?: number;
  employee?: UserAccount;
  teamUsers?: UserAccount[];
  sectionHeadName?: string;
  managerName?: string;
}

// Unified MTPP Clean Blue visual specification (RTL Sr. Staff)
const FONT_NAME = MTPP_EXCEL_THEME.fontName;
const FONT_SIZE = 9.5;

const COLOR_SCORECARD_HDR = MTPP_EXCEL_THEME.headerBg; // #8EB4E3 soft blue
const COLOR_DETAIL_HDR = MTPP_EXCEL_THEME.headerBg; // #8EB4E3 soft blue
const COLOR_TOTAL_BG = MTPP_EXCEL_THEME.totalBg; // #D9E1F2 soft accent blue
const COLOR_WHITE = MTPP_EXCEL_THEME.dataWhite;
const COLOR_BLACK = MTPP_EXCEL_THEME.textDark;
const COLOR_TITLE_TEXT = MTPP_EXCEL_THEME.textTitle;
const COLOR_MUTED_TEXT = MTPP_EXCEL_THEME.textMuted;
const COLOR_SUB_BANNER = MTPP_EXCEL_THEME.sectionStripBg;
const COLOR_RECAP_BG = MTPP_EXCEL_THEME.subGroupBg;
const COLOR_DEFAULT100_BG = MTPP_EXCEL_THEME.default100Bg;
const COLOR_EMPTY_SLOT_BG = MTPP_EXCEL_THEME.emptySlotBg;
const COLOR_DELAY_BG = MTPP_EXCEL_THEME.delayBg;

const THIN_BORDER: Partial<ExcelJS.Borders> = CLEAN_THIN_BORDER;

// Exact detail tab column widths (A=3..N=46)
const DETAIL_COL_WIDTHS = [3, 10, 6, 34, 48, 34, 22, 13, 22, 12, 10, 18, 18, 46];

function colLetter(colIdx: number): string {
  let n = colIdx;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function isoToExcelDate(iso?: string): Date | string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function styleScorecardHeaderCell(
  cell: ExcelJS.Cell,
  border: Partial<ExcelJS.Borders> = THIN_BORDER,
  bgArgb: string = COLOR_SCORECARD_HDR
) {
  cell.font = { name: FONT_NAME, size: FONT_SIZE, bold: true, color: { argb: MTPP_EXCEL_THEME.headerText } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  cell.border = border;
}

function styleDetailHeaderCell(
  cell: ExcelJS.Cell,
  border: Partial<ExcelJS.Borders> = THIN_BORDER
) {
  cell.font = { name: FONT_NAME, size: FONT_SIZE, bold: true, color: { argb: MTPP_EXCEL_THEME.headerText } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_DETAIL_HDR } };
  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  cell.border = border;
}

function styleSectionBannerRow(
  ws: ExcelJS.Worksheet,
  rowNum: number,
  colStart: number,
  colEnd: number,
  text: string,
  options?: { fontSize?: number; rowHeight?: number; bg?: string; horizontal?: 'left' | 'center' }
) {
  safeMergeCells(ws, rowNum, colStart, rowNum, colEnd);
  const cell = ws.getCell(rowNum, colStart);
  cell.value = text;
  const bg = options?.bg || COLOR_SUB_BANNER;
  for (let c = colStart; c <= colEnd; c++) {
    const cur = ws.getCell(rowNum, c);
    cur.font = {
      name: FONT_NAME,
      size: options?.fontSize || FONT_SIZE,
      bold: true,
      color: { argb: COLOR_TITLE_TEXT },
    };
    cur.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    cur.alignment = {
      vertical: 'middle',
      horizontal: options?.horizontal || 'left',
      wrapText: true,
    };
    cur.border = THIN_BORDER;
  }
  ws.getRow(rowNum).height = options?.rowHeight || 24;
}

function styleDataCell(
  cell: ExcelJS.Cell,
  options?: {
    align?: 'left' | 'center' | 'right';
    bg?: string;
    bold?: boolean;
    numFmt?: string;
    color?: string;
  }
) {
  cell.font = {
    name: FONT_NAME,
    size: FONT_SIZE,
    bold: Boolean(options?.bold),
    color: { argb: options?.color || COLOR_BLACK },
  };
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: options?.bg || COLOR_WHITE },
  };
  cell.alignment = {
    vertical: 'middle',
    horizontal: options?.align || 'left',
    wrapText: true,
  };
  cell.border = THIN_BORDER;
  if (options?.numFmt) cell.numFmt = options.numFmt;
}

interface MasterSlotRow {
  isZeroClosedRow: boolean;
  monthIndex: number;
  monthLabelId: string;
  row?: RtlStaffClosedProjectRow;
  masterRowNum: number; // row number in 3_Maintaining_RTL_Std (Tabel 3B1)
  activeSopStages: ReturnType<typeof getNormalizedRtlSopStages>;
  activeReportDocs: ReturnType<typeof getNormalizedRtlReportDocs>;
}

/**
 * Builds the official 5-sheet RTL Sr. Staff IPP Excel workbook (Lampiran B — Gerry Sandy Yudita 2026):
 * 1. `RTL-Sr Staff` (Scorecard 12 bulan melebar ke kanan, header #1D41D5, Times New Roman 11)
 * 2. `1_Formulation_Sensory` (1A–1D, header #7DF62A, kolom C..N)
 * 3. `2_Prod_Improv_SLA` (2A COUNTIFS, 2B Kaizen, 2C SLA, header #7DF62A, kolom C..M / C..N)
 * 4. `3_Maintaining_RTL_Std` (3A Sistem Compliance, 3B1 Master Timeline, 3B2 Report Accuracy, 3C Audit Q1–Q4)
 * 5. `Improvement` (Tabel 12 bulan Bulan & Improvement)
 *
 * Exports filled projects ONLY (no empty December / On-Going placeholder slots).
 */
export async function buildRtlStaffIPPWorkbook(
  options: RtlStaffExportOptions
): Promise<{ workbook: ExcelJS.Workbook; filename: string }> {
  const {
    projects,
    manualKPIs,
    picKey,
    year,
    upToMonth = 12,
    employee,
    teamUsers = [],
  } = options;

  const cleanPic = picKey.trim().toUpperCase();
  const fullName = employee?.fullName || cleanPic;
  const nik = employee?.nik || (cleanPic === 'GERRY' ? '2230995' : '');
  const position = employee?.title || 'RTL Sr. Staff';

  const sectionHeadUser = teamUsers.find(
    (u) => u.section === 'RTL' && u.role === 'Section Head' && u.status !== 'inactive'
  );
  const managerUser = teamUsers.find((u) => u.role === 'Manager R&D' && u.status !== 'inactive');
  const sectionHeadName = options.sectionHeadName || sectionHeadUser?.fullName || 'Rifky Dwi Ananda';
  const managerName = options.managerName || managerUser?.fullName || 'Dyah Tantri Fridahni';

  const closedRows = selectRtlStaffClosedProjects(projects, cleanPic, year, upToMonth, manualKPIs);
  const kpiByMonth = buildRtlStaffMonthlyKPI(projects, cleanPic, manualKPIs, year, MONTHS);

  // Build ordered master slots: ONLY filled closed projects + explicit zero-closed months (e.g. Juli)
  const slots: MasterSlotRow[] = [];
  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mKey = MONTHS[mIdx];
    const mRows = closedRows.filter((r) => r.monthIndex === mIdx);
    const kpiMonth = kpiByMonth[mKey];
    if (mRows.length > 0) {
      mRows.forEach((r) => {
        const allStages = getNormalizedRtlSopStages(r.project, r.evalMeta);
        const activeSopStages = allStages.filter(
          (st) => Boolean(st.targetDate || st.actualDate || st.index === 0 || st.index === 1)
        );
        const allDocs = getNormalizedRtlReportDocs(r.project, r.evalMeta);
        const activeReportDocs = allDocs.filter(
          (doc) => (typeof doc.revisions === 'number' && Number.isFinite(doc.revisions)) || doc.index === 0 || doc.index === 1
        );
        slots.push({
          isZeroClosedRow: false,
          monthIndex: mIdx,
          monthLabelId: RTL_MONTHS_ID[mIdx],
          row: r,
          masterRowNum: 0,
          activeSopStages: activeSopStages.length > 0 ? activeSopStages : [allStages[0]],
          activeReportDocs: activeReportDocs.length > 0 ? activeReportDocs : [allDocs[0]],
        });
      });
    } else if (kpiMonth?.isZeroClosedMonth) {
      slots.push({
        isZeroClosedRow: true,
        monthIndex: mIdx,
        monthLabelId: RTL_MONTHS_ID[mIdx],
        masterRowNum: 0,
        activeSopStages: [],
        activeReportDocs: [],
      });
    }
  }

  const hasAnySlots = slots.length > 0;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'R&D Synergy 2.0';
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  // 5-Sheet Lampiran B structure
  const wsScore = wb.addWorksheet('RTL-Sr Staff', {
    properties: { tabColor: { argb: COLOR_SCORECARD_HDR } },
    views: [{ zoomScale: 80, showGridLines: true }],
  });
  const wsForm = wb.addWorksheet('1_Formulation_Sensory', {
    properties: { tabColor: { argb: COLOR_DETAIL_HDR } },
    views: [{ zoomScale: 85, showGridLines: true }],
  });
  const wsProd = wb.addWorksheet('2_Prod_Improv_SLA', {
    properties: { tabColor: { argb: COLOR_DETAIL_HDR } },
    views: [{ zoomScale: 85, showGridLines: true }],
  });
  const wsStd = wb.addWorksheet('3_Maintaining_RTL_Std', {
    properties: { tabColor: { argb: COLOR_DETAIL_HDR } },
    views: [{ zoomScale: 85, showGridLines: true }],
  });
  const wsImp = wb.addWorksheet('Improvement', {
    properties: { tabColor: { argb: COLOR_DETAIL_HDR } },
    views: [{ zoomScale: 90, showGridLines: true }],
  });

  // Precompute Sheet 3 row positions so 3B1 Master rows are known before writing Sheets 1 & 2
  const S3_3A_TITLE_ROW = 4;
  const S3_3A_HDR_ROW = 5;
  const S3_3A_DATA_START = 6;
  const s3_3aRowCount = slots.reduce(
    (acc, sl) => acc + (sl.isZeroClosedRow ? 1 : sl.activeSopStages.length),
    0
  );
  const S3_3A_DATA_END = Math.max(S3_3A_DATA_START, S3_3A_DATA_START + s3_3aRowCount - 1);

  const S3_3B1_TITLE_ROW = (hasAnySlots ? S3_3A_DATA_END : S3_3A_DATA_START) + 3;
  const S3_3B1_HDR_ROW = S3_3B1_TITLE_ROW + 1;
  const S3_3B1_DATA_START = S3_3B1_HDR_ROW + 1;
  slots.forEach((sl, idx) => {
    sl.masterRowNum = S3_3B1_DATA_START + idx;
  });
  const S3_3B1_DATA_END = Math.max(S3_3B1_DATA_START, S3_3B1_DATA_START + slots.length - 1);

  const S3_3B2_TITLE_ROW = S3_3B1_DATA_END + 3;
  const S3_3B2_HDR_ROW = S3_3B2_TITLE_ROW + 1;
  const S3_3B2_DATA_START = S3_3B2_HDR_ROW + 1;
  const s3_3b2RowCount = slots.reduce(
    (acc, sl) => acc + (sl.isZeroClosedRow ? 1 : sl.activeReportDocs.length),
    0
  );
  const S3_3B2_DATA_END = Math.max(S3_3B2_DATA_START, S3_3B2_DATA_START + s3_3b2RowCount - 1);

  const S3_3C_TITLE_ROW = S3_3B2_DATA_END + 3;
  const S3_3C_HDR_ROW = S3_3C_TITLE_ROW + 1;
  const S3_3C_DATA_START = S3_3C_HDR_ROW + 1;

  // Track exact Scorecard link addresses per indicator key and month index (0..11)
  const scorecardLinks: Record<string, (string | null)[]> = {
    formQuality: Array(12).fill(null),
    formRep: Array(12).fill(null),
    sensoryQuality: Array(12).fill(null),
    sensoryRep: Array(12).fill(null),
    productivity: Array(12).fill(null),
    improvement: Array(12).fill(null),
    sla: Array(12).fill(null),
    sistemCompliance: Array(12).fill(null),
    timelineAccuracy: Array(12).fill(null),
    reportAccuracy: Array(12).fill(null),
    documentation: Array(12).fill(null),
  };

  // Monthly average (L) & cumulative YTD Act Performance (M) with carry-forward on all-N/A & zero-closed months
  const writeMonthRecapMerges = (
    ws: ExcelJS.Worksheet,
    sheetRefName: string,
    monthSpans: { monthIndex: number; startRow: number; endRow: number; isZeroClosed: boolean }[],
    idxCol: string,
    monthlyCol: string,
    cumCol: string,
    indicatorKey: string
  ) => {
    const priorMonthlyCells: string[] = [];
    monthSpans.forEach((span) => {
      const { monthIndex, startRow, endRow, isZeroClosed } = span;
      const mCellAddr = `${monthlyCol}${startRow}`;
      const cCellAddr = `${cumCol}${startRow}`;
      const avgFormula = `IFERROR(AVERAGE(${idxCol}${startRow}:${idxCol}${endRow}),"")`;
      const mCell = ws.getCell(mCellAddr);
      mCell.value = { formula: avgFormula };
      styleDataCell(mCell, {
        align: 'center',
        bg: isZeroClosed ? COLOR_DELAY_BG : COLOR_RECAP_BG,
        bold: true,
        numFmt: '0.0%',
      });

      priorMonthlyCells.push(mCellAddr);
      // AVERAGE ignores "" so all-N/A months (Mei) and zero-closed months (Juli) carry forward cumulative YTD accurately
      const cumFormula = `IFERROR(AVERAGE(${priorMonthlyCells.join(',')}),"")`;
      const cCell = ws.getCell(cCellAddr);
      cCell.value = { formula: cumFormula };
      styleDataCell(cCell, {
        align: 'center',
        bg: isZeroClosed ? COLOR_DELAY_BG : COLOR_RECAP_BG,
        bold: true,
        numFmt: '0.0%',
      });

      if (endRow > startRow) {
        ws.mergeCells(`${monthlyCol}${startRow}:${monthlyCol}${endRow}`);
        ws.mergeCells(`${cumCol}${startRow}:${cumCol}${endRow}`);
      }
      scorecardLinks[indicatorKey][monthIndex] = `'${sheetRefName}'!${cCellAddr}`;
    });
  };

  // Standard Lampiran B C..N headers for Tabs 1 & 3
  const STANDARD_DETAIL_HEADERS = [
    'No',
    'Goals',
    'Indikator',
    'Atribut/Tahapan',
    'Standard/Target',
    'Bulan',
    'Achievement',
    '%-Ach',
    'Indeks',
    'Rata-rata Indeks',
    'Act Performance',
    'Keterangan',
  ];

  // =========================================================================
  // SHEET 3: 3_Maintaining_RTL_Std (3A, 3B1 Master, 3B2, 3C) — Cols C..N
  // =========================================================================
  styleSectionBannerRow(
    wsStd,
    2,
    3,
    14,
    'PARAMETER 3 — MAINTAINING "READY TO LAUNCH DEVELOPMENT SYSTEM" STANDARD (3A, 3B1, 3B2 & 3C)',
    { fontSize: 12, rowHeight: 26 }
  );
  safeMergeCells(wsStd, 3, 3, 3, 14);
  wsStd.getCell('C3').value =
    'Tabel 3B1 menjadi sumber otomatis Nama Project & Bulan Closed untuk seluruh workbook (Direct Link).';
  wsStd.getCell('C3').font = { name: FONT_NAME, size: 10, italic: true, color: { argb: COLOR_MUTED_TEXT } };
  wsStd.getCell('C3').alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  wsStd.getRow(3).height = 20;

  // --- 3A. SISTEM COMPLIANCE ---
  styleSectionBannerRow(
    wsStd,
    S3_3A_TITLE_ROW,
    3,
    14,
    '3A. SISTEM COMPLIANCE (TAHAPAN SOP RTL)',
    { fontSize: 11, rowHeight: 23, bg: COLOR_RECAP_BG }
  );
  STANDARD_DETAIL_HEADERS.forEach((h, i) => {
    const cell = wsStd.getCell(S3_3A_HDR_ROW, 3 + i);
    cell.value = h;
    styleDetailHeaderCell(cell);
  });
  wsStd.getRow(S3_3A_HDR_ROW).height = 26;

  let r3a = S3_3A_DATA_START;
  const spans3a: { monthIndex: number; startRow: number; endRow: number; isZeroClosed: boolean }[] = [];
  let curMonth3a = -1;
  let curStart3a = r3a;

  slots.forEach((sl) => {
    if (sl.monthIndex !== curMonth3a) {
      if (curMonth3a !== -1) {
        spans3a.push({
          monthIndex: curMonth3a,
          startRow: curStart3a,
          endRow: r3a - 1,
          isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curMonth3a)?.isZeroClosedRow),
        });
      }
      curMonth3a = sl.monthIndex;
      curStart3a = r3a;
    }

    if (sl.isZeroClosedRow) {
      wsStd.getCell(`C${r3a}`).value = '-';
      wsStd.getCell(`D${r3a}`).value = 'Sistem Compliance';
      wsStd.getCell(`E${r3a}`).value = { formula: `E${sl.masterRowNum}` };
      wsStd.getCell(`F${r3a}`).value = '-';
      wsStd.getCell(`G${r3a}`).value = '-';
      wsStd.getCell(`H${r3a}`).value = { formula: `H${sl.masterRowNum}` };
      wsStd.getCell(`I${r3a}`).value = '-';
      wsStd.getCell(`J${r3a}`).value = '-';
      wsStd.getCell(`K${r3a}`).value = '-';
      wsStd.getCell(`N${r3a}`).value = `Tidak ada project closed di ${sl.monthLabelId} (YTD diteruskan)`;
      for (let c = 3; c <= 14; c++) {
        if (c === 12 || c === 13) continue;
        styleDataCell(wsStd.getCell(r3a, c), {
          align: c === 4 || c === 5 || c === 6 || c === 14 ? 'left' : 'center',
          bg: COLOR_DELAY_BG,
        });
      }
      r3a++;
      return;
    }

    const row = sl.row!;
    sl.activeSopStages.forEach((st) => {
      const targetDt = isoToExcelDate(st.targetDate);
      const actualDt = isoToExcelDate(st.actualDate);
      const isDefault = /default\s*100%/i.test(st.note || '');
      const hasDates = Boolean(targetDt && actualDt);

      wsStd.getCell(`C${r3a}`).value = row.seqNo;
      wsStd.getCell(`D${r3a}`).value = 'Sistem Compliance';
      wsStd.getCell(`E${r3a}`).value = { formula: `E${sl.masterRowNum}` };
      wsStd.getCell(`F${r3a}`).value = st.stageName;
      wsStd.getCell(`G${r3a}`).value = hasDates ? targetDt : '-';
      wsStd.getCell(`H${r3a}`).value = { formula: `H${sl.masterRowNum}` };
      wsStd.getCell(`I${r3a}`).value = hasDates ? actualDt : '-';
      wsStd.getCell(`J${r3a}`).value = {
        formula: `IF(AND(ISNUMBER(G${r3a}),ISNUMBER(I${r3a})),IF(I${r3a}<=G${r3a},1,0),"-")`,
      };
      wsStd.getCell(`K${r3a}`).value =
        !hasDates && (st.index === 0 || st.index === 1)
          ? st.index
          : { formula: `IF(AND(ISNUMBER(G${r3a}),ISNUMBER(I${r3a})),IF(I${r3a}<=G${r3a},1,0),"-")` };
      wsStd.getCell(`N${r3a}`).value = st.note || '';

      const bg = isDefault ? COLOR_DEFAULT100_BG : COLOR_WHITE;
      styleDataCell(wsStd.getCell(`C${r3a}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`D${r3a}`), { align: 'left', bg });
      styleDataCell(wsStd.getCell(`E${r3a}`), { align: 'left', bg });
      styleDataCell(wsStd.getCell(`F${r3a}`), { align: 'left', bg });
      styleDataCell(wsStd.getCell(`G${r3a}`), { align: 'center', bg, numFmt: hasDates ? 'dd-mmm-yy' : undefined });
      styleDataCell(wsStd.getCell(`H${r3a}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`I${r3a}`), { align: 'center', bg, numFmt: hasDates ? 'dd-mmm-yy' : undefined });
      styleDataCell(wsStd.getCell(`J${r3a}`), { align: 'center', bg, numFmt: '0%' });
      styleDataCell(wsStd.getCell(`K${r3a}`), { align: 'center', bg, numFmt: '0' });
      styleDataCell(wsStd.getCell(`N${r3a}`), { align: 'left', bg });
      r3a++;
    });
  });
  if (curMonth3a !== -1) {
    spans3a.push({
      monthIndex: curMonth3a,
      startRow: curStart3a,
      endRow: r3a - 1,
      isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curMonth3a)?.isZeroClosedRow),
    });
  }
  writeMonthRecapMerges(wsStd, '3_Maintaining_RTL_Std', spans3a, 'K', 'L', 'M', 'sistemCompliance');

  // --- 3B1. TIMELINE ACCURACY (MASTER PROJECT TABLE — Cols C..N) ---
  styleSectionBannerRow(
    wsStd,
    S3_3B1_TITLE_ROW,
    3,
    14,
    '3B1. TIMELINE ACCURACY (TABEL INDUK PROJECT — SUMBER NAMA PROJECT & BULAN CLOSED)',
    { fontSize: 11, rowHeight: 23, bg: COLOR_RECAP_BG }
  );
  const hdr3b1 = [
    'No',
    'Goals',
    'Indikator',
    'Target Awal',
    'Standard/Target',
    'Bulan',
    'Achievement',
    '%-Ach',
    'Indeks',
    'Rata-rata Indeks',
    'Act Performance',
    'Keterangan',
  ];
  hdr3b1.forEach((h, i) => {
    const cell = wsStd.getCell(S3_3B1_HDR_ROW, 3 + i);
    cell.value = h;
    styleDetailHeaderCell(cell);
  });
  wsStd.getRow(S3_3B1_HDR_ROW).height = 26;

  const spans3b1: { monthIndex: number; startRow: number; endRow: number; isZeroClosed: boolean }[] = [];
  let curMonth3b1 = -1;
  let curStart3b1 = S3_3B1_DATA_START;

  slots.forEach((sl) => {
    const r = sl.masterRowNum;
    if (sl.monthIndex !== curMonth3b1) {
      if (curMonth3b1 !== -1) {
        spans3b1.push({
          monthIndex: curMonth3b1,
          startRow: curStart3b1,
          endRow: r - 1,
          isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curMonth3b1)?.isZeroClosedRow),
        });
      }
      curMonth3b1 = sl.monthIndex;
      curStart3b1 = r;
    }

    if (sl.isZeroClosedRow) {
      wsStd.getCell(`C${r}`).value = '-';
      wsStd.getCell(`D${r}`).value = 'Basic Principle Operational Compliance — Timeline Accuracy';
      wsStd.getCell(`E${r}`).value = `- (Tidak ada project closed di bulan ${sl.monthLabelId})`;
      wsStd.getCell(`F${r}`).value = '-';
      wsStd.getCell(`G${r}`).value = '-';
      wsStd.getCell(`H${r}`).value = sl.monthLabelId;
      wsStd.getCell(`I${r}`).value = '';
      wsStd.getCell(`J${r}`).value = '-';
      wsStd.getCell(`K${r}`).value = '-';
      wsStd.getCell(`N${r}`).value = `Tidak ada project closed di ${sl.monthLabelId} (YTD diteruskan)`;
      for (let c = 3; c <= 14; c++) {
        if (c === 12 || c === 13) continue;
        styleDataCell(wsStd.getCell(r, c), {
          align: c === 4 || c === 5 || c === 14 ? 'left' : 'center',
          bg: COLOR_DELAY_BG,
        });
      }
      return;
    }

    const row = sl.row!;
    const bg = row.timelineIndex === 0 ? COLOR_DELAY_BG : COLOR_WHITE;
    wsStd.getCell(`C${r}`).value = row.seqNo;
    wsStd.getCell(`D${r}`).value = 'Basic Principle Operational Compliance — Timeline Accuracy';
    wsStd.getCell(`E${r}`).value = row.project.namaProject;
    wsStd.getCell(`F${r}`).value = row.targetAwal ? isoToExcelDate(row.targetAwal) : '-';
    wsStd.getCell(`G${r}`).value = row.targetAcuan ? isoToExcelDate(row.targetAcuan) : '-';
    wsStd.getCell(`H${r}`).value = {
      formula: `IF(I${r}="","",CHOOSE(MONTH(I${r}),"Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"))`,
    };
    wsStd.getCell(`I${r}`).value = isoToExcelDate(row.actualClosedDate);
    wsStd.getCell(`J${r}`).value = {
      formula: `IF(I${r}="","-",IF(OR(I${r}<=G${r},ISNUMBER(SEARCH("[EKSTERNAL]",N${r}))),1,0))`,
    };
    wsStd.getCell(`K${r}`).value = {
      formula: `IF(I${r}="","-",IF(OR(I${r}<=G${r},ISNUMBER(SEARCH("[EKSTERNAL]",N${r}))),1,0))`,
    };
    wsStd.getCell(`N${r}`).value =
      row.timelineNote || (row.timelineIndex === 1 ? 'Sesuai Target (On Track)' : '[DELAY PR]');

    styleDataCell(wsStd.getCell(`C${r}`), { align: 'center', bg });
    styleDataCell(wsStd.getCell(`D${r}`), { align: 'left', bg });
    styleDataCell(wsStd.getCell(`E${r}`), { align: 'left', bg });
    styleDataCell(wsStd.getCell(`F${r}`), { align: 'center', bg, numFmt: row.targetAwal ? 'dd-mmm-yy' : undefined });
    styleDataCell(wsStd.getCell(`G${r}`), { align: 'center', bg, numFmt: row.targetAcuan ? 'dd-mmm-yy' : undefined });
    styleDataCell(wsStd.getCell(`H${r}`), { align: 'center', bg });
    styleDataCell(wsStd.getCell(`I${r}`), { align: 'center', bg, numFmt: 'dd-mmm-yy' });
    styleDataCell(wsStd.getCell(`J${r}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsStd.getCell(`K${r}`), { align: 'center', bg, numFmt: '0', bold: true });
    styleDataCell(wsStd.getCell(`N${r}`), { align: 'left', bg });
  });
  if (curMonth3b1 !== -1) {
    spans3b1.push({
      monthIndex: curMonth3b1,
      startRow: curStart3b1,
      endRow: S3_3B1_DATA_END,
      isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curMonth3b1)?.isZeroClosedRow),
    });
  }
  writeMonthRecapMerges(wsStd, '3_Maintaining_RTL_Std', spans3b1, 'K', 'L', 'M', 'timelineAccuracy');

  // --- 3B2. REPORT ACCURACY ---
  styleSectionBannerRow(
    wsStd,
    S3_3B2_TITLE_ROW,
    3,
    14,
    '3B2. REPORT ACCURACY (STANDARD: REVISI <= 2x; >= 3x = INDEKS 0)',
    { fontSize: 11, rowHeight: 23, bg: COLOR_RECAP_BG }
  );
  STANDARD_DETAIL_HEADERS.forEach((h, i) => {
    const cell = wsStd.getCell(S3_3B2_HDR_ROW, 3 + i);
    cell.value = h;
    styleDetailHeaderCell(cell);
  });
  wsStd.getRow(S3_3B2_HDR_ROW).height = 26;

  let r3b2 = S3_3B2_DATA_START;
  const spans3b2: { monthIndex: number; startRow: number; endRow: number; isZeroClosed: boolean }[] = [];
  let curMonth3b2 = -1;
  let curStart3b2 = r3b2;

  slots.forEach((sl) => {
    if (sl.monthIndex !== curMonth3b2) {
      if (curMonth3b2 !== -1) {
        spans3b2.push({
          monthIndex: curMonth3b2,
          startRow: curStart3b2,
          endRow: r3b2 - 1,
          isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curMonth3b2)?.isZeroClosedRow),
        });
      }
      curMonth3b2 = sl.monthIndex;
      curStart3b2 = r3b2;
    }

    if (sl.isZeroClosedRow) {
      wsStd.getCell(`C${r3b2}`).value = '-';
      wsStd.getCell(`D${r3b2}`).value = 'Basic Principle Operational Compliance — Report Accuracy';
      wsStd.getCell(`E${r3b2}`).value = { formula: `E${sl.masterRowNum}` };
      wsStd.getCell(`F${r3b2}`).value = '-';
      wsStd.getCell(`G${r3b2}`).value = '<=2';
      wsStd.getCell(`H${r3b2}`).value = { formula: `H${sl.masterRowNum}` };
      wsStd.getCell(`I${r3b2}`).value = '-';
      wsStd.getCell(`J${r3b2}`).value = '-';
      wsStd.getCell(`K${r3b2}`).value = '-';
      wsStd.getCell(`N${r3b2}`).value = `Tidak ada project closed di ${sl.monthLabelId} (YTD diteruskan)`;
      for (let c = 3; c <= 14; c++) {
        if (c === 12 || c === 13) continue;
        styleDataCell(wsStd.getCell(r3b2, c), {
          align: c === 4 || c === 5 || c === 6 || c === 14 ? 'left' : 'center',
          bg: COLOR_DELAY_BG,
        });
      }
      r3b2++;
      return;
    }

    const row = sl.row!;
    sl.activeReportDocs.forEach((doc) => {
      const hasRev = typeof doc.revisions === 'number' && Number.isFinite(doc.revisions);
      const isDefault = Boolean(doc.isDefault100 || /default\s*100%/i.test(doc.note || ''));
      const isFail = hasRev && (doc.revisions as number) >= 3;
      const bg = isFail ? COLOR_DELAY_BG : isDefault ? COLOR_DEFAULT100_BG : COLOR_WHITE;

      wsStd.getCell(`C${r3b2}`).value = row.seqNo;
      wsStd.getCell(`D${r3b2}`).value = 'Basic Principle Operational Compliance — Report Accuracy';
      wsStd.getCell(`E${r3b2}`).value = { formula: `E${sl.masterRowNum}` };
      wsStd.getCell(`F${r3b2}`).value = doc.docType;
      wsStd.getCell(`G${r3b2}`).value = '<=2';
      wsStd.getCell(`H${r3b2}`).value = { formula: `H${sl.masterRowNum}` };
      wsStd.getCell(`I${r3b2}`).value = hasRev ? doc.revisions : '-';
      wsStd.getCell(`J${r3b2}`).value = { formula: `IF(ISNUMBER(I${r3b2}),IF(I${r3b2}<=2,1,0),"-")` };
      wsStd.getCell(`K${r3b2}`).value = { formula: `IF(ISNUMBER(I${r3b2}),IF(I${r3b2}<=2,1,0),"-")` };
      wsStd.getCell(`N${r3b2}`).value = doc.note || '';

      styleDataCell(wsStd.getCell(`C${r3b2}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`D${r3b2}`), { align: 'left', bg });
      styleDataCell(wsStd.getCell(`E${r3b2}`), { align: 'left', bg });
      styleDataCell(wsStd.getCell(`F${r3b2}`), { align: 'left', bg });
      styleDataCell(wsStd.getCell(`G${r3b2}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`H${r3b2}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`I${r3b2}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`J${r3b2}`), { align: 'center', bg, numFmt: '0%' });
      styleDataCell(wsStd.getCell(`K${r3b2}`), { align: 'center', bg, numFmt: '0' });
      styleDataCell(wsStd.getCell(`N${r3b2}`), { align: 'left', bg });
      r3b2++;
    });
  });
  if (curMonth3b2 !== -1) {
    spans3b2.push({
      monthIndex: curMonth3b2,
      startRow: curStart3b2,
      endRow: r3b2 - 1,
      isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curMonth3b2)?.isZeroClosedRow),
    });
  }
  writeMonthRecapMerges(wsStd, '3_Maintaining_RTL_Std', spans3b2, 'K', 'L', 'M', 'reportAccuracy');

  // --- 3C. DOCUMENTATION & FILING (Q1–Q4) ---
  styleSectionBannerRow(
    wsStd,
    S3_3C_TITLE_ROW,
    3,
    14,
    '3C. DOCUMENTATION & FILING (AUDIT PER PERIODE / KUARTER)',
    { fontSize: 11, rowHeight: 23, bg: COLOR_RECAP_BG }
  );
  STANDARD_DETAIL_HEADERS.forEach((h, i) => {
    const cell = wsStd.getCell(S3_3C_HDR_ROW, 3 + i);
    cell.value = h;
    styleDetailHeaderCell(cell);
  });
  wsStd.getRow(S3_3C_HDR_ROW).height = 26;

  const qDefs: { q: 'Q1' | 'Q2' | 'Q3' | 'Q4'; range: string; months: number[]; defaultProj: string }[] = [
    { q: 'Q1', range: 'Jan-Mar', months: [0, 1, 2], defaultProj: 'Audit Project - Periode 1 : [Isi Nama Project]' },
    { q: 'Q2', range: 'Apr-Jun', months: [3, 4, 5], defaultProj: 'Audit Project - Periode 2 : [Isi Nama Project]' },
    { q: 'Q3', range: 'Jul-Sep', months: [6, 7, 8], defaultProj: 'Audit Project - Periode 3 : [Isi Nama Project]' },
    { q: 'Q4', range: 'Okt-Des', months: [9, 10, 11], defaultProj: 'Audit Project - Periode 4 : [Isi Nama Project]' },
  ];

  qDefs.forEach((qd, idx) => {
    const r = S3_3C_DATA_START + idx;
    let foundEntry: { auditedProject: string; actual: number | null; note?: string } | null = null;
    for (const mIdx of qd.months) {
      const mSup = getMonthSupportData(manualKPIs, cleanPic, year, MONTHS[mIdx]);
      if (mSup?.rtlStaff?.auditEntry?.quarter === qd.q) {
        foundEntry = mSup.rtlStaff.auditEntry;
        break;
      }
    }
    const hasActual = foundEntry !== null && foundEntry.actual !== null && Number.isFinite(foundEntry.actual);
    const bg = hasActual ? COLOR_WHITE : COLOR_EMPTY_SLOT_BG;

    wsStd.getCell(`C${r}`).value = idx + 1;
    wsStd.getCell(`D${r}`).value = 'Documentation & Filing';
    wsStd.getCell(`E${r}`).value = foundEntry?.auditedProject || qd.defaultProj;
    wsStd.getCell(`F${r}`).value = qd.range;
    wsStd.getCell(`G${r}`).value = 1;
    wsStd.getCell(`H${r}`).value = qd.q;
    wsStd.getCell(`I${r}`).value = hasActual ? foundEntry!.actual : '';
    wsStd.getCell(`J${r}`).value = { formula: `IF(I${r}="","",MIN(1,I${r}/G${r}))` };
    wsStd.getCell(`K${r}`).value = { formula: `IF(I${r}="","",IF(I${r}>=G${r},1,0))` };
    wsStd.getCell(`L${r}`).value = { formula: `IF(K${r}="","",K${r})` };
    wsStd.getCell(`M${r}`).value = { formula: `IF(K${r}="","",AVERAGE($K$${S3_3C_DATA_START}:K${r}))` };
    wsStd.getCell(`N${r}`).value =
      foundEntry?.note || (hasActual ? `Lulus Audit ${qd.q}` : `Menunggu Hasil Audit ${qd.q}`);

    styleDataCell(wsStd.getCell(`C${r}`), { align: 'center', bg, bold: true });
    styleDataCell(wsStd.getCell(`D${r}`), { align: 'left', bg });
    styleDataCell(wsStd.getCell(`E${r}`), { align: 'left', bg });
    styleDataCell(wsStd.getCell(`F${r}`), { align: 'center', bg });
    styleDataCell(wsStd.getCell(`G${r}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsStd.getCell(`H${r}`), { align: 'center', bg, bold: true });
    styleDataCell(wsStd.getCell(`I${r}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsStd.getCell(`J${r}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsStd.getCell(`K${r}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsStd.getCell(`L${r}`), { align: 'center', bg: hasActual ? COLOR_RECAP_BG : COLOR_EMPTY_SLOT_BG, bold: true, numFmt: '0.0%' });
    styleDataCell(wsStd.getCell(`M${r}`), { align: 'center', bg: hasActual ? COLOR_RECAP_BG : COLOR_EMPTY_SLOT_BG, bold: true, numFmt: '0.0%' });
    styleDataCell(wsStd.getCell(`N${r}`), { align: 'left', bg });

    qd.months.forEach((mIdx) => {
      scorecardLinks.documentation[mIdx] = `'3_Maintaining_RTL_Std'!M${r}`;
    });
  });

  // =========================================================================
  // SHEET 1: 1_Formulation_Sensory (1A, 1B, 1C, 1D — Cols C..N)
  // =========================================================================
  styleSectionBannerRow(
    wsForm,
    2,
    3,
    14,
    'PARAMETER 1 — ACCURACY OF FORMULATION & SENSORY ANALYSIS (1A, 1B, 1C & 1D)',
    { fontSize: 12, rowHeight: 26 }
  );
  safeMergeCells(wsForm, 3, 3, 3, 14);
  wsForm.getCell('C3').value =
    'Kolom Act Performance (M) di tiap tabel langsung terhubung ke Scorecard (RTL-Sr Staff).';
  wsForm.getCell('C3').font = { name: FONT_NAME, size: 10, italic: true, color: { argb: COLOR_MUTED_TEXT } };
  wsForm.getCell('C3').alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  wsForm.getRow(3).height = 20;

  let fCursor = 4;

  // --- 1A. FORMULATION QUALITY ---
  styleSectionBannerRow(wsForm, fCursor, 3, 14, '1A. FORMULATION QUALITY (ACCEPTANCE LEVEL)', {
    fontSize: 11,
    rowHeight: 23,
    bg: COLOR_RECAP_BG,
  });
  fCursor++;
  STANDARD_DETAIL_HEADERS.forEach((h, i) => {
    const c = wsForm.getCell(fCursor, 3 + i);
    c.value = h;
    styleDetailHeaderCell(c);
  });
  wsForm.getRow(fCursor).height = 26;
  fCursor++;

  const spans1a: { monthIndex: number; startRow: number; endRow: number; isZeroClosed: boolean }[] = [];
  let curM1a = -1;
  let curS1a = fCursor;

  slots.forEach((sl) => {
    if (sl.monthIndex !== curM1a) {
      if (curM1a !== -1) {
        spans1a.push({
          monthIndex: curM1a,
          startRow: curS1a,
          endRow: fCursor - 1,
          isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curM1a)?.isZeroClosedRow),
        });
      }
      curM1a = sl.monthIndex;
      curS1a = fCursor;
    }

    if (sl.isZeroClosedRow) {
      wsForm.getCell(`C${fCursor}`).value = '-';
      wsForm.getCell(`D${fCursor}`).value = 'Formulation Quality (Acceptance Level)';
      wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!E${sl.masterRowNum}` };
      wsForm.getCell(`F${fCursor}`).value = '-';
      wsForm.getCell(`G${fCursor}`).value = '-';
      wsForm.getCell(`H${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!H${sl.masterRowNum}` };
      wsForm.getCell(`I${fCursor}`).value = '-';
      wsForm.getCell(`J${fCursor}`).value = '-';
      wsForm.getCell(`K${fCursor}`).value = '-';
      wsForm.getCell(`N${fCursor}`).value = `Tidak ada project closed di ${sl.monthLabelId} (YTD diteruskan)`;
      for (let c = 3; c <= 14; c++) {
        if (c === 12 || c === 13) continue;
        styleDataCell(wsForm.getCell(fCursor, c), {
          align: c === 4 || c === 5 || c === 6 || c === 14 ? 'left' : 'center',
          bg: COLOR_DELAY_BG,
        });
      }
      fCursor++;
      return;
    }

    const row = sl.row!;
    const evalRes = evaluateRtlFormQualityIndex(row.project, row.evalMeta);
    const stdRaw = row.evalMeta.formQualityStandard ?? (evalRes.index === null ? '-' : 'Tersedia Hasil Analisa');
    const actRaw = row.evalMeta.formQualityActual ?? (evalRes.index === null ? '-' : 'Tersedia Hasil Analisa');
    const stdNum = Number(stdRaw);
    const actNum = Number(actRaw);
    const isNumericPair =
      stdRaw !== '' &&
      stdRaw !== '-' &&
      actRaw !== '' &&
      actRaw !== '-' &&
      Number.isFinite(stdNum) &&
      Number.isFinite(actNum);
    const bg = evalRes.isDefault100 ? COLOR_DEFAULT100_BG : COLOR_WHITE;

    wsForm.getCell(`C${fCursor}`).value = row.seqNo;
    wsForm.getCell(`D${fCursor}`).value = 'Formulation Quality (Acceptance Level)';
    wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!E${sl.masterRowNum}` };
    wsForm.getCell(`F${fCursor}`).value = row.evalMeta.formQualityParam || 'Acceptance Level';
    wsForm.getCell(`G${fCursor}`).value = isNumericPair ? stdNum : stdRaw;
    wsForm.getCell(`H${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!H${sl.masterRowNum}` };
    wsForm.getCell(`I${fCursor}`).value = isNumericPair ? actNum : actRaw;
    wsForm.getCell(`J${fCursor}`).value =
      evalRes.index === null
        ? '-'
        : {
            formula: `IF(OR(G${fCursor}="-",I${fCursor}="-"),"-",IF(AND(ISNUMBER(G${fCursor}),ISNUMBER(I${fCursor})),IF(I${fCursor}>=G${fCursor},1,0),IF(I${fCursor}<>"",1,0)))`,
          };
    wsForm.getCell(`K${fCursor}`).value =
      row.evalMeta.formQualityIndex !== undefined &&
      row.evalMeta.formQualityIndex !== null &&
      (stdRaw === '-' || actRaw === '-')
        ? row.evalMeta.formQualityIndex
        : {
            formula: `IF(OR(G${fCursor}="-",I${fCursor}="-"),"-",IF(AND(ISNUMBER(G${fCursor}),ISNUMBER(I${fCursor})),IF(I${fCursor}>=G${fCursor},1,0),IF(I${fCursor}<>"",1,0)))`,
          };
    wsForm.getCell(`N${fCursor}`).value = row.evalMeta.formQualityNote || '';

    styleDataCell(wsForm.getCell(`C${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`D${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`E${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`F${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`G${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`H${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`I${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`J${fCursor}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsForm.getCell(`K${fCursor}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsForm.getCell(`N${fCursor}`), { align: 'left', bg });
    fCursor++;
  });
  if (curM1a !== -1) {
    spans1a.push({
      monthIndex: curM1a,
      startRow: curS1a,
      endRow: fCursor - 1,
      isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curM1a)?.isZeroClosedRow),
    });
  }
  writeMonthRecapMerges(wsForm, '1_Formulation_Sensory', spans1a, 'K', 'L', 'M', 'formQuality');

  // --- 1B. REPETITION OF FORMULATION ---
  fCursor += 2;
  styleSectionBannerRow(
    wsForm,
    fCursor,
    3,
    14,
    '1B. REPETITION OF FORMULATION (STANDARD: MAKS 3x REPETITION)',
    { fontSize: 11, rowHeight: 23, bg: COLOR_RECAP_BG }
  );
  fCursor++;
  STANDARD_DETAIL_HEADERS.forEach((h, i) => {
    const c = wsForm.getCell(fCursor, 3 + i);
    c.value = h;
    styleDetailHeaderCell(c);
  });
  wsForm.getRow(fCursor).height = 26;
  fCursor++;

  const spans1b: { monthIndex: number; startRow: number; endRow: number; isZeroClosed: boolean }[] = [];
  let curM1b = -1;
  let curS1b = fCursor;

  slots.forEach((sl) => {
    if (sl.monthIndex !== curM1b) {
      if (curM1b !== -1) {
        spans1b.push({
          monthIndex: curM1b,
          startRow: curS1b,
          endRow: fCursor - 1,
          isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curM1b)?.isZeroClosedRow),
        });
      }
      curM1b = sl.monthIndex;
      curS1b = fCursor;
    }

    if (sl.isZeroClosedRow) {
      wsForm.getCell(`C${fCursor}`).value = '-';
      wsForm.getCell(`D${fCursor}`).value = 'Repetition of Formulation';
      wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!E${sl.masterRowNum}` };
      wsForm.getCell(`F${fCursor}`).value = '-';
      wsForm.getCell(`G${fCursor}`).value = '-';
      wsForm.getCell(`H${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!H${sl.masterRowNum}` };
      wsForm.getCell(`I${fCursor}`).value = '-';
      wsForm.getCell(`J${fCursor}`).value = '-';
      wsForm.getCell(`K${fCursor}`).value = '-';
      wsForm.getCell(`N${fCursor}`).value = `Tidak ada project closed di ${sl.monthLabelId} (YTD diteruskan)`;
      for (let c = 3; c <= 14; c++) {
        if (c === 12 || c === 13) continue;
        styleDataCell(wsForm.getCell(fCursor, c), {
          align: c === 4 || c === 5 || c === 6 || c === 14 ? 'left' : 'center',
          bg: COLOR_DELAY_BG,
        });
      }
      fCursor++;
      return;
    }

    const row = sl.row!;
    const evalRes = evaluateRtlFormRepIndex(row.project, row.evalMeta);
    const hasNums =
      typeof row.evalMeta.formRepStandard === 'number' && typeof row.evalMeta.formRepActual === 'number';
    const bg = evalRes.isDefault100 ? COLOR_DEFAULT100_BG : COLOR_WHITE;

    wsForm.getCell(`C${fCursor}`).value = row.seqNo;
    wsForm.getCell(`D${fCursor}`).value = 'Repetition of Formulation';
    wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!E${sl.masterRowNum}` };
    wsForm.getCell(`F${fCursor}`).value = 'Maks 3x Repetition';
    wsForm.getCell(`G${fCursor}`).value = hasNums ? row.evalMeta.formRepStandard : '-';
    wsForm.getCell(`H${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!H${sl.masterRowNum}` };
    wsForm.getCell(`I${fCursor}`).value = hasNums ? row.evalMeta.formRepActual : '-';
    wsForm.getCell(`J${fCursor}`).value = {
      formula: `IF(AND(ISNUMBER(G${fCursor}),ISNUMBER(I${fCursor})),IF(I${fCursor}<=G${fCursor},1,0),"-")`,
    };
    wsForm.getCell(`K${fCursor}`).value =
      !hasNums && (row.evalMeta.formRepIndex === 0 || row.evalMeta.formRepIndex === 1)
        ? row.evalMeta.formRepIndex
        : { formula: `IF(AND(ISNUMBER(G${fCursor}),ISNUMBER(I${fCursor})),IF(I${fCursor}<=G${fCursor},1,0),"-")` };
    wsForm.getCell(`N${fCursor}`).value = row.evalMeta.formRepNote || '';

    styleDataCell(wsForm.getCell(`C${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`D${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`E${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`F${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`G${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`H${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`I${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`J${fCursor}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsForm.getCell(`K${fCursor}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsForm.getCell(`N${fCursor}`), { align: 'left', bg });
    fCursor++;
  });
  if (curM1b !== -1) {
    spans1b.push({
      monthIndex: curM1b,
      startRow: curS1b,
      endRow: fCursor - 1,
      isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curM1b)?.isZeroClosedRow),
    });
  }
  writeMonthRecapMerges(wsForm, '1_Formulation_Sensory', spans1b, 'K', 'L', 'M', 'formRep');

  // --- 1C. SENSORY ANALYSIS QUALITY (2 rows per project) ---
  fCursor += 2;
  styleSectionBannerRow(
    wsForm,
    fCursor,
    3,
    14,
    '1C. SENSORY ANALYSIS QUALITY (2 PARAMETER PER PROJECT)',
    { fontSize: 11, rowHeight: 23, bg: COLOR_RECAP_BG }
  );
  fCursor++;
  STANDARD_DETAIL_HEADERS.forEach((h, i) => {
    const c = wsForm.getCell(fCursor, 3 + i);
    c.value = h;
    styleDetailHeaderCell(c);
  });
  wsForm.getRow(fCursor).height = 26;
  fCursor++;

  const spans1c: { monthIndex: number; startRow: number; endRow: number; isZeroClosed: boolean }[] = [];
  let curM1c = -1;
  let curS1c = fCursor;

  slots.forEach((sl) => {
    if (sl.monthIndex !== curM1c) {
      if (curM1c !== -1) {
        spans1c.push({
          monthIndex: curM1c,
          startRow: curS1c,
          endRow: fCursor - 1,
          isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curM1c)?.isZeroClosedRow),
        });
      }
      curM1c = sl.monthIndex;
      curS1c = fCursor;
    }

    if (sl.isZeroClosedRow) {
      wsForm.getCell(`C${fCursor}`).value = '-';
      wsForm.getCell(`D${fCursor}`).value = 'Sensory Analysis Quality';
      wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!E${sl.masterRowNum}` };
      wsForm.getCell(`F${fCursor}`).value = '-';
      wsForm.getCell(`G${fCursor}`).value = '-';
      wsForm.getCell(`H${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!H${sl.masterRowNum}` };
      wsForm.getCell(`I${fCursor}`).value = '-';
      wsForm.getCell(`J${fCursor}`).value = '-';
      wsForm.getCell(`K${fCursor}`).value = '-';
      wsForm.getCell(`N${fCursor}`).value = `Tidak ada project closed di ${sl.monthLabelId} (YTD diteruskan)`;
      for (let c = 3; c <= 14; c++) {
        if (c === 12 || c === 13) continue;
        styleDataCell(wsForm.getCell(fCursor, c), {
          align: c === 4 || c === 5 || c === 6 || c === 14 ? 'left' : 'center',
          bg: COLOR_DELAY_BG,
        });
      }
      fCursor++;
      return;
    }

    const row = sl.row!;
    const sqEval = evaluateRtlSensoryQualityIndices(row.project, row.evalMeta);
    const bg = sqEval.isDefault100 ? COLOR_DEFAULT100_BG : COLOR_WHITE;
    const subPairs = [
      {
        param: 'Metode Uji',
        std: row.evalMeta.sensoryMethodStandard ?? (sqEval.indices.length > 0 ? 'Uji Hedonik' : '-'),
        act: row.evalMeta.sensoryMethodActual ?? (sqEval.indices.length > 0 ? 'Uji Hedonik' : '-'),
        explicitIdx: row.evalMeta.sensoryMethodIndex,
      },
      {
        param: 'Atribut Panel',
        std: row.evalMeta.sensoryAttrStandard ?? (sqEval.indices.length > 0 ? '5 Parameter' : '-'),
        act: row.evalMeta.sensoryAttrActual ?? (sqEval.indices.length > 0 ? '5 Parameter' : '-'),
        explicitIdx: row.evalMeta.sensoryAttrIndex,
      },
    ];

    subPairs.forEach((sp) => {
      wsForm.getCell(`C${fCursor}`).value = row.seqNo;
      wsForm.getCell(`D${fCursor}`).value = 'Sensory Analysis Quality';
      wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!E${sl.masterRowNum}` };
      wsForm.getCell(`F${fCursor}`).value = sp.param;
      wsForm.getCell(`G${fCursor}`).value = sp.std;
      wsForm.getCell(`H${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!H${sl.masterRowNum}` };
      wsForm.getCell(`I${fCursor}`).value = sp.act;
      // Lampiran A (3c): index 1 if actual is filled and standard is not '-'
      wsForm.getCell(`J${fCursor}`).value = {
        formula: `IF(OR(G${fCursor}="-",I${fCursor}="-"),"-",IF(I${fCursor}<>"",1,0))`,
      };
      wsForm.getCell(`K${fCursor}`).value =
        (sp.std === '-' || sp.act === '-') && (sp.explicitIdx === 0 || sp.explicitIdx === 1)
          ? sp.explicitIdx
          : { formula: `IF(OR(G${fCursor}="-",I${fCursor}="-"),"-",IF(I${fCursor}<>"",1,0))` };
      wsForm.getCell(`N${fCursor}`).value = row.evalMeta.sensoryQualityNote || '';

      styleDataCell(wsForm.getCell(`C${fCursor}`), { align: 'center', bg });
      styleDataCell(wsForm.getCell(`D${fCursor}`), { align: 'left', bg });
      styleDataCell(wsForm.getCell(`E${fCursor}`), { align: 'left', bg });
      styleDataCell(wsForm.getCell(`F${fCursor}`), { align: 'left', bg });
      styleDataCell(wsForm.getCell(`G${fCursor}`), { align: 'center', bg });
      styleDataCell(wsForm.getCell(`H${fCursor}`), { align: 'center', bg });
      styleDataCell(wsForm.getCell(`I${fCursor}`), { align: 'center', bg });
      styleDataCell(wsForm.getCell(`J${fCursor}`), { align: 'center', bg, numFmt: '0%' });
      styleDataCell(wsForm.getCell(`K${fCursor}`), { align: 'center', bg, numFmt: '0' });
      styleDataCell(wsForm.getCell(`N${fCursor}`), { align: 'left', bg });
      fCursor++;
    });
  });
  if (curM1c !== -1) {
    spans1c.push({
      monthIndex: curM1c,
      startRow: curS1c,
      endRow: fCursor - 1,
      isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curM1c)?.isZeroClosedRow),
    });
  }
  writeMonthRecapMerges(wsForm, '1_Formulation_Sensory', spans1c, 'K', 'L', 'M', 'sensoryQuality');

  // --- 1D. REPETITION OF SENSORY ANALYSIS ---
  fCursor += 2;
  styleSectionBannerRow(
    wsForm,
    fCursor,
    3,
    14,
    '1D. REPETITION OF SENSORY ANALYSIS (STANDARD: MAKS 1x REPETITION)',
    { fontSize: 11, rowHeight: 23, bg: COLOR_RECAP_BG }
  );
  fCursor++;
  STANDARD_DETAIL_HEADERS.forEach((h, i) => {
    const c = wsForm.getCell(fCursor, 3 + i);
    c.value = h;
    styleDetailHeaderCell(c);
  });
  wsForm.getRow(fCursor).height = 26;
  fCursor++;

  const spans1d: { monthIndex: number; startRow: number; endRow: number; isZeroClosed: boolean }[] = [];
  let curM1d = -1;
  let curS1d = fCursor;

  slots.forEach((sl) => {
    if (sl.monthIndex !== curM1d) {
      if (curM1d !== -1) {
        spans1d.push({
          monthIndex: curM1d,
          startRow: curS1d,
          endRow: fCursor - 1,
          isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curM1d)?.isZeroClosedRow),
        });
      }
      curM1d = sl.monthIndex;
      curS1d = fCursor;
    }

    if (sl.isZeroClosedRow) {
      wsForm.getCell(`C${fCursor}`).value = '-';
      wsForm.getCell(`D${fCursor}`).value = 'Repetition of Sensory Analysis';
      wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!E${sl.masterRowNum}` };
      wsForm.getCell(`F${fCursor}`).value = '-';
      wsForm.getCell(`G${fCursor}`).value = '-';
      wsForm.getCell(`H${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!H${sl.masterRowNum}` };
      wsForm.getCell(`I${fCursor}`).value = '-';
      wsForm.getCell(`J${fCursor}`).value = '-';
      wsForm.getCell(`K${fCursor}`).value = '-';
      wsForm.getCell(`N${fCursor}`).value = `Tidak ada project closed di ${sl.monthLabelId} (YTD diteruskan)`;
      for (let c = 3; c <= 14; c++) {
        if (c === 12 || c === 13) continue;
        styleDataCell(wsForm.getCell(fCursor, c), {
          align: c === 4 || c === 5 || c === 6 || c === 14 ? 'left' : 'center',
          bg: COLOR_DELAY_BG,
        });
      }
      fCursor++;
      return;
    }

    const row = sl.row!;
    const evalRes = evaluateRtlSensoryRepIndex(row.project, row.evalMeta);
    const hasNums =
      typeof row.evalMeta.sensoryRepStandard === 'number' && typeof row.evalMeta.sensoryRepActual === 'number';
    const bg = evalRes.isDefault100 ? COLOR_DEFAULT100_BG : COLOR_WHITE;

    wsForm.getCell(`C${fCursor}`).value = row.seqNo;
    wsForm.getCell(`D${fCursor}`).value = 'Repetition of Sensory Analysis';
    wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!E${sl.masterRowNum}` };
    wsForm.getCell(`F${fCursor}`).value = 'Maks 1x Repetition';
    wsForm.getCell(`G${fCursor}`).value = hasNums ? row.evalMeta.sensoryRepStandard : '-';
    wsForm.getCell(`H${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!H${sl.masterRowNum}` };
    wsForm.getCell(`I${fCursor}`).value = hasNums ? row.evalMeta.sensoryRepActual : '-';
    wsForm.getCell(`J${fCursor}`).value = {
      formula: `IF(AND(ISNUMBER(G${fCursor}),ISNUMBER(I${fCursor})),IF(I${fCursor}<=G${fCursor},1,0),"-")`,
    };
    wsForm.getCell(`K${fCursor}`).value =
      !hasNums && (row.evalMeta.sensoryRepIndex === 0 || row.evalMeta.sensoryRepIndex === 1)
        ? row.evalMeta.sensoryRepIndex
        : { formula: `IF(AND(ISNUMBER(G${fCursor}),ISNUMBER(I${fCursor})),IF(I${fCursor}<=G${fCursor},1,0),"-")` };
    wsForm.getCell(`N${fCursor}`).value = row.evalMeta.sensoryRepNote || '';

    styleDataCell(wsForm.getCell(`C${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`D${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`E${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`F${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`G${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`H${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`I${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`J${fCursor}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsForm.getCell(`K${fCursor}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsForm.getCell(`N${fCursor}`), { align: 'left', bg });
    fCursor++;
  });
  if (curM1d !== -1) {
    spans1d.push({
      monthIndex: curM1d,
      startRow: curS1d,
      endRow: fCursor - 1,
      isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curM1d)?.isZeroClosedRow),
    });
  }
  writeMonthRecapMerges(wsForm, '1_Formulation_Sensory', spans1d, 'K', 'L', 'M', 'sensoryRep');

  // =========================================================================
  // SHEET 2: 2_Prod_Improv_SLA (2A & 2B: C..M with L=Act Performance, M=Keterangan; 2C: C..N)
  // =========================================================================
  styleSectionBannerRow(
    wsProd,
    2,
    3,
    14,
    `PARAMETER 2 — PRODUCTIVITY, IMPROVEMENT (KAIZEN) & SLA (${fullName.toUpperCase()})`,
    { fontSize: 12, rowHeight: 26 }
  );
  safeMergeCells(wsProd, 3, 3, 3, 14);
  wsProd.getCell('C3').value =
    '2A terhitung otomatis dari 3B1 (COUNTIFS tanggal aktual terisi); 2B & 2C langsung link ke Scorecard (RTL-Sr Staff).';
  wsProd.getCell('C3').font = { name: FONT_NAME, size: 10, italic: true, color: { argb: COLOR_MUTED_TEXT } };
  wsProd.getCell('C3').alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  wsProd.getRow(3).height = 20;

  const PROD_IMP_HEADERS = [
    'No',
    'Goals',
    'Indikator',
    'Atribut/Tahapan',
    'Standard/Target',
    'Bulan',
    'Achievement',
    '%-Ach',
    'Indeks',
    'Act Performance',
    'Keterangan',
  ];

  // --- 2A. PRODUCTIVITY LEVEL (Cols C..M) ---
  styleSectionBannerRow(
    wsProd,
    4,
    3,
    13,
    '2A. PRODUCTIVITY LEVEL (TARGET: 1 CLOSED PROJECT / BULAN — AUTO COUNTIFS DARI 3B1)',
    { fontSize: 11, rowHeight: 23, bg: COLOR_RECAP_BG }
  );
  PROD_IMP_HEADERS.forEach((h, i) => {
    const c = wsProd.getCell(5, 3 + i);
    c.value = h;
    styleDetailHeaderCell(c);
  });
  wsProd.getRow(5).height = 26;

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const r = 6 + mIdx;
    const mKey = MONTHS[mIdx];
    const kpiM = kpiByMonth[mKey];
    const isActiveMonth = mIdx < upToMonth && (kpiM.closedCount > 0 || kpiM.isZeroClosedMonth);
    const bg = kpiM.isZeroClosedMonth ? COLOR_DELAY_BG : isActiveMonth ? COLOR_WHITE : COLOR_EMPTY_SLOT_BG;

    wsProd.getCell(`C${r}`).value = mIdx + 1;
    wsProd.getCell(`D${r}`).value = 'Productivity Level';
    wsProd.getCell(`E${r}`).value = 'Closed Project per Bulan';
    wsProd.getCell(`F${r}`).value = 'Target Minimal 1 Project/Bulan';
    wsProd.getCell(`G${r}`).value = 1;
    wsProd.getCell(`H${r}`).value = RTL_MONTHS_ID[mIdx];
    // Lampiran A (4a): COUNTIFS rows in 3B1 where month matches H{r} and actual date I is filled (>0)
    wsProd.getCell(`I${r}`).value = hasAnySlots
      ? {
          formula: `COUNTIFS('3_Maintaining_RTL_Std'!$H$${S3_3B1_DATA_START}:$H$${S3_3B1_DATA_END},H${r},'3_Maintaining_RTL_Std'!$I$${S3_3B1_DATA_START}:$I$${S3_3B1_DATA_END},">0")`,
        }
      : 0;
    wsProd.getCell(`J${r}`).value = isActiveMonth
      ? { formula: `MIN(1,I${r}/G${r})` }
      : { formula: `IF(I${r}>0,MIN(1,I${r}/G${r}),"")` };
    wsProd.getCell(`K${r}`).value = isActiveMonth
      ? { formula: `IF(I${r}>=G${r},1,0)` }
      : { formula: `IF(I${r}>0,IF(I${r}>=G${r},1,0),"")` };
    wsProd.getCell(`L${r}`).value = { formula: `IF(K${r}="","",AVERAGE($K$6:K${r}))` };
    wsProd.getCell(`M${r}`).value = kpiM.isZeroClosedMonth
      ? `0 Closed Project di ${RTL_MONTHS_ID[mIdx]} (Indeks 0 sesuai fakta Timeline)`
      : kpiM.closedCount > 0
      ? 'Tercapai (Synced Timeline)'
      : '';

    styleDataCell(wsProd.getCell(`C${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`D${r}`), { align: 'left', bg });
    styleDataCell(wsProd.getCell(`E${r}`), { align: 'left', bg });
    styleDataCell(wsProd.getCell(`F${r}`), { align: 'left', bg });
    styleDataCell(wsProd.getCell(`G${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`H${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`I${r}`), { align: 'center', bg, bold: true });
    styleDataCell(wsProd.getCell(`J${r}`), { align: 'center', bg, numFmt: '0.0%' });
    styleDataCell(wsProd.getCell(`K${r}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsProd.getCell(`L${r}`), {
      align: 'center',
      bg: isActiveMonth ? COLOR_RECAP_BG : COLOR_EMPTY_SLOT_BG,
      bold: true,
      numFmt: '0.0%',
    });
    styleDataCell(wsProd.getCell(`M${r}`), { align: 'left', bg });

    scorecardLinks.productivity[mIdx] = `'2_Prod_Improv_SLA'!L${r}`;
  }

  // --- 2B. IMPROVEMENT LEVEL (KAIZEN) (Cols C..M) ---
  styleSectionBannerRow(
    wsProd,
    20,
    3,
    13,
    '2B. IMPROVEMENT LEVEL / KAIZEN (TARGET: 1 IDE / BULAN)',
    { fontSize: 11, rowHeight: 23, bg: COLOR_RECAP_BG }
  );
  PROD_IMP_HEADERS.forEach((h, i) => {
    const c = wsProd.getCell(21, 3 + i);
    c.value = h;
    styleDetailHeaderCell(c);
  });
  wsProd.getRow(21).height = 26;

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const r = 22 + mIdx;
    const mSup = getMonthSupportData(manualKPIs, cleanPic, year, MONTHS[mIdx]);
    const rtlSup = mSup?.rtlStaff;
    const kaizenEntries = (mSup?.kaizenEntries || []).filter((k) => k.desc.trim().length > 0);
    const hasOverride = rtlSup && rtlSup.kaizenActualOverride !== undefined;
    const actualVal: number | '' = hasOverride
      ? rtlSup!.kaizenActualOverride === null
        ? ''
        : rtlSup!.kaizenActualOverride!
      : kaizenEntries.length > 0
      ? kaizenEntries.length
      : '';
    const desc = kaizenEntries.map((k) => k.desc).join('; ') || (actualVal === 0 ? '-' : '');
    const bg = actualVal === '' ? COLOR_EMPTY_SLOT_BG : actualVal === 0 ? COLOR_DELAY_BG : COLOR_WHITE;

    wsProd.getCell(`C${r}`).value = mIdx + 1;
    wsProd.getCell(`D${r}`).value = 'Improvement Level (Kaizen)';
    wsProd.getCell(`E${r}`).value = desc;
    wsProd.getCell(`F${r}`).value = 'Target 1 Ide/Bulan';
    wsProd.getCell(`G${r}`).value = 1;
    wsProd.getCell(`H${r}`).value = RTL_MONTHS_ID[mIdx];
    wsProd.getCell(`I${r}`).value = actualVal;
    wsProd.getCell(`J${r}`).value = { formula: `IF(I${r}="","",MIN(1,I${r}/G${r}))` };
    wsProd.getCell(`K${r}`).value = { formula: `IF(I${r}="","",IF(I${r}>=G${r},1,0))` };
    wsProd.getCell(`L${r}`).value = { formula: `IF(K${r}="","",AVERAGE($K$22:K${r}))` };
    wsProd.getCell(`M${r}`).value =
      rtlSup?.kaizenNote || (actualVal === '' ? '' : actualVal === 0 ? 'Tidak ada ide kaizen bulan ini' : 'Evidence Terlampir');

    styleDataCell(wsProd.getCell(`C${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`D${r}`), { align: 'left', bg });
    styleDataCell(wsProd.getCell(`E${r}`), { align: 'left', bg });
    styleDataCell(wsProd.getCell(`F${r}`), { align: 'left', bg });
    styleDataCell(wsProd.getCell(`G${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`H${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`I${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`J${r}`), { align: 'center', bg, numFmt: '0.0%' });
    styleDataCell(wsProd.getCell(`K${r}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsProd.getCell(`L${r}`), {
      align: 'center',
      bg: actualVal === '' ? COLOR_EMPTY_SLOT_BG : COLOR_RECAP_BG,
      bold: true,
      numFmt: '0.0%',
    });
    styleDataCell(wsProd.getCell(`M${r}`), { align: 'left', bg });

    scorecardLinks.improvement[mIdx] = `'2_Prod_Improv_SLA'!L${r}`;
  }

  // --- 2C. SLA (Cols C..N) ---
  styleSectionBannerRow(wsProd, 36, 3, 14, '2C. SLA', {
    fontSize: 11,
    rowHeight: 23,
    bg: COLOR_RECAP_BG,
  });
  STANDARD_DETAIL_HEADERS.forEach((h, i) => {
    const c = wsProd.getCell(37, 3 + i);
    c.value = h;
    styleDetailHeaderCell(c);
  });
  wsProd.getRow(37).height = 26;

  let r2c = 38;
  let slaSeq = 1;
  const slaMonthlyCellRefs: string[] = [];

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mSup = getMonthSupportData(manualKPIs, cleanPic, year, MONTHS[mIdx]);
    const rtlSup = mSup?.rtlStaff;
    const acts = rtlSup?.slaActivities || [];
    const legacy = (mSup?.slaEntries || []).filter((s) => s.desc.trim().length > 0);
    const isCarry = Boolean(rtlSup?.slaNoRequestCarryForward);
    const hasRowsWithValues = acts.some((a) => a.actual !== null) || legacy.length > 0;

    // Skip completely empty months with no SLA and no carry-forward so no empty placeholder slots appear
    if (acts.length === 0 && legacy.length === 0 && !isCarry) {
      continue;
    }

    const startR = r2c;

    if (acts.length > 0) {
      acts.forEach((act) => {
        const hasNums = act.standard !== null && act.actual !== null;
        const bg = hasNums ? COLOR_WHITE : COLOR_EMPTY_SLOT_BG;
        const metaAttr = [act.date || '', act.pic || fullName.split(' ')[0]].filter(Boolean).join(' | ');
        wsProd.getCell(`C${r2c}`).value = hasNums ? slaSeq++ : '-';
        wsProd.getCell(`D${r2c}`).value = 'SLA';
        wsProd.getCell(`E${r2c}`).value = act.activity;
        wsProd.getCell(`F${r2c}`).value = metaAttr;
        wsProd.getCell(`G${r2c}`).value = act.standard !== null ? act.standard : '-';
        wsProd.getCell(`H${r2c}`).value = RTL_MONTHS_ID[mIdx];
        wsProd.getCell(`I${r2c}`).value = act.actual !== null ? act.actual : '';
        wsProd.getCell(`J${r2c}`).value = {
          formula: `IF(AND(ISNUMBER(G${r2c}),ISNUMBER(I${r2c})),IF(I${r2c}>=G${r2c},1,0),"-")`,
        };
        wsProd.getCell(`K${r2c}`).value = {
          formula: `IF(AND(ISNUMBER(G${r2c}),ISNUMBER(I${r2c})),IF(I${r2c}>=G${r2c},1,0),"-")`,
        };
        wsProd.getCell(`N${r2c}`).value = act.note || '';

        styleDataCell(wsProd.getCell(`C${r2c}`), { align: 'center', bg });
        styleDataCell(wsProd.getCell(`D${r2c}`), { align: 'left', bg });
        styleDataCell(wsProd.getCell(`E${r2c}`), { align: 'left', bg });
        styleDataCell(wsProd.getCell(`F${r2c}`), { align: 'center', bg });
        styleDataCell(wsProd.getCell(`G${r2c}`), { align: 'center', bg });
        styleDataCell(wsProd.getCell(`H${r2c}`), { align: 'center', bg });
        styleDataCell(wsProd.getCell(`I${r2c}`), { align: 'center', bg });
        styleDataCell(wsProd.getCell(`J${r2c}`), { align: 'center', bg, numFmt: '0%' });
        styleDataCell(wsProd.getCell(`K${r2c}`), { align: 'center', bg, numFmt: '0' });
        styleDataCell(wsProd.getCell(`N${r2c}`), { align: 'left', bg });
        r2c++;
      });
    } else if (legacy.length > 0) {
      legacy.forEach((s) => {
        wsProd.getCell(`C${r2c}`).value = slaSeq++;
        wsProd.getCell(`D${r2c}`).value = 'SLA';
        wsProd.getCell(`E${r2c}`).value = s.desc;
        wsProd.getCell(`F${r2c}`).value = [s.date || '', fullName.split(' ')[0]].filter(Boolean).join(' | ');
        wsProd.getCell(`G${r2c}`).value = 1;
        wsProd.getCell(`H${r2c}`).value = RTL_MONTHS_ID[mIdx];
        wsProd.getCell(`I${r2c}`).value = 1;
        wsProd.getCell(`J${r2c}`).value = {
          formula: `IF(AND(ISNUMBER(G${r2c}),ISNUMBER(I${r2c})),IF(I${r2c}>=G${r2c},1,0),"-")`,
        };
        wsProd.getCell(`K${r2c}`).value = {
          formula: `IF(AND(ISNUMBER(G${r2c}),ISNUMBER(I${r2c})),IF(I${r2c}>=G${r2c},1,0),"-")`,
        };
        wsProd.getCell(`N${r2c}`).value = '';
        for (let c = 3; c <= 14; c++) {
          if (c === 12 || c === 13) continue;
          styleDataCell(wsProd.getCell(r2c, c), {
            align: c === 4 || c === 5 || c === 14 ? 'left' : 'center',
            numFmt: c === 10 ? '0%' : c === 11 ? '0' : undefined,
          });
        }
        r2c++;
      });
    } else if (isCarry) {
      wsProd.getCell(`C${r2c}`).value = '-';
      wsProd.getCell(`D${r2c}`).value = 'SLA';
      wsProd.getCell(`E${r2c}`).value = '- (Tidak ada permintaan SLA bulan ini)';
      wsProd.getCell(`F${r2c}`).value = fullName.split(' ')[0];
      wsProd.getCell(`G${r2c}`).value = '-';
      wsProd.getCell(`H${r2c}`).value = RTL_MONTHS_ID[mIdx];
      wsProd.getCell(`I${r2c}`).value = '-';
      wsProd.getCell(`J${r2c}`).value = '-';
      wsProd.getCell(`K${r2c}`).value = '-';
      wsProd.getCell(`N${r2c}`).value = 'Kumulatif diteruskan';
      for (let c = 3; c <= 14; c++) {
        if (c === 12 || c === 13) continue;
        styleDataCell(wsProd.getCell(r2c, c), {
          align: c === 4 || c === 5 || c === 14 ? 'left' : 'center',
          bg: COLOR_WHITE,
        });
      }
      r2c++;
    }

    const endR = r2c - 1;
    const lAddr = `L${startR}`;
    const mAddr = `M${startR}`;

    wsProd.getCell(lAddr).value = { formula: `IFERROR(AVERAGE(K${startR}:K${endR}),"")` };
    styleDataCell(wsProd.getCell(lAddr), {
      align: 'center',
      bg: hasRowsWithValues ? COLOR_RECAP_BG : COLOR_EMPTY_SLOT_BG,
      bold: true,
      numFmt: '0.0%',
    });

    slaMonthlyCellRefs.push(lAddr);
    wsProd.getCell(mAddr).value =
      hasRowsWithValues || isCarry
        ? { formula: `IFERROR(AVERAGE(${slaMonthlyCellRefs.join(',')}),"")` }
        : { formula: `IF(${lAddr}="","",IFERROR(AVERAGE(${slaMonthlyCellRefs.join(',')}),""))` };
    styleDataCell(wsProd.getCell(mAddr), {
      align: 'center',
      bg: hasRowsWithValues || isCarry ? COLOR_RECAP_BG : COLOR_EMPTY_SLOT_BG,
      bold: true,
      numFmt: '0.0%',
    });

    if (endR > startR) {
      wsProd.mergeCells(`L${startR}:L${endR}`);
      wsProd.mergeCells(`M${startR}:M${endR}`);
    }
    scorecardLinks.sla[mIdx] = `'2_Prod_Improv_SLA'!${mAddr}`;
  }

  // =========================================================================
  // SHEET 5: Improvement (Lampiran B — 12-Month Kaizen Table)
  // =========================================================================
  styleSectionBannerRow(
    wsImp,
    2,
    2,
    3,
    `TABEL IMPROVEMENT LEVEL / KAIZEN ${year} — ${fullName.toUpperCase()}`,
    { fontSize: 12, rowHeight: 26 }
  );
  wsImp.getCell('B4').value = 'Bulan';
  wsImp.getCell('C4').value = 'Improvement';
  styleDetailHeaderCell(wsImp.getCell('B4'));
  styleDetailHeaderCell(wsImp.getCell('C4'));
  wsImp.getRow(4).height = 26;

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const r = 5 + mIdx;
    const mSup = getMonthSupportData(manualKPIs, cleanPic, year, MONTHS[mIdx]);
    const rtlSup = mSup?.rtlStaff;
    const kaizenEntries = (mSup?.kaizenEntries || []).filter((k) => k.desc.trim().length > 0);
    const hasOverrideZero = rtlSup?.kaizenActualOverride === 0;
    const impText = kaizenEntries.length > 0
      ? kaizenEntries.map((k) => k.desc.trim()).join('\n')
      : hasOverrideZero
      ? '-'
      : '';

    wsImp.getCell(`B${r}`).value = RTL_MONTHS_ID[mIdx];
    wsImp.getCell(`C${r}`).value = impText;
    styleDataCell(wsImp.getCell(`B${r}`), { align: 'left', bold: true });
    styleDataCell(wsImp.getCell(`C${r}`), { align: 'left' });
    wsImp.getRow(r).height = impText.length > 90 ? 44 : 26;
  }
  wsImp.getColumn(1).width = 3;
  wsImp.getColumn(2).width = 18;
  wsImp.getColumn(3).width = 96;

  // =========================================================================
  // SHEET 0: RTL-Sr Staff (SCORECARD — 12 bulan melebar, Header #1D41D5, TNR 11)
  // =========================================================================
  safeMergeCells(wsScore, 2, 2, 2, 10);
  wsScore.getCell('B2').value = 'PT. EKA BOGAINTI';
  wsScore.getCell('B2').font = { name: FONT_NAME, size: 12, bold: true, color: { argb: COLOR_TITLE_TEXT } };
  wsScore.getCell('B2').alignment = { vertical: 'middle', horizontal: 'left' };
  wsScore.getRow(2).height = 22;

  safeMergeCells(wsScore, 3, 2, 3, 44);
  wsScore.getCell('B3').value = `INDIVIDUAL PERFORMANCE PLAN (IPP) — ACHIEVEMENT PERFORMANCE ${year}`;
  wsScore.getCell('B3').font = { name: FONT_NAME, size: 14, bold: true, color: { argb: COLOR_TITLE_TEXT } };
  wsScore.getCell('B3').alignment = { vertical: 'middle', horizontal: 'center' };
  wsScore.getRow(3).height = 28;

  wsScore.getCell('B5').value = 'Nama';
  wsScore.getCell('D5').value = fullName;
  wsScore.getCell('B6').value = 'Departemen/Posisi';
  wsScore.getCell('D6').value = `Product Research / ${position}`;
  wsScore.getCell('B7').value = 'NIK';
  wsScore.getCell('D7').value = nik;
  for (let r = 5; r <= 7; r++) {
    safeMergeCells(wsScore, r, 2, r, 3);
    safeMergeCells(wsScore, r, 4, r, 10);
    wsScore.getCell(`B${r}`).font = { name: FONT_NAME, size: FONT_SIZE, bold: true, color: { argb: COLOR_TITLE_TEXT } };
    wsScore.getCell(`B${r}`).alignment = { vertical: 'middle', horizontal: 'left' };
    wsScore.getCell(`D${r}`).font = { name: FONT_NAME, size: FONT_SIZE, bold: true, color: { argb: COLOR_TITLE_TEXT } };
    wsScore.getCell(`D${r}`).alignment = { vertical: 'middle', horizontal: 'left' };
    wsScore.getRow(r).height = 21;
  }

  // Scorecard Headers (rows 9–10) — Fill #1D41D5 bold white
  const baseHeaders = ['No', 'Category', 'Weighing', 'No', 'Performance Parameter', 'Weighing', 'Target'];
  baseHeaders.forEach((h, i) => {
    const col = 2 + i;
    const cell = wsScore.getCell(9, col);
    cell.value = h;
    styleScorecardHeaderCell(cell);
    styleScorecardHeaderCell(wsScore.getCell(10, col));
    wsScore.mergeCells(9, col, 10, col);
  });

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const startCol = 9 + mIdx * 3;
    wsScore.mergeCells(9, startCol, 9, startCol + 2);
    const mHdr = wsScore.getCell(9, startCol);
    mHdr.value = RTL_MONTHS_ID[mIdx];
    styleScorecardHeaderCell(mHdr);
    styleScorecardHeaderCell(wsScore.getCell(9, startCol + 1));
    styleScorecardHeaderCell(wsScore.getCell(9, startCol + 2));

    ['Actual', '% Ach', 'Value'].forEach((sub, j) => {
      const sc = wsScore.getCell(10, startCol + j);
      sc.value = sub;
      styleScorecardHeaderCell(sc);
    });
  }
  wsScore.getRow(9).height = 23;
  wsScore.getRow(10).height = 21;

  // Group banner rows in Scorecard (rows 11, 12, 17, 21, 22, 24)
  const setGroupRow = (rowNum: number, noLabel: string, title: string, weightVal?: number) => {
    wsScore.getCell(`E${rowNum}`).value = noLabel;
    wsScore.getCell(`F${rowNum}`).value = title;
    if (weightVal !== undefined) wsScore.getCell(`G${rowNum}`).value = weightVal;
    for (let c = 5; c <= 44; c++) {
      styleDataCell(wsScore.getCell(rowNum, c), {
        align: c === 6 ? 'left' : 'center',
        bg: COLOR_RECAP_BG,
        bold: true,
        numFmt: c === 7 && weightVal !== undefined ? '0%' : undefined,
      });
    }
    wsScore.getRow(rowNum).height = 22;
  };

  wsScore.mergeCells('B11:B27');
  wsScore.mergeCells('C11:C27');
  wsScore.mergeCells('D11:D27');
  wsScore.getCell('B11').value = 1;
  wsScore.getCell('C11').value = 'Goals';
  wsScore.getCell('D11').value = 0.8;
  styleDataCell(wsScore.getCell('B11'), { align: 'center', bold: true, bg: COLOR_RECAP_BG });
  styleDataCell(wsScore.getCell('C11'), { align: 'center', bold: true, bg: COLOR_RECAP_BG });
  styleDataCell(wsScore.getCell('D11'), { align: 'center', bold: true, bg: COLOR_RECAP_BG, numFmt: '0%' });

  setGroupRow(11, 'A', 'Business Result', 0.6);
  setGroupRow(12, '1', 'Accuracy of Formulation & Sensory Analysis', 0.3);
  setGroupRow(17, '2', 'Productivity & Improvement Level', 0.3);
  setGroupRow(21, 'B', 'Business Process / Initiatives', 0.4);
  setGroupRow(22, '3', "Maintaining 'Ready to Launch Development System' Standard", 0.4);
  setGroupRow(24, 'b', 'Basic Principle Operational Compliance', 0.175);

  // Fill the 11 Goals rows
  RTL_STAFF_INDICATOR_SPECS.forEach((spec) => {
    const r = spec.scorecardRow;
    wsScore.getCell(`E${r}`).value = spec.code;
    wsScore.getCell(`F${r}`).value = spec.label;
    wsScore.getCell(`G${r}`).value = spec.weightPct / 100;
    wsScore.getCell(`H${r}`).value = spec.targetPct / 100;

    styleDataCell(wsScore.getCell(`E${r}`), { align: 'center' });
    styleDataCell(wsScore.getCell(`F${r}`), { align: 'left' });
    styleDataCell(wsScore.getCell(`G${r}`), { align: 'center', numFmt: '0.00%' });
    styleDataCell(wsScore.getCell(`H${r}`), { align: 'center', numFmt: '0%' });

    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const cAct = 9 + mIdx * 3;
      const cAch = cAct + 1;
      const cVal = cAct + 2;
      const actL = colLetter(cAct);
      const achL = colLetter(cAch);
      const linkRef = scorecardLinks[spec.key][mIdx];
      const cellValObj = kpiByMonth[MONTHS[mIdx]][spec.key];
      const bg =
        cellValObj.actualPct === null
          ? COLOR_EMPTY_SLOT_BG
          : cellValObj.actualPct < 85
          ? COLOR_DELAY_BG
          : COLOR_WHITE;

      if (linkRef) {
        wsScore.getCell(r, cAct).value = { formula: `IF(${linkRef}="","",${linkRef})` };
      } else {
        wsScore.getCell(r, cAct).value = '';
      }
      wsScore.getCell(r, cAch).value = { formula: `IF(${actL}${r}="","",MIN(1,${actL}${r}/$H${r}))` };
      wsScore.getCell(r, cVal).value = {
        formula: `IF(${achL}${r}="","",${achL}${r}*$G${r}*$D$11*100)`,
      };

      styleDataCell(wsScore.getCell(r, cAct), { align: 'center', bg, numFmt: '0.0%' });
      styleDataCell(wsScore.getCell(r, cAch), { align: 'center', bg, numFmt: '0.0%' });
      styleDataCell(wsScore.getCell(r, cVal), { align: 'center', bg, numFmt: '0.00', bold: true });
    }
    wsScore.getRow(r).height = 22;
  });

  // Behavior Review rows 28–32
  wsScore.mergeCells('B28:B32');
  wsScore.mergeCells('C28:C32');
  wsScore.mergeCells('D28:D32');
  wsScore.getCell('B28').value = 2;
  wsScore.getCell('C28').value = 'Behavior Review';
  wsScore.getCell('D28').value = 0.2;
  styleDataCell(wsScore.getCell('B28'), { align: 'center', bold: true, bg: COLOR_RECAP_BG });
  styleDataCell(wsScore.getCell('C28'), { align: 'center', bold: true, bg: COLOR_RECAP_BG });
  styleDataCell(wsScore.getCell('D28'), { align: 'center', bold: true, bg: COLOR_RECAP_BG, numFmt: '0%' });

  const behRows: { row: number; key: 'resp' | 'pos' | 'exc' | 'compas' | 'team'; label: string }[] = [
    { row: 28, key: 'resp', label: 'Responsiveness' },
    { row: 29, key: 'pos', label: 'Positivity' },
    { row: 30, key: 'exc', label: 'Excellence' },
    { row: 31, key: 'compas', label: 'Compassion' },
    { row: 32, key: 'team', label: 'Teamwork' },
  ];

  behRows.forEach((b, idx) => {
    const r = b.row;
    wsScore.getCell(`E${r}`).value = idx + 1;
    wsScore.getCell(`F${r}`).value = b.label;
    wsScore.getCell(`G${r}`).value = 0.2;
    wsScore.getCell(`H${r}`).value = 1;
    styleDataCell(wsScore.getCell(`E${r}`), { align: 'center' });
    styleDataCell(wsScore.getCell(`F${r}`), { align: 'left' });
    styleDataCell(wsScore.getCell(`G${r}`), { align: 'center', numFmt: '0%' });
    styleDataCell(wsScore.getCell(`H${r}`), { align: 'center', numFmt: '0%' });

    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const cAct = 9 + mIdx * 3;
      const cAch = cAct + 1;
      const cVal = cAct + 2;
      const actL = colLetter(cAct);
      const achL = colLetter(cAch);
      const mSup = getMonthSupportData(manualKPIs, cleanPic, year, MONTHS[mIdx]);
      const scoreVal = mSup?.behavior?.[b.key];
      const hasVal = typeof scoreVal === 'number' && scoreVal > 0;
      const bg = hasVal ? COLOR_WHITE : COLOR_EMPTY_SLOT_BG;

      wsScore.getCell(r, cAct).value = hasVal ? scoreVal / 100 : '';
      wsScore.getCell(r, cAch).value = { formula: `IF(${actL}${r}="","",MIN(1,${actL}${r}/$H${r}))` };
      wsScore.getCell(r, cVal).value = { formula: `IF(${achL}${r}="","",${achL}${r}*$G${r}*$D$28*100)` };

      styleDataCell(wsScore.getCell(r, cAct), { align: 'center', bg, numFmt: '0.0%' });
      styleDataCell(wsScore.getCell(r, cAch), { align: 'center', bg, numFmt: '0.0%' });
      styleDataCell(wsScore.getCell(r, cVal), { align: 'center', bg, numFmt: '0.00', bold: true });
    }
    wsScore.getRow(r).height = 21;
  });

  // Total Row 33 — Header #1D41D5 bold white
  wsScore.mergeCells('B33:H33');
  wsScore.getCell('B33').value = 'TOTAL SCORE (Goals 80% + Behavior 20%)';
  for (let c = 2; c <= 8; c++) styleScorecardHeaderCell(wsScore.getCell(33, c), CLEAN_TOTAL_BORDER, COLOR_TOTAL_BG);
  wsScore.getCell('B33').alignment = { vertical: 'middle', horizontal: 'left' };
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const cAct = 9 + mIdx * 3;
    const cVal = cAct + 2;
    const valL = colLetter(cVal);
    wsScore.mergeCells(33, cAct, 33, cVal);
    const tCell = wsScore.getCell(33, cAct);
    tCell.value = { formula: `SUM(${valL}13:${valL}32)` };
    styleScorecardHeaderCell(tCell, CLEAN_TOTAL_BORDER, COLOR_TOTAL_BG);
    tCell.numFmt = '0.00';
    styleScorecardHeaderCell(wsScore.getCell(33, cAct + 1), CLEAN_TOTAL_BORDER, COLOR_TOTAL_BG);
    styleScorecardHeaderCell(wsScore.getCell(33, cVal), CLEAN_TOTAL_BORDER, COLOR_TOTAL_BG);
  }
  wsScore.getRow(33).height = 25;

  // 3-party approval block (rows 36–41)
  const sigRow = 36;
  const sigBlocks: Array<{ c1: number; c2: number; title: string; name: string; role: string }> = [
    { c1: 3, c2: 5, title: 'Dibuat Oleh,', name: fullName, role: position },
    { c1: 7, c2: 10, title: 'Diperiksa Oleh,', name: sectionHeadName, role: 'Section Head RTL' },
    { c1: 13, c2: 16, title: 'Disetujui Oleh,', name: managerName, role: 'Manager Product Research' },
  ];
  sigBlocks.forEach(({ c1, c2, title, name, role }) => {
    safeMergeCells(wsScore, sigRow, c1, sigRow, c2);
    safeMergeCells(wsScore, sigRow + 4, c1, sigRow + 4, c2);
    safeMergeCells(wsScore, sigRow + 5, c1, sigRow + 5, c2);
    const tCell = wsScore.getCell(sigRow, c1);
    tCell.value = title;
    tCell.font = { name: FONT_NAME, size: FONT_SIZE, bold: true, color: { argb: COLOR_TITLE_TEXT } };
    tCell.alignment = { vertical: 'middle', horizontal: 'center' };

    const nCell = wsScore.getCell(sigRow + 4, c1);
    nCell.value = name;
    nCell.font = { name: FONT_NAME, size: FONT_SIZE, bold: true, underline: true, color: { argb: COLOR_TITLE_TEXT } };
    nCell.alignment = { vertical: 'middle', horizontal: 'center' };

    const rCell = wsScore.getCell(sigRow + 5, c1);
    rCell.value = role;
    rCell.font = { name: FONT_NAME, size: 10, color: { argb: COLOR_MUTED_TEXT } };
    rCell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  wsScore.getRow(sigRow).height = 21;
  wsScore.getRow(sigRow + 4).height = 21;
  wsScore.getRow(sigRow + 5).height = 20;

  // Column widths
  const scoreWidths: Record<number, number> = {
    1: 3,
    2: 5.5,
    3: 16,
    4: 11,
    5: 6,
    6: 42,
    7: 12,
    8: 10,
  };
  for (let m = 0; m < 12; m++) {
    scoreWidths[9 + m * 3] = 10;
    scoreWidths[10 + m * 3] = 9;
    scoreWidths[11 + m * 3] = 8.5;
  }
  Object.entries(scoreWidths).forEach(([c, w]) => {
    wsScore.getColumn(Number(c)).width = w;
  });

  // Detail tab column widths (A=3..N=46) + adaptive row height pass so long text never clips
  [wsForm, wsProd, wsStd].forEach((ws) => {
    DETAIL_COL_WIDTHS.forEach((w, idx) => {
      ws.getColumn(idx + 1).width = w;
    });
    ws.eachRow((row, rowNum) => {
      if (rowNum <= 4) return;
      const adaptiveH = estimateAdaptiveRowHeight(
        [
          { value: row.getCell(4).value, colWidth: DETAIL_COL_WIDTHS[3] },
          { value: row.getCell(5).value, colWidth: DETAIL_COL_WIDTHS[4] },
          { value: row.getCell(6).value, colWidth: DETAIL_COL_WIDTHS[5] },
          { value: row.getCell(14).value, colWidth: DETAIL_COL_WIDTHS[13] },
        ],
        20,
        13.5
      );
      row.height = Math.max(row.height || 0, adaptiveH);
    });
  });

  [wsScore, wsForm, wsProd, wsStd, wsImp].forEach((sheet) => {
    sheet.pageSetup = {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    };
  });

  writeSynergyMetaSheet(
    wb,
    closedRows.map((item) => ({
      projectId: item.project.id,
      kodeProject: item.project.kodeProject,
      namaProject: item.project.namaProject,
      section: item.project.section,
      year,
      monthKey: `${year}-${String(item.monthIndex + 1).padStart(2, '0')}`,
      picKey: cleanPic,
    }))
  );

  sanitizeWorkbookForExport(wb);
  const safeName = fullName.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const filename = `IPP_PR_RTL_Sr_Staff_${year}_${safeName}.xlsx`;
  return { workbook: wb, filename };
}

export async function exportRtlStaffIPPToExcel(options: RtlStaffExportOptions): Promise<string> {
  const { workbook, filename } = await buildRtlStaffIPPWorkbook(options);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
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
