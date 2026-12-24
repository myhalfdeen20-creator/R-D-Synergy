import ExcelJS from 'exceljs';
import {
  BehaviorScores,
  KaizenEntry,
  MonthData,
  Project,
  SLAEntry,
  SLA_STEPS,
  SectionHeadAlignmentEntry,
  SectionHeadDisciplinaryEntry,
  SectionHeadMonthData,
  SectionHeadProjectCostItem,
  SectionHeadReportingSkillEntry,
  UserAccount,
  WorkSection,
} from './types';
import { MONTHS, extractPICs, normalizeProject } from './utils';
import {
  SYNERGY_META_SHEET_NAME,
  matchSynergyMetaEntry,
  readSynergyMetaSheet,
} from './ippHelpers';
import { IPP_HEADER_EXCLUDES, IPP_HEADER_PATTERNS, resolveHeaderColumns } from './ippHeaderDetect';

export interface DetectIPPFormatContextHint {
  fallbackSection?: WorkSection | 'All';
  fallbackRole?: string;
}

export interface IPPParseWarning {
  code: string;
  message: string;
}

export interface SectionHeadIPPParseMetadata {
  detectedName: string;
  detectedNik: string;
  detectedPosition: string;
  detectedPicKey: string;
  detectedYear: string;
  sheetName: string;
  skippedHiddenSheets: string[];
}

export interface SectionHeadIPPParseResult {
  format: 'section-head';
  metadata: SectionHeadIPPParseMetadata;
  /** ONLY projects owned solely by the Section Head (staff projects are never overwritten!) */
  shOwnProjects: Project[];
  /** Count of staff/team rows detected in detail tables (protected from overwrite) */
  skippedStaffProjectsCount: number;
  /** Count of placeholder rows skipped (e.g., [Slot Project Naufal - Juli]) */
  skippedSlotRowsCount: number;
  months: Record<string, MonthData>;
  scorecardTotals: Record<string, number | null>;
  projectCostCount: number;
  reportingSkillCount: number;
  alignmentCount: number;
  disciplinaryMonthsCount: number;
  warnings: IPPParseWarning[];
}

export interface ParseSectionHeadIPPOptions {
  fileName?: string;
  fallbackPicKey?: string;
  fallbackSection?: WorkSection;
  fallbackYear?: string;
  teamUsers?: UserAccount[];
}

const MONTH_LABEL_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  febuari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  ags: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oct: 10,
  oktober: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  dec: 12,
  desember: 12,
  december: 12,
};

function unwrapCellValue(val: unknown): unknown {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined) {
      return unwrapCellValue(obj.result);
    }
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText
        .map((seg) => (seg && typeof seg === 'object' ? String((seg as { text?: unknown }).text ?? '') : ''))
        .join('');
    }
    if ('text' in obj && typeof obj.text === 'string') {
      return obj.text;
    }
    if (val instanceof Date) {
      return val;
    }
  }
  return val;
}

function cellText(ws: ExcelJS.Worksheet, row: number, col: number): string {
  const raw = unwrapCellValue(ws.getCell(row, col).value);
  if (raw instanceof Date) {
    return formatDateISO(raw);
  }
  return String(raw ?? '').trim();
}

function cellNumber(ws: ExcelJS.Worksheet, row: number, col: number): number | null {
  const raw = unwrapCellValue(ws.getCell(row, col).value);
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const hasRp = /rp/i.test(raw);
    const cleaned = raw
      .replace(/Rp\.?\s*/gi, '')
      .replace(/%/g, '')
      .replace(/\s+/g, '')
      .trim();
    if (!cleaned) return null;
    // Handle Rp1,000,000.00 vs 1.000.000,00 vs Indonesian dot-thousands (1.500.000 / 250.000)
    let normalized = cleaned;
    if (cleaned.includes(',') && cleaned.includes('.')) {
      normalized =
        cleaned.lastIndexOf('.') > cleaned.lastIndexOf(',')
          ? cleaned.replace(/,/g, '')
          : cleaned.replace(/\./g, '').replace(',', '.');
    } else if (cleaned.includes(',') && !cleaned.includes('.')) {
      normalized = /,\d{3}$/.test(cleaned)
        ? cleaned.replace(/,/g, '')
        : cleaned.replace(',', '.');
    } else if (!cleaned.includes(',') && cleaned.includes('.')) {
      if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(cleaned)) {
        normalized = cleaned.replace(/\./g, '');
      } else if (
        /^-?\d{1,3}\.\d{3}$/.test(cleaned) &&
        (hasRp || /^-?\d{2,3}\.\d{3}$/.test(cleaned) || /\.000$/.test(cleaned))
      ) {
        normalized = cleaned.replace(/\./g, '');
      }
    }
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function cellPercent(ws: ExcelJS.Worksheet, row: number, col: number): number | null {
  const raw = unwrapCellValue(ws.getCell(row, col).value);
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Excel percentages stored as 0.9167 -> 91.67; values > 5 (like 100) stay 100
    return raw <= 5 ? Number((raw * 100).toFixed(4)) : Number(raw.toFixed(4));
  }
  if (typeof raw === 'string' && raw.trim()) {
    const hasPct = raw.includes('%');
    const n = cellNumber(ws, row, col);
    if (n === null) return null;
    if (hasPct) return n;
    return n <= 5 ? Number((n * 100).toFixed(4)) : n;
  }
  return null;
}

