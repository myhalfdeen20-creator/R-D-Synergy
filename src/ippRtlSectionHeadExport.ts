import ExcelJS from 'exceljs';
import { EmployeeSupportData, Project, RtlDisciplinaryEntry, UserAccount } from './types';
import { MONTHS, getMonthSupportData } from './utils';
import {
  RTL_MONTHS_ID,
  RTL_REPORT_DOC_TYPES,
  RTL_SOP_STAGES,
  evaluateRtlFormQualityIndex,
  getNormalizedRtlReportDocs,
  getNormalizedRtlSopStages,
} from './rtlStaffKpi';
import {
  RTL_SH_ALIGNMENT_DEFAULT_INDICATORS,
  RTL_SH_INDICATOR_SPECS,
  RtlSectionHeadProjectRow,
  buildRtlSectionHeadMonthlyKPI,
  selectRtlSectionHeadProjects,
} from './rtlSectionHeadKpi';
import { sanitizeWorkbookForExport } from './utils/excelSanitize';

import {
  CLEAN_THIN_BORDER,
  CLEAN_TOTAL_BORDER,
  MTPP_EXCEL_THEME,
  SH_DETAIL_HEADER_YELLOW_BG,
  getShMonthPastelArgb,
  safeMergeCells,
  styleCleanSectionTitleRow,
} from './ippExcelTheme';

export interface RtlSectionHeadExportOptions {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  shUser: UserAccount;
  year: string;
  upToMonth?: number;
  teamUsers?: UserAccount[];
  managerName?: string;
  includeOnGoingSlots?: boolean;
}

const FONT_NAME = MTPP_EXCEL_THEME.fontName;
const FONT_SIZE = 9;
const COLOR_PRIMARY_HDR = MTPP_EXCEL_THEME.headerBg;
const COLOR_SECONDARY_HDR = MTPP_EXCEL_THEME.headerBg;
const COLOR_DETAIL_HDR = SH_DETAIL_HEADER_YELLOW_BG;
const COLOR_TITLE_TEXT = MTPP_EXCEL_THEME.textTitle;
const COLOR_DATA_BG = MTPP_EXCEL_THEME.dataWhite;
const COLOR_RECAP_BG = MTPP_EXCEL_THEME.sectionStripBg;
const COLOR_TOTAL_BG = MTPP_EXCEL_THEME.totalBg;
const COLOR_DEFAULT100_BG = MTPP_EXCEL_THEME.default100Bg;
const COLOR_EMPTY_SLOT_BG = MTPP_EXCEL_THEME.emptySlotBg;
const COLOR_ONGOING_BG = MTPP_EXCEL_THEME.ongoingBg;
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

const AU_COL = 47; // Column AU

/**
 * Builds the official 1-sheet Section Head RTL IPP 2026 Excel workbook (Rifky Dwi Ananda specification):
 * - Single worksheet `Section Head RTL`
 * - Left side `B..AR`: Scorecard (12 Goals 80% + 5 Behavior 20%, continuous Jan–Des, no July reset)
 * - Right side `AU..BH`: 12 dynamic calculation tables with 1A Master Table + green On-Going dynamic slots
 * - 100% live Excel formulas: filling `Tgl Closed Aktual` in Column BA on any green On-Going row
 *   automatically recalculates 1A, 1B, 1C, 2B, 3A, 3B, and the Scorecard.
 */
