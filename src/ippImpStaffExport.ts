import ExcelJS from 'exceljs';
import {
  CostTrialEntry,
  EmployeeSupportData,
  ImpReportAccuracyEntry,
  ImpSensoryEntry,
  KaizenEntry,
  Project,
  SLAEntry,
  UserAccount,
} from './types';
import { MONTHS, getMonthSupportData, isValidISODate } from './utils';
import { IPP_MONTHS_ID, writeSynergyMetaSheet } from './ippHelpers';
import {
  IMP_COMPLIANCE_STAGES,
  ImpResolvedProject,
  buildImpStaffMonthlyKPI,
  getImpSensoryIndex,
  resolveImpQuarterlyAuditRatios,
  resolveImpReportAccuracyEntriesForMonth,
  resolveImpSensoryEntriesForMonth,
  selectImpStaffClosedProjects,
} from './impStaffKpi';

import {
  CLEAN_THIN_BORDER,
  CLEAN_TOTAL_BORDER,
  MTPP_EXCEL_THEME,
} from './ippExcelTheme';

export interface ImpStaffIPPExportOptions {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  picKey: string;
  year: string;
  upToMonth: number;
  employee?: UserAccount;
  teamUsers?: UserAccount[];
}

export interface ImpStaffIPPExportResult {
  buffer: ArrayBuffer;
  filename: string;
  sheetNames: string[];
  projectCount: number;
  sensoryCount: number;
  reportDocCount: number;
}

const FONT_NAME = MTPP_EXCEL_THEME.fontName;
const NAVY_DARK = MTPP_EXCEL_THEME.textTitle;
const HEADER_BLUE = MTPP_EXCEL_THEME.headerBg;
const NAVY_SUB = MTPP_EXCEL_THEME.sectionStripBg;
const TEAL_BANNER = MTPP_EXCEL_THEME.sectionStripBg;
const AMBER_BANNER = MTPP_EXCEL_THEME.sectionStripBg;
const GREEN_TAB = MTPP_EXCEL_THEME.headerBg;
const ROW_ZEBRA = MTPP_EXCEL_THEME.dataWhite;
const ROW_WHITE = MTPP_EXCEL_THEME.dataWhite;
const ROW_SUBTOTAL = MTPP_EXCEL_THEME.totalBg;
const ROW_GROUP = MTPP_EXCEL_THEME.sectionStripBg;
const ROW_SECTION = MTPP_EXCEL_THEME.sectionStripBg;
const ROW_PROJ_HDR = MTPP_EXCEL_THEME.subGroupBg;
const ROW_CREAM = MTPP_EXCEL_THEME.emptySlotBg;
const ROW_AMBER_SOFT = MTPP_EXCEL_THEME.default100Bg;
const ROW_META = MTPP_EXCEL_THEME.metaBg;
const TEXT_DARK = MTPP_EXCEL_THEME.textDark;
const TEXT_MUTED = MTPP_EXCEL_THEME.textMuted;
const TEXT_GREEN = MTPP_EXCEL_THEME.textGreen;
const TEXT_AMBER = MTPP_EXCEL_THEME.textAmber;
const TEXT_RED = MTPP_EXCEL_THEME.textRed;

const THIN_BORDER: Partial<ExcelJS.Borders> = CLEAN_THIN_BORDER;

const MED_BOTTOM_NAVY: Partial<ExcelJS.Borders> = CLEAN_TOTAL_BORDER;

const MONTH_DROPDOWN_LIST = `"${IPP_MONTHS_ID.join(',')}"`;
const SENSORY_DROPDOWN_LIST =
  '"Sama dengan Standar,Lebih baik dari standar,Tersedia hasil analisa,Tidak sama dengan standar"';
const SHORT_MONTHS_SCORECARD = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function fillSolid(argb: string): ExcelJS.Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function isoToExcelDate(iso?: string): Date | string {
  if (!iso || !isValidISODate(iso)) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function scoreColorForRatio(ratio: number | null): string {
  if (ratio === null) return TEXT_MUTED;
  if (ratio >= 1) return TEXT_GREEN;
  if (ratio >= 0.8) return TEXT_AMBER;
  return TEXT_RED;
}

function styleRange(
  ws: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  style: {
    fill?: string;
    font?: Partial<ExcelJS.Font>;
    alignment?: Partial<ExcelJS.Alignment>;
    border?: Partial<ExcelJS.Borders>;
    numFmt?: string;
  }
) {
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      const cell = ws.getCell(r, c);
      if (style.fill) cell.fill = fillSolid(style.fill);
      if (style.font) cell.font = { name: FONT_NAME, size: 9, color: { argb: TEXT_DARK }, ...style.font };
      if (style.alignment) cell.alignment = style.alignment;
      if (style.border) cell.border = style.border;
      if (style.numFmt) cell.numFmt = style.numFmt;
    }
  }
}

