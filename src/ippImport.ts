import ExcelJS from 'exceljs';
import { loadExcelWorkbookSafe } from './utils/safeExcelLoad';
import {
  BehaviorScores,
  CostTrialEntry,
  CostTrialMaterial,
  KaizenEntry,
  MonthData,
  Project,
  ReportDocumentEntry,
  SLAEntry,
  SLA_STEPS,
  UserAccount,
  WorkSection,
} from './types';
import {
  COMPLIANCE_STAGE_INDICES,
  DEFAULT_BEHAVIOR,
  MONTHS,
  diffCalendarDays,
  extractPICs,
  isValidISODate,
  normalizeProject,
} from './utils';
import {
  IPPMergeProjectsOptions,
  IPPMergeProjectsResult,
  mergeIPPProjectsWithExisting,
  normalizeProjectMatchKey,
} from './ippMerge';
import {
  SYNERGY_META_SHEET_NAME,
  matchSynergyMetaEntry,
  readSynergyMetaSheet,
} from './ippHelpers';
import {
  IPP_HEADER_PATTERNS,
  isLikelyDetailHeaderRow,
  resolveHeaderColumns,
} from './ippHeaderDetect';
export {
  mergeIPPProjectsWithExisting,
  normalizeProjectMatchKey,
};
export type { IPPMergeProjectsOptions, IPPMergeProjectsResult };

export interface IPPDetectedMetadata {
  detectedName: string;
  detectedPosition: string;
  detectedNik: string;
  detectedPicKey: string;
  detectedYear: string;
  scorecardSheetName: string;
  sheetsRead: string[];
  ignoredHiddenSheets: string[];
  ignoredHiddenColumns: boolean;
}

export interface IPPImportWarning {
  severity: 'info' | 'warning';
  code: string;
  message: string;
}

export interface IPPParseResult {
  metadata: IPPDetectedMetadata;
  projects: Project[];
  months: Record<string, MonthData>;
  scorecardTotals: Record<string, number | null>;
  scorecardBehaviorPopulated: boolean;
  productivityCountsFrom2A: Record<string, number>;
  costTrialTotalsFromSummary: Record<string, number>;
  costTrialTotalParsed: number;
  kaizenTotal: number;
  slaTotal: number;
  populatedDocQuarters: number;
  warnings: IPPImportWarning[];
}

export interface IPPImportParseOptions {
  fileName?: string;
  fallbackPicKey?: string;
  fallbackSection?: WorkSection;
  fallbackYear?: string;
  teamUsers?: UserAccount[];
}

const MONTH_ALIASES: Record<string, number> = {
  januari: 1,
  january: 1,
  jan: 1,
  februari: 2,
  pebruari: 2,
  february: 2,
  feb: 2,
  maret: 3,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  june: 6,
  jun: 6,
  juli: 7,
  july: 7,
  jul: 7,
  agustus: 8,
  august: 8,
  agu: 8,
  ags: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  october: 10,
  okt: 10,
  oct: 10,
  november: 11,
  nopember: 11,
  nov: 11,
  nop: 11,
  desember: 12,
  december: 12,
  des: 12,
  dec: 12,
};

function parseMonthNumber(raw: unknown): number | null {
  const s = unwrapString(raw).toLowerCase().replace(/[^a-z]/g, '');
  if (!s) return null;
  if (MONTH_ALIASES[s]) return MONTH_ALIASES[s];
  for (const [alias, num] of Object.entries(MONTH_ALIASES)) {
    if (alias.length >= 3 && s.startsWith(alias)) {
      return num;
    }
  }
  return null;
}

function unwrapCellValue(val: unknown): unknown {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return val;
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if ('error' in obj) return null;
    if ('result' in obj) return unwrapCellValue(obj.result);
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) => (part && typeof part === 'object' ? String((part as { text?: string }).text || '') : ''))
        .join('');
    }
    if ('text' in obj && typeof obj.text === 'string') {
      return obj.text;
    }
    if ('formula' in obj && !('result' in obj)) {
      return null;
    }
  }
  return val;
}

function unwrapString(val: unknown): string {
  const raw = unwrapCellValue(val);
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) {
    return formatDateISO(raw);
  }
  return String(raw).trim();
}

function unwrapNumber(val: unknown): number | null {
  const raw = unwrapCellValue(val);
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/^rp\.?\s*/i, '').trim();
    if (!cleaned) return null;
    // Handle Indonesian currency formatting like 1.250.000,50 or plain numbers
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
      const normalized = cleaned.replace(/\./g, '').replace(',', '.');
      const num = Number(normalized);
      return Number.isFinite(num) ? num : null;
    }
    const normalized = cleaned.replace(/,/g, '.').replace(/[^0-9.-]/g, '');
    if (!normalized) return null;
    const num = Number(normalized);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function unwrapSpeedDays(val: unknown, useExcelJsDec30Epoch = false): number | null {
  const raw = unwrapCellValue(val);
  if (raw === null || raw === undefined || raw === '') return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const yr = raw.getUTCFullYear();
    // Excel serial number accidentally formatted as Date in year 1899/1900 (e.g. serial 39 -> 1900-02-07 in ExcelJS)
    if (yr >= 1899 && yr <= 1901) {
      if (useExcelJsDec30Epoch) {
        // ExcelJS decodes all Excel numeric serials via (serial - 25569) * 86400000 => 1899-12-30 epoch
        const diffFromDec30 = Math.round(
          (Date.UTC(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate()) -
            Date.UTC(1899, 11, 30)) /
            86400000
        );
        return Math.max(0, diffFromDec30);
      }
      const diffFromDec31 = Math.round(
        (Date.UTC(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate()) -
          Date.UTC(1899, 11, 31)) /
          86400000
      );
      if (diffFromDec31 >= 60) {
        // Account for Excel's Lotus 1-2-3 leap day bug (Feb 29, 1900 = serial 60)
        return Math.round(
          (Date.UTC(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate()) -
            Date.UTC(1899, 11, 30)) /
            86400000
        );
      }
      return Math.max(0, diffFromDec31);
    }
  }
  const num = unwrapNumber(raw);
  return num !== null ? Math.round(num) : null;
}

