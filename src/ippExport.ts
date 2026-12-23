import ExcelJS from 'exceljs';
import {
  BehaviorScores,
  EmployeeSupportData,
  Project,
  ReportDocumentEntry,
  UserAccount,
} from './types';
import {
  MONTHS,
  extractYearFromDate,
  getEffectiveProjectStatus,
  getMonthSupportData,
  getQualitativeResultScore,
  isValidISODate,
} from './utils';
import { sanitizeWorkbookForExport } from './utils/excelSanitize';
import {
  IPP_MONTHS_ID,
  IPP_SHORT_MONTHS_ID,
  MonthlyCostTrialSummary,
  ResolvedIppProject,
  buildMonthlyCostTrialBlocks,
  computeMonthlyCostTrialTotals,
  resolveIppSummarySheetName,
  resolveProjectActualCompletionDate,
  resolveProjectBriefingDate,
  selectIppProjects,
  writeSynergyMetaSheet,
} from './ippHelpers';

export {
  IPP_MONTHS_ID,
  IPP_SHORT_MONTHS_ID,
  buildMonthlyCostTrialBlocks,
  computeMonthlyCostTrialTotals,
  resolveIppSummarySheetName,
  resolveProjectActualCompletionDate,
  resolveProjectBriefingDate,
  selectIppProjects,
};
export type { MonthlyCostTrialSummary, ResolvedIppProject };

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

const SHEET_1_NAME = '1. Quality of MTRI';
const SHEET_2_NAME = '2. Productivity & Imp. Level';
const SHEET_3_NAME = '3. Maintaining MTRI System Std.';
const SHEET_COST_NAME = 'Cost Trial';

function solidFill(argb: string): ExcelJS.Fill {
  return {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb },
  };
}

