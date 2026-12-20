import type ExcelJS from 'exceljs';
import {
  CostTrialEntry,
  EmployeeSupportData,
  MonthData,
  Project,
  UserAccount,
} from './types';
import {
  MONTHS,
  diffCalendarDays,
  extractPICs,
  extractYearFromDate,
  getDefaultTargetDates,
  getEffectiveProjectStatus,
  getMonthSupportData,
  isProjectIncludedInPicKPI,
  isValidISODate,
  normalizeActualDates,
  resolveProjectBriefingDate,
  resolveProjectCompletionDate,
  resolveProjectKpiDate,
} from './utils';

export { resolveProjectBriefingDate };

export const IPP_MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const IPP_SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Juni',
  'Juli',
  'Aug',
  'Sept',
  'Okt',
  'Nov',
  'Des',
] as const;

function getMonthNumber(iso?: string): number {
  if (!iso || !isValidISODate(iso)) return 0;
  return Number(iso.slice(5, 7));
}

/**
 * Resolves a valid Excel worksheet name (<= 31 chars, no invalid chars)
 * tailored to the employee's Jabatan/position (e.g. "Sr Staff", "MTPP Section Head").
 */
export function resolveIppSummarySheetName(
  employee?: Pick<UserAccount, 'title' | 'role' | 'picKey'>,
  fallbackPicKey?: string
): string {
  const rawTitle = (employee?.title || '').trim();
  const rawRole = (employee?.role || '').trim();

  let candidate = rawTitle || rawRole || fallbackPicKey || 'Sr Staff';

  // Common R&D long title convention: "Machine, Tools, Plant, Packaging Sr Staff" -> "Sr Staff"
  if (/\bsr\.?\s*staff\b/i.test(candidate) && candidate.length > 31) {
    candidate = 'Sr Staff';
  } else if (/\bsection\s*head\b/i.test(candidate) && candidate.length > 31) {
    candidate = 'Section Head';
  } else if (/\bmanager\b/i.test(candidate) && candidate.length > 31) {
    candidate = 'Manager R&D';
  }

  // Strip invalid Excel worksheet characters: \ / ? * [ ] :
  const sanitized = candidate
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/·/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31)
    .trim();

  return sanitized || 'Sr Staff';
}

export interface ResolvedIppProject {
  project: Project;
  completionDate: string; // YYYY-MM-DD
  completionMonth: number; // 1..12
  completionYear: string;
  initialTargetDate: string; // YYYY-MM-DD
  briefingDate: string; // YYYY-MM-DD
  stdDurationDays: number | null;
  actualDurationDays: number | null;
  timelineIndex: 0 | 1;
  speedIndex: 0 | 1;
  actualDatesMap: Record<number, string>;
  plannedDatesMap: Record<number, string>;
}

/**
 * Resolves actual completion date from highest completed non-skipped stage date,
 * falling back to targetPenyelesaian if stage actualDates are absent.
 * Delegates to the shared canonical helper in `utils.ts`.
 */
export function resolveProjectActualCompletionDate(project: Project): string {
  return resolveProjectCompletionDate(project);
}

/**
 * Selects Closed (Completed + Hold/Cancel) projects belonging to `picKey` within `year`
 * and `1..upToMonth`, grouped by `targetPenyelesaian` month (1:1 with in-app KPI & SupportDataForm),
 * ordered chronologically by target month, completion date, and project code.
 */
