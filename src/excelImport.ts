import ExcelJS from 'exceljs';
import { loadExcelWorkbookSafe } from './utils/safeExcelLoad';
import {
  Complexity,
  EmployeeSupportData,
  ImportedSlaEntry,
  Project,
  ProjectExtendRecord,
  ProjectSheetGroup,
  SLA_STEPS,
  Status,
  WorkSection,
} from './types';
import {
  MONTHS,
  applyExcelImport,
  ExcelImportMode,
  extractPICs,
  extractYearFromDate,
  getSupportMonthKey,
  isValidISODate,
  normalizeProject,
  resolveProjectStatusForActiveDelay,
} from './utils';
import { buildTimelineWorkbook } from './exportUtils';
import { getSectionExcelMetadata } from './excelSpec';
import { generateUniqueProjectId } from './utils/draftSyncGuard';

export { applyExcelImport };
export type { ExcelImportMode };

export interface ExcelImportOptions {
  targetSection: WorkSection;
  defaultYear: string;
  /** Rewrite prefix like IMP26- -> MTPP26- (or targetSection + 2-digit year) */
  normalizeCodePrefix: boolean;
  /** Treat rows whose progress notes mention "hold on" as Hold/Cancel */
  treatHoldNotesAsHold: boolean;
  /** Fill actualDates for completed stages without cell comment using stage target date */
  fillCompletedActualDates: boolean;
  /** Auto-fix obvious previous-year typos (e.g. 2025 when S1 & Target are in 2026) */
  fixObviousYearTypos: boolean;
}

export interface FixedDateTypo {
  kodeProject: string;
  stageLabel: string;
  from: string;
  to: string;
}

export interface InFileDuplicateCode {
  kodeProject: string;
  droppedName: string;
  keptName: string;
}

export interface SkippedImportRow {
  sheet: string;
  row: number;
  reason: string;
}

export interface ExcelImportSummary {
  total: number;
  mainCount: number;
  additionalCount: number;
  panelMiCount: number;
  completedCount: number;
  onGoingCount: number;
  holdCount: number;
  overdueCount: number;
  extendRowCount: number;
  commentCount: number;
  slaCount: number;
}

export interface ExcelImportResult {
  ok: true;
  detectedFormat: 'timeline_sla' | 'flat_table';
  sheetNames: string[];
  ignoredSheets: string[];
  detectedStageCount: number;
  detectedColumns: string[];
  skippedRows: SkippedImportRow[];
  projects: Project[];
  slaEntries: ImportedSlaEntry[];
  summary: ExcelImportSummary;
  fixedTypos: FixedDateTypo[];
  inFileDuplicateCodes: InFileDuplicateCode[];
  warnings: string[];
}

export interface ExcelImportError {
  ok: false;
  error: string;
}

interface StageColRef {
  col: number;
  idx: number;
  label: string;
  isPt2?: boolean;
}

interface DetectedColumnMap {
  headerRowNum: number;
  subHeaderRowNum: number;
  startRow: number;
  kategoriCol: number;
  noCol: number;
  kodeCol: number;
  namaCol: number;
  requestByCol: number;
  picCol: number;
  statusCol: number;
  targetHCol: number;
  targetInitialCol: number;
  targetRevisedCol: number;
  delayCol: number;
  totalProsesCol: number;
  actualProsesCol: number;
  progressPctCol: number;
  actualCloseCol: number;
  notesCol: number;
  stageCols: StageColRef[];
  columnLabels: string[];
}

const MONTHS_ID_EN: Record<string, string> = {
  jan: '01',
  januari: '01',
  january: '01',
  feb: '02',
  peb: '02',
  februari: '02',
  pebruari: '02',
  february: '02',
  mar: '03',
  maret: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  mei: '05',
  jun: '06',
  juni: '06',
  june: '06',
  jul: '07',
  juli: '07',
  july: '07',
  aug: '08',
  agu: '08',
  agust: '08',
  agustus: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  okt: '10',
  oktober: '10',
  october: '10',
  nov: '11',
  nop: '11',
  november: '11',
  nopember: '11',
  dec: '12',
  des: '12',
  desember: '12',
  december: '12',
};

const CLASSIC_STAGE_COL_MAPPING: StageColRef[] = [
  { col: 9, idx: 0, label: 'S1' },
  { col: 10, idx: 1, label: 'S2' },
  { col: 11, idx: 2, label: 'S3' },
  { col: 12, idx: 3, label: 'S4' },
  { col: 13, idx: 4, label: 'S5' },
  { col: 14, idx: 5, label: 'S6a' },
  { col: 15, idx: 5, label: 'S6b', isPt2: true },
  { col: 16, idx: 6, label: 'S7' },
  { col: 17, idx: 7, label: 'S8' },
  { col: 18, idx: 8, label: 'S9' },
  { col: 19, idx: 9, label: 'S10' },
  { col: 20, idx: 10, label: 'S11' },
  { col: 21, idx: 11, label: 'S12' },
  { col: 22, idx: 12, label: 'S13' },
  { col: 23, idx: 13, label: 'S14' },
];

const IGNORED_SHEET_PATTERNS = [
  /^REKAP\b/i,
  /^SUMMARY\b/i,
  /^RINGKASAN\b/i,
  /^DASHBOARD\b/i,
  /^KPI\b/i,
  /^PIVOT\b/i,
  /^GRAFIK\b/i,
  /^CHART\b/i,
  /^LEGEND\b/i,
  /^PETUNJUK\b/i,
  /^PANDUAN\b/i,
  /^GUIDE\b/i,
  /^MASTER\b/i,
  /^REFERENSI\b/i,
];

const SECTION_DEFAULT_PICS: Record<WorkSection, [string, string]> = {
  NPL: ['JAFAR', 'ESA'],
  RTL: ['GERRY', 'RIFKY'],
  IMP: ['AIDA', 'RUBI'],
  MTPP: ['YUDI', 'NAUFAL'],
  LAB: ['MUTIA', 'NANDA'],
  ADM: ['RADIT', 'RADIT'],
};

const SIMPLE_STAGE_HEADERS: string[] = [
  'S1 - Brief PRF',
  'S2 - Review PRF',
  'S3 - Pemenuhan Bahan',
  'S4 - Trial Lab',
  'S5 - Benchtop Produksi',
  'S6 - Production Trial',
  'S7 - Evaluasi Produk',
  'S8 - Benchtop Store',
  'S9 - Komposisi',
  'S10 - LHP',
  'S11 - Kode Barang',
  'S12 - Rancangan Mutu',
  'S13 - Serah Terima',
  'S14 - Sosialisasi',
];

function isExcelErrorValue(val: unknown): boolean {
  if (!val || typeof val !== 'object') return false;
  return 'error' in val;
}

function cellRawValue(cell: ExcelJS.Cell): unknown {
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v instanceof Date) return v;
    if (isExcelErrorValue(v)) return '';
    if ('result' in v) {
      const res = (v as ExcelJS.CellFormulaValue).result;
      if (res === undefined || res === null || isExcelErrorValue(res)) return '';
      return res;
    }
    if ('sharedFormula' in v || 'formula' in v) {
      // Formula without cached result
      return '';
    }
    if ('richText' in v && Array.isArray((v as ExcelJS.CellRichTextValue).richText)) {
      return (v as ExcelJS.CellRichTextValue).richText.map((rt) => rt.text).join('');
    }
    if ('text' in v && typeof (v as ExcelJS.CellHyperlinkValue).text === 'string') {
      return (v as ExcelJS.CellHyperlinkValue).text;
    }
    return '';
  }
  return v;
}

function cellText(cell: ExcelJS.Cell): string {
  const raw = cellRawValue(cell);
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) return formatDateUTC(raw);
  return String(raw).trim();
}

function formatDateUTC(d: Date): string {
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function expandTwoDigitYear(yr: string): string {
  if (yr.length === 4) return yr;
  const num = parseInt(yr, 10);
  if (Number.isNaN(num)) return yr;
  return num >= 70 ? `19${yr.padStart(2, '0')}` : `20${yr.padStart(2, '0')}`;
}

/**
 * Safely corrects an obvious 1-year typo on a stage S2–S14 date relative to the project's S1 date
 * (instead of blindly jumping to `defaultYear`), preventing false multi-year jumps on carry-over projects.
 */
export function resolveSafeYearTypoFix(dt: string, s1Date: string): string | null {
  if (!isValidISODate(dt as unknown) || !isValidISODate(s1Date as unknown)) return null;
  if (dt >= s1Date) return null;

  const s1Year = parseInt(s1Date.slice(0, 4), 10);
  const s1Month = parseInt(s1Date.slice(5, 7), 10);
  const dtYear = parseInt(dt.slice(0, 4), 10);
  const dtMonth = parseInt(dt.slice(5, 7), 10);
  if (
    Number.isNaN(s1Year) ||
    Number.isNaN(s1Month) ||
    Number.isNaN(dtYear) ||
    Number.isNaN(dtMonth)
  ) {
    return null;
  }

  // Case 1: Stage date accidentally typed with previous year (s1Year - 1), e.g. S1 = 2026-03-01, S4 = 2025-04-15 -> 2026-04-15
  if (dtYear === s1Year - 1) {
    const bumped = `${s1Year}-${dt.slice(5)}`;
    if (bumped >= s1Date && isValidISODate(bumped as unknown)) {
      return bumped;
    }
    return null;
  }

  // Case 2: Late-year S1 (Sep–Dec) carrying over into early next year (Jan–Apr), where user forgot to roll the year
  // e.g. S1 = 2026-11-10, S6 = 2026-02-15 -> 2027-02-15. Never bumps minor out-of-order dates in the same quarter.
  if (dtYear === s1Year && s1Month >= 9 && dtMonth <= 4) {
    const bumped = `${s1Year + 1}-${dt.slice(5)}`;
    if (bumped >= s1Date && isValidISODate(bumped as unknown)) {
      return bumped;
    }
  }

  return null;
}

export function parseFlexibleDate(
  raw: unknown,
  defaultYear?: string,
  referenceAfterDate?: string
): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (isExcelErrorValue(raw)) return '';
  if (raw instanceof Date) {
    return formatDateUTC(raw);
  }
  if (typeof raw === 'number' && raw > 25000 && raw < 70000) {
    // Excel serial date (epoch 1899-12-30)
    const ms = Math.round((raw - 25569) * 86400 * 1000);
    return formatDateUTC(new Date(ms));
  }
  if (typeof raw === 'object') return '';

  const str = String(raw).trim();
  if (!str || str === '-' || str === '—') return '';

  // ISO YYYY-MM-DD or YYYY/M/D or YYYY.M.D (with optional time suffix)
  if (isValidISODate(str as unknown)) return str.slice(0, 10);
  const ymd = str.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:[T\s].*)?$/);
  if (ymd) {
    const candidate = `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
    if (isValidISODate(candidate as unknown)) return candidate;
  }

  // Strip optional leading "actual :" / "tgl :" / "tanggal :" prefix for short date strings
  const stripped = str.replace(/^(?:actual|aktual|tgl|tanggal|target)\s*:?\s*/i, '').trim();

  // Numeric DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (with smart MM/DD/YYYY fallback if middle > 12)
  const dmy = stripped.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (dmy) {
    const p1 = parseInt(dmy[1], 10);
    const p2 = parseInt(dmy[2], 10);
    const yr = expandTwoDigitYear(dmy[3]);
    let day = p1;
    let mon = p2;
    if (p2 > 12 && p1 <= 12) {
      mon = p1;
      day = p2;
    }
    const candidate = `${yr}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (isValidISODate(candidate as unknown)) return candidate;
  }

  // Day Month Year with spaces, hyphens, slashes, dots, or commas:
  // "8 Jun 26", "15-Jan-26", "08-Agu-2026", "15.01.2026", "15 Jan, 2026", "actual : 13 Agustus 2026", "21 Apr  26"
  // Anchored so long multi-entry strings (e.g. shelf-life schedules in S7) are NOT misparsed as a single date.
  const dMonY = stripped.match(/^(\d{1,2})[\s/.-]+([A-Za-z]+)[\s/.,-]+(\d{2,4})$/);
  if (dMonY) {
    const day = dMonY[1].padStart(2, '0');
    const mon = MONTHS_ID_EN[dMonY[2].toLowerCase()];
    if (mon) {
      const yr = expandTwoDigitYear(dMonY[3]);
      const candidate = `${yr}-${mon}-${day}`;
      if (isValidISODate(candidate as unknown)) return candidate;
    }
  }

  // Month Day, Year: "Jan 15, 2026", "Jun 8 26"
  const monDY = stripped.match(/^([A-Za-z]+)[\s/.-]+(\d{1,2})[\s,/-]+(\d{2,4})$/);
  if (monDY) {
    const mon = MONTHS_ID_EN[monDY[1].toLowerCase()];
    if (mon) {
      const day = monDY[2].padStart(2, '0');
      const yr = expandTwoDigitYear(monDY[3]);
      const candidate = `${yr}-${mon}-${day}`;
      if (isValidISODate(candidate as unknown)) return candidate;
    }
  }

  // Day Month without year (e.g. "15-Jan", "8 Jun") ONLY when defaultYear or referenceAfterDate is valid
  const baseYear =
    referenceAfterDate && isValidISODate(referenceAfterDate as unknown)
      ? referenceAfterDate.slice(0, 4)
      : defaultYear && /^\d{4}$/.test(defaultYear)
      ? defaultYear
      : '';
  if (baseYear) {
    const dMon = stripped.match(/^(\d{1,2})[\s/.-]+([A-Za-z]+)$/);
    if (dMon) {
      const mon = MONTHS_ID_EN[dMon[2].toLowerCase()];
      if (mon) {
        const day = dMon[1].padStart(2, '0');
        let yrNum = parseInt(baseYear, 10);
        let candidate = `${yrNum}-${mon}-${day}`;
        if (
          referenceAfterDate &&
          isValidISODate(referenceAfterDate as unknown) &&
          candidate < referenceAfterDate
        ) {
          const refMonth = parseInt(referenceAfterDate.slice(5, 7), 10);
          const monNum = parseInt(mon, 10);
          if (refMonth >= 9 && monNum <= 4) {
            yrNum += 1;
            candidate = `${yrNum}-${mon}-${day}`;
          }
        }
        if (isValidISODate(candidate as unknown)) return candidate;
      }
    }
  }

  return '';
}