function formatDateISO(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function extractDayFromCell(ws: ExcelJS.Worksheet, row: number, col: number): {
  iso?: string;
  day?: number;
} {
  const raw = unwrapCellValue(ws.getCell(row, col).value);
  if (raw instanceof Date) {
    const y = raw.getUTCFullYear();
    const d = raw.getUTCDate();
    // Excel serial day quirk (1900-01-XX)
    if (y <= 1901) {
      return { day: d };
    }
    return { iso: formatDateISO(raw), day: d };
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const n = Math.round(raw);
    if (n >= 1 && n <= 31) return { day: n };
    return {};
  }
  const str = String(raw ?? '').trim();
  if (!str) return {};
  if (/^190[01]-01-(\d{2})/.test(str)) {
    return { day: Number(str.slice(8, 10)) };
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return { iso: str.slice(0, 10), day: Number(str.slice(8, 10)) };
  }
  const ddMmmYy = str.match(/^(\d{1,2})[-/\s]([a-zA-Z]{3,9})[-/\s](\d{2,4})$/);
  if (ddMmmYy) {
    const dayNum = Number(ddMmmYy[1]);
    const mNum = MONTH_LABEL_MAP[ddMmmYy[2].toLowerCase()];
    const rawYear = Number(ddMmmYy[3]);
    const fullYear = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (mNum >= 1 && mNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return {
        iso: `${fullYear}-${String(mNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`,
        day: dayNum,
      };
    }
  }
  const numOnly = str.match(/^(\d{1,2})$/);
  if (numOnly) {
    const n = Number(numOnly[1]);
    if (n >= 1 && n <= 31) return { day: n };
  }
  return {};
}

function parseMonthNumber(raw: string): number {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return 0;
  // Handle ranges like "Jan-Feb" -> use the ending month ("Feb" = 2)
  const rangeParts = cleaned.split(/[-–/]+/).map((p) => p.trim()).filter(Boolean);
  for (let i = rangeParts.length - 1; i >= 0; i--) {
    const token = rangeParts[i].replace(/[^a-z]/g, '');
    if (MONTH_LABEL_MAP[token]) return MONTH_LABEL_MAP[token];
  }
  const firstWord = cleaned.split(/\s+/)[0].replace(/[^a-z]/g, '');
  return MONTH_LABEL_MAP[firstWord] || 0;
}

function isPlaceholderSlot(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return /^\[\s*slot\b/i.test(trimmed);
}

function findVisibleSectionHeadSheet(wb: ExcelJS.Workbook): {
  sheet: ExcelJS.Worksheet | null;
  skippedHidden: string[];
} {
  const skippedHidden: string[] = [];
  const visible: ExcelJS.Worksheet[] = [];
  for (const ws of wb.worksheets) {
    if (ws.name.trim().toUpperCase() === SYNERGY_META_SHEET_NAME) {
      continue;
    }
    if (ws.state === 'hidden' || ws.state === 'veryHidden') {
      skippedHidden.push(ws.name);
      continue;
    }
    visible.push(ws);
  }

  // Exact "SH" visible sheet
  const exactSh = visible.find((ws) => /^SH$/i.test(ws.name.trim()));
  if (exactSh) return { sheet: exactSh, skippedHidden };

  // Fallback: any visible sheet containing Section Head indicators in A:H
  for (const ws of visible) {
    let hasDisciplinary = false;
    let hasReportingOrAlign = false;
    const maxR = Math.min(ws.rowCount || 65, 65);
    for (let r = 1; r <= maxR; r++) {
      const text = `${cellText(ws, r, 5)} ${cellText(ws, r, 6)}`.toLowerCase();
      if (text.includes('disciplinary')) hasDisciplinary = true;
      if (text.includes('reporting skill') || text.includes('penyelarasan') || text.includes('penyelerasan')) {
        hasReportingOrAlign = true;
      }
    }
    if (hasDisciplinary && hasReportingOrAlign) {
      return { sheet: ws, skippedHidden };
    }
  }

  return { sheet: null, skippedHidden };
}

/**
 * Multi-layer detector used by ImportIPPModal to distinguish all 6 IPP workbook formats
 * (`section-head`, `imp-staff`, `rtl-staff`, `rtl-section-head`, `npl-staff`, `staff`):
 *   Layer 0: `_SYNERGY_META` explicit format tag
 *   Layer 1: Visible worksheet names
 *   Layer 2: Visible worksheet content & indicator signatures (works even on renamed sheets)
 *   Layer 3: Active section & role context fallback hint
 */
export async function detectIPPWorkbookFormat(
  buffer: ArrayBuffer | Uint8Array,
  contextHint?: DetectIPPFormatContextHint
): Promise<'section-head' | 'imp-staff' | 'rtl-staff' | 'rtl-section-head' | 'npl-staff' | 'staff'> {
  const wb = new ExcelJS.Workbook();
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  await wb.xlsx.load(data as unknown as ArrayBuffer);

  // Layer 0: Fast check `_SYNERGY_META` if written by R&D Synergy
  const metaSheet = wb.getWorksheet('_SYNERGY_META');
  if (metaSheet) {
    const k1 = cellText(metaSheet, 1, 1).toLowerCase();
    const v1 = cellText(metaSheet, 1, 2).toLowerCase();
    if (
      k1 === 'format' &&
      (v1 === 'npl-staff' ||
        v1 === 'imp-staff' ||
        v1 === 'rtl-staff' ||
        v1 === 'rtl-section-head' ||
        v1 === 'section-head' ||
        v1 === 'staff')
    ) {
      return v1;
    }
  }

  const visibleSheets = wb.worksheets.filter(
    (ws) =>
      ws.state !== 'hidden' &&
      ws.state !== 'veryHidden' &&
      ws.name.trim().toUpperCase() !== SYNERGY_META_SHEET_NAME
  );

  // Layer 1: Sheet-name signatures across visible sheets
  for (const ws of visibleSheets) {
    const nameLower = ws.name.trim().toLowerCase();
    if (
      nameLower.includes('npl dev project') ||
      nameLower.includes('npl dev operation') ||
      nameLower.includes('maintaining npl') ||
      nameLower === 'npl launch'
    ) {
      return 'npl-staff';
    }
  }

  for (const ws of visibleSheets) {
    const nameLower = ws.name.trim().toLowerCase();
    if (
      nameLower.includes('rtl-sr') ||
      nameLower.includes('rtl sr') ||
      nameLower.includes('1_formulation_sensory') ||
      nameLower.includes('2_prod_improv_sla') ||
      nameLower.includes('3_maintaining_rtl_std')
    ) {
      return 'rtl-staff';
    }
  }

  for (const ws of visibleSheets) {
    const nameLower = ws.name.trim().toLowerCase();
    if (nameLower.includes('section head rtl') || nameLower.includes('rtl sh')) {
      return 'rtl-section-head';
    }
  }

  for (const ws of visibleSheets) {
    const nameLower = ws.name.trim().toLowerCase();
    if (nameLower.includes('quality of ppri') || nameLower.includes('maintaining ppri')) {
      return 'imp-staff';
    }
  }

  for (const ws of visibleSheets) {
    const nameLower = ws.name.trim().toLowerCase();
    if (nameLower.includes('quality of mtri') || nameLower.includes('maintaining mtri')) {
      return 'staff';
    }
  }

  // Layer 2: Content & indicator signature scan across visible sheets (handles renamed sheets)
  let hasCulinary = false;
  let hasRtlProjectCost = false;
  let hasRtlStaffSig = false;
  let hasNplStaffSig = false;
  let hasImpPpriSig = false;
  let hasMtppMtriSig = false;

  for (const ws of visibleSheets) {
    const maxR = Math.min(ws.rowCount || 45, 45);
    const maxC = Math.min(ws.columnCount || 15, 15);
    const chunks: string[] = [];
    for (let r = 1; r <= maxR; r++) {
      for (let c = 1; c <= maxC; c++) {
        const txt = cellText(ws, r, c);
        if (txt) chunks.push(txt);
      }
    }
    const corpus = chunks.join(' ').toLowerCase();

    if (corpus.includes('culinary innovation')) hasCulinary = true;
    if (corpus.includes('rtl dev project cost') || corpus.includes('rtl section head')) {
      hasRtlProjectCost = true;
    }
    if (
      corpus.includes('npl dev project') ||
      corpus.includes('npl dev operation') ||
      corpus.includes('maintaining npl') ||
      corpus.includes('sensory analysis quality') ||
      corpus.includes('number of complain') ||
      corpus.includes('npl launch')
    ) {
      hasNplStaffSig = true;
    }
    if (
      corpus.includes('quality of ppri') ||
      corpus.includes('maintaining ppri') ||
      corpus.includes('uji beda dan uji mutu hedonik') ||
      corpus.includes('ppri system')
    ) {
      hasImpPpriSig = true;
    }
    if (
      corpus.includes('maintaining rtl') ||
      (corpus.includes('formulation') && corpus.includes('sensory') && corpus.includes('rtl'))
    ) {
      hasRtlStaffSig = true;
    }
    if (
      corpus.includes('quality of mtri') ||
      corpus.includes('maintaining mtri') ||
      corpus.includes('mtri system')
    ) {
      hasMtppMtriSig = true;
    }
  }

  if (hasCulinary || hasRtlProjectCost) return 'rtl-section-head';
  if (hasNplStaffSig) return 'npl-staff';
  if (hasRtlStaffSig) return 'rtl-staff';

  // Generic Section Head (sheet named "SH" or content with Disciplinary + Reporting Skill / Penyelarasan)
  const { sheet } = findVisibleSectionHeadSheet(wb);
  if (sheet) return 'section-head';

  if (hasImpPpriSig) return 'imp-staff';
  if (hasMtppMtriSig) return 'staff';

  // Layer 3: Fallback to active section & role hint when workbook uses custom/non-standard names
  const hintRole = (contextHint?.fallbackRole || '').toLowerCase();
  const hintSec = contextHint?.fallbackSection;
  if (hintRole.includes('section head')) {
    return hintSec === 'RTL' ? 'rtl-section-head' : 'section-head';
  }
  if (hintSec === 'IMP') return 'imp-staff';
  if (hintSec === 'NPL') return 'npl-staff';
  if (hintSec === 'RTL') return 'rtl-staff';

  return 'staff';
}

function createEmptySHMonth(): MonthData {
  return {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 0,
    behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
    costTrials: [],
    sectionHead: {
      disciplinaryEntries: [],
      projectCostItems: [],
      reportingSkillEntries: [],
      alignmentEntries: [],
    },
  };
}

function buildIsoFromYearMonthDay(year: string, monthNum: number, day: number): string {
  const maxDay = new Date(Date.UTC(Number(year), monthNum, 0)).getUTCDate();
  const safeDay = Math.max(1, Math.min(maxDay, day));
  return `${year}-${String(monthNum).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

type DetailSectionType =
  | 'TIMELINE'
  | 'PROJECT_COST'
  | 'BENEFIT'
  | 'DISCIPLINARY'
  | 'PRODUCTIVITY'
  | 'IMPROVEMENT'
  | 'SLA'
  | 'SISTEM_COMPLIANCE'
  | 'BASIC_PRINCIPLE'
  | 'DOCUMENTATION'
  | 'REPORTING_SKILL'
  | 'PENYELARASAN'
  | 'UNKNOWN';

function classifyHeadingText(text: string): DetailSectionType | null {
  const t = text.toLowerCase();
  if (t.includes('penyelarasan') || t.includes('penyelerasan')) return 'PENYELARASAN';
  if (t.includes('reporting skill')) return 'REPORTING_SKILL';
  if (t.includes('documentation')) return 'DOCUMENTATION';
  if (t.includes('basic principle') || t.includes('report accuracy')) return 'BASIC_PRINCIPLE';
  if (t.includes('sistem compliance')) return 'SISTEM_COMPLIANCE';
  if (/\b3\.?\s*sla\b/.test(t)) return 'SLA';
  if (t.includes('improvement level')) return 'IMPROVEMENT';
  if (t.includes('productivity')) return 'PRODUCTIVITY';
  if (t.includes('disciplinary') || t.includes('absenteeism')) return 'DISCIPLINARY';
  if (t.includes('improvement benefit')) return 'BENEFIT';
  if (t.includes('project cost')) return 'PROJECT_COST';
  if (t.includes('timeline accuracy')) return 'TIMELINE';
  return null;
}

function classifyDetailTable(
  ws: ExcelJS.Worksheet,
  headerRow: number,
  startCol: number
): DetailSectionType {
  // Scan upward from closest row to headerRow so a short table right above never overrides this table's heading
  for (let r = headerRow - 1; r >= Math.max(1, headerRow - 6); r--) {
    const rowHeading = `${cellText(ws, r, startCol)} ${cellText(ws, r, startCol + 1)}`.trim();
    if (!rowHeading) continue;
    const matched = classifyHeadingText(rowHeading);
    if (matched) return matched;
  }

  // Fallback to header column signatures if heading is absent or > 6 rows above
  const headerLine = Array.from({ length: 11 }, (_, i) => cellText(ws, headerRow, startCol + i))
    .join(' ')
    .toLowerCase();
  if (headerLine.includes('besaran biaya')) return 'PROJECT_COST';
  if (headerLine.includes('productivity')) return 'PRODUCTIVITY';
  if (headerLine.includes('target (hari)')) return 'SLA';
  return 'UNKNOWN';
}

export async function parseSectionHeadIPPWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  options: ParseSectionHeadIPPOptions = {}
): Promise<SectionHeadIPPParseResult> {
  const wb = new ExcelJS.Workbook();
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  await wb.xlsx.load(data as unknown as ArrayBuffer);

  const synergyMetaEntries = readSynergyMetaSheet(wb);
  const usedMetaIds = new Set<string>();

  const { sheet: ws, skippedHidden } = findVisibleSectionHeadSheet(wb);
  if (!ws) {
    throw new Error(
      'Worksheet "SH" (Section Head) tidak ditemukan pada file Excel ini. Pastikan file IPP Section Head valid.'
    );
  }

  const warnings: IPPParseWarning[] = [];
  if (skippedHidden.length > 0) {
    warnings.push({
      code: 'HIDDEN_SHEETS_SKIPPED',
      message: `${skippedHidden.length} sheet tersembunyi diabaikan otomatis (${skippedHidden.slice(0, 4).join(', ')}${skippedHidden.length > 4 ? ', …' : ''}).`,
    });
  }

  // 1. Parse Identity Header (Rows 1..10, cols A..J)
  let detectedName = '';
  let detectedNik = '';
  let detectedPosition = '';
  for (let r = 1; r <= 12; r++) {
    const label = `${cellText(ws, r, 2)} ${cellText(ws, r, 3)}`.toUpperCase();
    const val = [4, 5, 6, 7]
      .map((c) => cellText(ws, r, c))
      .find((t) => t.startsWith(':') || (t.length > 1 && !label.includes(t.toUpperCase()))) || '';
    const cleanedVal = val.replace(/^:\s*/, '').trim();
    if (!cleanedVal) continue;
    if (label.includes('NAME') && !detectedName) detectedName = cleanedVal;
    else if (label.includes('NIK') && !detectedNik) detectedNik = cleanedVal;
    else if ((label.includes('DEPARTMENT') || label.includes('POSITION')) && !detectedPosition) {
      detectedPosition = cleanedVal;
    }
  }

  // Detect year from filename first (avoids the known "PERIODE JANUARY - JUNE 2025" typo in Melia's 2026 file!)
  const fileYearMatch = (options.fileName || '').match(/\b(202\d|203\d)\b/);
  let detectedYear = fileYearMatch?.[1] || options.fallbackYear || String(new Date().getFullYear());

  // Match PIC key from teamUsers by NIK or Name
  let detectedPicKey = (options.fallbackPicKey || '').trim().toUpperCase();
  if (options.teamUsers && options.teamUsers.length > 0) {
    const byNik = detectedNik
      ? options.teamUsers.find(
          (u) => (u.nik || '').trim() === detectedNik.trim() && u.role === 'Section Head'
        )
      : undefined;
    const byName = detectedName
      ? options.teamUsers.find((u) => {
          const normU = u.fullName.toLowerCase();
          const normD = detectedName.toLowerCase();
          return (
            u.role === 'Section Head' &&
            (normU === normD || normD.includes(normU) || normU.includes(normD.split(/\s+/)[0]))
          );
        })
      : undefined;
    if (byNik) detectedPicKey = byNik.picKey.trim().toUpperCase();
    else if (byName) detectedPicKey = byName.picKey.trim().toUpperCase();
  }
  if (!detectedPicKey && detectedName) {
    detectedPicKey = detectedName.split(/\s+/)[0].replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  }

  const targetSection: WorkSection = options.fallbackSection || 'MTPP';

  const months: Record<string, MonthData> = {};
  const scorecardTotals: Record<string, number | null> = {};
  MONTHS.forEach((m) => {
    months[m] = createEmptySHMonth();
    scorecardTotals[m] = null;
  });

  // 2. Parse Left Scorecard (Cols A..Z, H1 & H2 tables)
  const maxLeftRow = Math.min(ws.rowCount || 70, 75);
  interface ScorecardTablePos {
    headerRow: number;
    monthCols: Array<{ monthIdx: number; col: number }>;
  }
  const scorecardTables: ScorecardTablePos[] = [];
  for (let r = 5; r <= maxLeftRow; r++) {
    const monthCols: Array<{ monthIdx: number; col: number }> = [];
    for (let c = 8; c <= 26; c++) {
      const mNum = parseMonthNumber(cellText(ws, r, c));
      if (mNum >= 1 && mNum <= 12) {
        if (!monthCols.some((mc) => mc.monthIdx === mNum)) {
          monthCols.push({ monthIdx: mNum, col: c });
        }
      }
    }
    if (monthCols.length >= 4) {
      scorecardTables.push({ headerRow: r, monthCols });
    }
  }

  for (const tbl of scorecardTables) {
    const endScanRow = Math.min(maxLeftRow, tbl.headerRow + 30);
    for (let r = tbl.headerRow + 2; r <= endScanRow; r++) {
      const catText = `${cellText(ws, r, 2)} ${cellText(ws, r, 3)}`.toLowerCase();
      const paramText = `${cellText(ws, r, 5)} ${cellText(ws, r, 6)}`.toLowerCase();

      if (catText.includes('total')) {
        for (const mc of tbl.monthCols) {
          const val = cellNumber(ws, r, mc.col + 2);
          if (val !== null && val > 0) {
            scorecardTotals[MONTHS[mc.monthIdx - 1]] = Number(val.toFixed(2));
          }
        }
        break;
      }

      const shAssign = (
        setter: (sh: SectionHeadMonthData, actPct: number) => void
      ) => {
        for (const mc of tbl.monthCols) {
          const actPct = cellPercent(ws, r, mc.col);
          if (actPct !== null && actPct > 0) {
            const mKey = MONTHS[mc.monthIdx - 1];
            const sh = months[mKey].sectionHead!;
            setter(sh, actPct);
          }
        }
      };

      if (paramText.includes('documentation')) {
        shAssign((sh, actPct) => {
          sh.docScoreOverride = Number(Math.min(100, actPct).toFixed(2));
        });
      } else if (paramText.includes('improvement level')) {
        shAssign((sh, actPct) => {
          if (actPct > 100.01) {
            sh.improvementActualOverride = Number(actPct.toFixed(2));
          }
        });
      } else if (paramText.includes('penyelarasan') || paramText.includes('penyelerasan')) {
        shAssign((sh, actPct) => {
          sh.alignmentScoreOverride = Number(Math.min(100, actPct).toFixed(2));
        });
      } else if (paramText.includes('responsiveness')) {
        for (const mc of tbl.monthCols) {
          const pct = cellPercent(ws, r, mc.col);
          if (pct !== null && pct > 0) {
            months[MONTHS[mc.monthIdx - 1]].behavior!.resp = Math.round(pct);
          }
        }
      } else if (paramText.includes('positivity')) {
        for (const mc of tbl.monthCols) {
          const pct = cellPercent(ws, r, mc.col);
          if (pct !== null && pct > 0) {
            months[MONTHS[mc.monthIdx - 1]].behavior!.pos = Math.round(pct);
          }
        }
      } else if (paramText.includes('excellence')) {
        for (const mc of tbl.monthCols) {
          const pct = cellPercent(ws, r, mc.col);
          if (pct !== null && pct > 0) {
            months[MONTHS[mc.monthIdx - 1]].behavior!.exc = Math.round(pct);
          }
        }
      } else if (paramText.includes('compassion')) {
        for (const mc of tbl.monthCols) {
          const pct = cellPercent(ws, r, mc.col);
          if (pct !== null && pct > 0) {
            months[MONTHS[mc.monthIdx - 1]].behavior!.compas = Math.round(pct);
          }
        }
      } else if (paramText.includes('teamwork')) {
        for (const mc of tbl.monthCols) {
          const pct = cellPercent(ws, r, mc.col);
          if (pct !== null && pct > 0) {
            months[MONTHS[mc.monthIdx - 1]].behavior!.team = Math.round(pct);
          }
        }
      }
    }
  }

  // 3. Dynamically Locate Side-by-Side Detail Tables Right of Column Z (col >= 27)
  const maxCol = Math.min(ws.columnCount || 60, 80);
  const maxRow = Math.min(Math.max(ws.rowCount || 400, 1500), 6000);

  interface FoundDetailTable {
    startCol: number;
    headerRow: number;
    type: DetailSectionType;
  }

  const foundTables: FoundDetailTable[] = [];
  for (let r = 1; r <= maxRow; r++) {
    for (let c = 27; c <= maxCol - 3; c++) {
      const c1 = cellText(ws, r, c).toUpperCase().replace(/\.$/, '');
      if (c1 !== 'NO') continue;
      // Inspect the next 5 columns so shifted/extra columns (e.g. Goals) or renamed headers still match
      const nearby = [c + 1, c + 2, c + 3, c + 4, c + 5]
        .map((col) => cellText(ws, r, col).toLowerCase())
        .join(' ');
      const hasIndicator = /\b(indikator|indicator|project|dokumen|aktivitas|kegiatan|uraian)\b/.test(nearby);
      const hasPicOrMonth = /\b(pic|personil|bulan|periode|target|standard|budget)\b/.test(nearby);
      if (hasIndicator && hasPicOrMonth) {
        const type = classifyDetailTable(ws, r, c);
        foundTables.push({ startCol: c, headerRow: r, type });
      }
    }
  }

  // Group tables by startCol so each band's table knows where the next table begins
  const tablesByBand = new Map<number, FoundDetailTable[]>();
  for (const t of foundTables) {
    const arr = tablesByBand.get(t.startCol) || [];
    arr.push(t);
    tablesByBand.set(t.startCol, arr);
  }
  for (const arr of tablesByBand.values()) {
    arr.sort((a, b) => a.headerRow - b.headerRow);
  }

  const shProjectMap = new Map<string, Project>();
  let skippedStaffProjectsCount = 0;
  let skippedSlotRowsCount = 0;
  let projectCostCount = 0;
  let reportingSkillCount = 0;
  let alignmentCount = 0;

  const ensureShOwnProject = (
    title: string,
    monthNum: number,
    targetIso: string,
    actualIso: string,
    isOnTime: boolean
  ): Project => {
    const key = `${monthNum}::${title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
    const existing = shProjectMap.get(key);
    if (existing) return existing;

    const seqIdx = shProjectMap.size + 1;
    const ippMonth = `${detectedYear}-${String(monthNum).padStart(2, '0')}`;
    const metaMatch = matchSynergyMetaEntry(synergyMetaEntries, usedMetaIds, title, ippMonth);
    const steps = Array(SLA_STEPS.length).fill(false);
    steps[0] = true;
    steps[9] = true;
    steps[12] = true;
    const skippedSteps: Record<number, boolean> = {};
    for (let i = 0; i < SLA_STEPS.length; i++) {
      if (!steps[i]) skippedSteps[i] = true;
    }

    const proj = normalizeProject({
      id: metaMatch?.projectId || `ipp-${detectedYear}-${detectedPicKey.toLowerCase()}-sh-${seqIdx}`,
      kodeProject:
        metaMatch?.kodeProject ||
        `IPP-${detectedYear}-${detectedPicKey}-SH-${String(seqIdx).padStart(2, '0')}`,
      namaProject: title,
      section: targetSection,
      kategori: 'Medium',
      requestBy: 'Internal R&D',
      pic: detectedPicKey,
      picKeys: [detectedPicKey],
      targetPenyelesaian: targetIso,
      initialTargetDate: targetIso,
      year: detectedYear,
      ippMonth,
      progress: 100,
      status: 'Completed',
      delayDays: isOnTime ? 0 : 1,
      notes: 'Disinkronkan dari Import Excel IPP Section Head.',
      steps,
      skippedSteps,
      targetDates: { 0: targetIso, 9: targetIso, 12: targetIso },
      initialTargetDates: { 0: targetIso, 9: targetIso, 12: targetIso },
      actualDates: { 0: actualIso, 9: actualIso, 12: actualIso },
      benefitResult: 'Tersedia data',
      sensoricResult: 'N/A',
      documentRevisions: 1,
      reportDocuments: [{ id: `doc-sh-${seqIdx}`, name: 'LHP / Dokumen', revisions: 1 }],
    });
    shProjectMap.set(key, proj);
    return proj;
  };

  for (const [, bandTables] of tablesByBand.entries()) {
    for (let ti = 0; ti < bandTables.length; ti++) {
      const tbl = bandTables[ti];
      const nextHeader = bandTables[ti + 1]?.headerRow ?? maxRow + 1;
      const startRow = tbl.headerRow + 1;
      const endRow = Math.min(maxRow, nextHeader - 1);
      const sc = tbl.startCol;
      const isMonthBeforeTarget =
        tbl.type === 'IMPROVEMENT' ||
        tbl.type === 'SLA' ||
        tbl.type === 'REPORTING_SKILL' ||
        tbl.type === 'PENYELARASAN';
      const cols = resolveHeaderColumns(
        ws,
        tbl.headerRow,
        [
          { key: 'no', patterns: [...IPP_HEADER_PATTERNS.no], fallback: sc },
          { key: 'indicator', patterns: [...IPP_HEADER_PATTERNS.indicator], fallback: sc + 1 },
          { key: 'pic', patterns: [...IPP_HEADER_PATTERNS.pic], fallback: sc + 2 },
          {
            key: 'month',
            patterns: [...IPP_HEADER_PATTERNS.month],
            exclude: [...IPP_HEADER_EXCLUDES.month],
            fallback: isMonthBeforeTarget ? sc + 3 : sc + 4,
          },
          {
            key: 'target',
            patterns: [...IPP_HEADER_PATTERNS.target],
            fallback: isMonthBeforeTarget ? sc + 4 : sc + 3,
          },
          {
            key: 'actual',
            patterns: [...IPP_HEADER_PATTERNS.actual],
            fallback: sc + 5,
            exclude: [/%-?\s*ach/i, /per\s*(bulan|kuartal)/i],
          },
          {
            key: 'index',
            patterns: [...IPP_HEADER_PATTERNS.index],
            fallback: sc + 7,
            exclude: [/rata-?rata/i],
          },
          { key: 'note', patterns: [...IPP_HEADER_PATTERNS.note], fallback: sc + 9 },
        ],
        { minCol: sc, maxCol: sc + 12 }
      );

      if (tbl.type === 'TIMELINE') {
        let lastMonthNum = 0;
        for (let r = startRow; r <= endRow; r++) {
          const title = cellText(ws, r, cols.indicator);
          const picRaw = cellText(ws, r, cols.pic);
          const monthRaw = cellText(ws, r, cols.month);
          const titleLower = title.toLowerCase();
          if (
            titleLower.startsWith('*keterangan') ||
            titleLower.startsWith('keterangan') ||
            titleLower.startsWith('catatan')
          ) {
            break;
          }
          if (!title && !picRaw) continue;
          const parsedMonth = parseMonthNumber(monthRaw);
          if (parsedMonth > 0) lastMonthNum = parsedMonth;
          if (isPlaceholderSlot(title)) {
            skippedSlotRowsCount += 1;
            continue;
          }
          const monthNum = parsedMonth || lastMonthNum;
          if (!monthNum) continue;

          const tgtCell = extractDayFromCell(ws, r, cols.target);
          const actCell = extractDayFromCell(ws, r, cols.actual);
          // Skip pending/empty rows (e.g. Dec rows without target/actual date)
          if (!tgtCell.day && !tgtCell.iso && !actCell.day && !actCell.iso) continue;

          const pics = extractPICs(picRaw);
          const isSoleSh = pics.length === 1 && pics[0] === detectedPicKey;
          if (!isSoleSh) {
            skippedStaffProjectsCount += 1;
            continue;
          }

          const targetIso =
            tgtCell.iso || buildIsoFromYearMonthDay(detectedYear, monthNum, tgtCell.day || 28);
          const actualIso =
            actCell.iso || buildIsoFromYearMonthDay(detectedYear, monthNum, actCell.day || tgtCell.day || 28);
          const idxVal = cellNumber(ws, r, cols.index);
          const isOnTime = idxVal !== null ? idxVal >= 1 : actualIso <= targetIso;

          ensureShOwnProject(title, monthNum, targetIso, actualIso, isOnTime);
        }
      } else if (tbl.type === 'BENEFIT') {
        let lastMonthNum = 0;
        for (let r = startRow; r <= endRow; r++) {
          const title = cellText(ws, r, cols.indicator);
          const picRaw = cellText(ws, r, cols.pic);
          const parsedMonth = parseMonthNumber(cellText(ws, r, cols.month));
          if (parsedMonth > 0) lastMonthNum = parsedMonth;
          const monthNum = parsedMonth || lastMonthNum;
          const actualBenefit = cellText(ws, r, cols.actual);
          const titleLower = title.toLowerCase();
          if (
            titleLower.startsWith('*keterangan') ||
            titleLower.startsWith('keterangan') ||
            titleLower.startsWith('catatan')
          ) {
            break;
          }
          if (!title || !monthNum || !actualBenefit || isPlaceholderSlot(title)) continue;
          const pics = extractPICs(picRaw);
          if (pics.length === 1 && pics[0] === detectedPicKey) {
            const key = `${monthNum}::${title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
            const proj = shProjectMap.get(key);
            if (proj) {
              proj.benefitResult = actualBenefit;
            }
          }
        }
      } else if (tbl.type === 'PROJECT_COST') {
        let lastMonthNum = 0;
        for (let r = startRow; r <= endRow; r++) {
          const title = cellText(ws, r, cols.indicator);
          const picRaw = cellText(ws, r, cols.pic);
          const budget = cellNumber(ws, r, cols.target);
          const parsedMonth = parseMonthNumber(cellText(ws, r, cols.month));
          if (parsedMonth > 0) lastMonthNum = parsedMonth;
          const monthNum = parsedMonth || lastMonthNum;
          const actualCost = cellNumber(ws, r, cols.actual);

          const titleLower = title.toLowerCase();
          if (
            titleLower.startsWith('*keterangan') ||
            titleLower.startsWith('keterangan') ||
            titleLower.startsWith('catatan') ||
            (titleLower.startsWith('standar') && budget === null && actualCost === null)
          ) {
            break;
          }
          if (!title || !monthNum || (budget === null && actualCost === null)) continue;

          const mKey = MONTHS[monthNum - 1];
          const item: SectionHeadProjectCostItem = {
            id: `sh-cost-${mKey}-${(months[mKey].sectionHead!.projectCostItems?.length || 0) + 1}`,
            projectName: title,
            pic: picRaw || detectedPicKey,
            budget: Math.max(0, Math.round(budget ?? 0)),
            actualCost: Math.max(0, Math.round(actualCost ?? 0)),
            note: cellText(ws, r, cols.note) || undefined,
          };
          months[mKey].sectionHead!.projectCostItems!.push(item);
          projectCostCount += 1;
        }
      } else if (tbl.type === 'DISCIPLINARY') {
        let currentMode: 'DISCIPLINARY' | 'ABSENTEEISM' | '' = '';
        for (let r = startRow; r <= endRow; r++) {
          const ind = cellText(ws, r, cols.indicator).toUpperCase();
          if (ind.startsWith('*KETERANGAN') || ind.startsWith('KETERANGAN')) break;
          if (ind.includes('DISCIPLINARY')) currentMode = 'DISCIPLINARY';
          else if (ind.includes('ABSENTEEISM')) currentMode = 'ABSENTEEISM';

          const pic = cellText(ws, r, cols.pic).trim().toUpperCase();
          const monthNum = parseMonthNumber(cellText(ws, r, cols.month));
          if (!pic || !monthNum || !currentMode) continue;

          const achNum = cellNumber(ws, r, cols.actual);
          const idxNum = cellNumber(ws, r, cols.index);
          const mKey = MONTHS[monthNum - 1];
          const list = months[mKey].sectionHead!.disciplinaryEntries!;
          let entry = list.find((e) => e.picKey === pic);
          if (!entry) {
            entry = {
              picKey: pic,
              lateCount: null,
              disciplinaryIndex: null,
              absentCount: null,
              absenteeismIndex: null,
            };
            list.push(entry);
          }

          if (currentMode === 'DISCIPLINARY') {
            if (achNum !== null) entry.lateCount = Math.max(0, Math.round(achNum));
            if (idxNum === 0 || idxNum === 1) entry.disciplinaryIndex = idxNum;
          } else if (currentMode === 'ABSENTEEISM') {
            if (achNum !== null) entry.absentCount = Math.max(0, Math.round(achNum));
            if (idxNum === 0 || idxNum === 1) entry.absenteeismIndex = idxNum;
          }
        }
      } else if (tbl.type === 'PRODUCTIVITY') {
        for (let r = startRow; r <= endRow; r++) {
          const ind = cellText(ws, r, cols.indicator).toLowerCase();
          const stdVal = cellNumber(ws, r, cols.target);
          const monthNum = parseMonthNumber(cellText(ws, r, cols.month));
          if (ind.includes('productivity') && stdVal !== null && stdVal > 0 && monthNum) {
            const mKey = MONTHS[monthNum - 1];
            months[mKey].sectionHead!.stdProductivityOverride = Number(stdVal.toFixed(4));
          }
          // Parse note "Std Productivitas : 6/2.5 = 2.4" for headcount weight if present
          const noteLine = `${cellText(ws, r, cols.no)} ${cellText(ws, r, cols.indicator)}`;
          const hcMatch = noteLine.match(/\/\s*(\d+(?:\.\d+)?)\s*=/);
          if (hcMatch) {
            const hcWeight = Number(hcMatch[1]);
            if (Number.isFinite(hcWeight) && hcWeight > 0) {
              months['Jan'].sectionHead!.headcountWeightOverride = hcWeight;
            }
          }
        }
      } else if (tbl.type === 'IMPROVEMENT') {
        for (let r = startRow; r <= endRow; r++) {
          const desc = cellText(ws, r, cols.indicator);
          const picRaw = cellText(ws, r, cols.pic);
          const monthNum = parseMonthNumber(cellText(ws, r, cols.month));
          if (!desc || !monthNum || isPlaceholderSlot(desc)) continue;
          const pics = extractPICs(picRaw);
          if (pics.length === 1 && pics[0] === detectedPicKey) {
            const mKey = MONTHS[monthNum - 1];
            const entry: KaizenEntry = {
              id: `sh-kz-${mKey}-${months[mKey].kaizenEntries.length + 1}`,
              desc,
              impact: '',
            };
            months[mKey].kaizenEntries.push(entry);
          }
        }
      } else if (tbl.type === 'SLA') {
        for (let r = startRow; r <= endRow; r++) {
          const desc = cellText(ws, r, cols.indicator);
          const picRaw = cellText(ws, r, cols.pic);
          const monthNum = parseMonthNumber(cellText(ws, r, cols.month));
          if (!desc || !monthNum || isPlaceholderSlot(desc)) continue;
          const pics = extractPICs(picRaw);
          if (pics.length === 1 && pics[0] === detectedPicKey) {
            const mKey = MONTHS[monthNum - 1];
            const entry: SLAEntry = {
              id: `sh-sla-${mKey}-${months[mKey].slaEntries.length + 1}`,
              desc,
            };
            months[mKey].slaEntries.push(entry);
          }
        }
      } else if (tbl.type === 'REPORTING_SKILL') {
        const grouped = new Map<string, SectionHeadReportingSkillEntry & { targetMonthIdx: number }>();
        for (let r = startRow; r <= endRow; r++) {
          const title = cellText(ws, r, cols.indicator);
          const pic = cellText(ws, r, cols.pic);
          const period = cellText(ws, r, cols.month);
          const stdText = cellText(ws, r, cols.target).toLowerCase();
          const achText = cellText(ws, r, cols.actual);
          const achNum = cellNumber(ws, r, cols.actual);
          if (!title || isPlaceholderSlot(title)) continue;
          if (!stdText.includes('revisi') && !stdText.includes('sistematika')) continue;

          const firstM = parseMonthNumber(period.split(/[-–]/)[0] || period);
          const targetMonthIdx = firstM >= 7 ? 7 : 1;
          const gKey = `${targetMonthIdx}::${title.toLowerCase()}::${period.toLowerCase()}`;
          let rec = grouped.get(gKey);
          if (!rec) {
            rec = {
              id: `sh-rep-${grouped.size + 1}`,
              title,
              pic: pic || detectedPicKey,
              periodLabel: period || (targetMonthIdx >= 7 ? 'Jul-Des' : 'Jan-Jun'),
              revisions: 0,
              sistematikaOk: true,
              targetMonthIdx,
            };
            grouped.set(gKey, rec);
          }
          if (stdText.includes('revisi') && achNum !== null) {
            rec.revisions = Math.max(0, Math.round(achNum));
          } else if (stdText.includes('sistematika') && achText) {
            rec.sistematikaOk = /^ok$/i.test(achText.trim()) || !/not\s*ok|tidak/i.test(achText);
          }
        }
        for (const rec of grouped.values()) {
          const mKey = MONTHS[rec.targetMonthIdx - 1];
          const { targetMonthIdx: _unused, ...cleanEntry } = rec;
          months[mKey].sectionHead!.reportingSkillEntries!.push(cleanEntry);
          reportingSkillCount += 1;
        }
      } else if (tbl.type === 'PENYELARASAN') {
        for (let r = startRow; r <= endRow; r++) {
          const label = cellText(ws, r, cols.indicator);
          const pic = cellText(ws, r, cols.pic);
          const periode = cellText(ws, r, cols.month);
          const targetRaw = cellText(ws, r, cols.target);
          const actualRaw = cellText(ws, r, cols.actual);
          if (!label || !periode) continue;
          const monthNum = parseMonthNumber(periode);
          if (!monthNum) continue;

          const mKey = MONTHS[monthNum - 1];
          const entry: SectionHeadAlignmentEntry = {
            id: `sh-align-${mKey}-${(months[mKey].sectionHead!.alignmentEntries?.length || 0) + 1}`,
            label,
            pic: pic || detectedPicKey,
            periodLabel: periode,
            targetDay: targetRaw,
            actualDay: actualRaw,
          };
          months[mKey].sectionHead!.alignmentEntries!.push(entry);
          alignmentCount += 1;
        }
      }
    }
  }

  const disciplinaryMonthsCount = MONTHS.filter(
    (m) => (months[m].sectionHead?.disciplinaryEntries?.length || 0) > 0
  ).length;

  if (skippedStaffProjectsCount > 0) {
    warnings.push({
      code: 'STAFF_PROJECTS_PROTECTED',
      message: `${skippedStaffProjectsCount} baris proyek milik staff pada tabel rincian tidak ditimpa — data proyek Yudi/Naufal di Cloudflare D1 tetap aman.`,
    });
  }
  if (skippedSlotRowsCount > 0) {
    warnings.push({
      code: 'EMPTY_SLOTS_SKIPPED',
      message: `${skippedSlotRowsCount} baris slot kosong (seperti [Slot Project Naufal]) dilewati otomatis.`,
    });
  }

  const shOwnProjects = Array.from(shProjectMap.values());

  return {
    format: 'section-head',
    metadata: {
      detectedName,
      detectedNik,
      detectedPosition,
      detectedPicKey,
      detectedYear,
      sheetName: ws.name,
      skippedHiddenSheets: skippedHidden,
    },
    shOwnProjects,
    skippedStaffProjectsCount,
    skippedSlotRowsCount,
    months,
    scorecardTotals,
    projectCostCount,
    reportingSkillCount,
    alignmentCount,
    disciplinaryMonthsCount,
    warnings,
  };
}