export async function buildRtlSectionHeadIPPWorkbook(
  options: RtlSectionHeadExportOptions
): Promise<{ workbook: ExcelJS.Workbook; filename: string }> {
  const {
    projects,
    manualKPIs,
    shUser,
    year,
    upToMonth = 12,
    teamUsers = [],
  } = options;

  const shPic = shUser.picKey.trim().toUpperCase();
  const fullName = shUser.fullName || 'Rifky Dwi Ananda';
  const nik = shUser.nik || (shPic === 'RIFKY' ? '2221091' : '');
  const managerUser = teamUsers.find((u) => u.role === 'Manager R&D' && u.status !== 'inactive');
  const managerName = options.managerName || managerUser?.fullName || 'Dyah Tantri Fridahni';

  const { closedRows, onGoingRows } = selectRtlSectionHeadProjects(projects, year, upToMonth, {
    includeOnGoingSlots: true,
    manualKPIs,
    shPicKey: shPic,
  });
  const allMasterRows: RtlSectionHeadProjectRow[] = [...closedRows, ...onGoingRows];
  const kpiByMonth = buildRtlSectionHeadMonthlyKPI(
    projects,
    shUser,
    manualKPIs,
    year,
    teamUsers,
    MONTHS
  );

  const wb = new ExcelJS.Workbook();
  wb.creator = 'R&D Synergy 2.0';
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const ws = wb.addWorksheet('Section Head RTL', {
    properties: { tabColor: { argb: COLOR_PRIMARY_HDR } },
    views: [{ zoomScale: 75, showGridLines: true }],
  });

  const scorecardLinks: Record<string, (string | null)[]> = {
    timelineAccuracy: Array(12).fill(null),
    projectCost: Array(12).fill(null),
    acceptanceLevel: Array(12).fill(null),
    disciplinary: Array(12).fill(null),
    productivity: Array(12).fill(null),
    improvement: Array(12).fill(null),
    sla: Array(12).fill(null),
    sistemCompliance: Array(12).fill(null),
    reportAccuracy: Array(12).fill(null),
    documentation: Array(12).fill(null),
    culinaryInnovation: Array(12).fill(null),
    alignment: Array(12).fill(null),
  };

  // Helper to apply vertical month merges on right-side tables (including On-Going rows in Dec span!)
  const writeMonthRecapMerges = (
    monthSpans: { monthIndex: number; startRow: number; endRow: number; isBlank?: boolean }[],
    idxCol: string,
    monthlyCol: string,
    cumCol: string,
    indicatorKey: string
  ) => {
    const priorMonthlyCells: string[] = [];
    monthSpans.forEach((span) => {
      const { monthIndex, startRow, endRow, isBlank } = span;
      const mAddr = `${monthlyCol}${startRow}`;
      const cAddr = `${cumCol}${startRow}`;
      const mCell = ws.getCell(mAddr);
      mCell.value = { formula: `IFERROR(AVERAGE(${idxCol}${startRow}:${idxCol}${endRow}),"")` };
      styleDataCell(mCell, {
        align: 'center',
        bg: COLOR_DATA_BG,
        bold: true,
        numFmt: '0.0%',
      });

      priorMonthlyCells.push(mAddr);
      const cCell = ws.getCell(cAddr);
      cCell.value = { formula: `IF(${mAddr}="","",AVERAGE(${priorMonthlyCells.join(',')}))` };
      styleDataCell(cCell, {
        align: 'center',
        bg: COLOR_DATA_BG,
        bold: true,
        numFmt: '0.0%',
      });

      if (endRow > startRow) {
        ws.mergeCells(`${monthlyCol}${startRow}:${monthlyCol}${endRow}`);
        ws.mergeCells(`${cumCol}${startRow}:${cumCol}${endRow}`);
      }
      scorecardLinks[indicatorKey][monthIndex] = cAddr;
    });
  };

  // =========================================================================
  // RIGHT SIDE CALCULATION TABLES (AU..BH) — DYNAMIC CURSOR
  // =========================================================================
  let cursor = 7;

  // --- 1A. TIMELINE ACCURACY (MASTER TABLE: Closed + Green On-Going Dynamic Slots) ---
  styleCleanSectionTitleRow(
    ws,
    cursor,
    AU_COL,
    AU_COL + 13,
    '1A. TIMELINE ACCURACY (SUMBER DATA PROJECT — ISI TGL CLOSED DI KOLOM BA UNTUK SLOT ON-GOING DES)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  cursor++;

  const hdr1a = [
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
  hdr1a.forEach((h, i) => {
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  const T1A_START = cursor;
  const masterRowByIndex: number[] = [];
  const spans1a: { monthIndex: number; startRow: number; endRow: number }[] = [];
  let curM1a = -1;
  let curS1a = cursor;

  allMasterRows.forEach((row, idx) => {
    const r = cursor;
    masterRowByIndex[idx] = r;
    // Assign On-Going slots to December span (monthIndex 11) so filling BA recalculates December!
    const effectiveMonthIdx = row.isOnGoingSlot ? 11 : (row.monthIndex ?? 11);
    if (effectiveMonthIdx !== curM1a) {
      if (curM1a !== -1) {
        spans1a.push({ monthIndex: curM1a, startRow: curS1a, endRow: r - 1 });
      }
      curM1a = effectiveMonthIdx;
      curS1a = r;
    }

    const bg = row.isOnGoingSlot
      ? COLOR_ONGOING_BG
      : getShMonthPastelArgb(effectiveMonthIdx + 1);
    const delayColor = !row.isOnGoingSlot && row.timelineIndex === 0 ? MTPP_EXCEL_THEME.textRed : undefined;

    ws.getCell(`AU${r}`).value = row.seqNo;
    ws.getCell(`AV${r}`).value = row.project.namaProject;
    ws.getCell(`AW${r}`).value = row.project.pic || 'Rifky';
    ws.getCell(`AX${r}`).value = isoToExcelDate(row.targetAwal);
    ws.getCell(`AY${r}`).value = row.targetPerubahan ? isoToExcelDate(row.targetPerubahan) : '';
    ws.getCell(`AZ${r}`).value = { formula: `IF(AY${r}<>"",AY${r},AX${r})` };
    ws.getCell(`BA${r}`).value = row.isOnGoingSlot ? '' : isoToExcelDate(row.actualClosedDate);
    ws.getCell(`BB${r}`).value = { formula: `IF(BA${r}<>"","CLOSED","ON GOING")` };
    ws.getCell(`BC${r}`).value = {
      formula: `IF(BA${r}="","",CHOOSE(MONTH(BA${r}),"Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"))`,
    };
    ws.getCell(`BD${r}`).value = {
      formula: `IF(BB${r}<>"CLOSED","",IF(OR(BA${r}<=AZ${r},ISNUMBER(SEARCH("[EKSTERNAL]",BH${r}))),1,0))`,
    };
    ws.getCell(`BE${r}`).value = {
      formula: `IF(BB${r}<>"CLOSED","",IF(OR(BA${r}<=AZ${r},ISNUMBER(SEARCH("[EKSTERNAL]",BH${r}))),1,0))`,
    };
    ws.getCell(`BH${r}`).value = row.timelineNote;

    styleDataCell(ws.getCell(`AU${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AV${r}`), { align: 'left', bg });
    styleDataCell(ws.getCell(`AW${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AX${r}`), { align: 'center', bg, numFmt: 'dd-mmm-yy' });
    styleDataCell(ws.getCell(`AY${r}`), { align: 'center', bg, numFmt: 'dd-mmm-yy' });
    styleDataCell(ws.getCell(`AZ${r}`), { align: 'center', bg, numFmt: 'dd-mmm-yy' });
    styleDataCell(ws.getCell(`BA${r}`), { align: 'center', bg, numFmt: 'dd-mmm-yy', color: delayColor });
    styleDataCell(ws.getCell(`BB${r}`), { align: 'center', bg, bold: true });
    styleDataCell(ws.getCell(`BC${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`BD${r}`), { align: 'center', bg, numFmt: '0%', color: delayColor });
    styleDataCell(ws.getCell(`BE${r}`), { align: 'center', bg, numFmt: '0', bold: true, color: delayColor });
    styleDataCell(ws.getCell(`BH${r}`), { align: 'left', bg: COLOR_DATA_BG });
    cursor++;
  });

  if (curM1a !== -1) {
    spans1a.push({ monthIndex: curM1a, startRow: curS1a, endRow: cursor - 1 });
  }
  const T1A_END = Math.max(T1A_START, cursor - 1);
  writeMonthRecapMerges(spans1a, 'BE', 'BF', 'BG', 'timelineAccuracy');

  // --- 1B. RTL DEV PROJECT COST ---
  cursor += 2;
  styleCleanSectionTitleRow(
    ws,
    cursor,
    AU_COL,
    AU_COL + 10,
    '1B. RTL DEV PROJECT COST (OVER-BUDGET [OVER APPROVED] = INDEKS 1; BUDGET 0 = N/A; SEM 2 SLOT INPUT KOSONG)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  cursor++;
  const hdr1b = [
    'No',
    'Nama Project (Auto 1A)',
    'PIC',
    'Budget / Target (Rp)',
    'Bulan (Auto)',
    'Actual Biaya (Rp)',
    '%-Ach',
    'Indeks',
    'Rata-Rata Bulanan',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr1b.forEach((h, i) => {
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  const spans1b: { monthIndex: number; startRow: number; endRow: number; isBlank?: boolean }[] = [];
  let curM1b = -1;
  let curS1b = cursor;

  allMasterRows.forEach((row, idx) => {
    const r = cursor;
    const mRow = masterRowByIndex[idx];
    const effM = row.isOnGoingSlot ? 11 : (row.monthIndex ?? 11);
    const mSup = getMonthSupportData(manualKPIs, shPic, year, MONTHS[effM]);
    const isBlankSem2 = Boolean(mSup?.rtlSectionHead?.projectCostBlankSlot) || (effM >= 6 && row.costBudgetRp === null);

    if (effM !== curM1b) {
      if (curM1b !== -1) {
        const prevSup = getMonthSupportData(manualKPIs, shPic, year, MONTHS[curM1b]);
        spans1b.push({
          monthIndex: curM1b,
          startRow: curS1b,
          endRow: r - 1,
          isBlank: Boolean(prevSup?.rtlSectionHead?.projectCostBlankSlot) || kpiByMonth[MONTHS[curM1b]].projectCost.actualPct === null,
        });
      }
      curM1b = effM;
      curS1b = r;
    }

    const bg = row.isOnGoingSlot
      ? COLOR_ONGOING_BG
      : getShMonthPastelArgb(effM + 1);
    const failColor = !row.isOnGoingSlot && !isBlankSem2 && row.costIndex === 0 ? MTPP_EXCEL_THEME.textRed : undefined;

    ws.getCell(`AU${r}`).value = row.seqNo;
    ws.getCell(`AV${r}`).value = { formula: `AV${mRow}` };
    ws.getCell(`AW${r}`).value = { formula: `AW${mRow}` };
    ws.getCell(`AX${r}`).value = row.isOnGoingSlot || isBlankSem2 ? '' : row.costBudgetRp ?? 0;
    ws.getCell(`AY${r}`).value = { formula: `BC${mRow}` };
    ws.getCell(`AZ${r}`).value = row.isOnGoingSlot || isBlankSem2 ? '' : row.costActualRp ?? 0;
    ws.getCell(`BA${r}`).value = {
      formula: `IF(OR(AY${r}="",AX${r}="",AX${r}=0,AZ${r}=""),"-",AZ${r}/AX${r})`,
    };
    ws.getCell(`BB${r}`).value = {
      formula: `IF(OR(AY${r}="",AX${r}="",AX${r}=0,AZ${r}=""),"-",IF(OR(AZ${r}<=AX${r},ISNUMBER(SEARCH("[OVER APPROVED]",BE${r}))),1,0))`,
    };
    ws.getCell(`BE${r}`).value =
      row.costNote || (row.isOnGoingSlot ? 'Slot Dinamis On-Going Des' : isBlankSem2 ? 'Slot Input Biaya Sem 2' : '');

    styleDataCell(ws.getCell(`AU${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AV${r}`), { align: 'left', bg });
    styleDataCell(ws.getCell(`AW${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AX${r}`), { align: 'right', bg, numFmt: '#,##0' });
    styleDataCell(ws.getCell(`AY${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AZ${r}`), { align: 'right', bg, numFmt: '#,##0', color: failColor });
    styleDataCell(ws.getCell(`BA${r}`), { align: 'center', bg, numFmt: '0.0%', color: failColor });
    styleDataCell(ws.getCell(`BB${r}`), { align: 'center', bg, numFmt: '0', color: failColor });
    styleDataCell(ws.getCell(`BE${r}`), { align: 'left', bg: COLOR_DATA_BG });
    cursor++;
  });
  if (curM1b !== -1) {
    spans1b.push({
      monthIndex: curM1b,
      startRow: curS1b,
      endRow: cursor - 1,
      isBlank: kpiByMonth[MONTHS[curM1b]].projectCost.actualPct === null,
    });
  }
  writeMonthRecapMerges(spans1b, 'BB', 'BC', 'BD', 'projectCost');

  // --- 1C. ACCEPTANCE LEVEL ---
  cursor += 2;
  styleCleanSectionTitleRow(ws, cursor, AU_COL, AU_COL + 10, '1C. ACCEPTANCE LEVEL (AUTO LINK 1A)', {
    fontSize: 9.5,
    rowHeight: 21,
    fillArgb: COLOR_RECAP_BG,
  });
  cursor++;
  const hdr1c = [
    'No',
    'Nama Project (Auto 1A)',
    'PIC',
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
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  const spans1c: { monthIndex: number; startRow: number; endRow: number }[] = [];
  let curM1c = -1;
  let curS1c = cursor;

  allMasterRows.forEach((row, idx) => {
    const r = cursor;
    const mRow = masterRowByIndex[idx];
    const effM = row.isOnGoingSlot ? 11 : (row.monthIndex ?? 11);
    if (effM !== curM1c) {
      if (curM1c !== -1) spans1c.push({ monthIndex: curM1c, startRow: curS1c, endRow: r - 1 });
      curM1c = effM;
      curS1c = r;
    }

    const evalRes = evaluateRtlFormQualityIndex(row.project, row.evalMeta);
    const stdRaw = row.evalMeta.formQualityStandard ?? (evalRes.index === null ? '-' : 'Tersedia Hasil Analisa');
    const actRaw = row.isOnGoingSlot
      ? ''
      : row.evalMeta.formQualityActual ?? (evalRes.index === null ? '-' : 'Tersedia Hasil Analisa');
    const stdNum = Number(stdRaw);
    const actNum = Number(actRaw);
    const isNumPair = !row.isOnGoingSlot && stdRaw !== '' && stdRaw !== '-' && actRaw !== '' && actRaw !== '-' && Number.isFinite(stdNum) && Number.isFinite(actNum);
    const bg = row.isOnGoingSlot
      ? COLOR_ONGOING_BG
      : getShMonthPastelArgb(effM + 1);

    ws.getCell(`AU${r}`).value = row.seqNo;
    ws.getCell(`AV${r}`).value = { formula: `AV${mRow}` };
    ws.getCell(`AW${r}`).value = { formula: `AW${mRow}` };
    ws.getCell(`AX${r}`).value = isNumPair ? stdNum : stdRaw;
    ws.getCell(`AY${r}`).value = { formula: `BC${mRow}` };
    ws.getCell(`AZ${r}`).value = isNumPair ? actNum : actRaw;
    ws.getCell(`BA${r}`).value = {
      formula: `IF(OR(AY${r}="",AX${r}="-",AZ${r}="-",AZ${r}=""),"-",IF(AND(ISNUMBER(AX${r}),ISNUMBER(AZ${r})),IF(AZ${r}>=AX${r},1,0),1))`,
    };
    ws.getCell(`BB${r}`).value = {
      formula: `IF(OR(AY${r}="",AX${r}="-",AZ${r}="-",AZ${r}=""),"-",IF(AND(ISNUMBER(AX${r}),ISNUMBER(AZ${r})),IF(AZ${r}>=AX${r},1,0),1))`,
    };
    ws.getCell(`BE${r}`).value = row.isOnGoingSlot
      ? 'Slot Dinamis On-Going Des'
      : row.evalMeta.formQualityNote || '';

    styleDataCell(ws.getCell(`AU${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AV${r}`), { align: 'left', bg });
    styleDataCell(ws.getCell(`AW${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AX${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AY${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AZ${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`BA${r}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(ws.getCell(`BB${r}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(ws.getCell(`BE${r}`), { align: 'left', bg: COLOR_DATA_BG });
    cursor++;
  });
  if (curM1c !== -1) spans1c.push({ monthIndex: curM1c, startRow: curS1c, endRow: cursor - 1 });
  writeMonthRecapMerges(spans1c, 'BB', 'BC', 'BD', 'acceptanceLevel');

  // --- 2A. DISCIPLINARY & ABSENTEEISM LEVEL (4 rows/month: Rifky & Gerry x Terlambat <=2 & Mangkir =0) ---
  cursor += 2;
  styleCleanSectionTitleRow(
    ws,
    cursor,
    AU_COL,
    AU_COL + 10,
    '2A. DISCIPLINARY & ABSENTEEISM LEVEL (TARGET: TERLAMBAT <= 2x/BLN, ABSEN = 0 — SEM 2 SLOT INPUT KOSONG)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  cursor++;
  const hdr2a = [
    'No',
    'Indikator',
    'Personil',
    'Standard',
    'Bulan',
    'Actual',
    '%-Ach',
    'Indeks',
    'Rata-Rata Bulanan',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr2a.forEach((h, i) => {
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  const rtlStaffUsers = teamUsers.filter(
    (u) => u.section === 'RTL' && u.role === 'PIC / Staff' && u.status !== 'inactive'
  );
  const defaultPersonnel = [
    { picKey: shPic, label: `${fullName}${nik ? ` - ${nik}` : ''}` },
    ...(rtlStaffUsers.length > 0
      ? rtlStaffUsers.map((u) => ({
          picKey: u.picKey.toUpperCase(),
          label: `${u.fullName}${u.nik ? ` - ${u.nik}` : ''}`,
        }))
      : [{ picKey: 'GERRY', label: 'Gerry Sandy Yudita - 2230995' }]),
  ];

  const spans2a: { monthIndex: number; startRow: number; endRow: number; isBlank?: boolean }[] = [];
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mSup = getMonthSupportData(manualKPIs, shPic, year, MONTHS[mIdx]);
    const saved = mSup?.rtlSectionHead?.disciplinaryEntries || [];
    const startR = cursor;
    const people: RtlDisciplinaryEntry[] =
      saved.length > 0
        ? saved
        : defaultPersonnel.map((p) => ({
            id: `${p.picKey}-${mIdx}`,
            personLabel: p.label,
            picKey: p.picKey,
            lateCount: null,
            absentCount: null,
          }));

    let anyFilled = false;
    people.forEach((person) => {
      const subRows = [
        {
          ind: 'Disciplinary (Terlambat)',
          std: 2,
          act: person.lateCount,
          note: person.lateNote || person.note || (person.lateCount === null ? 'Slot Input Absensi Sem 2' : 'Kehadiran Tepat Waktu'),
        },
        {
          ind: 'Absenteeism (Mangkir)',
          std: 0,
          act: person.absentCount,
          note: person.absentNote || person.note || (person.absentCount === null ? '' : 'Tidak ada'),
        },
      ];
      subRows.forEach((sr) => {
        const r = cursor;
        const filled = sr.act !== null && Number.isFinite(sr.act);
        if (filled) anyFilled = true;
        const isFail = filled && (sr.act as number) > sr.std;
        const bg = getShMonthPastelArgb(mIdx + 1);
        const failColor = isFail ? MTPP_EXCEL_THEME.textRed : undefined;

        ws.getCell(`AU${r}`).value = mIdx + 1;
        ws.getCell(`AV${r}`).value = sr.ind;
        ws.getCell(`AW${r}`).value = person.personLabel || person.employeeName || '';
        ws.getCell(`AX${r}`).value = sr.std;
        ws.getCell(`AY${r}`).value = RTL_MONTHS_ID[mIdx];
        ws.getCell(`AZ${r}`).value = filled ? sr.act : '';
        ws.getCell(`BA${r}`).value = { formula: `IF(AZ${r}="","",IF(AZ${r}<=AX${r},1,0))` };
        ws.getCell(`BB${r}`).value = { formula: `IF(AZ${r}="","",IF(AZ${r}<=AX${r},1,0))` };
        ws.getCell(`BE${r}`).value = sr.note;

        styleDataCell(ws.getCell(`AU${r}`), { align: 'center', bg });
        styleDataCell(ws.getCell(`AV${r}`), { align: 'left', bg });
        styleDataCell(ws.getCell(`AW${r}`), { align: 'left', bg });
        styleDataCell(ws.getCell(`AX${r}`), { align: 'center', bg });
        styleDataCell(ws.getCell(`AY${r}`), { align: 'center', bg });
        styleDataCell(ws.getCell(`AZ${r}`), { align: 'center', bg, color: failColor });
        styleDataCell(ws.getCell(`BA${r}`), { align: 'center', bg, numFmt: '0%', color: failColor });
        styleDataCell(ws.getCell(`BB${r}`), { align: 'center', bg, numFmt: '0', color: failColor });
        styleDataCell(ws.getCell(`BE${r}`), { align: 'left', bg: COLOR_DATA_BG });
        cursor++;
      });
    });

    spans2a.push({ monthIndex: mIdx, startRow: startR, endRow: cursor - 1, isBlank: !anyFilled });
  }
  writeMonthRecapMerges(spans2a, 'BB', 'BC', 'BD', 'disciplinary');

  // --- 2B. PRODUCTIVITY LEVEL (HC = 1.5, Std = 1/1.5 = 0.67, Auto COUNTIFS from 1A) ---
  cursor += 2;
  styleCleanSectionTitleRow(
    ws,
    cursor,
    AU_COL,
    AU_COL + 10,
    '2B. PRODUCTIVITY LEVEL (HEADCOUNT SH 0,5 + STAFF 1 = 1,5 | STD = 1/1,5)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  cursor++;
  const hdr2b = [
    'No',
    'Indikator',
    'Bulan',
    'Headcount (SH 0,5 + Staff 1)',
    'Standard (=1/1,5)',
    'Total Closed (Auto 1A)',
    'Actual (=Closed/1,5)',
    '%-Ach',
    'Indeks',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr2b.forEach((h, i) => {
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  const T2B_START = cursor;
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const r = cursor;
    const kpiM = kpiByMonth[MONTHS[mIdx]];
    const hc = kpiM.headcount || 1.5;
    const bg = getShMonthPastelArgb(mIdx + 1);

    ws.getCell(`AU${r}`).value = mIdx + 1;
    ws.getCell(`AV${r}`).value = 'Productivity Level (Main + Additional)';
    ws.getCell(`AW${r}`).value = RTL_MONTHS_ID[mIdx];
    ws.getCell(`AX${r}`).value = hc;
    ws.getCell(`AY${r}`).value = { formula: `1/AX${r}` };
    ws.getCell(`AZ${r}`).value =
      allMasterRows.length > 0
        ? { formula: `COUNTIFS($BC$${T1A_START}:$BC$${T1A_END},AW${r},$BB$${T1A_START}:$BB$${T1A_END},"CLOSED")` }
        : 0;
    ws.getCell(`BA${r}`).value = { formula: `AZ${r}/AX${r}` };
    ws.getCell(`BB${r}`).value = { formula: `IF(AZ${r}=0,"",MIN(1,BA${r}/AY${r}))` };
    ws.getCell(`BC${r}`).value = { formula: `IF(AZ${r}=0,"",IF(BA${r}>=AY${r}-0.00001,1,0))` };
    ws.getCell(`BD${r}`).value = { formula: `IF(BC${r}="","",AVERAGE($BC$${T2B_START}:BC${r}))` };
    ws.getCell(`BE${r}`).value =
      mIdx === 11 && onGoingRows.length > 0
        ? `Auto-update jika ${onGoingRows.length} slot On-Going closed di 1A`
        : 'Target & closed project terpenuhi (Synced Timeline)';

    styleDataCell(ws.getCell(`AU${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AV${r}`), { align: 'left', bg });
    styleDataCell(ws.getCell(`AW${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AX${r}`), { align: 'center', bg, numFmt: '0.0' });
    styleDataCell(ws.getCell(`AY${r}`), { align: 'center', bg, numFmt: '0.00' });
    styleDataCell(ws.getCell(`AZ${r}`), { align: 'center', bg, bold: true });
    styleDataCell(ws.getCell(`BA${r}`), { align: 'center', bg, numFmt: '0.00' });
    styleDataCell(ws.getCell(`BB${r}`), { align: 'center', bg, numFmt: '0.0%' });
    styleDataCell(ws.getCell(`BC${r}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(ws.getCell(`BD${r}`), { align: 'center', bg: COLOR_DATA_BG, bold: true, numFmt: '0.0%' });
    styleDataCell(ws.getCell(`BE${r}`), { align: 'left', bg: COLOR_DATA_BG });

    scorecardLinks.productivity[mIdx] = `BD${r}`;
    cursor++;
  }

  // --- 2C. IMPROVEMENT LEVEL ---
  cursor += 2;
  styleCleanSectionTitleRow(
    ws,
    cursor,
    AU_COL,
    AU_COL + 8,
    '2C. IMPROVEMENT LEVEL (TARGET: 1 / BULAN — SEM 2 SLOT INPUT KOSONG)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  cursor++;
  const hdr2c = [
    'No',
    'Bulan',
    'Deskripsi Improvement',
    'Standard',
    'Actual',
    '%-Ach',
    'Indeks',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr2c.forEach((h, i) => {
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  const T2C_START = cursor;
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const r = cursor;
    const mSup = getMonthSupportData(manualKPIs, shPic, year, MONTHS[mIdx]);
    const rtlSh = mSup?.rtlSectionHead;
    const kaizenEntries = (mSup?.kaizenEntries || []).filter((k) => k.desc.trim().length > 0);
    const actualVal: number | '' =
      rtlSh && rtlSh.improvementActualOverride !== undefined
        ? rtlSh.improvementActualOverride === null
          ? ''
          : rtlSh.improvementActualOverride
        : kaizenEntries.length > 0
        ? kaizenEntries.length
        : '';
    const bg = getShMonthPastelArgb(mIdx + 1);

    ws.getCell(`AU${r}`).value = mIdx + 1;
    ws.getCell(`AV${r}`).value = RTL_MONTHS_ID[mIdx];
    ws.getCell(`AW${r}`).value = kaizenEntries.map((k) => k.desc).join('; ');
    ws.getCell(`AX${r}`).value = 1;
    ws.getCell(`AY${r}`).value = actualVal;
    ws.getCell(`AZ${r}`).value = { formula: `IF(AY${r}="","",MIN(1,AY${r}/AX${r}))` };
    ws.getCell(`BA${r}`).value = { formula: `IF(AY${r}="","",IF(AY${r}>=AX${r},1,0))` };
    ws.getCell(`BB${r}`).value = { formula: `IF(BA${r}="","",AVERAGE($BA$${T2C_START}:BA${r}))` };
    ws.getCell(`BC${r}`).value =
      rtlSh?.improvementNote || (actualVal === '' ? 'Slot Input Improvement Sem 2' : '');

    styleDataCell(ws.getCell(`AU${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AV${r}`), { align: 'left', bg });
    styleDataCell(ws.getCell(`AW${r}`), { align: 'left', bg });
    styleDataCell(ws.getCell(`AX${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AY${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AZ${r}`), { align: 'center', bg, numFmt: '0.0%' });
    styleDataCell(ws.getCell(`BA${r}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(ws.getCell(`BB${r}`), { align: 'center', bg: COLOR_DATA_BG, bold: true, numFmt: '0.0%' });
    styleDataCell(ws.getCell(`BC${r}`), { align: 'left', bg: COLOR_DATA_BG });

    scorecardLinks.improvement[mIdx] = `BB${r}`;
    cursor++;
  }

  // --- 2D. SLA SECTION RTL ---
  cursor += 2;
  styleCleanSectionTitleRow(
    ws,
    cursor,
    AU_COL,
    AU_COL + 10,
    '2D. SLA SECTION RTL (GABUNGAN TIM RTL — OKT–DES SLOT INPUT KOSONG)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  cursor++;
  const hdr2d = [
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
  hdr2d.forEach((h, i) => {
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  let slaSeq = 1;
  const slaMonthlyRefs: string[] = [];
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mSup = getMonthSupportData(manualKPIs, shPic, year, MONTHS[mIdx]);
    const rtlSh = mSup?.rtlSectionHead;
    const acts = rtlSh?.slaActivities || [];
    const legacy = (mSup?.slaEntries || []).filter((s) => s.desc.trim().length > 0);
    const startR = cursor;
    const monthPastel = getShMonthPastelArgb(mIdx + 1);

    if (acts.length > 0) {
      acts.forEach((act) => {
        const hasNums = act.standard !== null && act.actual !== null;
        ws.getCell(`AU${cursor}`).value = hasNums ? slaSeq++ : '-';
        ws.getCell(`AV${cursor}`).value = RTL_MONTHS_ID[mIdx];
        ws.getCell(`AW${cursor}`).value = act.date ? isoToExcelDate(act.date) : '';
        ws.getCell(`AX${cursor}`).value = act.pic || 'Rifky';
        ws.getCell(`AY${cursor}`).value = act.activity;
        ws.getCell(`AZ${cursor}`).value = act.standard !== null ? act.standard : '-';
        ws.getCell(`BA${cursor}`).value = act.actual !== null ? act.actual : '';
        ws.getCell(`BB${cursor}`).value = {
          formula: `IF(AND(ISNUMBER(AZ${cursor}),ISNUMBER(BA${cursor})),IF(BA${cursor}>=AZ${cursor},1,0),"-")`,
        };
        ws.getCell(`BE${cursor}`).value = act.note || '';

        styleDataCell(ws.getCell(`AU${cursor}`), { align: 'center', bg: monthPastel });
        styleDataCell(ws.getCell(`AV${cursor}`), { align: 'left', bg: monthPastel });
        styleDataCell(ws.getCell(`AW${cursor}`), { align: 'center', bg: monthPastel, numFmt: act.date ? 'dd-mmm-yy' : undefined });
        styleDataCell(ws.getCell(`AX${cursor}`), { align: 'center', bg: monthPastel });
        styleDataCell(ws.getCell(`AY${cursor}`), { align: 'left', bg: monthPastel });
        styleDataCell(ws.getCell(`AZ${cursor}`), { align: 'center', bg: monthPastel });
        styleDataCell(ws.getCell(`BA${cursor}`), { align: 'center', bg: monthPastel });
        styleDataCell(ws.getCell(`BB${cursor}`), { align: 'center', bg: monthPastel, numFmt: '0' });
        styleDataCell(ws.getCell(`BE${cursor}`), { align: 'left', bg: COLOR_DATA_BG });
        cursor++;
      });
    } else if (legacy.length > 0) {
      legacy.forEach((s) => {
        ws.getCell(`AU${cursor}`).value = slaSeq++;
        ws.getCell(`AV${cursor}`).value = RTL_MONTHS_ID[mIdx];
        ws.getCell(`AW${cursor}`).value = '';
        ws.getCell(`AX${cursor}`).value = 'Rifky';
        ws.getCell(`AY${cursor}`).value = s.desc;
        ws.getCell(`AZ${cursor}`).value = 1;
        ws.getCell(`BA${cursor}`).value = 1;
        ws.getCell(`BB${cursor}`).value = {
          formula: `IF(AND(ISNUMBER(AZ${cursor}),ISNUMBER(BA${cursor})),IF(BA${cursor}>=AZ${cursor},1,0),"-")`,
        };
        ws.getCell(`BE${cursor}`).value = '';
        for (let c = AU_COL; c <= AU_COL + 10; c++) {
          if (c === AU_COL + 8 || c === AU_COL + 9) continue;
          const cellBg = c === AU_COL + 10 ? COLOR_DATA_BG : monthPastel;
          styleDataCell(ws.getCell(cursor, c), { align: c === AU_COL + 1 || c === AU_COL + 4 || c === AU_COL + 10 ? 'left' : 'center', bg: cellBg });
        }
        cursor++;
      });
    } else {
      const isCarry = Boolean(rtlSh?.slaNoRequestCarryForward);
      ws.getCell(`AU${cursor}`).value = '-';
      ws.getCell(`AV${cursor}`).value = RTL_MONTHS_ID[mIdx];
      ws.getCell(`AW${cursor}`).value = '';
      ws.getCell(`AX${cursor}`).value = 'Rifky';
      ws.getCell(`AY${cursor}`).value = isCarry ? '- (Tidak ada permintaan SLA bulan ini)' : '';
      ws.getCell(`AZ${cursor}`).value = isCarry ? '-' : 1;
      ws.getCell(`BA${cursor}`).value = isCarry ? '-' : '';
      ws.getCell(`BB${cursor}`).value = {
        formula: `IF(AND(ISNUMBER(AZ${cursor}),ISNUMBER(BA${cursor})),IF(BA${cursor}>=AZ${cursor},1,0),"-")`,
      };
      ws.getCell(`BE${cursor}`).value = isCarry ? 'Kumulatif diteruskan' : `Slot Input SLA ${RTL_MONTHS_ID[mIdx]}`;
      for (let c = AU_COL; c <= AU_COL + 10; c++) {
        if (c === AU_COL + 8 || c === AU_COL + 9) continue;
        const cellBg = c === AU_COL + 10 ? COLOR_DATA_BG : monthPastel;
        styleDataCell(ws.getCell(cursor, c), { align: c === AU_COL + 1 || c === AU_COL + 4 || c === AU_COL + 10 ? 'left' : 'center', bg: cellBg });
      }
      cursor++;
    }

    const endR = cursor - 1;
    const bcAddr = `BC${startR}`;
    const bdAddr = `BD${startR}`;
    const hasValues = acts.some((a) => a.actual !== null) || legacy.length > 0;
    const isCarry = Boolean(rtlSh?.slaNoRequestCarryForward);

    ws.getCell(bcAddr).value = { formula: `IFERROR(AVERAGE(BB${startR}:BB${endR}),"")` };
    styleDataCell(ws.getCell(bcAddr), {
      align: 'center',
      bg: COLOR_DATA_BG,
      bold: true,
      numFmt: '0.0%',
    });

    slaMonthlyRefs.push(bcAddr);
    ws.getCell(bdAddr).value =
      hasValues || isCarry
        ? { formula: `IFERROR(AVERAGE(${slaMonthlyRefs.join(',')}),"")` }
        : { formula: `IF(${bcAddr}="","",IFERROR(AVERAGE(${slaMonthlyRefs.join(',')}),""))` };
    styleDataCell(ws.getCell(bdAddr), {
      align: 'center',
      bg: COLOR_DATA_BG,
      bold: true,
      numFmt: '0.0%',
    });

    if (endR > startR) {
      ws.mergeCells(`BC${startR}:BC${endR}`);
      ws.mergeCells(`BD${startR}:BD${endR}`);
    }
    scorecardLinks.sla[mIdx] = bdAddr;
  }

  // --- 3A. SISTEM COMPLIANCE (11 SOP stages/project linked to 1A) ---
  cursor += 2;
  styleCleanSectionTitleRow(
    ws,
    cursor,
    AU_COL,
    AU_COL + 11,
    '3A. SISTEM COMPLIANCE (11 TAHAPAN SOP RTL — AUTO LINK 1A)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  cursor++;
  const hdr3a = [
    'No',
    'Nama Project (Auto 1A)',
    'PIC',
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
  hdr3a.forEach((h, i) => {
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  const spans3a: { monthIndex: number; startRow: number; endRow: number }[] = [];
  let curM3a = -1;
  let curS3a = cursor;

  allMasterRows.forEach((row, idx) => {
    const mRow = masterRowByIndex[idx];
    const effM = row.isOnGoingSlot ? 11 : (row.monthIndex ?? 11);
    if (effM !== curM3a) {
      if (curM3a !== -1) spans3a.push({ monthIndex: curM3a, startRow: curS3a, endRow: cursor - 1 });
      curM3a = effM;
      curS3a = cursor;
    }

    const stages = getNormalizedRtlSopStages(row.project, row.evalMeta);
    stages.forEach((st) => {
      const r = cursor;
      const targetDt = isoToExcelDate(st.targetDate);
      const actualDt = row.isOnGoingSlot ? '' : isoToExcelDate(st.actualDate);
      const hasDates = Boolean(targetDt && actualDt);
      const bg = row.isOnGoingSlot
        ? COLOR_ONGOING_BG
        : getShMonthPastelArgb(effM + 1);

      ws.getCell(`AU${r}`).value = row.seqNo;
      ws.getCell(`AV${r}`).value = { formula: `AV${mRow}` };
      ws.getCell(`AW${r}`).value = { formula: `AW${mRow}` };
      ws.getCell(`AX${r}`).value = st.stageName;
      ws.getCell(`AY${r}`).value = hasDates ? targetDt : '-';
      ws.getCell(`AZ${r}`).value = { formula: `BC${mRow}` };
      ws.getCell(`BA${r}`).value = hasDates ? actualDt : '-';
      ws.getCell(`BB${r}`).value = {
        formula: `IF(OR(AZ${r}="",NOT(ISNUMBER(AY${r})),NOT(ISNUMBER(BA${r}))),"-",IF(BA${r}<=AY${r},1,0))`,
      };
      ws.getCell(`BC${r}`).value =
        !row.isOnGoingSlot && !hasDates && (st.index === 0 || st.index === 1)
          ? st.index
          : { formula: `IF(OR(AZ${r}="",NOT(ISNUMBER(AY${r})),NOT(ISNUMBER(BA${r}))),"-",IF(BA${r}<=AY${r},1,0))` };
      ws.getCell(`BF${r}`).value = st.note || '';

      styleDataCell(ws.getCell(`AU${r}`), { align: 'center', bg });
      styleDataCell(ws.getCell(`AV${r}`), { align: 'left', bg });
      styleDataCell(ws.getCell(`AW${r}`), { align: 'center', bg });
      styleDataCell(ws.getCell(`AX${r}`), { align: 'left', bg });
      styleDataCell(ws.getCell(`AY${r}`), { align: 'center', bg, numFmt: hasDates ? 'dd-mmm-yy' : undefined });
      styleDataCell(ws.getCell(`AZ${r}`), { align: 'center', bg });
      styleDataCell(ws.getCell(`BA${r}`), { align: 'center', bg, numFmt: hasDates ? 'dd-mmm-yy' : undefined });
      styleDataCell(ws.getCell(`BB${r}`), { align: 'center', bg, numFmt: '0%' });
      styleDataCell(ws.getCell(`BC${r}`), { align: 'center', bg, numFmt: '0' });
      styleDataCell(ws.getCell(`BF${r}`), { align: 'left', bg: COLOR_DATA_BG });
      cursor++;
    });
  });
  if (curM3a !== -1) spans3a.push({ monthIndex: curM3a, startRow: curS3a, endRow: cursor - 1 });
  writeMonthRecapMerges(spans3a, 'BC', 'BD', 'BE', 'sistemCompliance');

  // --- 3B. BASIC PRINCIPLE OPERATIONAL COMPLIANCE (REPORT ACCURACY 6 DOCS) ---
  cursor += 2;
  styleCleanSectionTitleRow(
    ws,
    cursor,
    AU_COL,
    AU_COL + 11,
    '3B. BASIC PRINCIPLE OPERATIONAL COMPLIANCE (REPORT ACCURACY: REVISI <= 2x — AUTO LINK 1A)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  cursor++;
  const hdr3b = [
    'No',
    'Nama Project (Auto 1A)',
    'PIC',
    'Jenis Dokumen',
    'Standard',
    'Bulan (Auto)',
    'Jml Revisi (Aktual)',
    '%-Ach',
    'Indeks',
    'Rata-Rata Bulanan',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr3b.forEach((h, i) => {
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  const spans3b: { monthIndex: number; startRow: number; endRow: number }[] = [];
  let curM3b = -1;
  let curS3b = cursor;

  allMasterRows.forEach((row, idx) => {
    const mRow = masterRowByIndex[idx];
    const effM = row.isOnGoingSlot ? 11 : (row.monthIndex ?? 11);
    if (effM !== curM3b) {
      if (curM3b !== -1) spans3b.push({ monthIndex: curM3b, startRow: curS3b, endRow: cursor - 1 });
      curM3b = effM;
      curS3b = cursor;
    }

    const docs = getNormalizedRtlReportDocs(row.project, row.evalMeta);
    docs.forEach((doc) => {
      const r = cursor;
      const hasRev = !row.isOnGoingSlot && typeof doc.revisions === 'number' && Number.isFinite(doc.revisions);
      const isFail = hasRev && (doc.revisions as number) >= 3;
      const bg = row.isOnGoingSlot
        ? COLOR_ONGOING_BG
        : getShMonthPastelArgb(effM + 1);
      const failColor = isFail ? MTPP_EXCEL_THEME.textRed : undefined;

      ws.getCell(`AU${r}`).value = row.seqNo;
      ws.getCell(`AV${r}`).value = { formula: `AV${mRow}` };
      ws.getCell(`AW${r}`).value = { formula: `AW${mRow}` };
      ws.getCell(`AX${r}`).value = doc.docType;
      ws.getCell(`AY${r}`).value = '<=2';
      ws.getCell(`AZ${r}`).value = { formula: `BC${mRow}` };
      ws.getCell(`BA${r}`).value = hasRev ? doc.revisions : '-';
      ws.getCell(`BB${r}`).value = {
        formula: `IF(OR(AZ${r}="",NOT(ISNUMBER(BA${r}))),"-",IF(BA${r}<=2,1,0))`,
      };
      ws.getCell(`BC${r}`).value = {
        formula: `IF(OR(AZ${r}="",NOT(ISNUMBER(BA${r}))),"-",IF(BA${r}<=2,1,0))`,
      };
      ws.getCell(`BF${r}`).value = doc.note || '';

      styleDataCell(ws.getCell(`AU${r}`), { align: 'center', bg });
      styleDataCell(ws.getCell(`AV${r}`), { align: 'left', bg });
      styleDataCell(ws.getCell(`AW${r}`), { align: 'center', bg });
      styleDataCell(ws.getCell(`AX${r}`), { align: 'left', bg });
      styleDataCell(ws.getCell(`AY${r}`), { align: 'center', bg });
      styleDataCell(ws.getCell(`AZ${r}`), { align: 'center', bg });
      styleDataCell(ws.getCell(`BA${r}`), { align: 'center', bg, color: failColor });
      styleDataCell(ws.getCell(`BB${r}`), { align: 'center', bg, numFmt: '0%', color: failColor });
      styleDataCell(ws.getCell(`BC${r}`), { align: 'center', bg, numFmt: '0', color: failColor });
      styleDataCell(ws.getCell(`BF${r}`), { align: 'left', bg: COLOR_DATA_BG });
      cursor++;
    });
  });
  if (curM3b !== -1) spans3b.push({ monthIndex: curM3b, startRow: curS3b, endRow: cursor - 1 });
  writeMonthRecapMerges(spans3b, 'BC', 'BD', 'BE', 'reportAccuracy');

  // --- 3C. DOCUMENTATION & FILING (Q1–Q4) ---
  cursor += 2;
  styleCleanSectionTitleRow(
    ws,
    cursor,
    AU_COL,
    AU_COL + 8,
    '3C. DOCUMENTATION & FILING (AUDIT PER KUARTER — SYNCED DENGAN GERRY; Q3 & Q4 SLOT INPUT KOSONG)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  cursor++;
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
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  const T3C_START = cursor;
  const qDefs: { q: 'Q1' | 'Q2' | 'Q3' | 'Q4'; range: string; months: number[] }[] = [
    { q: 'Q1', range: 'Jan - Mar', months: [0, 1, 2] },
    { q: 'Q2', range: 'Apr - Jun', months: [3, 4, 5] },
    { q: 'Q3', range: 'Jul - Sep', months: [6, 7, 8] },
    { q: 'Q4', range: 'Okt - Des', months: [9, 10, 11] },
  ];
  qDefs.forEach((qd) => {
    const r = cursor;
    let found: { auditedProject: string; actual: number | null; note?: string } | null = null;
    for (const mIdx of qd.months) {
      const mSup = getMonthSupportData(manualKPIs, shPic, year, MONTHS[mIdx]);
      if (mSup?.rtlSectionHead?.auditEntry?.quarter === qd.q) {
        found = mSup.rtlSectionHead.auditEntry;
        break;
      }
    }
    const hasActual = found !== null && found.actual !== null && Number.isFinite(found.actual);
    const bg = getShMonthPastelArgb(qd.months[0] + 1);

    ws.getCell(`AU${r}`).value = qd.q;
    ws.getCell(`AV${r}`).value = found?.auditedProject || `Audit Project - ${qd.q} : [Isi Nama Project]`;
    ws.getCell(`AW${r}`).value = qd.range;
    ws.getCell(`AX${r}`).value = 1;
    ws.getCell(`AY${r}`).value = hasActual ? found!.actual : '';
    ws.getCell(`AZ${r}`).value = { formula: `IF(AY${r}="","",MIN(1,AY${r}/AX${r}))` };
    ws.getCell(`BA${r}`).value = { formula: `IF(AY${r}="","",IF(AY${r}>=AX${r},1,0))` };
    ws.getCell(`BB${r}`).value = { formula: `IF(BA${r}="","",AVERAGE($BA$${T3C_START}:BA${r}))` };
    ws.getCell(`BC${r}`).value = found?.note || (hasActual ? `Lulus Audit ${qd.q}` : `Slot Input Audit ${qd.q}`);

    styleDataCell(ws.getCell(`AU${r}`), { align: 'center', bg, bold: true });
    styleDataCell(ws.getCell(`AV${r}`), { align: 'left', bg });
    styleDataCell(ws.getCell(`AW${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AX${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AY${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AZ${r}`), { align: 'center', bg, numFmt: '0%' });
    styleDataCell(ws.getCell(`BA${r}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(ws.getCell(`BB${r}`), { align: 'center', bg: COLOR_DATA_BG, bold: true, numFmt: '0.0%' });
    styleDataCell(ws.getCell(`BC${r}`), { align: 'left', bg: COLOR_DATA_BG });

    qd.months.forEach((mIdx) => {
      scorecardLinks.documentation[mIdx] = `BB${r}`;
    });
    cursor++;
  });

  // --- 4. CULINARY INNOVATION ---
  cursor += 2;
  styleCleanSectionTitleRow(
    ws,
    cursor,
    AU_COL,
    AU_COL + 8,
    '4. CULINARY INNOVATION (TARGET: 1 SPESIFIKASI DESAIN PRODUK / BULAN — SEM 2 SLOT INPUT KOSONG)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  cursor++;
  const hdr4 = [
    'No',
    'Bulan',
    'Indikator / Spesifikasi Desain Produk',
    'Standard',
    'Actual',
    '%-Ach',
    'Indeks',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr4.forEach((h, i) => {
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  const T4_START = cursor;
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const r = cursor;
    const mSup = getMonthSupportData(manualKPIs, shPic, year, MONTHS[mIdx]);
    const cul = mSup?.rtlSectionHead?.culinaryEntry;
    const hasAct = Boolean(cul && cul.actual !== null && Number.isFinite(cul.actual));
    const bg = getShMonthPastelArgb(mIdx + 1);

    ws.getCell(`AU${r}`).value = mIdx + 1;
    ws.getCell(`AV${r}`).value = RTL_MONTHS_ID[mIdx];
    ws.getCell(`AW${r}`).value = cul?.specTitle || cul?.productSpec || '';
    ws.getCell(`AX${r}`).value = cul?.standard ?? 1;
    ws.getCell(`AY${r}`).value = hasAct ? cul!.actual : '';
    ws.getCell(`AZ${r}`).value = { formula: `IF(AY${r}="","",MIN(1,AY${r}/AX${r}))` };
    ws.getCell(`BA${r}`).value = { formula: `IF(AY${r}="","",IF(AY${r}>=AX${r},1,0))` };
    ws.getCell(`BB${r}`).value = { formula: `IF(BA${r}="","",AVERAGE($BA$${T4_START}:BA${r}))` };
    ws.getCell(`BC${r}`).value =
      cul?.note || (hasAct ? 'Tersedia spesifikasi desain produk' : 'Slot Input Culinary Innovation Sem 2');

    styleDataCell(ws.getCell(`AU${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AV${r}`), { align: 'left', bg });
    styleDataCell(ws.getCell(`AW${r}`), { align: 'left', bg });
    styleDataCell(ws.getCell(`AX${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AY${r}`), { align: 'center', bg });
    styleDataCell(ws.getCell(`AZ${r}`), { align: 'center', bg, numFmt: '0.0%' });
    styleDataCell(ws.getCell(`BA${r}`), { align: 'center', bg, numFmt: '0' });
    styleDataCell(ws.getCell(`BB${r}`), { align: 'center', bg: COLOR_DATA_BG, bold: true, numFmt: '0.0%' });
    styleDataCell(ws.getCell(`BC${r}`), { align: 'left', bg: COLOR_DATA_BG });

    scorecardLinks.culinaryInnovation[mIdx] = `BB${r}`;
    cursor++;
  }

  // --- 5. PENYELARASAN PERFORMANCE SR. STAFF s/d MANAGER (5 sub-rows/month) ---
  cursor += 2;
  styleCleanSectionTitleRow(
    ws,
    cursor,
    AU_COL,
    AU_COL + 9,
    '5. PENYELARASAN PERFORMANCE SR. STAFF s/d MANAGER (SEM 1 HISTORICAL, SEM 2 SLOT INPUT KOSONG)',
    { fontSize: 9.5, rowHeight: 21, fillArgb: COLOR_RECAP_BG }
  );
  cursor++;
  const hdr5 = [
    'No',
    'Indikator Penyelarasan',
    'Standard/Target',
    'Bulan',
    'Achievement',
    '%-Ach',
    'Indeks',
    'Rata-Rata Bulanan',
    'Act Performance (Kumulatif)',
    'Keterangan',
  ];
  hdr5.forEach((h, i) => {
    const c = ws.getCell(cursor, AU_COL + i);
    c.value = h;
    styleHeaderCell(c, COLOR_DETAIL_HDR);
  });
  ws.getRow(cursor).height = 24;
  cursor++;

  const spans5: { monthIndex: number; startRow: number; endRow: number; isBlank?: boolean }[] = [];
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mSup = getMonthSupportData(manualKPIs, shPic, year, MONTHS[mIdx]);
    const savedRows = mSup?.rtlSectionHead?.alignmentSubRows || [];
    const subRows =
      savedRows.length > 0
        ? savedRows
        : RTL_SH_ALIGNMENT_DEFAULT_INDICATORS.map((ind, idx) => ({
            id: `al-${mIdx}-${idx}`,
            indicator: ind,
            standard: idx === 0 ? '10' : idx === 4 ? '25' : '-',
            achievement: '',
            index: null as 0 | 1 | null,
            note: idx === 0 ? 'Slot Input Sem 2 (Isi 1 jika tercapai, 0 jika tidak)' : '',
          }));

    const startR = cursor;
    let anyScored = false;
    const monthBg = getShMonthPastelArgb(mIdx + 1);
    subRows.forEach((sr, sIdx) => {
      const r = cursor;
      const isScored = sr.index === 0 || sr.index === 1;
      if (isScored) anyScored = true;
      const failColor = isScored && sr.index === 0 ? MTPP_EXCEL_THEME.textRed : undefined;

      ws.getCell(`AU${r}`).value = sIdx === 0 ? mIdx + 1 : '';
      ws.getCell(`AV${r}`).value = sr.indicator;
      ws.getCell(`AW${r}`).value = sr.standard;
      ws.getCell(`AX${r}`).value = RTL_MONTHS_ID[mIdx];
      ws.getCell(`AY${r}`).value = sr.achievement ?? sr.actual ?? '';
      ws.getCell(`AZ${r}`).value = isScored ? sr.index : '-';
      ws.getCell(`BA${r}`).value = isScored
        ? sr.index
        : { formula: `IF(OR(AY${r}="",AY${r}="-"),"-",IF(ISNUMBER(AY${r}),IF(AY${r}>=1,1,0),0))` };
      ws.getCell(`BD${r}`).value = sr.note || '';

      styleDataCell(ws.getCell(`AU${r}`), { align: 'center', bg: monthBg });
      styleDataCell(ws.getCell(`AV${r}`), { align: 'left', bg: monthBg });
      styleDataCell(ws.getCell(`AW${r}`), { align: 'center', bg: monthBg });
      styleDataCell(ws.getCell(`AX${r}`), { align: 'center', bg: monthBg });
      styleDataCell(ws.getCell(`AY${r}`), { align: 'center', bg: monthBg, color: failColor });
      styleDataCell(ws.getCell(`AZ${r}`), { align: 'center', bg: monthBg, numFmt: '0%', color: failColor });
      styleDataCell(ws.getCell(`BA${r}`), { align: 'center', bg: monthBg, numFmt: '0', color: failColor });
      styleDataCell(ws.getCell(`BD${r}`), { align: 'left', bg: COLOR_DATA_BG });
      cursor++;
    });

    spans5.push({ monthIndex: mIdx, startRow: startR, endRow: cursor - 1, isBlank: !anyScored });
  }
  writeMonthRecapMerges(spans5, 'BA', 'BB', 'BC', 'alignment');

  // =========================================================================
  // LEFT SIDE SCORECARD (B..AR) — ROWS 2–47 (12 bulan kontinu, gaya bersih MTPP)
  // =========================================================================
  styleCleanSectionTitleRow(ws, 2, 2, 10, 'PT. EKA BOGAINTI', {
    fontSize: 11,
    rowHeight: 21,
    horizontal: 'left',
  });
  styleCleanSectionTitleRow(
    ws,
    3,
    2,
    44,
    `INDIVIDUAL PERFORMANCE PLAN (IPP) — ACHIEVEMENT PERFORMANCE ${year}`,
    { fontSize: 13, rowHeight: 26, horizontal: 'center' }
  );
  safeMergeCells(ws, 4, 2, 4, 44);
  ws.getCell('B4').value = `Synced 100% dengan Timeline SLA RTL & IPP Sr. Staff (Kumulatif Jan–Des | Opsi A | 1 Sheet)`;
  ws.getCell('B4').font = { name: FONT_NAME, size: 8.5, italic: true, color: { argb: MTPP_EXCEL_THEME.textMuted } };
  ws.getCell('B4').alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(4).height = 18;

  ws.getCell('B5').value = 'Nama';
  ws.getCell('D5').value = fullName;
  ws.getCell('B6').value = 'Departemen/Posisi';
  ws.getCell('D6').value = 'Product Research / RTL Section Head';
  ws.getCell('B7').value = 'NIK';
  ws.getCell('D7').value = nik;
  for (let r = 5; r <= 7; r++) {
    safeMergeCells(ws, r, 2, r, 3);
    safeMergeCells(ws, r, 4, r, 10);
    ws.getCell(`B${r}`).font = { name: FONT_NAME, size: FONT_SIZE, bold: true, color: { argb: COLOR_TITLE_TEXT } };
    ws.getCell(`B${r}`).alignment = { vertical: 'middle', horizontal: 'left' };
    ws.getCell(`D${r}`).font = { name: FONT_NAME, size: FONT_SIZE, bold: true, color: { argb: COLOR_TITLE_TEXT } };
    ws.getCell(`D${r}`).alignment = { vertical: 'middle', horizontal: 'left' };
    ws.getRow(r).height = Math.max(ws.getRow(r).height || 0, 19);
  }

  // Scorecard Headers (rows 9–10)
  const baseHeaders = ['No', 'Category', 'Weighing', 'No', 'Performance Parameter', 'Weighing', 'Target'];
  baseHeaders.forEach((h, i) => {
    const col = 2 + i;
    const cell = ws.getCell(9, col);
    cell.value = h;
    styleHeaderCell(cell, COLOR_PRIMARY_HDR);
    styleHeaderCell(ws.getCell(10, col), COLOR_PRIMARY_HDR);
    ws.mergeCells(9, col, 10, col);
  });

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const startCol = 9 + mIdx * 3;
    const hdrBg = mIdx >= 6 ? COLOR_SECONDARY_HDR : COLOR_PRIMARY_HDR;
    ws.mergeCells(9, startCol, 9, startCol + 2);
    ws.getCell(9, startCol).value = RTL_MONTHS_ID[mIdx];
    styleHeaderCell(ws.getCell(9, startCol), hdrBg);
    styleHeaderCell(ws.getCell(9, startCol + 1), hdrBg);
    styleHeaderCell(ws.getCell(9, startCol + 2), hdrBg);
    ['Actual', '% Ach', 'Value'].forEach((sub, j) => {
      const sc = ws.getCell(10, startCol + j);
      sc.value = sub;
      styleHeaderCell(sc, hdrBg);
    });
  }
  ws.getRow(9).height = 20;
  ws.getRow(10).height = 18;

  const setGroupRow = (rowNum: number, noLabel: string, title: string, weightVal?: number) => {
    ws.getCell(`E${rowNum}`).value = noLabel;
    ws.getCell(`F${rowNum}`).value = title;
    if (weightVal !== undefined) ws.getCell(`G${rowNum}`).value = weightVal;
    for (let c = 5; c <= 44; c++) {
      styleDataCell(ws.getCell(rowNum, c), {
        align: c === 6 ? 'left' : 'center',
        bg: COLOR_RECAP_BG,
        bold: true,
        numFmt: c === 7 && weightVal !== undefined ? '0%' : undefined,
      });
    }
  };

  ws.mergeCells('B11:B27');
  ws.mergeCells('C11:C27');
  ws.mergeCells('D11:D27');
  ws.getCell('B11').value = 1;
  ws.getCell('C11').value = 'Goals';
  ws.getCell('D11').value = 0.8;
  styleDataCell(ws.getCell('B11'), { align: 'center', bold: true, bg: COLOR_RECAP_BG });
  styleDataCell(ws.getCell('C11'), { align: 'center', bold: true, bg: COLOR_RECAP_BG });
  styleDataCell(ws.getCell('D11'), { align: 'center', bold: true, bg: COLOR_RECAP_BG, numFmt: '0%' });

  setGroupRow(11, 'A', 'Business Result', 0.58);
  setGroupRow(12, '1', 'Effectiveness of Ready to Launch Development Project', 0.32);
  setGroupRow(16, '2', 'Effectiveness of Ready to Launch Development Operation', 0.26);
  setGroupRow(21, 'B', 'Business Process / Initiatives', 0.42);
  setGroupRow(22, '3', 'Ready to Launch Development System Compliance', 0.27);

  // Fill 12 Goals rows (rows 13–15, 17–20, 23–27)
  RTL_SH_INDICATOR_SPECS.forEach((spec) => {
    const r = spec.scorecardRow;
    ws.getCell(`E${r}`).value = spec.code;
    ws.getCell(`F${r}`).value = spec.label;
    ws.getCell(`G${r}`).value = spec.weightPct / 100;
    ws.getCell(`H${r}`).value = spec.targetPct / 100;

    styleDataCell(ws.getCell(`E${r}`), { align: 'center' });
    styleDataCell(ws.getCell(`F${r}`), { align: 'left' });
    styleDataCell(ws.getCell(`G${r}`), { align: 'center', numFmt: '0.0%' });
    styleDataCell(ws.getCell(`H${r}`), { align: 'center', numFmt: '0%' });

    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const cAct = 9 + mIdx * 3;
      const cAch = cAct + 1;
      const cVal = cAct + 2;
      const actL = colLetter(cAct);
      const achL = colLetter(cAch);
      const linkRef = scorecardLinks[spec.key][mIdx];
      const cellObj = kpiByMonth[MONTHS[mIdx]][spec.key];
      const bg =
        cellObj.actualPct === null
          ? COLOR_EMPTY_SLOT_BG
          : cellObj.actualPct < 85
          ? COLOR_DELAY_BG
          : COLOR_DATA_BG;

      if (linkRef) {
        ws.getCell(r, cAct).value = { formula: `IF(${linkRef}="","",${linkRef})` };
      } else {
        ws.getCell(r, cAct).value = '';
      }
      ws.getCell(r, cAch).value = { formula: `IF(${actL}${r}="","",MIN(1,${actL}${r}/$H${r}))` };
      ws.getCell(r, cVal).value = {
        formula: `IF(${achL}${r}="","",${achL}${r}*$G${r}*$D$11*100)`,
      };

      styleDataCell(ws.getCell(r, cAct), { align: 'center', bg, numFmt: '0.0%' });
      styleDataCell(ws.getCell(r, cAch), { align: 'center', bg, numFmt: '0.0%' });
      styleDataCell(ws.getCell(r, cVal), { align: 'center', bg, numFmt: '0.00', bold: true });
    }
  });

  // Behavior Review rows 28–32
  ws.mergeCells('B28:B32');
  ws.mergeCells('C28:C32');
  ws.mergeCells('D28:D32');
  ws.getCell('B28').value = 2;
  ws.getCell('C28').value = 'Behavior Review';
  ws.getCell('D28').value = 0.2;
  styleDataCell(ws.getCell('B28'), { align: 'center', bold: true, bg: COLOR_RECAP_BG });
  styleDataCell(ws.getCell('C28'), { align: 'center', bold: true, bg: COLOR_RECAP_BG });
  styleDataCell(ws.getCell('D28'), { align: 'center', bold: true, bg: COLOR_RECAP_BG, numFmt: '0%' });

  const behRows: { row: number; key: 'resp' | 'pos' | 'exc' | 'compas' | 'team'; label: string }[] = [
    { row: 28, key: 'resp', label: 'Responsiveness' },
    { row: 29, key: 'pos', label: 'Positivity' },
    { row: 30, key: 'exc', label: 'Excellence' },
    { row: 31, key: 'compas', label: 'Compassion' },
    { row: 32, key: 'team', label: 'Teamwork' },
  ];
  behRows.forEach((b, idx) => {
    const r = b.row;
    ws.getCell(`E${r}`).value = idx + 1;
    ws.getCell(`F${r}`).value = b.label;
    ws.getCell(`G${r}`).value = 0.2;
    ws.getCell(`H${r}`).value = 1;
    styleDataCell(ws.getCell(`E${r}`), { align: 'center' });
    styleDataCell(ws.getCell(`F${r}`), { align: 'left' });
    styleDataCell(ws.getCell(`G${r}`), { align: 'center', numFmt: '0%' });
    styleDataCell(ws.getCell(`H${r}`), { align: 'center', numFmt: '0%' });

    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const cAct = 9 + mIdx * 3;
      const cAch = cAct + 1;
      const cVal = cAct + 2;
      const actL = colLetter(cAct);
      const achL = colLetter(cAch);
      const mSup = getMonthSupportData(manualKPIs, shPic, year, MONTHS[mIdx]);
      const scoreVal = mSup?.behavior?.[b.key];
      const hasVal = typeof scoreVal === 'number' && scoreVal > 0;
      const bg = hasVal ? COLOR_DATA_BG : COLOR_EMPTY_SLOT_BG;

      ws.getCell(r, cAct).value = hasVal ? scoreVal / 100 : '';
      ws.getCell(r, cAch).value = { formula: `IF(${actL}${r}="","",MIN(1,${actL}${r}/$H${r}))` };
      ws.getCell(r, cVal).value = { formula: `IF(${achL}${r}="","",${achL}${r}*$G${r}*$D$28*100)` };

      styleDataCell(ws.getCell(r, cAct), { align: 'center', bg, numFmt: '0.0%' });
      styleDataCell(ws.getCell(r, cAch), { align: 'center', bg, numFmt: '0.0%' });
      styleDataCell(ws.getCell(r, cVal), { align: 'center', bg, numFmt: '0.00', bold: true });
    }
  });

  // Total Row 33
  ws.mergeCells('B33:H33');
  ws.getCell('B33').value = 'TOTAL SCORE (Goals 80% + Behavior 20%)';
  for (let c = 2; c <= 8; c++) styleHeaderCell(ws.getCell(33, c), COLOR_TOTAL_BG, CLEAN_TOTAL_BORDER);
  ws.getCell('B33').alignment = { vertical: 'middle', horizontal: 'left' };
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const cAct = 9 + mIdx * 3;
    const cVal = cAct + 2;
    const valL = colLetter(cVal);
    ws.mergeCells(33, cAct, 33, cVal);
    const tCell = ws.getCell(33, cAct);
    tCell.value = { formula: `SUM(${valL}13:${valL}32)` };
    styleHeaderCell(tCell, COLOR_TOTAL_BG, CLEAN_TOTAL_BORDER);
    tCell.numFmt = '0.00';
    styleHeaderCell(ws.getCell(33, cAct + 1), COLOR_TOTAL_BG, CLEAN_TOTAL_BORDER);
    styleHeaderCell(ws.getCell(33, cVal), COLOR_TOTAL_BG, CLEAN_TOTAL_BORDER);
  }
  ws.getRow(33).height = 24;

  // Legend & 2-party Approval Block (rows 36–47)
  styleCleanSectionTitleRow(ws, 36, 2, 17, 'LEGENDA WARNA', {
    fontSize: FONT_SIZE,
    rowHeight: 19,
  });
  const legends = [
    { row: 37, bg: COLOR_DEFAULT100_BG, text: 'Krem Lembut — Nilai Default 100% Sem 2 (1C Acceptance, 3A Sistem Compliance, 3B Report Accuracy) — Mohon verifikasi aktual' },
    { row: 38, bg: COLOR_EMPTY_SLOT_BG, text: 'Abu-Putih Lembut — Slot Input Kosong (Belum ada data: Cost Jul–Des, Absensi/Improv/Culinary/Penyelarasan Jul–Des, SLA Okt–Des, Audit Q3–Q4)' },
    { row: 39, bg: COLOR_ONGOING_BG, text: 'Hijau Pastel — Slot Dinamis On-Going Des (Cukup isi Tgl Closed di Kolom BA Tabel 1A — seluruh perhitungan otomatis update)' },
    { row: 40, bg: COLOR_DELAY_BG, text: 'Merah Muda Pastel — Pencapaian <85% / Delay Internal PR / Keterlambatan / Revisi >= 3x' },
  ];
  legends.forEach((lg) => {
    styleDataCell(ws.getCell(`B${lg.row}`), { bg: lg.bg, align: 'center' });
    ws.mergeCells(`C${lg.row}:Q${lg.row}`);
    ws.getCell(`C${lg.row}`).value = lg.text;
    ws.getCell(`C${lg.row}`).font = { name: FONT_NAME, size: 8.5, color: { argb: MTPP_EXCEL_THEME.textMuted } };
    ws.getCell(`C${lg.row}`).alignment = { vertical: 'middle', horizontal: 'left' };
    ws.getRow(lg.row).height = Math.max(ws.getRow(lg.row).height || 0, 18);
  });

  const sigRow = 42;
  const sigBlocks: Array<{ c1: number; c2: number; title: string; name: string; role: string }> = [
    { c1: 3, c2: 6, title: 'Dibuat Oleh,', name: fullName, role: 'Sec. Head Product Research' },
    { c1: 9, c2: 14, title: 'Disetujui Oleh,', name: managerName, role: 'Manager Product Research' },
  ];
  sigBlocks.forEach(({ c1, c2, title, name, role }) => {
    safeMergeCells(ws, sigRow, c1, sigRow, c2);
    safeMergeCells(ws, sigRow + 4, c1, sigRow + 4, c2);
    safeMergeCells(ws, sigRow + 5, c1, sigRow + 5, c2);
    const tCell = ws.getCell(sigRow, c1);
    tCell.value = title;
    tCell.font = { name: FONT_NAME, size: FONT_SIZE, bold: true, color: { argb: COLOR_TITLE_TEXT } };
    tCell.alignment = { vertical: 'middle', horizontal: 'center' };

    const nCell = ws.getCell(sigRow + 4, c1);
    nCell.value = name;
    nCell.font = { name: FONT_NAME, size: FONT_SIZE, bold: true, underline: true, color: { argb: COLOR_TITLE_TEXT } };
    nCell.alignment = { vertical: 'middle', horizontal: 'center' };

    const rCell = ws.getCell(sigRow + 5, c1);
    rCell.value = role;
    rCell.font = { name: FONT_NAME, size: 8.5, color: { argb: MTPP_EXCEL_THEME.textMuted } };
    rCell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  ws.getRow(sigRow).height = Math.max(ws.getRow(sigRow).height || 0, 19);
  ws.getRow(sigRow + 4).height = Math.max(ws.getRow(sigRow + 4).height || 0, 19);
  ws.getRow(sigRow + 5).height = Math.max(ws.getRow(sigRow + 5).height || 0, 18);

  // Exact Column Widths per Rifky's specification
  const widths: Record<number, number> = {
    1: 2.5,
    2: 5.0,
    3: 14.0,
    4: 10.0,
    5: 5.0,
    6: 38.0,
    7: 11.0,
    8: 9.0,
    45: 3.0, // AS
    46: 3.0, // AT
    47: 7.0, // AU
    48: 46.0, // AV
    49: 20.0, // AW
    50: 24.0, // AX
    51: 16.0, // AY
    52: 17.0, // AZ
    53: 15.0, // BA
    54: 13.0, // BB
    55: 14.0, // BC
    56: 16.0, // BD
    57: 16.0, // BE
    58: 16.0, // BF
    59: 16.0, // BG
    60: 42.0, // BH
  };
  for (let m = 0; m < 12; m++) {
    widths[9 + m * 3] = 8.5;
    widths[10 + m * 3] = 8.0;
    widths[11 + m * 3] = 7.5;
  }
  Object.entries(widths).forEach(([c, w]) => {
    ws.getColumn(Number(c)).width = w;
  });

  ws.pageSetup = {
    orientation: 'landscape',
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
  };

  sanitizeWorkbookForExport(wb);
  const safeName = fullName.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const filename = `IPP_PR_RTL_SH_${year}_${safeName}.xlsx`;
  return { workbook: wb, filename };
}

export async function exportRtlSectionHeadIPPToExcel(
  options: RtlSectionHeadExportOptions
): Promise<string> {
  const { workbook, filename } = await buildRtlSectionHeadIPPWorkbook(options);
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