function readCellNote(cell: ExcelJS.Cell): string {
  const note = cell.note;
  if (!note) return '';
  if (typeof note === 'string') return note.trim();
  if (typeof note === 'object' && Array.isArray(note.texts)) {
    return note.texts
      .map((t) => t.text || '')
      .join('')
      .trim();
  }
  return '';
}

/**
 * Strips leading Excel comment author header (e.g. "melia.ningtyas:\n")
 * without stripping legitimate content prefixes like "actual : 8 Jun 26".
 */
export function stripCommentAuthor(note: string): string {
  const trimmed = note.trim();
  if (!trimmed) return '';
  const stripped = trimmed.replace(/^(?!actual\b)[^\n:]+:\s*\r?\n/i, '').trim();
  return stripped || trimmed;
}

export function parseStatusText(raw: string): Status | null {
  const norm = raw.trim().toLowerCase();
  if (!norm || norm === '-' || norm === '—') return null;
  if (
    norm === 'ok' ||
    norm.includes('comp') ||
    norm.includes('closed') ||
    norm === 'close' ||
    norm.includes('selesai') ||
    norm.includes('done') ||
    norm.includes('finish') ||
    norm.includes('release')
  ) {
    return 'Completed';
  }
  if (
    norm.includes('hold') ||
    norm.includes('cancel') ||
    norm.includes('batal') ||
    norm.includes('tunda') ||
    norm.includes('drop') ||
    norm.includes('pending') ||
    norm.includes('freeze') ||
    norm === 'stop'
  ) {
    return 'Hold/Cancel';
  }
  if (
    norm.includes('overdue') ||
    norm.includes('terlambat') ||
    norm.includes('late') ||
    norm.includes('delay') ||
    norm.includes('molor')
  ) {
    return 'Overdue';
  }
  if (
    norm.includes('on-going') ||
    norm.includes('ongoing') ||
    norm.includes('on going') ||
    norm.includes('progress') ||
    norm.includes('berjalan') ||
    norm.includes('aktif') ||
    norm.includes('active') ||
    norm.includes('open') ||
    norm.includes('proses')
  ) {
    return 'On-Going';
  }
  return null;
}

function detectStatusFromFill(cell: ExcelJS.Cell): Status {
  const fill = cell.fill;
  if (!fill || fill.type !== 'pattern' || fill.pattern === 'none') {
    return 'On-Going';
  }
  const fg = (fill as ExcelJS.FillPattern).fgColor;
  if (!fg) return 'On-Going';

  if (fg.argb) {
    const hex = fg.argb.toUpperCase();
    const rgb = hex.length === 8 ? hex.slice(2) : hex;
    if (rgb === 'FFFFFF' || rgb === '000000') return 'On-Going';

    const r = parseInt(rgb.slice(0, 2), 16);
    const g = parseInt(rgb.slice(2, 4), 16);
    const b = parseInt(rgb.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      // Bright & standard Excel greens (#21EC12, #00FF00, #92D050, #00B050, #70AD47, #A9D08E, #C6EFCE, #E2EFDA, #D9EAD3)
      if (g >= 140 && g >= r + 10 && g >= b + 12 && g - Math.min(r, b) >= 18) {
        return 'Completed';
      }
      // Gray tones (#D9D9D9, #7F7F7F, #BFBFBF, #A6A6A6, #808080, #CCCCCC, #D0CECE) -> Hold/Cancel
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      if (spread <= 20 && r >= 80 && r <= 230) {
        return 'Hold/Cancel';
      }
    }
  }

  const themeColor = fg as { theme?: number; tint?: number };
  if (typeof themeColor.theme === 'number') {
    // Office Theme Accent 6 (Green) = theme 9
    if (themeColor.theme === 9) {
      return 'Completed';
    }
    // Excel theme white + negative tint (e.g. theme 0 with tint -0.15 or -0.5 -> gray Hold/Cancel)
    if (themeColor.theme === 0 && typeof themeColor.tint === 'number' && themeColor.tint <= -0.1) {
      return 'Hold/Cancel';
    }
    // Excel theme black + positive tint (gray Hold/Cancel)
    if (
      themeColor.theme === 1 &&
      typeof themeColor.tint === 'number' &&
      themeColor.tint >= 0.25 &&
      themeColor.tint <= 0.88
    ) {
      return 'Hold/Cancel';
    }
  }

  return 'On-Going';
}

function isStageCellMarkedCompleteByFill(cell: ExcelJS.Cell): boolean {
  const fill = cell.fill;
  if (!fill || fill.type !== 'pattern' || fill.pattern === 'none') return false;
  const fg = (fill as ExcelJS.FillPattern).fgColor;
  if (!fg) return false;
  if (fg.argb) {
    const hex = fg.argb.toUpperCase();
    const rgb = hex.length === 8 ? hex.slice(2) : hex;
    if (rgb === 'FFFFFF' || rgb === '000000') return false;
    const r = parseInt(rgb.slice(0, 2), 16);
    const g = parseInt(rgb.slice(2, 4), 16);
    const b = parseInt(rgb.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
    // Peach / orange completion highlight (#FBE5D6, #FCE4D6, #F4B084, #F8CBAD)
    if (r >= 220 && g >= 160 && g < r && b < g && r - b >= 20) return true;
    // Green completion highlight
    if (g >= 140 && g >= r + 10 && g >= b + 12 && g - Math.min(r, b) >= 18) return true;
  }
  const themeColor = fg as { theme?: number };
  if (themeColor.theme === 9 || themeColor.theme === 5) return true;
  return false;
}

function normalizeComplexity(rawText: string, cell?: ExcelJS.Cell): Complexity {
  const upper = rawText.toUpperCase().trim();
  if (
    upper.includes('HEAVY') ||
    upper.includes('BERAT') ||
    upper.includes('HIGH') ||
    upper.includes('TINGGI') ||
    upper === 'H'
  ) {
    return 'Heavy';
  }
  if (
    upper.includes('EASY') ||
    upper.includes('MUDAH') ||
    upper.includes('RINGAN') ||
    upper.includes('LOW') ||
    upper.includes('RENDAH') ||
    upper === 'E'
  ) {
    return 'Easy';
  }
  if (
    upper.includes('MED') ||
    upper.includes('SEDANG') ||
    upper.includes('MENENGAH') ||
    upper === 'M'
  ) {
    return 'Medium';
  }

  // Fallback: inspect fill color on Kategori cell
  if (cell?.fill && cell.fill.type === 'pattern') {
    const argb = ((cell.fill as ExcelJS.FillPattern).fgColor?.argb || '').toUpperCase();
    const rgb = argb.length === 8 ? argb.slice(2) : argb;
    if (rgb === 'FF0000') return 'Heavy';
    if (rgb === '002060' || rgb === '031DBD') return 'Medium';
    if (rgb === 'F24FBD' || rgb === 'F24ABD') return 'Easy';
  }
  return 'Medium';
}

function normalizeCodePrefix(
  rawCode: string,
  targetSection: WorkSection,
  defaultYear: string,
  shouldNormalize: boolean
): string {
  const clean = rawCode.replace(/\s+/g, ' ').trim();
  if (!shouldNormalize) return clean;
  const yy = defaultYear.slice(-2);
  // Rewrite leading section+year token (e.g. IMP26-MTP-01 -> MTPP26-MTP-01, including "to IMP26-PACK-10")
  return clean.replace(/\b[A-Z]{2,5}(\d{2})-/g, (_, digits) => `${targetSection}${digits || yy}-`);
}

function inferGroupKeyFromCode(
  code: string,
  sheetType: ProjectSheetGroup,
  currentGroupLabel: string,
  section: WorkSection
): string {
  if (sheetType === 'ADDITIONAL_PANEL_MI') {
    return currentGroupLabel && /PANEL/i.test(currentGroupLabel)
      ? currentGroupLabel.trim().slice(0, 80)
      : 'C. ADDITIONAL PANEL MENU INNOVATION (MI)';
  }
  const upper = code.toUpperCase();
  if (upper.includes('MTADD')) return 'MTADD';
  if (upper.includes('PACKADD')) return 'PACKADD';
  if (upper.includes('NUTFACTS')) return 'NUTFACTS';
  if (upper.includes('-PACK-') && !upper.includes('PACKADD')) return 'PACK';
  if (upper.includes('-MTP-')) return 'MTP';
  if (currentGroupLabel) {
    const labelUp = currentGroupLabel.toUpperCase();
    if (labelUp.includes('CUTLERY') || labelUp.includes('PACKAGING')) {
      return sheetType === 'MAIN' ? 'PACK' : 'PACKADD';
    }
    if (labelUp.includes('NUTRITION')) return 'NUTFACTS';
    if (section !== 'MTPP') {
      return currentGroupLabel.trim().slice(0, 60);
    }
  }
  if (section !== 'MTPP') {
    const meta = getSectionExcelMetadata(section);
    return sheetType === 'MAIN' ? meta.mainGroupLabel : meta.additionalGroupLabel;
  }
  return sheetType === 'MAIN' ? 'MTP' : 'MTADD';
}

function normalizePicList(rawPic: string): string {
  const tokens = extractPICs(rawPic.replace(/[\r\n/]+/g, ','));
  return Array.from(new Set(tokens)).join(', ');
}

function parseNumericPercent(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw > 0 && raw <= 1) return Math.round(raw * 100);
    return Math.min(100, Math.max(0, Math.round(raw)));
  }
  const str = String(raw).trim();
  if (!str) return 0;
  const hasPercent = str.includes('%');
  const num = parseFloat(str.replace('%', '').replace(',', '.').trim());
  if (!Number.isFinite(num)) return 0;
  if (!hasPercent && num > 0 && num <= 1) return Math.round(num * 100);
  return Math.min(100, Math.max(0, Math.round(num)));
}

