import ExcelJS from 'exceljs';
import {
  Complexity,
  Project,
  ProjectExtendRecord,
  SLA_STEPS,
  Status,
  WorkSection,
} from './types';
import {
  applyExcelImport,
  ExcelImportMode,
  extractPICs,
  extractYearFromDate,
  isValidISODate,
  normalizeProject,
  resolveProjectStatusForActiveDelay,
} from './utils';
import { buildTimelineWorkbook } from './exportUtils';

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

export interface ExcelImportSummary {
  total: number;
  mainCount: number;
  additionalCount: number;
  completedCount: number;
  onGoingCount: number;
  holdCount: number;
  overdueCount: number;
  extendRowCount: number;
  commentCount: number;
}

export interface ExcelImportResult {
  ok: true;
  detectedFormat: 'timeline_sla' | 'flat_table';
  sheetNames: string[];
  projects: Project[];
  summary: ExcelImportSummary;
  fixedTypos: FixedDateTypo[];
  warnings: string[];
}

export interface ExcelImportError {
  ok: false;
  error: string;
}

const MONTHS_ID_EN: Record<string, string> = {
  jan: '01',
  januari: '01',
  january: '01',
  feb: '02',
  februari: '02',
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
  november: '11',
  dec: '12',
  des: '12',
  desember: '12',
  december: '12',
};

const STAGE_COL_MAPPING: Array<{ col: number; idx: number; label: string; isPt2?: boolean }> = [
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

function cellRawValue(cell: ExcelJS.Cell): unknown {
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v instanceof Date) return v;
    if ('result' in v && (v as ExcelJS.CellFormulaValue).result !== undefined) {
      return (v as ExcelJS.CellFormulaValue).result;
    }
    if ('richText' in v && Array.isArray((v as ExcelJS.CellRichTextValue).richText)) {
      return (v as ExcelJS.CellRichTextValue).richText.map((rt) => rt.text).join('');
    }
    if ('text' in v && typeof (v as ExcelJS.CellHyperlinkValue).text === 'string') {
      return (v as ExcelJS.CellHyperlinkValue).text;
    }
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

export function parseFlexibleDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (raw instanceof Date) {
    return formatDateUTC(raw);
  }
  if (typeof raw === 'number' && raw > 25000 && raw < 70000) {
    // Excel serial date (epoch 1899-12-30)
    const ms = Math.round((raw - 25569) * 86400 * 1000);
    return formatDateUTC(new Date(ms));
  }
  const str = String(raw).trim();
  if (!str) return '';
  if (isValidISODate(str as unknown)) return str.slice(0, 10);

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const mon = dmy[2].padStart(2, '0');
    const yr = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    const candidate = `${yr}-${mon}-${day}`;
    if (isValidISODate(candidate as unknown)) return candidate;
  }

  // Pure text date or short actual-date comment: "8 Jun 26", "actual : 13 Agustus 2026", "21 Apr  26"
  // Anchored so long multi-entry strings (e.g. shelf-life schedules in S7) are NOT misparsed as a single date.
  const textMatch = str.match(/^(?:actual\s*:?\s*)?(\d{1,2})\s+([A-Za-z]+)\s+(\d{2,4})$/i);
  if (textMatch) {
    const day = textMatch[1].padStart(2, '0');
    const mon = MONTHS_ID_EN[textMatch[2].toLowerCase()];
    if (mon) {
      const yr = textMatch[3].length === 2 ? `20${textMatch[3]}` : textMatch[3];
      const candidate = `${yr}-${mon}-${day}`;
      if (isValidISODate(candidate as unknown)) return candidate;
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
      // Bright green (#21EC12, #00FF00, #92D050, etc.) -> Completed
      if (g >= 150 && g > r + 40 && g > b + 40) {
        return 'Completed';
      }
      // Gray tones (#D9D9D9, #7F7F7F, #BFBFBF, #A6A6A6, etc.) -> Hold/Cancel
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      if (spread <= 20 && r >= 80 && r <= 230) {
        return 'Hold/Cancel';
      }
    }
  }

  // Excel theme white + negative tint (e.g. theme 0 with tint -0.15 or -0.5 -> gray Hold/Cancel)
  const themeColor = fg as { theme?: number; tint?: number };
  if (
    typeof themeColor.theme === 'number' &&
    themeColor.theme === 0 &&
    typeof themeColor.tint === 'number' &&
    themeColor.tint <= -0.1
  ) {
    return 'Hold/Cancel';
  }

  return 'On-Going';
}

