import ExcelJS from 'exceljs';

/**
 * Shared dynamic header-based column detection for all IPP/KPI Excel importers
 * (MTPP Staff, IMP Staff, NPL Staff, RTL Staff, Section Head MTPP/NPL, Section Head RTL).
 *
 * Scans table header rows (single or 2-row merged headers) and maps logical field names
 * to 1-based Excel column numbers, always falling back to the section's official template
 * column index if a header cell is missing or blank.
 */

export interface HeaderFieldSpec<K extends string> {
  key: K;
  patterns: RegExp[];
  fallback: number;
  /** Optional negative regex patterns that disqualify a header cell from matching this field */
  exclude?: RegExp[];
}

export interface HeaderScanOptions {
  /** First column to inspect (1-based, default 1) */
  minCol?: number;
  /** Last column to inspect (1-based, default 20) */
  maxCol?: number;
  /** Optional second header row directly below (for 2-row merged headers) */
  subHeaderRow?: number;
}

function extractPlainHeaderText(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) return '';
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined) {
      return extractPlainHeaderText(obj.result);
    }
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText
        .map((seg) => (seg && typeof seg === 'object' ? String((seg as { text?: unknown }).text ?? '') : ''))
        .join('');
    }
    if ('text' in obj && typeof obj.text === 'string') {
      return obj.text;
    }
    return '';
  }
  return String(raw);
}

/**
 * Normalizes a header cell label into compact lowercase single-spaced text.
 */