export function selectIppProjects(
  projects: Project[],
  picKey: string,
  year: string,
  upToMonth: number
): ResolvedIppProject[] {
  const normPic = picKey.trim().toUpperCase();
  const clampedMonth = Math.max(1, Math.min(12, Math.round(upToMonth || 12)));
  const results: ResolvedIppProject[] = [];

  for (const p of projects) {
    const effectiveStatus = getEffectiveProjectStatus(p);
    if (effectiveStatus !== 'Completed' && effectiveStatus !== 'Hold/Cancel') continue;
    if (!isProjectIncludedInPicKPI(p, normPic)) continue;

    const kpiDate = resolveProjectKpiDate(p);
    if (!kpiDate) continue;

    const completionYear = extractYearFromDate(kpiDate) || p.year || '';
    if (year && year !== 'All' && completionYear !== year) continue;

    const completionMonth = getMonthNumber(kpiDate);
    if (completionMonth < 1 || completionMonth > clampedMonth) continue;

    const completionDate = resolveProjectActualCompletionDate(p) || kpiDate;

    const initialTargetDate =
      p.initialTargetDate && isValidISODate(p.initialTargetDate)
        ? p.initialTargetDate.slice(0, 10)
        : p.targetPenyelesaian && isValidISODate(p.targetPenyelesaian)
        ? p.targetPenyelesaian.slice(0, 10)
        : completionDate;

    const briefingDate = resolveProjectBriefingDate(p);
    const hasExplicitSpeed =
      typeof p.ippSpeedStdDays === 'number' &&
      Number.isFinite(p.ippSpeedStdDays) &&
      typeof p.ippSpeedActualDays === 'number' &&
      Number.isFinite(p.ippSpeedActualDays);
    const stdDurationDays = hasExplicitSpeed
      ? p.ippSpeedStdDays!
      : diffCalendarDays(briefingDate, initialTargetDate);
    const actualDurationDays = hasExplicitSpeed
      ? p.ippSpeedActualDays!
      : diffCalendarDays(briefingDate, completionDate);

    const timelineDiff = diffCalendarDays(initialTargetDate, completionDate);
    const timelineIndex: 0 | 1 = timelineDiff !== null && timelineDiff > 0 ? 0 : 1;

    const speedIndex: 0 | 1 =
      stdDurationDays !== null && actualDurationDays !== null
        ? actualDurationDays <= stdDurationDays
          ? 1
          : 0
        : timelineIndex;

    const actualDatesMap = normalizeActualDates(p.actualDates);
    const defaultTargetDates = getDefaultTargetDates(p.targetPenyelesaian);
    const plannedDatesMap: Record<number, string> = {};
    for (let i = 0; i < 14; i++) {
      const initD = p.initialTargetDates?.[i];
      const targD = p.targetDates?.[i];
      if (initD && isValidISODate(initD)) plannedDatesMap[i] = initD.slice(0, 10);
      else if (targD && isValidISODate(targD)) plannedDatesMap[i] = targD.slice(0, 10);
      else if (actualDatesMap[i] && defaultTargetDates[i] && isValidISODate(defaultTargetDates[i])) {
        plannedDatesMap[i] = defaultTargetDates[i].slice(0, 10);
      }
    }

    results.push({
      project: p,
      completionDate,
      completionMonth,
      completionYear,
      initialTargetDate,
      briefingDate,
      stdDurationDays,
      actualDurationDays,
      timelineIndex,
      speedIndex,
      actualDatesMap,
      plannedDatesMap,
    });
  }

  results.sort((a, b) => {
    if (a.completionMonth !== b.completionMonth) return a.completionMonth - b.completionMonth;
    if (a.completionDate !== b.completionDate) return a.completionDate.localeCompare(b.completionDate);
    return (a.project.kodeProject || '').localeCompare(b.project.kodeProject || '');
  });

  return results;
}

export interface MonthlyCostTrialSummary {
  month: number; // 1..12
  monthName: string;
  total: number;
}

/**
 * Merges user-saved Cost Trial entries for a month with any Completed projects from that month
 * not yet recorded (as blank templates ready for manual input in Excel).
 */
export function buildMonthlyCostTrialBlocks(
  monthData: MonthData | undefined,
  monthProjects: ResolvedIppProject[]
): CostTrialEntry[] {
  const saved: CostTrialEntry[] = (monthData?.costTrials || []).map((entry) => ({
    ...entry,
    materials: entry.materials ? entry.materials.map((m) => ({ ...m })) : [],
  }));

  const coveredCodes = new Set(
    saved.map((e) => (e.projectCode || '').trim().toUpperCase()).filter(Boolean)
  );
  const coveredNames = new Set(
    saved.map((e) => e.projectName.trim().toUpperCase()).filter(Boolean)
  );

  for (const item of monthProjects) {
    const code = (item.project.kodeProject || '').trim().toUpperCase();
    const cleanName = item.project.namaProject.replace(/ — /g, ' ').trim();
    if ((code && coveredCodes.has(code)) || coveredNames.has(cleanName.toUpperCase())) {
      continue;
    }
    saved.push({
      id: `auto-${item.project.id}`,
      projectCode: item.project.kodeProject,
      projectName: cleanName,
      materials: [
        { id: `m1-${item.project.id}`, name: '', qty: '', unit: '', totalPrice: 0, note: '' },
        { id: `m2-${item.project.id}`, name: '', qty: '', unit: '', totalPrice: 0, note: '' },
      ],
    });
  }

  return saved;
}

