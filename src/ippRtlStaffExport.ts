import ExcelJS from 'exceljs';
import { EmployeeSupportData, Project, UserAccount } from './types';
import { MONTHS, getMonthSupportData } from './utils';
import {
  RTL_MONTHS_ID,
  RTL_REPORT_DOC_TYPES,
  RTL_SOP_STAGES,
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

import {
  CLEAN_THIN_BORDER,
  CLEAN_TOTAL_BORDER,
  MTPP_EXCEL_THEME,
  safeMergeCells,
  styleCleanSectionTitleRow,
} from './ippExcelTheme';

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

const FONT_NAME = MTPP_EXCEL_THEME.fontName;
const FONT_SIZE = 9;
const COLOR_PRIMARY_HDR = MTPP_EXCEL_THEME.headerBg;
const COLOR_SECONDARY_HDR = MTPP_EXCEL_THEME.headerBg;
const COLOR_TITLE_TEXT = MTPP_EXCEL_THEME.textTitle;
const COLOR_DATA_BG = MTPP_EXCEL_THEME.dataWhite;
const COLOR_RECAP_BG = MTPP_EXCEL_THEME.sectionStripBg;
const COLOR_TOTAL_BG = MTPP_EXCEL_THEME.totalBg;
const COLOR_DEFAULT100_BG = MTPP_EXCEL_THEME.default100Bg;
const COLOR_EMPTY_SLOT_BG = MTPP_EXCEL_THEME.emptySlotBg;
const COLOR_DELAY_BG = MTPP_EXCEL_THEME.delayBg;

const THIN_BORDER: Partial<ExcelJS.Borders> = CLEAN_THIN_BORDER;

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

function styleHeaderCell(
  cell: ExcelJS.Cell,
  bgArgb: string = COLOR_PRIMARY_HDR,
  border: Partial<ExcelJS.Borders> = THIN_BORDER
) {
  cell.font = { name: FONT_NAME, size: FONT_SIZE, bold: true, color: { argb: MTPP_EXCEL_THEME.headerText } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  cell.border = border;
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
    color: { argb: options?.color || MTPP_EXCEL_THEME.textDark },
  };
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: options?.bg || COLOR_DATA_BG },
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
}