function isoToUtcDate(iso?: string): Date | null {
  if (!iso || !isValidISODate(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function diffCalendarDays(startIso?: string, endIso?: string): number | null {
  const s = isoToUtcDate(startIso);
  const e = isoToUtcDate(endIso);
  if (!s || !e) return null;
  return Math.round((e.getTime() - s.getTime()) / 86400000);
}

function getMonthNumber(iso?: string): number {
  if (!iso || !isValidISODate(iso)) return 0;
  return Number(iso.slice(5, 7));
}

function getDayNumber(iso?: string): number {
  if (!iso || !isValidISODate(iso)) return 0;
  return Number(iso.slice(8, 10));
}

function estimateRowHeight(text: string, charsPerLine = 92, basePt = 18): number {
  if (!text) return basePt;
  const lines = text.split('\n');
  let visualLines = 0;
  for (const line of lines) {
    visualLines += Math.max(1, Math.ceil(line.length / charsPerLine));
  }
  return Math.max(basePt, visualLines * 17 + 4);
}

function excelColLetter(colNum: number): string {
  let n = colNum;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}



/**
 * IPP 3A stage mapping per specification Section 4.2.
 * Excludes S9 (8), S11 (10), S12 (11), S14 (13). Supports PT1/PT2 when pt2TargetDate exists.
 */
export interface IppComplianceStageRow {
  label: string;
  plannedDate: string;
  actualDate: string;
  plannedMonthId: string;
  isCrossMonthActual: boolean;
  index: 0 | 1;
}

const COMPLIANCE_STAGE_DEFS: Array<{ idx: number; label: string }> = [
  { idx: 0, label: 'Briefing PRF & Timeline' },
  { idx: 1, label: 'Review PRF, Process & Planning' },
  { idx: 2, label: 'Pemenuhan Bahan Baku & Alat' },
  { idx: 3, label: 'Trial Produk' },
  { idx: 4, label: 'Benchtop Produksi' },
  { idx: 5, label: 'PT' },
  { idx: 6, label: 'Evaluasi Produk' },
  { idx: 7, label: 'Benchtop Store' },
  { idx: 9, label: 'Surat Informasi/LHP/Resume Internal' },
  { idx: 12, label: 'Serah Terima Dok LHP ke req' },
];

export function buildComplianceStagesForProject(item: ResolvedIppProject): IppComplianceStageRow[] {
  const { project, plannedDatesMap, actualDatesMap } = item;
  const skipped = project.skippedSteps || {};
  const hasPt2 = Boolean(project.pt2TargetDate && isValidISODate(project.pt2TargetDate));

  const rawStages: Array<{ baseLabel: string; plannedDate: string; actualDate: string }> = [];

  for (const def of COMPLIANCE_STAGE_DEFS) {
    if (skipped[def.idx]) continue;

    if (def.idx === 5) {
      if (project.steps[5]) {
        const pt1Plan = plannedDatesMap[5];
        const pt1Actual = actualDatesMap[5];
        if (pt1Plan && isValidISODate(pt1Plan) && pt1Actual && isValidISODate(pt1Actual)) {
          rawStages.push({
            baseLabel: hasPt2 ? 'PT 1' : 'PT',
            plannedDate: pt1Plan,
            actualDate: pt1Actual,
          });
        }
      }
      if (hasPt2 && project.pt2TargetDate) {
        const pt2Plan = project.pt2TargetDate.slice(0, 10);
        // Check if extendHistory holds a revised pt2TargetDate as actual
        const lastExtPt2 = (project.extendHistory || [])
          .map((e) => e.pt2TargetDate)
          .filter((d): d is string => Boolean(d && isValidISODate(d)))
          .pop();
        const pt2Actual = lastExtPt2 ? lastExtPt2.slice(0, 10) : pt2Plan;
        rawStages.push({
          baseLabel: 'PT 2',
          plannedDate: pt2Plan,
          actualDate: pt2Actual,
        });
      }
      continue;
    }

    if (!project.steps[def.idx]) continue;

    const plan = plannedDatesMap[def.idx];
    const act = actualDatesMap[def.idx];
    if (!plan || !isValidISODate(plan) || !act || !isValidISODate(act)) continue;

    rawStages.push({
      baseLabel: def.label,
      plannedDate: plan,
      actualDate: act,
    });
  }

  // Fallback if a completed project had no planned stage dates at all
  if (rawStages.length === 0) {
    rawStages.push({
      baseLabel: 'Serah Terima Dok LHP ke req',
      plannedDate: item.initialTargetDate,
      actualDate: item.completionDate,
    });
  }

  return rawStages.map((s, idx) => {
    const letter = String.fromCharCode(97 + idx); // a, b, c...
    const pMonth = getMonthNumber(s.plannedDate);
    const aMonth = getMonthNumber(s.actualDate);
    const pYear = extractYearFromDate(s.plannedDate);
    const aYear = extractYearFromDate(s.actualDate);
    const diff = diffCalendarDays(s.plannedDate, s.actualDate);
    return {
      label: `${letter}. ${s.baseLabel}`,
      plannedDate: s.plannedDate,
      actualDate: s.actualDate,
      plannedMonthId: IPP_MONTHS_ID[Math.max(0, pMonth - 1)] || '',
      isCrossMonthActual: pMonth !== aMonth || pYear !== aYear,
      index: diff !== null && diff > 0 ? 0 : 1,
    };
  });
}

/**
 * Formats qualitative 1B/1C result text cleanly and evaluates IPP score index
 * synchronized 1:1 with in-app `getQualitativeResultScore` (any non-empty text = 1 / 100%,
 * empty or bare `Other:` = null waiting for data).
 */
function resolveIppQualitativeResult(raw?: string): { text: string; index: number | null } {
  if (!raw) return { text: '', index: null };
  const trimmed = raw.trim();
  if (!trimmed) return { text: '', index: null };
  if (/^other:\s*$/i.test(trimmed)) return { text: '', index: null };
  const cleaned = trimmed.replace(/^other:\s*/i, '').trim();
  if (!cleaned) return { text: '', index: null };
  const score = getQualitativeResultScore(trimmed);
  return { text: cleaned, index: Number((score / 100).toFixed(2)) };
}

/**
 * Resolves 3B Report Accuracy documents for a project.
 * Uses `project.reportDocuments` if present, falls back to `documentRevisions` with default 'LHP',
 * or a waiting-data placeholder row when neither is recorded.
 */
export function resolveProjectReportDocuments(
  project: Project
): Array<{ name: string; revisions: number | null }> {
  if (Array.isArray(project.reportDocuments) && project.reportDocuments.length > 0) {
    return project.reportDocuments.map((d: ReportDocumentEntry) => ({
      name: d.name.trim() || 'LHP',
      revisions: typeof d.revisions === 'number' && !Number.isNaN(d.revisions) ? d.revisions : 0,
    }));
  }
  if (typeof project.documentRevisions === 'number' && !Number.isNaN(project.documentRevisions)) {
    return [{ name: 'LHP', revisions: project.documentRevisions }];
  }
  return [{ name: 'LHP', revisions: null }];
}

/**
 * Maps monthly docScore (0..100) from SupportDataForm into the 4 IPP quarters (Q1..Q4).
 * Returns normalized actual value (0..1) if any month in the quarter up to `upToMonth` has docScore > 0, else null.
 */
export function resolveQuarterlyDocAudit(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string,
  upToMonth: number
): Array<{ label: string; period: string; actual: number | null }> {
  const quarters = [
    { label: 'AUDIT DOKUMEN - PERIODE JANUARI - MARET', period: 'JAN - MAR', months: [1, 2, 3] },
    { label: 'AUDIT DOKUMEN - PERIODE APRIL - JUNI', period: 'APR - JUNI', months: [4, 5, 6] },
    { label: 'AUDIT DOKUMEN - PERIODE JULI - SEPTEMBER', period: 'JUL - SEP', months: [7, 8, 9] },
    { label: 'AUDIT DOKUMEN - PERIODE OKTOBER - DESEMBER', period: 'OKT - DES', months: [10, 11, 12] },
  ];

  return quarters.map((q) => {
    const scores: number[] = [];
    for (const m of q.months) {
      if (m > upToMonth) continue;
      const mData = getMonthSupportData(manualKPIs, picKey, year, MONTHS[m - 1]);
      if (mData && typeof mData.docScore === 'number' && mData.docScore > 0) {
        scores.push(Math.max(0, Math.min(100, mData.docScore)));
      }
    }
    if (scores.length === 0) {
      return { label: q.label, period: q.period, actual: null };
    }
    const avgPct = scores.reduce((a, b) => a + b, 0) / scores.length;
    return {
      label: q.label,
      period: q.period,
      actual: Number((avgPct / 100).toFixed(4)),
    };
  });
}



/**
 * Renders a crisp high-DPI PNG bar chart of monthly Cost Trial totals matching
 * the IPP reference visual style ("Cost Trial Project <YEAR>").
 * Returns base64 PNG string (without data URI prefix) in browser environments, or undefined in Node.
 */
export function renderCostTrialChartPng(
  summaries: MonthlyCostTrialSummary[],
  year: string
): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  const width = 920;
  const height = 460;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  // White background + subtle border
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#D9D9D9';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  // Title
  ctx.fillStyle = '#404040';
  ctx.font = 'bold 20px Calibri, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Cost Trial Project ${year}`, width / 2, 36);

  const padLeft = 128;
  const padRight = 32;
  const padTop = 64;
  const padBottom = 74;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(...summaries.map((s) => s.total), 0);
  const niceStep =
    maxVal <= 0
      ? 200000
      : Math.pow(10, Math.floor(Math.log10(maxVal / 5))) *
        (maxVal / 5 / Math.pow(10, Math.floor(Math.log10(maxVal / 5))) <= 2
          ? 2
          : maxVal / 5 / Math.pow(10, Math.floor(Math.log10(maxVal / 5))) <= 5
          ? 5
          : 10);
  const yMax = Math.max(niceStep * 5, Math.ceil(maxVal / niceStep) * niceStep);
  const gridLines = Math.max(4, Math.min(7, Math.round(yMax / niceStep)));

  const formatRp = (val: number) =>
    `Rp${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // Horizontal gridlines & Y labels
  ctx.font = '12px Calibri, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= gridLines; i++) {
    const val = (yMax / gridLines) * i;
    const y = padTop + plotH - (val / yMax) * plotH;
    ctx.strokeStyle = i === 0 ? '#A6A6A6' : '#E5E7EB';
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + plotW, y);
    ctx.stroke();

    ctx.fillStyle = '#595959';
    ctx.fillText(formatRp(val), padLeft - 10, y);
  }

  // Y-axis title
  ctx.save();
  ctx.translate(22, padTop + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#404040';
  ctx.font = 'bold 13px Calibri, Arial, sans-serif';
  ctx.fillText('Biaya (Rp)', 0, 0);
  ctx.restore();

  // Bars & X labels
  const count = Math.max(1, summaries.length);
  const slotW = plotW / count;
  const barW = Math.min(46, Math.max(18, slotW * 0.48));

  summaries.forEach((s, idx) => {
    const centerX = padLeft + slotW * idx + slotW / 2;
    const barH = yMax > 0 ? (s.total / yMax) * plotH : 0;
    const barY = padTop + plotH - barH;

    if (barH > 0) {
      ctx.fillStyle = '#4F81BD';
      ctx.fillRect(centerX - barW / 2, barY, barW, barH);
    }

    // Value label above bar
    ctx.fillStyle = '#333333';
    ctx.font = '11px Calibri, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(formatRp(s.total), centerX, Math.max(padTop + 12, barY - 6));

    // Month label on X axis
    ctx.fillStyle = '#595959';
    ctx.font = '12px Calibri, Arial, sans-serif';
    ctx.textBaseline = 'top';
    const xLabel = count > 8 ? s.monthName.slice(0, 3) : s.monthName;
    ctx.fillText(xLabel, centerX, padTop + plotH + 10);
  });

  // X-axis title
  ctx.fillStyle = '#404040';
  ctx.font = 'bold 13px Calibri, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('Bulan', padLeft + plotW / 2, padTop + plotH + 38);

  const dataUrl = canvas.toDataURL('image/png');
  return dataUrl.replace(/^data:image\/png;base64,/, '');
}

interface IndicatorCellLink {
  cellRef: string; // e.g. 'L7'
  sheetName: string;
  cachedValue: number | null; // 0..1 or null if waiting for data
}

export interface IPPExportOptions {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  picKey: string;
  year: string;
  upToMonth: number; // 1..12
  employee?: UserAccount;
  costTrialChartPng?: string;
}

function styleDetailHeaderRow(
  sheet: ExcelJS.Worksheet,
  rowNum: number,
  headers: string[],
  fontName = 'Roboto Light'
) {
  const row = sheet.getRow(rowNum);
  row.height = 34;
  headers.forEach((h, i) => {
    const cell = sheet.getCell(rowNum, 2 + i);
    cell.value = h;
    cell.font = { name: fontName, size: 11, bold: true, color: { argb: 'FF000000' } };
    cell.fill = solidFill('FFFFFF00');
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });
}

function addDarkSeparatorRow(sheet: ExcelJS.Worksheet, rowNum: number) {
  const row = sheet.getRow(rowNum);
  row.height = 12;
  sheet.mergeCells(`B${rowNum}:L${rowNum}`);
  for (let c = 2; c <= 12; c++) {
    const cell = sheet.getCell(rowNum, c);
    cell.fill = solidFill('FF7F7F7F');
    cell.border = THIN_BORDER;
  }
}

/**
 * Builds the complete 5-sheet IPP Achievement Performance Excel workbook
 * matching the specification in `ipp_kpi_acuan_export_ecf1dc39.md` and screenshots.
 */
export function buildIPPWorkbook(options: IPPExportOptions): ExcelJS.Workbook {
  const { projects, manualKPIs, year, employee, costTrialChartPng } = options;
  const picKey = options.picKey.trim().toUpperCase();
  const upToMonth = Math.max(1, Math.min(12, Math.round(options.upToMonth || 12)));
  const resolvedYear =
    year && year !== 'All' ? year : String(new Date().getFullYear());

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'R&D Synergy 2.0';
  workbook.created = new Date();

  const summarySheetName = resolveIppSummarySheetName(employee, picKey);

  // Create worksheets in exact IPP tab order
  const summarySheet = workbook.addWorksheet(summarySheetName, {
    views: [{ zoomScale: 50 }],
  });
  const sheet1 = workbook.addWorksheet(SHEET_1_NAME, {
    views: [{ zoomScale: 55 }],
  });
  const sheet2 = workbook.addWorksheet(SHEET_2_NAME, {
    views: [{ zoomScale: 66 }],
  });
  const sheet3 = workbook.addWorksheet(SHEET_3_NAME, {
    views: [{ zoomScale: 55 }],
  });
  const sheetCost = workbook.addWorksheet(SHEET_COST_NAME, {
    views: [{ zoomScale: 85 }],
  });

  // Select and group Closed projects from the app:
  // - `projectsByMonth` (Completed + Hold/Cancel) -> Productivity (2A) & Cost Trial
  // - `qualityProjectsByMonth` (Completed only, excluding Hold/Cancel) -> Quality (1A-1D) & System Standard (3A-3B)
  const ippProjects = selectIppProjects(projects, picKey, resolvedYear, upToMonth);
  const projectsByMonth = new Map<number, ResolvedIppProject[]>();
  const qualityProjectsByMonth = new Map<number, ResolvedIppProject[]>();
  for (let m = 1; m <= upToMonth; m++) {
    projectsByMonth.set(m, []);
    qualityProjectsByMonth.set(m, []);
  }
  for (const item of ippProjects) {
    projectsByMonth.get(item.completionMonth)?.push(item);
    if (getEffectiveProjectStatus(item.project) === 'Completed') {
      qualityProjectsByMonth.get(item.completionMonth)?.push(item);
    }
  }

  // Track exact L-cell links per indicator & month (1..12)
  type IndCode = '1A' | '1B' | '1C' | '1D' | '2A' | '2B' | '2C' | '3A' | '3B' | '3C';
  const links: Record<IndCode, Record<number, IndicatorCellLink>> = {
    '1A': {},
    '1B': {},
    '1C': {},
    '1D': {},
    '2A': {},
    '2B': {},
    '2C': {},
    '3A': {},
    '3B': {},
    '3C': {},
  };

  // ============================================================================
  // SHEET 1: 1. Quality of MTRI (1A, 1B, 1C, 1D)
  // ============================================================================
  const s1Widths = [9.2, 7.5, 116.8, 16.8, 24.3, 15.8, 35.3, 15.8, 12, 20, 36.3, 19.3, 9.2];
  s1Widths.forEach((w, i) => {
    sheet1.getColumn(i + 1).width = w;
  });

  sheet1.getRow(1).height = 24;
  sheet1.getCell('B1').value = 1;
  sheet1.getCell('B1').font = { name: 'Roboto Light', size: 16, bold: true };
  sheet1.getCell('B1').alignment = { vertical: 'middle', horizontal: 'center' };
  sheet1.getCell('C1').value = 'Quality of Machine & Tools Research Improvement';
  sheet1.getCell('C1').font = { name: 'Roboto Light', size: 16, bold: true };
  sheet1.getCell('C1').alignment = { vertical: 'middle', horizontal: 'left' };

  let r1 = 5;

  const buildSheet1Section = (
    code: '1A' | '1B' | '1C' | '1D',
    sectionTitle: string,
    headers: string[],
    useMonthSeparators: boolean
  ) => {
    sheet1.getCell(r1, 2).value = sectionTitle;
    sheet1.getCell(r1, 2).font = { name: 'Roboto Light', size: 11, bold: true };
    sheet1.getRow(r1).height = 19;
    r1++;

    styleDetailHeaderRow(sheet1, r1, headers);
    r1++;

    const sectionStartRow = r1;
    let runningNo = 0;
    const monthJValues: number[] = [];
    let lastFilledLCell: ExcelJS.Cell | null = null;

    for (let m = 1; m <= upToMonth; m++) {
      const mProjects = qualityProjectsByMonth.get(m) || [];
      const blockStart = r1;
      const monthName = IPP_MONTHS_ID[m - 1];
      const numericIndices: number[] = [];

      if (mProjects.length === 0) {
        // Empty placeholder row so month m still has a valid guarded J & L cell
        const row = sheet1.getRow(r1);
        row.height = 20;
        sheet1.getCell(r1, 2).value = '';
        sheet1.getCell(r1, 3).value = '';
        sheet1.getCell(r1, 4).value = picKey;
        sheet1.getCell(r1, 5).value = '';
        sheet1.getCell(r1, 6).value = monthName;
        sheet1.getCell(r1, 7).value = '';
        sheet1.getCell(r1, 8).value = '';
        sheet1.getCell(r1, 9).value = '';
        sheet1.getCell(r1, 11).value = '';
        for (let c = 2; c <= 12; c++) {
          const cell = sheet1.getCell(r1, c);
          cell.font = { name: 'Roboto Light', size: 11 };
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
          cell.border = THIN_BORDER;
        }
        r1++;
      } else {
        for (const item of mProjects) {
          runningNo++;
          const displayName = item.project.namaProject.replace(/ — /g, '\n');
          const row = sheet1.getRow(r1);
          row.height = estimateRowHeight(displayName, 92, 20);

          const cellB = sheet1.getCell(r1, 2);
          const cellC = sheet1.getCell(r1, 3);
          const cellD = sheet1.getCell(r1, 4);
          const cellE = sheet1.getCell(r1, 5);
          const cellF = sheet1.getCell(r1, 6);
          const cellG = sheet1.getCell(r1, 7);
          const cellH = sheet1.getCell(r1, 8);
          const cellI = sheet1.getCell(r1, 9);
          const cellK = sheet1.getCell(r1, 11);

          cellB.value = runningNo;
          cellC.value = displayName;
          cellD.value = picKey;
          cellF.value = monthName;
          cellK.value = '';

          let isLate = false;

          if (code === '1A') {
            const targetMonth = getMonthNumber(item.initialTargetDate);
            const targetYear = extractYearFromDate(item.initialTargetDate);
            const sameMonth = targetMonth === item.completionMonth && targetYear === item.completionYear;
            if (sameMonth) {
              cellE.value = getDayNumber(item.initialTargetDate);
            } else {
              const dt = isoToUtcDate(item.initialTargetDate);
              cellE.value = dt || item.initialTargetDate;
              if (dt) cellE.numFmt = 'd-mmm';
            }
            cellG.value = getDayNumber(item.completionDate);
            cellH.value = item.timelineIndex;
            cellH.numFmt = '0%';
            cellI.value = item.timelineIndex;
            numericIndices.push(item.timelineIndex);
            isLate = item.timelineIndex === 0;
          } else if (code === '1B') {
            const res = resolveIppQualitativeResult(item.project.benefitResult);
            cellE.value = 'sama';
            cellG.value = res.text;
            if (res.index !== null) {
              cellH.value = res.index;
              cellH.numFmt = '0%';
              cellI.value = res.index;
              numericIndices.push(res.index);
            } else {
              cellH.value = '';
              cellI.value = '';
            }
          } else if (code === '1C') {
            const res = resolveIppQualitativeResult(item.project.sensoricResult);
            if (res.index !== null) {
              cellE.value = res.text === '-' ? '-' : 'sesuai target sensory';
              cellG.value = res.text;
              cellH.value = res.index;
              cellH.numFmt = '0%';
              cellI.value = res.index;
              numericIndices.push(res.index);
            } else {
              cellE.value = '';
              cellG.value = '';
              cellH.value = '';
              cellI.value = '';
            }
          } else {
            // 1D Speed
            const stdDays = item.stdDurationDays !== null ? Math.max(0, item.stdDurationDays) : '';
            const actDays = item.actualDurationDays !== null ? Math.max(0, item.actualDurationDays) : '';
            cellE.value = stdDays;
            cellG.value = actDays;
            if (stdDays !== '' && actDays !== '') {
              cellH.value = {
                formula: `IF(OR(E${r1}="",G${r1}=""),"",IF(G${r1}<=E${r1},1,0))`,
                result: item.speedIndex,
              };
              cellH.numFmt = '0%';
              cellI.value = {
                formula: `IF(H${r1}="","",H${r1})`,
                result: item.speedIndex,
              };
              numericIndices.push(item.speedIndex);
              isLate = item.speedIndex === 0;
            } else {
              cellH.value = item.speedIndex;
              cellH.numFmt = '0%';
              cellI.value = item.speedIndex;
              numericIndices.push(item.speedIndex);
              isLate = item.speedIndex === 0;
            }
          }

          for (let c = 2; c <= 12; c++) {
            const cell = sheet1.getCell(r1, c);
            const isRed = isLate && (c === 7 || c === 8 || c === 9);
            cell.font = {
              name: 'Roboto Light',
              size: c === 3 ? 12 : 11,
              color: { argb: isRed ? 'FFFF0000' : 'FF000000' },
            };
            cell.alignment = {
              vertical: 'middle',
              horizontal: c === 3 ? 'justify' : 'center',
              wrapText: true,
            };
            cell.border = THIN_BORDER;
          }
          r1++;
        }
      }

      const blockEnd = r1 - 1;

      // Merge J & L vertically across month block
      if (blockEnd > blockStart) {
        sheet1.mergeCells(`J${blockStart}:J${blockEnd}`);
        sheet1.mergeCells(`L${blockStart}:L${blockEnd}`);
      }

      const monthAvg =
        numericIndices.length > 0
          ? numericIndices.reduce((a, b) => a + b, 0) / numericIndices.length
          : null;
      if (monthAvg !== null) {
        monthJValues.push(monthAvg);
      }
      const cumAvg =
        monthAvg !== null && monthJValues.length > 0
          ? monthJValues.reduce((a, b) => a + b, 0) / monthJValues.length
          : null;

      const cellJ = sheet1.getCell(blockStart, 10);
      cellJ.value = {
        formula: `IF(COUNT(I${blockStart}:I${blockEnd})=0,"",AVERAGE(I${blockStart}:I${blockEnd}))`,
        result: monthAvg !== null ? monthAvg : '',
      };
      cellJ.numFmt = '0%';
      cellJ.font = { name: 'Roboto Light', size: 11 };
      cellJ.alignment = { vertical: 'middle', horizontal: 'center' };

      const cellL = sheet1.getCell(blockStart, 12);
      cellL.value = {
        formula: `IF(J${blockStart}="","",AVERAGE(J$${sectionStartRow}:J${blockEnd}))`,
        result: cumAvg !== null ? cumAvg : '',
      };
      cellL.numFmt = '0%';
      cellL.font = { name: 'Roboto Light', size: 11 };
      cellL.alignment = { vertical: 'middle', horizontal: 'center' };

      for (let rr = blockStart; rr <= blockEnd; rr++) {
        sheet1.getCell(rr, 10).border = THIN_BORDER;
        sheet1.getCell(rr, 12).border = THIN_BORDER;
      }

      if (cumAvg !== null) {
        lastFilledLCell = cellL;
      }

      links[code][m] = {
        cellRef: `L${blockStart}`,
        sheetName: SHEET_1_NAME,
        cachedValue: cumAvg,
      };

      if (useMonthSeparators && m < upToMonth) {
        addDarkSeparatorRow(sheet1, r1);
        r1++;
      }
    }

    if (lastFilledLCell) {
      lastFilledLCell.fill = solidFill('FF00FF00');
      lastFilledLCell.font = { name: 'Roboto Light', size: 11, bold: true };
    }

    r1 += 2;
  };

  buildSheet1Section(
    '1A',
    'A. TIMELINE ACCURACY',
    [
      'No',
      'PROJECT',
      'PIC',
      'Standard/Target (Tgl Pelaks)',
      'Bulan',
      'Ach (tgl Pelaks)',
      '%-Ach',
      'Indeks',
      'Achievement per bulan',
      'Keterangan',
      'Act Performance',
    ],
    true
  );

  buildSheet1Section(
    '1B',
    'B. BENEFIT OF MACHINE & TOOLS RESEARCH IMPROVEMENT',
    [
      'No',
      'PROJECT',
      'PIC',
      'Standard/Target',
      'Bulan',
      'Actual',
      '%-Ach',
      'Indeks',
      'Achievement per bulan',
      'Keterangan',
      'Act Performance',
    ],
    false
  );

  buildSheet1Section(
    '1C',
    'C. SENSORY TEST LEVEL',
    [
      'No',
      'INDIKATOR',
      'PIC',
      'Standard/Target',
      'Bulan',
      'Actual',
      '%-Ach',
      'Indeks',
      'Achievement per bulan',
      'Keterangan',
      'Act Performance',
    ],
    false
  );

  buildSheet1Section(
    '1D',
    'D. SPEED OF MACHINE & TOOLS RESEARCH IMPROVEMENT',
    [
      'No',
      'INDIKATOR',
      'PIC',
      'Standard/Target (Hari)',
      'Bulan',
      'Actual (Hari)',
      '%-Ach',
      'Indeks',
      'Achievement per bulan',
      'Keterangan',
      'Act Performance',
    ],
    false
  );

  // ============================================================================
  // SHEET 2: 2. Productivity & Imp. Level (2A, 2B, 2C)
  // ============================================================================
  const s2Widths = [9.2, 7.5, 100.8, 16.8, 21.5, 15.8, 16, 14, 12, 19.2, 27.5, 21.3, 9.2];
  s2Widths.forEach((w, i) => {
    sheet2.getColumn(i + 1).width = w;
  });

  sheet2.getRow(1).height = 24;
  sheet2.getCell('B1').value = 2;
  sheet2.getCell('B1').font = { name: 'Roboto Light', size: 16, bold: true };
  sheet2.getCell('B1').alignment = { vertical: 'middle', horizontal: 'center' };
  sheet2.getCell('C1').value = 'Productivity & Improvement Level';
  sheet2.getCell('C1').font = { name: 'Roboto Light', size: 16, bold: true };

  // 2A Productivity
  let r2 = 5;
  sheet2.getCell(r2, 2).value = 'A. PRODUCTIVITY LEVEL';
  sheet2.getCell(r2, 2).font = { name: 'Roboto Light', size: 11, bold: true };
  r2++;

  styleDetailHeaderRow(sheet2, r2, [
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
  r2++;

  const start2A = r2;
  const prodJValues: number[] = [];
  let lastFilled2AL: ExcelJS.Cell | null = null;
  for (let m = 1; m <= upToMonth; m++) {
    const count = (projectsByMonth.get(m) || []).length;
    const hasClosed = count > 0;
    const pct = hasClosed ? count / 3 : null;
    // Binary Productivity index synced 1:1 with official IPP Excel formula IF(G>=F, 1, 0)
    const idx = hasClosed ? (count >= 3 ? 1 : 0) : null;
    if (idx !== null) prodJValues.push(idx);
    const cumAvg =
      idx !== null && prodJValues.length > 0
        ? prodJValues.reduce((a, b) => a + b, 0) / prodJValues.length
        : null;

    sheet2.getRow(r2).height = 20;
    sheet2.getCell(r2, 2).value = m;
    sheet2.getCell(r2, 3).value = m === 1 ? 'JUMLAH PROJECT CLOSED PER BULAN' : '';
    sheet2.getCell(r2, 4).value = picKey;
    sheet2.getCell(r2, 5).value = IPP_MONTHS_ID[m - 1];
    sheet2.getCell(r2, 6).value = 3;
    sheet2.getCell(r2, 7).value = hasClosed ? count : '';
    sheet2.getCell(r2, 8).value = {
      formula: `IF(G${r2}="","",G${r2}/F${r2})`,
      result: pct !== null ? pct : '',
    };
    sheet2.getCell(r2, 8).numFmt = '0%';
    sheet2.getCell(r2, 9).value = {
      formula: `IF(G${r2}="","",IF(G${r2}>=F${r2},1,0))`,
      result: idx !== null ? idx : '',
    };
    sheet2.getCell(r2, 9).numFmt = '0.00';
    sheet2.getCell(r2, 10).value = {
      formula: `IF(I${r2}="","",AVERAGE(I${r2}))`,
      result: idx !== null ? idx : '',
    };
    sheet2.getCell(r2, 10).numFmt = '0%';
    sheet2.getCell(r2, 11).value = '';
    const cell2AL = sheet2.getCell(r2, 12);
    cell2AL.value = {
      formula: `IF(J${r2}="","",AVERAGE(J$${start2A}:J${r2}))`,
      result: cumAvg !== null ? cumAvg : '',
    };
    cell2AL.numFmt = '0%';

    for (let c = 2; c <= 12; c++) {
      const cell = sheet2.getCell(r2, c);
      const isRed = idx !== null && idx < 1 && (c === 9 || c === 10);
      cell.font = {
        name: 'Roboto Light',
        size: 11,
        color: { argb: isRed ? 'FFFF0000' : 'FF000000' },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = THIN_BORDER;
    }

    if (cumAvg !== null) {
      lastFilled2AL = cell2AL;
    }

    links['2A'][m] = {
      cellRef: `L${r2}`,
      sheetName: SHEET_2_NAME,
      cachedValue: cumAvg,
    };
    r2++;
  }
  if (lastFilled2AL) {
    lastFilled2AL.fill = solidFill('FF00FF00');
    lastFilled2AL.font = { name: 'Roboto Light', size: 11, bold: true };
  }
  const end2A = r2 - 1;
  if (end2A > start2A) {
    sheet2.mergeCells(`C${start2A}:C${end2A}`);
  }

  r2 += 2;

  // 2B Improvement Level (Kaizen)
  sheet2.getCell(r2, 2).value = 'B. IMPROVEMENT LEVEL';
  sheet2.getCell(r2, 2).font = { name: 'Roboto Light', size: 11, bold: true };
  r2++;

  styleDetailHeaderRow(sheet2, r2, [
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
  r2++;

  const start2B = r2;
  let no2B = 0;
  const j2BValues: number[] = [];
  let lastFilled2BL: ExcelJS.Cell | null = null;

  for (let m = 1; m <= upToMonth; m++) {
    const mData = getMonthSupportData(manualKPIs, picKey, resolvedYear, MONTHS[m - 1]);
    const validKaizen = (mData?.kaizenEntries || []).filter(
      (k) => k && typeof k.desc === 'string' && k.desc.trim().length > 0
    );
    const blockStart = r2;
    const monthName = IPP_MONTHS_ID[m - 1];
    const indices: number[] = [];

    if (validKaizen.length === 0) {
      no2B++;
      sheet2.getRow(r2).height = 24;
      sheet2.getCell(r2, 2).value = no2B;
      sheet2.getCell(r2, 3).value = '';
      sheet2.getCell(r2, 4).value = picKey;
      sheet2.getCell(r2, 5).value = monthName;
      sheet2.getCell(r2, 6).value = 1;
      sheet2.getCell(r2, 7).value = '';
      sheet2.getCell(r2, 8).value = { formula: `IF(G${r2}="","",G${r2}/F${r2})`, result: '' };
      sheet2.getCell(r2, 8).numFmt = '0%';
      sheet2.getCell(r2, 9).value = '';
      sheet2.getCell(r2, 11).value = '';
      for (let c = 2; c <= 12; c++) {
        const cell = sheet2.getCell(r2, c);
        cell.font = { name: 'Roboto Light', size: 11 };
        cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'left' : 'center', wrapText: true };
        cell.border = THIN_BORDER;
      }
      r2++;
    } else {
      for (const kz of validKaizen) {
        no2B++;
        const fullText = kz.impact?.trim()
          ? `${kz.desc.trim()}\n${kz.impact.trim()}`
          : kz.desc.trim();
        sheet2.getRow(r2).height = estimateRowHeight(fullText, 85, 36);
        sheet2.getCell(r2, 2).value = no2B;
        sheet2.getCell(r2, 3).value = fullText;
        sheet2.getCell(r2, 4).value = picKey;
        sheet2.getCell(r2, 5).value = monthName;
        sheet2.getCell(r2, 6).value = 1;
        sheet2.getCell(r2, 7).value = 1;
        sheet2.getCell(r2, 8).value = { formula: `IF(G${r2}="","",G${r2}/F${r2})`, result: 1 };
        sheet2.getCell(r2, 8).numFmt = '0%';
        sheet2.getCell(r2, 9).value = 1;
        sheet2.getCell(r2, 11).value = '';
        indices.push(1);
        for (let c = 2; c <= 12; c++) {
          const cell = sheet2.getCell(r2, c);
          cell.font = { name: 'Roboto Light', size: 11 };
          cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'left' : 'center', wrapText: true };
          cell.border = THIN_BORDER;
        }
        r2++;
      }
    }

    const blockEnd = r2 - 1;
    if (blockEnd > blockStart) {
      sheet2.mergeCells(`J${blockStart}:J${blockEnd}`);
      sheet2.mergeCells(`L${blockStart}:L${blockEnd}`);
    }

    const monthAvg =
      indices.length > 0 ? indices.reduce((a, b) => a + b, 0) / indices.length : null;
    if (monthAvg !== null) j2BValues.push(monthAvg);
    const cumAvg =
      monthAvg !== null && j2BValues.length > 0
        ? j2BValues.reduce((a, b) => a + b, 0) / j2BValues.length
        : null;

    const cJ = sheet2.getCell(blockStart, 10);
    cJ.value = {
      formula: `IF(COUNT(I${blockStart}:I${blockEnd})=0,"",AVERAGE(I${blockStart}:I${blockEnd}))`,
      result: monthAvg !== null ? monthAvg : '',
    };
    cJ.numFmt = '0%';
    cJ.font = { name: 'Roboto Light', size: 11 };
    cJ.alignment = { vertical: 'middle', horizontal: 'center' };

    const cL = sheet2.getCell(blockStart, 12);
    cL.value = {
      formula: `IF(J${blockStart}="","",AVERAGE(J$${start2B}:J${blockEnd}))`,
      result: cumAvg !== null ? cumAvg : '',
    };
    cL.numFmt = '0%';
    cL.font = { name: 'Roboto Light', size: 11 };
    cL.alignment = { vertical: 'middle', horizontal: 'center' };

    for (let rr = blockStart; rr <= blockEnd; rr++) {
      sheet2.getCell(rr, 10).border = THIN_BORDER;
      sheet2.getCell(rr, 12).border = THIN_BORDER;
    }

    if (cumAvg !== null) lastFilled2BL = cL;
    links['2B'][m] = { cellRef: `L${blockStart}`, sheetName: SHEET_2_NAME, cachedValue: cumAvg };
  }
  if (lastFilled2BL) {
    lastFilled2BL.fill = solidFill('FF00FF00');
    lastFilled2BL.font = { name: 'Roboto Light', size: 11, bold: true };
  }

  r2 += 2;

  // 2C SLA
  sheet2.getCell(r2, 2).value = 'C. SLA';
  sheet2.getCell(r2, 2).font = { name: 'Roboto Light', size: 11, bold: true };
  r2++;

  styleDetailHeaderRow(sheet2, r2, [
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
  r2++;

  const start2C = r2;
  let no2C = 0;
  const j2CValues: number[] = [];
  let lastFilled2CL: ExcelJS.Cell | null = null;

  for (let m = 1; m <= upToMonth; m++) {
    const mData = getMonthSupportData(manualKPIs, picKey, resolvedYear, MONTHS[m - 1]);
    const validSla = (mData?.slaEntries || []).filter(
      (s) => s && typeof s.desc === 'string' && s.desc.trim().length > 0
    );
    const blockStart = r2;
    const monthName = IPP_MONTHS_ID[m - 1];
    const indices: number[] = [];

    if (validSla.length === 0) {
      no2C++;
      sheet2.getRow(r2).height = 20;
      sheet2.getCell(r2, 2).value = no2C;
      sheet2.getCell(r2, 3).value = '';
      sheet2.getCell(r2, 4).value = picKey;
      sheet2.getCell(r2, 5).value = monthName;
      sheet2.getCell(r2, 6).value = 1;
      sheet2.getCell(r2, 7).value = '';
      sheet2.getCell(r2, 8).value = { formula: `IF(G${r2}="","",G${r2}/F${r2})`, result: '' };
      sheet2.getCell(r2, 8).numFmt = '0%';
      sheet2.getCell(r2, 9).value = '';
      sheet2.getCell(r2, 11).value = '';
      for (let c = 2; c <= 12; c++) {
        const cell = sheet2.getCell(r2, c);
        cell.font = { name: 'Roboto Light', size: 11 };
        cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'left' : 'center', wrapText: true };
        cell.border = THIN_BORDER;
      }
      r2++;
    } else {
      for (const sla of validSla) {
        no2C++;
        const text = sla.desc.trim();
        sheet2.getRow(r2).height = estimateRowHeight(text, 85, 22);
        sheet2.getCell(r2, 2).value = no2C;
        sheet2.getCell(r2, 3).value = text;
        sheet2.getCell(r2, 4).value = picKey;
        sheet2.getCell(r2, 5).value = monthName;
        sheet2.getCell(r2, 6).value = 1;
        sheet2.getCell(r2, 7).value = 1;
        sheet2.getCell(r2, 8).value = { formula: `IF(G${r2}="","",G${r2}/F${r2})`, result: 1 };
        sheet2.getCell(r2, 8).numFmt = '0%';
        sheet2.getCell(r2, 9).value = 1;
        sheet2.getCell(r2, 11).value = '';
        indices.push(1);
        for (let c = 2; c <= 12; c++) {
          const cell = sheet2.getCell(r2, c);
          cell.font = { name: 'Roboto Light', size: 11 };
          cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'left' : 'center', wrapText: true };
          cell.border = THIN_BORDER;
        }
        r2++;
      }
    }

    const blockEnd = r2 - 1;
    if (blockEnd > blockStart) {
      sheet2.mergeCells(`J${blockStart}:J${blockEnd}`);
      sheet2.mergeCells(`L${blockStart}:L${blockEnd}`);
    }

    const monthAvg =
      indices.length > 0 ? indices.reduce((a, b) => a + b, 0) / indices.length : null;
    if (monthAvg !== null) j2CValues.push(monthAvg);
    const cumAvg =
      monthAvg !== null && j2CValues.length > 0
        ? j2CValues.reduce((a, b) => a + b, 0) / j2CValues.length
        : null;

    const cJ = sheet2.getCell(blockStart, 10);
    cJ.value = {
      formula: `IF(COUNT(I${blockStart}:I${blockEnd})=0,"",AVERAGE(I${blockStart}:I${blockEnd}))`,
      result: monthAvg !== null ? monthAvg : '',
    };
    cJ.numFmt = '0%';
    cJ.font = { name: 'Roboto Light', size: 11 };
    cJ.alignment = { vertical: 'middle', horizontal: 'center' };

    const cL = sheet2.getCell(blockStart, 12);
    cL.value = {
      formula: `IF(J${blockStart}="","",AVERAGE(J$${start2C}:J${blockEnd}))`,
      result: cumAvg !== null ? cumAvg : '',
    };
    cL.numFmt = '0%';
    cL.font = { name: 'Roboto Light', size: 11 };
    cL.alignment = { vertical: 'middle', horizontal: 'center' };

    for (let rr = blockStart; rr <= blockEnd; rr++) {
      sheet2.getCell(rr, 10).border = THIN_BORDER;
      sheet2.getCell(rr, 12).border = THIN_BORDER;
    }

    if (cumAvg !== null) lastFilled2CL = cL;
    links['2C'][m] = { cellRef: `L${blockStart}`, sheetName: SHEET_2_NAME, cachedValue: cumAvg };
  }
  if (lastFilled2CL) {
    lastFilled2CL.fill = solidFill('FF00FF00');
    lastFilled2CL.font = { name: 'Roboto Light', size: 11, bold: true };
  }

  // ============================================================================
  // SHEET 3: 3. Maintaining MTRI System Std. (3A, 3B, 3C)
  // ============================================================================
  const s3Widths = [9.2, 7.5, 109.3, 16.8, 21.5, 15.8, 16, 14, 12, 19.2, 18.3, 20.8, 9.2];
  s3Widths.forEach((w, i) => {
    sheet3.getColumn(i + 1).width = w;
  });

  sheet3.getRow(1).height = 24;
  sheet3.getCell('B1').value = 3;
  sheet3.getCell('B1').font = { name: 'Roboto Light', size: 16, bold: true };
  sheet3.getCell('B1').alignment = { vertical: 'middle', horizontal: 'center' };
  sheet3.getCell('C1').value =
    "Maintaining 'Machine & Tools Research Improvement System' Standar";
  sheet3.getCell('C1').font = { name: 'Roboto Light', size: 16, bold: true };

  // 3A Sistem Compliance
  let r3 = 4;
  sheet3.getCell(r3, 2).value = 'A. SISTEM COMPLIANCE';
  sheet3.getCell(r3, 2).font = { name: 'Roboto Light', size: 12, bold: true };
  r3++;

  styleDetailHeaderRow(sheet3, r3, [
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
  r3++;

  const start3A = r3;
  const all3AProjectJValues: number[] = [];
  let lastFilled3AL: ExcelJS.Cell | null = null;

  for (let m = 1; m <= upToMonth; m++) {
    const mProjects = qualityProjectsByMonth.get(m) || [];
    const monthName = IPP_MONTHS_ID[m - 1];

    if (mProjects.length === 0) {
      const placeholderRow = r3;
      sheet3.getRow(r3).height = 20;
      sheet3.getCell(r3, 2).value = '';
      sheet3.getCell(r3, 3).value = '';
      sheet3.getCell(r3, 4).value = picKey;
      sheet3.getCell(r3, 5).value = monthName;
      sheet3.getCell(r3, 10).value = '';
      sheet3.getCell(r3, 12).value = '';
      for (let c = 2; c <= 12; c++) {
        const cell = sheet3.getCell(r3, c);
        cell.font = { name: 'Roboto Light', size: 11 };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = THIN_BORDER;
      }
      links['3A'][m] = {
        cellRef: `L${placeholderRow}`,
        sheetName: SHEET_3_NAME,
        cachedValue: null,
      };
      r3++;
    } else {
      mProjects.forEach((item, pIdx) => {
        const singleLineName = item.project.namaProject.replace(/ — /g, ' ').trim();
        const titleRow = r3;
        sheet3.getRow(titleRow).height = 20;
        sheet3.getCell(titleRow, 2).value = pIdx + 1;
        sheet3.getCell(titleRow, 3).value = singleLineName;
        for (let c = 2; c <= 12; c++) {
          const cell = sheet3.getCell(titleRow, c);
          cell.font = { name: 'Roboto Light', size: 11, bold: c === 2 || c === 3 };
          cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'left' : 'center', wrapText: true };
          cell.border = THIN_BORDER;
        }
        r3++;

        const stages = buildComplianceStagesForProject(item);
        const stageStart = r3;
        const stageIndices: number[] = [];

        for (const st of stages) {
          sheet3.getRow(r3).height = 18;
          sheet3.getCell(r3, 2).value = '';
          sheet3.getCell(r3, 3).value = st.label;
          sheet3.getCell(r3, 4).value = picKey;
          sheet3.getCell(r3, 5).value = st.plannedMonthId;
          sheet3.getCell(r3, 6).value = getDayNumber(st.plannedDate);

          const gCell = sheet3.getCell(r3, 7);
          if (st.isCrossMonthActual) {
            const dt = isoToUtcDate(st.actualDate);
            gCell.value = dt || st.actualDate;
            if (dt) gCell.numFmt = 'd-mmm';
          } else {
            gCell.value = getDayNumber(st.actualDate);
          }

          const hCell = sheet3.getCell(r3, 8);
          hCell.value = st.index;
          hCell.numFmt = '0%';
          sheet3.getCell(r3, 9).value = st.index;
          sheet3.getCell(r3, 11).value = '';
          stageIndices.push(st.index);

          const isLate = st.index === 0;
          for (let c = 2; c <= 12; c++) {
            const cell = sheet3.getCell(r3, c);
            const isRed = isLate && (c === 7 || c === 8 || c === 9);
            cell.font = {
              name: 'Roboto Light',
              size: 11,
              color: { argb: isRed ? 'FFFF0000' : 'FF000000' },
            };
            cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'left' : 'center' };
            cell.border = THIN_BORDER;
          }
          r3++;
        }

        const stageEnd = r3 - 1;
        if (stageEnd > stageStart) {
          sheet3.mergeCells(`D${stageStart}:D${stageEnd}`);
          sheet3.mergeCells(`J${stageStart}:J${stageEnd}`);
          sheet3.mergeCells(`L${stageStart}:L${stageEnd}`);
        }

        const projAvg =
          stageIndices.reduce((a, b) => a + b, 0) / Math.max(1, stageIndices.length);
        all3AProjectJValues.push(projAvg);

        const cJ = sheet3.getCell(stageStart, 10);
        cJ.value = {
          formula: `AVERAGE(I${stageStart}:I${stageEnd})`,
          result: projAvg,
        };
        cJ.numFmt = '0%';
        cJ.font = { name: 'Roboto Light', size: 11 };
        cJ.alignment = { vertical: 'middle', horizontal: 'center' };

        const isLastProjectInMonth = pIdx === mProjects.length - 1;
        const cL = sheet3.getCell(stageStart, 12);
        if (isLastProjectInMonth) {
          const cumAvg =
            all3AProjectJValues.reduce((a, b) => a + b, 0) / all3AProjectJValues.length;
          cL.value = {
            formula: `AVERAGE(J$${start3A}:J${stageEnd})`,
            result: cumAvg,
          };
          cL.numFmt = '0%';
          cL.font = { name: 'Roboto Light', size: 11 };
          cL.alignment = { vertical: 'middle', horizontal: 'center' };
          lastFilled3AL = cL;
          links['3A'][m] = {
            cellRef: `L${stageStart}`,
            sheetName: SHEET_3_NAME,
            cachedValue: cumAvg,
          };
        } else {
          cL.value = '';
        }

        for (let rr = stageStart; rr <= stageEnd; rr++) {
          sheet3.getCell(rr, 4).border = THIN_BORDER;
          sheet3.getCell(rr, 10).border = THIN_BORDER;
          sheet3.getCell(rr, 12).border = THIN_BORDER;
        }
      });
    }

    if (m < upToMonth) {
      addDarkSeparatorRow(sheet3, r3);
      r3++;
    }
  }

  if (lastFilled3AL) {
    lastFilled3AL.fill = solidFill('FF00FF00');
    lastFilled3AL.font = { name: 'Roboto Light', size: 11, bold: true };
  }

  r3 += 2;

  // 3B Basic Principle Operational Compliance — Report Accuracy (corrected J/L headers per Section 7.2 & 10.2)
  sheet3.getCell(r3, 2).value = 'B. BASIC PRINCIPLE OPERATIONAL COMPLIANCE — Report Accuracy';
  sheet3.getCell(r3, 2).font = { name: 'Roboto Light', size: 12, bold: true };
  r3++;

  styleDetailHeaderRow(sheet3, r3, [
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
  r3++;

  const start3B = r3;
  const j3BValues: number[] = [];
  let lastFilled3BL: ExcelJS.Cell | null = null;

  for (let m = 1; m <= upToMonth; m++) {
    // 1 blank row before each month block per Section 7.3
    sheet3.getRow(r3).height = 12;
    r3++;

    const mProjects = qualityProjectsByMonth.get(m) || [];
    const monthName = IPP_MONTHS_ID[m - 1];
    const blockStart = r3;
    const indices: number[] = [];

    if (mProjects.length === 0) {
      sheet3.getRow(r3).height = 20;
      sheet3.getCell(r3, 4).value = picKey;
      sheet3.getCell(r3, 5).value = monthName;
      sheet3.getCell(r3, 6).value = '<2 revisi';
      for (let c = 2; c <= 12; c++) {
        const cell = sheet3.getCell(r3, c);
        cell.font = { name: 'Roboto Light', size: 11 };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = THIN_BORDER;
      }
      r3++;
    } else {
      mProjects.forEach((item, pIdx) => {
        const docs = resolveProjectReportDocuments(item.project);
        const projTitleRow = r3;
        const singleLineName = item.project.namaProject.replace(/ — /g, ' ').trim();
        sheet3.getRow(projTitleRow).height = estimateRowHeight(singleLineName, 90, 20);
        sheet3.getCell(projTitleRow, 2).value = pIdx + 1;
        sheet3.getCell(projTitleRow, 3).value = singleLineName;
        sheet3.getCell(projTitleRow, 4).value = picKey;
        for (let c = 2; c <= 12; c++) {
          const cell = sheet3.getCell(projTitleRow, c);
          cell.font = { name: 'Roboto Light', size: 11, bold: c === 2 || c === 3 };
          cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'left' : 'center', wrapText: true };
          cell.border = THIN_BORDER;
        }
        r3++;

        for (const doc of docs) {
          sheet3.getRow(r3).height = 20;
          sheet3.getCell(r3, 2).value = '';
          sheet3.getCell(r3, 3).value = doc.name;
          sheet3.getCell(r3, 4).value = picKey;
          sheet3.getCell(r3, 5).value = monthName;
          sheet3.getCell(r3, 6).value = '<2 revisi';

          const gCell = sheet3.getCell(r3, 7);
          const hCell = sheet3.getCell(r3, 8);
          const iCell = sheet3.getCell(r3, 9);

          let isFail = false;
          if (doc.revisions !== null) {
            const idx = doc.revisions <= 2 ? 1 : 0;
            gCell.value = doc.revisions;
            hCell.value = { formula: `IF(G${r3}="","",IF(G${r3}<=2,1,0))`, result: idx };
            hCell.numFmt = '0%';
            iCell.value = { formula: `IF(H${r3}="","",H${r3})`, result: idx };
            indices.push(idx);
            isFail = idx === 0;
          } else {
            gCell.value = '';
            hCell.value = { formula: `IF(G${r3}="","",IF(G${r3}<=2,1,0))`, result: '' };
            hCell.numFmt = '0%';
            iCell.value = { formula: `IF(H${r3}="","",H${r3})`, result: '' };
          }

          for (let c = 2; c <= 12; c++) {
            const cell = sheet3.getCell(r3, c);
            const isRed = isFail && (c === 7 || c === 8 || c === 9);
            cell.font = {
              name: 'Roboto Light',
              size: 11,
              color: { argb: isRed ? 'FFFF0000' : 'FF000000' },
            };
            cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'left' : 'center', wrapText: true };
            cell.border = THIN_BORDER;
          }
          r3++;
        }

        const projEndRow = r3 - 1;
        if (projEndRow > projTitleRow) {
          sheet3.mergeCells(`D${projTitleRow}:D${projEndRow}`);
        }
      });
    }

    const blockEnd = r3 - 1;
    if (blockEnd > blockStart) {
      sheet3.mergeCells(`J${blockStart}:J${blockEnd}`);
      sheet3.mergeCells(`L${blockStart}:L${blockEnd}`);
    }

    const monthAvg =
      indices.length > 0 ? indices.reduce((a, b) => a + b, 0) / indices.length : null;
    if (monthAvg !== null) j3BValues.push(monthAvg);
    const cumAvg =
      monthAvg !== null && j3BValues.length > 0
        ? j3BValues.reduce((a, b) => a + b, 0) / j3BValues.length
        : null;

    const cJ = sheet3.getCell(blockStart, 10);
    cJ.value = {
      formula: `IF(COUNT(I${blockStart}:I${blockEnd})=0,"",AVERAGE(I${blockStart}:I${blockEnd}))`,
      result: monthAvg !== null ? monthAvg : '',
    };
    cJ.numFmt = '0%';
    cJ.font = { name: 'Roboto Light', size: 11 };
    cJ.alignment = { vertical: 'middle', horizontal: 'center' };

    const cL = sheet3.getCell(blockStart, 12);
    cL.value = {
      formula: `IF(J${blockStart}="","",AVERAGE(J$${start3B}:J${blockEnd}))`,
      result: cumAvg !== null ? cumAvg : '',
    };
    cL.numFmt = '0%';
    cL.font = { name: 'Roboto Light', size: 11 };
    cL.alignment = { vertical: 'middle', horizontal: 'center' };

    for (let rr = blockStart; rr <= blockEnd; rr++) {
      sheet3.getCell(rr, 10).border = THIN_BORDER;
      sheet3.getCell(rr, 12).border = THIN_BORDER;
    }

    if (cumAvg !== null) lastFilled3BL = cL;
    links['3B'][m] = { cellRef: `L${blockStart}`, sheetName: SHEET_3_NAME, cachedValue: cumAvg };
  }
  if (lastFilled3BL) {
    lastFilled3BL.fill = solidFill('FF00FF00');
    lastFilled3BL.font = { name: 'Roboto Light', size: 11, bold: true };
  }

  r3 += 2;

  // 3C Documentation & Filling (4 quarterly rows mapped from monthly docScore)
  sheet3.getCell(r3, 2).value = 'C. DOCUMENTATION & FILLING';
  sheet3.getCell(r3, 2).font = { name: 'Roboto Light', size: 12, bold: true };
  r3++;

  styleDetailHeaderRow(sheet3, r3, [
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
  r3++;

  const quarterlyAudits = resolveQuarterlyDocAudit(manualKPIs, picKey, resolvedYear, upToMonth);
  const start3C = r3;
  const quarterRowMap: Record<number, { row: number; val: number | null }> = {};
  let lastFilled3CL: ExcelJS.Cell | null = null;

  quarterlyAudits.forEach((qa, qIdx) => {
    const rowNum = r3;
    sheet3.getRow(rowNum).height = 22;
    sheet3.getCell(rowNum, 2).value = qIdx + 1;
    sheet3.getCell(rowNum, 3).value = qa.label;
    sheet3.getCell(rowNum, 4).value = picKey;
    sheet3.getCell(rowNum, 5).value = qa.period;
    sheet3.getCell(rowNum, 6).value = 1;

    const gCell = sheet3.getCell(rowNum, 7);
    const hCell = sheet3.getCell(rowNum, 8);
    const iCell = sheet3.getCell(rowNum, 9);
    const jCell = sheet3.getCell(rowNum, 10);
    const kCell = sheet3.getCell(rowNum, 11);
    const lCell = sheet3.getCell(rowNum, 12);

    if (qa.actual !== null) {
      gCell.value = qa.actual;
      hCell.value = { formula: `IF(G${rowNum}="","",G${rowNum}/F${rowNum})`, result: qa.actual };
      iCell.value = { formula: `IF(H${rowNum}="","",H${rowNum})`, result: qa.actual };
      jCell.value = { formula: `IF(I${rowNum}="","",I${rowNum})`, result: qa.actual };
      kCell.value = {
        formula: `IF(COUNT(J$${start3C}:J${rowNum})=0,"",AVERAGE(J$${start3C}:J${rowNum}))`,
        result: qa.actual,
      };
      lCell.value = { formula: `IF(H${rowNum}="","",H${rowNum})`, result: qa.actual };
      lastFilled3CL = lCell;
    } else {
      gCell.value = '';
      hCell.value = { formula: `IF(G${rowNum}="","",G${rowNum}/F${rowNum})`, result: '' };
      iCell.value = { formula: `IF(H${rowNum}="","",H${rowNum})`, result: '' };
      jCell.value = { formula: `IF(I${rowNum}="","",I${rowNum})`, result: '' };
      kCell.value = '';
      lCell.value = { formula: `IF(H${rowNum}="","",H${rowNum})`, result: '' };
    }

    hCell.numFmt = '0%';
    jCell.numFmt = '0%';
    lCell.numFmt = '0%';

    for (let c = 2; c <= 12; c++) {
      const cell = sheet3.getCell(rowNum, c);
      cell.font = { name: 'Roboto Light', size: 11 };
      cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'left' : 'center', wrapText: true };
      cell.border = THIN_BORDER;
    }

    quarterRowMap[qIdx] = { row: rowNum, val: qa.actual };
    r3++;
  });

  if (lastFilled3CL) {
    lastFilled3CL.fill = solidFill('FF00FF00');
    lastFilled3CL.font = { name: 'Roboto Light', size: 11, bold: true };
  }

  // Link each month 1..upToMonth cleanly to its proper quarter row (fixing sample file Q1/Q2 bug)
  for (let m = 1; m <= upToMonth; m++) {
    const qIdx = Math.floor((m - 1) / 3);
    const qInfo = quarterRowMap[qIdx];
    links['3C'][m] = {
      cellRef: `L${qInfo.row}`,
      sheetName: SHEET_3_NAME,
      cachedValue: qInfo.val,
    };
  }

  // ============================================================================
  // SHEET 4: Cost Trial
  // ============================================================================
  const costWidths = [5.7, 29.9, 19, 10, 39, 19, 22.4, 10.3, 25.3, 22.5, 10.3];
  costWidths.forEach((w, i) => {
    sheetCost.getColumn(i + 1).width = w;
  });

  const RP_FMT = '[$Rp-421]#,##0.00';
  let rc = 2;
  const monthTotalRows: Record<number, { row: number; total: number }> = {};

  for (let m = 1; m <= upToMonth; m++) {
    const monthNameUpper = IPP_MONTHS_ID[m - 1].toUpperCase();
    const mData = getMonthSupportData(manualKPIs, picKey, resolvedYear, MONTHS[m - 1]);
    const blocks = buildMonthlyCostTrialBlocks(mData, projectsByMonth.get(m) || []);

    // Green month banner merged A:G
    sheetCost.getRow(rc).height = 22;
    sheetCost.mergeCells(`A${rc}:G${rc}`);
    const titleCell = sheetCost.getCell(rc, 1);
    titleCell.value = `COSTING LAB TRIAL DAN PROD TRIAL ${monthNameUpper} ${resolvedYear}`;
    titleCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF000000' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
    for (let c = 1; c <= 7; c++) {
      sheetCost.getCell(rc, c).fill = solidFill('FF92D050');
    }
    rc += 2;

    const projectTotalCells: string[] = [];
    let monthTotalVal = 0;

    if (blocks.length === 0) {
      // Ensure at least 1 placeholder block if employee had no projects or manual entries that month
      blocks.push({
        id: `empty-m-${m}`,
        projectName: '(Belum ada project / trial tercatat)',
        materials: [{ id: `em-${m}-1`, name: '', qty: '', unit: '', totalPrice: 0, note: '' }],
      });
    }

    blocks.forEach((block, bIdx) => {
      // Project title row merged A:G
      sheetCost.getRow(rc).height = 18;
      sheetCost.mergeCells(`A${rc}:G${rc}`);
      const pCell = sheetCost.getCell(rc, 1);
      pCell.value = `${bIdx + 1}. ${block.projectName}`;
      pCell.font = { name: 'Arial', size: 10, bold: true };
      pCell.alignment = { vertical: 'middle', horizontal: 'left' };
      rc++;

      // Yellow table headers
      const costHeaders = ['No.', 'Bahan Baku', 'Jumlah', 'Satuan', 'Harga/satuan', 'Harga', 'Keterangan'];
      sheetCost.getRow(rc).height = 18;
      costHeaders.forEach((h, i) => {
        const cell = sheetCost.getCell(rc, i + 1);
        cell.value = h;
        cell.font = { name: 'Arial', size: 10, bold: true };
        cell.fill = solidFill('FFFFFF00');
        cell.alignment = { vertical: 'middle', horizontal: i === 0 ? 'center' : 'left' };
        cell.border = THIN_BORDER;
      });
      rc++;

      const mats =
        block.materials.length > 0
          ? block.materials
          : [{ id: `def-${bIdx}`, name: '', qty: '', unit: '', totalPrice: 0, note: '' }];
      const firstMatRow = rc;
      let projSum = 0;

      mats.forEach((mat, mIdx) => {
        sheetCost.getRow(rc).height = 18;
        sheetCost.getCell(rc, 1).value = mIdx + 1;
        sheetCost.getCell(rc, 2).value = mat.name || '';
        const numQty = Number(mat.qty);
        sheetCost.getCell(rc, 3).value =
          mat.qty !== '' && !Number.isNaN(numQty) && /^\d+(\.\d+)?$/.test(mat.qty.trim())
            ? numQty
            : mat.qty || '';
        sheetCost.getCell(rc, 4).value = mat.unit || '';

        const unitPriceCell = sheetCost.getCell(rc, 5);
        if (typeof mat.unitPrice === 'number' && mat.unitPrice > 0) {
          unitPriceCell.value = mat.unitPrice;
          unitPriceCell.numFmt = RP_FMT;
        } else {
          unitPriceCell.value = '';
        }

        const priceVal =
          typeof mat.totalPrice === 'number' && Number.isFinite(mat.totalPrice)
            ? mat.totalPrice
            : 0;
        const priceCell = sheetCost.getCell(rc, 6);
        if (mat.name.trim() || priceVal > 0) {
          priceCell.value = priceVal;
          priceCell.numFmt = RP_FMT;
          projSum += priceVal;
        } else {
          priceCell.value = '';
          priceCell.numFmt = RP_FMT;
        }

        sheetCost.getCell(rc, 7).value = mat.note || '';

        for (let c = 1; c <= 7; c++) {
          const cell = sheetCost.getCell(rc, c);
          cell.font = { name: 'Arial', size: 10 };
          cell.alignment = {
            vertical: 'middle',
            horizontal: c === 1 || c === 3 || c === 4 ? 'center' : c === 5 || c === 6 ? 'right' : 'left',
          };
          cell.border = THIN_BORDER;
        }
        rc++;
      });

      const lastMatRow = rc - 1;

      // Project Total row (always SUM across ALL material rows, fixing Section 10.2 #5 bug)
      sheetCost.getRow(rc).height = 18;
      sheetCost.mergeCells(`A${rc}:E${rc}`);
      sheetCost.getCell(rc, 1).value = 'Total';
      sheetCost.getCell(rc, 1).font = { name: 'Arial', size: 10, bold: true };
      sheetCost.getCell(rc, 1).alignment = { vertical: 'middle', horizontal: 'center' };

      const fTotalCell = sheetCost.getCell(rc, 6);
      fTotalCell.value = { formula: `SUM(F${firstMatRow}:F${lastMatRow})`, result: projSum };
      fTotalCell.numFmt = RP_FMT;
      fTotalCell.font = { name: 'Arial', size: 10, bold: true };
      fTotalCell.alignment = { vertical: 'middle', horizontal: 'right' };

      for (let c = 1; c <= 7; c++) {
        sheetCost.getCell(rc, c).border = THIN_BORDER;
      }

      projectTotalCells.push(`F${rc}`);
      monthTotalVal += projSum;
      rc += 2;
    });

    // Month total row (#FFC000)
    const monthTotalRow = rc;
    sheetCost.getRow(monthTotalRow).height = 20;
    sheetCost.mergeCells(`A${monthTotalRow}:E${monthTotalRow}`);
    const mtLabel = sheetCost.getCell(monthTotalRow, 1);
    mtLabel.value = `TOTAL COST TRIAL ${monthNameUpper} ${resolvedYear}`;
    mtLabel.font = { name: 'Arial', size: 10, bold: true };
    mtLabel.alignment = { vertical: 'middle', horizontal: 'center' };

    const mtValCell = sheetCost.getCell(monthTotalRow, 6);
    mtValCell.value = {
      formula: `SUM(${projectTotalCells.join(',')})`,
      result: monthTotalVal,
    };
    mtValCell.numFmt = RP_FMT;
    mtValCell.font = { name: 'Arial', size: 10, bold: true };
    mtValCell.alignment = { vertical: 'middle', horizontal: 'right' };

    for (let c = 1; c <= 7; c++) {
      const cell = sheetCost.getCell(monthTotalRow, c);
      cell.fill = solidFill('FFFFC000');
      cell.border = THIN_BORDER;
    }

    monthTotalRows[m] = { row: monthTotalRow, total: monthTotalVal };
    rc += 2;
  }

  // Summary Table in I13:J(13+upToMonth) matching Section 7.3 & 8.7
  sheetCost.getCell('I13').value = 'Project';
  sheetCost.getCell('J13').value = 'Detail';
  ['I13', 'J13'].forEach((ref) => {
    const cell = sheetCost.getCell(ref);
    cell.font = { name: 'Calibri', size: 12, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = THIN_BORDER;
  });

  for (let m = 1; m <= upToMonth; m++) {
    const sumRow = 13 + m;
    const iCell = sheetCost.getCell(sumRow, 9);
    const jCell = sheetCost.getCell(sumRow, 10);
    iCell.value = IPP_MONTHS_ID[m - 1];
    iCell.font = { name: 'Calibri', size: 12 };
    iCell.alignment = { vertical: 'middle', horizontal: 'center' };
    iCell.border = THIN_BORDER;

    const mt = monthTotalRows[m];
    jCell.value = { formula: `F${mt.row}`, result: mt.total };
    jCell.numFmt = RP_FMT;
    jCell.font = { name: 'Calibri', size: 12 };
    jCell.alignment = { vertical: 'middle', horizontal: 'right' };
    jCell.border = THIN_BORDER;
  }

  // Embed rendered bar chart PNG at K3:W24 if provided (browser export)
  if (costTrialChartPng) {
    const imageId = workbook.addImage({
      base64: costTrialChartPng,
      extension: 'png',
    });
    sheetCost.addImage(imageId, 'K3:W24');
  }

  // ============================================================================
  // SHEET 0 (First Tab): Summary Sheet ("Sr Staff" / employee Jabatan)
  // ============================================================================
  const sumWidths: Record<number, number> = {
    1: 5.5,
    2: 6.8,
    3: 27.7,
    4: 16.5,
    5: 5,
    6: 107.5,
    7: 18.7,
    8: 15.8,
  };
  for (let c = 1; c <= 26; c++) {
    summarySheet.getColumn(c).width = sumWidths[c] ?? 15;
  }

  // Identity header rows (Rows 1–7 per Section 2)
  summarySheet.getCell('A1').value = 'PT. EKA BOGAINTI';
  summarySheet.getCell('A1').font = { name: 'Roboto Light', size: 11, bold: true };

  summarySheet.getCell('B3').value = 'ACHIEVEMENT PERFORMANCE';
  summarySheet.getCell('B3').font = { name: 'Roboto Light', size: 16, bold: true };

  const displayName = (employee?.fullName || picKey).toUpperCase();
  const displayPosition = employee?.title || employee?.role || '-';
  const displayNik = employee?.nik || '-';

  const idRows: Array<[number, string, string]> = [
    [5, 'NAME', `: ${displayName}`],
    [6, 'DEPARTMENT/POSITION', `: ${displayPosition}`],
    [7, 'NIK', `: ${displayNik}`],
  ];
  for (const [rn, label, val] of idRows) {
    summarySheet.getRow(rn).height = 20;
    summarySheet.getCell(rn, 2).value = label;
    summarySheet.getCell(rn, 2).font = { name: 'Roboto Light', size: 12 };
    summarySheet.getCell(rn, 5).value = val;
    summarySheet.getCell(rn, 5).font = { name: 'Roboto Light', size: 12 };
  }

  // Weight check G7 = SUM(G12:G25) -> 100%
  const g7 = summarySheet.getCell('G7');
  g7.value = { formula: 'SUM(G12:G25)', result: 1 };
  g7.numFmt = '0%';
  g7.font = { name: 'Roboto Light', size: 12, bold: true };
  g7.alignment = { vertical: 'middle', horizontal: 'center' };

  // Precompute cumulative monthly Behavior Review averages per key (resp, pos, exc, compas, team)
  const behaviorKeys: Array<{ key: keyof BehaviorScores; label: string }> = [
    { key: 'resp', label: 'Responsiveness' },
    { key: 'pos', label: 'Positivity' },
    { key: 'exc', label: 'Excellence' },
    { key: 'compas', label: 'Compassion' },
    { key: 'team', label: 'Teamwork' },
  ];

  const behaviorCumulative: Record<keyof BehaviorScores, Record<number, number | null>> = {
    resp: {},
    pos: {},
    exc: {},
    compas: {},
    team: {},
  };

  for (const { key } of behaviorKeys) {
    const runningVals: number[] = [];
    for (let m = 1; m <= upToMonth; m++) {
      const mData = getMonthSupportData(manualKPIs, picKey, resolvedYear, MONTHS[m - 1]);
      const raw = mData?.behavior?.[key] ?? 0;
      if (raw > 0) {
        runningVals.push(Math.max(0, Math.min(100, raw)) / 100);
        behaviorCumulative[key][m] =
          runningVals.reduce((a, b) => a + b, 0) / runningVals.length;
      } else {
        behaviorCumulative[key][m] = null;
      }
    }
  }

  const indicatorMeta: Array<{
    offset: number;
    code: IndCode;
    label: string;
    weight: number;
  }> = [
    { offset: 4, code: '1A', label: 'a. Timeline Accuracy', weight: 0.15 },
    { offset: 5, code: '1B', label: 'b. Benefit of Machine & Tools Research Improvement', weight: 0.15 },
    { offset: 6, code: '1C', label: 'c. Sensoric Test level', weight: 0.1 },
    { offset: 7, code: '1D', label: 'd. Speed of Machine & Tools Research Improvement', weight: 0.1 },
    { offset: 9, code: '2A', label: 'a. Productivity level', weight: 0.1 },
    { offset: 10, code: '2B', label: 'b. Improvement level', weight: 0.05 },
    { offset: 11, code: '2C', label: 'c. SLA', weight: 0.05 },
    { offset: 14, code: '3A', label: 'a. Sistem Compliance', weight: 0.1 },
    { offset: 15, code: '3B', label: 'b. Basic Principle Operational Compliance', weight: 0.1 },
    { offset: 16, code: '3C', label: 'c. Documentation & Filing', weight: 0.1 },
  ];

  const buildSemesterTable = (startHeaderRow: number, startMonth: number) => {
    const hRow1 = startHeaderRow; // 9 or 34
    const hRow2 = startHeaderRow + 1; // 10 or 35
    const goalsRow = startHeaderRow + 2; // 11 or 36 (D11 / D36 = 80%)
    const goalsEndRow = startHeaderRow + 16; // 25 or 50
    const behStartRow = startHeaderRow + 17; // 26 or 51 (D26 / D51 = 20%)
    const behEndRow = startHeaderRow + 21; // 30 or 55
    const totalRow = startHeaderRow + 22; // 31 or 56

    summarySheet.getRow(hRow1).height = 24;
    summarySheet.getRow(hRow2).height = 24;

    // Header merges
    summarySheet.mergeCells(`B${hRow1}:B${hRow2}`);
    summarySheet.mergeCells(`C${hRow1}:C${hRow2}`);
    summarySheet.mergeCells(`D${hRow1}:D${hRow2}`);
    summarySheet.mergeCells(`E${hRow1}:F${hRow2}`);
    summarySheet.mergeCells(`G${hRow1}:G${hRow2}`);
    summarySheet.mergeCells(`H${hRow1}:H${hRow2}`);

    summarySheet.getCell(hRow1, 2).value = 'No';
    summarySheet.getCell(hRow1, 3).value = 'Category';
    summarySheet.getCell(hRow1, 4).value = 'Weighing\n(%)';
    summarySheet.getCell(hRow1, 5).value = 'Performance Parameter';
    summarySheet.getCell(hRow1, 7).value = 'Weighing\n(%)';
    summarySheet.getCell(hRow1, 8).value = 'Target';

    for (let slot = 0; slot < 6; slot++) {
      const m = startMonth + slot;
      const colStart = 9 + slot * 3; // I=9, L=12, O=15, R=18, U=21, X=24
      summarySheet.mergeCells(hRow1, colStart, hRow1, colStart + 2);
      summarySheet.getCell(hRow1, colStart).value = IPP_SHORT_MONTHS_ID[m - 1];
      summarySheet.getCell(hRow2, colStart).value = 'Actual';
      summarySheet.getCell(hRow2, colStart + 1).value = '% Ach';
      summarySheet.getCell(hRow2, colStart + 2).value = 'Value';
    }

    for (let rr = hRow1; rr <= hRow2; rr++) {
      for (let c = 2; c <= 26; c++) {
        const cell = summarySheet.getCell(rr, c);
        cell.fill = solidFill('FF8EB4E3');
        cell.font = { name: 'Roboto Light', size: 14, bold: true };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = THIN_BORDER;
      }
    }

    // Category merges: Goals (80%) & Behavior Review (20%)
    summarySheet.mergeCells(`B${goalsRow}:B${goalsEndRow}`);
    summarySheet.mergeCells(`C${goalsRow}:C${goalsEndRow}`);
    summarySheet.mergeCells(`D${goalsRow}:D${goalsEndRow}`);
    summarySheet.getCell(goalsRow, 2).value = 1;
    summarySheet.getCell(goalsRow, 3).value = 'Goals';
    summarySheet.getCell(goalsRow, 4).value = 0.8;
    summarySheet.getCell(goalsRow, 4).numFmt = '0%';

    summarySheet.mergeCells(`B${behStartRow}:B${behEndRow}`);
    summarySheet.mergeCells(`C${behStartRow}:C${behEndRow}`);
    summarySheet.mergeCells(`D${behStartRow}:D${behEndRow}`);
    summarySheet.getCell(behStartRow, 2).value = 2;
    summarySheet.getCell(behStartRow, 3).value = 'Behavior Review';
    summarySheet.getCell(behStartRow, 4).value = 0.2;
    summarySheet.getCell(behStartRow, 4).numFmt = '0%';

    // Group sub-header labels
    const groupHeaders: Array<[number, string | number, string, boolean]> = [
      [goalsRow, '', 'Business Result', true],
      [goalsRow + 1, 1, 'Quality of Machine & Tools Research Improvement', false],
      [goalsRow + 6, 2, 'Productivity & Improvement Level', false],
      [goalsRow + 10, '', 'Business Process/Initiatives', true],
      [goalsRow + 11, 1, "Maintaining 'Machine & Tools Research Improvement System' Standar", false],
    ];
    for (const [rn, num, label, isBold] of groupHeaders) {
      summarySheet.getRow(rn).height = 22;
      if (num !== '') summarySheet.getCell(rn, 5).value = num;
      summarySheet.getCell(rn, 6).value = label;
      summarySheet.getCell(rn, 6).font = { name: 'Roboto Light', size: 14, bold: isBold };
    }

    // Apply borders & base styles across all body rows
    for (let rr = goalsRow; rr <= behEndRow; rr++) {
      summarySheet.getRow(rr).height = 22;
      for (let c = 2; c <= 26; c++) {
        const cell = summarySheet.getCell(rr, c);
        if (!cell.font) {
          cell.font = { name: 'Roboto Light', size: 14 };
        }
        cell.alignment = {
          vertical: 'middle',
          horizontal: c === 6 ? 'left' : 'center',
        };
        cell.border = THIN_BORDER;
      }
    }
    summarySheet.getCell(goalsRow, 3).font = { name: 'Roboto Light', size: 14, bold: true };
    summarySheet.getCell(behStartRow, 3).font = { name: 'Roboto Light', size: 14, bold: true };

    // Track per-slot total value for cached result on TOTAL row
    const slotTotals = [0, 0, 0, 0, 0, 0];
    const slotHasAnyValue = [false, false, false, false, false, false];

    // Fill 10 Goals indicators
    for (const ind of indicatorMeta) {
      const rn = startHeaderRow + ind.offset;
      summarySheet.getCell(rn, 6).value = ind.label;
      summarySheet.getCell(rn, 7).value = ind.weight;
      summarySheet.getCell(rn, 7).numFmt = '0%';
      summarySheet.getCell(rn, 8).value = 1;
      summarySheet.getCell(rn, 8).numFmt = '0%';

      for (let slot = 0; slot < 6; slot++) {
        const m = startMonth + slot;
        if (m > upToMonth) continue;

        const link = links[ind.code][m];
        if (!link) continue;

        const colAct = 9 + slot * 3;
        const colAch = colAct + 1;
        const colVal = colAct + 2;
        const actLetter = excelColLetter(colAct);
        const achLetter = excelColLetter(colAch);
        const remoteRef = `'${link.sheetName}'!${link.cellRef}`;

        const actCell = summarySheet.getCell(rn, colAct);
        const achCell = summarySheet.getCell(rn, colAch);
        const valCell = summarySheet.getCell(rn, colVal);

        const cachedAct = link.cachedValue;
        const cachedVal =
          cachedAct !== null ? Number((cachedAct * ind.weight * 0.8 * 100).toFixed(4)) : null;

        actCell.value = {
          formula: `IF(${remoteRef}="","",${remoteRef})`,
          result: cachedAct !== null ? cachedAct : '',
        };
        actCell.numFmt = '0%';

        achCell.value = {
          formula: `IF(${actLetter}${rn}="","",${actLetter}${rn}/$H$${rn})`,
          result: cachedAct !== null ? cachedAct : '',
        };
        achCell.numFmt = '0%';

        valCell.value = {
          formula: `IF(${achLetter}${rn}="","",${achLetter}${rn}*$G$${rn}*$D$${goalsRow}*100)`,
          result: cachedVal !== null ? cachedVal : '',
        };
        valCell.numFmt = '0.00';
        valCell.font = { name: 'Roboto Light', size: 14, bold: true };

        if (cachedVal !== null) {
          slotTotals[slot] += cachedVal;
          slotHasAnyValue[slot] = true;
        }
      }
    }

    // Fill 5 Behavior Review indicators (connected to SupportDataForm values)
    behaviorKeys.forEach((bk, idx) => {
      const rn = behStartRow + idx;
      summarySheet.getCell(rn, 5).value = idx + 1;
      summarySheet.getCell(rn, 6).value = bk.label;
      summarySheet.getCell(rn, 7).value = 0.2;
      summarySheet.getCell(rn, 7).numFmt = '0%';
      summarySheet.getCell(rn, 8).value = 1;
      summarySheet.getCell(rn, 8).numFmt = '0%';

      for (let slot = 0; slot < 6; slot++) {
        const m = startMonth + slot;
        if (m > upToMonth) continue;

        const val = behaviorCumulative[bk.key][m];
        if (val === null || val === undefined) continue;

        const colAct = 9 + slot * 3;
        const colAch = colAct + 1;
        const colVal = colAct + 2;
        const actLetter = excelColLetter(colAct);
        const achLetter = excelColLetter(colAch);
        const cachedScore = Number((val * 0.2 * 0.2 * 100).toFixed(4));

        const actCell = summarySheet.getCell(rn, colAct);
        const achCell = summarySheet.getCell(rn, colAch);
        const valCell = summarySheet.getCell(rn, colVal);

        actCell.value = val;
        actCell.numFmt = '0%';

        achCell.value = {
          formula: `IF(${actLetter}${rn}="","",${actLetter}${rn}/$H$${rn})`,
          result: val,
        };
        achCell.numFmt = '0%';

        valCell.value = {
          formula: `IF(${achLetter}${rn}="","",${achLetter}${rn}*$G$${rn}*$D$${behStartRow}*100)`,
          result: cachedScore,
        };
        valCell.numFmt = '0.00';
        valCell.font = { name: 'Roboto Light', size: 14, bold: true };

        slotTotals[slot] += cachedScore;
        slotHasAnyValue[slot] = true;
      }
    });

    // TOTAL row (Row 31 / Row 56)
    summarySheet.getRow(totalRow).height = 24;
    summarySheet.mergeCells(`B${totalRow}:C${totalRow}`);
    summarySheet.getCell(totalRow, 2).value = 'TOTAL';
    summarySheet.getCell(totalRow, 4).value = {
      formula: `SUM(D${goalsRow},D${behStartRow})`,
      result: 1,
    };
    summarySheet.getCell(totalRow, 4).numFmt = '0%';

    for (let c = 2; c <= 26; c++) {
      const cell = summarySheet.getCell(totalRow, c);
      cell.font = { name: 'Roboto Light', size: 14, bold: true };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = THIN_BORDER;
    }

    for (let slot = 0; slot < 6; slot++) {
      const m = startMonth + slot;
      const colVal = 11 + slot * 3; // K=11, N=14, Q=17, T=20, W=23, Z=26
      const valLetter = excelColLetter(colVal);
      const cell = summarySheet.getCell(totalRow, colVal);
      if (m <= upToMonth) {
        cell.value = {
          formula: `IF(COUNT(${valLetter}${goalsRow + 2}:${valLetter}${behEndRow})=0,"",SUM(${valLetter}${goalsRow + 2}:${valLetter}${behEndRow}))`,
          result: slotHasAnyValue[slot] ? Number(slotTotals[slot].toFixed(2)) : '',
        };
        cell.numFmt = '0.00';
        cell.fill = solidFill('FFFCD5B5');
      } else {
        cell.value = '';
      }
    }
  };

  buildSemesterTable(9, 1); // Jan–Jun (Rows 9–31)
  buildSemesterTable(34, 7); // Jul–Des (Rows 34–56)

  writeSynergyMetaSheet(
    workbook,
    ippProjects.map((item) => ({
      projectId: item.project.id,
      kodeProject: item.project.kodeProject,
      namaProject: item.project.namaProject,
      section: item.project.section,
      year: item.completionYear || resolvedYear,
      monthKey: `${item.completionYear || resolvedYear}-${String(item.completionMonth).padStart(2, '0')}`,
      picKey: picKey.trim().toUpperCase(),
    }))
  );

  sanitizeWorkbookForExport(workbook);
  return workbook;
}

/**
 * Generates and triggers browser download of the 5-sheet IPP KPI Excel file.
 */
export async function exportIPPToExcel(options: IPPExportOptions): Promise<string> {
  const resolvedYear =
    options.year && options.year !== 'All' ? options.year : String(new Date().getFullYear());
  const upToMonth = Math.max(1, Math.min(12, Math.round(options.upToMonth || 12)));

  // Render Cost Trial chart PNG in browser
  const costTotals = computeMonthlyCostTrialTotals(
    options.projects,
    options.manualKPIs,
    options.picKey,
    resolvedYear,
    upToMonth
  );
  const chartPng = options.costTrialChartPng ?? renderCostTrialChartPng(costTotals, resolvedYear);

  const workbook = buildIPPWorkbook({
    ...options,
    year: resolvedYear,
    upToMonth,
    costTrialChartPng: chartPng,
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const nikPart = (options.employee?.nik || 'NIK').replace(/[^a-zA-Z0-9]/g, '');
  const namePart = (options.employee?.fullName || options.picKey)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_');
  const sheetPart = resolveIppSummarySheetName(options.employee, options.picKey)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_');
  const monthPart = IPP_MONTHS_ID[upToMonth - 1].toUpperCase();
  const filename = `IPP_${nikPart}_${namePart}_${sheetPart}_${monthPart}_${resolvedYear}.xlsx`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return filename;
}