function formatDateISO(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function clampDayInMonth(year: number, monthNum: number, day: number): string {
  const maxDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const safeDay = Math.max(1, Math.min(maxDay, Math.round(day)));
  return `${year}-${String(monthNum).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function parseDayOrDate(
  val: unknown,
  contextYear: number,
  contextMonthNum: number
): string {
  const raw = unwrapCellValue(val);
  if (raw === null || raw === undefined || raw === '') return '';

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const yr = raw.getUTCFullYear();
    if (yr >= 2000 && yr <= 2100) {
      return formatDateISO(raw);
    }
    if (yr >= 1899 && yr <= 1901) {
      const serial = unwrapSpeedDays(raw);
      if (serial !== null && serial >= 1 && serial <= 31) {
        return clampDayInMonth(contextYear, contextMonthNum, serial);
      }
    }
  }

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const rounded = Math.round(raw);
    if (rounded >= 1 && rounded <= 31) {
      return clampDayInMonth(contextYear, contextMonthNum, rounded);
    }
    // Excel serial date (e.g. 46032 -> 2026-01-10)
    if (rounded > 30000 && rounded < 80000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + rounded * 86400000);
      return formatDateISO(dt);
    }
  }

  const text = String(raw).trim();
  if (!text) return '';

  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    return text.slice(0, 10);
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return clampDayInMonth(y, m, d);
    }
  }

  // Day + Indonesian/English month name, e.g. "13 Mar", "6 Nov", "13-Mar-26"
  const dayMonth = text.match(/^(\d{1,2})\s*[-\s]\s*([a-zA-Z]+)(?:[-\s](\d{2,4}))?$/);
  if (dayMonth) {
    const d = Number(dayMonth[1]);
    const m = parseMonthNumber(dayMonth[2]);
    const y = dayMonth[3]
      ? dayMonth[3].length === 2
        ? 2000 + Number(dayMonth[3])
        : Number(dayMonth[3])
      : contextYear;
    if (m && d >= 1 && d <= 31) {
      return clampDayInMonth(y, m, d);
    }
  }

  // Pure integer string "15"
  if (/^\d{1,2}$/.test(text)) {
    const d = Number(text);
    if (d >= 1 && d <= 31) {
      return clampDayInMonth(contextYear, contextMonthNum, d);
    }
  }

  return '';
}

function parseComplianceActualDate(
  val: unknown,
  stageYear: number,
  stageMonthNum: number,
  plannedIso: string,
  excelIndex: number | null
): string {
  const direct = parseDayOrDate(val, stageYear, stageMonthNum);
  if (direct) return direct;

  const text = unwrapString(val);
  if (!text) return '';

  // Text date ranges like "25-30", "12 dan 13", "13-19", "2-9", "21, 22"
  const dayMatches = text.match(/\b(\d{1,2})\b/g);
  if (dayMatches && dayMatches.length > 0) {
    const days = dayMatches
      .map((n) => Number(n))
      .filter((d) => d >= 1 && d <= 31);
    if (days.length > 0) {
      const plannedDay =
        plannedIso && isValidISODate(plannedIso) ? Number(plannedIso.slice(8, 10)) : null;

      if (excelIndex === 1 && plannedDay !== null) {
        const onTimeDays = days.filter((d) => d <= plannedDay);
        if (onTimeDays.length > 0) {
          return clampDayInMonth(stageYear, stageMonthNum, Math.max(...onTimeDays));
        }
        return clampDayInMonth(stageYear, stageMonthNum, days[0]);
      }

      if (excelIndex === 0 && plannedDay !== null) {
        const lateDays = days.filter((d) => d > plannedDay);
        if (lateDays.length > 0) {
          return clampDayInMonth(stageYear, stageMonthNum, Math.max(...lateDays));
        }
        // Cross-month range like "30-2" (starts day 30, ends day 2 of next month)
        if (days.length >= 2 && days[days.length - 1] < days[0]) {
          const nextMonth = stageMonthNum === 12 ? 1 : stageMonthNum + 1;
          const nextYear = stageMonthNum === 12 ? stageYear + 1 : stageYear;
          return clampDayInMonth(nextYear, nextMonth, days[days.length - 1]);
        }
      }

      return clampDayInMonth(stageYear, stageMonthNum, days[days.length - 1]);
    }
  }

  return '';
}

function mapComplianceStageLabel(label: string, includeMtppTrialProduk = false): number | 'PT2' | null {
  const clean = label
    .toLowerCase()
    .replace(/^[a-z]\.\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return null;
  if (clean.includes('brief')) return 0;
  if (clean.includes('review')) return 1;
  if (clean.includes('pemenuhan') || clean.includes('bahan baku')) return 2;
  if (
    clean.includes('lab scale') ||
    clean.includes('trial intermediate') ||
    clean.includes('trial lab') ||
    (includeMtppTrialProduk &&
      (clean.includes('trial produk') || clean.includes('trial mesin') || clean === 'trial'))
  ) {
    return 3;
  }
  // Handle official IPP typo "Becnhtop Produksi" as well as "Benchtop Produksi"
  if ((clean.includes('benchtop') || clean.includes('becnhtop')) && clean.includes('produksi')) {
    return 4;
  }
  if (/\bpt\s*2\b/.test(clean) || clean.includes('production trial 2')) {
    return 'PT2';
  }
  if (
    clean.includes('production trial') ||
    /\bpt\s*1\b/.test(clean) ||
    clean === 'pt' ||
    /^pt\b/.test(clean)
  ) {
    return 5;
  }
  if (clean.includes('evaluasi')) return 6;
  if ((clean.includes('benchtop') || clean.includes('becnhtop')) && clean.includes('store')) {
    return 7;
  }
  if (clean.includes('serah terima')) return 12;
  if (
    clean.includes('surat informasi') ||
    clean.includes('lhp') ||
    clean.includes('resume')
  ) {
    return 9;
  }
  return null;
}

function isDarkSeparatorRow(row: ExcelJS.Row, detectThemeFill = false): boolean {
  let darkCount = 0;
  let hasAnyText = false;
  for (let c = 2; c <= 12; c++) {
    const cell = row.getCell(c);
    if (detectThemeFill && !hasAnyText && unwrapString(cell.value)) {
      hasAnyText = true;
    }
    const fill = cell.fill as
      | (ExcelJS.FillPattern & { fgColor?: { argb?: string; theme?: number; tint?: number; indexed?: number } })
      | undefined;
    const argb = fill?.fgColor?.argb?.toUpperCase() || '';
    if (
      argb &&
      (argb.endsWith('404040') ||
        argb.endsWith('595959') ||
        argb.endsWith('333333') ||
        argb.endsWith('262626') ||
        argb.endsWith('808080') ||
        argb.endsWith('7F7F7F') ||
        argb.endsWith('A6A6A6') ||
        argb.endsWith('BFBFBF') ||
        argb.endsWith('000000'))
    ) {
      darkCount++;
      continue;
    }
    if (
      detectThemeFill &&
      fill?.type === 'pattern' &&
      fill?.pattern === 'solid' &&
      fill?.fgColor &&
      (typeof fill.fgColor.theme === 'number' || typeof fill.fgColor.indexed === 'number')
    ) {
      // Theme 0/1/2 with negative tint (shaded gray/black separator bar in Excel)
      const tint = typeof fill.fgColor.tint === 'number' ? fill.fgColor.tint : 0;
      if (
        fill.fgColor.theme === 1 ||
        (fill.fgColor.theme === 0 && tint <= -0.15) ||
        (typeof fill.fgColor.indexed === 'number' && fill.fgColor.indexed !== 64)
      ) {
        darkCount++;
      }
    }
  }
  if (detectThemeFill && hasAnyText) return false;
  return darkCount >= 5;
}

function computeTitleSimilarity(a: string, b: string): number {
  const na = normalizeProjectMatchKey(a);
  const nb = normalizeProjectMatchKey(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    const ratio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length);
    return Math.max(0.75, ratio);
  }
  const tokensA = new Set(na.split(' ').filter((t) => t.length >= 2));
  const tokensB = new Set(nb.split(' ').filter((t) => t.length >= 2));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let overlap = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) overlap++;
  });
  return (2 * overlap) / (tokensA.size + tokensB.size);
}

function createEmptyMonthData(): MonthData {
  return {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 0,
    behavior: { ...DEFAULT_BEHAVIOR },
    costTrials: [],
  };
}

function detectYearFromWorkbook(
  fileName: string | undefined,
  worksheets: ExcelJS.Worksheet[],
  fallbackYear?: string
): string {
  if (fileName) {
    const m = fileName.match(/\b(20\d{2})\b/);
    if (m) return m[1];
  }

  for (const ws of worksheets) {
    const maxR = Math.min(ws.rowCount || 0, 80);
    for (let r = 1; r <= maxR; r++) {
      const row = ws.getRow(r);
      for (let c = 1; c <= 12; c++) {
        const raw = unwrapCellValue(row.getCell(c).value);
        if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
          const yr = raw.getUTCFullYear();
          if (yr >= 2020 && yr <= 2035) return String(yr);
        } else if (typeof raw === 'string') {
          const m = raw.match(/\b(20[2-3]\d)\b/);
          if (m) return m[1];
        }
      }
    }
  }

  if (fallbackYear && /^\d{4}$/.test(fallbackYear)) {
    return fallbackYear;
  }
  return String(new Date().getFullYear());
}

function matchPicFromMetadata(
  detectedName: string,
  detectedNik: string,
  sheetPicCounts: Map<string, number>,
  teamUsers: UserAccount[],
  fallbackPicKey?: string
): string {
  // 1. Exact NIK match against team directory
  const cleanNik = detectedNik.replace(/[^0-9A-Za-z]/g, '').trim();
  if (cleanNik) {
    const byNik = teamUsers.find(
      (u) => u.nik && u.nik.replace(/[^0-9A-Za-z]/g, '').trim() === cleanNik
    );
    if (byNik) return byNik.picKey.toUpperCase();
  }

  // 2. Most frequent PIC token from Detail sheets matched to team directory
  if (sheetPicCounts.size > 0) {
    const sortedPics = Array.from(sheetPicCounts.entries()).sort((a, b) => b[1] - a[1]);
    for (const [token] of sortedPics) {
      const found = teamUsers.find(
        (u) => u.picKey.trim().toUpperCase() === token.trim().toUpperCase()
      );
      if (found) return found.picKey.toUpperCase();
    }
    return sortedPics[0][0].trim().toUpperCase();
  }

  // 3. Name match against team directory
  const cleanName = detectedName.toLowerCase().trim();
  if (cleanName) {
    const byName = teamUsers.find((u) => {
      const uFull = u.fullName.toLowerCase();
      const uPic = u.picKey.toLowerCase();
      return (
        uFull === cleanName ||
        cleanName.includes(uFull) ||
        uFull.includes(cleanName) ||
        cleanName.split(/\s+/).includes(uPic)
      );
    });
    if (byName) return byName.picKey.toUpperCase();
  }

  if (fallbackPicKey && fallbackPicKey.trim()) {
    return fallbackPicKey.trim().toUpperCase();
  }

  if (detectedName) {
    const firstWord = detectedName
      .trim()
      .split(/\s+/)[0]
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase();
    if (firstWord) return firstWord;
  }

  return '';
}

interface ParsedProjectDraft {
  monthNum: number;
  orderInMonth: number;
  globalOrder: number | null;
  name: string;
  pic: string;
  targetDate: string;
  actualDate: string;
  timelineIndex: number | null;
  benefitResult: string;
  sensoricResult: string;
  speedStdDays: number | null;
  speedActualDays: number | null;
  complianceStages: Array<{
    stageTarget: number | 'PT2';
    plannedDate: string;
    actualDate: string;
    index: number | null;
  }>;
  reportDocuments: ReportDocumentEntry[];
}

export async function parseIPPWorkbook(
  buffer: ArrayBuffer,
  options: IPPImportParseOptions = {}
): Promise<IPPParseResult> {
  const workbook = await loadExcelWorkbookSafe(buffer);

  const visibleSheets: ExcelJS.Worksheet[] = [];
  const ignoredHiddenSheets: string[] = [];

  const synergyMetaEntries = readSynergyMetaSheet(workbook);
  const usedMetaIds = new Set<string>();

  workbook.worksheets.forEach((ws) => {
    const state = (ws as { state?: string }).state;
    if (ws.name.trim().toUpperCase() === SYNERGY_META_SHEET_NAME) {
      return;
    }
    if (state === 'hidden' || state === 'veryHidden') {
      ignoredHiddenSheets.push(ws.name);
    } else {
      visibleSheets.push(ws);
    }
  });

  if (visibleSheets.length === 0) {
    throw new Error('Workbook Excel tidak memiliki sheet yang terlihat.');
  }

  const sheetHasContent = (ws: ExcelJS.Worksheet, patterns: RegExp[]): boolean => {
    const maxR = Math.min(ws.rowCount || 35, 35);
    const maxC = Math.min(ws.columnCount || 10, 10);
    const buf: string[] = [];
    for (let r = 1; r <= maxR; r++) {
      for (let c = 1; c <= maxC; c++) {
        const s = unwrapString(ws.getCell(r, c).value);
        if (s) buf.push(s);
      }
    }
    const text = buf.join(' ');
    return patterns.some((rx) => rx.test(text));
  };

  const qualitySheet =
    visibleSheets.find((ws) => /^1\./.test(ws.name.trim()) || /quality/i.test(ws.name)) ||
    visibleSheets.find((ws) => sheetHasContent(ws, [/\bA\.\s*TIMELINE/i, /\bB\.\s*BENEFIT/i]));
  const productivitySheet =
    visibleSheets.find((ws) => /^2\./.test(ws.name.trim()) || /productiv|imp\./i.test(ws.name)) ||
    visibleSheets.find(
      (ws) =>
        ws !== qualitySheet &&
        sheetHasContent(ws, [/\bA\.\s*PRODUCTIV/i, /\bB\.\s*IMPROVEMENT/i, /\bC\.\s*SLA/i])
    );
  const systemSheet =
    visibleSheets.find((ws) => /^3\./.test(ws.name.trim()) || /maintain|system|std/i.test(ws.name)) ||
    visibleSheets.find(
      (ws) =>
        ws !== qualitySheet &&
        ws !== productivitySheet &&
        sheetHasContent(ws, [/\bA\.\s*SISTEM\s*COMPLIANCE/i, /\bB\.\s*BASIC\s*PRINCIPLE/i])
    );
  const costTrialSheet =
    visibleSheets.find((ws) => /cost\s*trial/i.test(ws.name)) ||
    visibleSheets.find(
      (ws) =>
        ws !== qualitySheet &&
        ws !== productivitySheet &&
        ws !== systemSheet &&
        sheetHasContent(ws, [/COSTING.*TRIAL/i, /REKAP.*COST\s*TRIAL/i])
    );

  const detailSet = new Set<ExcelJS.Worksheet>(
    [qualitySheet, productivitySheet, systemSheet, costTrialSheet].filter(
      (s): s is ExcelJS.Worksheet => Boolean(s)
    )
  );
  const scorecardSheet =
    visibleSheets.find((ws) => !detailSet.has(ws)) || visibleSheets[0];

  if (!qualitySheet && !productivitySheet && !systemSheet && !costTrialSheet) {
    throw new Error(
      'Format workbook tidak dikenali sebagai file IPP R&D (tidak ditemukan sheet 1. Quality, 2. Productivity, 3. Maintaining System Std., atau Cost Trial).'
    );
  }

  const warnings: IPPImportWarning[] = [];
  if (ignoredHiddenSheets.length > 0) {
    warnings.push({
      severity: 'info',
      code: 'HIDDEN_SHEETS_IGNORED',
      message: `${ignoredHiddenSheets.length} sheet tersembunyi diabaikan otomatis (${ignoredHiddenSheets.slice(0, 4).join(', ')}${ignoredHiddenSheets.length > 4 ? ', ...' : ''}).`,
    });
  }

  const detectedYear = detectYearFromWorkbook(
    options.fileName,
    visibleSheets,
    options.fallbackYear
  );
  const yearNum = Number(detectedYear) || new Date().getFullYear();

  // ============================================================================
  // 1. Parse Scorecard Sheet (strictly A:Z, rows 1..63 — ignore hidden AC:AO)
  // ============================================================================
  let detectedName = '';
  let detectedPosition = '';
  let detectedNik = '';
  let ignoredHiddenColumns = false;
  const scorecardTotals: Record<string, number | null> = {};
  MONTHS.forEach((m) => {
    scorecardTotals[m] = null;
  });

  const months: Record<string, MonthData> = {};
  MONTHS.forEach((m) => {
    months[m] = createEmptyMonthData();
  });

  let scorecardBehaviorPopulated = false;

  if (scorecardSheet) {
    if ((scorecardSheet.columnCount || 0) > 26) {
      ignoredHiddenColumns = true;
      warnings.push({
        severity: 'info',
        code: 'HIDDEN_COLUMNS_IGNORED',
        message: `Kolom di luar A:Z pada sheet "${scorecardSheet.name}" diabaikan untuk mencegah data historis tersembunyi masuk.`,
      });
    }

    const maxScanRow = Math.min(scorecardSheet.rowCount || 0, 63);
    // Identity header (rows 1..10, cols A..H)
    for (let r = 1; r <= Math.min(10, maxScanRow); r++) {
      const row = scorecardSheet.getRow(r);
      const label = unwrapString(row.getCell(2).value).toUpperCase();
      const valCandidates = [
        unwrapString(row.getCell(5).value),
        unwrapString(row.getCell(4).value),
        unwrapString(row.getCell(3).value),
        unwrapString(row.getCell(6).value),
      ]
        .map((v) => v.replace(/^:\s*/, '').trim())
        .filter(Boolean);
      const val = valCandidates[0] || '';
      if (label === 'NAME' || label === 'NAMA') {
        detectedName = val;
      } else if (label.includes('DEPARTMENT') || label.includes('POSITION') || label.includes('JABATAN')) {
        detectedPosition = val;
      } else if (label === 'NIK') {
        detectedNik = val;
      }
    }

    // Monthly totals & Behavior Review from Jan-Jun (rows 10..34) & Jul-Des (rows 35..63)
    const monthValCols = [11, 14, 17, 20, 23, 26]; // K, N, Q, T, W, Z
    const monthActCols = [9, 12, 15, 18, 21, 24]; // I, L, O, R, U, X
    const monthAchCols = [10, 13, 16, 19, 22, 25]; // J, M, P, S, V, Y

    const behaviorLabelMap: Array<[RegExp, keyof BehaviorScores]> = [
      [/responsiveness/i, 'resp'],
      [/positivity/i, 'pos'],
      [/excellence/i, 'exc'],
      [/compassion/i, 'compas'],
      [/teamwork/i, 'team'],
    ];

    const parseHalfYearScorecard = (startRow: number, endRow: number, monthOffset: number) => {
      for (let r = startRow; r <= Math.min(endRow, maxScanRow); r++) {
        const row = scorecardSheet.getRow(r);
        const colB = unwrapString(row.getCell(2).value).toUpperCase();
        const colC = unwrapString(row.getCell(3).value).toUpperCase();
        const colF = unwrapString(row.getCell(6).value);

        // TOTAL row
        if (colB === 'TOTAL' || colC === 'TOTAL' || colF.toUpperCase() === 'TOTAL') {
          monthValCols.forEach((colIdx, mSlot) => {
            const val = unwrapNumber(row.getCell(colIdx).value);
            if (val !== null && val > 0) {
              scorecardTotals[MONTHS[monthOffset + mSlot]] = Number(val.toFixed(2));
            }
          });
          continue;
        }

        // Behavior rows
        const matchedBehavior = behaviorLabelMap.find(
          ([rx]) => rx.test(colF) || rx.test(colC)
        );
        if (matchedBehavior) {
          const bKey = matchedBehavior[1];
          monthActCols.forEach((actCol, mSlot) => {
            const achCol = monthAchCols[mSlot];
            const rawAch = unwrapNumber(row.getCell(achCol).value);
            const rawAct = unwrapNumber(row.getCell(actCol).value);
            const chosen = rawAch !== null ? rawAch : rawAct;
            if (chosen !== null && chosen > 0) {
              const pct = chosen <= 1.0001 ? Math.round(chosen * 100) : Math.round(chosen);
              const clamped = Math.max(0, Math.min(100, pct));
              if (clamped > 0) {
                const mName = MONTHS[monthOffset + mSlot];
                if (!months[mName].behavior) {
                  months[mName].behavior = { ...DEFAULT_BEHAVIOR };
                }
                months[mName].behavior![bKey] = clamped;
                scorecardBehaviorPopulated = true;
              }
            }
          });
        }
      }
    };

    parseHalfYearScorecard(10, 34, 0);
    parseHalfYearScorecard(35, 63, 6);
  }

  // Determine whether this workbook uses the MTPP Sr. Staff format (Yudi & Naufal)
  // Scoped strictly per user confirmation so precision fixes apply specifically to MTPP Sr. Staff workbooks.
  const preliminaryPicKey = matchPicFromMetadata(
    detectedName,
    detectedNik,
    new Map<string, number>(),
    options.teamUsers || [],
    options.fallbackPicKey
  );
  const preliminaryUser = (options.teamUsers || []).find(
    (u) => u.picKey.trim().toUpperCase() === preliminaryPicKey
  );
  const workbookIdentityText = [
    scorecardSheet?.name || '',
    qualitySheet?.name || '',
    systemSheet?.name || '',
    detectedPosition,
  ].join(' ');
  const isMtppSrStaff = Boolean(
    (preliminaryUser
      ? preliminaryUser.section === 'MTPP' && preliminaryUser.role === 'PIC / Staff'
      : options.fallbackSection === 'MTPP' ||
        /\b(MTRI|MACHINE\s*&\s*TOOLS|MTPP)\b/i.test(workbookIdentityText)) &&
      !/\b(SH|SECTION\s*HEAD)\b/i.test(detectedPosition)
  );

  // ============================================================================
  // 2. Parse Sheet 1: 1. Quality of MTRI (1A, 1B, 1C, 1D)
  // ============================================================================
  const draftsByMonth = new Map<number, ParsedProjectDraft[]>();
  const sheetPicCounts = new Map<string, number>();

  const recordPicToken = (rawPic: string) => {
    const pics = extractPICs(rawPic);
    pics.forEach((p) => {
      if (p && p !== 'TBD' && p !== 'PIC') {
        sheetPicCounts.set(p, (sheetPicCounts.get(p) || 0) + 1);
      }
    });
  };

  const findOrCreateDraft = (
    monthNum: number,
    name: string,
    occurrenceIndex: number,
    globalOrder: number | null = null
  ): ParsedProjectDraft => {
    const list = draftsByMonth.get(monthNum) || [];
    const norm = normalizeProjectMatchKey(name);
    let seen = 0;
    for (const d of list) {
      if (normalizeProjectMatchKey(d.name) === norm) {
        if (seen === occurrenceIndex) return d;
        seen++;
      }
    }
    const draft: ParsedProjectDraft = {
      monthNum,
      orderInMonth: list.length + 1,
      globalOrder,
      name: name.trim(),
      pic: '',
      targetDate: '',
      actualDate: '',
      timelineIndex: null,
      benefitResult: '',
      sensoricResult: '',
      speedStdDays: null,
      speedActualDays: null,
      complianceStages: [],
      reportDocuments: [],
    };
    list.push(draft);
    draftsByMonth.set(monthNum, list);
    return draft;
  };

  /**
   * For MTPP Sr. Staff: matches a row in 1B / 1C / 1D to an existing 1A master project
   * using (1) exact normalized title in same month, (2) global row number or within-month
   * slot position + title similarity, (3) fuzzy title similarity in same month.
   * Never creates a ghost duplicate project when 1A already defines the month's projects.
   */
  const findExistingDraftForQualitySubSection = (
    monthNum: number,
    name: string,
    rowNo: number | null,
    posInMonth: number,
    usedSet: Set<ParsedProjectDraft>
  ): ParsedProjectDraft | null => {
    const list = draftsByMonth.get(monthNum) || [];
    if (list.length === 0) return null;
    const norm = normalizeProjectMatchKey(name);

    // 1. Exact unused title in same month
    const exact = list.find(
      (d) => !usedSet.has(d) && normalizeProjectMatchKey(d.name) === norm
    );
    if (exact) return exact;

    // 2. Matching global row number (e.g. #24 in May) in same month
    if (rowNo !== null) {
      const byGlobalNo = list.find((d) => !usedSet.has(d) && d.globalOrder === rowNo);
      if (byGlobalNo && computeTitleSimilarity(byGlobalNo.name, name) >= 0.25) {
        return byGlobalNo;
      }
    }

    // 3. Matching within-month position + title similarity
    const byPos = list[posInMonth];
    if (byPos && !usedSet.has(byPos) && computeTitleSimilarity(byPos.name, name) >= 0.25) {
      return byPos;
    }

    // 4. Highest similarity unused draft in same month
    let best: ParsedProjectDraft | null = null;
    let bestScore = 0;
    for (const d of list) {
      if (usedSet.has(d)) continue;
      const sim = computeTitleSimilarity(d.name, name);
      if (sim > bestScore) {
        bestScore = sim;
        best = d;
      }
    }
    if (best && bestScore >= 0.4) return best;

    // 5. Fallback to exact globalOrder in same month if still unused
    if (rowNo !== null) {
      const strictNo = list.find((d) => !usedSet.has(d) && d.globalOrder === rowNo);
      if (strictNo) return strictNo;
    }

    return null;
  };

  if (qualitySheet) {
    let section: '1A' | '1B' | '1C' | '1D' | null = null;
    let currentMonthNum = 0;
    const seenInSectionMonth = new Map<string, number>();
    const usedInSubSection = new Set<ParsedProjectDraft>();
    const posCountInMonth = new Map<number, number>();
    let hasMasterProjectsFrom1A = false;
    const defaultCols1 = { no: 2, indicator: 3, pic: 4, target: 5, month: 6, actual: 7, index: 9 };
    let cols1 = { ...defaultCols1 };

    for (let r = 1; r <= (qualitySheet.rowCount || 0); r++) {
      const row = qualitySheet.getRow(r);
      const bannerParts = [1, 2, 3, 4].map((c) => unwrapString(row.getCell(c).value));
      const bannerText = bannerParts.join(' ').toUpperCase();
      const firstBanner = bannerParts[1] || bannerParts[0];

      if (/^A\.\s*TIMELINE/i.test(firstBanner) || bannerText.includes('A. TIMELINE')) {
        section = '1A';
        currentMonthNum = 0;
        cols1 = { ...defaultCols1 };
        seenInSectionMonth.clear();
        usedInSubSection.clear();
        posCountInMonth.clear();
        continue;
      }
      if (/^B\.\s*BENEFIT/i.test(firstBanner) || bannerText.includes('B. BENEFIT')) {
        section = '1B';
        currentMonthNum = 0;
        cols1 = { ...defaultCols1 };
        seenInSectionMonth.clear();
        usedInSubSection.clear();
        posCountInMonth.clear();
        continue;
      }
      if (
        /^C\.\s*SENS/i.test(firstBanner) ||
        bannerText.includes('C. SENSORY') ||
        bannerText.includes('C. SENSORIC')
      ) {
        section = '1C';
        currentMonthNum = 0;
        cols1 = { ...defaultCols1 };
        seenInSectionMonth.clear();
        usedInSubSection.clear();
        posCountInMonth.clear();
        continue;
      }
      if (/^D\.\s*SPEED/i.test(firstBanner) || bannerText.includes('D. SPEED')) {
        section = '1D';
        currentMonthNum = 0;
        cols1 = { ...defaultCols1 };
        seenInSectionMonth.clear();
        usedInSubSection.clear();
        posCountInMonth.clear();
        continue;
      }

      if (!section) continue;

      if (isLikelyDetailHeaderRow(qualitySheet, r, 1, 15)) {
        cols1 = resolveHeaderColumns(
          qualitySheet,
          r,
          [
            { key: 'no', patterns: [...IPP_HEADER_PATTERNS.no], fallback: defaultCols1.no },
            { key: 'indicator', patterns: [...IPP_HEADER_PATTERNS.indicator], fallback: defaultCols1.indicator },
            { key: 'pic', patterns: [...IPP_HEADER_PATTERNS.pic], fallback: defaultCols1.pic },
            { key: 'target', patterns: [...IPP_HEADER_PATTERNS.target], fallback: defaultCols1.target },
            { key: 'month', patterns: [...IPP_HEADER_PATTERNS.month], fallback: defaultCols1.month },
            {
              key: 'actual',
              patterns: [...IPP_HEADER_PATTERNS.actual],
              fallback: defaultCols1.actual,
              exclude: [/%-?\s*ach/i, /per\s*(bulan|kuartal)/i],
            },
            {
              key: 'index',
              patterns: [...IPP_HEADER_PATTERNS.index],
              fallback: defaultCols1.index,
              exclude: [/rata-?rata/i],
            },
          ],
          { minCol: 1, maxCol: 15 }
        );
        continue;
      }

      const colNoText = unwrapString(row.getCell(cols1.no).value);
      const colIndicator = unwrapString(row.getCell(cols1.indicator).value);
      const colPic = unwrapString(row.getCell(cols1.pic).value);
      const colTargetVal = row.getCell(cols1.target).value;
      const colMonth = unwrapString(row.getCell(cols1.month).value);
      const colActualVal = row.getCell(cols1.actual).value;
      const colIndexVal = row.getCell(cols1.index).value;

      // Skip table header rows even if minimalist
      if (
        colNoText.toUpperCase() === 'NO' ||
        colIndicator.toUpperCase() === 'INDIKATOR' ||
        colIndicator.toUpperCase() === 'PROJECT' ||
        colPic.toUpperCase() === 'PIC'
      ) {
        continue;
      }

      const parsedMonth = parseMonthNumber(colMonth);
      if (parsedMonth) {
        currentMonthNum = parsedMonth;
      }

      if (!colIndicator || currentMonthNum < 1 || currentMonthNum > 12) continue;

      // MTPP Sr. Staff guard: ignore empty slot placeholders & partial rows with zero actual/index data
      if (isMtppSrStaff) {
        if (/^\(?\s*slot\s*project/i.test(colIndicator)) continue;
        const rawActualStr = unwrapString(colActualVal);
        const rawIdxNum = unwrapNumber(colIndexVal);
        if (!rawActualStr && rawIdxNum === null) {
          continue;
        }
      }

      if (colPic) recordPicToken(colPic);

      const rowNo = unwrapNumber(row.getCell(cols1.no).value);
      const monthPos = posCountInMonth.get(currentMonthNum) || 0;
      posCountInMonth.set(currentMonthNum, monthPos + 1);

      let draft: ParsedProjectDraft | null = null;
      if (isMtppSrStaff && section !== '1A' && hasMasterProjectsFrom1A) {
        draft = findExistingDraftForQualitySubSection(
          currentMonthNum,
          colIndicator,
          rowNo !== null ? Math.round(rowNo) : null,
          monthPos,
          usedInSubSection
        );
        if (!draft) {
          // Do not create ghost projects from unmatched/partial rows in 1B/1C/1D
          continue;
        }
        usedInSubSection.add(draft);
      } else {
        const occKey = `${section}__${currentMonthNum}__${normalizeProjectMatchKey(colIndicator)}`;
        const occIdx = seenInSectionMonth.get(occKey) || 0;
        seenInSectionMonth.set(occKey, occIdx + 1);
        draft = findOrCreateDraft(
          currentMonthNum,
          colIndicator,
          occIdx,
          rowNo !== null ? Math.round(rowNo) : null
        );
        if (section === '1A') hasMasterProjectsFrom1A = true;
      }

      if (colPic && !draft.pic) {
        draft.pic = colPic.trim();
      }

      if (section === '1A') {
        draft.targetDate = parseDayOrDate(colTargetVal, yearNum, currentMonthNum);
        draft.actualDate = parseDayOrDate(colActualVal, yearNum, currentMonthNum);
        const idxNum = unwrapNumber(colIndexVal);
        if (idxNum !== null) draft.timelineIndex = idxNum >= 1 ? 1 : 0;
      } else if (section === '1B') {
        const benefitText = unwrapString(colActualVal);
        if (benefitText) draft.benefitResult = benefitText;
      } else if (section === '1C') {
        const sensoricText = unwrapString(colActualVal);
        if (sensoricText) draft.sensoricResult = sensoricText;
      } else if (section === '1D') {
        const stdDays = unwrapSpeedDays(colTargetVal, isMtppSrStaff);
        const actDays = unwrapSpeedDays(colActualVal, isMtppSrStaff);
        if (stdDays !== null) draft.speedStdDays = stdDays;
        if (actDays !== null) draft.speedActualDays = actDays;
      }
    }
  }

  // ============================================================================
  // 3. Parse Sheet 2: 2. Productivity & Imp. Level (2A, 2B Kaizen, 2C SLA)
  // ============================================================================
  const productivityCountsFrom2A: Record<string, number> = {};
  let kaizenTotal = 0;
  let slaTotal = 0;

  if (productivitySheet) {
    let section: '2A' | '2B' | '2C' | null = null;
    let currentMonthNum = 0;
    const defaultCols2 = { no: 2, indicator: 3, pic: 4, month: 5, target: 6, actual: 7 };
    let cols2 = { ...defaultCols2 };

    for (let r = 1; r <= (productivitySheet.rowCount || 0); r++) {
      const row = productivitySheet.getRow(r);
      const bannerParts = [1, 2, 3, 4].map((c) => unwrapString(row.getCell(c).value));
      const bannerText = bannerParts.join(' ').toUpperCase();
      const firstBanner = bannerParts[1] || bannerParts[0];

      if (/^A\.\s*PRODUCTIV/i.test(firstBanner) || bannerText.includes('A. PRODUCTIVITY')) {
        section = '2A';
        currentMonthNum = 0;
        cols2 = { ...defaultCols2 };
        continue;
      }
      if (/^B\.\s*IMPROVEMENT/i.test(firstBanner) || bannerText.includes('B. IMPROVEMENT')) {
        section = '2B';
        currentMonthNum = 0;
        cols2 = { ...defaultCols2 };
        continue;
      }
      if (/^C\.\s*SLA/i.test(firstBanner) || bannerText.includes('C. SLA')) {
        section = '2C';
        currentMonthNum = 0;
        cols2 = { ...defaultCols2 };
        continue;
      }

      if (!section) continue;

      if (isLikelyDetailHeaderRow(productivitySheet, r, 1, 15)) {
        cols2 = resolveHeaderColumns(
          productivitySheet,
          r,
          [
            { key: 'no', patterns: [...IPP_HEADER_PATTERNS.no], fallback: defaultCols2.no },
            { key: 'indicator', patterns: [...IPP_HEADER_PATTERNS.indicator], fallback: defaultCols2.indicator },
            { key: 'pic', patterns: [...IPP_HEADER_PATTERNS.pic], fallback: defaultCols2.pic },
            { key: 'month', patterns: [...IPP_HEADER_PATTERNS.month], fallback: defaultCols2.month },
            { key: 'target', patterns: [...IPP_HEADER_PATTERNS.target], fallback: defaultCols2.target },
            {
              key: 'actual',
              patterns: [...IPP_HEADER_PATTERNS.actual],
              fallback: defaultCols2.actual,
              exclude: [/%-?\s*ach/i, /per\s*(bulan|kuartal)/i],
            },
          ],
          { minCol: 1, maxCol: 15 }
        );
        continue;
      }

      const colNoText = unwrapString(row.getCell(cols2.no).value);
      const colIndicator = unwrapString(row.getCell(cols2.indicator).value);
      const colPic = unwrapString(row.getCell(cols2.pic).value);
      const colMonth = unwrapString(row.getCell(cols2.month).value);
      const colActualVal = row.getCell(cols2.actual).value;

      if (
        colNoText.toUpperCase() === 'NO' ||
        colIndicator.toUpperCase() === 'INDIKATOR' ||
        colPic.toUpperCase() === 'PIC'
      ) {
        continue;
      }

      const parsedMonth = parseMonthNumber(colMonth);
      if (parsedMonth) {
        currentMonthNum = parsedMonth;
      }
      if (colPic) recordPicToken(colPic);

      if (currentMonthNum < 1 || currentMonthNum > 12) continue;
      const mShort = MONTHS[currentMonthNum - 1];

      if (section === '2A') {
        const count = unwrapNumber(colActualVal);
        if (count !== null && count >= 0) {
          productivityCountsFrom2A[mShort] = Math.round(count);
        }
      } else if (section === '2B') {
        if (!colIndicator) continue;
        const lines = colIndicator
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const desc = lines[0] || colIndicator.trim();
        const impact = lines.slice(1).join('\n');
        kaizenTotal += 1;
        const entry: KaizenEntry = {
          id: `ipp-kz-${detectedYear}-${currentMonthNum}-${months[mShort].kaizenEntries.length + 1}`,
          desc,
          impact,
        };
        months[mShort].kaizenEntries.push(entry);
      } else if (section === '2C') {
        if (!colIndicator) continue;
        slaTotal += 1;
        const entry: SLAEntry = {
          id: `ipp-sla-${detectedYear}-${currentMonthNum}-${months[mShort].slaEntries.length + 1}`,
          desc: colIndicator.trim(),
        };
        months[mShort].slaEntries.push(entry);
      }
    }
  }

  // ============================================================================
  // 4. Parse Sheet 3: 3. Maintaining MTRI System Std. (3A, 3B, 3C)
  // ============================================================================
  let populatedDocQuarters = 0;

  if (systemSheet) {
    let section: '3A' | '3B' | '3C' | null = null;
    let monthCursor3A = 1;
    let seenCountInMonth3A = 0;
    let activeDraft3A: ParsedProjectDraft | null = null;
    const used3ADrafts = new Set<ParsedProjectDraft>();

    let activeDraft3B: ParsedProjectDraft | null = null;
    let currentMonth3B = 0;
    const used3BDrafts = new Set<ParsedProjectDraft>();
    const hasMasterProjects = Array.from(draftsByMonth.values()).some((arr) => arr.length > 0);

    const advanceToNextMonthWithProjects = (fromMonth: number): number => {
      for (let m = fromMonth + 1; m <= 12; m++) {
        if ((draftsByMonth.get(m) || []).length > 0) return m;
      }
      return Math.min(12, fromMonth + 1);
    };

    const findMatchingDraftFor3A = (
      projectName: string,
      preferredMonth: number,
      orderNoInMonth: number | null
    ): ParsedProjectDraft | null => {
      const norm = normalizeProjectMatchKey(projectName);
      const sameMonthList = draftsByMonth.get(preferredMonth) || [];

      // 1. Prefer exact unused match in preferredMonth
      const exactSame = sameMonthList.find(
        (d) => !used3ADrafts.has(d) && normalizeProjectMatchKey(d.name) === norm
      );
      if (exactSame) return exactSame;

      // 2. Fallback: fuzzy substring or token similarity match in preferredMonth
      const fuzzySame = sameMonthList.find((d) => {
        if (used3ADrafts.has(d)) return false;
        const dn = normalizeProjectMatchKey(d.name);
        if (dn.includes(norm) || norm.includes(dn)) return true;
        return isMtppSrStaff && computeTitleSimilarity(d.name, projectName) >= 0.4;
      });
      if (fuzzySame) return fuzzySame;

      // 3. MTPP Sr. Staff: match by within-month order number (1..N) when titles were abbreviated
      if (isMtppSrStaff && orderNoInMonth !== null && orderNoInMonth >= 1) {
        const byOrder = sameMonthList[orderNoInMonth - 1];
        if (byOrder && !used3ADrafts.has(byOrder) && computeTitleSimilarity(byOrder.name, projectName) >= 0.2) {
          return byOrder;
        }
      }

      // 4. Fallback: search across all months for unused exact or high-similarity match
      for (let m = 1; m <= 12; m++) {
        const mList = draftsByMonth.get(m) || [];
        const match = mList.find(
          (d) => !used3ADrafts.has(d) && normalizeProjectMatchKey(d.name) === norm
        );
        if (match) return match;
      }

      if (isMtppSrStaff) {
        let bestAcross: ParsedProjectDraft | null = null;
        let bestScore = 0;
        for (let m = 1; m <= 12; m++) {
          for (const d of draftsByMonth.get(m) || []) {
            if (used3ADrafts.has(d)) continue;
            const sim = computeTitleSimilarity(d.name, projectName);
            if (sim > bestScore) {
              bestScore = sim;
              bestAcross = d;
            }
          }
        }
        if (bestAcross && bestScore >= 0.55) return bestAcross;
      }

      return null;
    };

    const findMatchingDraftFor3B = (
      projectName: string,
      hintMonth: number,
      orderNoInMonth: number | null
    ): ParsedProjectDraft | null => {
      const norm = normalizeProjectMatchKey(projectName);
      if (hintMonth >= 1 && hintMonth <= 12) {
        const list = draftsByMonth.get(hintMonth) || [];
        const exact = list.find(
          (d) => !used3BDrafts.has(d) && normalizeProjectMatchKey(d.name) === norm
        );
        if (exact) return exact;
        const fuzzy = list.find((d) => {
          if (used3BDrafts.has(d)) return false;
          const dn = normalizeProjectMatchKey(d.name);
          if (dn.includes(norm) || norm.includes(dn)) return true;
          return isMtppSrStaff && computeTitleSimilarity(d.name, projectName) >= 0.4;
        });
        if (fuzzy) return fuzzy;
        if (isMtppSrStaff && orderNoInMonth !== null && orderNoInMonth >= 1) {
          const byOrder = list[orderNoInMonth - 1];
          if (byOrder && !used3BDrafts.has(byOrder) && computeTitleSimilarity(byOrder.name, projectName) >= 0.2) {
            return byOrder;
          }
        }
      }
      for (let m = 1; m <= 12; m++) {
        const list = draftsByMonth.get(m) || [];
        const exact = list.find(
          (d) => !used3BDrafts.has(d) && normalizeProjectMatchKey(d.name) === norm
        );
        if (exact) return exact;
      }
      if (isMtppSrStaff) {
        let bestAcross: ParsedProjectDraft | null = null;
        let bestScore = 0;
        for (let m = 1; m <= 12; m++) {
          for (const d of draftsByMonth.get(m) || []) {
            if (used3BDrafts.has(d)) continue;
            const sim = computeTitleSimilarity(d.name, projectName);
            if (sim > bestScore) {
              bestScore = sim;
              bestAcross = d;
            }
          }
        }
        if (bestAcross && bestScore >= 0.55) return bestAcross;
      }
      return null;
    };

    const defaultCols3 = {
      no: 2,
      indicator: 3,
      pic: 4,
      month: 5,
      target: 6,
      actual: 7,
      pctAch: 8,
      index: 9,
    };
    let cols3 = { ...defaultCols3 };

    for (let r = 1; r <= (systemSheet.rowCount || 0); r++) {
      const row = systemSheet.getRow(r);
      const bannerParts = [1, 2, 3, 4].map((c) => unwrapString(row.getCell(c).value));
      const bannerText = bannerParts.join(' ').toUpperCase();
      const firstBanner = bannerParts[1] || bannerParts[0];

      if (/^A\.\s*SISTEM/i.test(firstBanner) || bannerText.includes('A. SISTEM COMPLIANCE')) {
        section = '3A';
        monthCursor3A = 1;
        seenCountInMonth3A = 0;
        activeDraft3A = null;
        cols3 = { ...defaultCols3 };
        continue;
      }
      if (/^B\.\s*BASIC/i.test(firstBanner) || bannerText.includes('B. BASIC PRINCIPLE')) {
        section = '3B';
        activeDraft3A = null;
        activeDraft3B = null;
        currentMonth3B = 0;
        cols3 = { ...defaultCols3 };
        continue;
      }
      if (/^C\.\s*DOC/i.test(firstBanner) || bannerText.includes('C. DOCUMENTATION')) {
        section = '3C';
        activeDraft3A = null;
        activeDraft3B = null;
        cols3 = { ...defaultCols3 };
        continue;
      }

      if (!section) continue;

      if (isLikelyDetailHeaderRow(systemSheet, r, 1, 15)) {
        cols3 = resolveHeaderColumns(
          systemSheet,
          r,
          [
            { key: 'no', patterns: [...IPP_HEADER_PATTERNS.no], fallback: defaultCols3.no },
            { key: 'indicator', patterns: [...IPP_HEADER_PATTERNS.indicator], fallback: defaultCols3.indicator },
            { key: 'pic', patterns: [...IPP_HEADER_PATTERNS.pic], fallback: defaultCols3.pic },
            { key: 'month', patterns: [...IPP_HEADER_PATTERNS.month], fallback: defaultCols3.month },
            { key: 'target', patterns: [...IPP_HEADER_PATTERNS.target], fallback: defaultCols3.target },
            {
              key: 'actual',
              patterns: [...IPP_HEADER_PATTERNS.actual],
              fallback: defaultCols3.actual,
              exclude: [/%-?\s*ach/i, /per\s*(bulan|kuartal)/i],
            },
            { key: 'pctAch', patterns: [...IPP_HEADER_PATTERNS.pctAch], fallback: defaultCols3.pctAch },
            {
              key: 'index',
              patterns: [...IPP_HEADER_PATTERNS.index],
              fallback: defaultCols3.index,
              exclude: [/rata-?rata/i],
            },
          ],
          { minCol: 1, maxCol: 15 }
        );
        continue;
      }

      const colNoText = unwrapString(row.getCell(cols3.no).value);
      const colIndicator = unwrapString(row.getCell(cols3.indicator).value);
      const colPic = unwrapString(row.getCell(cols3.pic).value);
      const colMonth = unwrapString(row.getCell(cols3.month).value);
      const colTargetVal = row.getCell(cols3.target).value;
      const colActualVal = row.getCell(cols3.actual).value;
      const colPctVal = row.getCell(cols3.pctAch).value;
      const colIndexVal = row.getCell(cols3.index).value;

      if (
        colNoText.toUpperCase() === 'NO' ||
        colIndicator.toUpperCase() === 'INDIKATOR' ||
        colPic.toUpperCase() === 'PIC'
      ) {
        continue;
      }

      if (section === '3A') {
        if (isDarkSeparatorRow(row, isMtppSrStaff)) {
          if (seenCountInMonth3A > 0) {
            monthCursor3A = isMtppSrStaff
              ? advanceToNextMonthWithProjects(monthCursor3A)
              : Math.min(12, monthCursor3A + 1);
            seenCountInMonth3A = 0;
          }
          activeDraft3A = null;
          continue;
        }

        const noNum = unwrapNumber(row.getCell(cols3.no).value);
        const isStageRow = /^[a-j]\.\s*/i.test(colIndicator);

        // Reset activeDraft3A when hitting an empty numbered placeholder slot (e.g. empty Dec slots)
        if (noNum !== null && noNum >= 1 && !colIndicator) {
          activeDraft3A = null;
          continue;
        }

        if (noNum !== null && noNum >= 1 && colIndicator && !isStageRow) {
          // MTPP Sr. Staff guard: when project numbering resets to 1 after seeing projects in current month,
          // advance monthCursor3A even if Excel stored the separator bar as a theme color.
          if (isMtppSrStaff && Math.round(noNum) === 1 && seenCountInMonth3A > 0) {
            monthCursor3A = advanceToNextMonthWithProjects(monthCursor3A);
            seenCountInMonth3A = 0;
          }

          let matched = findMatchingDraftFor3A(colIndicator, monthCursor3A, Math.round(noNum));
          if (!matched) {
            if (isMtppSrStaff && hasMasterProjects) {
              // Never invent ghost projects from 3A when 1A already defines the completed project list
              activeDraft3A = null;
              continue;
            }
            matched = findOrCreateDraft(monthCursor3A, colIndicator, 0);
          } else if (isMtppSrStaff && matched.monthNum > monthCursor3A) {
            monthCursor3A = matched.monthNum;
            seenCountInMonth3A = 0;
          }
          used3ADrafts.add(matched);
          activeDraft3A = matched;
          seenCountInMonth3A += 1;
          continue;
        }

        if (activeDraft3A && colIndicator) {
          const stageTarget = mapComplianceStageLabel(colIndicator, isMtppSrStaff);
          if (stageTarget === null) continue;

          const stageMonthNum = parseMonthNumber(colMonth) || activeDraft3A.monthNum;
          // Resolve previous-year stages (e.g. Jan/Feb 2026 project with Briefing in Dec 2025)
          const stageYear =
            activeDraft3A.monthNum <= 3 && stageMonthNum >= 10 ? yearNum - 1 : yearNum;

          const plannedDate = parseDayOrDate(colTargetVal, stageYear, stageMonthNum);
          const excelIndex = unwrapNumber(colIndexVal);
          const actualDate = parseComplianceActualDate(
            colActualVal,
            stageYear,
            stageMonthNum,
            plannedDate,
            excelIndex !== null ? (excelIndex >= 1 ? 1 : 0) : null
          );

          if (plannedDate || actualDate) {
            activeDraft3A.complianceStages.push({
              stageTarget,
              plannedDate: plannedDate || actualDate,
              actualDate: actualDate || plannedDate,
              index: excelIndex !== null ? (excelIndex >= 1 ? 1 : 0) : null,
            });
          }
        }
      } else if (section === '3B') {
        const parsedM = parseMonthNumber(colMonth);
        if (parsedM) currentMonth3B = parsedM;

        const noNum = unwrapNumber(row.getCell(cols3.no).value);
        if (noNum !== null && noNum >= 1 && !colIndicator) {
          activeDraft3B = null;
          continue;
        }
        if (noNum !== null && noNum >= 1 && colIndicator) {
          // Peek next row for month hint if current row doesn't have month in month col
          let hintMonth = currentMonth3B;
          if (r + 1 <= (systemSheet.rowCount || 0)) {
            const nextM = parseMonthNumber(systemSheet.getRow(r + 1).getCell(cols3.month).value);
            if (nextM) hintMonth = nextM;
          }
          const matched = findMatchingDraftFor3B(colIndicator, hintMonth, Math.round(noNum));
          if (matched) {
            used3BDrafts.add(matched);
            activeDraft3B = matched;
          } else {
            activeDraft3B = null;
          }
          continue;
        }

        if (activeDraft3B && colIndicator) {
          const revNum = unwrapNumber(colActualVal);
          if (revNum !== null && revNum >= 0) {
            activeDraft3B.reportDocuments.push({
              id: `ipp-doc-${activeDraft3B.monthNum}-${activeDraft3B.orderInMonth}-${activeDraft3B.reportDocuments.length + 1}`,
              name: colIndicator.trim(),
              revisions: Math.round(revNum),
            });
          }
        }
      } else if (section === '3C') {
        if (!colMonth) continue;
        const periodUpper = colMonth.toUpperCase();
        let targetMonths: string[] = [];
        if (periodUpper.includes('JAN') || periodUpper.includes('MAR')) {
          targetMonths = ['Jan', 'Feb', 'Mar'];
        } else if (periodUpper.includes('APR') || periodUpper.includes('JUN')) {
          targetMonths = ['Apr', 'May', 'Jun'];
        } else if (periodUpper.includes('JUL') || periodUpper.includes('SEP')) {
          targetMonths = ['Jul', 'Aug', 'Sep'];
        } else if (
          periodUpper.includes('OKT') ||
          periodUpper.includes('OCT') ||
          periodUpper.includes('DES') ||
          periodUpper.includes('DEC')
        ) {
          targetMonths = ['Oct', 'Nov', 'Dec'];
        }

        if (targetMonths.length === 0) continue;

        const rawActual = unwrapNumber(colActualVal);
        const rawPct = unwrapNumber(colPctVal);
        const chosen = rawActual !== null ? rawActual : rawPct;

        if (chosen !== null && chosen > 0) {
          const pct = chosen <= 1.0001 ? Math.round(chosen * 100) : Math.round(chosen);
          const score = Math.max(0, Math.min(100, pct));
          populatedDocQuarters += 1;
          targetMonths.forEach((mShort) => {
            months[mShort].docScore = score;
          });
        } else {
          targetMonths.forEach((mShort) => {
            months[mShort].docScore = 0;
          });
        }
      }
    }
  }

  // ============================================================================
  // 5. Parse Sheet 4: Cost Trial (12 monthly blocks + summary table I14:J26)
  // ============================================================================
  const costTrialTotalsFromSummary: Record<string, number> = {};
  let costTrialTotalParsed = 0;

  if (costTrialSheet) {
    // 5a. Read summary table I14:J26 (or scan col I for Indonesian month names)
    for (let r = 10; r <= Math.min(35, costTrialSheet.rowCount || 0); r++) {
      const row = costTrialSheet.getRow(r);
      const label = unwrapString(row.getCell(9).value);
      const mNum = parseMonthNumber(label);
      if (mNum) {
        const val = unwrapNumber(row.getCell(10).value);
        if (val !== null && val >= 0) {
          costTrialTotalsFromSummary[MONTHS[mNum - 1]] = Math.round(val);
        }
      }
    }

    // 5b. Scan detailed monthly project blocks in columns A:G
    let currentCostMonth = 0;
    let activeEntry: CostTrialEntry | null = null;

    const finalizeBlock = (explicitTotal: number | null) => {
      if (!activeEntry || currentCostMonth < 1 || currentCostMonth > 12) {
        activeEntry = null;
        return;
      }

      const mShort = MONTHS[currentCostMonth - 1];
      const matSum = activeEntry.materials.reduce((s, m) => s + (m.totalPrice || 0), 0);
      const blockTotal =
        explicitTotal !== null
          ? isMtppSrStaff
            ? explicitTotal
            : Math.round(explicitTotal)
          : isMtppSrStaff
            ? matSum
            : Math.round(matSum);

      // Preserve lump-sum block totals when individual material rows are blank or partial
      if (blockTotal > matSum + 0.5) {
        const remainder = isMtppSrStaff
          ? Number((blockTotal - matSum).toFixed(4))
          : Math.round(blockTotal - matSum);
        activeEntry.materials.push({
          id: `ipp-ctm-lump-${detectedYear}-${currentCostMonth}-${months[mShort].costTrials!.length + 1}`,
          name:
            activeEntry.materials.length === 0
              ? 'Total Biaya Trial (Lump-sum)'
              : 'Biaya Trial Tambahan (Lump-sum)',
          qty: '1',
          unit: 'paket',
          totalPrice: remainder,
          note: 'Imported from Cost Trial block total',
        });
      }

      const isEmptyPlaceholder =
        blockTotal === 0 &&
        activeEntry.materials.every((m) => !m.name.trim() && (m.totalPrice || 0) === 0) &&
        (/slot\s*project|belum ada project/i.test(activeEntry.projectName) ||
          activeEntry.materials.length === 0);

      if (!isEmptyPlaceholder && (activeEntry.materials.length > 0 || blockTotal > 0)) {
        if (!months[mShort].costTrials) months[mShort].costTrials = [];
        months[mShort].costTrials!.push(activeEntry);
        costTrialTotalParsed += activeEntry.materials.reduce((s, m) => s + (m.totalPrice || 0), 0);
      }

      activeEntry = null;
    };

    const defaultCostCols = {
      no: 1,
      name: 2,
      qty: 3,
      unit: 4,
      unitPrice: 5,
      totalPrice: 6,
      note: 7,
    };
    let costCols = { ...defaultCostCols };

    for (let r = 1; r <= (costTrialSheet.rowCount || 0); r++) {
      const row = costTrialSheet.getRow(r);
      const colA = unwrapString(row.getCell(costCols.no).value);
      const colB = unwrapString(row.getCell(costCols.name).value);

      // Month banner row: "COSTING LAB TRIAL DAN PROD TRIAL JANUARI 2026"
      const bannerText = `${unwrapString(row.getCell(1).value)} ${unwrapString(row.getCell(2).value)}`;
      if (/COSTING.*TRIAL/i.test(bannerText)) {
        finalizeBlock(null);
        const mMatch = bannerText.match(
          /\b(JANUARI|FEBRUARI|PEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|NOPEMBER|DESEMBER)\b/i
        );
        if (mMatch) {
          currentCostMonth = parseMonthNumber(mMatch[1]) || currentCostMonth;
        }
        continue;
      }

      if (currentCostMonth < 1 || currentCostMonth > 12) continue;

      // Month total row: "TOTAL COST TRIAL JANUARI 2026"
      if (/^TOTAL\s+COST\s+TRIAL/i.test(colA)) {
        finalizeBlock(null);
        continue;
      }

      // Block Total row: col A === "Total"
      if (/^TOTAL$/i.test(colA)) {
        const explicitTotal = unwrapNumber(row.getCell(costCols.totalPrice).value);
        finalizeBlock(explicitTotal);
        continue;
      }

      // Dynamic material table header row ("No.", "Bahan Baku", "Qty", "Satuan", "Harga Satuan", "Total Harga")
      const headerProbe = [1, 2, 3, 4, 5, 6, 7]
        .map((c) => unwrapString(row.getCell(c).value).toLowerCase())
        .join(' ');
      if (/\bno\.?\b/.test(headerProbe) && /\b(bahan|material|item|kebutuhan)\b/.test(headerProbe)) {
        costCols = resolveHeaderColumns(
          costTrialSheet,
          r,
          [
            { key: 'no', patterns: [/^no\.?$/i], fallback: defaultCostCols.no },
            { key: 'name', patterns: [/bahan/i, /material/i, /item/i, /kebutuhan/i], fallback: defaultCostCols.name },
            { key: 'qty', patterns: [/\bqty\b/i, /\bjumlah\b/i, /\bvolume\b/i], fallback: defaultCostCols.qty },
            { key: 'unit', patterns: [/satuan/i, /\bunit\b/i, /\buom\b/i], fallback: defaultCostCols.unit },
            { key: 'unitPrice', patterns: [/harga\s*satuan/i, /unit\s*price/i, /\bharga\b/i], fallback: defaultCostCols.unitPrice, exclude: [/total/i] },
            { key: 'totalPrice', patterns: [/total\s*harga/i, /subtotal/i, /\btotal\b/i, /\bbiaya\b/i], fallback: defaultCostCols.totalPrice },
            { key: 'note', patterns: [/keterangan/i, /catatan/i, /note/i], fallback: defaultCostCols.note },
          ],
          { minCol: 1, maxCol: 8 }
        );
        continue;
      }

      // Project block title row: e.g. "1. Trial Pembuatan..." (col A starts with number + dot + name)
      const projHeaderMatch = colA.match(/^(\d+)\.\s*(.+)$/);
      if (projHeaderMatch) {
        finalizeBlock(null);
        const mShort = MONTHS[currentCostMonth - 1];
        const nextIdx = (months[mShort].costTrials?.length || 0) + 1;
        activeEntry = {
          id: `ipp-ct-${detectedYear}-${currentCostMonth}-${nextIdx}`,
          projectName: projHeaderMatch[2].trim(),
          materials: [],
        };
        continue;
      }

      // Material row inside active block
      if (activeEntry) {
        const colC = unwrapString(row.getCell(costCols.qty).value);
        const colD = unwrapString(row.getCell(costCols.unit).value);
        const colEVal = row.getCell(costCols.unitPrice).value;
        const colFVal = row.getCell(costCols.totalPrice).value;
        const colG = unwrapString(row.getCell(costCols.note).value);
        const rowNo = unwrapNumber(row.getCell(costCols.no).value);
        const unitPrice = unwrapNumber(colEVal);
        const totalPrice = unwrapNumber(colFVal);
        if (
          (rowNo !== null && (colB || (totalPrice !== null && totalPrice > 0))) ||
          (colB && (totalPrice !== null || colC))
        ) {
          const normalizedUnitPrice =
            unitPrice !== null && unitPrice > 0
              ? isMtppSrStaff
                ? Number(unitPrice.toFixed(4))
                : Math.round(unitPrice)
              : undefined;
          const normalizedTotalPrice =
            totalPrice !== null
              ? isMtppSrStaff
                ? Number(totalPrice.toFixed(4))
                : Math.round(totalPrice)
              : 0;
          const mat: CostTrialMaterial = {
            id: `ipp-ctm-${detectedYear}-${currentCostMonth}-${activeEntry.materials.length + 1}`,
            name: colB || 'Bahan Baku',
            qty: colC,
            unit: colD,
            ...(normalizedUnitPrice !== undefined ? { unitPrice: normalizedUnitPrice } : {}),
            totalPrice: normalizedTotalPrice,
            ...(colG ? { note: colG } : {}),
          };
          activeEntry.materials.push(mat);
        }
      }
    }
    finalizeBlock(null);
    if (isMtppSrStaff) {
      costTrialTotalParsed = Math.round(costTrialTotalParsed);
    }
  }

  // ============================================================================
  // 6. Resolve Target PIC & Section and Materialize Normalized Project Objects
  // ============================================================================
  const teamUsers = options.teamUsers || [];
  const detectedPicKey = matchPicFromMetadata(
    detectedName,
    detectedNik,
    sheetPicCounts,
    teamUsers,
    options.fallbackPicKey
  );
  const matchedUser = teamUsers.find(
    (u) => u.picKey.trim().toUpperCase() === detectedPicKey
  );
  const resolvedSection: WorkSection =
    matchedUser && matchedUser.section !== 'All'
      ? (matchedUser.section as WorkSection)
      : options.fallbackSection || 'MTPP';

  const nowIso = new Date().toISOString();
  const projects: Project[] = [];

  for (let m = 1; m <= 12; m++) {
    const list = draftsByMonth.get(m) || [];
    const mm = String(m).padStart(2, '0');
    const ippMonth = `${detectedYear}-${mm}`;

    list.forEach((draft, idx) => {
      const seq = String(idx + 1).padStart(2, '0');
      const fallbackTarget = clampDayInMonth(yearNum, m, 28);
      const targetPenyelesaian = draft.targetDate || fallbackTarget;
      const actual1A = draft.actualDate || targetPenyelesaian;

      const steps = Array(SLA_STEPS.length).fill(false);
      const skippedSteps: Record<number, boolean> = {};
      const targetDates: Record<number, string> = {};
      const initialTargetDates: Record<number, string> = {};
      const actualDates: Record<number, string> = {};
      let pt2TargetDate: string | undefined;
      const extendHistory: Project['extendHistory'] = [];

      const presentComplianceIndices = new Set<number>();
      const complianceStageIndices: Record<number, 0 | 1> = {};
      let compliancePt2Index: 0 | 1 | undefined;
      draft.complianceStages.forEach((st) => {
        if (st.stageTarget === 'PT2') {
          pt2TargetDate = st.plannedDate;
          if (isMtppSrStaff && (st.index === 0 || st.index === 1)) {
            compliancePt2Index = st.index;
          }
          if (st.actualDate && st.actualDate !== st.plannedDate) {
            extendHistory.push({
              rev: 'PT2',
              pt2TargetDate: st.actualDate,
            });
          }
          return;
        }
        const stageIdx = st.stageTarget;
        presentComplianceIndices.add(stageIdx);
        steps[stageIdx] = true;
        targetDates[stageIdx] = st.plannedDate;
        initialTargetDates[stageIdx] = st.plannedDate;
        actualDates[stageIdx] = st.actualDate;
        if (isMtppSrStaff && (st.index === 0 || st.index === 1)) {
          complianceStageIndices[stageIdx] = st.index;
        }
      });

      // Mark unreferenced compliance stages as skipped so Compliance evaluates only the exact stages in IPP 3A
      for (let i = 0; i < SLA_STEPS.length; i++) {
        if (i === 13) continue; // Stage 14 anchors 1A Timeline Accuracy (excluded from 3A Compliance)
        if (!presentComplianceIndices.has(i)) {
          skippedSteps[i] = true;
        }
      }

      // Stage 14 (index 13, excluded from COMPLIANCE_STAGE_INDICES) holds exact 1A actual completion date
      steps[13] = true;
      skippedSteps[13] = false;
      targetDates[13] = targetPenyelesaian;
      initialTargetDates[13] = targetPenyelesaian;
      actualDates[13] = actual1A;

      const delay = Math.max(0, diffCalendarDays(targetPenyelesaian, actual1A) || 0);
      const maxRev =
        draft.reportDocuments.length > 0
          ? Math.max(...draft.reportDocuments.map((d) => d.revisions))
          : 0;

      const pic = draft.pic || detectedPicKey || 'TBD';
      const picKeys = Array.from(
        new Set([...extractPICs(pic), ...(detectedPicKey ? [detectedPicKey] : [])])
      );

      const metaMatch = matchSynergyMetaEntry(
        synergyMetaEntries,
        usedMetaIds,
        draft.name,
        ippMonth
      );

      const proj: Project = normalizeProject({
        id:
          metaMatch?.projectId ||
          `ipp-${detectedYear}-${resolvedSection.toLowerCase()}-${(detectedPicKey || 'pic').toLowerCase()}-${mm}-${seq}`,
        kodeProject:
          metaMatch?.kodeProject ||
          `${resolvedSection}${detectedYear.slice(-2)}-IPP-${mm}-${seq}`,
        namaProject: draft.name,
        section: resolvedSection,
        kategori: 'Medium',
        requestBy: 'R&D / IPP',
        pic: picKeys.join(', '),
        picKeys,
        targetPenyelesaian,
        initialTargetDate: targetPenyelesaian,
        year: detectedYear,
        ippMonth,
        ...(draft.speedStdDays !== null ? { ippSpeedStdDays: draft.speedStdDays } : {}),
        ...(draft.speedActualDays !== null ? { ippSpeedActualDays: draft.speedActualDays } : {}),
        ...(Object.keys(complianceStageIndices).length > 0
          ? { ippComplianceStageIndices: complianceStageIndices }
          : {}),
        ...(compliancePt2Index !== undefined ? { ippCompliancePt2Index: compliancePt2Index } : {}),
        progress: 100,
        status: 'Completed',
        delayDays: delay,
        notes: `Imported from IPP ${detectedYear}`,
        steps,
        targetDates,
        initialTargetDates,
        actualDates,
        skippedSteps,
        ...(pt2TargetDate ? { pt2TargetDate } : {}),
        ...(extendHistory.length > 0 ? { extendHistory } : {}),
        benefitResult: draft.benefitResult,
        sensoricResult: draft.sensoricResult,
        documentRevisions: maxRev,
        ...(draft.reportDocuments.length > 0 ? { reportDocuments: draft.reportDocuments } : {}),
        updatedAt: nowIso,
      });

      projects.push(proj);
    });
  }

  // ============================================================================
  // 7. Generate Transparent Import Advisories
  // ============================================================================
  if ((months['Oct']?.docScore || 0) === 0 && (months['Nov']?.docScore || 0) === 0) {
    warnings.push({
      severity: 'info',
      code: 'DOC_Q4_EMPTY',
      message: 'Documentation & Filing Q4 (Okt–Des) kosong di file IPP — skor Okt–Des mengikuti file (0 poin).',
    });
  }

  const decProjectsCount = (draftsByMonth.get(12) || []).length;
  const decHasSupport =
    (months['Dec']?.kaizenEntries.length || 0) > 0 ||
    (months['Dec']?.slaEntries.length || 0) > 0;
  if (decProjectsCount === 0 && decHasSupport) {
    warnings.push({
      severity: 'info',
      code: 'DEC_PARTIAL',
      message: `Desember bersifat parsial (0 proyek selesai, ${months['Dec'].kaizenEntries.length} Kaizen, ${months['Dec'].slaEntries.length} SLA) — hanya indikator terisi yang dihitung.`,
    });
  }

  if (!scorecardBehaviorPopulated) {
    warnings.push({
      severity: 'info',
      code: 'BEHAVIOR_EMPTY',
      message: 'Behavior Review (20%) kosong pada file IPP final (skor maksimum Goals 80,0).',
    });
  }

  const sheetsRead: string[] = [];
  if (scorecardSheet) sheetsRead.push(scorecardSheet.name);
  if (qualitySheet) sheetsRead.push(qualitySheet.name);
  if (productivitySheet) sheetsRead.push(productivitySheet.name);
  if (systemSheet) sheetsRead.push(systemSheet.name);
  if (costTrialSheet) sheetsRead.push(costTrialSheet.name);

  return {
    metadata: {
      detectedName,
      detectedPosition,
      detectedNik,
      detectedPicKey,
      detectedYear,
      scorecardSheetName: scorecardSheet?.name || '',
      sheetsRead,
      ignoredHiddenSheets,
      ignoredHiddenColumns,
    },
    projects,
    months,
    scorecardTotals,
    scorecardBehaviorPopulated,
    productivityCountsFrom2A,
    costTrialTotalsFromSummary,
    costTrialTotalParsed,
    kaizenTotal,
    slaTotal,
    populatedDocQuarters,
    warnings,
  };
}

export { COMPLIANCE_STAGE_INDICES };