function normalizeComplexity(rawText: string, cell?: ExcelJS.Cell): Complexity {
  const upper = rawText.toUpperCase().trim();
  if (upper.includes('HEAVY')) return 'Heavy';
  if (upper.includes('EASY')) return 'Easy';
  if (upper.includes('MED')) return 'Medium'; // also catches MEDIIUM typo

  // Fallback: inspect fill color on Column B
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

function inferGroupKeyFromCode(code: string, sheetType: 'MAIN' | 'ADDITIONAL', currentGroupLabel: string): string {
  const upper = code.toUpperCase();
  if (upper.includes('MTADD')) return 'MTADD';
  if (upper.includes('PACKADD')) return 'PACKADD';
  if (upper.includes('NUTFACTS')) return 'NUTFACTS';
  if (upper.includes('-PACK-') && !upper.includes('PACKADD')) return 'PACK';
  if (upper.includes('-MTP-')) return 'MTP';
  if (currentGroupLabel) {
    if (currentGroupLabel.toUpperCase().includes('CUTLERY') || currentGroupLabel.toUpperCase().includes('PACKAGING')) {
      return sheetType === 'MAIN' ? 'PACK' : 'PACKADD';
    }
    if (currentGroupLabel.toUpperCase().includes('NUTRITION')) return 'NUTFACTS';
  }
  return sheetType === 'MAIN' ? 'MTP' : 'MTADD';
}

function normalizePicList(rawPic: string): string {
  const tokens = extractPICs(rawPic.replace(/\r?\n/g, ','));
  return Array.from(new Set(tokens)).join(', ');
}

function parseTimelineSheet(
  sheet: ExcelJS.Worksheet,
  headerRowNum: number,
  options: ExcelImportOptions,
  fixedTypos: FixedDateTypo[],
  warnings: string[]
): { projects: Project[]; extendRowCount: number; commentCount: number } {
  const sheetNameUpper = sheet.name.toUpperCase();
  const sheetType: 'MAIN' | 'ADDITIONAL' = sheetNameUpper.includes('ADDITIONAL')
    ? 'ADDITIONAL'
    : 'MAIN';

  const projects: Project[] = [];
  let extendRowCount = 0;
  let commentCount = 0;
  let currentGroupLabel = '';
  let lastProject: Project | null = null;
  let lastProjectExtendCounter = 0;

  // Data starts after the 2-row header (headerRowNum + 2)
  const startRow = headerRowNum + 2;
  const maxRow = sheet.rowCount;

  for (let r = startRow; r <= maxRow; r++) {
    const row = sheet.getRow(r);
    const colB = cellText(row.getCell(2));
    const colC = cellText(row.getCell(3));
    const colD = cellText(row.getCell(4));
    const colE = cellText(row.getCell(5));

    // Stop when reaching the Recap block at bottom of sheet
    if (
      colE.toUpperCase().startsWith('PENCAPAIAN PER') ||
      colE.toUpperCase() === 'KATEGORI PROJECT' ||
      colE.toUpperCase() === 'CLOSED PROJECT'
    ) {
      break;
    }

    // Empty row check
    if (!colB && !colC && !colD && !colE) continue;

    // Group divider row (unmerged text in B only, OR horizontally merged B:H / B:D where D/E inherit master B)
    const isMergedGroupHeader =
      Boolean(colB) &&
      ((!colD && !colE) ||
        (colD === colB && colE === colB) ||
        (row.getCell(4).isMerged && row.getCell(4).master.address === row.getCell(2).address));

    if (isMergedGroupHeader) {
      currentGroupLabel = colB;
      continue;
    }

    // Extend row check: directly beneath parent project, E mentions "(extend" OR D matches parent's raw code with extend text in E
    const isExtendRow =
      Boolean(lastProject) &&
      colE.toLowerCase().includes('extend') &&
      (!colD ||
        normalizeCodePrefix(colD, options.targetSection, options.defaultYear, options.normalizeCodePrefix) ===
          lastProject!.kodeProject);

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
      const extHDate = parseFlexibleDate(cellRawValue(row.getCell(8)));
      const cellExtX = row.getCell(24);
      const extXDate =
        cellExtX.isMerged && cellExtX.master.address !== cellExtX.address
          ? ''
          : parseFlexibleDate(cellRawValue(cellExtX));
      const extYDate = parseFlexibleDate(cellRawValue(row.getCell(25)));
      const extDelay = Math.max(0, parseInt(cellText(row.getCell(28)) || '0', 10) || 0);

      for (const sc of STAGE_COL_MAPPING) {
        const cell = row.getCell(sc.col);
        const dt = parseFlexibleDate(cellRawValue(cell));
        const note = readCellNote(cell);
        if (dt) {
          let finalDt = dt;
          if (options.fixObviousYearTypos && sc.idx > 0 && s1Date && dt < s1Date) {
            const bumped = `${options.defaultYear}-${dt.slice(5)}`;
            if (bumped >= s1Date && dt.slice(0, 4) < options.defaultYear) {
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
            lastProject.pt2TargetDate = finalDt;
            if (!extTargetDates[5]) extTargetDates[5] = finalDt;
          } else {
            extTargetDates[sc.idx] = finalDt;
            lastProject.targetDates = { ...(lastProject.targetDates || {}), [sc.idx]: finalDt };
          }
          lastProject.extendedSteps = { ...(lastProject.extendedSteps || {}), [sc.idx]: true };
          if (lastProject.skippedSteps && lastProject.skippedSteps[sc.idx]) {
            delete lastProject.skippedSteps[sc.idx];
          }
          // Keep completed stage actualDates synced to latest extended date unless overridden by an actual-date comment
          const existingComment = lastProject.stageComments?.[sc.idx];
          const hasCommentActual = Boolean(existingComment && parseFlexibleDate(existingComment));
          if (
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
          const parsedAct = parseFlexibleDate(cleanNote);
          if (parsedAct) {
            lastProject.actualDates = {
              ...(lastProject.actualDates as Record<number, string>),
              [sc.idx]: parsedAct,
            };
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

      const newestTarget = extYDate || extHDate;
      if (newestTarget) {
        if (!lastProject.initialTargetDate && lastProject.targetPenyelesaian && lastProject.targetPenyelesaian !== newestTarget) {
          lastProject.initialTargetDate = lastProject.targetPenyelesaian;
        }
        lastProject.targetPenyelesaian = newestTarget;
      }
      if (extDelay > lastProject.delayDays) {
        lastProject.delayDays = extDelay;
      }
      lastProject.status = resolveProjectStatusForActiveDelay(
        lastProject.status,
        lastProject.delayDays
      );
      continue;
    }

    // Must have a project code & name to be a valid project row
    if (!colD || !colE) continue;

    const kodeProject = normalizeCodePrefix(
      colD,
      options.targetSection,
      options.defaultYear,
      options.normalizeCodePrefix
    );
    const namaProject = colE
      .split(/\r?\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .join(' — ');
    const kategori = normalizeComplexity(colB, row.getCell(2));
    const requestBy = cellText(row.getCell(6)) || 'INTERNAL';
    const pic = normalizePicList(cellText(row.getCell(7)));
    const cellAF = row.getCell(32);
    const notes =
      cellAF.isMerged && cellAF.master.address !== cellAF.address ? '' : cellText(cellAF);

    let status = detectStatusFromFill(row.getCell(4));
    if (status === 'On-Going') {
      const altStatus = detectStatusFromFill(row.getCell(5));
      if (altStatus !== 'On-Going') status = altStatus;
    }
    if (options.treatHoldNotesAsHold && /\bhold\s*on\b/i.test(notes)) {
      status = 'Hold/Cancel';
    }

    const rawH = cellRawValue(row.getCell(8));
    const targetHDate = parseFlexibleDate(rawH);
    const targetNote = !targetHDate && typeof rawH === 'string' ? rawH.trim() : '';
    const targetXDate = parseFlexibleDate(cellRawValue(row.getCell(24))) || targetHDate;
    const targetYDate = parseFlexibleDate(cellRawValue(row.getCell(25))) || targetXDate;
    const delayDays = Math.max(0, parseInt(cellText(row.getCell(28)) || '0', 10) || 0);
    status = resolveProjectStatusForActiveDelay(status, delayDays);
    const totalProses = parseInt(cellText(row.getCell(29)) || '0', 10) || 0;
    const actualProses = parseInt(cellText(row.getCell(30)) || '0', 10) || 0;

    // Extract S1..S14 dates, PT2, text cells, and Excel comments
    const targetDates: Record<number, string> = {};
    const stageComments: Record<number, string> = {};
    const commentActualDates: Record<number, string> = {};
    const activeStageSet = new Set<number>();
    let pt2TargetDate: string | undefined;

    const s1Raw = parseFlexibleDate(cellRawValue(row.getCell(9)));

    for (const sc of STAGE_COL_MAPPING) {
      const cell = row.getCell(sc.col);
      const raw = cellRawValue(cell);
      const dt = parseFlexibleDate(raw);
      const note = readCellNote(cell);

      if (dt) {
        let finalDt = dt;
        if (options.fixObviousYearTypos && sc.idx > 0 && s1Raw && dt < s1Raw) {
          const dtYear = dt.slice(0, 4);
          if (dtYear < options.defaultYear) {
            const bumped = `${options.defaultYear}-${dt.slice(5)}`;
            if (bumped >= s1Raw) {
              fixedTypos.push({
                kodeProject,
                stageLabel: sc.label,
                from: dt,
                to: bumped,
              });
              finalDt = bumped;
            }
          }
        }
        activeStageSet.add(sc.idx);
        if (sc.isPt2) {
          pt2TargetDate = finalDt;
          if (!targetDates[5]) targetDates[5] = finalDt;
        } else {
          targetDates[sc.idx] = finalDt;
        }
      } else if (typeof raw === 'string' && raw.trim().length > 0 && raw.trim() !== '-') {
        // Text-valued stage cell (e.g. shelf-life schedule in S7)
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
        const parsedAct = parseFlexibleDate(cleanNote);
        if (parsedAct) {
          commentActualDates[sc.idx] = parsedAct;
        }
      }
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
      if (status === 'Completed') {
        if (totalProses > 0 && actualProses < totalProses) {
          doneCount = Math.max(
            0,
            Math.min(activeIndices.length, Math.round((actualProses / totalProses) * activeIndices.length))
          );
        } else {
          doneCount = activeIndices.length;
        }
      } else if (totalProses > 0) {
        doneCount = Math.max(
          0,
          Math.min(activeIndices.length, Math.round((actualProses / totalProses) * activeIndices.length))
        );
      } else {
        doneCount = Math.min(activeIndices.length, actualProses);
      }
      for (let k = 0; k < doneCount; k++) {
        steps[activeIndices[k]] = true;
      }
    }

    // Populate actualDates
    const actualDates: Record<number, string> = {};
    for (let i = 0; i < SLA_STEPS.length; i++) {
      if (commentActualDates[i]) {
        actualDates[i] = commentActualDates[i];
        if (!skippedSteps[i]) steps[i] = true;
      } else if (options.fillCompletedActualDates && steps[i] && !skippedSteps[i]) {
        if (targetDates[i]) actualDates[i] = targetDates[i];
        else if (targetYDate) actualDates[i] = targetYDate;
      }
    }

    if (status === 'Completed' && targetYDate && activeIndices.length > 0 && options.fillCompletedActualDates) {
      const lastActive = activeIndices[activeIndices.length - 1];
      if (steps[lastActive] && !commentActualDates[lastActive]) {
        if (!actualDates[lastActive] || (delayDays > 0 && actualDates[lastActive] < targetYDate)) {
          actualDates[lastActive] = targetYDate;
        }
      }
    }

    const doneActiveCount = activeIndices.filter((i) => steps[i]).length;
    const progress =
      status === 'Hold/Cancel'
        ? 100
        : activeIndices.length > 0
        ? Math.round((doneActiveCount / activeIndices.length) * 100)
        : status === 'Completed'
        ? 100
        : 0;

    const resolvedYear = extractYearFromDate(targetYDate) || options.defaultYear;

    const proj: Project = normalizeProject({
      id: kodeProject,
      kodeProject,
      namaProject,
      section: options.targetSection,
      sheetGroup: sheetType,
      projectGroup: inferGroupKeyFromCode(kodeProject, sheetType, currentGroupLabel),
      kategori,
      requestBy,
      pic: pic || 'TBD',
      targetPenyelesaian: targetYDate,
      ...(targetXDate && targetXDate !== targetYDate ? { initialTargetDate: targetXDate } : {}),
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
    warnings.push(`Sheet "${sheet.name}" tidak memiliki baris project yang terbaca.`);
  }

  return { projects, extendRowCount, commentCount };
}

function parseFlatSheet(
  sheet: ExcelJS.Worksheet,
  headerRowNum: number,
  options: ExcelImportOptions
): Project[] {
  const headerRow = sheet.getRow(headerRowNum);
  const colIndex = new Map<string, number>();
  headerRow.eachCell((cell, colNumber) => {
    const label = cellText(cell).toLowerCase();
    if (label) colIndex.set(label, colNumber);
  });

  const findCol = (aliases: string[]): number => {
    for (const alias of aliases) {
      for (const [k, idx] of colIndex.entries()) {
        if (k.includes(alias)) return idx;
      }
    }
    return -1;
  };

  const cCode = findCol(['project code', 'kode project', 'kode']);
  const cName = findCol(['project name', 'nama project', 'nama']);
  const cCat = findCol(['complexity', 'kategori']);
  const cReq = findCol(['request by', 'requester']);
  const cPic = findCol(['pic']);
  const cStatus = findCol(['status']);
  const cTarget = findCol(['target date', 'target penyelesaian', 'target']);
  const cDelay = findCol(['delay', 'kemunduran']);
  const cProg = findCol(['prog', 'progress']);
  const cNotes = findCol(['notes', 'catatan']);

  const projects: Project[] = [];
  for (let r = headerRowNum + 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const rawCode = cCode > 0 ? cellText(row.getCell(cCode)) : '';
    const namaProject = cName > 0 ? cellText(row.getCell(cName)) : '';
    if (!rawCode || !namaProject) continue;

    const kodeProject = normalizeCodePrefix(
      rawCode,
      options.targetSection,
      options.defaultYear,
      options.normalizeCodePrefix
    );
    const kategori = cCat > 0 ? normalizeComplexity(cellText(row.getCell(cCat))) : 'Medium';
    const requestBy = cReq > 0 ? cellText(row.getCell(cReq)) || 'INTERNAL' : 'INTERNAL';
    const pic = cPic > 0 ? normalizePicList(cellText(row.getCell(cPic))) || 'TBD' : 'TBD';
    const rawStatus = cStatus > 0 ? cellText(row.getCell(cStatus)).toLowerCase() : '';
    let status: Status = 'On-Going';
    if (rawStatus.includes('comp') || rawStatus.includes('closed')) status = 'Completed';
    else if (rawStatus.includes('hold') || rawStatus.includes('cancel')) status = 'Hold/Cancel';
    else if (rawStatus.includes('overdue')) status = 'Overdue';

    const targetPenyelesaian = cTarget > 0 ? parseFlexibleDate(cellRawValue(row.getCell(cTarget))) : '';
    const delayDays = cDelay > 0 ? Math.max(0, parseInt(cellText(row.getCell(cDelay)) || '0', 10) || 0) : 0;
    const rawProg = cProg > 0 ? parseFloat(cellText(row.getCell(cProg)) || '0') || 0 : 0;
    const progress = status === 'Completed' || status === 'Hold/Cancel' ? 100 : Math.min(100, Math.max(0, Math.round(rawProg)));
    const notes = cNotes > 0 ? cellText(row.getCell(cNotes)) : '';

    const doneSteps = status === 'Completed' ? SLA_STEPS.length : Math.round((progress / 100) * SLA_STEPS.length);
    const steps = Array.from({ length: SLA_STEPS.length }, (_, i) => i < doneSteps);

    projects.push(
      normalizeProject({
        id: kodeProject,
        kodeProject,
        namaProject,
        section: options.targetSection,
        sheetGroup: kodeProject.toUpperCase().includes('ADD') ? 'ADDITIONAL' : 'MAIN',
        kategori,
        requestBy,
        pic,
        targetPenyelesaian,
        year: extractYearFromDate(targetPenyelesaian) || options.defaultYear,
        progress,
        status,
        delayDays,
        notes,
        steps,
        actualDates: {},
      })
    );
  }
  return projects;
}

export async function parseExcelWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  options: ExcelImportOptions
): Promise<ExcelImportResult | ExcelImportError> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as any);
  } catch {
    return {
      ok: false,
      error: 'File Excel tidak dapat dibaca. Pastikan format file adalah .xlsx yang valid.',
    };
  }

  if (workbook.worksheets.length === 0) {
    return { ok: false, error: 'File Excel tidak memiliki worksheet.' };
  }

  const allProjects: Project[] = [];
  const fixedTypos: FixedDateTypo[] = [];
  const warnings: string[] = [];
  const parsedSheets: string[] = [];
  let detectedFormat: 'timeline_sla' | 'flat_table' = 'timeline_sla';
  let extendRowCount = 0;
  let commentCount = 0;

  for (const sheet of workbook.worksheets) {
    // Detect header row (scan rows 1–15)
    let timelineHeaderRow = -1;
    let flatHeaderRow = -1;

    for (let r = 1; r <= Math.min(15, sheet.rowCount); r++) {
      const row = sheet.getRow(r);
      const colDText = cellText(row.getCell(4)).toUpperCase();
      const colEText = cellText(row.getCell(5)).toUpperCase();
      if (colDText.includes('KODE PROJECT') && colEText.includes('NAMA PROJECT')) {
        timelineHeaderRow = r;
        break;
      }
      const rowTexts: string[] = [];
      for (let c = 1; c <= Math.min(15, sheet.columnCount); c++) {
        rowTexts.push(cellText(row.getCell(c)).toUpperCase());
      }
      if (
        (rowTexts.some((t) => t.includes('PROJECT CODE')) || rowTexts.some((t) => t.includes('KODE'))) &&
        (rowTexts.some((t) => t.includes('PROJECT NAME')) || rowTexts.some((t) => t.includes('NAMA PROJECT')))
      ) {
        flatHeaderRow = r;
      }
    }

    if (timelineHeaderRow > 0) {
      detectedFormat = 'timeline_sla';
      parsedSheets.push(sheet.name);
      const res = parseTimelineSheet(sheet, timelineHeaderRow, options, fixedTypos, warnings);
      allProjects.push(...res.projects);
      extendRowCount += res.extendRowCount;
      commentCount += res.commentCount;
    } else if (flatHeaderRow > 0) {
      detectedFormat = 'flat_table';
      parsedSheets.push(sheet.name);
      const flatProjs = parseFlatSheet(sheet, flatHeaderRow, options);
      allProjects.push(...flatProjs);
    }
  }

  if (allProjects.length === 0) {
    return {
      ok: false,
      error:
        'Tidak ditemukan tabel project yang valid. Gunakan file Excel Timeline SLA (kolom KODE PROJECT & NAMA PROJECT) atau unduh Template Excel terlebih dahulu.',
    };
  }

  // Deduplicate within file by kodeProject (keep latest)
  const seen = new Map<string, Project>();
  allProjects.forEach((p) => {
    const key = p.kodeProject.toUpperCase();
    if (seen.has(key)) {
      warnings.push(`Kode duplikat di dalam file (${p.kodeProject}) — baris terakhir digunakan.`);
    }
    seen.set(key, p);
  });
  const deduped = Array.from(seen.values());

  const summary: ExcelImportSummary = {
    total: deduped.length,
    mainCount: deduped.filter((p) => p.sheetGroup === 'MAIN').length,
    additionalCount: deduped.filter((p) => p.sheetGroup === 'ADDITIONAL').length,
    completedCount: deduped.filter((p) => p.status === 'Completed').length,
    onGoingCount: deduped.filter((p) => p.status === 'On-Going').length,
    holdCount: deduped.filter((p) => p.status === 'Hold/Cancel').length,
    overdueCount: deduped.filter((p) => p.status === 'Overdue').length,
    extendRowCount,
    commentCount,
  };

  return {
    ok: true,
    detectedFormat,
    sheetNames: parsedSheets,
    projects: deduped,
    summary,
    fixedTypos,
    warnings,
  };
}

export function buildTemplateWorkbook(section: WorkSection, year: string): ExcelJS.Workbook {
  const yy = year.slice(-2);
  const sampleMain: Project = normalizeProject({
    id: `${section}${yy}-MAIN-01`,
    kodeProject: `${section}${yy}-MAIN-01`,
    namaProject: `CONTOH MAIN PROJECT SECTION ${section}`,
    section,
    sheetGroup: 'MAIN',
    projectGroup: section === 'MTPP' ? 'MTP' : `${section} MAIN`,
    kategori: 'Medium',
    requestBy: 'INTERNAL',
    pic: section === 'LAB' ? 'MUTIA' : section === 'ADM' ? 'RADIT' : 'YUDI',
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
    projectGroup: section === 'MTPP' ? 'MTADD' : `${section} ADDITIONAL`,
    kategori: 'Easy',
    requestBy: 'PROCUREMENT',
    pic: section === 'LAB' ? 'NANDA' : section === 'ADM' ? 'RADIT' : 'NAUFAL',
    targetPenyelesaian: `${year}-03-20`,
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

  return buildTimelineWorkbook([sampleMain, sampleAdd], year, section);
}

export async function downloadExcelTemplate(section: WorkSection, year: string): Promise<void> {
  const wb = buildTemplateWorkbook(section, year);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `TEMPLATE_TIMELINE_SLA_${section}_${year}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