export function computeMonthlyCostTrialTotals(
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string,
  upToMonth: number
): MonthlyCostTrialSummary[] {
  const ippProjects = selectIppProjects(projects, picKey, year, upToMonth);
  const byMonth = new Map<number, ResolvedIppProject[]>();
  for (const p of ippProjects) {
    const arr = byMonth.get(p.completionMonth) || [];
    arr.push(p);
    byMonth.set(p.completionMonth, arr);
  }

  const summaries: MonthlyCostTrialSummary[] = [];
  for (let m = 1; m <= upToMonth; m++) {
    const mData = getMonthSupportData(manualKPIs, picKey, year, MONTHS[m - 1]);
    const blocks = buildMonthlyCostTrialBlocks(mData, byMonth.get(m) || []);
    let monthSum = 0;
    for (const block of blocks) {
      for (const mat of block.materials) {
        if (typeof mat.totalPrice === 'number' && Number.isFinite(mat.totalPrice)) {
          monthSum += mat.totalPrice;
        }
      }
    }
    summaries.push({
      month: m,
      monthName: IPP_MONTHS_ID[m - 1],
      total: monthSum,
    });
  }
  return summaries;
}

export const SYNERGY_META_SHEET_NAME = '_SYNERGY_META';

export interface SynergyMetaProjectEntry {
  projectId: string;
  kodeProject: string;
  namaProject: string;
  section: string;
  year: string;
  monthKey: string; // YYYY-MM
  picKey: string;
}

const RD_TITLE_ABBREVIATIONS: Record<string, string> = {
  alt: 'alternatif',
  std: 'standar',
  spec: 'spesifikasi',
  spek: 'spesifikasi',
  pkg: 'packaging',
  pack: 'packaging',
  dev: 'development',
  rev: 'revisi',
  prod: 'produksi',
  eq: 'equipment',
  equip: 'equipment',
  mat: 'material',
  supp: 'supplier',
};

function normalizeMetaTitleKey(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/—/g, ' ')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => RD_TITLE_ABBREVIATIONS[tok] || tok)
    .join(' ');
}

function computeMetaTitleSimilarity(a: string, b: string): number {
  const na = normalizeMetaTitleKey(a);
  const nb = normalizeMetaTitleKey(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const compactA = na.replace(/\s+/g, '');
  const compactB = nb.replace(/\s+/g, '');
  if (compactA === compactB) return 0.98;
  if (na.includes(nb) || nb.includes(na) || compactA.includes(compactB) || compactB.includes(compactA)) {
    return Math.max(0.76, Math.min(compactA.length, compactB.length) / Math.max(compactA.length, compactB.length));
  }
  const tokensA = new Set(na.split(' ').filter((t) => t.length >= 2));
  const tokensB = new Set(nb.split(' ').filter((t) => t.length >= 2));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let overlap = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) overlap++;
  });
  const dice = (2 * overlap) / (tokensA.size + tokensB.size);
  const containment = overlap / Math.min(tokensA.size, tokensB.size);
  return Math.max(dice, containment >= 0.8 ? containment * 0.85 : 0);
}

/**
 * Embeds a `veryHidden` `_SYNERGY_META` worksheet mapping exported IPP rows back to their
 * canonical Project Hub `id` & `kodeProject`, so round-trip re-imports never create duplicates
 * even if the user edits project titles in Excel.
 */
export function writeSynergyMetaSheet(
  workbook: ExcelJS.Workbook,
  entries: SynergyMetaProjectEntry[]
): void {
  const existing = workbook.getWorksheet(SYNERGY_META_SHEET_NAME);
  if (existing) {
    workbook.removeWorksheet(existing.id);
  }
  const ws = workbook.addWorksheet(SYNERGY_META_SHEET_NAME, {
    state: 'veryHidden',
  });
  ws.addRow(['projectId', 'kodeProject', 'namaProject', 'section', 'year', 'monthKey', 'picKey']);
  const seenIds = new Set<string>();
  for (const entry of entries) {
    const id = String(entry.projectId || '').trim();
    const kode = String(entry.kodeProject || '').trim();
    const nama = String(entry.namaProject || '').trim();
    if (!id || !kode || seenIds.has(id)) continue;
    seenIds.add(id);
    ws.addRow([
      id,
      kode,
      nama,
      String(entry.section || '').trim(),
      String(entry.year || '').trim(),
      String(entry.monthKey || '').trim(),
      String(entry.picKey || '').trim().toUpperCase(),
    ]);
  }
}