/**
 * Builds the official 4-sheet RTL Sr. Staff IPP 2026 Excel workbook (Gerry Sandy Yudita specification)
 * with 100% live automatic Excel formulas (Direct Link from 3B1 Master Table to Sheets 1–3 & Scorecard).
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

  // Build ordered master slots (closed projects grouped by month + explicit 0-closed month rows like July)
  const slots: MasterSlotRow[] = [];
  for (let mIdx = 0; mIdx < upToMonth; mIdx++) {
    const mKey = MONTHS[mIdx];
    const mRows = closedRows.filter((r) => r.monthIndex === mIdx);
    const kpiMonth = kpiByMonth[mKey];
    if (mRows.length > 0) {
      mRows.forEach((r) => {
        slots.push({
          isZeroClosedRow: false,
          monthIndex: mIdx,
          monthLabelId: RTL_MONTHS_ID[mIdx],
          row: r,
          masterRowNum: 0,
        });
      });
    } else if (kpiMonth?.isZeroClosedMonth) {
      slots.push({
        isZeroClosedRow: true,
        monthIndex: mIdx,
        monthLabelId: RTL_MONTHS_ID[mIdx],
        masterRowNum: 0,
      });
    }
  }

  // Ensure at least 1 placeholder slot if zero projects exist so formulas never break
  const hasAnySlots = slots.length > 0;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'R&D Synergy 2.0';
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  // Sheet order matches Gerry's reference workbook exactly:
  const wsScore = wb.addWorksheet('RTL-Sr Staff', {
    properties: { tabColor: { argb: COLOR_PRIMARY_HDR } },
    views: [{ zoomScale: 80, showGridLines: true }],
  });
  const wsForm = wb.addWorksheet('1_Formulation_Sensory', {
    properties: { tabColor: { argb: 'FFBDD7EE' } },
    views: [{ zoomScale: 85, showGridLines: true }],
  });
  const wsProd = wb.addWorksheet('2_Prod_Improv_SLA', {
    properties: { tabColor: { argb: 'FFBDD7EE' } },
    views: [{ zoomScale: 85, showGridLines: true }],
  });
  const wsStd = wb.addWorksheet('3_Maintaining_RTL_Std', {
    properties: { tabColor: { argb: 'FFBDD7EE' } },
    views: [{ zoomScale: 85, showGridLines: true }],
  });

  // Helper to compute exact row positions in Sheet 3 first so 3B1 Master rows are known before writing Sheets 1 & 2!
  const S3_3A_TITLE_ROW = 4;
  const S3_3A_HDR_ROW = 5;
  const S3_3A_DATA_START = 6;
  const s3_3aRowCount = slots.reduce((acc, sl) => acc + (sl.isZeroClosedRow ? 1 : RTL_SOP_STAGES.length), 0);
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
    (acc, sl) => acc + (sl.isZeroClosedRow ? 1 : RTL_REPORT_DOC_TYPES.length),
    0
  );
  const S3_3B2_DATA_END = Math.max(S3_3B2_DATA_START, S3_3B2_DATA_START + s3_3b2RowCount - 1);

  const S3_3C_TITLE_ROW = S3_3B2_DATA_END + 3;
  const S3_3C_HDR_ROW = S3_3C_TITLE_ROW + 1;
  const S3_3C_DATA_START = S3_3C_HDR_ROW + 1;

  // Store exact Scorecard link addresses per indicator key and month index (0..11)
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

  // Helper to apply vertical merges & monthly/cumulative AVERAGE formulas on any month-grouped table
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
      const cumFormula = `IF(${mCellAddr}="","",AVERAGE(${priorMonthlyCells.join(',')}))`;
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

  // =========================================================================
  // SHEET 3: 3_Maintaining_RTL_Std (Write Master 3B1 + 3A + 3B2 + 3C)
  // =========================================================================
  styleCleanSectionTitleRow(
    wsStd,
    2,
    2,
    15,
    'PARAMETER 3 — MAINTAINING "READY TO LAUNCH DEVELOPMENT SYSTEM" STANDARD (3A, 3B1, 3B2 & 3C)',
    { fontSize: 11, rowHeight: 24 }
  );
  safeMergeCells(wsStd, 3, 2, 3, 15);
  wsStd.getCell('B3').value =
    'Tabel 3B1 menjadi sumber otomatis Nama Project & Bulan Closed untuk seluruh workbook (Direct Link — tanpa tabel rekap terpisah).';
  wsStd.getCell('B3').font = { name: FONT_NAME, size: 8.5, italic: true, color: { argb: MTPP_EXCEL_THEME.textMuted } };
  wsStd.getCell('B3').alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  wsStd.getRow(3).height = 19;

  // --- 3A. SISTEM COMPLIANCE (11 SOP stages/project) ---
  styleCleanSectionTitleRow(wsStd, S3_3A_TITLE_ROW, 2, 12, '3A. SISTEM COMPLIANCE (11 TAHAPAN SOP RTL)', {
    fontSize: 9.5,
    rowHeight: 21,
    fillArgb: COLOR_RECAP_BG,
  });

  const hdr3a = [
    'No',
    'Nama Project (Auto Link 3B1)',
    'Tahapan SOP',
    'Standard/Target',
    'Bulan (Auto)',
    'Achievement (Aktual)',
    '%-Ach',
    'Indeks',
    'Rata-Rata Bulanan',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr3a.forEach((h, i) => styleHeaderCell(wsStd.getCell(S3_3A_HDR_ROW, 2 + i), COLOR_PRIMARY_HDR));
  hdr3a.forEach((h, i) => {
    wsStd.getCell(S3_3A_HDR_ROW, 2 + i).value = h;
  });
  wsStd.getRow(S3_3A_HDR_ROW).height = 24;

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
      wsStd.getCell(`B${r3a}`).value = '-';
      wsStd.getCell(`C${r3a}`).value = { formula: `C${sl.masterRowNum}` };
      wsStd.getCell(`D${r3a}`).value = '-';
      wsStd.getCell(`E${r3a}`).value = '-';
      wsStd.getCell(`F${r3a}`).value = { formula: `J${sl.masterRowNum}` };
      wsStd.getCell(`G${r3a}`).value = '-';
      wsStd.getCell(`H${r3a}`).value = '-';
      wsStd.getCell(`I${r3a}`).value = 0;
      wsStd.getCell(`L${r3a}`).value = `Tidak ada project closed di ${sl.monthLabelId}`;
      for (let c = 2; c <= 12; c++) {
        styleDataCell(wsStd.getCell(r3a, c), {
          align: c === 3 || c === 4 || c === 12 ? 'left' : 'center',
          bg: COLOR_DELAY_BG,
        });
      }
      r3a++;
      return;
    }

    const row = sl.row!;
    const stages = getNormalizedRtlSopStages(row.project, row.evalMeta);
    stages.forEach((st) => {
      const targetDt = isoToExcelDate(st.targetDate);
      const actualDt = isoToExcelDate(st.actualDate);
      const isDefault = /default\s*100%/i.test(st.note || '');
      const hasDates = Boolean(targetDt && actualDt);

      wsStd.getCell(`B${r3a}`).value = row.seqNo;
      wsStd.getCell(`C${r3a}`).value = { formula: `C${sl.masterRowNum}` };
      wsStd.getCell(`D${r3a}`).value = st.stageName;
      wsStd.getCell(`E${r3a}`).value = hasDates ? targetDt : '-';
      wsStd.getCell(`F${r3a}`).value = { formula: `J${sl.masterRowNum}` };
      wsStd.getCell(`G${r3a}`).value = hasDates ? actualDt : '-';
      wsStd.getCell(`H${r3a}`).value = {
        formula: `IF(AND(ISNUMBER(E${r3a}),ISNUMBER(G${r3a})),IF(G${r3a}<=E${r3a},1,0),"-")`,
      };
      wsStd.getCell(`I${r3a}`).value =
        !hasDates && (st.index === 0 || st.index === 1)
          ? st.index
          : { formula: `IF(AND(ISNUMBER(E${r3a}),ISNUMBER(G${r3a})),IF(G${r3a}<=E${r3a},1,0),"-")` };
      wsStd.getCell(`L${r3a}`).value = st.note || '';

      const bg = isDefault ? COLOR_DEFAULT100_BG : COLOR_DATA_BG;
      styleDataCell(wsStd.getCell(`B${r3a}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`C${r3a}`), { align: 'left', bg });
      styleDataCell(wsStd.getCell(`D${r3a}`), { align: 'left', bg });
      styleDataCell(wsStd.getCell(`E${r3a}`), { align: 'center', bg, numFmt: hasDates ? 'dd-mmm-yy' : undefined });
      styleDataCell(wsStd.getCell(`F${r3a}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`G${r3a}`), { align: 'center', bg, numFmt: hasDates ? 'dd-mmm-yy' : undefined });
      styleDataCell(wsStd.getCell(`H${r3a}`), { align: 'center', bg, numFmt: '0%' });
      styleDataCell(wsStd.getCell(`I${r3a}`), { align: 'center', bg, numFmt: '0' });
      styleDataCell(wsStd.getCell(`L${r3a}`), { align: 'left', bg });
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
  writeMonthRecapMerges(wsStd, '3_Maintaining_RTL_Std', spans3a, 'I', 'J', 'K', 'sistemCompliance');

  // --- 3B1. TIMELINE ACCURACY (MASTER PROJECT TABLE) ---
  styleCleanSectionTitleRow(
    wsStd,
    S3_3B1_TITLE_ROW,
    2,
    15,
    '3B1. TIMELINE ACCURACY (TABEL INDUK PROJECT — SUMBER NAMA PROJECT & BULAN CLOSED)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );

  const hdr3b1 = [
    'No',
    'Nama Project',
    'PIC',
    'Target Awal',
    'Target Perubahan',
    'Target Acuan',
    'Tgl Closed Aktual',
    'Status',
    'Bulan Closed',
    '%-Ach',
    'Indeks',
    'Rata-Rata Bulanan',
    'Act Performance (Kumulatif)',
    'Justifikasi / Catatan Rifky',
  ];
  hdr3b1.forEach((h, i) => {
    const cell = wsStd.getCell(S3_3B1_HDR_ROW, 2 + i);
    cell.value = h;
    styleHeaderCell(cell, COLOR_SECONDARY_HDR);
  });
  wsStd.getRow(S3_3B1_HDR_ROW).height = 24;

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
      wsStd.getCell(`B${r}`).value = '-';
      wsStd.getCell(`C${r}`).value = `- (Tidak ada project closed di bulan ${sl.monthLabelId})`;
      wsStd.getCell(`D${r}`).value = cleanPic;
      wsStd.getCell(`E${r}`).value = '-';
      wsStd.getCell(`F${r}`).value = '';
      wsStd.getCell(`G${r}`).value = '-';
      wsStd.getCell(`H${r}`).value = '-';
      wsStd.getCell(`I${r}`).value = '0 CLOSED';
      wsStd.getCell(`J${r}`).value = sl.monthLabelId;
      wsStd.getCell(`K${r}`).value = 0;
      wsStd.getCell(`L${r}`).value = 0;
      wsStd.getCell(`O${r}`).value = `Tidak ada project closed di ${sl.monthLabelId}`;
      for (let c = 2; c <= 15; c++) {
        styleDataCell(wsStd.getCell(r, c), {
          align: c === 3 || c === 15 ? 'left' : 'center',
          bg: COLOR_DELAY_BG,
          numFmt: c === 11 ? '0%' : c === 12 ? '0' : undefined,
        });
      }
      return;
    }

    const row = sl.row!;
    const bg = row.timelineIndex === 0 ? COLOR_DELAY_BG : COLOR_DATA_BG;
    wsStd.getCell(`B${r}`).value = row.seqNo;
    wsStd.getCell(`C${r}`).value = row.project.namaProject;
    wsStd.getCell(`D${r}`).value = row.project.pic || cleanPic;
    wsStd.getCell(`E${r}`).value = isoToExcelDate(row.targetAwal);
    wsStd.getCell(`F${r}`).value = row.targetPerubahan ? isoToExcelDate(row.targetPerubahan) : '';
    wsStd.getCell(`G${r}`).value = { formula: `IF(F${r}<>"",F${r},E${r})` };
    wsStd.getCell(`H${r}`).value = isoToExcelDate(row.actualClosedDate);
    wsStd.getCell(`I${r}`).value = { formula: `IF(H${r}<>"","CLOSED","ON GOING")` };
    wsStd.getCell(`J${r}`).value = {
      formula: `IF(H${r}="","",CHOOSE(MONTH(H${r}),"Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"))`,
    };
    wsStd.getCell(`K${r}`).value = {
      formula: `IF(I${r}<>"CLOSED","",IF(OR(H${r}<=G${r},ISNUMBER(SEARCH("[EKSTERNAL]",O${r}))),1,0))`,
    };
    wsStd.getCell(`L${r}`).value = {
      formula: `IF(I${r}<>"CLOSED","",IF(OR(H${r}<=G${r},ISNUMBER(SEARCH("[EKSTERNAL]",O${r}))),1,0))`,
    };
    wsStd.getCell(`O${r}`).value =
      row.timelineNote || (row.timelineIndex === 1 ? 'Sesuai Target (On Track)' : '[DELAY PR]');

    styleDataCell(wsStd.getCell(`B${r}`), { align: 'center', bg });
    styleDataCell(wsStd.getCell(`C${r}`), { align: 'left', bg });
    styleDataCell(wsStd.getCell(`D${r}`), { align: 'center', bg });
    styleDataCell(wsStd.getCell(`E${r}`), { align: 'center', bg, numFmt: 'dd-mmm-yy' });
    styleDataCell(wsStd.getCell(`F${r}`), { align: 'center', bg, numFmt: 'dd-mmm-yy' });
    styleDataCell(wsStd.getCell(`G${r}`), { align: 'center', bg, numFmt: 'dd-mmm-yy' });
    styleDataCell(wsStd.getCell(`H${r}`), { align: 'center', bg, numFmt: 'dd-mmm-yy' });
    styleDataCell(wsStd.getCell(`I${r}`), { align: 'center', bg, bold: true });
    styleDataCell(wsStd.getCell(`J${r}`), { align: 'center', bg });
    styleDataCell(wsStd.getCell(`K${r}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsStd.getCell(`L${r}`), { align: 'center', bg, numFmt: '0', bold: true });
    styleDataCell(wsStd.getCell(`O${r}`), { align: 'left', bg });
  });
  if (curMonth3b1 !== -1) {
    spans3b1.push({
      monthIndex: curMonth3b1,
      startRow: curStart3b1,
      endRow: S3_3B1_DATA_END,
      isZeroClosed: Boolean(slots.find((s) => s.monthIndex === curMonth3b1)?.isZeroClosedRow),
    });
  }
  writeMonthRecapMerges(wsStd, '3_Maintaining_RTL_Std', spans3b1, 'L', 'M', 'N', 'timelineAccuracy');

  // --- 3B2. REPORT ACCURACY (6 doc types/project) ---
  styleCleanSectionTitleRow(
    wsStd,
    S3_3B2_TITLE_ROW,
    2,
    12,
    '3B2. REPORT ACCURACY (STANDARD: REVISI <= 2x; >= 3x = INDEKS 0)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );

  const hdr3b2 = [
    'No',
    'Nama Project (Auto Link 3B1)',
    'Jenis Dokumen',
    'Bulan (Auto)',
    'Standard',
    'Jml Revisi (Aktual)',
    '%-Ach',
    'Indeks',
    'Rata-Rata Bulanan',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr3b2.forEach((h, i) => {
    const cell = wsStd.getCell(S3_3B2_HDR_ROW, 2 + i);
    cell.value = h;
    styleHeaderCell(cell, COLOR_PRIMARY_HDR);
  });
  wsStd.getRow(S3_3B2_HDR_ROW).height = 24;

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
      wsStd.getCell(`B${r3b2}`).value = '-';
      wsStd.getCell(`C${r3b2}`).value = { formula: `C${sl.masterRowNum}` };
      wsStd.getCell(`D${r3b2}`).value = '-';
      wsStd.getCell(`E${r3b2}`).value = { formula: `J${sl.masterRowNum}` };
      wsStd.getCell(`F${r3b2}`).value = '<=2';
      wsStd.getCell(`G${r3b2}`).value = '-';
      wsStd.getCell(`H${r3b2}`).value = '-';
      wsStd.getCell(`I${r3b2}`).value = 0;
      wsStd.getCell(`L${r3b2}`).value = `Tidak ada project closed di ${sl.monthLabelId}`;
      for (let c = 2; c <= 12; c++) {
        styleDataCell(wsStd.getCell(r3b2, c), {
          align: c === 3 || c === 4 || c === 12 ? 'left' : 'center',
          bg: COLOR_DELAY_BG,
        });
      }
      r3b2++;
      return;
    }

    const row = sl.row!;
    const docs = getNormalizedRtlReportDocs(row.project, row.evalMeta);
    docs.forEach((doc) => {
      const hasRev = typeof doc.revisions === 'number' && Number.isFinite(doc.revisions);
      const isDefault = Boolean(doc.isDefault100 || /default\s*100%/i.test(doc.note || ''));
      const isFail = hasRev && (doc.revisions as number) >= 3;
      const bg = isFail ? COLOR_DELAY_BG : isDefault ? COLOR_DEFAULT100_BG : COLOR_DATA_BG;

      wsStd.getCell(`B${r3b2}`).value = row.seqNo;
      wsStd.getCell(`C${r3b2}`).value = { formula: `C${sl.masterRowNum}` };
      wsStd.getCell(`D${r3b2}`).value = doc.docType;
      wsStd.getCell(`E${r3b2}`).value = { formula: `J${sl.masterRowNum}` };
      wsStd.getCell(`F${r3b2}`).value = '<=2';
      wsStd.getCell(`G${r3b2}`).value = hasRev ? doc.revisions : '-';
      wsStd.getCell(`H${r3b2}`).value = { formula: `IF(ISNUMBER(G${r3b2}),IF(G${r3b2}<=2,1,0),"-")` };
      wsStd.getCell(`I${r3b2}`).value = { formula: `IF(ISNUMBER(G${r3b2}),IF(G${r3b2}<=2,1,0),"-")` };
      wsStd.getCell(`L${r3b2}`).value = doc.note || '';

      styleDataCell(wsStd.getCell(`B${r3b2}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`C${r3b2}`), { align: 'left', bg });
      styleDataCell(wsStd.getCell(`D${r3b2}`), { align: 'left', bg });
      styleDataCell(wsStd.getCell(`E${r3b2}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`F${r3b2}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`G${r3b2}`), { align: 'center', bg });
      styleDataCell(wsStd.getCell(`H${r3b2}`), { align: 'center', bg, numFmt: '0%' });
      styleDataCell(wsStd.getCell(`I${r3b2}`), { align: 'center', bg, numFmt: '0' });
      styleDataCell(wsStd.getCell(`L${r3b2}`), { align: 'left', bg });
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
  writeMonthRecapMerges(wsStd, '3_Maintaining_RTL_Std', spans3b2, 'I', 'J', 'K', 'reportAccuracy');

  // --- 3C. DOCUMENTATION & FILING (Q1–Q4) ---
  styleCleanSectionTitleRow(
    wsStd,
    S3_3C_TITLE_ROW,
    2,
    10,
    '3C. DOCUMENTATION & FILING (AUDIT PER PERIODE / KUARTER — LANGSUNG LINK KE SCORECARD)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );

  const hdr3c = [
    'Periode',
    'Project Diaudit',
    'Rentang Bulan',
    'Standard',
    'Actual',
    '%-Ach',
    'Indeks',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr3c.forEach((h, i) => {
    const cell = wsStd.getCell(S3_3C_HDR_ROW, 2 + i);
    cell.value = h;
    styleHeaderCell(cell, COLOR_PRIMARY_HDR);
  });
  wsStd.getRow(S3_3C_HDR_ROW).height = 24;

  const qDefs: { q: 'Q1' | 'Q2' | 'Q3' | 'Q4'; range: string; months: number[]; defaultProj: string }[] = [
    { q: 'Q1', range: 'Jan - Mar', months: [0, 1, 2], defaultProj: 'Audit Project - Periode 1 : [Isi Nama Project]' },
    { q: 'Q2', range: 'Apr - Jun', months: [3, 4, 5], defaultProj: 'Audit Project - Periode 2 : [Isi Nama Project]' },
    { q: 'Q3', range: 'Jul - Sep', months: [6, 7, 8], defaultProj: 'Audit Project - Periode 3 : [Isi Nama Project]' },
    { q: 'Q4', range: 'Okt - Des', months: [9, 10, 11], defaultProj: 'Audit Project - Periode 4 : [Isi Nama Project]' },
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
    const bg = hasActual ? COLOR_DATA_BG : COLOR_EMPTY_SLOT_BG;

    wsStd.getCell(`B${r}`).value = qd.q;
    wsStd.getCell(`C${r}`).value = foundEntry?.auditedProject || qd.defaultProj;
    wsStd.getCell(`D${r}`).value = qd.range;
    wsStd.getCell(`E${r}`).value = 1;
    wsStd.getCell(`F${r}`).value = hasActual ? foundEntry!.actual : '';
    wsStd.getCell(`G${r}`).value = { formula: `IF(F${r}="","",MIN(1,F${r}/E${r}))` };
    wsStd.getCell(`H${r}`).value = { formula: `IF(F${r}="","",IF(F${r}>=E${r},1,0))` };
    wsStd.getCell(`I${r}`).value = { formula: `IF(H${r}="","",AVERAGE($H$${S3_3C_DATA_START}:H${r}))` };
    wsStd.getCell(`J${r}`).value = foundEntry?.note || (hasActual ? `Lulus Audit ${qd.q}` : `Slot Input Audit ${qd.q}`);

    styleDataCell(wsStd.getCell(`B${r}`), { align: 'center', bg, bold: true });
    styleDataCell(wsStd.getCell(`C${r}`), { align: 'left', bg });
    styleDataCell(wsStd.getCell(`D${r}`), { align: 'center', bg });
    styleDataCell(wsStd.getCell(`E${r}`), { align: 'center', bg });
    styleDataCell(wsStd.getCell(`F${r}`), { align: 'center', bg });
    styleDataCell(wsStd.getCell(`G${r}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsStd.getCell(`H${r}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsStd.getCell(`I${r}`), { align: 'center', bg: hasActual ? COLOR_RECAP_BG : COLOR_EMPTY_SLOT_BG, bold: true, numFmt: '0.0%' });
    styleDataCell(wsStd.getCell(`J${r}`), { align: 'left', bg });

    qd.months.forEach((mIdx) => {
      scorecardLinks.documentation[mIdx] = `'3_Maintaining_RTL_Std'!I${r}`;
    });
  });

  // =========================================================================
  // SHEET 1: 1_Formulation_Sensory (1A, 1B, 1C, 1D — Auto Link to 3B1)
  // =========================================================================
  styleCleanSectionTitleRow(
    wsForm,
    2,
    2,
    12,
    'PARAMETER 1 — ACCURACY OF FORMULATION & SENSORY ANALYSIS (1A, 1B, 1C & 1D)',
    { fontSize: 11, rowHeight: 24 }
  );
  safeMergeCells(wsForm, 3, 2, 3, 12);
  wsForm.getCell('B3').value =
    'Tanpa tabel rekap terpisah — kolom Act Performance (Kumulatif) di tiap tabel langsung terhubung ke Scorecard (RTL-Sr Staff).';
  wsForm.getCell('B3').font = { name: FONT_NAME, size: 8.5, italic: true, color: { argb: MTPP_EXCEL_THEME.textMuted } };
  wsForm.getCell('B3').alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  wsForm.getRow(3).height = 19;

  let fCursor = 4;

  // --- 1A. FORMULATION QUALITY ---
  styleCleanSectionTitleRow(wsForm, fCursor, 2, 11, '1A. FORMULATION QUALITY (ACCEPTANCE LEVEL)', {
    fontSize: 9.5,
    rowHeight: 21,
    fillArgb: COLOR_RECAP_BG,
  });
  fCursor++;
  const hdr1a = [
    'No',
    'Nama Project (Auto Link 3B1)',
    'Standard/Target',
    'Bulan (Auto)',
    'Achievement',
    '%-Ach',
    'Indeks',
    'Rata-Rata Bulanan',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr1a.forEach((h, i) => {
    const c = wsForm.getCell(fCursor, 2 + i);
    c.value = h;
    styleHeaderCell(c, COLOR_PRIMARY_HDR);
  });
  wsForm.getRow(fCursor).height = 24;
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
      wsForm.getCell(`B${fCursor}`).value = '-';
      wsForm.getCell(`C${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!C${sl.masterRowNum}` };
      wsForm.getCell(`D${fCursor}`).value = '-';
      wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!J${sl.masterRowNum}` };
      wsForm.getCell(`F${fCursor}`).value = '-';
      wsForm.getCell(`G${fCursor}`).value = '-';
      wsForm.getCell(`H${fCursor}`).value = 0;
      wsForm.getCell(`K${fCursor}`).value = `Tidak ada project closed di ${sl.monthLabelId}`;
      for (let c = 2; c <= 11; c++) {
        styleDataCell(wsForm.getCell(fCursor, c), { align: c === 3 || c === 11 ? 'left' : 'center', bg: COLOR_DELAY_BG });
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
    const isNumericPair = stdRaw !== '' && stdRaw !== '-' && actRaw !== '' && actRaw !== '-' && Number.isFinite(stdNum) && Number.isFinite(actNum);
    const bg = evalRes.isDefault100 ? COLOR_DEFAULT100_BG : COLOR_DATA_BG;

    wsForm.getCell(`B${fCursor}`).value = row.seqNo;
    wsForm.getCell(`C${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!C${sl.masterRowNum}` };
    wsForm.getCell(`D${fCursor}`).value = isNumericPair ? stdNum : stdRaw;
    wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!J${sl.masterRowNum}` };
    wsForm.getCell(`F${fCursor}`).value = isNumericPair ? actNum : actRaw;
    wsForm.getCell(`G${fCursor}`).value =
      evalRes.index === null
        ? '-'
        : { formula: `IF(OR(D${fCursor}="-",F${fCursor}="-"),"-",IF(AND(ISNUMBER(D${fCursor}),ISNUMBER(F${fCursor})),IF(F${fCursor}>=D${fCursor},1,0),IF(F${fCursor}<>"",1,0)))` };
    wsForm.getCell(`H${fCursor}`).value =
      row.evalMeta.formQualityIndex !== undefined && row.evalMeta.formQualityIndex !== null && (stdRaw === '-' || actRaw === '-')
        ? row.evalMeta.formQualityIndex
        : { formula: `IF(OR(D${fCursor}="-",F${fCursor}="-"),"-",IF(AND(ISNUMBER(D${fCursor}),ISNUMBER(F${fCursor})),IF(F${fCursor}>=D${fCursor},1,0),IF(F${fCursor}<>"",1,0)))` };
    wsForm.getCell(`K${fCursor}`).value = row.evalMeta.formQualityNote || '';

    styleDataCell(wsForm.getCell(`B${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`C${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`D${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`E${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`F${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`G${fCursor}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsForm.getCell(`H${fCursor}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsForm.getCell(`K${fCursor}`), { align: 'left', bg });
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
  writeMonthRecapMerges(wsForm, '1_Formulation_Sensory', spans1a, 'H', 'I', 'J', 'formQuality');

  // --- 1B. REPETITION OF FORMULATION ---
  fCursor += 2;
  styleCleanSectionTitleRow(
    wsForm,
    fCursor,
    2,
    11,
    '1B. REPETITION OF FORMULATION (STANDARD: MAKS 3x REPETITION)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  fCursor++;
  const hdr1b = [
    'No',
    'Nama Project (Auto Link 3B1)',
    'Standard (Maks Rep)',
    'Bulan (Auto)',
    'Achievement (Jml Rep)',
    '%-Ach',
    'Indeks',
    'Rata-Rata Bulanan',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr1b.forEach((h, i) => {
    const c = wsForm.getCell(fCursor, 2 + i);
    c.value = h;
    styleHeaderCell(c, COLOR_PRIMARY_HDR);
  });
  wsForm.getRow(fCursor).height = 24;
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
      wsForm.getCell(`B${fCursor}`).value = '-';
      wsForm.getCell(`C${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!C${sl.masterRowNum}` };
      wsForm.getCell(`D${fCursor}`).value = '-';
      wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!J${sl.masterRowNum}` };
      wsForm.getCell(`F${fCursor}`).value = '-';
      wsForm.getCell(`G${fCursor}`).value = '-';
      wsForm.getCell(`H${fCursor}`).value = 0;
      wsForm.getCell(`K${fCursor}`).value = `Tidak ada project closed di ${sl.monthLabelId}`;
      for (let c = 2; c <= 11; c++) {
        styleDataCell(wsForm.getCell(fCursor, c), { align: c === 3 || c === 11 ? 'left' : 'center', bg: COLOR_DELAY_BG });
      }
      fCursor++;
      return;
    }

    const row = sl.row!;
    const evalRes = evaluateRtlFormRepIndex(row.project, row.evalMeta);
    const hasNums =
      typeof row.evalMeta.formRepStandard === 'number' && typeof row.evalMeta.formRepActual === 'number';
    const bg = evalRes.isDefault100 ? COLOR_DEFAULT100_BG : COLOR_DATA_BG;

    wsForm.getCell(`B${fCursor}`).value = row.seqNo;
    wsForm.getCell(`C${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!C${sl.masterRowNum}` };
    wsForm.getCell(`D${fCursor}`).value = hasNums ? row.evalMeta.formRepStandard : '-';
    wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!J${sl.masterRowNum}` };
    wsForm.getCell(`F${fCursor}`).value = hasNums ? row.evalMeta.formRepActual : '-';
    wsForm.getCell(`G${fCursor}`).value = {
      formula: `IF(AND(ISNUMBER(D${fCursor}),ISNUMBER(F${fCursor})),IF(F${fCursor}<=D${fCursor},1,0),"-")`,
    };
    wsForm.getCell(`H${fCursor}`).value =
      !hasNums && (row.evalMeta.formRepIndex === 0 || row.evalMeta.formRepIndex === 1)
        ? row.evalMeta.formRepIndex
        : { formula: `IF(AND(ISNUMBER(D${fCursor}),ISNUMBER(F${fCursor})),IF(F${fCursor}<=D${fCursor},1,0),"-")` };
    wsForm.getCell(`K${fCursor}`).value = row.evalMeta.formRepNote || '';

    styleDataCell(wsForm.getCell(`B${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`C${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`D${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`E${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`F${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`G${fCursor}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsForm.getCell(`H${fCursor}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsForm.getCell(`K${fCursor}`), { align: 'left', bg });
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
  writeMonthRecapMerges(wsForm, '1_Formulation_Sensory', spans1b, 'H', 'I', 'J', 'formRep');

  // --- 1C. SENSORY ANALYSIS QUALITY (2 rows per project) ---
  fCursor += 2;
  styleCleanSectionTitleRow(
    wsForm,
    fCursor,
    2,
    12,
    '1C. SENSORY ANALYSIS QUALITY (2 PARAMETER PER PROJECT)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  fCursor++;
  const hdr1c = [
    'No',
    'Nama Project (Auto Link 3B1)',
    'Parameter Uji',
    'Standard/Target',
    'Bulan (Auto)',
    'Achievement',
    '%-Ach',
    'Indeks',
    'Rata-Rata Bulanan',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr1c.forEach((h, i) => {
    const c = wsForm.getCell(fCursor, 2 + i);
    c.value = h;
    styleHeaderCell(c, COLOR_PRIMARY_HDR);
  });
  wsForm.getRow(fCursor).height = 24;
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
      wsForm.getCell(`B${fCursor}`).value = '-';
      wsForm.getCell(`C${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!C${sl.masterRowNum}` };
      wsForm.getCell(`D${fCursor}`).value = '-';
      wsForm.getCell(`E${fCursor}`).value = '-';
      wsForm.getCell(`F${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!J${sl.masterRowNum}` };
      wsForm.getCell(`G${fCursor}`).value = '-';
      wsForm.getCell(`H${fCursor}`).value = '-';
      wsForm.getCell(`I${fCursor}`).value = 0;
      wsForm.getCell(`L${fCursor}`).value = `Tidak ada project closed di ${sl.monthLabelId}`;
      for (let c = 2; c <= 12; c++) {
        styleDataCell(wsForm.getCell(fCursor, c), { align: c === 3 || c === 4 || c === 12 ? 'left' : 'center', bg: COLOR_DELAY_BG });
      }
      fCursor++;
      return;
    }

    const row = sl.row!;
    const sqEval = evaluateRtlSensoryQualityIndices(row.project, row.evalMeta);
    const bg = sqEval.isDefault100 ? COLOR_DEFAULT100_BG : COLOR_DATA_BG;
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
      wsForm.getCell(`B${fCursor}`).value = row.seqNo;
      wsForm.getCell(`C${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!C${sl.masterRowNum}` };
      wsForm.getCell(`D${fCursor}`).value = sp.param;
      wsForm.getCell(`E${fCursor}`).value = sp.std;
      wsForm.getCell(`F${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!J${sl.masterRowNum}` };
      wsForm.getCell(`G${fCursor}`).value = sp.act;
      wsForm.getCell(`H${fCursor}`).value = {
        formula: `IF(OR(E${fCursor}="-",G${fCursor}="-"),"-",IF(LOWER(G${fCursor})=LOWER(E${fCursor}),1,0))`,
      };
      wsForm.getCell(`I${fCursor}`).value =
        (sp.std === '-' || sp.act === '-') && (sp.explicitIdx === 0 || sp.explicitIdx === 1)
          ? sp.explicitIdx
          : { formula: `IF(OR(E${fCursor}="-",G${fCursor}="-"),"-",IF(LOWER(G${fCursor})=LOWER(E${fCursor}),1,0))` };
      wsForm.getCell(`L${fCursor}`).value = row.evalMeta.sensoryQualityNote || '';

      styleDataCell(wsForm.getCell(`B${fCursor}`), { align: 'center', bg });
      styleDataCell(wsForm.getCell(`C${fCursor}`), { align: 'left', bg });
      styleDataCell(wsForm.getCell(`D${fCursor}`), { align: 'left', bg });
      styleDataCell(wsForm.getCell(`E${fCursor}`), { align: 'center', bg });
      styleDataCell(wsForm.getCell(`F${fCursor}`), { align: 'center', bg });
      styleDataCell(wsForm.getCell(`G${fCursor}`), { align: 'center', bg });
      styleDataCell(wsForm.getCell(`H${fCursor}`), { align: 'center', bg, numFmt: '0%' });
      styleDataCell(wsForm.getCell(`I${fCursor}`), { align: 'center', bg, numFmt: '0' });
      styleDataCell(wsForm.getCell(`L${fCursor}`), { align: 'left', bg });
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
  writeMonthRecapMerges(wsForm, '1_Formulation_Sensory', spans1c, 'I', 'J', 'K', 'sensoryQuality');

  // --- 1D. REPETITION OF SENSORY ANALYSIS ---
  fCursor += 2;
  styleCleanSectionTitleRow(
    wsForm,
    fCursor,
    2,
    11,
    '1D. REPETITION OF SENSORY ANALYSIS (STANDARD: MAKS 1x REPETITION)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  fCursor++;
  hdr1b.forEach((h, i) => {
    const c = wsForm.getCell(fCursor, 2 + i);
    c.value = h;
    styleHeaderCell(c, COLOR_PRIMARY_HDR);
  });
  wsForm.getRow(fCursor).height = 24;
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
      wsForm.getCell(`B${fCursor}`).value = '-';
      wsForm.getCell(`C${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!C${sl.masterRowNum}` };
      wsForm.getCell(`D${fCursor}`).value = '-';
      wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!J${sl.masterRowNum}` };
      wsForm.getCell(`F${fCursor}`).value = '-';
      wsForm.getCell(`G${fCursor}`).value = '-';
      wsForm.getCell(`H${fCursor}`).value = 0;
      wsForm.getCell(`K${fCursor}`).value = `Tidak ada project closed di ${sl.monthLabelId}`;
      for (let c = 2; c <= 11; c++) {
        styleDataCell(wsForm.getCell(fCursor, c), { align: c === 3 || c === 11 ? 'left' : 'center', bg: COLOR_DELAY_BG });
      }
      fCursor++;
      return;
    }

    const row = sl.row!;
    const evalRes = evaluateRtlSensoryRepIndex(row.project, row.evalMeta);
    const hasNums =
      typeof row.evalMeta.sensoryRepStandard === 'number' && typeof row.evalMeta.sensoryRepActual === 'number';
    const bg = evalRes.isDefault100 ? COLOR_DEFAULT100_BG : COLOR_DATA_BG;

    wsForm.getCell(`B${fCursor}`).value = row.seqNo;
    wsForm.getCell(`C${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!C${sl.masterRowNum}` };
    wsForm.getCell(`D${fCursor}`).value = hasNums ? row.evalMeta.sensoryRepStandard : '-';
    wsForm.getCell(`E${fCursor}`).value = { formula: `'3_Maintaining_RTL_Std'!J${sl.masterRowNum}` };
    wsForm.getCell(`F${fCursor}`).value = hasNums ? row.evalMeta.sensoryRepActual : '-';
    wsForm.getCell(`G${fCursor}`).value = {
      formula: `IF(AND(ISNUMBER(D${fCursor}),ISNUMBER(F${fCursor})),IF(F${fCursor}<=D${fCursor},1,0),"-")`,
    };
    wsForm.getCell(`H${fCursor}`).value =
      !hasNums && (row.evalMeta.sensoryRepIndex === 0 || row.evalMeta.sensoryRepIndex === 1)
        ? row.evalMeta.sensoryRepIndex
        : { formula: `IF(AND(ISNUMBER(D${fCursor}),ISNUMBER(F${fCursor})),IF(F${fCursor}<=D${fCursor},1,0),"-")` };
    wsForm.getCell(`K${fCursor}`).value = row.evalMeta.sensoryRepNote || '';

    styleDataCell(wsForm.getCell(`B${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`C${fCursor}`), { align: 'left', bg });
    styleDataCell(wsForm.getCell(`D${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`E${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`F${fCursor}`), { align: 'center', bg });
    styleDataCell(wsForm.getCell(`G${fCursor}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(wsForm.getCell(`H${fCursor}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsForm.getCell(`K${fCursor}`), { align: 'left', bg });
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
  writeMonthRecapMerges(wsForm, '1_Formulation_Sensory', spans1d, 'H', 'I', 'J', 'sensoryRep');

  // =========================================================================
  // SHEET 2: 2_Prod_Improv_SLA (2A COUNTIFS, 2B Kaizen, 2C SLA)
  // =========================================================================
  styleCleanSectionTitleRow(
    wsProd,
    2,
    2,
    12,
    `PARAMETER 2 — PRODUCTIVITY, IMPROVEMENT (KAIZEN) & SLA (${fullName.toUpperCase()})`,
    { fontSize: 11, rowHeight: 24 }
  );
  safeMergeCells(wsProd, 3, 2, 3, 12);
  wsProd.getCell('B3').value =
    '2A terhitung otomatis dari 3B1 (COUNTIFS); 2B & 2C langsung link ke Scorecard (RTL-Sr Staff).';
  wsProd.getCell('B3').font = { name: FONT_NAME, size: 8.5, italic: true, color: { argb: MTPP_EXCEL_THEME.textMuted } };
  wsProd.getCell('B3').alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  wsProd.getRow(3).height = 19;

  // --- 2A. PRODUCTIVITY LEVEL ---
  styleCleanSectionTitleRow(
    wsProd,
    4,
    2,
    9,
    '2A. PRODUCTIVITY LEVEL (TARGET: 1 CLOSED PROJECT / BULAN — AUTO COUNTIFS DARI 3B1)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  const hdr2a = [
    'No',
    'Bulan',
    'Standard/Target',
    'Actual Closed (Auto 3B1)',
    '%-Ach',
    'Indeks',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr2a.forEach((h, i) => {
    const c = wsProd.getCell(5, 2 + i);
    c.value = h;
    styleHeaderCell(c, COLOR_PRIMARY_HDR);
  });
  wsProd.getRow(5).height = 24;

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const r = 6 + mIdx;
    const mKey = MONTHS[mIdx];
    const kpiM = kpiByMonth[mKey];
    const isActiveMonth = mIdx < upToMonth && (kpiM.closedCount > 0 || kpiM.isZeroClosedMonth);
    const bg = kpiM.isZeroClosedMonth ? COLOR_DELAY_BG : isActiveMonth ? COLOR_DATA_BG : COLOR_EMPTY_SLOT_BG;

    wsProd.getCell(`B${r}`).value = mIdx + 1;
    wsProd.getCell(`C${r}`).value = RTL_MONTHS_ID[mIdx];
    wsProd.getCell(`D${r}`).value = 1;
    wsProd.getCell(`E${r}`).value = hasAnySlots
      ? {
          formula: `COUNTIFS('3_Maintaining_RTL_Std'!$J$${S3_3B1_DATA_START}:$J$${S3_3B1_DATA_END},C${r},'3_Maintaining_RTL_Std'!$I$${S3_3B1_DATA_START}:$I$${S3_3B1_DATA_END},"CLOSED")`,
        }
      : 0;
    wsProd.getCell(`F${r}`).value = isActiveMonth
      ? { formula: `MIN(1,E${r}/D${r})` }
      : { formula: `IF(E${r}>0,MIN(1,E${r}/D${r}),"")` };
    wsProd.getCell(`G${r}`).value = isActiveMonth
      ? { formula: `IF(E${r}>=D${r},1,0)` }
      : { formula: `IF(E${r}>0,IF(E${r}>=D${r},1,0),"")` };
    wsProd.getCell(`H${r}`).value = { formula: `IF(G${r}="","",AVERAGE($G$6:G${r}))` };
    wsProd.getCell(`I${r}`).value = kpiM.isZeroClosedMonth
      ? `0 Closed Project di ${RTL_MONTHS_ID[mIdx]} (Indeks 0 sesuai fakta Timeline)`
      : kpiM.closedCount > 0
      ? 'Tercapai (Synced Timeline)'
      : 'Slot Input';

    styleDataCell(wsProd.getCell(`B${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`C${r}`), { align: 'left', bg });
    styleDataCell(wsProd.getCell(`D${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`E${r}`), { align: 'center', bg, bold: true });
    styleDataCell(wsProd.getCell(`F${r}`), { align: 'center', bg, numFmt: '0.0%' });
    styleDataCell(wsProd.getCell(`G${r}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsProd.getCell(`H${r}`), { align: 'center', bg: isActiveMonth ? COLOR_RECAP_BG : COLOR_EMPTY_SLOT_BG, bold: true, numFmt: '0.0%' });
    styleDataCell(wsProd.getCell(`I${r}`), { align: 'left', bg });

    scorecardLinks.productivity[mIdx] = `'2_Prod_Improv_SLA'!H${r}`;
  }

  // --- 2B. IMPROVEMENT LEVEL (KAIZEN) ---
  styleCleanSectionTitleRow(
    wsProd,
    20,
    2,
    10,
    '2B. IMPROVEMENT LEVEL / KAIZEN (TARGET: 1 IDE / BULAN)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  const hdr2b = [
    'No',
    'Bulan',
    'Deskripsi Improvement / Kaizen',
    'Standard',
    'Actual',
    '%-Ach',
    'Indeks',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr2b.forEach((h, i) => {
    const c = wsProd.getCell(21, 2 + i);
    c.value = h;
    styleHeaderCell(c, COLOR_PRIMARY_HDR);
  });
  wsProd.getRow(21).height = 24;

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
    const bg = actualVal === '' ? COLOR_EMPTY_SLOT_BG : actualVal === 0 ? COLOR_DELAY_BG : COLOR_DATA_BG;

    wsProd.getCell(`B${r}`).value = mIdx + 1;
    wsProd.getCell(`C${r}`).value = RTL_MONTHS_ID[mIdx];
    wsProd.getCell(`D${r}`).value = desc;
    wsProd.getCell(`E${r}`).value = 1;
    wsProd.getCell(`F${r}`).value = actualVal;
    wsProd.getCell(`G${r}`).value = { formula: `IF(F${r}="","",MIN(1,F${r}/E${r}))` };
    wsProd.getCell(`H${r}`).value = { formula: `IF(F${r}="","",IF(F${r}>=E${r},1,0))` };
    wsProd.getCell(`I${r}`).value = { formula: `IF(H${r}="","",AVERAGE($H$22:H${r}))` };
    wsProd.getCell(`J${r}`).value =
      rtlSup?.kaizenNote || (actualVal === '' ? 'Slot Input Sem 2 (Kosongkan jika belum ada data)' : 'Evidence Terlampir');

    styleDataCell(wsProd.getCell(`B${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`C${r}`), { align: 'left', bg });
    styleDataCell(wsProd.getCell(`D${r}`), { align: 'left', bg });
    styleDataCell(wsProd.getCell(`E${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`F${r}`), { align: 'center', bg });
    styleDataCell(wsProd.getCell(`G${r}`), { align: 'center', bg, numFmt: '0.0%' });
    styleDataCell(wsProd.getCell(`H${r}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(wsProd.getCell(`I${r}`), { align: 'center', bg: actualVal === '' ? COLOR_EMPTY_SLOT_BG : COLOR_RECAP_BG, bold: true, numFmt: '0.0%' });
    styleDataCell(wsProd.getCell(`J${r}`), { align: 'left', bg });

    scorecardLinks.improvement[mIdx] = `'2_Prod_Improv_SLA'!I${r}`;
  }

  // --- 2C. SLA ---
  styleCleanSectionTitleRow(wsProd, 36, 2, 12, '2C. SLA', {
    fontSize: 9.5,
    rowHeight: 21,
    fillArgb: COLOR_RECAP_BG,
  });
  const hdr2c = [
    'No',
    'Bulan',
    'Tanggal',
    'PIC',
    'Aktivitas SLA',
    'Standard',
    'Actual',
    'Indeks',
    'Rata-Rata Bulanan',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr2c.forEach((h, i) => {
    const c = wsProd.getCell(37, 2 + i);
    c.value = h;
    styleHeaderCell(c, COLOR_PRIMARY_HDR);
  });
  wsProd.getRow(37).height = 24;

  let r2c = 38;
  let slaSeq = 1;
  const slaMonthlyCellRefs: string[] = [];

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mSup = getMonthSupportData(manualKPIs, cleanPic, year, MONTHS[mIdx]);
    const rtlSup = mSup?.rtlStaff;
    const acts = rtlSup?.slaActivities || [];
    const legacy = (mSup?.slaEntries || []).filter((s) => s.desc.trim().length > 0);
    const startR = r2c;

    if (acts.length > 0) {
      acts.forEach((act) => {
        const hasNums = act.standard !== null && act.actual !== null;
        const bg = hasNums ? COLOR_DATA_BG : COLOR_EMPTY_SLOT_BG;
        wsProd.getCell(`B${r2c}`).value = hasNums ? slaSeq++ : '-';
        wsProd.getCell(`C${r2c}`).value = RTL_MONTHS_ID[mIdx];
        wsProd.getCell(`D${r2c}`).value = act.date ? isoToExcelDate(act.date) : '';
        wsProd.getCell(`E${r2c}`).value = act.pic || fullName.split(' ')[0];
        wsProd.getCell(`F${r2c}`).value = act.activity;
        wsProd.getCell(`G${r2c}`).value = act.standard !== null ? act.standard : '-';
        wsProd.getCell(`H${r2c}`).value = act.actual !== null ? act.actual : '';
        wsProd.getCell(`I${r2c}`).value = {
          formula: `IF(AND(ISNUMBER(G${r2c}),ISNUMBER(H${r2c})),IF(H${r2c}>=G${r2c},1,0),"-")`,
        };
        wsProd.getCell(`L${r2c}`).value = act.note || '';

        styleDataCell(wsProd.getCell(`B${r2c}`), { align: 'center', bg });
        styleDataCell(wsProd.getCell(`C${r2c}`), { align: 'left', bg });
        styleDataCell(wsProd.getCell(`D${r2c}`), { align: 'center', bg, numFmt: act.date ? 'dd-mmm-yy' : undefined });
        styleDataCell(wsProd.getCell(`E${r2c}`), { align: 'center', bg });
        styleDataCell(wsProd.getCell(`F${r2c}`), { align: 'left', bg });
        styleDataCell(wsProd.getCell(`G${r2c}`), { align: 'center', bg });
        styleDataCell(wsProd.getCell(`H${r2c}`), { align: 'center', bg });
        styleDataCell(wsProd.getCell(`I${r2c}`), { align: 'center', bg, numFmt: '0' });
        styleDataCell(wsProd.getCell(`L${r2c}`), { align: 'left', bg });
        r2c++;
      });
    } else if (legacy.length > 0) {
      legacy.forEach((s) => {
        wsProd.getCell(`B${r2c}`).value = slaSeq++;
        wsProd.getCell(`C${r2c}`).value = RTL_MONTHS_ID[mIdx];
        wsProd.getCell(`D${r2c}`).value = '';
        wsProd.getCell(`E${r2c}`).value = fullName.split(' ')[0];
        wsProd.getCell(`F${r2c}`).value = s.desc;
        wsProd.getCell(`G${r2c}`).value = 1;
        wsProd.getCell(`H${r2c}`).value = 1;
        wsProd.getCell(`I${r2c}`).value = {
          formula: `IF(AND(ISNUMBER(G${r2c}),ISNUMBER(H${r2c})),IF(H${r2c}>=G${r2c},1,0),"-")`,
        };
        wsProd.getCell(`L${r2c}`).value = '';
        for (let c = 2; c <= 12; c++) {
          if (c === 10 || c === 11) continue;
          styleDataCell(wsProd.getCell(r2c, c), { align: c === 3 || c === 6 || c === 12 ? 'left' : 'center' });
        }
        r2c++;
      });
    } else {
      const isCarry = Boolean(rtlSup?.slaNoRequestCarryForward);
      const bg = isCarry ? COLOR_DATA_BG : COLOR_EMPTY_SLOT_BG;
      wsProd.getCell(`B${r2c}`).value = '-';
      wsProd.getCell(`C${r2c}`).value = RTL_MONTHS_ID[mIdx];
      wsProd.getCell(`D${r2c}`).value = '';
      wsProd.getCell(`E${r2c}`).value = fullName.split(' ')[0];
      wsProd.getCell(`F${r2c}`).value = isCarry ? '- (Tidak ada permintaan SLA bulan ini)' : '';
      wsProd.getCell(`G${r2c}`).value = isCarry ? '-' : 1;
      wsProd.getCell(`H${r2c}`).value = isCarry ? '-' : '';
      wsProd.getCell(`I${r2c}`).value = {
        formula: `IF(AND(ISNUMBER(G${r2c}),ISNUMBER(H${r2c})),IF(H${r2c}>=G${r2c},1,0),"-")`,
      };
      wsProd.getCell(`L${r2c}`).value = isCarry
        ? 'Kumulatif diteruskan'
        : `Slot Input SLA ${RTL_MONTHS_ID[mIdx]} (Belum ada data tambahan)`;
      for (let c = 2; c <= 12; c++) {
        if (c === 10 || c === 11) continue;
        styleDataCell(wsProd.getCell(r2c, c), { align: c === 3 || c === 6 || c === 12 ? 'left' : 'center', bg });
      }
      r2c++;
    }

    const endR = r2c - 1;
    const jAddr = `J${startR}`;
    const kAddr = `K${startR}`;
    const isCarry = Boolean(rtlSup?.slaNoRequestCarryForward);
    const hasRowsWithValues = acts.some((a) => a.actual !== null) || legacy.length > 0;

    wsProd.getCell(jAddr).value = { formula: `IFERROR(AVERAGE(I${startR}:I${endR}),"")` };
    styleDataCell(wsProd.getCell(jAddr), {
      align: 'center',
      bg: hasRowsWithValues ? COLOR_RECAP_BG : COLOR_EMPTY_SLOT_BG,
      bold: true,
      numFmt: '0.0%',
    });

    slaMonthlyCellRefs.push(jAddr);
    wsProd.getCell(kAddr).value =
      hasRowsWithValues || isCarry
        ? { formula: `IFERROR(AVERAGE(${slaMonthlyCellRefs.join(',')}),"")` }
        : { formula: `IF(${jAddr}="","",IFERROR(AVERAGE(${slaMonthlyCellRefs.join(',')}),""))` };
    styleDataCell(wsProd.getCell(kAddr), {
      align: 'center',
      bg: hasRowsWithValues || isCarry ? COLOR_RECAP_BG : COLOR_EMPTY_SLOT_BG,
      bold: true,
      numFmt: '0.0%',
    });

    if (endR > startR) {
      wsProd.mergeCells(`J${startR}:J${endR}`);
      wsProd.mergeCells(`K${startR}:K${endR}`);
    }
    scorecardLinks.sla[mIdx] = `'2_Prod_Improv_SLA'!${kAddr}`;
  }

  // =========================================================================
  // SHEET 0: RTL-Sr Staff (SCORECARD — 12 bulan melebar ke kanan, gaya bersih MTPP)
  // =========================================================================
  styleCleanSectionTitleRow(wsScore, 2, 2, 10, 'PT. EKA BOGAINTI', {
    fontSize: 11,
    rowHeight: 21,
    horizontal: 'left',
  });
  styleCleanSectionTitleRow(
    wsScore,
    3,
    2,
    44,
    `INDIVIDUAL PERFORMANCE PLAN (IPP) — ACHIEVEMENT PERFORMANCE ${year}`,
    { fontSize: 13, rowHeight: 26, horizontal: 'center' }
  );
  safeMergeCells(wsScore, 4, 2, 4, 44);
  wsScore.getCell('B4').value = `Synced dengan Timeline SLA RTL & IPP Section Head (Kumulatif Jan–Des | Opsi A | Direct Link)`;
  wsScore.getCell('B4').font = { name: FONT_NAME, size: 8.5, italic: true, color: { argb: MTPP_EXCEL_THEME.textMuted } };
  wsScore.getCell('B4').alignment = { vertical: 'middle', horizontal: 'center' };
  wsScore.getRow(4).height = 18;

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
    wsScore.getRow(r).height = 19;
  }

  // Scorecard Headers (rows 9–10)
  const baseHeaders = ['No', 'Category', 'Weighing', 'No', 'Performance Parameter', 'Weighing', 'Target'];
  baseHeaders.forEach((h, i) => {
    const col = 2 + i;
    const cell = wsScore.getCell(9, col);
    cell.value = h;
    styleHeaderCell(cell, COLOR_PRIMARY_HDR);
    styleHeaderCell(wsScore.getCell(10, col), COLOR_PRIMARY_HDR);
    wsScore.mergeCells(9, col, 10, col);
  });

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const startCol = 9 + mIdx * 3;
    const hdrBg = mIdx >= 6 ? COLOR_SECONDARY_HDR : COLOR_PRIMARY_HDR;
    wsScore.mergeCells(9, startCol, 9, startCol + 2);
    const mHdr = wsScore.getCell(9, startCol);
    mHdr.value = RTL_MONTHS_ID[mIdx];
    styleHeaderCell(mHdr, hdrBg);
    styleHeaderCell(wsScore.getCell(9, startCol + 1), hdrBg);
    styleHeaderCell(wsScore.getCell(9, startCol + 2), hdrBg);

    ['Actual', '% Ach', 'Value'].forEach((sub, j) => {
      const sc = wsScore.getCell(10, startCol + j);
      sc.value = sub;
      styleHeaderCell(sc, hdrBg);
    });
  }
  wsScore.getRow(9).height = 20;
  wsScore.getRow(10).height = 18;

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
          : COLOR_DATA_BG;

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
      const bg = hasVal ? COLOR_DATA_BG : COLOR_EMPTY_SLOT_BG;

      wsScore.getCell(r, cAct).value = hasVal ? scoreVal / 100 : '';
      wsScore.getCell(r, cAch).value = { formula: `IF(${actL}${r}="","",MIN(1,${actL}${r}/$H${r}))` };
      wsScore.getCell(r, cVal).value = { formula: `IF(${achL}${r}="","",${achL}${r}*$G${r}*$D$28*100)` };

      styleDataCell(wsScore.getCell(r, cAct), { align: 'center', bg, numFmt: '0.0%' });
      styleDataCell(wsScore.getCell(r, cAch), { align: 'center', bg, numFmt: '0.0%' });
      styleDataCell(wsScore.getCell(r, cVal), { align: 'center', bg, numFmt: '0.00', bold: true });
    }
  });

  // Total Row 33
  wsScore.mergeCells('B33:H33');
  wsScore.getCell('B33').value = 'TOTAL SCORE (Goals 80% + Behavior 20%)';
  for (let c = 2; c <= 8; c++) styleHeaderCell(wsScore.getCell(33, c), COLOR_TOTAL_BG, CLEAN_TOTAL_BORDER);
  wsScore.getCell('B33').alignment = { vertical: 'middle', horizontal: 'left' };
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const cAct = 9 + mIdx * 3;
    const cVal = cAct + 2;
    const valL = colLetter(cVal);
    wsScore.mergeCells(33, cAct, 33, cVal);
    const tCell = wsScore.getCell(33, cAct);
    tCell.value = { formula: `SUM(${valL}13:${valL}32)` };
    styleHeaderCell(tCell, COLOR_TOTAL_BG, CLEAN_TOTAL_BORDER);
    tCell.numFmt = '0.00';
    styleHeaderCell(wsScore.getCell(33, cAct + 1), COLOR_TOTAL_BG, CLEAN_TOTAL_BORDER);
    styleHeaderCell(wsScore.getCell(33, cVal), COLOR_TOTAL_BG, CLEAN_TOTAL_BORDER);
  }
  wsScore.getRow(33).height = 24;

  // Legend & Approval Block (rows 36–46)
  styleCleanSectionTitleRow(wsScore, 36, 2, 13, 'LEGENDA WARNA', {
    fontSize: FONT_SIZE,
    rowHeight: 19,
  });
  const legends = [
    { row: 37, bg: COLOR_DEFAULT100_BG, text: 'Krem Lembut — Nilai Default 100% (Sem 2) — Mohon verifikasi aktual' },
    { row: 38, bg: COLOR_EMPTY_SLOT_BG, text: 'Abu-Putih Lembut — Slot Input Kosong (Belum ada data Sem 2 / Behavior Review)' },
    { row: 39, bg: COLOR_DELAY_BG, text: 'Merah Muda Pastel — Pencapaian <85% / Delay Internal PR / 0 Closed Project Juli' },
  ];
  legends.forEach((lg) => {
    styleDataCell(wsScore.getCell(`B${lg.row}`), { bg: lg.bg, align: 'center' });
    wsScore.mergeCells(`C${lg.row}:M${lg.row}`);
    wsScore.getCell(`C${lg.row}`).value = lg.text;
    wsScore.getCell(`C${lg.row}`).font = { name: FONT_NAME, size: 8.5, color: { argb: MTPP_EXCEL_THEME.textMuted } };
    wsScore.getCell(`C${lg.row}`).alignment = { vertical: 'middle', horizontal: 'left' };
    wsScore.getRow(lg.row).height = 18;
  });

  // 3-party approval block (merged & centered cleanly)
  const sigRow = 41;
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
    rCell.font = { name: FONT_NAME, size: 8.5, color: { argb: MTPP_EXCEL_THEME.textMuted } };
    rCell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  wsScore.getRow(sigRow).height = 19;
  wsScore.getRow(sigRow + 4).height = 19;
  wsScore.getRow(sigRow + 5).height = 18;

  // Exact Column Widths per Gerry's specification
  const scoreWidths: Record<number, number> = {
    1: 2.5,
    2: 5.0,
    3: 14.0,
    4: 10.0,
    5: 5.0,
    6: 36.0,
    7: 11.0,
    8: 9.0,
  };
  for (let m = 0; m < 12; m++) {
    scoreWidths[9 + m * 3] = 8.5;
    scoreWidths[10 + m * 3] = 8.0;
    scoreWidths[11 + m * 3] = 7.5;
  }
  Object.entries(scoreWidths).forEach(([c, w]) => {
    wsScore.getColumn(Number(c)).width = w;
  });

  const formWidths = [2.5, 7.0, 46.0, 22.0, 16.0, 20.0, 13.0, 12.0, 15.0, 16.0, 36.0, 34.0];
  formWidths.forEach((w, i) => {
    wsForm.getColumn(i + 1).width = w;
  });

  const prodWidths = [2.5, 7.0, 13.0, 44.0, 16.0, 42.0, 11.0, 11.0, 13.0, 15.0, 16.0, 34.0];
  prodWidths.forEach((w, i) => {
    wsProd.getColumn(i + 1).width = w;
  });

  const stdWidths = [2.5, 7.0, 46.0, 28.0, 14.0, 15.0, 15.0, 14.0, 11.0, 15.0, 16.0, 13.0, 15.0, 16.0, 40.0];
  stdWidths.forEach((w, i) => {
    wsStd.getColumn(i + 1).width = w;
  });

  [wsScore, wsForm, wsProd, wsStd].forEach((sheet) => {
    sheet.pageSetup = {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    };
  });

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
