import ExcelJS from 'exceljs';
import {
  BehaviorScores,
  KaizenEntry,
  MonthData,
  Project,
  RtlAlignmentSubRow,
  RtlAuditQuarterEntry,
  RtlCulinaryEntry,
  RtlDisciplinaryEntry,
  RtlProjectEvaluation,
  RtlReportDocRecord,
  RtlSlaActivityEntry,
  RtlSopStageRecord,
  SLAEntry,
  UserAccount,
} from './types';
import { MONTHS, diffCalendarDays, isValidISODate, normalizeProject } from './utils';
import { IPPDetectedMetadata, IPPImportParseOptions, IPPImportWarning } from './ippImport';
import {
  RTL_MONTHS_ID,
  RTL_REPORT_DOC_TYPES,
  RTL_SOP_STAGES,
  hasExternalTag,
  hasOverApprovedTag,
  normalizeRtlIsoDate,
} from './rtlStaffKpi';
import { RTL_SH_ALIGNMENT_DEFAULT_INDICATORS } from './rtlSectionHeadKpi';

export interface RtlStaffIPPParseResult {
  format: 'rtl-staff';
  metadata: IPPDetectedMetadata;
  projects: Project[];
  months: Record<string, MonthData>;
  scorecardTotals: Record<string, number | null>;
  scorecardBehaviorPopulated: boolean;
  kaizenTotal: number;
  slaTotal: number;
  populatedAuditQuarters: number;
  zeroClosedMonths: string[];
  warnings: IPPImportWarning[];
}

export interface RtlSectionHeadIPPParseResult {
  format: 'rtl-section-head';
  metadata: IPPDetectedMetadata;
  projects: Project[];
  onGoingProjects: Project[];
  months: Record<string, MonthData>;
  scorecardTotals: Record<string, number | null>;
  scorecardBehaviorPopulated: boolean;
  projectCostCount: number;
  culinaryCount: number;
  alignmentCount: number;
  populatedAuditQuarters: number;
  warnings: IPPImportWarning[];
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

function dateToISO(d: Date): string {
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function colLettersToNum(letters: string): number {
  let num = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    num = num * 26 + (upper.charCodeAt(i) - 64);
  }
  return num;
}

function resolveSimpleRef(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  expr: string,
  depth: number
): unknown {
  if (depth > 4) return '';
  const cleaned = expr.trim().replace(/^=/, '').trim();

  // Direct sheet+cell ref: 'Sheet Name'!$A$1 or SheetName!A1
  const sheetRef = cleaned.match(/^(?:'([^']+)'|([A-Za-z0-9_ -]+))!\$?([A-Z]{1,3})\$?(\d+)$/);
  if (sheetRef) {
    const targetName = (sheetRef[1] || sheetRef[2] || '').trim();
    const targetWs = wb.getWorksheet(targetName);
    if (!targetWs) return '';
    return unwrapCellValue(wb, targetWs, Number(sheetRef[4]), colLettersToNum(sheetRef[3]), depth + 1);
  }

  // Same-sheet direct cell ref: $A$1 or AW12
  const localRef = cleaned.match(/^\$?([A-Z]{1,3})\$?(\d+)$/);
  if (localRef) {
    return unwrapCellValue(wb, ws, Number(localRef[2]), colLettersToNum(localRef[1]), depth + 1);
  }

  // IF(ref="","ON GOING","CLOSED") or IF(ref<>"","CLOSED","ON GOING")
  const statusMatch = cleaned.match(/^IF\(\$?([A-Z]{1,3})\$?(\d+)="","ON GOING","CLOSED"\)$/i);
  if (statusMatch) {
    const refVal = unwrapCellValue(
      wb,
      ws,
      Number(statusMatch[2]),
      colLettersToNum(statusMatch[1]),
      depth + 1
    );
    return String(refVal ?? '').trim() === '' ? 'ON GOING' : 'CLOSED';
  }
  const statusMatchAlt = cleaned.match(/^IF\(\$?([A-Z]{1,3})\$?(\d+)<>"","CLOSED","ON GOING"\)$/i);
  if (statusMatchAlt) {
    const refVal = unwrapCellValue(
      wb,
      ws,
      Number(statusMatchAlt[2]),
      colLettersToNum(statusMatchAlt[1]),
      depth + 1
    );
    return String(refVal ?? '').trim() !== '' ? 'CLOSED' : 'ON GOING';
  }

  // IF(ref="","",INDEX/CHOOSE(...,MONTH(ref)))
  const monthIdxMatch = cleaned.match(
    /^IF\(\$?([A-Z]{1,3})\$?(\d+)="","",(?:INDEX|CHOOSE)\(.*MONTH\(\$?([A-Z]{1,3})\$?(\d+)\).*\)\)$/i
  );
  if (monthIdxMatch) {
    const refVal = unwrapCellValue(
      wb,
      ws,
      Number(monthIdxMatch[2]),
      colLettersToNum(monthIdxMatch[1]),
      depth + 1
    );
    const iso = parseDateLike(refVal);
    if (!iso) return '';
    const mNum = Number(iso.slice(5, 7));
    return mNum >= 1 && mNum <= 12 ? RTL_MONTHS_ID[mNum - 1] : '';
  }

  // IF(ref<>"",ref,ref2) (e.g. Target Acuan = Target Perubahan if filled else Target Awal)
  const targetAcuanMatch = cleaned.match(
    /^IF\(\$?([A-Z]{1,3})\$?(\d+)<>"",\$?([A-Z]{1,3})\$?(\d+),\$?([A-Z]{1,3})\$?(\d+)\)$/i
  );
  if (targetAcuanMatch) {
    const v1 = unwrapCellValue(
      wb,
      ws,
      Number(targetAcuanMatch[2]),
      colLettersToNum(targetAcuanMatch[1]),
      depth + 1
    );
    if (String(v1 ?? '').trim() !== '') return v1;
    return unwrapCellValue(
      wb,
      ws,
      Number(targetAcuanMatch[6]),
      colLettersToNum(targetAcuanMatch[5]),
      depth + 1
    );
  }

  return '';
}

function unwrapCellValue(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  r: number,
  c: number,
  depth = 0
): unknown {
  const raw = ws.getCell(r, c).value;
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) return raw;
  if (typeof raw === 'object') {
    const obj = raw as unknown as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined && obj.result !== null) {
      if (typeof obj.result === 'object' && 'error' in (obj.result as Record<string, unknown>)) {
        return '';
      }
      return obj.result;
    }
    if ('formula' in obj && typeof obj.formula === 'string') {
      return resolveSimpleRef(wb, ws, obj.formula, depth);
    }
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText.map((part: { text?: string }) => part?.text || '').join('');
    }
    if ('text' in obj && typeof obj.text === 'string') {
      return obj.text;
    }
    if ('error' in obj) return '';
  }
  return raw;
}

function cellText(wb: ExcelJS.Workbook, ws: ExcelJS.Worksheet, r: number, c: number): string {
  const val = unwrapCellValue(wb, ws, r, c);
  if (val instanceof Date && !Number.isNaN(val.getTime())) return dateToISO(val);
  return String(val ?? '').trim();
}