function readMetaCellString(cellValue: unknown): string {
  if (cellValue === null || cellValue === undefined) return '';
  if (typeof cellValue === 'string') return cellValue.trim();
  if (typeof cellValue === 'number' || typeof cellValue === 'boolean') return String(cellValue).trim();
  if (typeof cellValue === 'object') {
    const obj = cellValue as { richText?: { text?: string }[]; text?: string; result?: unknown };
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((r) => r.text || '').join('').trim();
    }
    if (typeof obj.text === 'string') return obj.text.trim();
    if (obj.result !== undefined && obj.result !== null) return String(obj.result).trim();
  }
  return '';
}

/**
 * Reads canonical Project Hub identity rows from the hidden `_SYNERGY_META` sheet if present.
 */
export function readSynergyMetaSheet(workbook: ExcelJS.Workbook): SynergyMetaProjectEntry[] {
  const ws = workbook.worksheets.find(
    (s) => s.name.trim().toUpperCase() === SYNERGY_META_SHEET_NAME
  );
  if (!ws) return [];
  const entries: SynergyMetaProjectEntry[] = [];
  const maxRow = ws.rowCount || 0;
  for (let r = 2; r <= maxRow; r++) {
    const row = ws.getRow(r);
    const projectId = readMetaCellString(row.getCell(1).value);
    const kodeProject = readMetaCellString(row.getCell(2).value);
    const namaProject = readMetaCellString(row.getCell(3).value);
    const section = readMetaCellString(row.getCell(4).value);
    const year = readMetaCellString(row.getCell(5).value);
    const monthKey = readMetaCellString(row.getCell(6).value);
    const picKey = readMetaCellString(row.getCell(7).value).toUpperCase();
    if (!projectId || !kodeProject) continue;
    entries.push({ projectId, kodeProject, namaProject, section, year, monthKey, picKey });
  }
  return entries;
}

/**
 * Resolves the canonical Project Hub identity from `_SYNERGY_META` for an imported IPP row.
 * Survives minor title edits in Excel without creating a duplicate synthetic `ipp-*` project.
 */
export function matchSynergyMetaEntry(
  entries: SynergyMetaProjectEntry[],
  usedIds: Set<string>,
  namaProject: string,
  monthKey?: string
): SynergyMetaProjectEntry | null {
  if (!entries.length || !namaProject.trim()) return null;
  const targetKey = normalizeMetaTitleKey(namaProject);
  const cleanMonth = (monthKey || '').trim();

  // 1. Exact normalized title + same month
  if (cleanMonth) {
    const exactMonth = entries.find(
      (e) =>
        !usedIds.has(e.projectId) &&
        e.monthKey === cleanMonth &&
        normalizeMetaTitleKey(e.namaProject) === targetKey
    );
    if (exactMonth) {
      usedIds.add(exactMonth.projectId);
      return exactMonth;
    }
  }

  // 2. Exact normalized title (any month)
  const exactAny = entries.find(
    (e) => !usedIds.has(e.projectId) && normalizeMetaTitleKey(e.namaProject) === targetKey
  );
  if (exactAny) {
    usedIds.add(exactAny.projectId);
    return exactAny;
  }

  // 3. Resilient fuzzy match for slightly edited titles in exported IPP workbook
  let best: { entry: SynergyMetaProjectEntry; score: number } | null = null;
  for (const e of entries) {
    if (usedIds.has(e.projectId)) continue;
    const sim = computeMetaTitleSimilarity(namaProject, e.namaProject);
    const sameMonth = Boolean(cleanMonth && e.monthKey === cleanMonth);
    const threshold = sameMonth ? 0.72 : 0.85;
    if (sim >= threshold) {
      const score = sim + (sameMonth ? 0.05 : 0);
      if (!best || score > best.score) {
        best = { entry: e, score };
      }
    }
  }

  if (best) {
    usedIds.add(best.entry.projectId);
    return best.entry;
  }
  return null;
}