function parseNonNegativeInt(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  const cleaned = String(raw).replace(/[^\d-]/g, '');
  const n = parseInt(cleaned, 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function cleanHeaderLabel(text: string): string {
  return text.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
}

function isKodeHeader(label: string): boolean {
  if (!label) return false;
  if (label.includes('KODE BARANG')) return false;
  return (
    label.includes('KODE PROJECT') ||
    label.includes('KODE PROYEK') ||
    label.includes('PROJECT CODE') ||
    label.includes('CODE PROJECT') ||
    label.includes('KODE PRF') ||
    label.includes('NO PRF') ||
    label.includes('NO. PRF') ||
    label.includes('ID PROJECT') ||
    label.includes('ID PROYEK') ||
    label === 'KODE' ||
    label === 'CODE'
  );
}

function isNamaHeader(label: string): boolean {
  if (!label) return false;
  return (
    label.includes('NAMA PROJECT') ||
    label.includes('NAMA PROYEK') ||
    label.includes('PROJECT NAME') ||
    label.includes('JUDUL PROJECT') ||
    label.includes('JUDUL PROYEK') ||
    label.includes('NAMA KEGIATAN') ||
    label.includes('DESKRIPSI PROJECT') ||
    label === 'PROJECT' ||
    label === 'PROYEK' ||
    label === 'NAMA'
  );
}

function matchStageHeader(
  mainText: string,
  subText: string,
  alreadyHasPt1: boolean
): { idx: number; label: string; isPt2?: boolean } | null {
  const main = cleanHeaderLabel(mainText);
  const sub = cleanHeaderLabel(subText);
  const combined = `${main} ${sub}`.trim();
  if (!combined) return null;

  // Exclude non-stage columns that happen to have numbers or similar words
  if (
    combined.includes('KODE PROJECT') ||
    combined.includes('KODE PROYEK') ||
    combined.includes('NAMA PROJECT') ||
    combined.includes('TARGET PENYELESAIAN') ||
    combined.includes('AKUMULASI') ||
    combined.includes('KEMUNDURAN') ||
    combined.includes('TOTAL PROSES') ||
    combined.includes('ACTUAL PROSES') ||
    combined.includes('STANDAR DURASI') ||
    combined.includes('PROGRESS (%)') ||
    combined === 'NO' ||
    combined === 'NO.'
  ) {
    return null;
  }

  // Explicit PT1 / PT2 (Stage 6a / 6b)
  if (/\bPT\s*2\b/i.test(combined) || /\bPRODUCTION\s+TRIAL\s*2\b/i.test(combined) || /^S\s*6\s*B\b/i.test(combined)) {
    return { idx: 5, label: 'S6b', isPt2: true };
  }
  if (/\bPT\s*1\b/i.test(combined) || /\bPRODUCTION\s+TRIAL\s*1\b/i.test(combined) || /^S\s*6\s*A\b/i.test(combined)) {
    return { idx: 5, label: 'S6a' };
  }

  // Explicit S1..S14 or Tahap 1..14 or Stage 1..14 or Step 1..14 or SLA 1..14
  const explicitS = combined.match(/^(?:S|TAHAP|STAGE|STEP|SLA)\s*0?(\d{1,2})(?:\s*([AB]))?(?:\b|[\s\-:./(])/i);
  if (explicitS) {
    const num = parseInt(explicitS[1], 10);
    const suffix = (explicitS[2] || '').toUpperCase();
    if (num >= 1 && num <= 14) {
      if (num === 6 && suffix === 'B') return { idx: 5, label: 'S6b', isPt2: true };
      if (num === 6 && suffix === 'A') return { idx: 5, label: 'S6a' };
      return { idx: num - 1, label: `S${num}` };
    }
  }

  // Numbered SLA header like "1\nBRIEF PRF...", "6" (with PT1/PT2 sub), "14\nKOORDINASI..."
  const numbered = main.match(/^0?(\d{1,2})(?:\s|$|[.\-:/)])/);
  if (numbered) {
    const num = parseInt(numbered[1], 10);
    if (num >= 1 && num <= 14) {
      if (num === 6) {
        if (alreadyHasPt1) return { idx: 5, label: 'S6b', isPt2: true };
        return { idx: 5, label: 'S6a' };
      }
      return { idx: num - 1, label: `S${num}` };
    }
  }

  // Keyword matching for unnumbered SLA stage columns
  if (combined.includes('BRIEF PRF') || combined.includes('TIMELINE PLANNING')) return { idx: 0, label: 'S1' };
  if (combined.includes('REVIEW PRF')) return { idx: 1, label: 'S2' };
  if (combined.includes('PEMENUHAN BAHAN')) return { idx: 2, label: 'S3' };
  if (combined.includes('TRIAL INTERMEDIATE') || combined.includes('VERIFIKASI TRIAL') || combined.includes('LAB SCALE') || combined.includes('TRIAL LAB')) {
    return { idx: 3, label: 'S4' };
  }
  if (combined.includes('BENCHTOP PRODUKSI')) return { idx: 4, label: 'S5' };
  if (combined.includes('PRODUCTION TRIAL')) {
    return alreadyHasPt1 ? { idx: 5, label: 'S6b', isPt2: true } : { idx: 5, label: 'S6a' };
  }
  if (combined.includes('EVALUASI PRODUK')) return { idx: 6, label: 'S7' };
  if (combined.includes('BENCHTOP STORE')) return { idx: 7, label: 'S8' };
  if (combined.includes('KOMPOSISI') || combined.includes('COST CONTROL')) return { idx: 8, label: 'S9' };
  if (combined.includes('LHP') || combined.includes('RESUME INTERNAL') || combined.includes('SURAT INFORMASI')) {
    return { idx: 9, label: 'S10' };
  }
  if (combined.includes('KODE BARANG')) return { idx: 10, label: 'S11' };
  if (combined.includes('RANCANGAN MUTU') || combined.includes('RANC MUTU')) return { idx: 11, label: 'S12' };
  if (combined.includes('SERAH TERIMA')) return { idx: 12, label: 'S13' };
  if (combined.includes('SOSIALISASI') || combined.includes('KOORDINASI DENGAN ONT') || combined.includes('KOORDINASI ONT')) {
    return { idx: 13, label: 'S14' };
  }

  return null;
}

function isLikelySubHeaderRow(
  sheet: ExcelJS.Worksheet,
  headerRowNum: number,
  kodeCol: number,
  namaCol: number,
  maxCol: number
): boolean {
  const nextRowNum = headerRowNum + 1;
  if (nextRowNum > sheet.rowCount) return false;

  const headerRow = sheet.getRow(headerRowNum);
  const nextRow = sheet.getRow(nextRowNum);

  // 1. Check if Kode or Nama cell is vertically merged across headerRowNum -> nextRowNum
  if (kodeCol > 0) {
    const kc = nextRow.getCell(kodeCol);
    if (kc.isMerged && kc.master.address === headerRow.getCell(kodeCol).address) {
      return true;
    }
  }
  if (namaCol > 0) {
    const nc = nextRow.getCell(namaCol);
    if (nc.isMerged && nc.master.address === headerRow.getCell(namaCol).address) {
      return true;
    }
  }

  // 2. Check if any cell in nextRow contains sub-header keywords while Kode & Nama cells are empty
  const nextKodeText = kodeCol > 0 ? cellText(nextRow.getCell(kodeCol)) : '';
  const nextNamaText = namaCol > 0 ? cellText(nextRow.getCell(namaCol)) : '';
  if (!nextKodeText && !nextNamaText) {
    let subHits = 0;
    for (let c = 1; c <= maxCol; c++) {
      const txt = cleanHeaderLabel(cellText(nextRow.getCell(c)));
      if (!txt) continue;
      if (
        txt === 'AWAL' ||
        txt === 'PERUBAHAN' ||
        txt === 'REVISI' ||
        txt === 'RENCANA' ||
        txt === 'ACTUAL' ||
        txt === 'AKTUAL' ||
        /\bPT\s*[12]\b/.test(txt) ||
        /^S\s*\d{1,2}\b/.test(txt) ||
        /^TAHAP\s*\d{1,2}\b/.test(txt)
      ) {
        subHits++;
      }
    }
    if (subHits >= 1) return true;
  }

  return false;
}

function detectSheetColumns(sheet: ExcelJS.Worksheet): DetectedColumnMap | null {
  const scanRows = Math.min(20, sheet.rowCount);
  const maxCol = Math.min(60, Math.max(sheet.columnCount || 0, 36));

  let headerRowNum = -1;
  let kodeCol = -1;
  let namaCol = -1;

  for (let r = 1; r <= scanRows; r++) {
    const row = sheet.getRow(r);
    let foundKode = -1;
    let foundNama = -1;
    let auxHits = 0;

    for (let c = 1; c <= maxCol; c++) {
      const label = cleanHeaderLabel(cellText(row.getCell(c)));
      if (!label) continue;
      if (foundKode < 0 && isKodeHeader(label)) {
        foundKode = c;
      } else if (foundNama < 0 && isNamaHeader(label)) {
        foundNama = c;
      } else if (
        label.includes('PIC') ||
        label.includes('TARGET') ||
        label.includes('KATEGORI') ||
        label.includes('COMPLEXITY') ||
        label.includes('REQUEST') ||
        label === 'STATUS'
      ) {
        auxHits++;
      }
    }

    if (foundKode > 0 && foundNama > 0) {
      headerRowNum = r;
      kodeCol = foundKode;
      namaCol = foundNama;
      break;
    }
    // Allow sheets that only have Nama Project + >=2 standard columns (auto-generate codes)
    if (foundNama > 0 && auxHits >= 2 && headerRowNum < 0) {
      headerRowNum = r;
      kodeCol = -1;
      namaCol = foundNama;
    }
  }

  if (headerRowNum < 0 || namaCol < 0) return null;

  const hasSubHeader = isLikelySubHeaderRow(sheet, headerRowNum, kodeCol, namaCol, maxCol);
  const subHeaderRowNum = hasSubHeader ? headerRowNum + 1 : -1;
  const startRow = hasSubHeader ? headerRowNum + 2 : headerRowNum + 1;

  const headerRow = sheet.getRow(headerRowNum);
  const subRow = subHeaderRowNum > 0 ? sheet.getRow(subHeaderRowNum) : null;

  let kategoriCol = -1;
  let noCol = -1;
  let requestByCol = -1;
  let picCol = -1;
  let statusCol = -1;
  let targetHCol = -1;
  let targetInitialCol = -1;
  let targetRevisedCol = -1;
  let delayCol = -1;
  let totalProsesCol = -1;
  let actualProsesCol = -1;
  let progressPctCol = -1;
  let actualCloseCol = -1;
  let notesCol = -1;
  const stageCols: StageColRef[] = [];

  // Track horizontally merged parent headers (e.g. X9:Y9 "Target Penyelesaian", N9:O9 "6")
  const getEffectiveMainHeader = (c: number): string => {
    const cell = headerRow.getCell(c);
    return cleanHeaderLabel(cellText(cell));
  };
  const getEffectiveSubHeader = (c: number): string => {
    if (!subRow) return '';
    const cell = subRow.getCell(c);
    if (cell.isMerged && cell.master.address === headerRow.getCell(c).address) {
      return '';
    }
    return cleanHeaderLabel(cellText(cell));
  };

  for (let c = 1; c <= maxCol; c++) {
    if (c === kodeCol || c === namaCol) continue;
    const main = getEffectiveMainHeader(c);
    const sub = getEffectiveSubHeader(c);
    const combined = `${main} ${sub}`.trim();
    if (!combined) continue;

    // 1. Metadata columns
    if (
      kategoriCol < 0 &&
      (combined.includes('KATEGORI') ||
        combined.includes('COMPLEXITY') ||
        combined.includes('KOMPLEKSITAS') ||
        combined === 'KAT' ||
        combined === 'KAT.')
    ) {
      kategoriCol = c;
      continue;
    }

    if (noCol < 0 && (main === 'NO' || main === 'NO.' || main === 'NOMOR' || main === '#')) {
      noCol = c;
      continue;
    }

    if (
      requestByCol < 0 &&
      (combined.includes('REQUEST BY') ||
        combined.includes('REQUESTER') ||
        combined.includes('DEPARTEMEN') ||
        combined.includes('DEPT') ||
        combined === 'REQUEST')
    ) {
      requestByCol = c;
      continue;
    }

    if (picCol < 0 && (combined === 'PIC' || combined.startsWith('PIC ') || combined.includes('PIC R&D') || combined.includes('PENANGGUNG JAWAB') || combined === 'OWNER')) {
      picCol = c;
      continue;
    }

    if (
      statusCol < 0 &&
      (combined === 'STATUS' || combined === 'STATUS PROJECT' || combined === 'STATUS PROYEK' || combined === 'PROJECT STATUS')
    ) {
      statusCol = c;
      continue;
    }

    // 2. Target columns (distinguish Target Penyelesaian Awal/Perubahan vs Standar durasi Awal/Perubahan!)
    if (combined.includes('STANDAR DURASI') || combined.includes('DURASI PENGUJIAN')) {
      continue;
    }

    if (
      combined.includes('TARGET') ||
      combined.includes('DUE DATE') ||
      combined.includes('DEADLINE')
    ) {
      const isInitial = sub === 'AWAL' || combined.includes('TARGET AWAL') || combined.includes('INITIAL TARGET');
      const isRevised =
        sub === 'PERUBAHAN' ||
        sub === 'REVISI' ||
        combined.includes('TARGET PERUBAHAN') ||
        combined.includes('TARGET REVISI') ||
        combined.includes('REVISED TARGET');

      if (isInitial && targetInitialCol < 0) {
        targetInitialCol = c;
        continue;
      }
      if (isRevised && targetRevisedCol < 0) {
        targetRevisedCol = c;
        continue;
      }
      if (targetHCol < 0) {
        targetHCol = c;
        continue;
      }
    }

    // 3. Summary / KPI / Progress / Notes columns
    if (delayCol < 0 && (combined.includes('KEMUNDURAN') || combined.includes('DELAY'))) {
      delayCol = c;
      continue;
    }
    if (totalProsesCol < 0 && (combined.includes('TOTAL PROSES') || combined.includes('TOTAL TAHAP') || combined.includes('TOTAL STAGE'))) {
      totalProsesCol = c;
      continue;
    }
    if (actualProsesCol < 0 && (combined.includes('ACTUAL PROSES') || combined.includes('AKTUAL PROSES') || combined.includes('ACTUAL TAHAP') || combined.includes('TAHAP SELESAI'))) {
      actualProsesCol = c;
      continue;
    }
    if (
      actualCloseCol < 0 &&
      !combined.includes('TARGET') &&
      (combined.includes('TANGGAL SELESAI') ||
        combined.includes('TGL SELESAI') ||
        combined.includes('TANGGAL CLOSED') ||
        combined.includes('TGL CLOSED') ||
        combined.includes('ACTUAL CLOSE') ||
        combined.includes('AKTUAL SELESAI') ||
        combined.includes('CLOSED DATE') ||
        combined.includes('CLOSE DATE') ||
        combined.includes('COMPLETION DATE') ||
        combined === 'SELESAI')
    ) {
      actualCloseCol = c;
      continue;
    }
    if (
      progressPctCol < 0 &&
      (combined.includes('PROGRESS (%)') ||
        combined.includes('PROGRESS %') ||
        combined.includes('% PROGRESS') ||
        combined.includes('PERSENTASE') ||
        combined === 'PROG (%)' ||
        combined === 'PROG %' ||
        (combined === 'PROGRESS' && stageCols.length === 0 && notesCol > 0))
    ) {
      progressPctCol = c;
      continue;
    }
    if (
      notesCol < 0 &&
      (combined.includes('CATATAN') ||
        combined.includes('NOTES') ||
        combined.includes('NOTE') ||
        combined.includes('KETERANGAN') ||
        combined.includes('REMARK') ||
        combined.includes('UPDATE PROGRESS') ||
        combined === 'PROGRESS')
    ) {
      // Wait: if header is literally "PROGRESS" in a flat table without any Progress (%) column,
      // check whether cells below look numeric (progress %) or narrative text (notes).
      if (combined === 'PROGRESS' && progressPctCol < 0) {
        let numericSamples = 0;
        let textSamples = 0;
        for (let sr = startRow; sr <= Math.min(startRow + 8, sheet.rowCount); sr++) {
          const v = cellRawValue(sheet.getRow(sr).getCell(c));
          if (typeof v === 'number') numericSamples++;
          else if (typeof v === 'string' && v.trim()) {
            if (/^\d+(?:\.\d+)?\s*%?$/.test(v.trim())) numericSamples++;
            else textSamples++;
          }
        }
        if (numericSamples > textSamples) {
          progressPctCol = c;
          continue;
        }
      }
      notesCol = c;
      continue;
    }

    // 4. Stage columns (S1..S14, PT1/PT2, numbered 1..14, or SLA keywords)
    const alreadyHasPt1 = stageCols.some((s) => s.idx === 5 && !s.isPt2);
    const stageMatch = matchStageHeader(main, sub, alreadyHasPt1);
    if (stageMatch) {
      // Avoid mapping duplicate stage idx unless it's PT2
      const exists = stageCols.some(
        (s) => s.idx === stageMatch.idx && Boolean(s.isPt2) === Boolean(stageMatch.isPt2)
      );
      if (!exists) {
        stageCols.push({ col: c, ...stageMatch });
      }
    }
  }

  // Fallback for exact classic Section 10 layout if headers were truncated/unlabeled
  if (stageCols.length === 0 && kodeCol === 4 && namaCol === 5 && targetHCol === 8) {
    const sampleCell = headerRow.getCell(9);
    if (cellText(sampleCell)) {
      stageCols.push(...CLASSIC_STAGE_COL_MAPPING);
    }
  }

  const columnLabels: string[] = [];
  if (kodeCol > 0) columnLabels.push('Kode');
  if (namaCol > 0) columnLabels.push('Nama');
  if (kategoriCol > 0) columnLabels.push('Kategori');
  if (requestByCol > 0) columnLabels.push('Request By');
  if (picCol > 0) columnLabels.push('PIC');
  if (targetHCol > 0 || targetInitialCol > 0 || targetRevisedCol > 0) columnLabels.push('Target');
  if (stageCols.length > 0) columnLabels.push(`${stageCols.length} Kolom Tahap SLA`);
  if (statusCol > 0) columnLabels.push('Status');
  if (delayCol > 0) columnLabels.push('Delay');
  if (totalProsesCol > 0 || actualProsesCol > 0 || progressPctCol > 0) columnLabels.push('Progress');
  if (actualCloseCol > 0) columnLabels.push('Tanggal Selesai');
  if (notesCol > 0) columnLabels.push('Catatan');

  return {
    headerRowNum,
    subHeaderRowNum,
    startRow,
    kategoriCol,
    noCol,
    kodeCol,
    namaCol,
    requestByCol,
    picCol,
    statusCol,
    targetHCol,
    targetInitialCol,
    targetRevisedCol,
    delayCol,
    totalProsesCol,
    actualProsesCol,
    progressPctCol,
    actualCloseCol,
    notesCol,
    stageCols,
    columnLabels,
  };
}

function isRecapOrFooterRow(namaText: string, kodeText: string): boolean {
  const nUp = namaText.toUpperCase().trim();
  const kUp = kodeText.toUpperCase().trim();
  if (
    nUp.startsWith('PENCAPAIAN PER') ||
    nUp === 'KATEGORI PROJECT' ||
    nUp === 'CLOSED PROJECT' ||
    nUp === 'TOTAL PROJECT' ||
    nUp === 'REKAPITULASI' ||
    nUp === 'GRAND TOTAL' ||
    nUp === 'SUBTOTAL' ||
    kUp === 'TOTAL' ||
    kUp === 'GRAND TOTAL'
  ) {
    return true;
  }
  return false;
}

function parseMappedSheet(
  sheet: ExcelJS.Worksheet,
  colMap: DetectedColumnMap,
  options: ExcelImportOptions,
  fixedTypos: FixedDateTypo[],
  warnings: string[],
  skippedRows: SkippedImportRow[]
): { projects: Project[]; extendRowCount: number; commentCount: number } {
  const sheetNameUpper = sheet.name.toUpperCase();
  const isImpSection = options.targetSection === 'IMP';
  const sheetType: ProjectSheetGroup =
    /PANEL[\s_-]*MI\b|PANEL\s+MENU\s+INNOVATION/i.test(sheetNameUpper)
      ? 'ADDITIONAL_PANEL_MI'
      : sheetNameUpper.includes('ADDITIONAL') ||
        (isImpSection && /\bADD\b/.test(sheetNameUpper))
      ? 'ADDITIONAL'
      : 'MAIN';
  const hasStages = colMap.stageCols.length > 0;
  const yy = options.defaultYear.slice(-2);

  const projects: Project[] = [];
  let extendRowCount = 0;
  let commentCount = 0;
  let autoCodeCounter = 0;
  let currentGroupLabel = '';
  let lastProject: Project | null = null;
  let lastProjectExtendCounter = 0;

  const s1StageRef = colMap.stageCols.find((s) => s.idx === 0) || colMap.stageCols[0];

  for (let r = colMap.startRow; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const katText = colMap.kategoriCol > 0 ? cellText(row.getCell(colMap.kategoriCol)) : '';
    const noText = colMap.noCol > 0 ? cellText(row.getCell(colMap.noCol)) : '';
    const rawKode = colMap.kodeCol > 0 ? cellText(row.getCell(colMap.kodeCol)) : '';
    const rawNama = colMap.namaCol > 0 ? cellText(row.getCell(colMap.namaCol)) : '';

    // Stop when reaching the Recap block at bottom of sheet
    if (isRecapOrFooterRow(rawNama, rawKode)) {
      break;
    }

    // Skip repeated header rows inside the sheet
    if (isKodeHeader(cleanHeaderLabel(rawKode)) && isNamaHeader(cleanHeaderLabel(rawNama))) {
      continue;
    }

    const hasImpContinuationSignal =
      isImpSection &&
      !rawKode &&
      !rawNama &&
      Boolean(lastProject) &&
      (colMap.stageCols.some((sc) => Boolean(parseFlexibleDate(cellRawValue(row.getCell(sc.col)), options.defaultYear))) ||
        (colMap.targetRevisedCol > 0 &&
          Boolean(parseFlexibleDate(cellRawValue(row.getCell(colMap.targetRevisedCol)), options.defaultYear))) ||
        (colMap.actualCloseCol > 0 &&
          Boolean(parseFlexibleDate(cellRawValue(row.getCell(colMap.actualCloseCol)), options.defaultYear))));

    // Empty row check (check core columns + IMP continuation signal)
    if (!katText && !noText && !rawKode && !rawNama && !hasImpContinuationSignal) {
      continue;
    }

    // Group divider row (unmerged text in Kategori only, OR horizontally merged Kategori..Nama)
    if (colMap.kategoriCol > 0 && katText) {
      const kodeCell = colMap.kodeCol > 0 ? row.getCell(colMap.kodeCol) : null;
      const katCell = row.getCell(colMap.kategoriCol);
      const isMergedGroupHeader =
        (!rawKode && !rawNama) ||
        (rawKode === katText && rawNama === katText) ||
        Boolean(kodeCell && kodeCell.isMerged && kodeCell.master.address === katCell.address);
      if (isMergedGroupHeader) {
        currentGroupLabel = katText;
        continue;
      }
    }

    // Extend row check: directly beneath parent project, Nama mentions "extend" (or for IMP, blank Kode+Nama continuation row with stage/target revision)
    const normalizedCandidateCode = rawKode
      ? normalizeCodePrefix(rawKode, options.targetSection, options.defaultYear, options.normalizeCodePrefix)
      : '';

    const isExtendRow =
      hasStages &&
      Boolean(lastProject) &&
      ((rawNama.toLowerCase().includes('extend') &&
        (!rawKode || normalizedCandidateCode === lastProject!.kodeProject)) ||
        hasImpContinuationSignal);

    if (isExtendRow && lastProject) {
      extendRowCount++;
      lastProjectExtendCounter++;
      if (
        !lastProject.initialTargetDates &&
        lastProject.targetDates &&
        Object.keys(lastProject.targetDates).length > 0
      ) {
        lastProject.initialTargetDates = { ...lastProject.targetDates };
      }
      const revName = `Extend-${lastProjectExtendCounter}`;
      const extTargetDates: Record<number, string> = {};
      let extPt2: string | undefined;

      const s1Date = lastProject.targetDates?.[0] || '';
      const extHDate =
        colMap.targetHCol > 0
          ? parseFlexibleDate(cellRawValue(row.getCell(colMap.targetHCol)), options.defaultYear)
          : '';
      const cellExtX = colMap.targetInitialCol > 0 ? row.getCell(colMap.targetInitialCol) : null;
      const extXDate =
        !cellExtX || (cellExtX.isMerged && cellExtX.master.address !== cellExtX.address)
          ? ''
          : parseFlexibleDate(cellRawValue(cellExtX), options.defaultYear);
      const extYDate =
        colMap.targetRevisedCol > 0
          ? parseFlexibleDate(cellRawValue(row.getCell(colMap.targetRevisedCol)), options.defaultYear)
          : '';
      const extActualCloseDate =
        colMap.actualCloseCol > 0
          ? parseFlexibleDate(cellRawValue(row.getCell(colMap.actualCloseCol)), options.defaultYear)
          : '';
      const extDelay =
        colMap.delayCol > 0 ? parseNonNegativeInt(cellRawValue(row.getCell(colMap.delayCol))) : 0;

      // Spec Modul A.2 (MTPP): preserve parent intact on unkeyed empty-target extend row.
      // For IMP multi-extend (e.g. MP-05 R23:R26), ALWAYS merge latest stage revisions (S, T, V, W).
      const isUnkeyedEmptyTargetExtend = !isImpSection && !rawKode && !extHDate && !extXDate && !extYDate;

      for (const sc of colMap.stageCols) {
        const cell = row.getCell(sc.col);
        const dt = parseFlexibleDate(
          cellRawValue(cell),
          options.defaultYear,
          sc.idx > 0 ? s1Date : undefined
        );
        const note = readCellNote(cell);
        if (dt) {
          let finalDt = dt;
          if (options.fixObviousYearTypos && sc.idx > 0 && s1Date) {
            const bumped = resolveSafeYearTypoFix(dt, s1Date);
            if (bumped) {
              fixedTypos.push({
                kodeProject: lastProject.kodeProject,
                stageLabel: `${sc.label} (${revName})`,
                from: dt,
                to: bumped,
              });
              finalDt = bumped;
            }
          }
          if (sc.isPt2) {
            extPt2 = finalDt;
            if (!isUnkeyedEmptyTargetExtend) {
              lastProject.pt2TargetDate = finalDt;
            }
            if (!extTargetDates[5]) extTargetDates[5] = finalDt;
          } else {
            extTargetDates[sc.idx] = finalDt;
            if (!isUnkeyedEmptyTargetExtend) {
              lastProject.targetDates = { ...(lastProject.targetDates || {}), [sc.idx]: finalDt };
            }
          }
          if (!isUnkeyedEmptyTargetExtend) {
            lastProject.extendedSteps = { ...(lastProject.extendedSteps || {}), [sc.idx]: true };
            if (lastProject.skippedSteps && lastProject.skippedSteps[sc.idx]) {
              delete lastProject.skippedSteps[sc.idx];
            }
            const existingComment = lastProject.stageComments?.[sc.idx];
            const hasCommentActual = Boolean(existingComment && parseFlexibleDate(existingComment));
            if (
              !isImpSection &&
              options.fillCompletedActualDates &&
              lastProject.steps[sc.idx] &&
              !hasCommentActual
            ) {
              lastProject.actualDates = {
                ...(lastProject.actualDates as Record<number, string>),
                [sc.idx]: finalDt,
              };
            }
          }
        }
        if (note) {
          commentCount++;
          const cleanNote = stripCommentAuthor(note);
          const existingNote = lastProject.stageComments?.[sc.idx];
          if (!existingNote) {
            lastProject.stageComments = {
              ...(lastProject.stageComments || {}),
              [sc.idx]: cleanNote,
            };
          } else if (existingNote !== cleanNote && !existingNote.includes(cleanNote)) {
            lastProject.stageComments = {
              ...(lastProject.stageComments || {}),
              [sc.idx]: `${existingNote} | ${cleanNote}`,
            };
          }
          if (!isUnkeyedEmptyTargetExtend) {
            const parsedAct = parseFlexibleDate(cleanNote, options.defaultYear);
            if (parsedAct) {
              lastProject.actualDates = {
                ...(lastProject.actualDates as Record<number, string>),
                [sc.idx]: parsedAct,
              };
            }
          }
        }
      }

      const extendRecord: ProjectExtendRecord = {
        rev: revName,
        ...(extHDate ? { targetDate: extHDate } : {}),
        ...(Object.keys(extTargetDates).length > 0 ? { targetDates: extTargetDates } : {}),
        ...(extPt2 ? { pt2TargetDate: extPt2 } : {}),
        ...(extXDate ? { initialTarget: extXDate } : {}),
        ...(extYDate ? { revisedTarget: extYDate } : {}),
        delayDays: extDelay,
      };
      lastProject.extendHistory = [...(lastProject.extendHistory || []), extendRecord];

      if (!isUnkeyedEmptyTargetExtend) {
        const newestTarget = extYDate || extHDate;
        if (newestTarget) {
          if (
            !lastProject.initialTargetDate &&
            lastProject.targetPenyelesaian &&
            lastProject.targetPenyelesaian !== newestTarget
          ) {
            lastProject.initialTargetDate = lastProject.targetPenyelesaian;
          }
          lastProject.targetPenyelesaian = newestTarget;
        }
        if (isImpSection && extActualCloseDate) {
          lastProject.actualCloseDate = extActualCloseDate;
        }
        if (extDelay > lastProject.delayDays) {
          lastProject.delayDays = extDelay;
        }
        lastProject.status = resolveProjectStatusForActiveDelay(
          lastProject.status,
          lastProject.delayDays
        );
      }
      continue;
    }

    // Must have Nama Project to be a valid project row
    if (!rawNama) {
      if (rawKode) {
        skippedRows.push({
          sheet: sheet.name,
          row: r,
          reason: `Baris berkode "${rawKode}" tidak memiliki Nama Project.`,
        });
      }
      continue;
    }

    // Read PIC / Request / Target early so we can validate rows without Kode Project
    const requestBy =
      colMap.requestByCol > 0 ? cellText(row.getCell(colMap.requestByCol)) || 'INTERNAL' : 'INTERNAL';
    const pic =
      colMap.picCol > 0 ? normalizePicList(cellText(row.getCell(colMap.picCol))).slice(0, 300) : '';
    const rawH = colMap.targetHCol > 0 ? cellRawValue(row.getCell(colMap.targetHCol)) : '';
    const targetHDate = parseFlexibleDate(rawH, options.defaultYear);
    const targetNote = !targetHDate && typeof rawH === 'string' ? rawH.trim() : '';
    const targetXDate =
      (colMap.targetInitialCol > 0
        ? parseFlexibleDate(cellRawValue(row.getCell(colMap.targetInitialCol)), options.defaultYear)
        : '') || targetHDate;
    const targetYDate =
      (colMap.targetRevisedCol > 0
        ? parseFlexibleDate(cellRawValue(row.getCell(colMap.targetRevisedCol)), options.defaultYear)
        : '') || targetXDate;

    // Extract S1..S14 dates, PT2, text cells, and Excel comments
    const targetDates: Record<number, string> = {};
    const stageComments: Record<number, string> = {};
    const commentActualDates: Record<number, string> = {};
    const activeStageSet = new Set<number>();
    const fillCompletedStages = new Set<number>();
    let pt2TargetDate: string | undefined;

    const s1Raw = s1StageRef
      ? parseFlexibleDate(cellRawValue(row.getCell(s1StageRef.col)), options.defaultYear)
      : '';

    let kodeProject = rawKode
      ? normalizeCodePrefix(
          rawKode,
          options.targetSection,
          options.defaultYear,
          options.normalizeCodePrefix
        ).slice(0, 120)
      : '';

    // Inspect stages first so we know whether a codeless row is a real project or a stray note/title
    for (const sc of colMap.stageCols) {
      const cell = row.getCell(sc.col);
      const raw = cellRawValue(cell);
      const dt = parseFlexibleDate(raw, options.defaultYear, sc.idx > 0 ? s1Raw : undefined);
      const note = readCellNote(cell);

      if (dt) {
        let finalDt = dt;
        if (options.fixObviousYearTypos && sc.idx > 0 && s1Raw) {
          const bumped = resolveSafeYearTypoFix(dt, s1Raw);
          if (bumped) {
            fixedTypos.push({
              kodeProject: kodeProject || `ROW-${r}`,
              stageLabel: sc.label,
              from: dt,
              to: bumped,
            });
            finalDt = bumped;
          }
        }
        activeStageSet.add(sc.idx);
        if (sc.isPt2) {
          pt2TargetDate = finalDt;
          if (!targetDates[5]) targetDates[5] = finalDt;
        } else {
          targetDates[sc.idx] = finalDt;
        }
        if (isStageCellMarkedCompleteByFill(cell)) {
          fillCompletedStages.add(sc.idx);
        }
      } else if (typeof raw === 'string' && raw.trim().length > 0 && raw.trim() !== '-') {
        activeStageSet.add(sc.idx);
        stageComments[sc.idx] = raw.trim();
        commentCount++;
      }

      if (note) {
        commentCount++;
        const cleanNote = stripCommentAuthor(note);
        stageComments[sc.idx] = stageComments[sc.idx]
          ? `${stageComments[sc.idx]} | ${cleanNote}`
          : cleanNote;
        const parsedAct = parseFlexibleDate(cleanNote, options.defaultYear);
        if (parsedAct) {
          commentActualDates[sc.idx] = parsedAct;
        }
      }
    }

    // If Kode Project is missing, auto-generate ONLY if the row has real project data
    if (!kodeProject) {
      const hasProjectSignal =
        Boolean(pic) ||
        Boolean(targetYDate) ||
        activeStageSet.size > 0 ||
        Boolean(colMap.statusCol > 0 && cellText(row.getCell(colMap.statusCol)));

      if (!hasProjectSignal) {
        // Likely a sub-header/group label placed in the Nama column
        if (rawNama.length <= 80 && !rawNama.includes('\n')) {
          currentGroupLabel = rawNama;
        } else {
          skippedRows.push({
            sheet: sheet.name,
            row: r,
            reason: `Baris "${rawNama.slice(0, 40)}" tidak memiliki Kode Project maupun data jadwal/PIC.`,
          });
        }
        continue;
      }

      autoCodeCounter++;
      kodeProject = `${options.targetSection}${yy}-AUTO-${String(autoCodeCounter).padStart(2, '0')}`;
      warnings.push(
        `Baris ${r} (${sheet.name}): Kode Project kosong untuk "${rawNama.slice(0, 45)}", kode dibuat otomatis ${kodeProject}.`
      );
      // Update any typo records recorded with temporary ROW-r label
      fixedTypos.forEach((ft) => {
        if (ft.kodeProject === `ROW-${r}`) ft.kodeProject = kodeProject;
      });
    }

    let namaProject = rawNama
      .split(/\r?\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .join(' — ');
    if (namaProject.length > 500) {
      namaProject = namaProject.slice(0, 500);
      warnings.push(`Nama project "${kodeProject}" dipotong ke 500 karakter agar sesuai batas sistem.`);
    }

    const kategori =
      colMap.kategoriCol > 0
        ? normalizeComplexity(katText, row.getCell(colMap.kategoriCol))
        : 'Medium';

    const cellNotes = colMap.notesCol > 0 ? row.getCell(colMap.notesCol) : null;
    const notes =
      !cellNotes || (cellNotes.isMerged && cellNotes.master.address !== cellNotes.address)
        ? ''
        : cellText(cellNotes);

    const rawProgressColText =
      colMap.progressPctCol > 0 ? cellText(row.getCell(colMap.progressPctCol)) : '';
    const rawActualCloseText =
      colMap.actualCloseCol > 0 ? cellText(row.getCell(colMap.actualCloseCol)) : '';
    const rawStatusColText =
      colMap.statusCol > 0 ? cellText(row.getCell(colMap.statusCol)) : '';

    // IMP P0 Rule: strictly ignore DUPLICATE rows (in Status, Progress/AF, or Tanggal Selesai/AG)
    if (
      isImpSection &&
      (/\bduplicate\b|\bduplikat\b/i.test(rawStatusColText) ||
        /\bduplicate\b|\bduplikat\b/i.test(rawProgressColText) ||
        /\bduplicate\b|\bduplikat\b/i.test(rawActualCloseText))
    ) {
      skippedRows.push({
        sheet: sheet.name,
        row: r,
        reason: `Baris "${kodeProject || rawNama.slice(0, 40)}" berstatus DUPLICATE dilewati (khusus IMP).`,
      });
      continue;
    }

    const inlineClosedMatch = notes.match(/\[Closed:\s*([^\]]+)\]/i);
    const actualCloseDate =
      (colMap.actualCloseCol > 0
        ? parseFlexibleDate(cellRawValue(row.getCell(colMap.actualCloseCol)), options.defaultYear)
        : '') ||
      (inlineClosedMatch ? parseFlexibleDate(inlineClosedMatch[1], options.defaultYear) : '');

    const inlineStatusMatch = notes.match(/\[Status:\s*([^\]]+)\]/i);
    const inlineStatus = inlineStatusMatch ? parseStatusText(inlineStatusMatch[1]) : null;

    // Status resolution: 1) explicit Status text column, 2) IMP AF/AG/inline status keyword, 3) cell fill color, 4) Hold notes
    let status: Status = 'On-Going';
    const explicitStatus =
      (rawStatusColText ? parseStatusText(rawStatusColText) : null) ||
      (isImpSection && rawProgressColText ? parseStatusText(rawProgressColText) : null) ||
      (isImpSection && rawActualCloseText && !actualCloseDate ? parseStatusText(rawActualCloseText) : null) ||
      inlineStatus;
    if (explicitStatus) {
      status = explicitStatus;
    } else {
      if (colMap.kodeCol > 0) {
        status = detectStatusFromFill(row.getCell(colMap.kodeCol));
      }
      if (status === 'On-Going') {
        const altNama = detectStatusFromFill(row.getCell(colMap.namaCol));
        if (altNama !== 'On-Going') status = altNama;
      }
      if (status === 'On-Going' && colMap.statusCol > 0) {
        const altStatusCell = detectStatusFromFill(row.getCell(colMap.statusCol));
        if (altStatusCell !== 'On-Going') status = altStatusCell;
      }
    }

    if (
      options.treatHoldNotesAsHold &&
      status !== 'Completed' &&
      /\bhold\s*on\b|\bprojec?t\s+(?:di\s*)?(?:hold|cancel|batal|ditunda)\b/i.test(notes)
    ) {
      status = 'Hold/Cancel';
    }

    const delayDays =
      colMap.delayCol > 0 ? parseNonNegativeInt(cellRawValue(row.getCell(colMap.delayCol))) : 0;
    status = resolveProjectStatusForActiveDelay(status, delayDays);

    const totalProses =
      colMap.totalProsesCol > 0
        ? parseNonNegativeInt(cellRawValue(row.getCell(colMap.totalProsesCol)))
        : 0;
    const actualProses =
      colMap.actualProsesCol > 0
        ? parseNonNegativeInt(cellRawValue(row.getCell(colMap.actualProsesCol)))
        : 0;
    const progressPctFromCol =
      colMap.progressPctCol > 0
        ? parseNumericPercent(cellRawValue(row.getCell(colMap.progressPctCol)))
        : 0;
    const hasExplicitProgressNum =
      colMap.progressPctCol > 0 &&
      rawProgressColText !== '' &&
      (typeof cellRawValue(row.getCell(colMap.progressPctCol)) === 'number' ||
        /^\d+(?:[.,]\d+)?\s*%?$/.test(rawProgressColText));

    // For IMP: if Progress (AF) explicitly shows <100% (e.g. 20% On-Going PPR-131..133), prevent fill color from falsely marking Completed
    if (isImpSection && status !== 'Hold/Cancel' && hasExplicitProgressNum && progressPctFromCol < 100) {
      status = resolveProjectStatusForActiveDelay('On-Going', delayDays);
    }
    if (isImpSection && status !== 'Hold/Cancel' && hasExplicitProgressNum && progressPctFromCol >= 100 && actualCloseDate) {
      status = 'Completed';
    }

    // Build steps[] and skippedSteps
    const activeIndices = Array.from(activeStageSet).sort((a, b) => a - b);
    const skippedSteps: Record<number, boolean> = {};
    const steps = Array(SLA_STEPS.length).fill(false);

    if (activeIndices.length > 0) {
      for (let i = 0; i < SLA_STEPS.length; i++) {
        if (!activeStageSet.has(i)) skippedSteps[i] = true;
      }
      let doneCount = 0;
      let usedCellFillFallback = false;

      if (status === 'Completed') {
        if (totalProses > 0 && actualProses < totalProses) {
          doneCount = Math.max(
            0,
            Math.min(
              activeIndices.length,
              Math.round((actualProses / totalProses) * activeIndices.length)
            )
          );
        } else {
          doneCount = activeIndices.length;
        }
      } else if (totalProses > 0) {
        doneCount = Math.max(
          0,
          Math.min(
            activeIndices.length,
            Math.round((actualProses / totalProses) * activeIndices.length)
          )
        );
      } else if (actualProses > 0) {
        doneCount = Math.min(activeIndices.length, actualProses);
      } else if (progressPctFromCol > 0) {
        doneCount = Math.max(
          0,
          Math.min(
            activeIndices.length,
            Math.round((progressPctFromCol / 100) * activeIndices.length)
          )
        );
      } else if (fillCompletedStages.size > 0 && status !== 'Hold/Cancel') {
        usedCellFillFallback = true;
        activeIndices.forEach((idx) => {
          if (fillCompletedStages.has(idx)) steps[idx] = true;
        });
      }

      if (!usedCellFillFallback) {
        for (let k = 0; k < doneCount; k++) {
          steps[activeIndices[k]] = true;
        }
      }
    } else if (!hasStages) {
      // Pure flat table without stage columns: derive steps from Progress (%) or Completed status
      const doneSteps =
        status === 'Completed'
          ? SLA_STEPS.length
          : Math.round((progressPctFromCol / 100) * SLA_STEPS.length);
      for (let i = 0; i < doneSteps; i++) {
        steps[i] = true;
      }
    }

    // Populate actualDates (for IMP: NEVER fabricate actualDates by copying targetDates/targetYDate!)
    const shouldCopyTargetToActual = options.fillCompletedActualDates && !isImpSection;
    const actualDates: Record<number, string> = {};
    for (let i = 0; i < SLA_STEPS.length; i++) {
      if (commentActualDates[i]) {
        actualDates[i] = commentActualDates[i];
        if (!skippedSteps[i]) steps[i] = true;
      } else if (shouldCopyTargetToActual && steps[i] && !skippedSteps[i]) {
        if (targetDates[i]) actualDates[i] = targetDates[i];
        else if (targetYDate && hasStages) actualDates[i] = targetYDate;
      }
    }

    if (
      status === 'Completed' &&
      targetYDate &&
      activeIndices.length > 0 &&
      shouldCopyTargetToActual
    ) {
      const lastActive = activeIndices[activeIndices.length - 1];
      if (steps[lastActive] && !commentActualDates[lastActive]) {
        if (!actualDates[lastActive] || (delayDays > 0 && actualDates[lastActive] < targetYDate)) {
          actualDates[lastActive] = targetYDate;
        }
      }
    }

    // Derive final Target Penyelesaian if target column wasn't filled but stage dates exist
    const latestStageTarget =
      activeIndices.length > 0
        ? activeIndices
            .map((idx) => targetDates[idx])
            .filter(Boolean)
            .sort()
            .pop() || ''
        : '';
    const resolvedTargetY = targetYDate || latestStageTarget;
    const resolvedTargetX = targetXDate || resolvedTargetY;

    const doneActiveCount = activeIndices.filter((i) => steps[i]).length;
    const progress =
      status === 'Hold/Cancel'
        ? 100
        : isImpSection && hasExplicitProgressNum
        ? progressPctFromCol
        : activeIndices.length > 0
        ? Math.round((doneActiveCount / activeIndices.length) * 100)
        : status === 'Completed'
        ? 100
        : progressPctFromCol;

    if (status !== 'Hold/Cancel' && progress >= 100) {
      status = 'Completed';
    }

    const resolvedYear =
      (isImpSection && actualCloseDate ? extractYearFromDate(actualCloseDate) : '') ||
      extractYearFromDate(resolvedTargetY) ||
      options.defaultYear;
    const inferredSheetGroup: ProjectSheetGroup =
      sheetType === 'ADDITIONAL_PANEL_MI' ||
      /PANEL[-_\s/]*MI/i.test(kodeProject) ||
      /PANEL\s*(?:MENU\s*INNOVATION|MI)/i.test(currentGroupLabel)
        ? 'ADDITIONAL_PANEL_MI'
        : sheetType === 'ADDITIONAL' ||
          (!hasStages && (kodeProject.toUpperCase().includes('ADD') || /^AP\//i.test(kodeProject)))
        ? 'ADDITIONAL'
        : 'MAIN';

    const proj: Project = normalizeProject({
      id: generateUniqueProjectId(),
      kodeProject,
      namaProject,
      section: options.targetSection,
      sheetGroup: inferredSheetGroup,
      projectGroup: inferGroupKeyFromCode(
        kodeProject,
        inferredSheetGroup,
        currentGroupLabel,
        options.targetSection
      ),
      kategori,
      requestBy,
      pic: pic || 'TBD',
      targetPenyelesaian: resolvedTargetY,
      ...(resolvedTargetX && resolvedTargetX !== resolvedTargetY
        ? { initialTargetDate: resolvedTargetX }
        : {}),
      ...(actualCloseDate ? { actualCloseDate } : {}),
      ...(targetNote ? { targetNote } : {}),
      year: resolvedYear,
      progress,
      status,
      delayDays,
      notes,
      steps,
      actualDates,
      ...(Object.keys(targetDates).length > 0 ? { targetDates } : {}),
      ...(pt2TargetDate ? { pt2TargetDate } : {}),
      ...(Object.keys(skippedSteps).length > 0 ? { skippedSteps } : {}),
      ...(Object.keys(stageComments).length > 0 ? { stageComments } : {}),
    });

    projects.push(proj);
    lastProject = proj;
    lastProjectExtendCounter = 0;
  }

  if (projects.length === 0) {
    warnings.push(`Sheet "${sheet.name}" memiliki header tabel, tetapi tidak ada baris project yang terisi.`);
  }

  return { projects, extendRowCount, commentCount };
}

function isIgnoredSheetName(name: string): boolean {
  const trimmed = name.trim();
  return IGNORED_SHEET_PATTERNS.some((re) => re.test(trimmed));
}

function isDedicatedSlaSheet(sheet: ExcelJS.Worksheet): boolean {
  const nameUpper = sheet.name.trim().toUpperCase();
  return nameUpper === 'SLA' || /^SLA\b/.test(nameUpper) || /^AKTIVITAS\s+SLA\b/.test(nameUpper);
}

function normalizeSlaMonthKey(raw: string, fallbackIsoDate?: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed) {
    const monNum = MONTHS_ID_EN[trimmed] || MONTHS_ID_EN[trimmed.slice(0, 3)];
    if (monNum) {
      const idx = parseInt(monNum, 10) - 1;
      if (idx >= 0 && idx < 12) return MONTHS[idx];
    }
  }
  if (fallbackIsoDate && isValidISODate(fallbackIsoDate as unknown)) {
    const idx = parseInt(fallbackIsoDate.slice(5, 7), 10) - 1;
    if (idx >= 0 && idx < 12) return MONTHS[idx];
  }
  return '';
}

function parseSlaSheet(sheet: ExcelJS.Worksheet, defaultYear: string): ImportedSlaEntry[] {
  const scanRows = Math.min(18, sheet.rowCount);
  const maxCol = Math.min(20, Math.max(sheet.columnCount || 0, 10));

  let headerRowNum = -1;
  let bulanCol = -1;
  let tanggalCol = -1;
  let picCol = -1;
  let activityCol = -1;

  for (let r = 1; r <= scanRows; r++) {
    const row = sheet.getRow(r);
    let bCol = -1;
    let tCol = -1;
    let pCol = -1;
    let aCol = -1;
    for (let c = 1; c <= maxCol; c++) {
      const lbl = cleanHeaderLabel(cellText(row.getCell(c)));
      if (!lbl) continue;
      if (bCol < 0 && (lbl === 'BULAN' || lbl === 'MONTH')) bCol = c;
      else if (tCol < 0 && (lbl === 'TANGGAL' || lbl === 'TGL' || lbl === 'DATE')) tCol = c;
      else if (pCol < 0 && (lbl === 'PIC' || lbl.startsWith('PIC '))) pCol = c;
      else if (
        aCol < 0 &&
        (lbl.includes('AKTIVITAS') ||
          lbl.includes('KEGIATAN') ||
          lbl.includes('DESKRIPSI') ||
          lbl.includes('ACTIVITY') ||
          lbl.includes('URAIAN'))
      ) {
        aCol = c;
      }
    }
    if (pCol > 0 && aCol > 0) {
      headerRowNum = r;
      bulanCol = bCol;
      tanggalCol = tCol;
      picCol = pCol;
      activityCol = aCol;
      break;
    }
  }

  if (headerRowNum < 0) return [];

  const entries: ImportedSlaEntry[] = [];
  const seen = new Set<string>();
  let currentMonth = '';

  for (let r = headerRowNum + 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const rowLabelCheck = [
      bulanCol > 0 ? cellText(row.getCell(bulanCol)) : '',
      cellText(row.getCell(2)),
      cellText(row.getCell(3)),
    ]
      .join(' ')
      .toUpperCase();
    if (
      rowLabelCheck.includes('TOTAL AKTIVITAS') ||
      rowLabelCheck.includes('REKAP SLA') ||
      rowLabelCheck.trim() === 'TOTAL'
    ) {
      break;
    }

    const bulanText = bulanCol > 0 ? cellText(row.getCell(bulanCol)) : '';
    const rawDate = tanggalCol > 0 ? cellRawValue(row.getCell(tanggalCol)) : '';
    const isoDate = parseFlexibleDate(rawDate, defaultYear);
    const resolvedMonth = normalizeSlaMonthKey(bulanText, isoDate);
    if (resolvedMonth) {
      currentMonth = resolvedMonth;
    }

    const rawPic = cellText(row.getCell(picCol));
    const activity = cellText(row.getCell(activityCol));
    if (!activity || activity === '-' || activity === '—') continue;
    if (!rawPic || rawPic === '-' || rawPic === '—') continue;

    const picTokens = extractPICs(rawPic.replace(/[\r\n/]+/g, ','));
    const normalizedPic = picTokens[0] || rawPic.trim().toUpperCase();
    const monthKey = resolvedMonth || currentMonth;
    if (!monthKey || !normalizedPic) continue;

    const dedupeKey = `${monthKey}|${normalizedPic}|${activity.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    entries.push({
      month: monthKey,
      ...(isoDate ? { date: isoDate } : {}),
      pic: normalizedPic,
      activity,
      rowNumber: r,
    });
  }

  return entries;
}

export async function parseExcelWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  options: ExcelImportOptions
): Promise<ExcelImportResult | ExcelImportError> {
  let workbook: ExcelJS.Workbook;
  try {
    workbook = await loadExcelWorkbookSafe(buffer);
  } catch {
    return {
      ok: false,
      error:
        'File Excel tidak dapat dibaca. Pastikan file berekstensi .xlsx (bukan .xls lama) dan tidak terproteksi password.',
    };
  }

  if (workbook.worksheets.length === 0) {
    return { ok: false, error: 'File Excel tidak memiliki worksheet.' };
  }

  const allProjects: Project[] = [];
  const importedSlaEntries: ImportedSlaEntry[] = [];
  const fixedTypos: FixedDateTypo[] = [];
  const warnings: string[] = [];
  const skippedRows: SkippedImportRow[] = [];
  const parsedSheets: string[] = [];
  const ignoredSheets: string[] = [];
  const detectedColumnsSet = new Set<string>();
  let anyTimelineSheet = false;
  let maxDetectedStages = 0;
  let extendRowCount = 0;
  let commentCount = 0;

  const primarySheets: ExcelJS.Worksheet[] = [];
  const fallbackSheets: ExcelJS.Worksheet[] = [];

  for (const sheet of workbook.worksheets) {
    if (isIgnoredSheetName(sheet.name)) {
      fallbackSheets.push(sheet);
    } else if (isDedicatedSlaSheet(sheet)) {
      const slaRows = parseSlaSheet(sheet, options.defaultYear);
      importedSlaEntries.push(...slaRows);
      parsedSheets.push(sheet.name);
      if (slaRows.length > 0) {
        detectedColumnsSet.add(`Tab SLA (${slaRows.length} aktivitas)`);
      }
    } else {
      primarySheets.push(sheet);
    }
  }

  const processSheets = (sheets: ExcelJS.Worksheet[]) => {
    for (const sheet of sheets) {
      const colMap = detectSheetColumns(sheet);
      if (!colMap) {
        if (!ignoredSheets.includes(sheet.name)) ignoredSheets.push(sheet.name);
        continue;
      }

      parsedSheets.push(sheet.name);
      colMap.columnLabels.forEach((lbl) => detectedColumnsSet.add(lbl));
      if (colMap.stageCols.length > 0) {
        anyTimelineSheet = true;
        maxDetectedStages = Math.max(maxDetectedStages, colMap.stageCols.length);
      }

      const res = parseMappedSheet(sheet, colMap, options, fixedTypos, warnings, skippedRows);
      allProjects.push(...res.projects);
      extendRowCount += res.extendRowCount;
      commentCount += res.commentCount;
    }
  };

  processSheets(primarySheets);
  if (allProjects.length > 0) {
    fallbackSheets.forEach((s) => ignoredSheets.push(s.name));
  } else {
    // Only inspect Recap/Summary/etc. sheets if no primary sheet yielded projects
    processSheets(fallbackSheets);
  }

  if (allProjects.length === 0) {
    const sheetList = workbook.worksheets.map((s) => `"${s.name}"`).join(', ');
    return {
      ok: false,
      error: `Tidak ditemukan tabel project yang valid di sheet ${sheetList}. Pastikan ada baris header dengan kolom "Kode Project" & "Nama Project" (atau gunakan tombol Download Template).`,
    };
  }

  // Deduplicate within file by kodeProject (keep latest) and prevent -AUTO- rows from duplicating explicit-coded projects
  const normalizeNameFingerprint = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const isImpMainProject = (p: Project): boolean =>
    p.sheetGroup === 'MAIN' || /\bMP-/i.test(p.kodeProject || '');

  const inFileDuplicateCodes: InFileDuplicateCode[] = [];
  const seen = new Map<string, Project>();
  allProjects.forEach((p) => {
    const key = p.kodeProject.toUpperCase();
    const prev = seen.get(key);
    if (prev) {
      // IMP P0 Rule: prioritize MAIN PROJECT (MP-) over ADD PROJECT on collision
      if (options.targetSection === 'IMP' && isImpMainProject(prev) && !isImpMainProject(p)) {
        inFileDuplicateCodes.push({
          kodeProject: p.kodeProject,
          droppedName: p.namaProject,
          keptName: prev.namaProject,
        });
        warnings.push(
          `Kode duplikat IMP (${p.kodeProject}): baris MAIN PROJECT "${prev.namaProject.slice(0, 40)}" diprioritaskan di atas ADD PROJECT.`
        );
        return;
      }
      inFileDuplicateCodes.push({
        kodeProject: p.kodeProject,
        droppedName: prev.namaProject,
        keptName: p.namaProject,
      });
      warnings.push(
        prev.namaProject !== p.namaProject
          ? `Kode duplikat di dalam file (${p.kodeProject}): "${prev.namaProject.slice(0, 40)}" ditimpa oleh "${p.namaProject.slice(0, 40)}".`
          : `Kode duplikat di dalam file (${p.kodeProject}) — baris terakhir digunakan.`
      );
    }
    seen.set(key, p);
  });

  const explicitNameMap = new Map<string, Project>();
  const impMainNameMap = new Map<string, Project>();
  seen.forEach((p) => {
    const fp = normalizeNameFingerprint(p.namaProject);
    if (!p.kodeProject.toUpperCase().includes('-AUTO-') && fp.length >= 3) {
      explicitNameMap.set(`${p.section}|${p.year || ''}|${fp}`, p);
    }
    if (options.targetSection === 'IMP' && isImpMainProject(p) && fp.length >= 3) {
      impMainNameMap.set(`${p.section}|${p.year || ''}|${fp}`, p);
    }
  });

  const seenAutoFingerprints = new Set<string>();
  const deduped: Project[] = [];
  seen.forEach((p) => {
    const fp = normalizeNameFingerprint(p.namaProject);
    // IMP P0 Rule: if same project name appears in both MAIN (MP-) and ADD PROJECT, prioritize MAIN (MP-)
    if (
      options.targetSection === 'IMP' &&
      !isImpMainProject(p) &&
      p.sheetGroup !== 'ADDITIONAL_PANEL_MI' &&
      fp.length >= 3
    ) {
      const mainMatch = impMainNameMap.get(`${p.section}|${p.year || ''}|${fp}`);
      if (mainMatch && mainMatch.kodeProject !== p.kodeProject) {
        warnings.push(
          `Duplikat ADD PROJECT ${p.kodeProject} ("${p.namaProject.slice(0, 45)}") dilewati karena sudah ada di MAIN PROJECT (${mainMatch.kodeProject}).`
        );
        return;
      }
    }
    if (p.kodeProject.toUpperCase().includes('-AUTO-')) {
      if (fp.length >= 3) {
        const lookupKey = `${p.section}|${p.year || ''}|${fp}`;
        const existingExplicit = explicitNameMap.get(lookupKey);
        if (existingExplicit) {
          warnings.push(
            `Kode otomatis ${p.kodeProject} ("${p.namaProject.slice(0, 45)}") dilewati karena duplikat dengan ${existingExplicit.kodeProject}.`
          );
          return;
        }
        if (seenAutoFingerprints.has(lookupKey)) {
          warnings.push(
            `Kode otomatis ${p.kodeProject} ("${p.namaProject.slice(0, 45)}") dilewati karena duplikat dengan baris tanpa kode sebelumnya.`
          );
          return;
        }
        seenAutoFingerprints.add(lookupKey);
      }
    }
    deduped.push(p);
  });

  const summary: ExcelImportSummary = {
    total: deduped.length,
    mainCount: deduped.filter((p) => p.sheetGroup === 'MAIN').length,
    additionalCount: deduped.filter((p) => p.sheetGroup === 'ADDITIONAL').length,
    panelMiCount: deduped.filter((p) => p.sheetGroup === 'ADDITIONAL_PANEL_MI').length,
    completedCount: deduped.filter((p) => p.status === 'Completed').length,
    onGoingCount: deduped.filter((p) => p.status === 'On-Going').length,
    holdCount: deduped.filter((p) => p.status === 'Hold/Cancel').length,
    overdueCount: deduped.filter((p) => p.status === 'Overdue').length,
    extendRowCount,
    commentCount,
    slaCount: importedSlaEntries.length,
  };

  return {
    ok: true,
    detectedFormat: anyTimelineSheet ? 'timeline_sla' : 'flat_table',
    sheetNames: parsedSheets,
    ignoredSheets,
    detectedStageCount: maxDetectedStages,
    detectedColumns: Array.from(detectedColumnsSet),
    skippedRows,
    projects: deduped,
    slaEntries: importedSlaEntries,
    summary,
    fixedTypos,
    inFileDuplicateCodes,
    warnings,
  };
}

export function buildTemplateWorkbook(section: WorkSection, year: string): ExcelJS.Workbook {
  const yy = year.slice(-2);
  const [picMain, picAdd] = SECTION_DEFAULT_PICS[section] || ['YUDI', 'NAUFAL'];
  const meta = getSectionExcelMetadata(section);

  const sampleMain: Project = normalizeProject({
    id: `${section}${yy}-MAIN-01`,
    kodeProject: `${section}${yy}-MAIN-01`,
    namaProject: `CONTOH MAIN PROJECT SECTION ${section}`,
    section,
    sheetGroup: 'MAIN',
    projectGroup: section === 'MTPP' ? 'MTP' : meta.mainGroupLabel,
    kategori: 'Medium',
    requestBy: 'INTERNAL',
    pic: picMain,
    targetPenyelesaian: `${year}-06-30`,
    year,
    progress: 50,
    status: 'On-Going',
    delayDays: 0,
    notes: '1. Briefing awal telah dilakukan\n2. Menunggu jadwal trial',
    steps: [true, true, true, false, false, false, false, false, false, false, false, false, false, false],
    targetDates: {
      0: `${year}-02-02`,
      1: `${year}-02-10`,
      2: `${year}-02-20`,
      3: `${year}-03-15`,
      6: `${year}-05-15`,
      9: `${year}-06-30`,
    },
    skippedSteps: { 4: true, 5: true, 7: true, 8: true, 10: true, 11: true, 12: true, 13: true },
  });

  const sampleAdd: Project = normalizeProject({
    id: `${section}${yy}-ADD-01`,
    kodeProject: `${section}${yy}-ADD-01`,
    namaProject: `CONTOH ADDITIONAL PROJECT SECTION ${section}`,
    section,
    sheetGroup: 'ADDITIONAL',
    projectGroup: section === 'MTPP' ? 'MTADD' : meta.additionalGroupLabel,
    kategori: 'Easy',
    requestBy: 'PROCUREMENT',
    pic: picAdd,
    targetPenyelesaian: `${year}-03-20`,
    actualCloseDate: `${year}-03-20`,
    year,
    progress: 100,
    status: 'Completed',
    delayDays: 0,
    notes: '1. Trial selesai\n2. LHP dikirim ke requester',
    steps: [true, true, true, true, false, false, true, false, false, true, false, false, false, false],
    targetDates: {
      0: `${year}-01-15`,
      1: `${year}-01-20`,
      2: `${year}-02-01`,
      3: `${year}-02-15`,
      6: `${year}-03-05`,
      9: `${year}-03-20`,
    },
    skippedSteps: { 4: true, 5: true, 7: true, 8: true, 10: true, 11: true, 12: true, 13: true },
  });

  const samples: Project[] = [sampleMain, sampleAdd];
  if (section === 'IMP') {
    samples.push(
      normalizeProject({
        id: `AP/PANEL-MI/01`,
        kodeProject: `AP/PANEL-MI/01`,
        namaProject: `CONTOH ADDITIONAL PANEL MENU INNOVATION (MI)`,
        section: 'IMP',
        sheetGroup: 'ADDITIONAL_PANEL_MI',
        projectGroup: 'C. ADDITIONAL PANEL MENU INNOVATION (MI)',
        kategori: 'Easy',
        requestBy: 'MI',
        pic: 'TIARA',
        targetPenyelesaian: `${year}-04-15`,
        actualCloseDate: `${year}-04-15`,
        year,
        progress: 100,
        status: 'Completed',
        delayDays: 0,
        notes: 'Panel sensori selesai & laporan hasil dikirim ke tim MI',
        steps: [true, true, false, false, false, false, true, false, false, true, false, false, false, false],
        targetDates: {
          0: `${year}-04-01`,
          1: `${year}-04-03`,
          6: `${year}-04-10`,
          9: `${year}-04-15`,
        },
        skippedSteps: { 2: true, 3: true, 4: true, 5: true, 7: true, 8: true, 10: true, 11: true, 12: true, 13: true },
      })
    );
  }

  const sampleManualKPIs: Record<string, EmployeeSupportData> = {
    [picMain]: {
      [getSupportMonthKey(year, 'Jan')]: {
        kaizenEntries: [],
        slaEntries: [
          {
            id: 'tpl-sla-1',
            date: `${year}-01-12`,
            desc: `Contoh aktivitas dukungan SLA Section ${section}`,
          },
        ],
        docScore: 0,
      },
    },
  };

  return buildTimelineWorkbook(samples, year, section, { manualKPIs: sampleManualKPIs });
}

/**
 * Clean 1-row-header Excel template (no merged cells) that supports both simple project tracking
 * and full 14-stage SLA target dates (S1–S14). Much easier to fill for non-MTPP sections.
 */
export function buildSimpleTemplateWorkbook(section: WorkSection, year: string): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  const yy = year.slice(-2);
  const [picMain, picAdd] = SECTION_DEFAULT_PICS[section] || ['YUDI', 'NAUFAL'];

  const sheet = wb.addWorksheet(`TIMELINE ${section} ${year}`, {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }],
  });

  const headers = [
    'Kode Project',
    'Nama Project',
    'Kategori',
    'Request By',
    'PIC',
    'Target Penyelesaian',
    'Status',
    'Progress (%)',
    'Delay (Hari)',
    'Catatan',
    ...SIMPLE_STAGE_HEADERS,
  ];

  const headerRow = sheet.addRow(headers);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  const row1 = sheet.addRow([
    `${section}${yy}-01`,
    `Contoh Project Aktif Section ${section}`,
    'Medium',
    'INTERNAL',
    picMain,
    new Date(Date.UTC(Number(year), 5, 30)),
    'On-Going',
    50,
    0,
    'Briefing selesai, lanjut persiapan trial',
    new Date(Date.UTC(Number(year), 1, 2)),
    new Date(Date.UTC(Number(year), 1, 10)),
    new Date(Date.UTC(Number(year), 1, 20)),
    new Date(Date.UTC(Number(year), 2, 15)),
    '',
    '',
    new Date(Date.UTC(Number(year), 4, 15)),
    '',
    '',
    new Date(Date.UTC(Number(year), 5, 30)),
    '',
    '',
    '',
    '',
  ]);

  const row2 = sheet.addRow([
    `${section}${yy}-02`,
    `Contoh Project Selesai Section ${section}`,
    'Easy',
    'PROCUREMENT',
    picAdd,
    new Date(Date.UTC(Number(year), 2, 20)),
    'Completed',
    100,
    0,
    'Seluruh tahapan selesai dan LHP terkirim',
    new Date(Date.UTC(Number(year), 0, 15)),
    new Date(Date.UTC(Number(year), 0, 20)),
    new Date(Date.UTC(Number(year), 1, 1)),
    new Date(Date.UTC(Number(year), 1, 15)),
    '',
    '',
    new Date(Date.UTC(Number(year), 2, 5)),
    '',
    '',
    new Date(Date.UTC(Number(year), 2, 20)),
    '',
    '',
    '',
    '',
  ]);

  [row1, row2].forEach((r) => {
    r.eachCell((cell) => {
      if (cell.value instanceof Date) {
        cell.numFmt = 'dd-mmm-yyyy';
      }
      cell.alignment = { vertical: 'middle', wrapText: true };
    });
  });

  const widths = [18, 38, 12, 16, 16, 18, 14, 13, 12, 34, ...Array(14).fill(16)];
  widths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  return wb;
}

async function triggerWorkbookDownload(wb: ExcelJS.Workbook, filename: string): Promise<void> {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function downloadExcelTemplate(section: WorkSection, year: string): Promise<void> {
  const wb = buildTemplateWorkbook(section, year);
  await triggerWorkbookDownload(wb, `TEMPLATE_TIMELINE_SLA_${section}_${year}.xlsx`);
}