function cellNumber(wb: ExcelJS.Workbook, ws: ExcelJS.Worksheet, r: number, c: number): number | null {
  const val = unwrapCellValue(wb, ws, r, c);
  if (val === '' || val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const rawStr = String(val).trim();
  if (!rawStr || rawStr === '-' || /^n\/?a$/i.test(rawStr)) return null;
  const cleaned = rawStr
    .replace(/rp\.?/gi, '')
    .replace(/%/g, '')
    .replace(/\s+/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(/,/g, '.');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseDateLike(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getUTCFullYear();
    if (y >= 2000 && y <= 2100) return dateToISO(raw);
    return '';
  }
  if (typeof raw === 'number' && raw > 30000 && raw < 65000) {
    const epoch = Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000;
    return dateToISO(new Date(epoch));
  }
  const str = String(raw ?? '').trim();
  if (!str || str === '-') return '';
  if (isValidISODate(str.slice(0, 10))) {
    const y = Number(str.slice(0, 4));
    if (y >= 2000) return str.slice(0, 10);
  }
  const dmy = str.match(/^(\d{1,2})[\s\-/]([A-Za-z]{3,9}|\d{1,2})[\s\-/](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const monthPart = dmy[2].toLowerCase();
    const monthNum = /^\d+$/.test(monthPart) ? Number(monthPart) : MONTH_ALIASES[monthPart] || 0;
    let yr = Number(dmy[3]);
    if (yr < 100) yr += 2000;
    if (yr >= 2000 && monthNum >= 1 && monthNum <= 12 && day >= 1 && day <= 31) {
      return `${yr}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return '';
}

function parseExcelDateCell(wb: ExcelJS.Workbook, ws: ExcelJS.Worksheet, r: number, c: number): string {
  return parseDateLike(unwrapCellValue(wb, ws, r, c));
}

function parseMonthNumber(raw: unknown): number | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.getUTCMonth() + 1;
  }
  const str = String(raw ?? '').trim().toLowerCase();
  if (!str) return null;
  if (MONTH_ALIASES[str]) return MONTH_ALIASES[str];
  for (const [alias, num] of Object.entries(MONTH_ALIASES)) {
    if (alias.length >= 3 && str.startsWith(alias)) return num;
  }
  return null;
}

function normalizeMatchKey(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/—/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function createEmptyRtlStaffMonth(): MonthData {
  return {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 0,
    behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
    costTrials: [],
    rtlStaff: {
      slaActivities: [],
      projectOverrides: {},
    },
  };
}

function createEmptyRtlSHMonth(): MonthData {
  return {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 0,
    behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
    costTrials: [],
    rtlSectionHead: {
      disciplinaryEntries: [],
      slaActivities: [],
      alignmentSubRows: [],
      projectOverrides: {},
    },
  };
}

function resolvePicKeyFromMetadata(
  detectedName: string,
  detectedNik: string,
  fileName: string | undefined,
  teamUsers: UserAccount[],
  preferredRole: 'PIC / Staff' | 'Section Head',
  fallbackPicKey?: string
): string {
  const cleanNik = detectedNik.replace(/[^0-9A-Za-z]/g, '').toLowerCase();
  if (cleanNik) {
    const byNik = teamUsers.find(
      (u) => u.nik && u.nik.replace(/[^0-9A-Za-z]/g, '').toLowerCase() === cleanNik
    );
    if (byNik) return byNik.picKey;
  }
  const cleanName = detectedName.trim().toLowerCase();
  if (cleanName) {
    const exact = teamUsers.find(
      (u) =>
        u.fullName.toLowerCase() === cleanName ||
        u.picKey.toLowerCase() === cleanName ||
        cleanName.includes(u.fullName.toLowerCase()) ||
        u.fullName.toLowerCase().includes(cleanName)
    );
    if (exact) return exact.picKey;
    const firstWord = cleanName.split(/\s+/)[0];
    if (firstWord && firstWord.length >= 3) {
      const byFirst = teamUsers.find(
        (u) =>
          u.section === 'RTL' &&
          (u.picKey.toLowerCase() === firstWord || u.fullName.toLowerCase().startsWith(firstWord))
      );
      if (byFirst) return byFirst.picKey;
    }
  }
  if (fileName) {
    const lowerFile = fileName.toLowerCase();
    const byFile = teamUsers.find(
      (u) =>
        u.section === 'RTL' &&
        (lowerFile.includes(u.picKey.toLowerCase()) ||
          lowerFile.includes(u.fullName.split(' ')[0].toLowerCase()))
    );
    if (byFile) return byFile.picKey;
  }
  if (fallbackPicKey) return fallbackPicKey;
  const rtlRoleMatch = teamUsers.find((u) => u.section === 'RTL' && u.role === preferredRole);
  if (rtlRoleMatch) return rtlRoleMatch.picKey;
  return preferredRole === 'Section Head' ? 'RIFKY' : 'GERRY';
}

function detectScorecardMetaAndTotals(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  fileName: string | undefined,
  teamUsers: UserAccount[],
  preferredRole: 'PIC / Staff' | 'Section Head',
  fallbackPicKey?: string
): {
  metadata: IPPDetectedMetadata;
  scorecardTotals: Record<string, number | null>;
  behaviorByMonth: Record<string, BehaviorScores>;
  scorecardBehaviorPopulated: boolean;
} {
  let nama = '';
  let nik = '';
  let jabatan = '';
  let year = '2026';

  for (let r = 1; r <= Math.min(ws.rowCount || 12, 12); r++) {
    for (let c = 1; c <= 12; c++) {
      const txt = cellText(wb, ws, r, c);
      const lower = txt.toLowerCase();
      if (!year || year === '2026') {
        const yMatch = txt.match(/\b(202\d)\b/);
        if (yMatch) year = yMatch[1];
      }
      if (/^nama\b/.test(lower) || lower === 'name') {
        const val = cellText(wb, ws, r, c + 2) || cellText(wb, ws, r, c + 1);
        if (val && !val.startsWith(':')) nama = val;
        else {
          const v2 = cellText(wb, ws, r, c + 3);
          if (v2) nama = v2;
        }
      } else if (/^nik\b/.test(lower)) {
        const val = cellText(wb, ws, r, c + 2) || cellText(wb, ws, r, c + 1);
        if (val && !val.startsWith(':')) nik = val;
        else {
          const v2 = cellText(wb, ws, r, c + 3);
          if (v2) nik = v2;
        }
      } else if (/^jabatan\b|^posisi\b|^title\b|^position\b/.test(lower)) {
        const val = cellText(wb, ws, r, c + 2) || cellText(wb, ws, r, c + 1);
        if (val && !val.startsWith(':')) jabatan = val;
        else {
          const v2 = cellText(wb, ws, r, c + 3);
          if (v2) jabatan = v2;
        }
      }
    }
  }

  // Locate month columns on Scorecard header row (rows 7..12)
  const monthStartCols: Record<number, number> = {};
  for (let r = 7; r <= Math.min(ws.rowCount || 13, 13); r++) {
    for (let c = 7; c <= 46; c++) {
      const mNum = parseMonthNumber(unwrapCellValue(wb, ws, r, c));
      if (mNum && monthStartCols[mNum - 1] === undefined) {
        monthStartCols[mNum - 1] = c;
      }
    }
    if (Object.keys(monthStartCols).length >= 6) break;
  }
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    if (monthStartCols[mIdx] === undefined) {
      monthStartCols[mIdx] = 9 + mIdx * 3; // Default I, L, O, ...
    }
  }

  // Locate TOTAL PERFORMANCE SCORE row & Behavior Review rows
  let totalRow = -1;
  const behRows: Partial<Record<keyof BehaviorScores, number>> = {};
  for (let r = 20; r <= Math.min(ws.rowCount || 45, 45); r++) {
    const label = `${cellText(wb, ws, r, 3)} ${cellText(wb, ws, r, 6)}`.toLowerCase();
    if (label.includes('total performance') || label.includes('total score')) {
      totalRow = r;
    } else if (label.includes('responsibility')) {
      behRows.resp = r;
    } else if (label.includes('positive')) {
      behRows.pos = r;
    } else if (label.includes('excellence')) {
      behRows.exc = r;
    } else if (label.includes('compassion')) {
      behRows.compas = r;
    } else if (label.includes('teamwork')) {
      behRows.team = r;
    }
  }

  const scorecardTotals: Record<string, number | null> = {};
  const behaviorByMonth: Record<string, BehaviorScores> = {};
  let scorecardBehaviorPopulated = false;

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mKey = MONTHS[mIdx];
    const startCol = monthStartCols[mIdx];
    const valCol = startCol + 2;
    if (totalRow > 0) {
      const rawTotal = cellNumber(wb, ws, totalRow, valCol);
      scorecardTotals[mKey] = rawTotal !== null ? rawTotal : null;
    } else {
      scorecardTotals[mKey] = null;
    }

    const beh: BehaviorScores = { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 };
    (['resp', 'pos', 'exc', 'compas', 'team'] as const).forEach((k) => {
      const r = behRows[k];
      if (!r) return;
      const n = cellNumber(wb, ws, r, startCol);
      if (n !== null && n > 0) {
        beh[k] = n <= 1 ? Math.round(n * 100 * 100) / 100 : n;
        scorecardBehaviorPopulated = true;
      }
    });
    behaviorByMonth[mKey] = beh;
  }

  const picKey = resolvePicKeyFromMetadata(
    nama,
    nik,
    fileName,
    teamUsers,
    preferredRole,
    fallbackPicKey
  );

  const sheetsRead = wb.worksheets
    .filter((s) => s.state !== 'hidden' && s.state !== 'veryHidden')
    .map((s) => s.name);
  const ignoredHiddenSheets = wb.worksheets
    .filter((s) => s.state === 'hidden' || s.state === 'veryHidden')
    .map((s) => s.name);

  return {
    metadata: {
      detectedName:
        nama || (preferredRole === 'Section Head' ? 'Rifky Dwi Ananda' : 'Gerry Sandy Yudita'),
      detectedPosition:
        jabatan || (preferredRole === 'Section Head' ? 'Section Head RTL' : 'RTL Sr. Staff'),
      detectedNik: nik || (preferredRole === 'Section Head' ? '2221091' : '2230995'),
      detectedPicKey: picKey,
      detectedYear: year,
      scorecardSheetName: ws.name,
      sheetsRead,
      ignoredHiddenSheets,
      ignoredHiddenColumns: false,
    },
    scorecardTotals,
    behaviorByMonth,
    scorecardBehaviorPopulated,
  };
}

function findHeaderColMap(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  headerRow: number,
  minCol: number,
  maxCol: number
): Record<string, number> {
  const map: Record<string, number> = {};
  for (let c = minCol; c <= maxCol; c++) {
    const h = cellText(wb, ws, headerRow, c).toLowerCase();
    if (!h) continue;
    map[h] = c;
  }
  return map;
}

function pickCol(colMap: Record<string, number>, patterns: RegExp[], fallback: number): number {
  for (const pat of patterns) {
    for (const [k, c] of Object.entries(colMap)) {
      if (pat.test(k)) return c;
    }
  }
  return fallback;
}

function matchProjectFromPool(
  projects: Project[],
  seqNo: number | null,
  monthIdx: number | null,
  name: string
): Project | null {
  if (seqNo && seqNo > 0) {
    const bySeq = projects.find((p) => p.rtlMeta?.ippSeqNo === seqNo);
    if (bySeq) return bySeq;
  }
  const key = normalizeMatchKey(name);
  if (!key) return null;
  const exact = projects.find((p) => normalizeMatchKey(p.namaProject) === key);
  if (exact) return exact;
  if (monthIdx !== null) {
    const ymSuffix = `-${String(monthIdx + 1).padStart(2, '0')}`;
    const inMonth = projects.filter((p) => (p.ippMonth || '').endsWith(ymSuffix));
    const fuzzy = inMonth.find((p) => {
      const pk = normalizeMatchKey(p.namaProject);
      return pk.includes(key.slice(0, 18)) || key.includes(pk.slice(0, 18));
    });
    if (fuzzy) return fuzzy;
  }
  const anyFuzzy = projects.find((p) => {
    const pk = normalizeMatchKey(p.namaProject);
    return pk.includes(key.slice(0, 18)) || key.includes(pk.slice(0, 18));
  });
  return anyFuzzy || null;
}

function isSectionBannerText(text: string): boolean {
  return /^(1[A-D]|2[A-D]|3[A-C]|3B[12]|4|5)\.\s+/i.test(text.trim());
}

function getSectionBannerText(wb: ExcelJS.Workbook, ws: ExcelJS.Worksheet, r: number): string {
  for (const col of [3, 2, 1]) {
    const t = cellText(wb, ws, r, col);
    if (isSectionBannerText(t)) return t;
  }
  return cellText(wb, ws, r, 3) || cellText(wb, ws, r, 2) || cellText(wb, ws, r, 1);
}

/**
 * Parses a 5-sheet (or legacy 4-sheet) RTL Sr. Staff IPP workbook (Gerry Sandy Yudita specification):
 * - Sheet 1: `RTL-Sr Staff` (Scorecard)
 * - Sheet 2: `1_Formulation_Sensory` (1A, 1B, 1C, 1D)
 * - Sheet 3: `2_Prod_Improv_SLA` (2A, 2B, 2C)
 * - Sheet 4: `3_Maintaining_RTL_Std` (3A, 3B1 Master, 3B2, 3C)
 * - Sheet 5: `Improvement` (optional 12-month Kaizen narrative table)
 */
export async function parseRtlStaffIPPWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  options: IPPImportParseOptions = {}
): Promise<RtlStaffIPPParseResult> {
  const wb = new ExcelJS.Workbook();
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  await wb.xlsx.load(data as unknown as ArrayBuffer);

  const teamUsers = options.teamUsers || [];
  const warnings: IPPImportWarning[] = [];

  const findWs = (pred: (nameLower: string) => boolean): ExcelJS.Worksheet | undefined =>
    wb.worksheets.find((ws) => ws.state !== 'hidden' && ws.state !== 'veryHidden' && pred(ws.name.trim().toLowerCase()));

  const wsScore =
    findWs((n) => n.includes('rtl-sr') || n.includes('rtl sr') || n.includes('scorecard')) ||
    wb.worksheets[0];
  const wsForm = findWs((n) => n.includes('formulation') || n.includes('1_'));
  const wsProd = findWs((n) => n.includes('prod_improv') || n.includes('2_'));
  const wsStd = findWs((n) => n.includes('maintaining_rtl') || n.includes('maintaining rtl') || n.includes('3_'));
  const wsImp = findWs((n) => n === 'improvement' || (n.includes('improvement') && !n.includes('prod_improv')));

  if (!wsScore) {
    throw new Error('Sheet Scorecard RTL-Sr Staff tidak ditemukan pada file Excel.');
  }

  const { metadata, scorecardTotals, behaviorByMonth, scorecardBehaviorPopulated } =
    detectScorecardMetaAndTotals(
      wb,
      wsScore,
      options.fileName,
      teamUsers,
      'PIC / Staff',
      options.fallbackPicKey
    );

  const year = metadata.detectedYear || '2026';
  const picKey = metadata.detectedPicKey || 'GERRY';

  const months: Record<string, MonthData> = {};
  MONTHS.forEach((m) => {
    const md = createEmptyRtlStaffMonth();
    md.behavior = behaviorByMonth[m] || { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 };
    months[m] = md;
  });

  const projects: Project[] = [];
  const zeroClosedMonths: string[] = [];

  // 1. Parse Sheet 4 (`3_Maintaining_RTL_Std`) first so 3B1 Master establishes canonical projects!
  if (wsStd) {
    let section: 'NONE' | '3A' | '3B1' | '3B2' | '3C' = 'NONE';
    let hdrMap: Record<string, number> = {};
    let current3aProj: Project | null = null;
    let current3b2Proj: Project | null = null;

    // First pass on wsStd: locate and parse 3B1 Master Table!
    for (let r = 1; r <= wsStd.rowCount; r++) {
      const bText = getSectionBannerText(wb, wsStd, r);
      if (/^3B1\./i.test(bText)) {
        section = '3B1';
        hdrMap = findHeaderColMap(wb, wsStd, r + 1, 1, 16);
        r += 1;
        continue;
      }
      if (section === '3B1' && isSectionBannerText(bText)) {
        section = 'NONE';
        continue;
      }
      if (section !== '3B1') continue;

      const cNo = pickCol(hdrMap, [/^no$/], 3);
      const cNama = pickCol(hdrMap, [/nama\s*pro/, /^indikator$/], 5);
      const cCat = pickCol(hdrMap, [/kategori/], 4);
      const cTargetAwal = pickCol(hdrMap, [/target\s*awal/], 6);
      const cTargetRev = pickCol(hdrMap, [/target\s*perubahan|revisi/], -1);
      const cTargetAcuan = pickCol(hdrMap, [/target\s*acuan/, /standard\s*\/?\s*target/], 7);
      const cClosed = pickCol(hdrMap, [/closed|aktual|actual|achievement/], 9);
      const cStatus = pickCol(hdrMap, [/status/], -1);
      const cBulan = pickCol(hdrMap, [/bulan/], 8);
      const cIdx = pickCol(hdrMap, [/^indeks$/, /indeks/], 11);
      const cNote = pickCol(hdrMap, [/catatan|justifikasi|keterangan/], 14);

      const noText = cellText(wb, wsStd, r, cNo);
      const nama = cellText(wb, wsStd, r, cNama);
      const bulanText = cellText(wb, wsStd, r, cBulan);
      const noteText = cellText(wb, wsStd, r, cNote);
      const statusText = cStatus > 0 ? cellText(wb, wsStd, r, cStatus).toLowerCase() : '';
      const mNum = parseMonthNumber(bulanText);

      // Detect zero-closed project row (e.g. July in Gerry's file)
      if (
        mNum &&
        (noText === '-' ||
          /tidak ada pro(yek|ject) closed/i.test(nama) ||
          /tidak ada pro(yek|ject) closed/i.test(noteText) ||
          /0\s*(closed|proyek|project)/i.test(noteText) ||
          /0\s*(closed|proyek|project)/i.test(statusText))
      ) {
        const mKey = MONTHS[mNum - 1];
        months[mKey].rtlStaff = {
          ...(months[mKey].rtlStaff || { slaActivities: [] }),
          zeroClosedProjectMonth: true,
        };
        if (!zeroClosedMonths.includes(mKey)) zeroClosedMonths.push(mKey);
        continue;
      }

      if (!nama || /^total\b|^rata|^average/i.test(nama) || /^nama\s*pro|^indikator$/i.test(nama)) continue;

      const seqNo = cellNumber(wb, wsStd, r, cNo) ?? projects.length + 1;
      const targetAwal = parseExcelDateCell(wb, wsStd, r, cTargetAwal);
      const targetPerubahan = cTargetRev > 0 ? parseExcelDateCell(wb, wsStd, r, cTargetRev) : '';
      const targetAcuan = parseExcelDateCell(wb, wsStd, r, cTargetAcuan) || targetPerubahan || targetAwal;
      const closedDate = parseExcelDateCell(wb, wsStd, r, cClosed);

      // Safely skip On-Going placeholder rows (e.g. P61-P69 in legacy v3 workbooks)
      if (
        (!closedDate && (statusText === 'on going' || /slot dinamis on-?going/i.test(noteText))) ||
        (!closedDate && !mNum)
      ) {
        continue;
      }

      const resolvedMonthNum = mNum || (closedDate ? Number(closedDate.slice(5, 7)) : null);
      if (!resolvedMonthNum) continue;

      const ippMonth = `${year}-${String(resolvedMonthNum).padStart(2, '0')}`;
      const rawIdx = cellNumber(wb, wsStd, r, cIdx);
      const isExternal = hasExternalTag(noteText);
      const tlIndex: 0 | 1 =
        rawIdx === 0 || rawIdx === 1
          ? (rawIdx as 0 | 1)
          : isExternal || !closedDate || !targetAcuan || closedDate <= targetAcuan
          ? 1
          : 0;

      const delayDays =
        targetAcuan && closedDate ? Math.max(0, diffCalendarDays(targetAcuan, closedDate)) : 0;

      const evalMeta: RtlProjectEvaluation = {
        ippSeqNo: seqNo,
        rtlStatus: 'CLOSED',
        revisedTargetDate: targetPerubahan || undefined,
        actualClosedDate: closedDate || undefined,
        timelineNote: noteText || undefined,
        timelineIndex: tlIndex,
        sopStages: [],
        reportDocs: [],
      };

      const proj = normalizeProject({
        id: `rtl-staff-${picKey.toLowerCase()}-${year}-${seqNo}`,
        kodeProject: `RTL-${year}-${String(seqNo).padStart(3, '0')}`,
        namaProject: nama,
        pic: picKey,
        section: 'RTL',
        kategori: (/heavy/i.test(cellText(wb, wsStd, r, cCat))
          ? 'Heavy'
          : /easy/i.test(cellText(wb, wsStd, r, cCat))
          ? 'Easy'
          : 'Medium'),
        requestBy: 'RTL',
        progress: 100,
        status: 'Completed',
        year,
        ippMonth,
        initialTargetDate: targetAwal || targetAcuan || closedDate,
        targetPenyelesaian: targetAcuan || targetAwal || closedDate,
        completedDate: closedDate || targetAcuan,
        delayDays: isExternal ? 0 : delayDays,
        notes: noteText,
        steps: [],
        rtlMeta: evalMeta,
      });

      projects.push(proj);
    }

    // Second pass on wsStd: parse 3A, 3B2, 3C
    section = 'NONE';
    for (let r = 1; r <= wsStd.rowCount; r++) {
      const bText = getSectionBannerText(wb, wsStd, r);
      if (/^3A\./i.test(bText)) {
        section = '3A';
        hdrMap = findHeaderColMap(wb, wsStd, r + 1, 1, 16);
        r += 1;
        current3aProj = null;
        continue;
      }
      if (/^3B1\./i.test(bText)) {
        section = '3B1';
        continue;
      }
      if (/^3B2\./i.test(bText)) {
        section = '3B2';
        hdrMap = findHeaderColMap(wb, wsStd, r + 1, 1, 16);
        r += 1;
        current3b2Proj = null;
        continue;
      }
      if (/^3C\./i.test(bText)) {
        section = '3C';
        hdrMap = findHeaderColMap(wb, wsStd, r + 1, 1, 16);
        r += 1;
        continue;
      }
      if (isSectionBannerText(bText)) {
        section = 'NONE';
        continue;
      }

      if (section === '3A') {
        const cNo = pickCol(hdrMap, [/^no$/], 3);
        const cNama = pickCol(hdrMap, [/nama\s*pro/, /^indikator$/], 5);
        const cStage = pickCol(hdrMap, [/tahap|atribut/], 6);
        const cTarget = pickCol(hdrMap, [/standard|target/], 7);
        const cAktual = pickCol(hdrMap, [/aktual|actual|achievement/], 9);
        const cIdx = pickCol(hdrMap, [/^indeks$/, /indeks/], 11);
        const cBulan = pickCol(hdrMap, [/bulan/], 8);
        const cNote = pickCol(hdrMap, [/catatan|keterangan/], 14);

        const stageName = cellText(wb, wsStd, r, cStage);
        if (!stageName || stageName === '-' || /^tahap|^atribut/i.test(stageName)) continue;

        const seqNo = cellNumber(wb, wsStd, r, cNo);
        const nama = cellText(wb, wsStd, r, cNama);
        if (/tidak ada pro(yek|ject) closed/i.test(nama)) continue;
        const mNum = parseMonthNumber(cellText(wb, wsStd, r, cBulan));
        if (nama || seqNo) {
          const matched = matchProjectFromPool(projects, seqNo, mNum ? mNum - 1 : null, nama);
          if (matched) current3aProj = matched;
        }
        if (!current3aProj) continue;

        const targetDate = parseExcelDateCell(wb, wsStd, r, cTarget);
        const actualDate = parseExcelDateCell(wb, wsStd, r, cAktual);
        const idxRaw = cellNumber(wb, wsStd, r, cIdx);
        const note = cellText(wb, wsStd, r, cNote);
        const idxVal: 0 | 1 | null =
          idxRaw === 0 || idxRaw === 1
            ? (idxRaw as 0 | 1)
            : targetDate && actualDate
            ? actualDate <= targetDate
              ? 1
              : 0
            : null;

        const canonicalStage =
          RTL_SOP_STAGES.find((s) => s.toLowerCase() === stageName.toLowerCase()) || stageName;
        const stages = current3aProj.rtlMeta?.sopStages || [];
        stages.push({
          stageName: canonicalStage,
          targetDate,
          actualDate,
          index: idxVal,
          note: note || undefined,
        });
        current3aProj.rtlMeta = { ...(current3aProj.rtlMeta || {}), sopStages: stages };
      } else if (section === '3B2') {
        const cNo = pickCol(hdrMap, [/^no$/], 3);
        const cNama = pickCol(hdrMap, [/nama\s*pro/, /^indikator$/], 5);
        const cDoc = pickCol(hdrMap, [/jenis\s*dok|dokumen|atribut|tahap/], 6);
        const cRev = pickCol(hdrMap, [/revisi|aktual|actual|achievement/], 9);
        const cIdx = pickCol(hdrMap, [/^indeks$/, /indeks/], 11);
        const cBulan = pickCol(hdrMap, [/bulan/], 8);
        const cNote = pickCol(hdrMap, [/catatan|keterangan/], 14);

        const docType = cellText(wb, wsStd, r, cDoc);
        if (!docType || docType === '-' || /^jenis\s*dok|^atribut/i.test(docType)) continue;

        const seqNo = cellNumber(wb, wsStd, r, cNo);
        const nama = cellText(wb, wsStd, r, cNama);
        if (/tidak ada pro(yek|ject) closed/i.test(nama)) continue;
        const mNum = parseMonthNumber(cellText(wb, wsStd, r, cBulan));
        if (nama || seqNo) {
          const matched = matchProjectFromPool(projects, seqNo, mNum ? mNum - 1 : null, nama);
          if (matched) current3b2Proj = matched;
        }
        if (!current3b2Proj) continue;

        const rev = cellNumber(wb, wsStd, r, cRev);
        const idxRaw = cellNumber(wb, wsStd, r, cIdx);
        const note = cellText(wb, wsStd, r, cNote);
        const idxVal: 0 | 1 | null =
          idxRaw === 0 || idxRaw === 1 ? (idxRaw as 0 | 1) : rev !== null ? (rev <= 2 ? 1 : 0) : null;

        const canonicalDoc =
          RTL_REPORT_DOC_TYPES.find((d) => d.toLowerCase() === docType.toLowerCase()) || docType;
        const docs = current3b2Proj.rtlMeta?.reportDocs || [];
        docs.push({
          docType: canonicalDoc,
          revisions: rev,
          index: idxVal,
          isDefault100: /default\s*100%/i.test(note),
          note: note || undefined,
        });
        current3b2Proj.rtlMeta = { ...(current3b2Proj.rtlMeta || {}), reportDocs: docs };
      } else if (section === '3C') {
        const cQ = pickCol(hdrMap, [/kuart|quarter|periode|bulan/], 8);
        const cRange = pickCol(hdrMap, [/rentang|atribut|tahap/], 6);
        const cProj = pickCol(hdrMap, [/proyek|project|audit|indikator/], 5);
        const cAktual = pickCol(hdrMap, [/aktual|actual|achievement/], 9);
        const cNote = pickCol(hdrMap, [/catatan|keterangan/], 14);

        const qRaw = `${cellText(wb, wsStd, r, cQ)} ${cellText(wb, wsStd, r, cRange)}`.toUpperCase();
        let qNum: number | null = null;
        const qMatch = qRaw.match(/Q([1-4])/);
        if (qMatch) qNum = Number(qMatch[1]);
        else if (/JAN.*MAR/.test(qRaw)) qNum = 1;
        else if (/APR.*JUN/.test(qRaw)) qNum = 2;
        else if (/JUL.*SEP/.test(qRaw)) qNum = 3;
        else if (/OKT.*DES|OCT.*DEC/.test(qRaw)) qNum = 4;
        if (!qNum) continue;

        const qKey = `Q${qNum}` as 'Q1' | 'Q2' | 'Q3' | 'Q4';
        const actNum = cellNumber(wb, wsStd, r, cAktual);
        const auditedProject = cellText(wb, wsStd, r, cProj);
        const note = cellText(wb, wsStd, r, cNote);

        const quarterStartMonthIdx = (qNum - 1) * 3;
        const mKey = MONTHS[quarterStartMonthIdx];
        if (actNum !== null) {
          const normalizedActual = actNum > 1 ? Math.min(1, actNum / 100) : actNum;
          const entry: RtlAuditQuarterEntry = {
            quarter: qKey,
            auditedProject,
            actual: normalizedActual,
            note: note || undefined,
          };
          months[mKey].rtlStaff = {
            ...(months[mKey].rtlStaff || { slaActivities: [] }),
            auditEntry: entry,
          };
          months[mKey].docScore = Math.round(normalizedActual * 100);
        }
      }
    }
  } else {
    warnings.push({
      severity: 'warning',
      code: 'MISSING_RTL_STD_SHEET',
      message: 'Sheet 3_Maintaining_RTL_Std tidak ditemukan; proyek master 3B1 tidak terbaca.',
    });
  }

  // 2. Parse Sheet 2 (`1_Formulation_Sensory`) for 1A, 1B, 1C, 1D
  if (wsForm) {
    let section: 'NONE' | '1A' | '1B' | '1C' | '1D' = 'NONE';
    let hdrMap: Record<string, number> = {};
    let current1cProj: Project | null = null;

    for (let r = 1; r <= wsForm.rowCount; r++) {
      const bText = getSectionBannerText(wb, wsForm, r);
      if (/^1A\./i.test(bText)) {
        section = '1A';
        hdrMap = findHeaderColMap(wb, wsForm, r + 1, 1, 16);
        r += 1;
        continue;
      }
      if (/^1B\./i.test(bText)) {
        section = '1B';
        hdrMap = findHeaderColMap(wb, wsForm, r + 1, 1, 16);
        r += 1;
        continue;
      }
      if (/^1C\./i.test(bText)) {
        section = '1C';
        hdrMap = findHeaderColMap(wb, wsForm, r + 1, 1, 16);
        r += 1;
        current1cProj = null;
        continue;
      }
      if (/^1D\./i.test(bText)) {
        section = '1D';
        hdrMap = findHeaderColMap(wb, wsForm, r + 1, 1, 16);
        r += 1;
        continue;
      }
      if (isSectionBannerText(bText)) {
        section = 'NONE';
        continue;
      }
      if (section === 'NONE') continue;

      const cNo = pickCol(hdrMap, [/^no$/], 3);
      const cNama = pickCol(hdrMap, [/nama\s*pro/, /^indikator$/], 5);
      const cParam = pickCol(hdrMap, [/param|kriteria|atribut|tahap/], 6);
      const cStd = pickCol(hdrMap, [/std|standar|target/], 7);
      const cAct = pickCol(hdrMap, [/aktual|actual|achievement/], 9);
      const cIdx = pickCol(hdrMap, [/^indeks$/, /indeks/], 11);
      const cBulan = pickCol(hdrMap, [/bulan/], 8);
      const cNote = pickCol(hdrMap, [/catatan|keterangan/], 14);

      const seqNo = cellNumber(wb, wsForm, r, cNo);
      const nama = cellText(wb, wsForm, r, cNama);
      const mNum = parseMonthNumber(cellText(wb, wsForm, r, cBulan));

      if (section === '1C') {
        const param = cellText(wb, wsForm, r, cParam);
        if (!param || param === '-' || /^param|^kriteria|^atribut/i.test(param)) continue;
        if (/tidak ada pro(yek|ject) closed/i.test(nama)) continue;
        if (nama || seqNo) {
          const matched = matchProjectFromPool(projects, seqNo, mNum ? mNum - 1 : null, nama);
          if (matched) current1cProj = matched;
        }
        if (!current1cProj) continue;
        const stdTxt = cellText(wb, wsForm, r, cStd);
        const actTxt = cellText(wb, wsForm, r, cAct);
        const idxRaw = cellNumber(wb, wsForm, r, cIdx);
        const note = cellText(wb, wsForm, r, cNote);
        const idxVal: 0 | 1 | null = idxRaw === 0 || idxRaw === 1 ? (idxRaw as 0 | 1) : null;
        const meta = current1cProj.rtlMeta || {};
        if (/atribut/i.test(param)) {
          meta.sensoryAttrStandard = stdTxt;
          meta.sensoryAttrActual = actTxt;
          meta.sensoryAttrIndex = idxVal;
        } else {
          meta.sensoryMethodStandard = stdTxt;
          meta.sensoryMethodActual = actTxt;
          meta.sensoryMethodIndex = idxVal;
        }
        if (note) {
          meta.sensoryQualityNote = note;
          if (/default\s*100%/i.test(note)) meta.sensoryQualityDefault100 = true;
        }
        current1cProj.rtlMeta = meta;
        continue;
      }

      if (!nama && !seqNo) continue;
      if (/tidak ada pro(yek|ject) closed/i.test(nama)) continue;
      const proj = matchProjectFromPool(projects, seqNo, mNum ? mNum - 1 : null, nama);
      if (!proj) continue;
      const meta = proj.rtlMeta || {};
      const idxRaw = cellNumber(wb, wsForm, r, cIdx);
      const idxVal: 0 | 1 | null = idxRaw === 0 || idxRaw === 1 ? (idxRaw as 0 | 1) : null;
      const note = cellText(wb, wsForm, r, cNote);

      if (section === '1A') {
        meta.formQualityParam = cellText(wb, wsForm, r, cParam) || undefined;
        meta.formQualityStandard = cellText(wb, wsForm, r, cStd);
        meta.formQualityActual = cellText(wb, wsForm, r, cAct);
        meta.formQualityIndex = idxVal;
        meta.formQualityNote = note || undefined;
        meta.formQualityDefault100 = /default\s*100%/i.test(note);
      } else if (section === '1B') {
        meta.formRepStandard = cellNumber(wb, wsForm, r, cStd);
        meta.formRepActual = cellNumber(wb, wsForm, r, cAct);
        meta.formRepIndex = idxVal;
        meta.formRepNote = note || undefined;
        meta.formRepDefault100 = /default\s*100%/i.test(note);
      } else if (section === '1D') {
        meta.sensoryRepStandard = cellNumber(wb, wsForm, r, cStd);
        meta.sensoryRepActual = cellNumber(wb, wsForm, r, cAct);
        meta.sensoryRepIndex = idxVal;
        meta.sensoryRepNote = note || undefined;
        meta.sensoryRepDefault100 = /default\s*100%/i.test(note);
      }
      proj.rtlMeta = meta;
    }
  }

  // 3. Parse Sheet 3 (`2_Prod_Improv_SLA`) for 2B Kaizen & 2C SLA
  let kaizenTotal = 0;
  let slaTotal = 0;
  if (wsProd) {
    let section: 'NONE' | '2A' | '2B' | '2C' = 'NONE';
    let hdrMap: Record<string, number> = {};
    let current2cMonthNum: number | null = null;

    for (let r = 1; r <= wsProd.rowCount; r++) {
      const bText = getSectionBannerText(wb, wsProd, r);
      if (/^2A\./i.test(bText)) {
        section = '2A';
        hdrMap = findHeaderColMap(wb, wsProd, r + 1, 1, 16);
        r += 1;
        continue;
      }
      if (/^2B\./i.test(bText)) {
        section = '2B';
        hdrMap = findHeaderColMap(wb, wsProd, r + 1, 1, 16);
        r += 1;
        continue;
      }
      if (/^2C\./i.test(bText)) {
        section = '2C';
        hdrMap = findHeaderColMap(wb, wsProd, r + 1, 1, 16);
        r += 1;
        current2cMonthNum = null;
        continue;
      }
      if (isSectionBannerText(bText)) {
        section = 'NONE';
        continue;
      }

      if (section === '2B') {
        const cBulan = pickCol(hdrMap, [/bulan/], 8);
        const cDesc = pickCol(hdrMap, [/ide|aktivitas|kaizen|program|deskripsi|indikator/], 5);
        const cAct = pickCol(hdrMap, [/aktual|actual|achievement/], 9);
        const cNote = pickCol(hdrMap, [/catatan|keterangan/], 13);

        const mNum = parseMonthNumber(cellText(wb, wsProd, r, cBulan));
        if (!mNum) continue;
        const mKey = MONTHS[mNum - 1];
        const desc = cellText(wb, wsProd, r, cDesc);
        const actNum = cellNumber(wb, wsProd, r, cAct);
        const note = cellText(wb, wsProd, r, cNote);

        if (actNum !== null) {
          months[mKey].rtlStaff = {
            ...(months[mKey].rtlStaff || { slaActivities: [] }),
            kaizenActualOverride: actNum,
            kaizenNote: note || undefined,
          };
          if (desc && desc !== '-' && !/belum ada/i.test(desc)) {
            const entry: KaizenEntry = {
              id: `rtl-kz-${mKey}-${r}`,
              desc,
              impact: note || '',
              date: `${year}-${String(mNum).padStart(2, '0')}-15`,
            };
            months[mKey].kaizenEntries.push(entry);
            kaizenTotal++;
          } else if (actNum >= 1) {
            months[mKey].kaizenEntries.push({
              id: `rtl-kz-${mKey}-${r}`,
              desc: note || `Improvement Kaizen ${RTL_MONTHS_ID[mNum - 1]}`,
              impact: '',
              date: `${year}-${String(mNum).padStart(2, '0')}-15`,
            });
            kaizenTotal++;
          }
        }
      } else if (section === '2C') {
        const cBulan = pickCol(hdrMap, [/bulan/], 8);
        const cTgl = pickCol(hdrMap, [/tanggal|tgl|date/], -1);
        const cPic = pickCol(hdrMap, [/pic/], -1);
        const cAttr = pickCol(hdrMap, [/atribut|tahap/], 6);
        const cActName = pickCol(hdrMap, [/aktivitas|kegiatan|tugas|support|indikator/], 5);
        const cStd = pickCol(hdrMap, [/std|standar|target/], 7);
        const cAct = pickCol(hdrMap, [/aktual|actual|achievement/], 9);
        const cNote = pickCol(hdrMap, [/catatan|keterangan/], 14);

        const mNumRaw = parseMonthNumber(cellText(wb, wsProd, r, cBulan));
        if (mNumRaw) current2cMonthNum = mNumRaw;
        if (!current2cMonthNum) continue;
        const mKey = MONTHS[current2cMonthNum - 1];
        const actName = cellText(wb, wsProd, r, cActName);
        const stdNum = cellNumber(wb, wsProd, r, cStd);
        const actNum = cellNumber(wb, wsProd, r, cAct);
        const note = cellText(wb, wsProd, r, cNote);

        if (
          /tidak ada permintaan|tidak ada request|carry.?forward/i.test(actName) ||
          /tidak ada permintaan|tidak ada request|carry.?forward/i.test(note)
        ) {
          months[mKey].rtlStaff = {
            ...(months[mKey].rtlStaff || { slaActivities: [] }),
            slaNoRequestCarryForward: true,
          };
          continue;
        }
        if (!actName || actName === '-' || /^aktivitas|^indikator$/i.test(actName)) continue;

        let parsedDate = cTgl > 0 ? parseExcelDateCell(wb, wsProd, r, cTgl) : '';
        let parsedPic = cPic > 0 ? cellText(wb, wsProd, r, cPic) : '';
        if (!parsedDate && !parsedPic && cAttr > 0) {
          const attrTxt = cellText(wb, wsProd, r, cAttr);
          if (attrTxt.includes('|')) {
            const parts = attrTxt.split('|').map((s) => s.trim());
            parsedDate = parseDateLike(parts[0]) || '';
            parsedPic = parts[1] || '';
          } else {
            const maybeDate = parseDateLike(attrTxt);
            if (maybeDate) parsedDate = maybeDate;
            else parsedPic = attrTxt;
          }
        }

        const slaItem: RtlSlaActivityEntry = {
          id: `rtl-sla-${mKey}-${r}`,
          date: parsedDate || undefined,
          pic: parsedPic || undefined,
          activity: actName,
          standard: stdNum,
          actual: actNum,
          note: note || undefined,
        };
        months[mKey].rtlStaff = {
          ...(months[mKey].rtlStaff || { slaActivities: [] }),
          slaActivities: [...(months[mKey].rtlStaff?.slaActivities || []), slaItem],
        };
        const legacy: SLAEntry = {
          id: slaItem.id,
          desc: actName,
          date: slaItem.date || `${year}-${String(current2cMonthNum).padStart(2, '0')}-15`,
          targetDays: stdNum ?? 1,
          actualDays: actNum ?? 1,
          status: stdNum !== null && actNum !== null && actNum < stdNum ? 'Late' : 'On Time',
        };
        months[mKey].slaEntries.push(legacy);
        slaTotal++;
      }
    }
  }

  // 4. Parse Sheet 5 (`Improvement`) if present to enrich or populate monthly Kaizen narratives
  if (wsImp) {
    let cBulan = 2;
    let cText = 3;
    for (let r = 1; r <= Math.min(wsImp.rowCount, 10); r++) {
      const hMap = findHeaderColMap(wb, wsImp, r, 1, 6);
      if (Object.keys(hMap).some((k) => /bulan/.test(k))) {
        cBulan = pickCol(hMap, [/bulan/], 2);
        cText = pickCol(hMap, [/improvement|kaizen|ide/], cBulan + 1);
        break;
      }
    }
    for (let r = 1; r <= wsImp.rowCount; r++) {
      const mNum = parseMonthNumber(cellText(wb, wsImp, r, cBulan));
      if (!mNum) continue;
      const text = cellText(wb, wsImp, r, cText);
      if (!text || text === '-') continue;
      const mKey = MONTHS[mNum - 1];
      if (months[mKey].kaizenEntries.length === 0) {
        months[mKey].kaizenEntries.push({
          id: `rtl-imp-${mKey}-${r}`,
          desc: text,
          impact: '',
          date: `${year}-${String(mNum).padStart(2, '0')}-15`,
        });
        kaizenTotal++;
      } else if (
        months[mKey].kaizenEntries.length === 1 &&
        /^Improvement Kaizen /i.test(months[mKey].kaizenEntries[0].desc)
      ) {
        months[mKey].kaizenEntries[0].desc = text;
      }
    }
  }

  const populatedAuditQuarters = (['Jan', 'Apr', 'Jul', 'Oct'] as const).filter(
    (m) => months[m]?.rtlStaff?.auditEntry?.actual !== null && months[m]?.rtlStaff?.auditEntry?.actual !== undefined
  ).length;

  return {
    format: 'rtl-staff',
    metadata,
    projects,
    months,
    scorecardTotals,
    scorecardBehaviorPopulated,
    kaizenTotal,
    slaTotal,
    populatedAuditQuarters,
    zeroClosedMonths,
    warnings,
  };
}

/**
 * Parses a 1-sheet Section Head RTL IPP workbook (Rifky Dwi Ananda specification):
 * - Left Scorecard `B..AR`
 * - Right Calculation Tables `AU..BH` (1A Master + green On-Going slots, 1B Cost, 1C Acceptance,
 *   2A Disciplinary, 2B Productivity, 2C Improvement, 2D SLA, 3A Sistem Compliance,
 *   3B Report Accuracy, 3C Audit Q1–Q4, 4 Culinary Innovation, 5 Penyelarasan)
 */
export async function parseRtlSectionHeadIPPWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  options: IPPImportParseOptions = {}
): Promise<RtlSectionHeadIPPParseResult> {
  const wb = new ExcelJS.Workbook();
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  await wb.xlsx.load(data as unknown as ArrayBuffer);

  const teamUsers = options.teamUsers || [];
  const warnings: IPPImportWarning[] = [];

  const ws =
    wb.worksheets.find(
      (s) =>
        s.state !== 'hidden' &&
        s.state !== 'veryHidden' &&
        (s.name.trim().toLowerCase().includes('section head rtl') ||
          s.name.trim().toLowerCase().includes('rtl sh'))
    ) ||
    wb.worksheets.find((s) => s.state !== 'hidden' && s.state !== 'veryHidden');

  if (!ws) {
    throw new Error('Sheet Section Head RTL tidak ditemukan pada file Excel.');
  }

  const { metadata, scorecardTotals, behaviorByMonth, scorecardBehaviorPopulated } =
    detectScorecardMetaAndTotals(
      wb,
      ws,
      options.fileName,
      teamUsers,
      'Section Head',
      options.fallbackPicKey
    );

  const year = metadata.detectedYear || '2026';
  const months: Record<string, MonthData> = {};
  MONTHS.forEach((m) => {
    const md = createEmptyRtlSHMonth();
    md.behavior = behaviorByMonth[m] || { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 };
    months[m] = md;
  });

  const projects: Project[] = [];
  const onGoingProjects: Project[] = [];

  // Detect right-side table start column (usually col 47 = AU)
  let rightMinCol = 45;
  let rightMaxCol = Math.max(62, ws.columnCount || 62);
  for (let r = 1; r <= Math.min(ws.rowCount || 30, 30); r++) {
    for (let c = 44; c <= 52; c++) {
      if (/^1A\./i.test(cellText(wb, ws, r, c))) {
        rightMinCol = c;
        break;
      }
    }
  }

  // Pass 1: Parse 1A Master Table first so all projects (Closed + On-Going) exist before linking 1B..3B
  let section = 'NONE';
  let hdrMap: Record<string, number> = {};
  for (let r = 1; r <= ws.rowCount; r++) {
    const marker = cellText(wb, ws, r, rightMinCol);
    if (/^1A\./i.test(marker)) {
      section = '1A';
      hdrMap = findHeaderColMap(wb, ws, r + 1, rightMinCol, rightMaxCol);
      r += 1;
      continue;
    }
    if (section === '1A' && isSectionBannerText(marker)) {
      section = 'NONE';
      break;
    }
    if (section !== '1A') continue;

    const cNo = pickCol(hdrMap, [/^no$/], rightMinCol);
    const cPic = pickCol(hdrMap, [/pic/], rightMinCol + 1);
    const cNama = pickCol(hdrMap, [/nama\s*pro/], rightMinCol + 2);
    const cTargetAwal = pickCol(hdrMap, [/target\s*awal/], rightMinCol + 3);
    const cTargetRev = pickCol(hdrMap, [/target\s*perubahan|revisi/], rightMinCol + 4);
    const cTargetAcuan = pickCol(hdrMap, [/target\s*acuan/], rightMinCol + 5);
    const cClosed = pickCol(hdrMap, [/closed|aktual|actual/], rightMinCol + 6);
    const cStatus = pickCol(hdrMap, [/status/], rightMinCol + 7);
    const cBulan = pickCol(hdrMap, [/bulan/], rightMinCol + 8);
    const cIdx = pickCol(hdrMap, [/indeks/], rightMinCol + 9);
    const cNote = pickCol(hdrMap, [/catatan|justifikasi|keterangan/], rightMinCol + 12);

    const nama = cellText(wb, ws, r, cNama);
    if (!nama || /^nama\s*pro|^total\b/i.test(nama)) continue;

    const seqNo = cellNumber(wb, ws, r, cNo) ?? projects.length + onGoingProjects.length + 1;
    const picRaw = cellText(wb, ws, r, cPic) || 'GERRY';
    const targetAwal = parseExcelDateCell(wb, ws, r, cTargetAwal);
    const targetPerubahan = parseExcelDateCell(wb, ws, r, cTargetRev);
    const targetAcuan = parseExcelDateCell(wb, ws, r, cTargetAcuan) || targetPerubahan || targetAwal;
    const closedDate = parseExcelDateCell(wb, ws, r, cClosed);
    const statusText = cellText(wb, ws, r, cStatus).toUpperCase();
    const noteText = cellText(wb, ws, r, cNote);
    const isOnGoing = statusText.includes('ON GOING') || !closedDate;

    if (isOnGoing) {
      const ogProj = normalizeProject({
        id: `rtl-sh-og-${year}-${seqNo}`,
        kodeProject: `RTL-OG-${year}-${String(seqNo).padStart(3, '0')}`,
        namaProject: nama,
        pic: picRaw.toUpperCase(),
        section: 'RTL',
        kategori: 'Medium',
        requestBy: 'RTL',
        progress: 50,
        status: 'On-Going',
        year,
        initialTargetDate: targetAwal || targetAcuan,
        targetPenyelesaian: targetAcuan || targetAwal,
        completedDate: '',
        delayDays: 0,
        notes: noteText,
        steps: [],
        rtlMeta: {
          ippSeqNo: seqNo,
          rtlStatus: 'ON GOING',
          revisedTargetDate: targetPerubahan || undefined,
          timelineNote: noteText || undefined,
        },
      });
      onGoingProjects.push(ogProj);
      continue;
    }

    const mNum =
      parseMonthNumber(cellText(wb, ws, r, cBulan)) ||
      (closedDate ? Number(closedDate.slice(5, 7)) : null);
    if (!mNum) continue;

    const ippMonth = `${year}-${String(mNum).padStart(2, '0')}`;
    const isExternal = hasExternalTag(noteText);
    const rawIdx = cellNumber(wb, ws, r, cIdx);
    const tlIndex: 0 | 1 =
      rawIdx === 0 || rawIdx === 1
        ? (rawIdx as 0 | 1)
        : isExternal || !targetAcuan || closedDate <= targetAcuan
        ? 1
        : 0;
    const delayDays =
      targetAcuan && closedDate ? Math.max(0, diffCalendarDays(targetAcuan, closedDate)) : 0;

    const closedProj = normalizeProject({
      id: `rtl-sh-${year}-${seqNo}`,
      kodeProject: `RTL-${year}-${String(seqNo).padStart(3, '0')}`,
      namaProject: nama,
      pic: picRaw.toUpperCase(),
      section: 'RTL',
      kategori: 'Medium',
      requestBy: 'RTL',
      progress: 100,
      status: 'Completed',
      year,
      ippMonth,
      initialTargetDate: targetAwal || targetAcuan || closedDate,
      targetPenyelesaian: targetAcuan || targetAwal || closedDate,
      completedDate: closedDate,
      delayDays: isExternal ? 0 : delayDays,
      notes: noteText,
      steps: [],
      rtlMeta: {
        ippSeqNo: seqNo,
        rtlStatus: 'CLOSED',
        revisedTargetDate: targetPerubahan || undefined,
        actualClosedDate: closedDate,
        timelineNote: noteText || undefined,
        timelineIndex: tlIndex,
        sopStages: [],
        reportDocs: [],
      },
    });
    projects.push(closedProj);
  }

  const allPool = [...projects, ...onGoingProjects];
  let projectCostCount = 0;
  let culinaryCount = 0;
  let alignmentCount = 0;

  // Pass 2: Parse tables 1B, 1C, 2A, 2B, 2C, 2D, 3A, 3B, 3C, 4, 5
  section = 'NONE';
  let curMonth2a: number | null = null;
  let curMonth2d: number | null = null;
  let curMonth5: number | null = null;
  let cur3aProj: Project | null = null;
  let cur3bProj: Project | null = null;

  for (let r = 1; r <= ws.rowCount; r++) {
    const marker = cellText(wb, ws, r, rightMinCol);
    if (isSectionBannerText(marker)) {
      const m = marker.match(/^(1[A-C]|2[A-D]|3[A-C]|4|5)\./i);
      section = m ? m[1].toUpperCase() : 'NONE';
      hdrMap = findHeaderColMap(wb, ws, r + 1, rightMinCol, rightMaxCol);
      r += 1;
      curMonth2a = null;
      curMonth2d = null;
      curMonth5 = null;
      cur3aProj = null;
      cur3bProj = null;
      continue;
    }
    if (section === 'NONE' || section === '1A') continue;

    if (section === '1B') {
      const cNo = pickCol(hdrMap, [/^no$/], rightMinCol);
      const cNama = pickCol(hdrMap, [/nama\s*pro/], rightMinCol + 2);
      const cBudget = pickCol(hdrMap, [/budget|standar/], rightMinCol + 3);
      const cActual = pickCol(hdrMap, [/aktual|actual/], rightMinCol + 4);
      const cBulan = pickCol(hdrMap, [/bulan/], rightMinCol + 5);
      const cIdx = pickCol(hdrMap, [/indeks/], rightMinCol + 6);
      const cNote = pickCol(hdrMap, [/catatan|keterangan/], rightMinCol + 9);

      const seqNo = cellNumber(wb, ws, r, cNo);
      const nama = cellText(wb, ws, r, cNama);
      const mNum = parseMonthNumber(cellText(wb, ws, r, cBulan));
      if (!nama && !seqNo) continue;
      const proj = matchProjectFromPool(allPool, seqNo, mNum ? mNum - 1 : null, nama);
      if (!proj) continue;

      const budget = cellNumber(wb, ws, r, cBudget);
      const actual = cellNumber(wb, ws, r, cActual);
      const idxRaw = cellNumber(wb, ws, r, cIdx);
      const note = cellText(wb, ws, r, cNote);

      let idxVal: 0 | 1 | null = null;
      if (idxRaw === 0 || idxRaw === 1) {
        idxVal = idxRaw as 0 | 1;
      } else if (budget !== null && budget > 0 && actual !== null) {
        idxVal = actual <= budget || hasOverApprovedTag(note) ? 1 : 0;
      }
      proj.rtlMeta = {
        ...(proj.rtlMeta || {}),
        costBudgetRp: budget,
        costActualRp: actual,
        costIndex: idxVal,
        costNote: note || undefined,
      };
      if (budget !== null || actual !== null) projectCostCount++;
    } else if (section === '1C') {
      const cNo = pickCol(hdrMap, [/^no$/], rightMinCol);
      const cNama = pickCol(hdrMap, [/nama\s*pro/], rightMinCol + 2);
      const cStd = pickCol(hdrMap, [/std|standar/], rightMinCol + 3);
      const cAct = pickCol(hdrMap, [/aktual|actual/], rightMinCol + 4);
      const cBulan = pickCol(hdrMap, [/bulan/], rightMinCol + 5);
      const cIdx = pickCol(hdrMap, [/indeks/], rightMinCol + 6);
      const cNote = pickCol(hdrMap, [/catatan|keterangan/], rightMinCol + 9);

      const seqNo = cellNumber(wb, ws, r, cNo);
      const nama = cellText(wb, ws, r, cNama);
      const mNum = parseMonthNumber(cellText(wb, ws, r, cBulan));
      if (!nama && !seqNo) continue;
      const proj = matchProjectFromPool(allPool, seqNo, mNum ? mNum - 1 : null, nama);
      if (!proj) continue;

      const idxRaw = cellNumber(wb, ws, r, cIdx);
      const note = cellText(wb, ws, r, cNote);
      proj.rtlMeta = {
        ...(proj.rtlMeta || {}),
        formQualityStandard: cellText(wb, ws, r, cStd),
        formQualityActual: cellText(wb, ws, r, cAct),
        formQualityIndex: idxRaw === 0 || idxRaw === 1 ? (idxRaw as 0 | 1) : null,
        formQualityNote: note || undefined,
        formQualityDefault100: /default\s*100%/i.test(note),
      };
    } else if (section === '2A') {
      const cBulan = pickCol(hdrMap, [/bulan/], rightMinCol);
      const cEmp = pickCol(hdrMap, [/karyawan|nama|employee/], rightMinCol + 1);
      const cMetric = pickCol(hdrMap, [/parameter|kriteria|aspek/], rightMinCol + 2);
      const cAct = pickCol(hdrMap, [/aktual|actual/], rightMinCol + 4);
      const cNote = pickCol(hdrMap, [/catatan|keterangan/], rightMinCol + 8);

      const mNumRaw = parseMonthNumber(cellText(wb, ws, r, cBulan));
      if (mNumRaw) curMonth2a = mNumRaw;
      if (!curMonth2a) continue;
      const empName = cellText(wb, ws, r, cEmp);
      const metric = cellText(wb, ws, r, cMetric).toLowerCase();
      if (!empName || /^karyawan/i.test(empName)) continue;
      const actNum = cellNumber(wb, ws, r, cAct);
      const note = cellText(wb, ws, r, cNote);

      const mKey = MONTHS[curMonth2a - 1];
      const list: RtlDisciplinaryEntry[] = [
        ...(months[mKey].rtlSectionHead?.disciplinaryEntries || []),
      ];
      let existing = list.find(
        (e) => (e.employeeName || e.personLabel || '').toLowerCase() === empName.toLowerCase()
      );
      if (!existing) {
        existing = {
          id: `rtl-disc-${mKey}-${empName.toLowerCase().replace(/\s+/g, '-')}`,
          personLabel: empName,
          employeeName: empName,
          lateCount: null,
          absentCount: null,
          note: note || undefined,
        };
        list.push(existing);
      }
      if (/terlambat|late|telat/.test(metric)) {
        existing.lateCount = actNum;
      } else if (/mangkir|absen|alpa|ketidakhadiran/.test(metric)) {
        existing.absentCount = actNum;
      }
      if (note && !existing.note) existing.note = note;
      months[mKey].rtlSectionHead = {
        ...(months[mKey].rtlSectionHead || {}),
        disciplinaryEntries: list,
      };
    } else if (section === '2B') {
      const cBulan = pickCol(hdrMap, [/bulan/], rightMinCol);
      const cHc = pickCol(hdrMap, [/headcount|\bhc\b/], rightMinCol + 1);
      const mNum = parseMonthNumber(cellText(wb, ws, r, cBulan));
      if (!mNum) continue;
      const hc = cellNumber(wb, ws, r, cHc);
      if (hc !== null && hc > 0) {
        const mKey = MONTHS[mNum - 1];
        months[mKey].rtlSectionHead = {
          ...(months[mKey].rtlSectionHead || {}),
          headcount: hc,
        };
      }
    } else if (section === '2C') {
      const cBulan = pickCol(hdrMap, [/bulan/], rightMinCol);
      const cDesc = pickCol(hdrMap, [/ide|aktivitas|kaizen|program/], rightMinCol + 1);
      const cAct = pickCol(hdrMap, [/aktual|actual/], rightMinCol + 3);
      const cNote = pickCol(hdrMap, [/catatan|keterangan/], rightMinCol + 7);

      const mNum = parseMonthNumber(cellText(wb, ws, r, cBulan));
      if (!mNum) continue;
      const mKey = MONTHS[mNum - 1];
      const desc = cellText(wb, ws, r, cDesc);
      const actNum = cellNumber(wb, ws, r, cAct);
      const note = cellText(wb, ws, r, cNote);
      if (actNum !== null) {
        months[mKey].rtlSectionHead = {
          ...(months[mKey].rtlSectionHead || {}),
          improvementActualOverride: actNum,
          improvementNote: note || undefined,
        };
        if (desc && desc !== '-') {
          months[mKey].kaizenEntries.push({
            id: `rtl-sh-kz-${mKey}-${r}`,
            desc,
            impact: note || '',
            date: `${year}-${String(mNum).padStart(2, '0')}-15`,
          });
        }
      }
    } else if (section === '2D') {
      const cBulan = pickCol(hdrMap, [/bulan/], rightMinCol);
      const cTgl = pickCol(hdrMap, [/tanggal|tgl/], rightMinCol + 1);
      const cPic = pickCol(hdrMap, [/pic/], rightMinCol + 2);
      const cActName = pickCol(hdrMap, [/aktivitas|kegiatan|tugas/], rightMinCol + 3);
      const cStd = pickCol(hdrMap, [/std|standar/], rightMinCol + 4);
      const cAct = pickCol(hdrMap, [/aktual|actual/], rightMinCol + 5);
      const cNote = pickCol(hdrMap, [/catatan|keterangan/], rightMinCol + 9);

      const mNumRaw = parseMonthNumber(cellText(wb, ws, r, cBulan));
      if (mNumRaw) curMonth2d = mNumRaw;
      if (!curMonth2d) continue;
      const mKey = MONTHS[curMonth2d - 1];
      const actName = cellText(wb, ws, r, cActName);
      const stdNum = cellNumber(wb, ws, r, cStd);
      const actNum = cellNumber(wb, ws, r, cAct);
      const note = cellText(wb, ws, r, cNote);

      if (
        /tidak ada permintaan|tidak ada request|carry.?forward/i.test(actName) ||
        /tidak ada permintaan|tidak ada request|carry.?forward/i.test(note)
      ) {
        months[mKey].rtlSectionHead = {
          ...(months[mKey].rtlSectionHead || {}),
          slaNoRequestCarryForward: true,
        };
        continue;
      }
      if (!actName || actName === '-' || /^aktivitas/i.test(actName)) continue;

      const slaItem: RtlSlaActivityEntry = {
        id: `rtl-sh-sla-${mKey}-${r}`,
        date: parseExcelDateCell(wb, ws, r, cTgl) || undefined,
        pic: cellText(wb, ws, r, cPic) || undefined,
        activity: actName,
        standard: stdNum,
        actual: actNum,
        note: note || undefined,
      };
      months[mKey].rtlSectionHead = {
        ...(months[mKey].rtlSectionHead || {}),
        slaActivities: [...(months[mKey].rtlSectionHead?.slaActivities || []), slaItem],
      };
    } else if (section === '3A') {
      const cNo = pickCol(hdrMap, [/^no$/], rightMinCol);
      const cNama = pickCol(hdrMap, [/nama\s*pro/], rightMinCol + 1);
      const cStage = pickCol(hdrMap, [/tahap/], rightMinCol + 2);
      const cTarget = pickCol(hdrMap, [/target/], rightMinCol + 3);
      const cAktual = pickCol(hdrMap, [/aktual|actual/], rightMinCol + 4);
      const cIdx = pickCol(hdrMap, [/indeks/], rightMinCol + 5);
      const cBulan = pickCol(hdrMap, [/bulan/], rightMinCol + 6);
      const cNote = pickCol(hdrMap, [/catatan|keterangan/], rightMinCol + 9);

      const stageName = cellText(wb, ws, r, cStage);
      if (!stageName || /^tahap/i.test(stageName)) continue;
      const seqNo = cellNumber(wb, ws, r, cNo);
      const nama = cellText(wb, ws, r, cNama);
      const mNum = parseMonthNumber(cellText(wb, ws, r, cBulan));
      if (nama || seqNo) {
        const matched = matchProjectFromPool(allPool, seqNo, mNum ? mNum - 1 : null, nama);
        if (matched) cur3aProj = matched;
      }
      if (!cur3aProj) continue;

      const targetDate = parseExcelDateCell(wb, ws, r, cTarget);
      const actualDate = parseExcelDateCell(wb, ws, r, cAktual);
      const idxRaw = cellNumber(wb, ws, r, cIdx);
      const note = cellText(wb, ws, r, cNote);
      const idxVal: 0 | 1 | null =
        idxRaw === 0 || idxRaw === 1
          ? (idxRaw as 0 | 1)
          : targetDate && actualDate
          ? actualDate <= targetDate
            ? 1
            : 0
          : null;
      const canonicalStage =
        RTL_SOP_STAGES.find((s) => s.toLowerCase() === stageName.toLowerCase()) || stageName;
      const stages = cur3aProj.rtlMeta?.sopStages || [];
      stages.push({ stageName: canonicalStage, targetDate, actualDate, index: idxVal, note: note || undefined });
      cur3aProj.rtlMeta = { ...(cur3aProj.rtlMeta || {}), sopStages: stages };
    } else if (section === '3B') {
      const cNo = pickCol(hdrMap, [/^no$/], rightMinCol);
      const cNama = pickCol(hdrMap, [/nama\s*pro/], rightMinCol + 1);
      const cDoc = pickCol(hdrMap, [/jenis\s*dok|dokumen/], rightMinCol + 2);
      const cRev = pickCol(hdrMap, [/revisi|aktual|actual/], rightMinCol + 4);
      const cIdx = pickCol(hdrMap, [/indeks/], rightMinCol + 5);
      const cBulan = pickCol(hdrMap, [/bulan/], rightMinCol + 6);
      const cNote = pickCol(hdrMap, [/catatan|keterangan/], rightMinCol + 9);

      const docType = cellText(wb, ws, r, cDoc);
      if (!docType || /^jenis\s*dok/i.test(docType)) continue;
      const seqNo = cellNumber(wb, ws, r, cNo);
      const nama = cellText(wb, ws, r, cNama);
      const mNum = parseMonthNumber(cellText(wb, ws, r, cBulan));
      if (nama || seqNo) {
        const matched = matchProjectFromPool(allPool, seqNo, mNum ? mNum - 1 : null, nama);
        if (matched) cur3bProj = matched;
      }
      if (!cur3bProj) continue;

      const rev = cellNumber(wb, ws, r, cRev);
      const idxRaw = cellNumber(wb, ws, r, cIdx);
      const note = cellText(wb, ws, r, cNote);
      const idxVal: 0 | 1 | null =
        idxRaw === 0 || idxRaw === 1 ? (idxRaw as 0 | 1) : rev !== null ? (rev <= 2 ? 1 : 0) : null;
      const canonicalDoc =
        RTL_REPORT_DOC_TYPES.find((d) => d.toLowerCase() === docType.toLowerCase()) || docType;
      const docs = cur3bProj.rtlMeta?.reportDocs || [];
      docs.push({
        docType: canonicalDoc,
        revisions: rev,
        index: idxVal,
        isDefault100: /default\s*100%/i.test(note),
        note: note || undefined,
      });
      cur3bProj.rtlMeta = { ...(cur3bProj.rtlMeta || {}), reportDocs: docs };
    } else if (section === '3C') {
      const cQ = pickCol(hdrMap, [/kuart|quarter|periode/], rightMinCol);
      const cProj = pickCol(hdrMap, [/proyek|project|audit/], rightMinCol + 1);
      const cAct = pickCol(hdrMap, [/aktual|actual/], rightMinCol + 4);
      const cNote = pickCol(hdrMap, [/catatan|keterangan/], rightMinCol + 8);

      const qMatch = cellText(wb, ws, r, cQ).toUpperCase().match(/Q([1-4])/);
      if (!qMatch) continue;
      const qKey = `Q${qMatch[1]}` as 'Q1' | 'Q2' | 'Q3' | 'Q4';
      const actNum = cellNumber(wb, ws, r, cAct);
      if (actNum === null) continue;
      const normalizedActual = actNum > 1 ? Math.min(1, actNum / 100) : actNum;
      const mKey = MONTHS[(Number(qMatch[1]) - 1) * 3];
      months[mKey].rtlSectionHead = {
        ...(months[mKey].rtlSectionHead || {}),
        auditEntry: {
          quarter: qKey,
          auditedProject: cellText(wb, ws, r, cProj),
          actual: normalizedActual,
          note: cellText(wb, ws, r, cNote) || undefined,
        },
      };
      months[mKey].docScore = Math.round(normalizedActual * 100);
    } else if (section === '4') {
      const cBulan = pickCol(hdrMap, [/bulan/], rightMinCol);
      const cSpec = pickCol(hdrMap, [/spesifikasi|produk|inovasi|culinary/], rightMinCol + 1);
      const cStd = pickCol(hdrMap, [/std|standar/], rightMinCol + 2);
      const cAct = pickCol(hdrMap, [/aktual|actual/], rightMinCol + 3);
      const cNote = pickCol(hdrMap, [/catatan|keterangan/], rightMinCol + 7);

      const mNum = parseMonthNumber(cellText(wb, ws, r, cBulan));
      if (!mNum) continue;
      const actNum = cellNumber(wb, ws, r, cAct);
      if (actNum === null) continue;
      const stdNum = cellNumber(wb, ws, r, cStd) ?? 1;
      const mKey = MONTHS[mNum - 1];
      const specText = cellText(wb, ws, r, cSpec);
      const entry: RtlCulinaryEntry = {
        specTitle: specText,
        productSpec: specText,
        standard: stdNum,
        actual: actNum,
        note: cellText(wb, ws, r, cNote) || undefined,
      };
      months[mKey].rtlSectionHead = {
        ...(months[mKey].rtlSectionHead || {}),
        culinaryEntry: entry,
      };
      culinaryCount++;
    } else if (section === '5') {
      const cBulan = pickCol(hdrMap, [/bulan/], rightMinCol);
      const cInd = pickCol(hdrMap, [/indikator|item|aspek|penyelarasan/], rightMinCol + 1);
      const cStd = pickCol(hdrMap, [/std|standar/], rightMinCol + 2);
      const cAct = pickCol(hdrMap, [/achievement|aktual|actual/], rightMinCol + 4);
      const cIdx = pickCol(hdrMap, [/indeks/], rightMinCol + 6);
      const cNote = pickCol(hdrMap, [/catatan|keterangan/], rightMinCol + 9);

      const mNumRaw = parseMonthNumber(cellText(wb, ws, r, cBulan));
      if (mNumRaw) curMonth5 = mNumRaw;
      if (!curMonth5) continue;
      const indName = cellText(wb, ws, r, cInd);
      if (!indName || /^indikator/i.test(indName)) continue;

      const mKey = MONTHS[curMonth5 - 1];
      const idxRaw = cellNumber(wb, ws, r, cIdx);
      const actTxt = cellText(wb, ws, r, cAct);
      const stdTxt = cellText(wb, ws, r, cStd);
      const note = cellText(wb, ws, r, cNote);
      const idxVal: 0 | 1 | null =
        idxRaw === 0 || idxRaw === 1
          ? (idxRaw as 0 | 1)
          : actTxt
          ? /\b(sesuai|ok|selesai|terpenuhi|lengkap)\b|100%/i.test(actTxt)
            ? 1
            : null
          : null;

      const subRow: RtlAlignmentSubRow = {
        id: `rtl-align-${mKey}-${r}`,
        indicator:
          RTL_SH_ALIGNMENT_DEFAULT_INDICATORS.find((d) => d.toLowerCase() === indName.toLowerCase()) ||
          indName,
        standard: stdTxt || 'Sesuai',
        achievement: actTxt,
        actual: actTxt,
        index: idxVal,
        note: note || undefined,
      };
      months[mKey].rtlSectionHead = {
        ...(months[mKey].rtlSectionHead || {}),
        alignmentSubRows: [...(months[mKey].rtlSectionHead?.alignmentSubRows || []), subRow],
      };
      if (idxVal !== null) alignmentCount++;
    }
  }

  // Flag blank Sem 2 cost months if closed projects exist in that month but 0 projects have evaluated costIndex
  MONTHS.forEach((mKey, mIdx) => {
    const ym = `${year}-${String(mIdx + 1).padStart(2, '0')}`;
    const mProjs = projects.filter((p) => p.ippMonth === ym);
    if (mProjs.length > 0) {
      const hasAnyCost = mProjs.some(
        (p) => p.rtlMeta?.costIndex === 0 || p.rtlMeta?.costIndex === 1
      );
      if (!hasAnyCost && mIdx >= 6) {
        months[mKey].rtlSectionHead = {
          ...(months[mKey].rtlSectionHead || {}),
          projectCostBlankSlot: true,
        };
      }
    }
  });

  const populatedAuditQuarters = (['Jan', 'Apr', 'Jul', 'Oct'] as const).filter(
    (m) =>
      months[m]?.rtlSectionHead?.auditEntry?.actual !== null &&
      months[m]?.rtlSectionHead?.auditEntry?.actual !== undefined
  ).length;

  return {
    format: 'rtl-section-head',
    metadata,
    projects,
    onGoingProjects,
    months,
    scorecardTotals,
    scorecardBehaviorPopulated,
    projectCostCount,
    culinaryCount,
    alignmentCount,
    populatedAuditQuarters,
    warnings,
  };
}