function colLetter(colNum: number): string {
  let n = colNum;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildImpFilename(
  employee: UserAccount | undefined,
  picKey: string,
  year: string,
  upToMonth: number
): string {
  const nikPart = employee?.nik?.trim() ? `${employee.nik.trim()}_-_` : '';
  const namePart = (employee?.fullName || picKey || 'IMP_STAFF')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const endMonthLabel =
    SHORT_MONTHS_SCORECARD[Math.max(0, Math.min(11, upToMonth - 1))].toUpperCase();
  return `IPP_${nikPart}${namePart}_-_PR_-_SR_STAFF_-_JAN-${endMonthLabel}_${year}.xlsx`;
}

function formatKaizenNarrativeCell(entries: KaizenEntry[]): string {
  const valid = entries.filter((k) => k.desc.trim().length > 0);
  if (valid.length === 0) return '';
  return valid
    .map((k) => {
      const parts: string[] = [];
      if (k.contoh?.trim()) {
        parts.push(`Contoh : ${k.contoh.trim()}`);
      }
      parts.push(`Improvement : ${k.desc.trim()}`);
      const tujuanText = k.tujuan?.trim() || k.impact?.trim() || '';
      if (tujuanText) {
        parts.push(`Tujuan : ${tujuanText}`);
      }
      return parts.join('\n');
    })
    .join('\n\n');
}

function buildSheetBanner(
  ws: ExcelJS.Worksheet,
  title: string,
  subtitle: string,
  lastCol = 12,
  _bannerFill = HEADER_BLUE
) {
  ws.mergeCells(2, 2, 2, lastCol);
  const titleCell = ws.getCell(2, 2);
  titleCell.value = title;
  styleRange(ws, 2, 2, 2, lastCol, {
    fill: ROW_WHITE,
    font: { size: 12, bold: true, color: { argb: NAVY_DARK } },
    alignment: { vertical: 'middle', horizontal: 'left' },
  });
  ws.getRow(2).height = 24;

  ws.mergeCells(3, 2, 3, lastCol);
  const subCell = ws.getCell(3, 2);
  subCell.value = subtitle;
  styleRange(ws, 3, 2, 3, lastCol, {
    fill: ROW_WHITE,
    font: { size: 8.5, italic: true, color: { argb: TEXT_MUTED } },
    alignment: { vertical: 'middle', horizontal: 'left', wrapText: true },
  });
  ws.getRow(3).height = 19;
}

function buildTableHeaderBanner(
  ws: ExcelJS.Worksheet,
  row: number,
  title: string,
  definition: string,
  headers: string[],
  _bannerFill = NAVY_SUB
): number {
  ws.mergeCells(row, 2, row, 12);
  ws.getCell(row, 2).value = title;
  styleRange(ws, row, 2, row, 12, {
    fill: ROW_SECTION,
    font: { size: 10, bold: true, color: { argb: NAVY_DARK } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
    border: THIN_BORDER,
  });
  ws.getRow(row).height = 21;

  ws.mergeCells(row + 1, 2, row + 1, 12);
  ws.getCell(row + 1, 2).value = definition;
  styleRange(ws, row + 1, 2, row + 1, 12, {
    fill: ROW_WHITE,
    font: { size: 8, italic: true, color: { argb: TEXT_MUTED } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true },
  });
  ws.getRow(row + 1).height = 19;

  const hdrRow = row + 2;
  headers.forEach((h, idx) => {
    const cell = ws.getCell(hdrRow, 2 + idx);
    cell.value = h;
    cell.fill = fillSolid(HEADER_BLUE);
    cell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: NAVY_DARK } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });
  ws.getRow(hdrRow).height = 28;
  return hdrRow + 1;
}

function resolveApprovers(
  employee: UserAccount | undefined,
  teamUsers: UserAccount[] = []
): { sectionHeadName: string; sectionHeadTitle: string; managerName: string; managerTitle: string } {
  const sh = teamUsers.find(
    (u) => u.role === 'Section Head' && u.section === (employee?.section || 'IMP') && u.status !== 'inactive'
  );
  const mgr = teamUsers.find((u) => u.role === 'Manager R&D' && u.status !== 'inactive');
  return {
    sectionHeadName: sh?.fullName || 'Sekar Indraswari',
    sectionHeadTitle:
      sh?.section === 'IMP' ? 'Product Improvement Section Head' : sh?.title || 'Product Improvement Section Head',
    managerName: mgr?.fullName ? mgr.fullName.replace('Fridahni', 'F.') : 'Diyah Tantri F.',
    managerTitle: 'Manager Product Research',
  };
}

/**
 * Generates the official 6-sheet IMP PPRI Excel workbook (`Opsi A` with live cross-sheet formulas),
 * matching Rubiyatun's 2026 IPP R_02 structure:
 * 1. `IPP Sr Staff {year}` (Scorecard S1 & S2 + Pengesahan)
 * 2. `1. Quality of PPRI` (A. Benefit master, B. Uji Beda & Hedonik, C. Speed)
 * 3. `2. Productivity & Imp. Level` (A. Productivity COUNTIFS, B. Kaizen, C. SLA)
 * 4. `3. Maintaining PPRI System Std.` (A. Sistem Compliance 12 SOP, B1. Timeline, B2. Report Acc, C. Audit Q1–Q4)
 * 5. `Cost Trial` (Monthly blocks + REKAP COST TRIAL)
 * 6. `Improvement` (Horizontal Tabel Kaizen Jan–Des)
 */
export async function buildImpStaffIPPWorkbook(
  options: ImpStaffIPPExportOptions
): Promise<ImpStaffIPPExportResult> {
  const { projects, manualKPIs, picKey, year, employee, teamUsers = [] } = options;
  const normPic = picKey.trim().toUpperCase();
  const clampedCutoff = Math.max(1, Math.min(12, Math.round(options.upToMonth || 12)));
  const displayName = employee?.fullName || normPic;
  const displayTitle = employee?.title || 'Improvement Research Sr. Staff';
  const displayNik = employee?.nik?.trim() || '-';
  const shortPicLabel = employee?.username
    ? employee.username.charAt(0).toUpperCase() + employee.username.slice(1)
    : normPic;

  // Build KPI model across all 12 months (respecting upToMonth by slicing projects/support where appropriate)
  const closedProjects = selectImpStaffClosedProjects(projects, normPic, year, clampedCutoff);
  const kpiByMonth = buildImpStaffMonthlyKPI(
    closedProjects.map((c) => c.project),
    normPic,
    manualKPIs,
    year,
    MONTHS
  );
  const quarterAuditRatios = resolveImpQuarterlyAuditRatios(manualKPIs, normPic, year);

  const projectsByMonth: ImpResolvedProject[][] = Array.from({ length: 12 }, () => []);
  closedProjects.forEach((item) => {
    projectsByMonth[item.monthIndex].push(item);
  });

  // Build master list of rows for Sheet 1 Tabel A (1 row per closed project; empty months get 1 blank cream slot; Dec gets 3 blank cream slots if empty)
  interface ProjectSlot {
    monthIdx: number;
    monthNameId: string;
    resolved: ImpResolvedProject | null;
    sheet1Row: number;
    seqNo: number;
  }
  const projectSlots: ProjectSlot[] = [];
  let seqCounter = 1;
  for (let m = 0; m < 12; m++) {
    const mProjs = projectsByMonth[m];
    if (mProjs.length > 0) {
      mProjs.forEach((resolved) => {
        projectSlots.push({
          monthIdx: m,
          monthNameId: IPP_MONTHS_ID[m],
          resolved,
          sheet1Row: 0,
          seqNo: seqCounter++,
        });
      });
    } else {
      const emptyCount = m === 11 ? 3 : 1;
      for (let k = 0; k < emptyCount; k++) {
        projectSlots.push({
          monthIdx: m,
          monthNameId: IPP_MONTHS_ID[m],
          resolved: null,
          sheet1Row: 0,
          seqNo: seqCounter++,
        });
      }
    }
  }

  // Sensory slots (Sheet 1 Tabel B)
  interface SensorySlot {
    monthIdx: number;
    monthNameId: string;
    entry: ImpSensoryEntry | null;
    seqNo: number;
  }
  const sensorySlots: SensorySlot[] = [];
  let sensSeq = 1;
  let totalSensoryCount = 0;
  for (let m = 0; m < 12; m++) {
    const mData = m < clampedCutoff ? getMonthSupportData(manualKPIs, normPic, year, MONTHS[m]) : undefined;
    const entries = m < clampedCutoff ? resolveImpSensoryEntriesForMonth(mData, projectsByMonth[m]) : [];
    totalSensoryCount += entries.length;
    if (entries.length > 0) {
      entries.forEach((entry) => {
        sensorySlots.push({
          monthIdx: m,
          monthNameId: IPP_MONTHS_ID[m],
          entry,
          seqNo: sensSeq++,
        });
      });
      if (m === 11 && entries.length < 3) {
        for (let k = entries.length; k < 3; k++) {
          sensorySlots.push({
            monthIdx: m,
            monthNameId: IPP_MONTHS_ID[m],
            entry: null,
            seqNo: sensSeq++,
          });
        }
      }
    } else {
      const emptyCount = m === 11 ? 3 : 1;
      for (let k = 0; k < emptyCount; k++) {
        sensorySlots.push({
          monthIdx: m,
          monthNameId: IPP_MONTHS_ID[m],
          entry: null,
          seqNo: sensSeq++,
        });
      }
    }
  }

  // SLA slots (Sheet 2 Tabel C)
  interface SlaSlot {
    monthIdx: number;
    monthNameId: string;
    entry: SLAEntry | null;
    seqNo: number;
  }
  const slaSlots: SlaSlot[] = [];
  let slaSeq = 1;
  for (let m = 0; m < 12; m++) {
    const mData = m < clampedCutoff ? getMonthSupportData(manualKPIs, normPic, year, MONTHS[m]) : undefined;
    const entries = (mData?.slaEntries || []).filter((s) => s.desc.trim().length > 0);
    if (entries.length > 0) {
      entries.forEach((entry) => {
        slaSlots.push({ monthIdx: m, monthNameId: IPP_MONTHS_ID[m], entry, seqNo: slaSeq++ });
      });
      if (m === 11 && entries.length < 3) {
        for (let k = entries.length; k < 3; k++) {
          slaSlots.push({ monthIdx: m, monthNameId: IPP_MONTHS_ID[m], entry: null, seqNo: slaSeq++ });
        }
      }
    } else {
      const emptyCount = m === 11 ? 3 : 1;
      for (let k = 0; k < emptyCount; k++) {
        slaSlots.push({ monthIdx: m, monthNameId: IPP_MONTHS_ID[m], entry: null, seqNo: slaSeq++ });
      }
    }
  }

  // Report Accuracy slots (Sheet 3 Tabel B2)
  interface ReportSlot {
    monthIdx: number;
    monthNameId: string;
    entry: ImpReportAccuracyEntry | null;
    seqNo: number;
  }
  const reportSlots: ReportSlot[] = [];
  let repSeq = 1;
  let totalReportDocCount = 0;
  for (let m = 0; m < 12; m++) {
    const mData = m < clampedCutoff ? getMonthSupportData(manualKPIs, normPic, year, MONTHS[m]) : undefined;
    const entries =
      m < clampedCutoff ? resolveImpReportAccuracyEntriesForMonth(mData, projectsByMonth[m]) : [];
    totalReportDocCount += entries.length;
    if (entries.length > 0) {
      entries.forEach((entry) => {
        reportSlots.push({ monthIdx: m, monthNameId: IPP_MONTHS_ID[m], entry, seqNo: repSeq++ });
      });
    } else {
      const emptyCount = m === 11 ? 3 : 1;
      for (let k = 0; k < emptyCount; k++) {
        reportSlots.push({ monthIdx: m, monthNameId: IPP_MONTHS_ID[m], entry: null, seqNo: repSeq++ });
      }
    }
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = 'HokBen R&D Synergy 2.0';
  wb.created = new Date();

  const scorecardSheetName = `IPP Sr Staff ${year}`.slice(0, 31);
  const s1Name = '1. Quality of PPRI';
  const s2Name = '2. Productivity & Imp. Level';
  const s3Name = '3. Maintaining PPRI System Std.';
  const s4Name = 'Cost Trial';
  const s5Name = 'Improvement';

  const wsScore = wb.addWorksheet(scorecardSheetName, {
    properties: { tabColor: { argb: HEADER_BLUE } },
    views: [{ zoomScale: 85, showGridLines: true }],
  });
  const wsS1 = wb.addWorksheet(s1Name, {
    properties: { tabColor: { argb: 'FFBDD7EE' } },
    views: [{ zoomScale: 90, showGridLines: true }],
  });
  const wsS2 = wb.addWorksheet(s2Name, {
    properties: { tabColor: { argb: 'FFBDD7EE' } },
    views: [{ zoomScale: 90, showGridLines: true }],
  });
  const wsS3 = wb.addWorksheet(s3Name, {
    properties: { tabColor: { argb: 'FFBDD7EE' } },
    views: [{ zoomScale: 90, showGridLines: true }],
  });
  const wsCost = wb.addWorksheet(s4Name, {
    properties: { tabColor: { argb: 'FFD9E1F2' } },
    views: [{ zoomScale: 90, showGridLines: true }],
  });
  const wsImp = wb.addWorksheet(s5Name, {
    properties: { tabColor: { argb: 'FFD9E1F2' } },
    views: [{ zoomScale: 60, showGridLines: true }],
  });

  // Track exact cell refs (column L) for Opsi A direct links into Scorecard
  const refBenefit: string[] = Array(12).fill('');
  const refSensory: string[] = Array(12).fill('');
  const refSpeed: string[] = Array(12).fill('');
  const refProd: string[] = Array(12).fill('');
  const refImp: string[] = Array(12).fill('');
  const refSla: string[] = Array(12).fill('');
  const refComp: string[] = Array(12).fill('');
  const refTimeline: string[] = Array(12).fill('');
  const refReport: string[] = Array(12).fill('');
  const refDoc: string[] = Array(12).fill('');

  // =========================================================================
  // SHEET 2: 1. Quality of PPRI
  // =========================================================================
  wsS1.columns = [
    { width: 2.5 },
    { width: 5.5 },
    { width: 12.5 },
    { width: 46 },
    { width: 9 },
    { width: 16 },
    { width: 22 },
    { width: 10.5 },
    { width: 8.5 },
    { width: 13 },
    { width: 38 },
    { width: 14 },
  ];
  buildSheetBanner(
    wsS1,
    `1. QUALITY OF PRODUCT & PROCESS RESEARCH IMPROVEMENT (PPRI) — ${displayName.toUpperCase()} (${year})`,
    `Panduan Opsi A: Input daftar project baru di Tabel A (Benefit). Tabel C (Speed), Produktivitas, Sistem Compliance, Timeline Accuracy, & Cost Trial menarik nama project secara otomatis. Kolom L (Act Performance) ditarik langsung ke dashboard ${scorecardSheetName}.`
  );

  // --- Tabel A: Benefit ---
  const benStartRow = buildTableHeaderBanner(
    wsS1,
    5,
    'A. BENEFIT OF PRODUCT & PROCESS RESEARCH IMPROVEMENT (ACCEPTANCE LEVEL) — [MASTER INPUT DAFTAR PROJECT]',
    'Definisi: Manfaat atau keuntungan yang didapatkan dari implementasi product & process research improvement. Standar: minimal 1 closed project/bulan. Baris krem = slot kosong siap isi.',
    [
      'No',
      'Bulan',
      'Nama Project / Indikator\n(Input Utama)',
      'PIC',
      'Std/Target\n(Proj/Bln)',
      'Status\nClosed',
      '%-Ach\n(Item)',
      'Indeks\n(Item)',
      'Achievement\nper bulan',
      'Keterangan / Keputusan',
      'Act Performance\n(YTD)',
    ]
  );

  let curRow = benStartRow;
  const benMonthBounds: { start: number; end: number }[] = Array.from({ length: 12 }, () => ({
    start: 0,
    end: 0,
  }));

  projectSlots.forEach((slot) => {
    slot.sheet1Row = curRow;
    if (benMonthBounds[slot.monthIdx].start === 0) benMonthBounds[slot.monthIdx].start = curRow;
    benMonthBounds[slot.monthIdx].end = curRow;

    const isEmpty = !slot.resolved;
    const rowFill = isEmpty ? ROW_CREAM : slot.seqNo % 2 === 0 ? ROW_ZEBRA : ROW_WHITE;
    wsS1.getCell(curRow, 2).value = slot.seqNo;
    wsS1.getCell(curRow, 3).value = slot.monthNameId;
    wsS1.getCell(curRow, 4).value = slot.resolved ? slot.resolved.project.namaProject : '';
    wsS1.getCell(curRow, 5).value = shortPicLabel;
    wsS1.getCell(curRow, 6).value = 1;
    wsS1.getCell(curRow, 7).value = slot.resolved ? 'Closed' : '';
    wsS1.getCell(curRow, 8).value = {
      formula: `IF(D${curRow}="","",1)`,
      result: slot.resolved ? 1 : '',
    };
    wsS1.getCell(curRow, 9).value = {
      formula: `IF(D${curRow}="","",IF(H${curRow}>=1,1,0))`,
      result: slot.resolved ? 1 : '',
    };
    wsS1.getCell(curRow, 11).value = slot.resolved
      ? slot.resolved.project.benefitResult || slot.resolved.project.notes || 'Project di closed'
      : '';

    styleRange(wsS1, curRow, 2, curRow, 12, {
      fill: rowFill,
      font: { size: 9 },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', wrapText: true },
    });
    wsS1.getCell(curRow, 2).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 3).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 5).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 6).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 6).numFmt = '0';
    wsS1.getCell(curRow, 7).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 8).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 8).numFmt = '0%';
    wsS1.getCell(curRow, 9).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 9).numFmt = '0';
    wsS1.getRow(curRow).height = isEmpty ? 21 : 40;

    wsS1.getCell(curRow, 3).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [MONTH_DROPDOWN_LIST],
    };
    curRow++;
  });
  const benEndRow = curRow - 1;

  for (let m = 0; m < 12; m++) {
    const { start, end } = benMonthBounds[m];
    if (!start) continue;
    const metric = kpiByMonth[MONTHS[m]].metrics.benefit;
    const mRatio = metric.monthlyPct !== null ? metric.monthlyPct / 100 : null;
    const yRatio = metric.actualPct !== null ? metric.actualPct / 100 : null;
    if (end > start) {
      wsS1.mergeCells(start, 10, end, 10);
      wsS1.mergeCells(start, 12, end, 12);
    }
    const jCell = wsS1.getCell(start, 10);
    jCell.value = {
      formula: `IF(COUNT(I${start}:I${end})=0,"",IF(SUM(I${start}:I${end})>=1,1,0))`,
      result: mRatio !== null ? mRatio : '',
    };
    jCell.alignment = { vertical: 'middle', horizontal: 'center' };
    jCell.numFmt = '0.0%';
    jCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(mRatio) } };
    jCell.fill = fillSolid(mRatio === null ? ROW_CREAM : ROW_ZEBRA);

    const lCell = wsS1.getCell(start, 12);
    lCell.value = {
      formula: `IF(J${start}="","",AVERAGE($J$${benStartRow}:J${start}))`,
      result: yRatio !== null ? yRatio : '',
    };
    lCell.alignment = { vertical: 'middle', horizontal: 'center' };
    lCell.numFmt = '0.0%';
    lCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(yRatio) } };
    lCell.fill = fillSolid(yRatio === null ? ROW_CREAM : ROW_GROUP);
    refBenefit[m] = `'${s1Name}'!L${start}`;
  }

  wsS1.mergeCells(curRow, 2, curRow, 12);
  wsS1.getCell(curRow, 2).value =
    'Keterangan: Standar/Target 1 = Tersedia minimal 1 closed project yang menghasilkan benefit/keputusan LHP pada bulan berjalan; 0 = Tidak ada.';
  styleRange(wsS1, curRow, 2, curRow, 12, {
    font: { size: 8, italic: true, color: { argb: TEXT_MUTED } },
    alignment: { vertical: 'middle', horizontal: 'left' },
  });
  wsS1.getRow(curRow).height = 18;
  curRow += 2;

  // --- Tabel B: Uji Beda & Uji Mutu Hedonik ---
  const sensStartRow = buildTableHeaderBanner(
    wsS1,
    curRow,
    'B. UJI BEDA DAN UJI MUTU HEDONIK LEVEL',
    'Definisi: Hasil uji organoleptik atas sampel standar vs improvement. Indeks = 1 jika Sama dengan Standar / Lebih baik dari standar / Tersedia hasil analisa; Indeks = 0 jika Tidak sama dengan standar.',
    [
      'No',
      'Bulan',
      'Nama Project / Sampel Uji',
      'PIC',
      'Standard / Target',
      'Hasil Uji\n(Dropdown)',
      '%-Ach',
      'Indeks',
      'Achievement\nper bulan',
      'Keterangan Hasil Panel',
      'Act Performance\n(YTD)',
    ]
  );

  curRow = sensStartRow;
  const sensMonthBounds: { start: number; end: number }[] = Array.from({ length: 12 }, () => ({
    start: 0,
    end: 0,
  }));

  sensorySlots.forEach((slot) => {
    if (sensMonthBounds[slot.monthIdx].start === 0) sensMonthBounds[slot.monthIdx].start = curRow;
    sensMonthBounds[slot.monthIdx].end = curRow;

    const isEmpty = !slot.entry;
    const rowFill = isEmpty ? ROW_CREAM : slot.seqNo % 2 === 0 ? ROW_ZEBRA : ROW_WHITE;
    const idxVal = slot.entry ? getImpSensoryIndex(slot.entry.result) : null;

    wsS1.getCell(curRow, 2).value = slot.seqNo;
    wsS1.getCell(curRow, 3).value = slot.monthNameId;
    wsS1.getCell(curRow, 4).value = slot.entry ? slot.entry.testName : '';
    wsS1.getCell(curRow, 5).value = shortPicLabel;
    wsS1.getCell(curRow, 6).value = 'Sama atau Lebih Baik dari Standar';
    wsS1.getCell(curRow, 7).value = slot.entry ? slot.entry.result : '';
    wsS1.getCell(curRow, 8).value = {
      formula: `IF(G${curRow}="","",IF(OR(LOWER(TRIM(G${curRow}))="sama dengan standar",LOWER(TRIM(G${curRow}))="lebih baik dari standar",LOWER(TRIM(G${curRow}))="tersedia hasil analisa"),1,0))`,
      result: idxVal !== null ? idxVal : '',
    };
    wsS1.getCell(curRow, 9).value = {
      formula: `IF(H${curRow}="","",H${curRow})`,
      result: idxVal !== null ? idxVal : '',
    };
    wsS1.getCell(curRow, 11).value = slot.entry?.note || '';

    styleRange(wsS1, curRow, 2, curRow, 12, {
      fill: rowFill,
      font: { size: 9 },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', wrapText: true },
    });
    wsS1.getCell(curRow, 2).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 3).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 5).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 6).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 7).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    wsS1.getCell(curRow, 8).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 8).numFmt = '0%';
    wsS1.getCell(curRow, 9).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 9).numFmt = '0';
    wsS1.getRow(curRow).height = isEmpty ? 21 : 46;

    wsS1.getCell(curRow, 3).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [MONTH_DROPDOWN_LIST],
    };
    wsS1.getCell(curRow, 7).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [SENSORY_DROPDOWN_LIST],
    };
    curRow++;
  });

  for (let m = 0; m < 12; m++) {
    const { start, end } = sensMonthBounds[m];
    if (!start) continue;
    const metric = kpiByMonth[MONTHS[m]].metrics.sensory;
    const mRatio = metric.monthlyPct !== null ? metric.monthlyPct / 100 : null;
    const yRatio = metric.actualPct !== null ? metric.actualPct / 100 : null;
    if (end > start) {
      wsS1.mergeCells(start, 10, end, 10);
      wsS1.mergeCells(start, 12, end, 12);
    }
    const jCell = wsS1.getCell(start, 10);
    jCell.value = {
      formula: `IF(COUNT(I${start}:I${end})=0,"",AVERAGE(I${start}:I${end}))`,
      result: mRatio !== null ? mRatio : '',
    };
    jCell.alignment = { vertical: 'middle', horizontal: 'center' };
    jCell.numFmt = '0.0%';
    jCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(mRatio) } };
    jCell.fill = fillSolid(mRatio === null ? ROW_CREAM : ROW_ZEBRA);

    const lCell = wsS1.getCell(start, 12);
    lCell.value = {
      formula: `IF(J${start}="","",AVERAGE($J$${sensStartRow}:J${start}))`,
      result: yRatio !== null ? yRatio : '',
    };
    lCell.alignment = { vertical: 'middle', horizontal: 'center' };
    lCell.numFmt = '0.0%';
    lCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(yRatio) } };
    lCell.fill = fillSolid(yRatio === null ? ROW_CREAM : ROW_GROUP);
    refSensory[m] = `'${s1Name}'!L${start}`;
  }

  wsS1.mergeCells(curRow, 2, curRow, 12);
  wsS1.getCell(curRow, 2).value =
    'Keterangan: Pilih Hasil Uji lewat dropdown kolom G. Rata-rata bulanan (J) & Act Performance YTD (L) otomatis memperbarui saat baris tambahan diisi.';
  styleRange(wsS1, curRow, 2, curRow, 12, {
    font: { size: 8, italic: true, color: { argb: TEXT_MUTED } },
  });
  wsS1.getRow(curRow).height = 18;
  curRow += 2;

  // --- Tabel C: Speed of PPRI (Auto linked from Tabel A) ---
  const speedStartRow = buildTableHeaderBanner(
    wsS1,
    curRow,
    'C. SPEED OF PRODUCT & PROCESS RESEARCH IMPROVEMENT — [NAMA PROJECT & BULAN OTOMATIS DARI TABEL A]',
    'Definisi: Kecepatan mendapatkan hasil akhir yang disetujui (dalam hari). Indeks = 1 jika Achievement (hari) ≤ Target (hari); 0 jika melebihi target.',
    [
      'No',
      'Bulan\n(Auto)',
      'Nama Project / Indikator\n(Auto dari Tabel A)',
      'PIC\n(Auto)',
      'Std / Target\n(hari)',
      'Achievement\n(hari)',
      '%-Ach\n(Tgt/Ach)',
      'Indeks',
      'Achievement\nper bulan',
      'Keterangan',
      'Act Performance\n(YTD)',
    ]
  );

  curRow = speedStartRow;
  const speedMonthBounds: { start: number; end: number }[] = Array.from({ length: 12 }, () => ({
    start: 0,
    end: 0,
  }));

  projectSlots.forEach((slot) => {
    if (speedMonthBounds[slot.monthIdx].start === 0) speedMonthBounds[slot.monthIdx].start = curRow;
    speedMonthBounds[slot.monthIdx].end = curRow;
    const src = slot.sheet1Row;
    const isEmpty = !slot.resolved;
    const rowFill = isEmpty ? ROW_CREAM : slot.seqNo % 2 === 0 ? ROW_ZEBRA : ROW_WHITE;
    const stdDays = slot.resolved?.stdDays ?? null;
    const actDays = slot.resolved?.actualDays ?? null;
    const achRatio =
      stdDays !== null && actDays !== null
        ? actDays === 0
          ? stdDays >= 0
            ? 1
            : 0
          : stdDays / actDays
        : null;
    const speedIdx = slot.resolved ? slot.resolved.speedIndex : null;

    wsS1.getCell(curRow, 2).value = { formula: `IF(D${src}="","",B${src})`, result: slot.resolved ? slot.seqNo : '' };
    wsS1.getCell(curRow, 3).value = { formula: `IF(D${src}="","",C${src})`, result: slot.resolved ? slot.monthNameId : '' };
    wsS1.getCell(curRow, 4).value = {
      formula: `IF(D${src}="","",D${src})`,
      result: slot.resolved ? slot.resolved.project.namaProject : '',
    };
    wsS1.getCell(curRow, 5).value = { formula: `IF(D${src}="","",E${src})`, result: slot.resolved ? shortPicLabel : '' };
    wsS1.getCell(curRow, 6).value = stdDays !== null ? stdDays : '';
    wsS1.getCell(curRow, 7).value = actDays !== null ? actDays : '';
    wsS1.getCell(curRow, 8).value = {
      formula: `IF(OR(F${curRow}="",G${curRow}=""),"",IF(G${curRow}=0,IF(F${curRow}>=0,1,0),F${curRow}/G${curRow}))`,
      result: achRatio !== null ? achRatio : '',
    };
    wsS1.getCell(curRow, 9).value = {
      formula: `IF(OR(F${curRow}="",G${curRow}=""),"",IF(G${curRow}<=F${curRow},1,0))`,
      result: speedIdx !== null ? speedIdx : '',
    };
    const ketText =
      stdDays !== null && actDays !== null
        ? actDays < stdDays
          ? 'Waktu penyelesaian project lebih cepat dari target'
          : actDays === stdDays
            ? 'Waktu penyelesaian project sesuai dengan target'
            : 'Waktu penyelesaian project melebihi target'
        : '';
    wsS1.getCell(curRow, 11).value = {
      formula: `IF(OR(F${curRow}="",G${curRow}=""),"",IF(G${curRow}<F${curRow},"Waktu penyelesaian project lebih cepat dari target",IF(G${curRow}=F${curRow},"Waktu penyelesaian project sesuai dengan target","Waktu penyelesaian project melebihi target")))`,
      result: ketText,
    };

    styleRange(wsS1, curRow, 2, curRow, 12, {
      fill: rowFill,
      font: { size: 9 },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', wrapText: true },
    });
    wsS1.getCell(curRow, 2).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 3).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 5).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 6).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 6).numFmt = '0';
    wsS1.getCell(curRow, 7).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 7).numFmt = '0';
    wsS1.getCell(curRow, 8).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 8).numFmt = '0%';
    wsS1.getCell(curRow, 9).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS1.getCell(curRow, 9).numFmt = '0';
    wsS1.getRow(curRow).height = isEmpty ? 21 : 38;
    curRow++;
  });

  for (let m = 0; m < 12; m++) {
    const { start, end } = speedMonthBounds[m];
    if (!start) continue;
    const metric = kpiByMonth[MONTHS[m]].metrics.speed;
    const mRatio = metric.monthlyPct !== null ? metric.monthlyPct / 100 : null;
    const yRatio = metric.actualPct !== null ? metric.actualPct / 100 : null;
    if (end > start) {
      wsS1.mergeCells(start, 10, end, 10);
      wsS1.mergeCells(start, 12, end, 12);
    }
    const jCell = wsS1.getCell(start, 10);
    jCell.value = {
      formula: `IF(COUNT(I${start}:I${end})=0,"",AVERAGE(I${start}:I${end}))`,
      result: mRatio !== null ? mRatio : '',
    };
    jCell.alignment = { vertical: 'middle', horizontal: 'center' };
    jCell.numFmt = '0.0%';
    jCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(mRatio) } };
    jCell.fill = fillSolid(mRatio === null ? ROW_CREAM : ROW_ZEBRA);

    const lCell = wsS1.getCell(start, 12);
    lCell.value = {
      formula: `IF(J${start}="","",AVERAGE($J$${speedStartRow}:J${start}))`,
      result: yRatio !== null ? yRatio : '',
    };
    lCell.alignment = { vertical: 'middle', horizontal: 'center' };
    lCell.numFmt = '0.0%';
    lCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(yRatio) } };
    lCell.fill = fillSolid(yRatio === null ? ROW_CREAM : ROW_GROUP);
    refSpeed[m] = `'${s1Name}'!L${start}`;
  }

  // =========================================================================
  // SHEET 3: 2. Productivity & Imp. Level
  // =========================================================================
  wsS2.columns = [
    { width: 2.5 },
    { width: 5.5 },
    { width: 12.5 },
    { width: 48 },
    { width: 9 },
    { width: 14 },
    { width: 14 },
    { width: 10 },
    { width: 8.5 },
    { width: 13 },
    { width: 38 },
    { width: 14 },
  ];
  buildSheetBanner(
    wsS2,
    `2. PRODUCTIVITY & IMPROVEMENT LEVEL — ${displayName.toUpperCase()} (${year})`,
    `Productivity Level menghitung jumlah project closed secara otomatis dari sheet "${s1Name}" (Tabel A). Kolom L (Act Performance) ditarik langsung ke dashboard ${scorecardSheetName}.`
  );

  // --- Tabel A: Productivity Level ---
  const prodStartRow = buildTableHeaderBanner(
    wsS2,
    5,
    `A. PRODUCTIVITY LEVEL — [ACTUAL CLOSED PROJECT OTOMATIS DARI SHEET ${s1Name.toUpperCase()}]`,
    'Definisi: Tingkat produktivitas penyelesaian project per bulan (Main & Additional Project). Target standar: minimal 1 closed project/bulan/personil.',
    [
      'No',
      'Bulan',
      'Indikator',
      'PIC',
      'Std / Target\n(Proj/Bln)',
      'Actual Closed\n(Auto)',
      '%-Ach',
      'Indeks',
      'Achievement\nper bulan',
      'Keterangan (Main vs Additional)',
      'Act Performance\n(YTD)',
    ]
  );

  for (let m = 0; m < 12; m++) {
    const r = prodStartRow + m;
    const mProjs = projectsByMonth[m];
    const count = mProjs.length;
    const mainCount = mProjs.filter((p) => p.project.sheetGroup === 'MAIN').length;
    const addCount = count - mainCount;
    const metric = kpiByMonth[MONTHS[m]].metrics.productivity;
    const mRatio = metric.monthlyPct !== null ? metric.monthlyPct / 100 : null;
    const yRatio = metric.actualPct !== null ? metric.actualPct / 100 : null;
    const rowFill = count === 0 ? ROW_CREAM : m % 2 === 1 ? ROW_ZEBRA : ROW_WHITE;

    wsS2.getCell(r, 2).value = m + 1;
    wsS2.getCell(r, 3).value = IPP_MONTHS_ID[m];
    wsS2.getCell(r, 4).value = 'Jumlah Project Closed per Bulan (Main & Additional Project)';
    wsS2.getCell(r, 5).value = shortPicLabel;
    wsS2.getCell(r, 6).value = 1;
    wsS2.getCell(r, 7).value = {
      formula: `IF(COUNTIFS('${s1Name}'!$C$${benStartRow}:$C$${benEndRow},C${r},'${s1Name}'!$D$${benStartRow}:$D$${benEndRow},"<>")=0,"",COUNTIFS('${s1Name}'!$C$${benStartRow}:$C$${benEndRow},C${r},'${s1Name}'!$D$${benStartRow}:$D$${benEndRow},"<>"))`,
      result: count > 0 ? count : '',
    };
    wsS2.getCell(r, 8).value = { formula: `IF(G${r}="","",G${r}/F${r})`, result: count > 0 ? count : '' };
    wsS2.getCell(r, 9).value = {
      formula: `IF(G${r}="","",IF(G${r}>=F${r},1,0))`,
      result: mRatio !== null ? mRatio : '',
    };
    wsS2.getCell(r, 10).value = { formula: `IF(I${r}="","",I${r})`, result: mRatio !== null ? mRatio : '' };
    wsS2.getCell(r, 11).value =
      count > 0
        ? `Closed project sebanyak ${count} project, terdiri dari:\n${mainCount} Main Project & ${addCount} Additional Project`
        : `Menunggu input closed project ${IPP_MONTHS_ID[m]} ${year}`;
    wsS2.getCell(r, 12).value = {
      formula: `IF(J${r}="","",AVERAGE($J$${prodStartRow}:J${r}))`,
      result: yRatio !== null ? yRatio : '',
    };

    styleRange(wsS2, r, 2, r, 12, {
      fill: rowFill,
      font: { size: 9 },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', wrapText: true },
    });
    wsS2.getCell(r, 2).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 3).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 5).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 6).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 6).numFmt = '0';
    wsS2.getCell(r, 7).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 7).numFmt = '0';
    wsS2.getCell(r, 8).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 8).numFmt = '0%';
    wsS2.getCell(r, 9).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 9).numFmt = '0';
    wsS2.getCell(r, 10).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 10).numFmt = '0.0%';
    wsS2.getCell(r, 10).font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(mRatio) } };
    wsS2.getCell(r, 12).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 12).numFmt = '0.0%';
    wsS2.getCell(r, 12).fill = fillSolid(yRatio === null ? ROW_CREAM : ROW_GROUP);
    wsS2.getCell(r, 12).font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(yRatio) } };
    wsS2.getRow(r).height = count > 0 ? 36 : 24;
    refProd[m] = `'${s2Name}'!L${r}`;
  }

  let s2Row = prodStartRow + 12;
  wsS2.mergeCells(s2Row, 2, s2Row, 12);
  wsS2.getCell(s2Row, 2).value =
    'Keterangan: Standar/Target 1 = Tersedia minimal 1 Closed Project/bulan; 0 = Tidak tersedia. Kolom G terhitung otomatis dari Sheet 1 Tabel A.';
  styleRange(wsS2, s2Row, 2, s2Row, 12, { font: { size: 8, italic: true, color: { argb: TEXT_MUTED } } });
  wsS2.getRow(s2Row).height = 18;
  s2Row += 2;

  // --- Tabel B: Improvement Level (Kaizen) ---
  const kzStartRow = buildTableHeaderBanner(
    wsS2,
    s2Row,
    'B. IMPROVEMENT LEVEL (KAIZEN) — [EVIDENCE TERLAMPIR DI SHEET "Improvement"]',
    'Definisi: Praktek-praktek improvement/Kaizen atau pengembangan kompetensi yang dijalankan tiap bulan. Target standar: minimal 1 Kaizen/bulan/personil.',
    [
      'No',
      'Bulan',
      'Judul / Uraian Improvement (Kaizen)',
      'PIC',
      'Std / Target\n(Kaizen/Bln)',
      'Actual',
      '%-Ach',
      'Indeks',
      'Achievement\nper bulan',
      'Keterangan',
      'Act Performance\n(YTD)',
    ]
  );

  for (let m = 0; m < 12; m++) {
    const r = kzStartRow + m;
    const mData = m < clampedCutoff ? getMonthSupportData(manualKPIs, normPic, year, MONTHS[m]) : undefined;
    const validKz = (mData?.kaizenEntries || []).filter((k) => k.desc.trim().length > 0);
    const hasKz = validKz.length > 0;
    const metric = kpiByMonth[MONTHS[m]].metrics.improvement;
    const mRatio = metric.monthlyPct !== null ? metric.monthlyPct / 100 : null;
    const yRatio = metric.actualPct !== null ? metric.actualPct / 100 : null;
    const rowFill = !hasKz ? ROW_CREAM : m % 2 === 1 ? ROW_ZEBRA : ROW_WHITE;

    wsS2.getCell(r, 2).value = m + 1;
    wsS2.getCell(r, 3).value = IPP_MONTHS_ID[m];
    wsS2.getCell(r, 4).value = validKz.map((k) => k.desc.trim()).join('\n');
    wsS2.getCell(r, 5).value = shortPicLabel;
    wsS2.getCell(r, 6).value = 1;
    wsS2.getCell(r, 7).value = hasKz ? validKz.length : '';
    wsS2.getCell(r, 8).value = { formula: `IF(G${r}="","",G${r}/F${r})`, result: hasKz ? validKz.length : '' };
    wsS2.getCell(r, 9).value = {
      formula: `IF(G${r}="","",IF(G${r}>=F${r},1,0))`,
      result: mRatio !== null ? mRatio : '',
    };
    wsS2.getCell(r, 10).value = { formula: `IF(I${r}="","",I${r})`, result: mRatio !== null ? mRatio : '' };
    wsS2.getCell(r, 11).value = hasKz
      ? validKz[0].impact?.trim() || 'Completed (Evidence terlampir)'
      : '';
    wsS2.getCell(r, 12).value = {
      formula: `IF(J${r}="","",AVERAGE($J$${kzStartRow}:J${r}))`,
      result: yRatio !== null ? yRatio : '',
    };

    styleRange(wsS2, r, 2, r, 12, {
      fill: rowFill,
      font: { size: 9 },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', wrapText: true },
    });
    wsS2.getCell(r, 2).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 3).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 5).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 6).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 6).numFmt = '0';
    wsS2.getCell(r, 7).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 7).numFmt = '0';
    wsS2.getCell(r, 8).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 8).numFmt = '0%';
    wsS2.getCell(r, 9).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 9).numFmt = '0';
    wsS2.getCell(r, 10).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 10).numFmt = '0.0%';
    wsS2.getCell(r, 10).font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(mRatio) } };
    wsS2.getCell(r, 12).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(r, 12).numFmt = '0.0%';
    wsS2.getCell(r, 12).fill = fillSolid(yRatio === null ? ROW_CREAM : ROW_GROUP);
    wsS2.getCell(r, 12).font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(yRatio) } };
    wsS2.getRow(r).height = hasKz ? 34 : 21;
    refImp[m] = `'${s2Name}'!L${r}`;
  }

  s2Row = kzStartRow + 12;
  wsS2.mergeCells(s2Row, 2, s2Row, 12);
  wsS2.getCell(s2Row, 2).value =
    'Keterangan: Standar/Target 1 = Tersedia minimal 1 Kaizen/bulan; 0 = Tidak tersedia. Detail uraian tersimpan utuh di sheet "Improvement".';
  styleRange(wsS2, s2Row, 2, s2Row, 12, { font: { size: 8, italic: true, color: { argb: TEXT_MUTED } } });
  wsS2.getRow(s2Row).height = 18;
  s2Row += 2;

  // --- Tabel C: SLA ---
  const slaStartRow = buildTableHeaderBanner(
    wsS2,
    s2Row,
    'C. SERVICE LEVEL AGREEMENT (SLA)',
    'Definisi: Project singkat atau kegiatan support ke departemen terkait/tim lain. Target standar: minimal 1 SLA/bulan/personil.',
    [
      'No',
      'Bulan',
      'Uraian Kegiatan SLA / Support',
      'PIC',
      'Std / Target\n(SLA/Bln)',
      'Status',
      '%-Ach\n(Item)',
      'Indeks\n(Item)',
      'Achievement\nper bulan',
      'Keterangan',
      'Act Performance\n(YTD)',
    ]
  );

  s2Row = slaStartRow;
  const slaMonthBounds: { start: number; end: number }[] = Array.from({ length: 12 }, () => ({
    start: 0,
    end: 0,
  }));

  slaSlots.forEach((slot) => {
    if (slaMonthBounds[slot.monthIdx].start === 0) slaMonthBounds[slot.monthIdx].start = s2Row;
    slaMonthBounds[slot.monthIdx].end = s2Row;
    const isEmpty = !slot.entry;
    const rowFill = isEmpty ? ROW_CREAM : slot.seqNo % 2 === 0 ? ROW_ZEBRA : ROW_WHITE;

    wsS2.getCell(s2Row, 2).value = slot.seqNo;
    wsS2.getCell(s2Row, 3).value = slot.monthNameId;
    wsS2.getCell(s2Row, 4).value = slot.entry ? slot.entry.desc.trim() : '';
    wsS2.getCell(s2Row, 5).value = shortPicLabel;
    wsS2.getCell(s2Row, 6).value = 1;
    wsS2.getCell(s2Row, 7).value = slot.entry ? 'Completed' : '';
    wsS2.getCell(s2Row, 8).value = {
      formula: `IF(D${s2Row}="","",1)`,
      result: slot.entry ? 1 : '',
    };
    wsS2.getCell(s2Row, 9).value = {
      formula: `IF(D${s2Row}="","",IF(H${s2Row}>=1,1,0))`,
      result: slot.entry ? 1 : '',
    };
    wsS2.getCell(s2Row, 11).value = slot.entry ? 'Completed' : '';

    styleRange(wsS2, s2Row, 2, s2Row, 12, {
      fill: rowFill,
      font: { size: 9 },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', wrapText: true },
    });
    wsS2.getCell(s2Row, 2).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(s2Row, 3).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(s2Row, 5).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(s2Row, 6).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(s2Row, 6).numFmt = '0';
    wsS2.getCell(s2Row, 7).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(s2Row, 8).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(s2Row, 8).numFmt = '0%';
    wsS2.getCell(s2Row, 9).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS2.getCell(s2Row, 9).numFmt = '0';
    wsS2.getRow(s2Row).height = isEmpty ? 21 : 32;
    wsS2.getCell(s2Row, 3).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [MONTH_DROPDOWN_LIST],
    };
    s2Row++;
  });

  for (let m = 0; m < 12; m++) {
    const { start, end } = slaMonthBounds[m];
    if (!start) continue;
    const metric = kpiByMonth[MONTHS[m]].metrics.sla;
    const mRatio = metric.monthlyPct !== null ? metric.monthlyPct / 100 : null;
    const yRatio = metric.actualPct !== null ? metric.actualPct / 100 : null;
    if (end > start) {
      wsS2.mergeCells(start, 10, end, 10);
      wsS2.mergeCells(start, 12, end, 12);
    }
    const jCell = wsS2.getCell(start, 10);
    jCell.value = {
      formula: `IF(COUNT(I${start}:I${end})=0,"",IF(SUM(I${start}:I${end})>=1,1,0))`,
      result: mRatio !== null ? mRatio : '',
    };
    jCell.alignment = { vertical: 'middle', horizontal: 'center' };
    jCell.numFmt = '0.0%';
    jCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(mRatio) } };
    jCell.fill = fillSolid(mRatio === null ? ROW_CREAM : ROW_ZEBRA);

    const lCell = wsS2.getCell(start, 12);
    lCell.value = {
      formula: `IF(J${start}="","",AVERAGE($J$${slaStartRow}:J${start}))`,
      result: yRatio !== null ? yRatio : '',
    };
    lCell.alignment = { vertical: 'middle', horizontal: 'center' };
    lCell.numFmt = '0.0%';
    lCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(yRatio) } };
    lCell.fill = fillSolid(yRatio === null ? ROW_CREAM : ROW_GROUP);
    refSla[m] = `'${s2Name}'!L${start}`;
  }

  // =========================================================================
  // SHEET 4: 3. Maintaining PPRI System Std.
  // =========================================================================
  wsS3.columns = [
    { width: 2.5 },
    { width: 5.5 },
    { width: 13.5 },
    { width: 46 },
    { width: 9 },
    { width: 14 },
    { width: 14 },
    { width: 10 },
    { width: 8.5 },
    { width: 13 },
    { width: 38 },
    { width: 14 },
  ];
  buildSheetBanner(
    wsS3,
    `3. MAINTAINING "PRODUCT & PROCESS RESEARCH IMPROVEMENT SYSTEM" STANDARD — ${displayName.toUpperCase()} (${year})`,
    `Nama project & bulan pada Sistem Compliance (A) dan Timeline Accuracy (B1) ditarik otomatis dari Sheet 1. Kolom L (Act Performance) ditarik langsung ke dashboard ${scorecardSheetName}. April masuk Q2 pada Audit Dokumentasi.`
  );

  // --- Tabel A: Sistem Compliance ---
  const compStartRow = buildTableHeaderBanner(
    wsS3,
    5,
    `A. SISTEM COMPLIANCE — [NAMA PROJECT & BULAN OTOMATIS DARI SHEET ${s1Name.toUpperCase()}]`,
    'Definisi: Kepatuhan terhadap tahapan SOP PPRI. Indeks = 1 jika Tanggal Actual ≤ Target; 0 jika terlambat. Kolom J = rata-rata bulanan (baris header project pertama tiap bulan), Kolom L = Act Performance YTD (month-weighted).',
    [
      'No',
      'Bulan\n(Auto)',
      'Nama Project / Tahapan SOP',
      'PIC',
      'Target\n(Tgl SOP)',
      'Actual\n(Tgl Pelaks.)',
      '%-Ach',
      'Indeks\n(Step)',
      'Achievement\nper bulan',
      'Keterangan / Rata-rata Proj',
      'Act Performance\n(YTD)',
    ],
    TEAL_BANNER
  );

  let s3Row = compStartRow;
  const compMonthBounds: { firstHeaderRow: number; lastStepRow: number }[] = Array.from(
    { length: 12 },
    () => ({ firstHeaderRow: 0, lastStepRow: 0 })
  );

  projectSlots.forEach((slot) => {
    const hdrRow = s3Row;
    const src = slot.sheet1Row;
    const isEmpty = !slot.resolved;
    if (compMonthBounds[slot.monthIdx].firstHeaderRow === 0) {
      compMonthBounds[slot.monthIdx].firstHeaderRow = hdrRow;
    }

    const stageMap = new Map<string, { targetDate: string; actualDate: string; index: 0 | 1 }>();
    (slot.resolved?.complianceStages || []).forEach((st) => {
      stageMap.set(st.stage.letter, {
        targetDate: st.targetDate,
        actualDate: st.actualDate,
        index: st.index,
      });
    });

    const firstStepRow = hdrRow + 1;
    const lastStepRow = hdrRow + IMP_COMPLIANCE_STAGES.length;
    compMonthBounds[slot.monthIdx].lastStepRow = lastStepRow;

    const activeCount = stageMap.size;
    const onTimeCount = Array.from(stageMap.values()).filter((v) => v.index === 1).length;
    const projAvg = activeCount > 0 ? onTimeCount / activeCount : null;

    wsS3.getCell(hdrRow, 2).value = {
      formula: `IF('${s1Name}'!D${src}="","",'${s1Name}'!B${src})`,
      result: slot.resolved ? slot.seqNo : '',
    };
    wsS3.getCell(hdrRow, 3).value = {
      formula: `IF('${s1Name}'!D${src}="","",'${s1Name}'!C${src})`,
      result: slot.resolved ? slot.monthNameId : '',
    };
    wsS3.getCell(hdrRow, 4).value = {
      formula: `IF('${s1Name}'!D${src}="","",'${s1Name}'!D${src})`,
      result: slot.resolved ? slot.resolved.project.namaProject : '',
    };
    wsS3.getCell(hdrRow, 5).value = {
      formula: `IF('${s1Name}'!D${src}="","",'${s1Name}'!E${src})`,
      result: slot.resolved ? shortPicLabel : '',
    };
    wsS3.getCell(hdrRow, 11).value = {
      formula: `IF(COUNT(I${firstStepRow}:I${lastStepRow})=0,"","Rata-rata project: "&TEXT(AVERAGE(I${firstStepRow}:I${lastStepRow}),"0.0%"))`,
      result: projAvg !== null ? `Rata-rata project: ${(projAvg * 100).toFixed(1)}%` : '',
    };

    styleRange(wsS3, hdrRow, 2, hdrRow, 12, {
      fill: isEmpty ? ROW_CREAM : ROW_PROJ_HDR,
      font: { size: 9, bold: true },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', wrapText: true },
    });
    wsS3.getCell(hdrRow, 2).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(hdrRow, 3).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(hdrRow, 5).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(hdrRow, 11).font = { name: FONT_NAME, size: 8, italic: true, color: { argb: TEXT_MUTED } };
    wsS3.getRow(hdrRow).height = isEmpty ? 21 : 34;

    IMP_COMPLIANCE_STAGES.forEach((stDef, idx) => {
      const r = firstStepRow + idx;
      const check = stageMap.get(stDef.letter);
      wsS3.getCell(r, 3).value = {
        formula: `IF(I${r}="","",C$${hdrRow})`,
        result: check ? slot.monthNameId : '',
      };
      wsS3.getCell(r, 4).value = stDef.label;
      wsS3.getCell(r, 6).value = check ? isoToExcelDate(check.targetDate) : '';
      wsS3.getCell(r, 7).value = check ? isoToExcelDate(check.actualDate) : '';
      wsS3.getCell(r, 8).value = {
        formula: `IF(OR(F${r}="",G${r}=""),"",IF(G${r}<=F${r},1,0))`,
        result: check ? check.index : '',
      };
      wsS3.getCell(r, 9).value = {
        formula: `IF(H${r}="","",H${r})`,
        result: check ? check.index : '',
      };

      styleRange(wsS3, r, 2, r, 12, {
        fill: isEmpty ? ROW_CREAM : ROW_WHITE,
        font: {
          size: 9,
          color: { argb: check ? TEXT_DARK : TEXT_MUTED },
        },
        border: THIN_BORDER,
        alignment: { vertical: 'middle' },
      });
      wsS3.getCell(r, 3).alignment = { vertical: 'middle', horizontal: 'center' };
      wsS3.getCell(r, 3).font = { name: FONT_NAME, size: 8, italic: true, color: { argb: TEXT_MUTED } };
      wsS3.getCell(r, 6).alignment = { vertical: 'middle', horizontal: 'center' };
      wsS3.getCell(r, 6).numFmt = 'dd-mmm-yyyy';
      wsS3.getCell(r, 7).alignment = { vertical: 'middle', horizontal: 'center' };
      wsS3.getCell(r, 7).numFmt = 'dd-mmm-yyyy';
      wsS3.getCell(r, 8).alignment = { vertical: 'middle', horizontal: 'center' };
      wsS3.getCell(r, 8).numFmt = '0%';
      wsS3.getCell(r, 9).alignment = { vertical: 'middle', horizontal: 'center' };
      wsS3.getCell(r, 9).numFmt = '0';
      if (check && check.index === 0) {
        wsS3.getCell(r, 7).fill = fillSolid(ROW_AMBER_SOFT);
        wsS3.getCell(r, 8).font = { name: FONT_NAME, size: 9, bold: true, color: { argb: TEXT_RED } };
      }
      wsS3.getRow(r).height = 18;
    });

    s3Row = lastStepRow + 1;
  });

  for (let m = 0; m < 12; m++) {
    const { firstHeaderRow, lastStepRow } = compMonthBounds[m];
    if (!firstHeaderRow) continue;
    const metric = kpiByMonth[MONTHS[m]].metrics.compliance;
    const mRatio = metric.monthlyPct !== null ? metric.monthlyPct / 100 : null;
    const yRatio = metric.actualPct !== null ? metric.actualPct / 100 : null;

    const jCell = wsS3.getCell(firstHeaderRow, 10);
    jCell.value = {
      formula: `IF(COUNT(I${firstHeaderRow}:I${lastStepRow})=0,"",AVERAGE(I${firstHeaderRow}:I${lastStepRow}))`,
      result: mRatio !== null ? mRatio : '',
    };
    jCell.alignment = { vertical: 'middle', horizontal: 'center' };
    jCell.numFmt = '0.0%';
    jCell.fill = fillSolid(mRatio === null ? ROW_CREAM : ROW_SECTION);
    jCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(mRatio) } };

    const lCell = wsS3.getCell(firstHeaderRow, 12);
    lCell.value = {
      formula: `IF(J${firstHeaderRow}="","",AVERAGE($J$${compStartRow}:J${firstHeaderRow}))`,
      result: yRatio !== null ? yRatio : '',
    };
    lCell.alignment = { vertical: 'middle', horizontal: 'center' };
    lCell.numFmt = '0.0%';
    lCell.fill = fillSolid(yRatio === null ? ROW_CREAM : ROW_GROUP);
    lCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(yRatio) } };
    refComp[m] = `'${s3Name}'!L${firstHeaderRow}`;
  }

  wsS3.mergeCells(s3Row, 2, s3Row, 12);
  wsS3.getCell(s3Row, 2).value =
    'Keterangan: Standar/Target 1 = Tanggal Actual ≤ Target SOP; 0 = Terlambat.';
  styleRange(wsS3, s3Row, 2, s3Row, 12, { font: { size: 8, italic: true, color: { argb: TEXT_MUTED } } });
  wsS3.getRow(s3Row).height = 18;
  s3Row += 2;

  // --- Tabel B1: Timeline Accuracy ---
  const tlStartRow = buildTableHeaderBanner(
    wsS3,
    s3Row,
    'B1. BASIC PRINCIPLE OPERATIONAL COMPLIANCE — TIMELINE ACCURACY — [AUTO DARI SHEET 1]',
    'Definisi: Tingkat kesesuaian waktu penyelesaian project terhadap target rencana. Indeks = 1 jika Tanggal Actual ≤ Target; 0 jika terlambat karena missed proses internal PR.',
    [
      'No',
      'Bulan\n(Auto)',
      'Nama Project / Indikator\n(Auto dari Sheet 1)',
      'PIC\n(Auto)',
      'Target\n(Tgl Selesai)',
      'Actual\n(Tgl Selesai)',
      '%-Ach',
      'Indeks',
      'Achievement\nper bulan',
      'Keterangan (Selisih Hari)',
      'Act Performance\n(YTD)',
    ],
    TEAL_BANNER
  );

  s3Row = tlStartRow;
  const tlMonthBounds: { start: number; end: number }[] = Array.from({ length: 12 }, () => ({
    start: 0,
    end: 0,
  }));

  projectSlots.forEach((slot) => {
    if (tlMonthBounds[slot.monthIdx].start === 0) tlMonthBounds[slot.monthIdx].start = s3Row;
    tlMonthBounds[slot.monthIdx].end = s3Row;
    const src = slot.sheet1Row;
    const isEmpty = !slot.resolved;
    const rowFill = isEmpty ? ROW_CREAM : slot.seqNo % 2 === 0 ? ROW_ZEBRA : ROW_WHITE;
    const tlIdx = slot.resolved ? slot.resolved.timelineIndex : null;

    wsS3.getCell(s3Row, 2).value = {
      formula: `IF('${s1Name}'!D${src}="","",'${s1Name}'!B${src})`,
      result: slot.resolved ? slot.seqNo : '',
    };
    wsS3.getCell(s3Row, 3).value = {
      formula: `IF('${s1Name}'!D${src}="","",'${s1Name}'!C${src})`,
      result: slot.resolved ? slot.monthNameId : '',
    };
    wsS3.getCell(s3Row, 4).value = {
      formula: `IF('${s1Name}'!D${src}="","",'${s1Name}'!D${src})`,
      result: slot.resolved ? slot.resolved.project.namaProject : '',
    };
    wsS3.getCell(s3Row, 5).value = {
      formula: `IF('${s1Name}'!D${src}="","",'${s1Name}'!E${src})`,
      result: slot.resolved ? shortPicLabel : '',
    };
    wsS3.getCell(s3Row, 6).value = slot.resolved?.targetEndDate ? isoToExcelDate(slot.resolved.targetEndDate) : '';
    wsS3.getCell(s3Row, 7).value = slot.resolved?.actualEndDate ? isoToExcelDate(slot.resolved.actualEndDate) : '';
    wsS3.getCell(s3Row, 8).value = {
      formula: `IF(OR(F${s3Row}="",G${s3Row}=""),"",IF(G${s3Row}<=F${s3Row},1,0))`,
      result: slot.resolved?.targetEndDate && slot.resolved?.actualEndDate && tlIdx !== null ? tlIdx : '',
    };
    wsS3.getCell(s3Row, 9).value = {
      formula: `IF(H${s3Row}="","",H${s3Row})`,
      result: slot.resolved?.targetEndDate && slot.resolved?.actualEndDate && tlIdx !== null ? tlIdx : '',
    };
    wsS3.getCell(s3Row, 11).value = {
      formula: `IF(OR(F${s3Row}="",G${s3Row}=""),"",IF(G${s3Row}<F${s3Row},"Lebih cepat "&(F${s3Row}-G${s3Row})&" hari",IF(G${s3Row}=F${s3Row},"Tepat waktu","Terlambat "&(G${s3Row}-F${s3Row})&" hari")))`,
      result:
        slot.resolved?.targetEndDate && slot.resolved?.actualEndDate
          ? slot.resolved.actualEndDate < slot.resolved.targetEndDate
            ? 'Lebih cepat dari target'
            : slot.resolved.actualEndDate === slot.resolved.targetEndDate
              ? 'Tepat waktu'
              : 'Terlambat dari target'
          : '',
    };

    styleRange(wsS3, s3Row, 2, s3Row, 12, {
      fill: rowFill,
      font: { size: 9 },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', wrapText: true },
    });
    wsS3.getCell(s3Row, 2).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 3).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 5).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 6).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 6).numFmt = 'dd-mmm-yyyy';
    wsS3.getCell(s3Row, 7).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 7).numFmt = 'dd-mmm-yyyy';
    wsS3.getCell(s3Row, 8).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 8).numFmt = '0%';
    wsS3.getCell(s3Row, 9).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 9).numFmt = '0';
    wsS3.getRow(s3Row).height = isEmpty ? 21 : 34;
    s3Row++;
  });

  for (let m = 0; m < 12; m++) {
    const { start, end } = tlMonthBounds[m];
    if (!start) continue;
    const metric = kpiByMonth[MONTHS[m]].metrics.timeline;
    const mRatio = metric.monthlyPct !== null ? metric.monthlyPct / 100 : null;
    const yRatio = metric.actualPct !== null ? metric.actualPct / 100 : null;
    if (end > start) {
      wsS3.mergeCells(start, 10, end, 10);
      wsS3.mergeCells(start, 12, end, 12);
    }
    const jCell = wsS3.getCell(start, 10);
    jCell.value = {
      formula: `IF(COUNT(I${start}:I${end})=0,"",AVERAGE(I${start}:I${end}))`,
      result: mRatio !== null ? mRatio : '',
    };
    jCell.alignment = { vertical: 'middle', horizontal: 'center' };
    jCell.numFmt = '0.0%';
    jCell.fill = fillSolid(mRatio === null ? ROW_CREAM : ROW_ZEBRA);
    jCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(mRatio) } };

    const lCell = wsS3.getCell(start, 12);
    lCell.value = {
      formula: `IF(J${start}="","",AVERAGE($J$${tlStartRow}:J${start}))`,
      result: yRatio !== null ? yRatio : '',
    };
    lCell.alignment = { vertical: 'middle', horizontal: 'center' };
    lCell.numFmt = '0.0%';
    lCell.fill = fillSolid(yRatio === null ? ROW_CREAM : ROW_GROUP);
    lCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(yRatio) } };
    refTimeline[m] = `'${s3Name}'!L${start}`;
  }

  wsS3.mergeCells(s3Row, 2, s3Row, 12);
  wsS3.getCell(s3Row, 2).value =
    'Keterangan: Kolom K menghitung otomatis selisih hari selesai terhadap target rencana.';
  styleRange(wsS3, s3Row, 2, s3Row, 12, { font: { size: 8, italic: true, color: { argb: TEXT_MUTED } } });
  wsS3.getRow(s3Row).height = 18;
  s3Row += 2;

  // --- Tabel B2: Report Accuracy ---
  const repStartRow = buildTableHeaderBanner(
    wsS3,
    s3Row,
    'B2. BASIC PRINCIPLE OPERATIONAL COMPLIANCE — REPORT ACCURACY',
    'Definisi: Tingkat akurasi laporan teknis (LHP, Summary Report Panel, Form Lab Trial, Surat Informasi, dll). Standar: ≤ 2x revisi (Indeks = 1); > 2x revisi (Indeks = 0).',
    [
      'No',
      'Bulan',
      'Nama Dokumen / Laporan',
      'PIC',
      'Standard /\nTarget',
      'Jml Revisi\n(Actual)',
      '%-Ach',
      'Indeks',
      'Achievement\nper bulan',
      'Status / Keterangan',
      'Act Performance\n(YTD)',
    ],
    TEAL_BANNER
  );

  s3Row = repStartRow;
  const repMonthBounds: { start: number; end: number }[] = Array.from({ length: 12 }, () => ({
    start: 0,
    end: 0,
  }));

  reportSlots.forEach((slot) => {
    if (repMonthBounds[slot.monthIdx].start === 0) repMonthBounds[slot.monthIdx].start = s3Row;
    repMonthBounds[slot.monthIdx].end = s3Row;
    const isEmpty = !slot.entry;
    const rowFill = isEmpty ? ROW_CREAM : slot.seqNo % 2 === 0 ? ROW_ZEBRA : ROW_WHITE;
    const rev = slot.entry ? Math.max(0, Math.round(Number(slot.entry.revisions) || 0)) : null;
    const passIdx = rev !== null ? (rev <= 2 ? 1 : 0) : null;

    wsS3.getCell(s3Row, 2).value = slot.seqNo;
    wsS3.getCell(s3Row, 3).value = slot.monthNameId;
    wsS3.getCell(s3Row, 4).value = slot.entry ? slot.entry.documentName : '';
    wsS3.getCell(s3Row, 5).value = shortPicLabel;
    wsS3.getCell(s3Row, 6).value = '≤ 2x revisi';
    wsS3.getCell(s3Row, 7).value = rev !== null ? rev : '';
    wsS3.getCell(s3Row, 8).value = {
      formula: `IF(G${s3Row}="","",IF(G${s3Row}<=2,1,0))`,
      result: passIdx !== null ? passIdx : '',
    };
    wsS3.getCell(s3Row, 9).value = {
      formula: `IF(H${s3Row}="","",H${s3Row})`,
      result: passIdx !== null ? passIdx : '',
    };
    wsS3.getCell(s3Row, 11).value = {
      formula: `IF(G${s3Row}="","",IF(G${s3Row}<=2,"Memenuhi (≤ 2x revisi)","Perlu Revisi (> 2x)"))`,
      result: passIdx === 1 ? 'Memenuhi (≤ 2x revisi)' : passIdx === 0 ? 'Perlu Revisi (> 2x)' : '',
    };

    styleRange(wsS3, s3Row, 2, s3Row, 12, {
      fill: rowFill,
      font: { size: 9 },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', wrapText: true },
    });
    wsS3.getCell(s3Row, 2).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 3).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 5).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 6).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 7).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 7).numFmt = '0';
    wsS3.getCell(s3Row, 8).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 8).numFmt = '0%';
    wsS3.getCell(s3Row, 9).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(s3Row, 9).numFmt = '0';
    wsS3.getRow(s3Row).height = isEmpty ? 21 : 32;
    wsS3.getCell(s3Row, 3).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [MONTH_DROPDOWN_LIST],
    };
    s3Row++;
  });

  for (let m = 0; m < 12; m++) {
    const { start, end } = repMonthBounds[m];
    if (!start) continue;
    const metric = kpiByMonth[MONTHS[m]].metrics.reportAccuracy;
    const mRatio = metric.monthlyPct !== null ? metric.monthlyPct / 100 : null;
    const yRatio = metric.actualPct !== null ? metric.actualPct / 100 : null;
    if (end > start) {
      wsS3.mergeCells(start, 10, end, 10);
      wsS3.mergeCells(start, 12, end, 12);
    }
    const jCell = wsS3.getCell(start, 10);
    jCell.value = {
      formula: `IF(COUNT(I${start}:I${end})=0,"",AVERAGE(I${start}:I${end}))`,
      result: mRatio !== null ? mRatio : '',
    };
    jCell.alignment = { vertical: 'middle', horizontal: 'center' };
    jCell.numFmt = '0.0%';
    jCell.fill = fillSolid(mRatio === null ? ROW_CREAM : ROW_ZEBRA);
    jCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(mRatio) } };

    const lCell = wsS3.getCell(start, 12);
    lCell.value = {
      formula: `IF(J${start}="","",AVERAGE($J$${repStartRow}:J${start}))`,
      result: yRatio !== null ? yRatio : '',
    };
    lCell.alignment = { vertical: 'middle', horizontal: 'center' };
    lCell.numFmt = '0.0%';
    lCell.fill = fillSolid(yRatio === null ? ROW_CREAM : ROW_GROUP);
    lCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(yRatio) } };
    refReport[m] = `'${s3Name}'!L${start}`;
  }

  wsS3.mergeCells(s3Row, 2, s3Row, 12);
  wsS3.getCell(s3Row, 2).value =
    'Keterangan: Standar/Target 1 = ≤ 2x revisi; 0 = > 2x revisi. Input jumlah revisi (0, 1, 2, ...) di kolom G.';
  styleRange(wsS3, s3Row, 2, s3Row, 12, { font: { size: 8, italic: true, color: { argb: TEXT_MUTED } } });
  wsS3.getRow(s3Row).height = 18;
  s3Row += 2;

  // --- Tabel C: Documentation & Filling (Audit Kuartalan Q1–Q4) ---
  const docStartRow = buildTableHeaderBanner(
    wsS3,
    s3Row,
    `C. DOCUMENTATION & FILLING (AUDIT DOKUMEN KUARTALAN: Q1–Q4 ${year})`,
    'Definisi: Q1 = Jan–Mar, Q2 = Apr–Jun (April masuk Q2), Q3 = Jul–Sep, Q4 = Okt–Des. Biarkan kolom Actual kosong bila audit belum keluar agar dashboard IPP tampil kosong (bukan 0%).',
    [
      'No',
      'Periode\nKuartal',
      'Dokumen / Project yang Diaudit',
      'PIC',
      'Std / Target\n(100% = 1)',
      'Actual Audit\n(0 s.d. 1)',
      '%-Ach',
      'Indeks\n(Kuartal)',
      'Achievement\nper kuartal',
      'Keterangan',
      'Act Performance\n(YTD Kuartal)',
    ],
    TEAL_BANNER
  );

  const quarterLabels = [
    { label: 'Q1 (Jan–Mar)', months: [0, 1, 2], defaultNote: `Audit periode Q1 Tahun ${year} (Januari - Maret)` },
    { label: 'Q2 (Apr–Jun)', months: [3, 4, 5], defaultNote: `Audit periode Q2 Tahun ${year} (April - Juni)` },
    { label: 'Q3 (Jul–Sep)', months: [6, 7, 8], defaultNote: `Audit periode Q3 Tahun ${year} (Juli - September)` },
    { label: 'Q4 (Okt–Des)', months: [9, 10, 11], defaultNote: `Audit periode Q4 Tahun ${year} (Oktober - Desember)` },
  ];

  const popQVals: number[] = [];
  quarterLabels.forEach((qDef, qIdx) => {
    const r = docStartRow + qIdx;
    const qRatio = quarterAuditRatios[qIdx];
    let subject = '';
    let note = '';
    for (const mIdx of qDef.months) {
      const mData = getMonthSupportData(manualKPIs, normPic, year, MONTHS[mIdx]);
      if (!subject && mData?.impStaff?.docAuditSubject) subject = mData.impStaff.docAuditSubject;
      if (!note && mData?.impStaff?.docAuditNote) note = mData.impStaff.docAuditNote;
    }
    let ytdQRatio: number | null = null;
    if (qRatio !== null) {
      popQVals.push(qRatio);
      ytdQRatio = popQVals.reduce((a, b) => a + b, 0) / popQVals.length;
    }

    const rowFill = qRatio === null ? ROW_CREAM : qIdx % 2 === 1 ? ROW_ZEBRA : ROW_WHITE;
    wsS3.getCell(r, 2).value = qIdx + 1;
    wsS3.getCell(r, 3).value = qDef.label;
    wsS3.getCell(r, 4).value = subject;
    wsS3.getCell(r, 5).value = shortPicLabel;
    wsS3.getCell(r, 6).value = 1;
    wsS3.getCell(r, 7).value = qRatio !== null ? qRatio : '';
    wsS3.getCell(r, 8).value = { formula: `IF(G${r}="","",G${r}/F${r})`, result: qRatio !== null ? qRatio : '' };
    wsS3.getCell(r, 9).value = {
      formula: `IF(H${r}="","",IF(H${r}>=1,1,H${r}))`,
      result: qRatio !== null ? Math.min(1, qRatio) : '',
    };
    wsS3.getCell(r, 10).value = {
      formula: `IF(I${r}="","",I${r})`,
      result: qRatio !== null ? Math.min(1, qRatio) : '',
    };
    wsS3.getCell(r, 11).value =
      note || (qRatio !== null ? `${qDef.defaultNote} — Selesai` : `${qDef.defaultNote} — Menunggu hasil audit`);
    wsS3.getCell(r, 12).value = {
      formula: `IF(J${r}="","",AVERAGE($J$${docStartRow}:J${r}))`,
      result: ytdQRatio !== null ? ytdQRatio : '',
    };

    styleRange(wsS3, r, 2, r, 12, {
      fill: rowFill,
      font: { size: 9 },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', wrapText: true },
    });
    wsS3.getCell(r, 2).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(r, 3).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(r, 5).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(r, 6).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(r, 6).numFmt = '0%';
    wsS3.getCell(r, 7).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(r, 7).numFmt = '0%';
    wsS3.getCell(r, 8).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(r, 8).numFmt = '0.0%';
    wsS3.getCell(r, 9).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(r, 9).numFmt = '0.0%';
    wsS3.getCell(r, 10).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(r, 10).numFmt = '0.0%';
    wsS3.getCell(r, 10).font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(qRatio) } };
    wsS3.getCell(r, 12).alignment = { vertical: 'middle', horizontal: 'center' };
    wsS3.getCell(r, 12).numFmt = '0.0%';
    wsS3.getCell(r, 12).fill = fillSolid(ytdQRatio === null ? ROW_CREAM : ROW_GROUP);
    wsS3.getCell(r, 12).font = { name: FONT_NAME, size: 9, bold: true, color: { argb: scoreColorForRatio(ytdQRatio) } };
    wsS3.getRow(r).height = 30;

    qDef.months.forEach((mIdx) => {
      refDoc[mIdx] = `'${s3Name}'!L${r}`;
    });
  });

  // =========================================================================
  // SHEET 5: Cost Trial
  // =========================================================================
  wsCost.columns = [
    { width: 6 },
    { width: 34 },
    { width: 10 },
    { width: 11 },
    { width: 15 },
    { width: 16 },
    { width: 26 },
    { width: 3 },
    { width: 14 },
    { width: 12 },
    { width: 20 },
  ];
  wsCost.mergeCells('A2:G2');
  wsCost.getCell('A2').value = `COST TRIAL LAB TRIAL & PRODUCTION TRIAL ${year} — ${displayName.toUpperCase()}`;
  styleRange(wsCost, 2, 1, 2, 7, {
    fill: ROW_WHITE,
    font: { size: 12, bold: true, color: { argb: NAVY_DARK } },
    alignment: { vertical: 'middle', horizontal: 'left' },
  });
  wsCost.getRow(2).height = 24;

  wsCost.mergeCells('A3:G3');
  wsCost.getCell('A3').value =
    `Nama project terhubung otomatis dari Sheet "${s1Name}" (Tabel A). Isi Jumlah & Harga/satuan untuk hitung Harga otomatis, atau ketik total langsung di kolom Harga.`;
  styleRange(wsCost, 3, 1, 3, 7, {
    fill: ROW_WHITE,
    font: { size: 8, italic: true, color: { argb: TEXT_MUTED } },
    alignment: { vertical: 'middle', horizontal: 'left', wrapText: true },
  });
  wsCost.getRow(3).height = 20;

  const rupiahFmt = '"Rp "#,##0;\\-"Rp "#,##0;"-"';
  let cRow = 5;
  const costMonthSubtotalRows: number[] = Array(12).fill(0);
  const costMonthTotals: number[] = Array(12).fill(0);

  for (let m = 0; m < 12; m++) {
    const mNameUpper = IPP_MONTHS_ID[m].toUpperCase();
    const mSlots = projectSlots.filter((s) => s.monthIdx === m);
    const mData = m < clampedCutoff ? getMonthSupportData(manualKPIs, normPic, year, MONTHS[m]) : undefined;
    const savedTrials: CostTrialEntry[] = mData?.costTrials || [];

    wsCost.mergeCells(cRow, 1, cRow, 7);
    wsCost.getCell(cRow, 1).value = `COSTING LAB TRIAL DAN PROD TRIAL ${mNameUpper} ${year}`;
    styleRange(wsCost, cRow, 1, cRow, 7, {
      fill: HEADER_BLUE,
      font: { size: 10, bold: true, color: { argb: NAVY_DARK } },
      alignment: { vertical: 'middle', horizontal: 'center' },
      border: THIN_BORDER,
    });
    wsCost.getRow(cRow).height = 22;
    cRow += 2;

    const projTotalRows: number[] = [];
    let monthSum = 0;

    mSlots.forEach((slot, idxInMonth) => {
      const num = idxInMonth + 1;
      const src = slot.sheet1Row;
      const matchedTrial = slot.resolved
        ? savedTrials.find(
            (ct) =>
              ct.projectName.trim().toLowerCase() ===
              slot.resolved!.project.namaProject.trim().toLowerCase()
          )
        : undefined;
      const mats = matchedTrial?.materials || [];

      wsCost.mergeCells(cRow, 1, cRow, 7);
      wsCost.getCell(cRow, 1).value = slot.resolved
        ? {
            formula: `"${num}. "&'${s1Name}'!D${src}`,
            result: `${num}. ${slot.resolved.project.namaProject}`,
          }
        : {
            formula: `IF('${s1Name}'!D${src}="","${num}. (Slot Project ${IPP_MONTHS_ID[m]} ${num})","${num}. "&'${s1Name}'!D${src})`,
            result: `${num}. (Slot Project ${IPP_MONTHS_ID[m]} ${num})`,
          };
      styleRange(wsCost, cRow, 1, cRow, 7, {
        fill: ROW_SECTION,
        font: { size: 9, bold: true, color: { argb: NAVY_DARK } },
        border: THIN_BORDER,
        alignment: { vertical: 'middle', wrapText: true },
      });
      wsCost.getRow(cRow).height = 22;
      cRow++;

      const costHeaders = ['No.', 'Bahan Baku', 'Jumlah', 'Satuan', 'Harga/satuan', 'Harga', 'Keterangan'];
      costHeaders.forEach((h, i) => {
        const cell = wsCost.getCell(cRow, i + 1);
        cell.value = h;
        cell.fill = fillSolid(HEADER_BLUE);
        cell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: NAVY_DARK } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = THIN_BORDER;
      });
      wsCost.getRow(cRow).height = 20;
      cRow++;

      const matStart = cRow;
      const rowCount = Math.max(5, mats.length);
      let projSum = 0;
      for (let i = 0; i < rowCount; i++) {
        const mat = mats[i];
        wsCost.getCell(cRow, 1).value = i + 1;
        wsCost.getCell(cRow, 2).value = mat?.name || '';
        const qtyNum = mat?.qty ? Number(String(mat.qty).replace(/[^0-9.,-]/g, '').replace(',', '.')) : NaN;
        wsCost.getCell(cRow, 3).value = Number.isFinite(qtyNum) ? qtyNum : mat?.qty || '';
        wsCost.getCell(cRow, 4).value = mat?.unit || '';
        wsCost.getCell(cRow, 5).value = mat?.unitPrice && mat.unitPrice > 0 ? mat.unitPrice : '';
        if (mat && Number.isFinite(qtyNum) && mat.unitPrice && mat.unitPrice > 0) {
          const lineTotal = Math.round(qtyNum * mat.unitPrice);
          projSum += lineTotal;
          wsCost.getCell(cRow, 6).value = {
            formula: `IF(AND(C${cRow}<>"",E${cRow}<>""),C${cRow}*E${cRow},"")`,
            result: lineTotal,
          };
        } else if (mat && mat.totalPrice > 0) {
          projSum += mat.totalPrice;
          wsCost.getCell(cRow, 6).value = mat.totalPrice;
        } else {
          wsCost.getCell(cRow, 6).value = {
            formula: `IF(AND(C${cRow}<>"",E${cRow}<>""),C${cRow}*E${cRow},"")`,
            result: '',
          };
        }
        wsCost.getCell(cRow, 7).value = mat?.note || '';

        styleRange(wsCost, cRow, 1, cRow, 7, {
          fill: ROW_CREAM,
          font: { size: 9 },
          border: THIN_BORDER,
          alignment: { vertical: 'middle' },
        });
        wsCost.getCell(cRow, 1).alignment = { vertical: 'middle', horizontal: 'center' };
        wsCost.getCell(cRow, 3).alignment = { vertical: 'middle', horizontal: 'center' };
        wsCost.getCell(cRow, 4).alignment = { vertical: 'middle', horizontal: 'center' };
        wsCost.getCell(cRow, 5).numFmt = rupiahFmt;
        wsCost.getCell(cRow, 6).numFmt = rupiahFmt;
        wsCost.getRow(cRow).height = 18;
        cRow++;
      }
      const matEnd = cRow - 1;

      wsCost.mergeCells(cRow, 1, cRow, 5);
      wsCost.getCell(cRow, 1).value = `Total Project ${num}`;
      wsCost.getCell(cRow, 6).value = { formula: `SUM(F${matStart}:F${matEnd})`, result: projSum };
      styleRange(wsCost, cRow, 1, cRow, 7, {
        fill: ROW_META,
        font: { size: 9, bold: true },
        border: THIN_BORDER,
        alignment: { vertical: 'middle', horizontal: 'right' },
      });
      wsCost.getCell(cRow, 6).numFmt = rupiahFmt;
      wsCost.getRow(cRow).height = 19;
      projTotalRows.push(cRow);
      monthSum += projSum;
      cRow += 2;
    });

    wsCost.mergeCells(cRow, 1, cRow, 5);
    wsCost.getCell(cRow, 1).value = `SUBTOTAL COST TRIAL ${mNameUpper} ${year}`;
    wsCost.getCell(cRow, 6).value = {
      formula: projTotalRows.length > 0 ? `SUM(${projTotalRows.map((r) => `F${r}`).join(',')})` : '0',
      result: monthSum,
    };
    styleRange(wsCost, cRow, 1, cRow, 7, {
      fill: ROW_SUBTOTAL,
      font: { size: 9, bold: true, color: { argb: NAVY_DARK } },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', horizontal: 'right' },
    });
    wsCost.getCell(cRow, 6).numFmt = rupiahFmt;
    wsCost.getRow(cRow).height = 22;
    costMonthSubtotalRows[m] = cRow;
    costMonthTotals[m] = monthSum;
    cRow += 2;
  }

  // Right-side REKAP COST TRIAL table (I2:K16)
  wsCost.mergeCells('I2:K2');
  wsCost.getCell('I2').value = `REKAP COST TRIAL ${year}`;
  styleRange(wsCost, 2, 9, 2, 11, {
    fill: HEADER_BLUE,
    font: { size: 10, bold: true, color: { argb: NAVY_DARK } },
    alignment: { vertical: 'middle', horizontal: 'center' },
    border: THIN_BORDER,
  });
  ['Bulan', 'Jml Project', 'Total Biaya (Rp)'].forEach((h, i) => {
    const cell = wsCost.getCell(3, 9 + i);
    cell.value = h;
    cell.fill = fillSolid(ROW_SECTION);
    cell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: NAVY_DARK } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = THIN_BORDER;
  });
  let totalCostYear = 0;
  for (let m = 0; m < 12; m++) {
    const r = 4 + m;
    const count = projectsByMonth[m].length;
    totalCostYear += costMonthTotals[m];
    wsCost.getCell(r, 9).value = IPP_MONTHS_ID[m];
    wsCost.getCell(r, 10).value = {
      formula: `COUNTIFS('${s1Name}'!$C$${benStartRow}:$C$${benEndRow},I${r},'${s1Name}'!$D$${benStartRow}:$D$${benEndRow},"<>")`,
      result: count,
    };
    wsCost.getCell(r, 11).value = {
      formula: `F${costMonthSubtotalRows[m]}`,
      result: costMonthTotals[m],
    };
    styleRange(wsCost, r, 9, r, 11, {
      fill: m % 2 === 1 ? ROW_ZEBRA : ROW_WHITE,
      font: { size: 9 },
      border: THIN_BORDER,
      alignment: { vertical: 'middle' },
    });
    wsCost.getCell(r, 10).alignment = { vertical: 'middle', horizontal: 'center' };
    wsCost.getCell(r, 10).numFmt = '0';
    wsCost.getCell(r, 11).alignment = { vertical: 'middle', horizontal: 'right' };
    wsCost.getCell(r, 11).numFmt = rupiahFmt;
  }
  wsCost.getCell(16, 9).value = `TOTAL ${year}`;
  wsCost.getCell(16, 10).value = { formula: 'SUM(J4:J15)', result: closedProjects.length };
  wsCost.getCell(16, 11).value = { formula: 'SUM(K4:K15)', result: totalCostYear };
  styleRange(wsCost, 16, 9, 16, 11, {
    fill: ROW_SUBTOTAL,
    font: { size: 9, bold: true, color: { argb: NAVY_DARK } },
    border: MED_BOTTOM_NAVY,
    alignment: { vertical: 'middle' },
  });
  wsCost.getCell(16, 10).alignment = { vertical: 'middle', horizontal: 'center' };
  wsCost.getCell(16, 10).numFmt = '0';
  wsCost.getCell(16, 11).alignment = { vertical: 'middle', horizontal: 'right' };
  wsCost.getCell(16, 11).numFmt = rupiahFmt;

  // =========================================================================
  // SHEET 6: Improvement (Horizontal Tabel Kaizen Jan–Des)
  // =========================================================================
  wsImp.columns = [
    { width: 4 },
    { width: 20 },
    ...Array.from({ length: 12 }, () => ({ width: 52 })),
  ];
  wsImp.getCell('B2').value = `Tabel Kaizen ${year}`;
  wsImp.getCell('B2').font = { name: FONT_NAME, size: 13, bold: true, color: { argb: NAVY_DARK } };
  const impMeta: [number, string, string][] = [
    [4, 'PERIODE', `: TAHUN ${year}`],
    [5, 'NAMA', `: ${displayName}`],
    [6, 'NIK', `: ${displayNik}`],
    [7, 'DEPT', ': Product Research'],
    [8, 'POSISI', `: ${displayTitle}`],
  ];
  impMeta.forEach(([r, lbl, val]) => {
    wsImp.getCell(r, 2).value = lbl;
    wsImp.getCell(r, 2).font = { name: FONT_NAME, size: 9, bold: true };
    wsImp.getCell(r, 3).value = val;
    wsImp.getCell(r, 3).font = { name: FONT_NAME, size: 9 };
  });

  wsImp.mergeCells('B10:B11');
  wsImp.getCell('B10').value = 'Personil';
  wsImp.mergeCells('C10:N10');
  wsImp.getCell('C10').value = 'Improvement';
  styleRange(wsImp, 10, 2, 11, 14, {
    fill: HEADER_BLUE,
    font: { size: 10, bold: true, color: { argb: NAVY_DARK } },
    alignment: { vertical: 'middle', horizontal: 'center' },
    border: THIN_BORDER,
  });
  for (let m = 0; m < 12; m++) {
    const cell = wsImp.getCell(11, 3 + m);
    cell.value = new Date(Date.UTC(Number(year) || 2026, m, 1));
    cell.numFmt = 'mmmm yyyy';
    cell.fill = fillSolid(ROW_SECTION);
  }
  wsImp.getRow(10).height = 22;
  wsImp.getRow(11).height = 22;

  wsImp.getCell(12, 2).value = displayName;
  wsImp.getCell(12, 2).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: NAVY_DARK } };
  wsImp.getCell(12, 2).alignment = { vertical: 'top', horizontal: 'center', wrapText: true };
  wsImp.getCell(12, 2).border = THIN_BORDER;
  wsImp.getCell(12, 2).fill = fillSolid(ROW_ZEBRA);

  for (let m = 0; m < 12; m++) {
    const mData = m < clampedCutoff ? getMonthSupportData(manualKPIs, normPic, year, MONTHS[m]) : undefined;
    const text = formatKaizenNarrativeCell(mData?.kaizenEntries || []);
    const cell = wsImp.getCell(12, 3 + m);
    cell.value = text;
    cell.font = { name: FONT_NAME, size: 9, color: { argb: TEXT_DARK } };
    cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
    cell.border = THIN_BORDER;
    cell.fill = fillSolid(text ? ROW_WHITE : ROW_CREAM);
  }
  wsImp.getRow(12).height = 175;

  wsImp.getCell('B15').value = 'Keterangan';
  wsImp.getCell('B15').font = { name: FONT_NAME, size: 9, bold: true };
  wsImp.getCell('B16').value = '1 : jika PIC dapat mengimplementasikan skill nya dengan baik (dari hasil review atasan)';
  wsImp.getCell('B16').font = { name: FONT_NAME, size: 9, bold: true, color: { argb: TEXT_MUTED } };
  wsImp.getCell('B17').value =
    '0 : Jika PIC masih butuh bimbingan karena dalam proses implementasi masih ada ketidaksesuaian (dari hasil review atasan)';
  wsImp.getCell('B17').font = { name: FONT_NAME, size: 9, bold: true, color: { argb: TEXT_MUTED } };

  // =========================================================================
  // SHEET 1: IPP Sr Staff {year} (Scorecard Semester 1 & Semester 2)
  // =========================================================================
  wsScore.columns = [
    { width: 2.5 }, // A
    { width: 5 }, // B
    { width: 15 }, // C
    { width: 9 }, // D
    { width: 4.5 }, // E
    { width: 46 }, // F
    { width: 9 }, // G
    { width: 8 }, // H
    ...Array.from({ length: 6 }, () => [{ width: 8.5 }, { width: 8.5 }, { width: 8 }]).flat(),
  ];

  wsScore.mergeCells('B2:Z2');
  wsScore.getCell('B2').value = 'PT. EKA BOGAINTI';
  wsScore.getCell('B2').font = { name: FONT_NAME, size: 11, bold: true, color: { argb: NAVY_DARK } };
  wsScore.getCell('B2').alignment = { vertical: 'middle', horizontal: 'left' };
  wsScore.getRow(2).height = 22;

  wsScore.mergeCells('B3:Z3');
  wsScore.getCell('B3').value = `ACHIEVEMENT PERFORMANCE ${year} — INDIVIDUAL PERFORMANCE PLAN (IPP)`;
  styleRange(wsScore, 3, 2, 3, 26, {
    fill: ROW_WHITE,
    font: { size: 13, bold: true, color: { argb: NAVY_DARK } },
    alignment: { vertical: 'middle', horizontal: 'center' },
  });
  wsScore.getRow(3).height = 26;

  const metaRows: [number, string, string][] = [
    [5, 'NAME', `: ${displayName}`],
    [6, 'DEPARTMENT / POSITION', `: Product Research / ${displayTitle}`],
    [7, 'NIK / PERIODE', `: ${displayNik}  |  Januari – Desember ${year}`],
  ];
  metaRows.forEach(([r, lbl, val]) => {
    wsScore.mergeCells(r, 2, r, 5);
    wsScore.mergeCells(r, 6, r, 14);
    wsScore.getCell(r, 2).value = lbl;
    wsScore.getCell(r, 6).value = val;
    styleRange(wsScore, r, 2, r, 14, {
      fill: ROW_WHITE,
      font: { size: 9, bold: true, color: { argb: TEXT_DARK } },
      alignment: { vertical: 'middle', horizontal: 'left' },
    });
    wsScore.getCell(r, 6).font = { name: FONT_NAME, size: 9, bold: false, color: { argb: TEXT_DARK } };
    wsScore.getRow(r).height = 19;
  });

  const buildSemesterBlock = (startRow: number, semesterIndex: 0 | 1) => {
    const monthStart = semesterIndex === 0 ? 0 : 6;
    const bannerLabel =
      semesterIndex === 0
        ? `SEMESTER 1 (JANUARI – JUNI ${year})`
        : `SEMESTER 2 (JULI – DESEMBER ${year})`;

    wsScore.mergeCells(startRow, 2, startRow, 26);
    wsScore.getCell(startRow, 2).value = bannerLabel;
    styleRange(wsScore, startRow, 2, startRow, 26, {
      fill: ROW_SECTION,
      font: { size: 10, bold: true, color: { argb: NAVY_DARK } },
      alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
      border: THIN_BORDER,
    });
    wsScore.getRow(startRow).height = 22;

    const h1 = startRow + 1;
    const h2 = startRow + 2;
    wsScore.mergeCells(h1, 2, h2, 2);
    wsScore.mergeCells(h1, 3, h2, 3);
    wsScore.mergeCells(h1, 4, h2, 4);
    wsScore.mergeCells(h1, 5, h2, 6);
    wsScore.mergeCells(h1, 7, h2, 7);
    wsScore.mergeCells(h1, 8, h2, 8);

    wsScore.getCell(h1, 2).value = 'No';
    wsScore.getCell(h1, 3).value = 'Category';
    wsScore.getCell(h1, 4).value = 'Weight\n(%)';
    wsScore.getCell(h1, 5).value = 'Performance Parameter';
    wsScore.getCell(h1, 7).value = 'Weight\n(%)';
    wsScore.getCell(h1, 8).value = 'Target';

    for (let i = 0; i < 6; i++) {
      const baseCol = 9 + i * 3;
      wsScore.mergeCells(h1, baseCol, h1, baseCol + 2);
      wsScore.getCell(h1, baseCol).value = `${SHORT_MONTHS_SCORECARD[monthStart + i]} ${year}`;
      wsScore.getCell(h2, baseCol).value = 'Actual';
      wsScore.getCell(h2, baseCol + 1).value = '% Ach';
      wsScore.getCell(h2, baseCol + 2).value = 'Value';
    }
    styleRange(wsScore, h1, 2, h2, 26, {
      fill: HEADER_BLUE,
      font: { size: 9, bold: true, color: { argb: NAVY_DARK } },
      alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
      border: THIN_BORDER,
    });
    wsScore.getRow(h1).height = 21;
    wsScore.getRow(h2).height = 19;

    const goalsCatRow = startRow + 3; // 12 or 42
    const goalsEndRow = startRow + 18; // 27 or 57
    const goalsSubRow = startRow + 19; // 28 or 58
    const behCatRow = startRow + 20; // 29 or 59
    const behEndRow = startRow + 25; // 34 or 64
    const behSubRow = startRow + 26; // 35 or 65
    const totalRow = startRow + 27; // 36 or 66

    // Category merges (Goals)
    wsScore.mergeCells(goalsCatRow, 2, goalsEndRow, 2);
    wsScore.mergeCells(goalsCatRow, 3, goalsEndRow, 3);
    wsScore.mergeCells(goalsCatRow, 4, goalsEndRow, 4);
    wsScore.getCell(goalsCatRow, 2).value = 1;
    wsScore.getCell(goalsCatRow, 3).value = 'Goals';
    wsScore.getCell(goalsCatRow, 4).value = 0.8;
    wsScore.getCell(goalsCatRow, 4).numFmt = '0%';
    styleRange(wsScore, goalsCatRow, 2, goalsEndRow, 4, {
      fill: ROW_WHITE,
      font: { size: 9, bold: true },
      alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
      border: THIN_BORDER,
    });

    // Group headers
    const sectionHeaderRows: [number, string, string, string][] = [
      [goalsCatRow, 'BUSINESS RESULT', '', ROW_SECTION],
      [goalsCatRow + 1, '1', 'Quality of Product & Process Research Improvement', ROW_GROUP],
      [goalsCatRow + 5, '2', 'Productivity & Improvement Level', ROW_GROUP],
      [goalsCatRow + 9, 'BUSINESS PROCESS / INITIATIVES', '', ROW_SECTION],
      [goalsCatRow + 10, '3', 'Maintaining "Product & Process Research Improvement System" Standard', ROW_GROUP],
      [goalsCatRow + 12, '', 'b. Basic Principle Operational Compliance', ROW_GROUP],
    ];
    sectionHeaderRows.forEach(([r, eVal, fVal, bg]) => {
      if (!fVal) {
        wsScore.mergeCells(r, 5, r, 26);
        wsScore.getCell(r, 5).value = eVal;
      } else {
        wsScore.getCell(r, 5).value = eVal;
        wsScore.getCell(r, 6).value = fVal;
      }
      styleRange(wsScore, r, 5, r, 26, {
        fill: bg,
        font: { size: 9, bold: true, color: { argb: NAVY_DARK } },
        border: THIN_BORDER,
        alignment: { vertical: 'middle', horizontal: 'left' },
      });
      if (eVal && fVal) wsScore.getCell(r, 5).alignment = { vertical: 'middle', horizontal: 'center' };
      wsScore.getRow(r).height = 20;
    });

    // 10 Goal indicator rows (exact offsets matching Rubi workbook rows 14..27 / 44..57)
    const goalRowSpecs: {
      offset: number;
      key: Exclude<keyof typeof kpiByMonth['Jan']['metrics'], 'resp' | 'pos' | 'exc' | 'compas' | 'team'>;
      label: string;
      weight: number;
      refs: string[];
    }[] = [
      { offset: 2, key: 'benefit', label: 'a. Benefit of Product & Process Research Improvement', weight: 0.1, refs: refBenefit },
      { offset: 3, key: 'sensory', label: 'b. Uji Beda dan Uji Mutu Hedonik Level', weight: 0.1, refs: refSensory },
      { offset: 4, key: 'speed', label: 'c. Speed of Product & Process Research Improvement', weight: 0.1, refs: refSpeed },
      { offset: 6, key: 'productivity', label: 'a. Productivity Level', weight: 0.15, refs: refProd },
      { offset: 7, key: 'improvement', label: 'b. Improvement Level', weight: 0.05, refs: refImp },
      { offset: 8, key: 'sla', label: 'c. SLA', weight: 0.1, refs: refSla },
      { offset: 11, key: 'compliance', label: 'a. Sistem Compliance', weight: 0.15, refs: refComp },
      { offset: 13, key: 'timeline', label: '  b1. Timeline Accuracy', weight: 0.075, refs: refTimeline },
      { offset: 14, key: 'reportAccuracy', label: '  b2. Report Accuracy', weight: 0.075, refs: refReport },
      { offset: 15, key: 'doc', label: 'c. Documentation & Filling (Audit Kuartalan)', weight: 0.1, refs: refDoc },
    ];

    goalRowSpecs.forEach((spec, idx) => {
      const r = goalsCatRow + spec.offset;
      const bg = idx % 2 === 1 ? ROW_ZEBRA : ROW_WHITE;
      wsScore.getCell(r, 6).value = spec.label;
      wsScore.getCell(r, 7).value = spec.weight;
      wsScore.getCell(r, 8).value = 1;
      styleRange(wsScore, r, 5, r, 26, {
        fill: bg,
        font: { size: 9 },
        border: THIN_BORDER,
        alignment: { vertical: 'middle' },
      });
      wsScore.getCell(r, 7).alignment = { vertical: 'middle', horizontal: 'center' };
      wsScore.getCell(r, 7).numFmt = '0.0%';
      wsScore.getCell(r, 8).alignment = { vertical: 'middle', horizontal: 'center' };
      wsScore.getCell(r, 8).numFmt = '0%';

      for (let i = 0; i < 6; i++) {
        const mIdx = monthStart + i;
        const baseCol = 9 + i * 3;
        const cAct = colLetter(baseCol);
        const cAch = colLetter(baseCol + 1);
        const cellMetric = kpiByMonth[MONTHS[mIdx]].metrics[spec.key];
        const yRatio = cellMetric.actualPct !== null ? cellMetric.actualPct / 100 : null;
        const valNum = cellMetric.value;
        const srcRef = spec.refs[mIdx];

        const actCell = wsScore.getCell(r, baseCol);
        actCell.value = srcRef
          ? { formula: `IF(${srcRef}="","",${srcRef})`, result: yRatio !== null ? yRatio : '' }
          : '';
        actCell.numFmt = '0.0%';
        actCell.alignment = { vertical: 'middle', horizontal: 'center' };

        const achCell = wsScore.getCell(r, baseCol + 1);
        achCell.value = {
          formula: `IF(${cAct}${r}="","",${cAct}${r}/$H$${r})`,
          result: yRatio !== null ? yRatio : '',
        };
        achCell.numFmt = '0.0%';
        achCell.alignment = { vertical: 'middle', horizontal: 'center' };
        achCell.font = {
          name: FONT_NAME,
          size: 9,
          bold: yRatio !== null,
          color: { argb: scoreColorForRatio(yRatio) },
        };

        const valCell = wsScore.getCell(r, baseCol + 2);
        valCell.value = {
          formula: `IF(${cAch}${r}="","",${cAch}${r}*$G$${r}*$D$${goalsCatRow}*100)`,
          result: valNum !== null ? valNum : '',
        };
        valCell.numFmt = '0.00';
        valCell.alignment = { vertical: 'middle', horizontal: 'center' };
        valCell.font = { name: FONT_NAME, size: 9, bold: true };
      }
      wsScore.getRow(r).height = 21;
    });

    // Subtotal Goals row (28 / 58)
    wsScore.mergeCells(goalsSubRow, 2, goalsSubRow, 6);
    wsScore.getCell(goalsSubRow, 2).value = 'SUBTOTAL GOALS (Bobot 80% — Skor Maksimal 80,00)';
    wsScore.getCell(goalsSubRow, 7).value = 1;
    wsScore.getCell(goalsSubRow, 7).numFmt = '0%';
    styleRange(wsScore, goalsSubRow, 2, goalsSubRow, 26, {
      fill: ROW_SECTION,
      font: { size: 9, bold: true, color: { argb: NAVY_DARK } },
      border: MED_BOTTOM_NAVY,
      alignment: { vertical: 'middle', horizontal: 'center' },
    });
    wsScore.getCell(goalsSubRow, 2).alignment = { vertical: 'middle', horizontal: 'left' };
    for (let i = 0; i < 6; i++) {
      const mIdx = monthStart + i;
      const valCol = 9 + i * 3 + 2;
      const cVal = colLetter(valCol);
      const mk = kpiByMonth[MONTHS[mIdx]];
      const cell = wsScore.getCell(goalsSubRow, valCol);
      cell.value = {
        formula: `IF(COUNT(${cVal}${goalsCatRow + 2}:${cVal}${goalsEndRow})=0,"",SUM(${cVal}${goalsCatRow + 2}:${cVal}${goalsEndRow}))`,
        result: mk.hasAnyGoalsData ? mk.goalsScore : '',
      };
      cell.numFmt = '0.00';
    }
    wsScore.getRow(goalsSubRow).height = 22;

    // Behavior Review section
    wsScore.mergeCells(behCatRow, 2, behEndRow, 2);
    wsScore.mergeCells(behCatRow, 3, behEndRow, 3);
    wsScore.mergeCells(behCatRow, 4, behEndRow, 4);
    wsScore.getCell(behCatRow, 2).value = 2;
    wsScore.getCell(behCatRow, 3).value = 'Behavior Review\n(360-Degree)';
    wsScore.getCell(behCatRow, 4).value = 0.2;
    wsScore.getCell(behCatRow, 4).numFmt = '0%';
    styleRange(wsScore, behCatRow, 2, behEndRow, 4, {
      fill: ROW_WHITE,
      font: { size: 9, bold: true },
      alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
      border: THIN_BORDER,
    });

    wsScore.mergeCells(behCatRow, 5, behCatRow, 26);
    wsScore.getCell(behCatRow, 5).value =
      'ATTITUDE / BEHAVIOR COMPETENCY (Input nilai 0%–100% pada kolom Actual saat penilaian 360°)';
    styleRange(wsScore, behCatRow, 5, behCatRow, 26, {
      fill: ROW_SECTION,
      font: { size: 9, bold: true, color: { argb: NAVY_DARK } },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', horizontal: 'left' },
    });
    wsScore.getRow(behCatRow).height = 19;

    const behItems: { key: 'resp' | 'pos' | 'exc' | 'compas' | 'team'; label: string }[] = [
      { key: 'resp', label: 'Responsiveness' },
      { key: 'pos', label: 'Positivity' },
      { key: 'exc', label: 'Excellence' },
      { key: 'compas', label: 'Compassion' },
      { key: 'team', label: 'Teamwork' },
    ];
    behItems.forEach((b, idx) => {
      const r = behCatRow + 1 + idx;
      wsScore.getCell(r, 5).value = idx + 1;
      wsScore.getCell(r, 6).value = b.label;
      wsScore.getCell(r, 7).value = 0.2;
      wsScore.getCell(r, 8).value = 1;
      styleRange(wsScore, r, 5, r, 26, {
        fill: ROW_WHITE,
        font: { size: 9 },
        border: THIN_BORDER,
        alignment: { vertical: 'middle' },
      });
      wsScore.getCell(r, 5).alignment = { vertical: 'middle', horizontal: 'center' };
      wsScore.getCell(r, 7).alignment = { vertical: 'middle', horizontal: 'center' };
      wsScore.getCell(r, 7).numFmt = '0%';
      wsScore.getCell(r, 8).alignment = { vertical: 'middle', horizontal: 'center' };
      wsScore.getCell(r, 8).numFmt = '0%';

      for (let i = 0; i < 6; i++) {
        const mIdx = monthStart + i;
        const baseCol = 9 + i * 3;
        const cAct = colLetter(baseCol);
        const cAch = colLetter(baseCol + 1);
        const cellMetric = kpiByMonth[MONTHS[mIdx]].metrics[b.key];
        const ratio = cellMetric.actualPct !== null ? cellMetric.actualPct / 100 : null;

        const actCell = wsScore.getCell(r, baseCol);
        actCell.value = ratio !== null ? ratio : '';
        actCell.fill = fillSolid(ROW_CREAM);
        actCell.numFmt = '0.0%';
        actCell.alignment = { vertical: 'middle', horizontal: 'center' };

        const achCell = wsScore.getCell(r, baseCol + 1);
        achCell.value = {
          formula: `IF(${cAct}${r}="","",${cAct}${r}/$H$${r})`,
          result: ratio !== null ? ratio : '',
        };
        achCell.numFmt = '0.0%';
        achCell.alignment = { vertical: 'middle', horizontal: 'center' };

        const valCell = wsScore.getCell(r, baseCol + 2);
        valCell.value = {
          formula: `IF(${cAch}${r}="","",${cAch}${r}*$G$${r}*$D$${behCatRow}*100)`,
          result: cellMetric.value !== null ? cellMetric.value : '',
        };
        valCell.numFmt = '0.00';
        valCell.alignment = { vertical: 'middle', horizontal: 'center' };
      }
      wsScore.getRow(r).height = 19;
    });

    // Subtotal Behavior row (35 / 65)
    wsScore.mergeCells(behSubRow, 2, behSubRow, 6);
    wsScore.getCell(behSubRow, 2).value = 'SUBTOTAL BEHAVIOR REVIEW (Bobot 20% — Skor Maksimal 20,00)';
    wsScore.getCell(behSubRow, 7).value = 1;
    wsScore.getCell(behSubRow, 7).numFmt = '0%';
    styleRange(wsScore, behSubRow, 2, behSubRow, 26, {
      fill: ROW_SECTION,
      font: { size: 9, bold: true, color: { argb: TEXT_DARK } },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', horizontal: 'center' },
    });
    wsScore.getCell(behSubRow, 2).alignment = { vertical: 'middle', horizontal: 'left' };
    for (let i = 0; i < 6; i++) {
      const mIdx = monthStart + i;
      const valCol = 9 + i * 3 + 2;
      const cVal = colLetter(valCol);
      const mk = kpiByMonth[MONTHS[mIdx]];
      const cell = wsScore.getCell(behSubRow, valCol);
      cell.value = {
        formula: `IF(COUNT(${cVal}${behCatRow + 1}:${cVal}${behEndRow})=0,"",SUM(${cVal}${behCatRow + 1}:${cVal}${behEndRow}))`,
        result: mk.hasAnyBehaviorData ? mk.behaviorScore : '',
      };
      cell.numFmt = '0.00';
    }
    wsScore.getRow(behSubRow).height = 21;

    // TOTAL IPP row (36 / 66)
    wsScore.mergeCells(totalRow, 2, totalRow, 3);
    wsScore.getCell(totalRow, 2).value = 'TOTAL IPP';
    wsScore.getCell(totalRow, 4).value = {
      formula: `D${goalsCatRow}+D${behCatRow}`,
      result: 1,
    };
    wsScore.getCell(totalRow, 4).numFmt = '0%';
    wsScore.mergeCells(totalRow, 5, totalRow, 8);
    wsScore.getCell(totalRow, 5).value = 'SKOR TOTAL (GOALS + BEHAVIOR)';
    styleRange(wsScore, totalRow, 2, totalRow, 26, {
      fill: ROW_SUBTOTAL,
      font: { size: 10, bold: true, color: { argb: NAVY_DARK } },
      border: MED_BOTTOM_NAVY,
      alignment: { vertical: 'middle', horizontal: 'center' },
    });
    wsScore.getCell(totalRow, 5).alignment = { vertical: 'middle', horizontal: 'left' };
    for (let i = 0; i < 6; i++) {
      const mIdx = monthStart + i;
      const valCol = 9 + i * 3 + 2;
      const cVal = colLetter(valCol);
      const mk = kpiByMonth[MONTHS[mIdx]];
      const cell = wsScore.getCell(totalRow, valCol);
      cell.value = {
        formula: `IF(AND(${cVal}${goalsSubRow}="",${cVal}${behSubRow}=""),"",SUM(${cVal}${goalsSubRow},${cVal}${behSubRow}))`,
        result: mk.hasAnyData ? mk.totalScore : '',
      };
      cell.numFmt = '0.00';
    }
    wsScore.getRow(totalRow).height = 24;
  };

  buildSemesterBlock(9, 0);
  buildSemesterBlock(39, 1);

  // Catatan row 67
  wsScore.mergeCells('B67:Z67');
  wsScore.getCell('B67').value =
    'Catatan: (1) Seluruh nilai Actual ditarik langsung dari kolom L (Act Performance YTD) pada masing-masing tabel detail di Sheet 1–3 (Opsi A — tanpa tabel rekap terpisah). (2) Kuartal Audit Documentation & Filling yang belum terbit dibiarkan kosong agar tidak dihitung 0%.';
  styleRange(wsScore, 67, 2, 67, 26, {
    fill: ROW_WHITE,
    font: { size: 8, italic: true, color: { argb: TEXT_MUTED } },
    alignment: { vertical: 'middle', horizontal: 'left', wrapText: true },
  });
  wsScore.getRow(67).height = 24;

  // Pengesahan block rows 69–74
  const approvers = resolveApprovers(employee, teamUsers);
  const sigMerges: [number, number][] = [
    [2, 6],
    [7, 11],
    [12, 16],
    [17, 21],
  ];
  const sigRowsData: [number, string[], boolean][] = [
    [69, ['PENGESAHAN', 'Disusun oleh,', 'Diperiksa oleh,', 'Disetujui oleh,'], true],
    [70, ['NAMA', displayName, approvers.sectionHeadName, approvers.managerName], false],
    [74, ['JABATAN', displayTitle, approvers.sectionHeadTitle, approvers.managerTitle], false],
  ];
  sigRowsData.forEach(([r, vals, isHdr]) => {
    sigMerges.forEach(([c1, c2], idx) => {
      wsScore.mergeCells(r, c1, r, c2);
      wsScore.getCell(r, c1).value = vals[idx];
      styleRange(wsScore, r, c1, r, c2, {
        fill: isHdr ? HEADER_BLUE : ROW_WHITE,
        font: { size: 9, bold: isHdr || idx === 0, color: { argb: isHdr ? NAVY_DARK : TEXT_DARK } },
        alignment: { vertical: 'middle', horizontal: idx === 0 ? 'left' : 'center' },
        border: THIN_BORDER,
      });
    });
    wsScore.getRow(r).height = isHdr ? 22 : 20;
  });
  sigMerges.forEach(([c1, c2], idx) => {
    wsScore.mergeCells(71, c1, 73, c2);
    if (idx === 0) wsScore.getCell(71, c1).value = 'TANDA TANGAN';
    styleRange(wsScore, 71, c1, 73, c2, {
      fill: ROW_WHITE,
      font: { size: 9, bold: idx === 0 },
      alignment: { vertical: 'middle', horizontal: idx === 0 ? 'left' : 'center' },
      border: THIN_BORDER,
    });
  });

  // Page setup for all 6 sheets
  [wsScore, wsS1, wsS2, wsS3, wsCost, wsImp].forEach((sheet, idx) => {
    sheet.pageSetup = {
      orientation: idx === 5 ? 'portrait' : 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    };
  });

  writeSynergyMetaSheet(
    wb,
    closedProjects.map((item) => ({
      projectId: item.project.id,
      kodeProject: item.project.kodeProject,
      namaProject: item.project.namaProject,
      section: item.project.section,
      year,
      monthKey: `${year}-${String(item.monthIndex + 1).padStart(2, '0')}`,
      picKey: normPic,
    }))
  );

  const rawBuffer: unknown = await wb.xlsx.writeBuffer();
  const buffer: ArrayBuffer =
    rawBuffer instanceof ArrayBuffer
      ? rawBuffer
      : ArrayBuffer.isView(rawBuffer)
        ? (rawBuffer.buffer as ArrayBuffer).slice(
            rawBuffer.byteOffset,
            rawBuffer.byteOffset + rawBuffer.byteLength
          )
        : new Uint8Array(rawBuffer as ArrayLike<number>).buffer;

  return {
    buffer,
    filename: buildImpFilename(employee, normPic, year, clampedCutoff),
    sheetNames: [scorecardSheetName, s1Name, s2Name, s3Name, s4Name, s5Name],
    projectCount: closedProjects.length,
    sensoryCount: totalSensoryCount,
    reportDocCount: totalReportDocCount,
  };
}

export async function exportImpStaffIPPToExcel(
  options: ImpStaffIPPExportOptions
): Promise<string> {
  const result = await buildImpStaffIPPWorkbook(options);
  const blob = new Blob([result.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = result.filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return result.filename;
}