export function normalizeHeaderLabel(raw: unknown): string {
  return extractPlainHeaderText(raw)
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Reads header labels for each column in [minCol..maxCol] on `headerRow`
 * (optionally combining with `subHeaderRow` when tables use 2-row headers).
 */
export function readHeaderLabels(
  ws: ExcelJS.Worksheet,
  headerRow: number,
  options: HeaderScanOptions = {}
): Map<number, string> {
  const minCol = options.minCol ?? 1;
  const maxCol = Math.min(options.maxCol ?? 20, Math.max(ws.columnCount || 20, options.maxCol ?? 20));
  const labels = new Map<number, string>();

  for (let c = minCol; c <= maxCol; c++) {
    const top = normalizeHeaderLabel(ws.getCell(headerRow, c).value);
    const sub =
      options.subHeaderRow && options.subHeaderRow > headerRow
        ? normalizeHeaderLabel(ws.getCell(options.subHeaderRow, c).value)
        : '';
    const combined = sub && sub !== top ? `${top} ${sub}`.trim() : top;
    if (combined) {
      labels.set(c, combined);
    }
  }
  return labels;
}

/**
 * Resolves logical column positions from a detected header row using ordered regex patterns.
 * Guarantees deterministic matching and avoids assigning the same column to two different
 * semantic fields unless explicitly left to fallback.
 */
export function resolveHeaderColumns<K extends string>(
  ws: ExcelJS.Worksheet,
  headerRow: number,
  specs: readonly HeaderFieldSpec<K>[],
  options: HeaderScanOptions = {}
): Record<K, number> {
  const labels = readHeaderLabels(ws, headerRow, options);
  const result = {} as Record<K, number>;
  const claimedCols = new Set<number>();

  // Pass 1: exact / high-confidence matches against unclaimed header cells
  for (const spec of specs) {
    let matchedCol: number | null = null;
    for (const pat of spec.patterns) {
      for (const [col, label] of labels.entries()) {
        if (claimedCols.has(col)) continue;
        if (spec.exclude && spec.exclude.some((ex) => ex.test(label))) continue;
        if (pat.test(label)) {
          matchedCol = col;
          break;
        }
      }
      if (matchedCol !== null) break;
    }
    if (matchedCol !== null) {
      result[spec.key] = matchedCol;
      claimedCols.add(matchedCol);
    } else {
      result[spec.key] = spec.fallback;
    }
  }

  return result;
}

/**
 * Checks whether a given row looks like an IPP detail table column header row
 * (even when columns are shifted, reordered, or renamed with common Indonesian/English aliases).
 */
export function isLikelyDetailHeaderRow(
  ws: ExcelJS.Worksheet,
  rowNum: number,
  minCol = 1,
  maxCol = 16
): boolean {
  const labels = readHeaderLabels(ws, rowNum, { minCol, maxCol });
  if (labels.size < 3) return false;

  let hasNo = false;
  let hasIndicatorOrProject = false;
  let hasHeaderKeywordCount = 0;

  for (const label of labels.values()) {
    if (/^no\.?$/.test(label)) {
      hasNo = true;
      hasHeaderKeywordCount++;
    } else if (
      /\b(indikator|indicator|nama\s*project|project|dokumen|uraian|kegiatan|aktivitas|sampel|kaizen|improvement|judul|menu|output)\b/.test(
        label
      )
    ) {
      hasIndicatorOrProject = true;
      hasHeaderKeywordCount++;
    } else if (
      /\b(pic|bulan|periode|kuartal|standard|std|target|achievement|actual|aktual|hasil|status|revisi|%-?ach|ach|indeks|index|rata-?rata|act\s*performance|keterangan|catatan|goals|section|budget|biaya)\b/.test(
        label
      )
    ) {
      hasHeaderKeywordCount++;
    }
  }

  return (hasNo && hasHeaderKeywordCount >= 3) || (hasIndicatorOrProject && hasHeaderKeywordCount >= 4);
}

/**
 * Common reusable pattern sets for IPP detail table columns across all sections.
 */
export const IPP_HEADER_PATTERNS = {
  no: [/^no\.?$/i, /\bno\b/i],
  goals: [/^goals\b/i, /\bgoals\s*\(/i, /\bsection\b/i, /\bgroup\b/i],
  indicator: [
    /\bnama\s*project\b/i,
    /\bnama\s*dokumen\b/i,
    /\bjudul\b/i,
    /\buraian\b/i,
    /\bindikator\b/i,
    /\bindicator\b/i,
    /\bproject\s*\/\s*(sampel|tahapan|indikator|uji)\b/i,
    /\bdokumen\b/i,
    /\baktivitas\b/i,
    /\bkegiatan\b/i,
    /\boutput\b/i,
    /\bkaizen\b/i,
    /\bproject\b/i,
  ],
  pic: [/^pic\b/i, /\bpic\b/i, /\bpersonil\b/i, /\bowner\b/i, /\btipe\b/i, /\bjenis\b/i, /\btahapan\b/i, /\batribut\b/i],
  target: [
    /\bstandard\s*\/\s*target\b/i,
    /\bstd\s*\/\s*target\b/i,
    /\btarget\b/i,
    /\bstandard\b/i,
    /\bstandar\b/i,
    /\bstd\b/i,
    /\bbudget\b/i,
    /\bmax\s*revisi\b/i,
    /\bhari\s*kerja\b/i,
  ],
  month: [
    /^bulan\b/i,
    /^periode\b/i,
    /^kuartal\b/i,
    /^month\b/i,
    /^quarter\b/i,
    /\bbulan\b/i,
    /\bperiode\b/i,
    /\bkuartal\b/i,
    /\bmonth\b/i,
    /\bquarter\b/i,
  ],
  actual: [
    /^achievement$/i,
    /^ach\.?$/i,
    /\bachievement\s*\(/i,
    /\bactual\b/i,
    /\baktual\b/i,
    /\bhasil\s*uji\b/i,
    /\bhasil\b/i,
    /\bclosed\s*project\b/i,
    /\bjml\s*revisi\b/i,
    /\brevisi\b/i,
    /\bstatus\b/i,
    /\bbesaran\s*biaya\b/i,
    /\bkomplain\b/i,
    /\bcomplain\b/i,
    /\bachievement\b/i,
  ],
  pctAch: [/%-?\s*ach/i, /\bpct\b/i, /%\s*pencapaian/i],
  index: [/^indeks\b/i, /^index\b/i, /\bindeks\b/i, /\bindex\b/i],
  monthlyAvg: [/\brata-?rata\b/i, /\bachievement\s*per\s*(bulan|kuartal)\b/i],
  ytd: [/\bact\s*performance\b/i, /\bytd\b/i],
  note: [/\bketerangan\b/i, /\bcatatan\b/i, /\bnote\b/i, /\bremark\b/i, /\bkeputusan\b/i],
} as const;

export const IPP_HEADER_EXCLUDES = {
  month: [/per\s*(bulan|kuartal)/i, /rata-?rata/i, /achievement/i],
  actual: [/%-?\s*ach/i, /per\s*(bulan|kuartal)/i],
  index: [/rata-?rata/i],
} as const;
