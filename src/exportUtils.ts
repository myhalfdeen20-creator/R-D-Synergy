import ExcelJS from 'exceljs';
import {
  EmployeeSupportData,
  Project,
  ProjectSheetGroup,
  Role,
  Section,
  SLA_STEPS,
  UserAccount,
} from './types';
import {
  MONTHS,
  extractPICs,
  extractYearFromDate,
  getEffectiveProjectStatus,
  getMonthSupportData,
  getWibTodayISO,
  isValidISODate,
} from './utils';
import {
  getProjectSheetGroupLabel,
  getSection10HeaderRow9,
  getSectionExcelMetadata,
  normalizeCodeSuffix,
  resolveSection10RowHeight,
  SECTION10_COL_WIDTHS_ADDITIONAL,
  SECTION10_COL_WIDTHS_MAIN,
  SECTION10_GROUP_HEIGHTS,
  SECTION10_HEADER_ROW10,
  SECTION10_SHARED_AF_PAIRS,
} from './excelSpec';
import { classifySheetGroup } from './utils/dashboardAnalytics';
import { buildUnifiedEmployeeMonthlyKPI } from './utils/unifiedKpi';
import { getUserByPicKey, isRegisteredPic, isUserActive } from './auth/users';
import { sanitizeWorkbookForExport } from './utils/excelSanitize';

export interface TimelineExportContext {
  manualKPIs?: Record<string, EmployeeSupportData>;
  teamUsers?: UserAccount[];
  currentUser?: UserAccount | null;
  cutoffDate?: Date;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const GROUP_TITLES: Record<string, string> = {
  MTP: 'OPTIMALISASI MESIN, TOOLS, IMPROVEMENT STORE DAN PLANT',
  PACK: 'ALTERNATIF CUTLERY/STUDY PACKAGING',
  MTADD: 'MESIN, TOOLS, IMPROVEMENT STORE DAN PLANT',
  PACKADD: 'PACKAGING (ALTERNATIF/STUDY/TRIAL)',
  NUTFACTS: 'NUTRITION FACTS & MATRIKS ALLERGEN',
  'A. PRODUCT IMPROVEMENT': 'A. PRODUCT IMPROVEMENT',
  'C. ADDITIONAL PANEL MENU INNOVATION (MI)': 'C. ADDITIONAL PANEL MENU INNOVATION (MI)',
};

const MONTHS_ID = [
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

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

const TOTAL_ROW_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'medium', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'double', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

const DATE_NUM_FMT = 'dddd, dd mmmm yyyy';
const SHORT_DATE_NUM_FMT = 'dd-mmm-yy';

function colIndexToLetter(col: number): string {
  let letter = '';
  let n = col;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function isoToExcelDate(iso?: string): Date | null {
  if (!iso || !isValidISODate(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function solidFill(argb: string): ExcelJS.Fill {
  return {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb },
  };
}

function inferProjectGroup(p: Project, sheetType: ProjectSheetGroup): string {
  if (p.projectGroup && p.projectGroup.trim()) return p.projectGroup.trim().toUpperCase();
  const code = (p.kodeProject || '').toUpperCase();
  if (p.section === 'MTPP') {
    if (sheetType === 'MAIN') {
      if (code.includes('-PACK-') && !code.includes('PACKADD')) return 'PACK';
      return 'MTP';
    }
    if (code.includes('PACKADD')) return 'PACKADD';
    if (code.includes('NUTFACTS')) return 'NUTFACTS';
    return 'MTADD';
  }
  if (sheetType === 'ADDITIONAL_PANEL_MI') {
    return 'C. ADDITIONAL PANEL MENU INNOVATION (MI)';
  }
  const meta = getSectionExcelMetadata(p.section);
  return sheetType === 'MAIN' ? meta.mainGroupLabel : meta.additionalGroupLabel;
}

function resolveGroupTitle(groupKey: string): string {
  return GROUP_TITLES[groupKey] || groupKey;
}

function getStageColNumber(stageIdx: number): number {
  // B=2..H=8, I=9(S1), J=10(S2), K=11(S3), L=12(S4), M=13(S5), N=14(S6a), O=15(S6b), P=16(S7)..W=23(S14)
  return stageIdx <= 5 ? 9 + stageIdx : 10 + stageIdx;
}

function getCategoryStyle(kategori: Project['kategori']): { fill: ExcelJS.Fill; fontColor: string } {
  if (kategori === 'Heavy') return { fill: solidFill('FFFF0000'), fontColor: 'FFFFFFFF' };
  if (kategori === 'Medium') return { fill: solidFill('FF002060'), fontColor: 'FFFFFFFF' };
  return { fill: solidFill('FFF24FBD'), fontColor: 'FFFFFFFF' };
}

function mapStatusToExcelLabel(status: Project['status']): 'CLOSED' | 'ON GOING' | 'CANCEL/HOLD' {
  if (status === 'Completed') return 'CLOSED';
  if (status === 'Hold/Cancel') return 'CANCEL/HOLD';
  return 'ON GOING';
}

function getStatusRowFill(status: Project['status']): ExcelJS.Fill | null {
  if (status === 'Completed') return solidFill('FF21EC12');
  if (status === 'Hold/Cancel') return solidFill('FFD9D9D9');
  return null;
}

function getStatusBadgeFill(status: Project['status']): ExcelJS.Fill {
  if (status === 'Completed') return solidFill('FF21EC12');
  if (status === 'Hold/Cancel') return solidFill('FFD9D9D9');
  return solidFill('FFFFF2CC');
}

function formatExcelNote(comment: string): string {
  const trimmed = comment.trim();
  if (!trimmed) return '';
  return trimmed;
}

function resolveFirstScheduledStageCol(
  stageTargetDates: Record<number, string>
): { colLetter: string; date: Date | null } {
  const s1 = isoToExcelDate(stageTargetDates[0]);
  if (s1) return { colLetter: 'I', date: s1 };
  for (let sIdx = 1; sIdx < SLA_STEPS.length; sIdx++) {
    const dt = isoToExcelDate(stageTargetDates[sIdx]);
    if (dt) {
      return { colLetter: colIndexToLetter(getStageColNumber(sIdx)), date: dt };
    }
  }
  return { colLetter: 'I', date: null };
}

interface ProjectSheetSummaryRef {
  sheetType: ProjectSheetGroup;
  sheetName: string;
  totalRow: number;
  closedRow: number;
  ongoingRow: number;
  cancelRow: number;
  grandTotal: number;
  closedTotal: number;
  ongoingTotal: number;
  holdTotal: number;
}

function buildStandardProjectSheet(
  workbook: ExcelJS.Workbook,
  sheetType: ProjectSheetGroup,
  sheetProjects: Project[],
  displayYear: string,
  sectionScope: Section,
  cutoffDate: Date
): ProjectSheetSummaryRef {
  const isMain = sheetType === 'MAIN';
  const isPanelMi = sheetType === 'ADDITIONAL_PANEL_MI';
  const sheetName = isMain
    ? `MAIN PROJECT ${displayYear}`
    : isPanelMi
    ? 'ADDITIONAL PANEL MI'
    : 'ADDITIONAL PROJECT';
  const baseFontSize = isMain ? 14 : 12;
  const meta = getSectionExcelMetadata(sectionScope);

  const tabColorArgb = isMain ? 'FFFF0000' : isPanelMi ? 'FF7030A0' : 'FF002060';

  const sheet = workbook.addWorksheet(sheetName, {
    properties: {
      tabColor: { argb: tabColorArgb },
    },
    views: [{ state: 'frozen', xSplit: 8, ySplit: 11, zoomScale: 70 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'portrait',
      margins: { left: 0.75, right: 0.75, top: 1, bottom: 1, header: 0.3, footer: 0.3 },
    },
  });

  // Column widths B..AG (33 cols including col A gutter)
  const colWidths = isMain ? SECTION10_COL_WIDTHS_MAIN : SECTION10_COL_WIDTHS_ADDITIONAL;
  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  for (let r = 2; r <= 8; r++) {
    sheet.getRow(r).height = 15.75;
  }

  // Title Block (Rows 2–7)
  const titleFont: Partial<ExcelJS.Font> = {
    name: 'Calibri',
    size: 12,
    bold: true,
    color: { argb: 'FF000000' },
  };
  if (isMain) {
    sheet.mergeCells('B2:D2');
    sheet.mergeCells('B3:D3');
  }
  sheet.getCell('B2').value = 'PT. EKA BOGAINTI';
  sheet.getCell('B2').font = titleFont;
  sheet.getCell('B3').value = isMain ? 'SUB DEPT. PRODUCT RESEARCH' : 'DEPT. PRODUCT RESEARCH';
  sheet.getCell('B3').font = titleFont;

  sheet.getCell('B5').value = isMain
    ? `TIMELINE SLA - PROJECT ${displayYear}`
    : isPanelMi
    ? `TIMELINE SLA - ADDITIONAL PANEL MENU INNOVATION (MI) ${displayYear} (${meta.shortLabel})`
    : `TIMELINE SLA - ADDITIONAL PROJECT ${displayYear} (${meta.shortLabel})`;
  sheet.getCell('B5').font = titleFont;

  const sectionLabelCell = sheet.getCell('B7');
  sectionLabelCell.value = meta.bannerTitle;
  sectionLabelCell.font = titleFont;
  for (let c = 2; c <= 5; c++) {
    sheet.getCell(7, c).fill = solidFill('FFFFFF00');
  }

  // Header Rows 9–10 (B9:AG10)
  sheet.getRow(9).height = isMain ? 40 : 77;
  sheet.getRow(10).height = isMain ? 143 : 80;

  const headerTextsRow9 = getSection10HeaderRow9(isMain);
  Object.entries(headerTextsRow9).forEach(([ref, text]) => {
    sheet.getCell(ref).value = text;
  });
  Object.entries(SECTION10_HEADER_ROW10).forEach(([ref, text]) => {
    sheet.getCell(ref).value = text;
  });

  const verticalHeaderCols = [
    'B', 'C', 'D', 'E', 'F', 'G', 'H',
    'I', 'J', 'K', 'L', 'M', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W',
    'AB', 'AC', 'AD', 'AE', 'AF', 'AG',
  ];
  verticalHeaderCols.forEach((col) => {
    sheet.mergeCells(`${col}9:${col}10`);
  });
  sheet.mergeCells('N9:O9');
  sheet.mergeCells('X9:Y9');
  sheet.mergeCells('Z9:AA9');

  for (let r = 9; r <= 10; r++) {
    for (let c = 2; c <= 33; c++) {
      const cell = sheet.getCell(r, c);
      cell.fill = solidFill('FFCCFFCC');
      cell.font = {
        name: 'Calibri',
        size: baseFontSize,
        bold: true,
        color: { argb: 'FF000000' },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = THIN_BORDER;
    }
  }

  // Group projects preserving order per group
  const orderedGroupKeys: string[] = [];
  const grouped = new Map<string, Project[]>();
  sheetProjects.forEach((p) => {
    const gk = inferProjectGroup(p, sheetType);
    if (!grouped.has(gk)) {
      grouped.set(gk, []);
      orderedGroupKeys.push(gk);
    }
    grouped.get(gk)!.push(p);
  });

  const canonicalOrder = isMain
    ? ['MTP', 'PACK']
    : isPanelMi
    ? ['C. ADDITIONAL PANEL MENU INNOVATION (MI)']
    : ['MTADD', 'PACKADD', 'NUTFACTS'];
  orderedGroupKeys.sort((a, b) => {
    const ia = canonicalOrder.indexOf(a);
    const ib = canonicalOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  // Always render at least 1 group banner & clean empty placeholder row if sheet has 0 projects
  const holdFill = solidFill('FFD9D9D9');
  let currentRow = 11;

  if (orderedGroupKeys.length === 0) {
    const defaultGroupKey = isMain
      ? meta.mainGroupLabel
      : isPanelMi
      ? meta.panelMiGroupLabel || 'C. ADDITIONAL PANEL MENU INNOVATION (MI)'
      : meta.additionalGroupLabel;
    const groupRow = sheet.getRow(currentRow);
    groupRow.height = isMain ? 22 : 28;
    sheet.mergeCells(`B${currentRow}:H${currentRow}`);
    const groupCell = sheet.getCell(currentRow, 2);
    groupCell.value = resolveGroupTitle(defaultGroupKey);
    groupCell.font = {
      name: 'Calibri',
      size: baseFontSize,
      bold: true,
      italic: true,
      color: { argb: 'FF000000' },
    };
    groupCell.alignment = { vertical: 'middle', horizontal: 'left' };
    const groupBg = solidFill(isMain ? 'FFFFF2CC' : 'FFFFCC00');
    for (let c = 2; c <= 33; c++) {
      const cell = sheet.getCell(currentRow, c);
      cell.fill = groupBg;
      cell.border = THIN_BORDER;
    }
    currentRow++;

    // Single blank data slot row 12 so COUNTIFS & Data Validation ranges are always valid
    sheet.getRow(currentRow).height = 28;
    for (let c = 2; c <= 33; c++) {
      sheet.getCell(currentRow, c).border = THIN_BORDER;
    }
    currentRow++;
  }

  orderedGroupKeys.forEach((gk) => {
    const list = grouped.get(gk) || [];
    if (list.length === 0) return;

    // Group Title Row
    const groupRow = sheet.getRow(currentRow);
    groupRow.height = SECTION10_GROUP_HEIGHTS[gk] ?? (isMain ? 22 : 28);
    if (isMain || isPanelMi) {
      sheet.mergeCells(`B${currentRow}:H${currentRow}`);
    } else if (gk === 'NUTFACTS') {
      sheet.mergeCells(`B${currentRow}:D${currentRow}`);
    } else {
      sheet.mergeCells(`B${currentRow}:H${currentRow}`);
    }
    const groupCell = sheet.getCell(currentRow, 2);
    groupCell.value = resolveGroupTitle(gk);
    groupCell.font = {
      name: 'Calibri',
      size: baseFontSize,
      bold: true,
      italic: true,
      color: { argb: 'FF000000' },
    };
    groupCell.alignment = { vertical: 'middle', horizontal: 'left' };

    const groupBg = solidFill(isMain ? 'FFFFF2CC' : 'FFFFCC00');
    for (let c = 2; c <= 33; c++) {
      const cell = sheet.getCell(currentRow, c);
      cell.fill = groupBg;
      cell.border = THIN_BORDER;
    }
    currentRow++;

    let prevRowInfo: { suffix: string; rowNum: number; hasNotes: boolean } | null = null;

    list.forEach((proj, idx) => {
      const baseRowNum = currentRow;
      const codeSuffix = normalizeCodeSuffix(proj.kodeProject);
      const extendsList = proj.extendHistory || [];
      const hasExtends = extendsList.length > 0;

      const row = sheet.getRow(baseRowNum);
      row.height = resolveSection10RowHeight(proj.kodeProject, 'Rencana', proj.notes, isMain);

      const effectiveStatus = getEffectiveProjectStatus(proj, cutoffDate);
      const statusExcelLabel = mapStatusToExcelLabel(effectiveStatus);
      const statusFill = getStatusRowFill(effectiveStatus);
      const statusBadgeFill = getStatusBadgeFill(effectiveStatus);
      const catStyle = getCategoryStyle(proj.kategori);
      const skipped = proj.skippedSteps || {};
      const activeIndices = SLA_STEPS.map((_, i) => i).filter((i) => !skipped[i]);
      const hasScheduledStages =
        (proj.targetDates && Object.keys(proj.targetDates).length > 0) ||
        (proj.stageComments && Object.keys(proj.stageComments).length > 0);
      const totalProses = hasScheduledStages ? activeIndices.length : 0;
      const actualProses = hasScheduledStages
        ? activeIndices.filter((i) => Boolean(proj.steps[i])).length
        : 0;

      const extendCommentTargetIdx = new Map<number, number>();
      if (hasExtends && proj.stageComments) {
        Object.keys(proj.stageComments).forEach((k) => {
          const sIdx = Number(k);
          for (let ei = extendsList.length - 1; ei >= 0; ei--) {
            if (extendsList[ei].targetDates?.[sIdx]) {
              extendCommentTargetIdx.set(sIdx, ei);
              break;
            }
          }
        });
      }

      // B: Kategori (HEAVY #FF0000 / MEDIUM #002060 / EASY #F24FBD, white bold text)
      const cellB = sheet.getCell(baseRowNum, 2);
      cellB.value = proj.kategori.toUpperCase();
      cellB.fill = catStyle.fill;
      cellB.font = {
        name: 'Calibri',
        size: baseFontSize,
        bold: true,
        color: { argb: catStyle.fontColor },
      };
      cellB.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

      // C: No
      const cellC = sheet.getCell(baseRowNum, 3);
      cellC.value = idx + 1;
      cellC.font = { name: 'Calibri', size: baseFontSize };
      cellC.alignment = { vertical: 'middle', horizontal: 'center' };

      // D: Kode Project
      const cellD = sheet.getCell(baseRowNum, 4);
      cellD.value = proj.kodeProject;
      cellD.font = { name: 'Calibri', size: baseFontSize, bold: false };
      cellD.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

      // E: Nama Project
      const cellE = sheet.getCell(baseRowNum, 5);
      cellE.value = proj.namaProject.replace(/ — /g, '\n');
      cellE.font = { name: 'Calibri', size: baseFontSize, bold: true };
      cellE.alignment = {
        vertical: 'middle',
        horizontal: codeSuffix.startsWith('PACK-01 TO') ? 'left' : 'center',
        wrapText: true,
      };

      // F: Request By
      const cellF = sheet.getCell(baseRowNum, 6);
      cellF.value = proj.requestBy || 'INTERNAL';
      cellF.font = { name: 'Calibri', size: baseFontSize, bold: true };
      cellF.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

      // G: PIC
      const cellG = sheet.getCell(baseRowNum, 7);
      cellG.value = proj.pic;
      cellG.font = { name: 'Calibri', size: baseFontSize, bold: true };
      cellG.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

      // H: Target Penyelesaian
      const cellH = sheet.getCell(baseRowNum, 8);
      const initialOrCurrentTarget = proj.initialTargetDate || proj.targetPenyelesaian;
      const targetHDate = isoToExcelDate(initialOrCurrentTarget);
      if (targetHDate) {
        cellH.value = targetHDate;
        cellH.numFmt = DATE_NUM_FMT;
      } else if (proj.targetNote) {
        cellH.value = proj.targetNote;
      } else {
        cellH.value = '';
      }
      cellH.font = { name: 'Calibri', size: baseFontSize };
      cellH.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

      // Status fill on C–H and AC–AF
      if (statusFill) {
        [3, 4, 5, 6, 7, 8, 29, 30, 31, 32].forEach((c) => {
          sheet.getCell(baseRowNum, c).fill = statusFill;
        });
      }

      // I..W: 14 Stages (with N=PT1, O=PT2)
      const emptyStageFill = solidFill(effectiveStatus === 'Hold/Cancel' ? 'FFD9D9D9' : 'FF7F7F7F');
      const stageTargetDates =
        hasExtends && proj.initialTargetDates
          ? { ...(proj.targetDates || {}), ...proj.initialTargetDates }
          : proj.targetDates || {};
      const stageComments = proj.stageComments || {};

      const resolveScheduledStageFill = (sIdx: number): ExcelJS.Fill | null => {
        if (effectiveStatus === 'Completed') return solidFill('FFFBE5D6');
        if (effectiveStatus === 'Hold/Cancel') {
          return proj.steps[sIdx] ? solidFill('FFFBE5D6') : holdFill;
        }
        return proj.steps[sIdx] ? solidFill('FFFBE5D6') : null;
      };

      for (let sIdx = 0; sIdx < SLA_STEPS.length; sIdx++) {
        const colNum = getStageColNumber(sIdx);
        const cell = sheet.getCell(baseRowNum, colNum);
        const isoDate = stageTargetDates[sIdx];
        const comment = stageComments[sIdx];
        const parsedDate = isoToExcelDate(isoDate);
        const stageFill = resolveScheduledStageFill(sIdx);

        if (parsedDate) {
          cell.value = parsedDate;
          cell.numFmt = DATE_NUM_FMT;
          if (stageFill) cell.fill = stageFill;
          if (comment && !extendCommentTargetIdx.has(sIdx)) {
            cell.note = formatExcelNote(comment);
          }
        } else if (comment && !skipped[sIdx]) {
          cell.value = comment;
          if (stageFill) cell.fill = stageFill;
        } else {
          cell.value = '';
          cell.fill = emptyStageFill;
        }
        cell.font = { name: 'Calibri', size: baseFontSize };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

        // PT2 (Column O = col 15) alongside Stage 6 (sIdx === 5)
        if (sIdx === 5) {
          const pt2Cell = sheet.getCell(baseRowNum, 15);
          const pt2Date = isoToExcelDate(proj.pt2TargetDate);
          if (pt2Date) {
            pt2Cell.value = pt2Date;
            pt2Cell.numFmt = DATE_NUM_FMT;
            if (stageFill) pt2Cell.fill = stageFill;
          } else {
            pt2Cell.value = '';
            pt2Cell.fill = emptyStageFill;
          }
          pt2Cell.font = { name: 'Calibri', size: baseFontSize };
          pt2Cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        }
      }

      // X (24): Target Awal, Y (25): Target Perubahan
      const cellX = sheet.getCell(baseRowNum, 24);
      const cellY = sheet.getCell(baseRowNum, 25);
      const xDate = isoToExcelDate(proj.initialTargetDate || proj.targetPenyelesaian);
      const yDate = hasExtends ? xDate : isoToExcelDate(proj.targetPenyelesaian);

      if (xDate) {
        cellX.value = xDate;
        cellX.numFmt = DATE_NUM_FMT;
        if (effectiveStatus === 'Completed') cellX.fill = solidFill('FFFBE5D6');
        else if (effectiveStatus === 'Hold/Cancel') cellX.fill = holdFill;
      } else if (effectiveStatus === 'Hold/Cancel') {
        cellX.fill = holdFill;
      }

      if (yDate) {
        cellY.value = yDate;
        cellY.numFmt = DATE_NUM_FMT;
        if (effectiveStatus === 'Completed') cellY.fill = solidFill('FFFBE5D6');
        else if (effectiveStatus === 'Hold/Cancel') cellY.fill = holdFill;
      } else if (effectiveStatus === 'Hold/Cancel') {
        cellY.fill = holdFill;
      }

      cellX.font = { name: 'Calibri', size: baseFontSize };
      cellX.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cellY.font = { name: 'Calibri', size: baseFontSize };
      cellY.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

      // Z (26): Durasi Awal, AA (27): Durasi Perubahan, AB (28): Kemunduran (Standardized NPL dynamic formulas)
      const cellZ = sheet.getCell(baseRowNum, 26);
      const cellAA = sheet.getCell(baseRowNum, 27);
      const cellAB = sheet.getCell(baseRowNum, 28);

      const { colLetter: startCol, date: startDate } = resolveFirstScheduledStageCol(stageTargetDates);
      const zVal = xDate && startDate ? Math.round((xDate.getTime() - startDate.getTime()) / 86400000) : '';
      const aaVal = yDate && startDate ? Math.round((yDate.getTime() - startDate.getTime()) / 86400000) : '';
      const abVal =
        typeof aaVal === 'number' && typeof zVal === 'number'
          ? Math.max(0, aaVal - zVal)
          : !hasExtends && (proj.delayDays || 0) > 0
          ? proj.delayDays
          : '';

      cellZ.value = {
        formula: `IF(AND(ISNUMBER(X${baseRowNum}),ISNUMBER(${startCol}${baseRowNum})),X${baseRowNum}-${startCol}${baseRowNum},"")`,
        result: zVal,
      };
      cellAA.value = {
        formula: `IF(AND(ISNUMBER(Y${baseRowNum}),ISNUMBER(${startCol}${baseRowNum})),Y${baseRowNum}-${startCol}${baseRowNum},"")`,
        result: aaVal,
      };
      cellAB.value = {
        formula: `IF(AND(ISNUMBER(AA${baseRowNum}),ISNUMBER(Z${baseRowNum})),MAX(0,AA${baseRowNum}-Z${baseRowNum}),"")`,
        result: abVal,
      };

      const baseHasDelay = typeof abVal === 'number' && abVal > 0;
      cellZ.font = { name: 'Calibri', size: baseFontSize };
      cellAA.font = {
        name: 'Calibri',
        size: baseFontSize,
        color: { argb: baseHasDelay ? 'FFFF0000' : 'FF000000' },
      };
      cellAB.font = {
        name: 'Calibri',
        size: baseFontSize,
        bold: baseHasDelay,
        color: { argb: baseHasDelay ? 'FFFF0000' : 'FF000000' },
      };
      cellZ.alignment = { vertical: 'middle', horizontal: 'center' };
      cellAA.alignment = { vertical: 'middle', horizontal: 'center' };
      cellAB.alignment = { vertical: 'middle', horizontal: 'center' };
      if (effectiveStatus === 'Hold/Cancel') {
        cellZ.fill = holdFill;
        cellAA.fill = holdFill;
        cellAB.fill = holdFill;
      }

      // AC (29): Total Proses, AD (30): Actual Proses, AE (31): Progress (%), AF (32): PROGRESS narasi, AG (33): STATUS PROJECT
      const cellAC = sheet.getCell(baseRowNum, 29);
      const cellAD = sheet.getCell(baseRowNum, 30);
      const cellAE = sheet.getCell(baseRowNum, 31);
      const cellAF = sheet.getCell(baseRowNum, 32);
      const cellAG = sheet.getCell(baseRowNum, 33);

      cellAC.value = totalProses > 0 ? totalProses : 0;
      cellAD.value = totalProses > 0 ? actualProses : 0;
      if (effectiveStatus === 'Hold/Cancel') {
        cellAE.value = {
          formula: `IF(AC${baseRowNum}>0,AD${baseRowNum}/AC${baseRowNum},0)`,
          result: totalProses > 0 ? actualProses / totalProses : 0,
        };
      } else {
        cellAE.value = {
          formula: `IF(AC${baseRowNum}>0,AD${baseRowNum}/AC${baseRowNum},0)`,
          result: totalProses > 0 ? actualProses / totalProses : 0,
        };
      }
      cellAE.numFmt = '0.0%';
      cellAF.value = proj.notes || '';

      cellAG.value = statusExcelLabel;
      cellAG.fill = statusBadgeFill;
      cellAG.font = { name: 'Calibri', size: baseFontSize, bold: true, color: { argb: 'FF000000' } };
      cellAG.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

      [cellAC, cellAD, cellAE].forEach((cell) => {
        cell.font = { name: 'Calibri', size: baseFontSize, bold: cell === cellAE };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });
      cellAF.font = { name: 'Calibri', size: baseFontSize };
      cellAF.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

      for (let c = 2; c <= 33; c++) {
        sheet.getCell(baseRowNum, c).border = THIN_BORDER;
      }

      // Cross-project shared AF merge (MTPP pairs)
      if (
        !hasExtends &&
        prevRowInfo &&
        prevRowInfo.hasNotes &&
        !(proj.notes || '').trim() &&
        SECTION10_SHARED_AF_PAIRS[prevRowInfo.suffix] === codeSuffix
      ) {
        sheet.mergeCells(`AF${prevRowInfo.rowNum}:AF${baseRowNum}`);
        prevRowInfo = null;
      } else if (!hasExtends) {
        prevRowInfo = {
          suffix: codeSuffix,
          rowNum: baseRowNum,
          hasNotes: Boolean((proj.notes || '').trim()),
        };
      } else {
        prevRowInfo = null;
      }

      currentRow++;

      // Write Extend Rows directly below parent (NPL Standardized: non-merged B-G, blank B-D & AC-AE & AG so COUNTIFS never double-counts)
      if (hasExtends) {
        const shortName = proj.namaProject.split(' — ')[0].trim();
        const resolveExtendStageFill = (sIdx: number): ExcelJS.Fill | null => {
          if (effectiveStatus === 'Completed') return solidFill('FFFBE5D6');
          if (effectiveStatus === 'Hold/Cancel') return holdFill;
          return proj.steps[sIdx] ? solidFill('FFFBE5D6') : null;
        };
        const extTargetFill =
          effectiveStatus === 'Completed'
            ? solidFill('FFFBE5D6')
            : effectiveStatus === 'Hold/Cancel'
            ? holdFill
            : null;

        extendsList.forEach((ext, extIdx) => {
          const extRowNum = currentRow;
          const extRow = sheet.getRow(extRowNum);
          extRow.height = resolveSection10RowHeight(
            proj.kodeProject,
            ext.rev || `Extend-${extIdx + 1}`,
            '',
            isMain
          );

          // B, C, D intentionally blank on extend child rows (so COUNTIFS on col B / AG only counts parent rows)
          // E: yellow background + (EXTENDED)
          const extE = sheet.getCell(extRowNum, 5);
          extE.value = `${shortName}\n(${ext.rev || `Extend-${extIdx + 1}`})`;
          extE.fill = solidFill('FFFFFF00');
          extE.font = {
            name: 'Calibri',
            size: baseFontSize,
            bold: true,
            color: { argb: 'FF000000' },
          };
          extE.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

          // H: extend target
          const extH = sheet.getCell(extRowNum, 8);
          const extHDate = isoToExcelDate(ext.targetDate || ext.revisedTarget);
          if (extHDate) {
            extH.value = extHDate;
            extH.numFmt = DATE_NUM_FMT;
          }
          extH.font = {
            name: 'Calibri',
            size: baseFontSize,
            bold: true,
            color: { argb: 'FF1F4E79' },
          };
          extH.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
          if (statusFill) extH.fill = statusFill;

          // Stage dates I..W
          const extTargets = ext.targetDates || {};
          for (let sIdx = 0; sIdx < SLA_STEPS.length; sIdx++) {
            const colNum = getStageColNumber(sIdx);
            const cell = sheet.getCell(extRowNum, colNum);
            const dt = isoToExcelDate(extTargets[sIdx]);
            const extStageFill = resolveExtendStageFill(sIdx);
            if (dt) {
              cell.value = dt;
              cell.numFmt = DATE_NUM_FMT;
              if (extStageFill) cell.fill = extStageFill;
              cell.font = {
                name: 'Calibri',
                size: baseFontSize,
                bold: true,
                color: { argb: 'FF1F4E79' },
              };
              if (extendCommentTargetIdx.get(sIdx) === extIdx && stageComments[sIdx]) {
                cell.note = formatExcelNote(stageComments[sIdx]);
              }
            } else {
              cell.value = '';
              cell.fill = solidFill('FF7F7F7F');
            }
            cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

            if (sIdx === 5) {
              const pt2Cell = sheet.getCell(extRowNum, 15);
              const pt2Dt = isoToExcelDate(ext.pt2TargetDate);
              if (pt2Dt) {
                pt2Cell.value = pt2Dt;
                pt2Cell.numFmt = DATE_NUM_FMT;
                if (extStageFill) pt2Cell.fill = extStageFill;
                pt2Cell.font = {
                  name: 'Calibri',
                  size: baseFontSize,
                  bold: true,
                  color: { argb: 'FF1F4E79' },
                };
              } else {
                pt2Cell.value = '';
                pt2Cell.fill = solidFill('FF7F7F7F');
              }
              pt2Cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
            }
          }

          // X, Y, Z, AA, AB on Extend row (preserve ext.initialTarget in X; Kemunduran AB anchored to parent Z)
          const extXDate = isoToExcelDate(ext.initialTarget);
          const extYDate = isoToExcelDate(ext.revisedTarget || ext.targetDate);
          const extX = sheet.getCell(extRowNum, 24);
          const extY = sheet.getCell(extRowNum, 25);

          if (extXDate) {
            extX.value = extXDate;
            extX.numFmt = DATE_NUM_FMT;
            if (extTargetFill) extX.fill = extTargetFill;
          }
          extX.font = {
            name: 'Calibri',
            size: baseFontSize,
            bold: true,
            color: { argb: 'FF1F4E79' },
          };
          extX.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

          if (extYDate) {
            extY.value = extYDate;
            extY.numFmt = DATE_NUM_FMT;
            if (extTargetFill) extY.fill = extTargetFill;
          }
          extY.font = {
            name: 'Calibri',
            size: baseFontSize,
            bold: true,
            color: { argb: 'FF1F4E79' },
          };
          extY.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

          const extZ = sheet.getCell(extRowNum, 26);
          const extAA = sheet.getCell(extRowNum, 27);
          const extAB = sheet.getCell(extRowNum, 28);

          const extZVal =
            extXDate && startDate
              ? Math.round((extXDate.getTime() - startDate.getTime()) / 86400000)
              : '';
          const extAAVal =
            extYDate && startDate
              ? Math.round((extYDate.getTime() - startDate.getTime()) / 86400000)
              : '';
          const baseZNum = typeof zVal === 'number' ? zVal : extZVal;
          const extABVal =
            typeof extAAVal === 'number' && typeof baseZNum === 'number'
              ? Math.max(0, extAAVal - baseZNum)
              : ext.delayDays ?? '';

          extZ.value = {
            formula: `IF(AND(ISNUMBER(X${extRowNum}),ISNUMBER(${startCol}${baseRowNum})),X${extRowNum}-${startCol}${baseRowNum},"")`,
            result: extZVal,
          };
          extAA.value = {
            formula: `IF(AND(ISNUMBER(Y${extRowNum}),ISNUMBER(${startCol}${baseRowNum})),Y${extRowNum}-${startCol}${baseRowNum},"")`,
            result: extAAVal,
          };
          extAB.value = {
            formula: `IF(AND(ISNUMBER(AA${extRowNum}),ISNUMBER(Z${baseRowNum})),MAX(0,AA${extRowNum}-Z${baseRowNum}),"")`,
            result: extABVal,
          };

          const extHasDelay = typeof extABVal === 'number' && extABVal > 0;
          extZ.font = { name: 'Calibri', size: baseFontSize };
          extZ.alignment = { vertical: 'middle', horizontal: 'center' };
          extAA.font = {
            name: 'Calibri',
            size: baseFontSize,
            bold: extHasDelay,
            color: { argb: 'FFFF0000' },
          };
          extAB.font = {
            name: 'Calibri',
            size: baseFontSize,
            bold: true,
            color: { argb: 'FFFF0000' },
          };
          extAA.alignment = { vertical: 'middle', horizontal: 'center' };
          extAB.alignment = { vertical: 'middle', horizontal: 'center' };

          // AG blank with yellow highlight on Extend child row
          const extAG = sheet.getCell(extRowNum, 33);
          extAG.value = '';
          extAG.fill = solidFill('FFFFFF00');

          for (let c = 2; c <= 33; c++) {
            sheet.getCell(extRowNum, c).border = THIN_BORDER;
          }
          currentRow++;
        });
      }
    });
  });

  const dataStartRow = 12;
  const lastDataRow = Math.max(12, currentRow - 1);

  // Clean AutoFilter ONLY on data rows B10:AG{lastDataRow}
  sheet.autoFilter = {
    from: { row: 10, column: 2 },
    to: { row: lastDataRow, column: 33 },
  };

  // Data Validation & Conditional Formatting on AG12:AG{lastDataRow}
  for (let r = dataStartRow; r <= lastDataRow; r++) {
    sheet.getCell(r, 33).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"CLOSED,ON GOING,CANCEL/HOLD"'],
    };
  }

  sheet.addConditionalFormatting({
    ref: `AG${dataStartRow}:AG${lastDataRow}`,
    rules: [
      {
        type: 'cellIs',
        operator: 'equal',
        priority: 1,
        formulae: ['"CLOSED"'],
        style: { fill: solidFill('FF21EC12') },
      },
      {
        type: 'cellIs',
        operator: 'equal',
        priority: 2,
        formulae: ['"ON GOING"'],
        style: { fill: solidFill('FFFFF2CC') },
      },
      {
        type: 'cellIs',
        operator: 'equal',
        priority: 3,
        formulae: ['"CANCEL/HOLD"'],
        style: { fill: solidFill('FFD9D9D9') },
      },
    ],
  });

  // Dynamic Recap Blocks (Standardized NPL COUNTIFS referencing $AG$12:$AG${lastDataRow})
  const countBy = (statusPred: (p: Project) => boolean, kat?: Project['kategori']) =>
    sheetProjects.filter((p) => statusPred(p) && (!kat || p.kategori === kat)).length;

  const closedH = countBy((p) => getEffectiveProjectStatus(p, cutoffDate) === 'Completed', 'Heavy');
  const closedM = countBy((p) => getEffectiveProjectStatus(p, cutoffDate) === 'Completed', 'Medium');
  const closedE = countBy((p) => getEffectiveProjectStatus(p, cutoffDate) === 'Completed', 'Easy');
  const closedTotal = closedH + closedM + closedE;

  const ongoingH = countBy((p) => {
    const eff = getEffectiveProjectStatus(p, cutoffDate);
    return eff === 'On-Going' || eff === 'Overdue';
  }, 'Heavy');
  const ongoingM = countBy((p) => {
    const eff = getEffectiveProjectStatus(p, cutoffDate);
    return eff === 'On-Going' || eff === 'Overdue';
  }, 'Medium');
  const ongoingE = countBy((p) => {
    const eff = getEffectiveProjectStatus(p, cutoffDate);
    return eff === 'On-Going' || eff === 'Overdue';
  }, 'Easy');
  const ongoingTotal = ongoingH + ongoingM + ongoingE;

  const holdTotal = countBy((p) => getEffectiveProjectStatus(p, cutoffDate) === 'Hold/Cancel');
  const grandTotal = closedTotal + ongoingTotal + holdTotal;

  const b1Start = lastDataRow + (isMain ? 4 : 2);
  const today = cutoffDate;
  const todayLabel = today
    .toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })
    .toUpperCase();
  const bRange = `$B$${dataStartRow}:$B$${lastDataRow}`;
  const agRange = `$AG$${dataStartRow}:$AG$${lastDataRow}`;
  const xRange = `$X$${dataStartRow}:$X$${lastDataRow}`;

  // Helper cell C showing total project count
  const totalHelperRow = isMain ? lastDataRow + 2 : b1Start + 1;
  const totalHelperCell = sheet.getCell(totalHelperRow, 3);
  totalHelperCell.value = { formula: `F${b1Start + 10}`, result: grandTotal };
  totalHelperCell.font = { name: 'Calibri', size: 11, bold: true };
  totalHelperCell.alignment = { horizontal: 'center', vertical: 'middle' };
  totalHelperCell.border = THIN_BORDER;

  // Block 1 Header
  sheet.getRow(b1Start).height = 18.75;
  sheet.getCell(b1Start, 5).value = 'PENCAPAIAN PER';
  sheet.getCell(b1Start, 5).font = { name: 'Calibri', size: 12, bold: true };
  sheet.getCell(b1Start, 5).alignment = { horizontal: 'center', vertical: 'middle' };
  const dateCell = sheet.getCell(b1Start, 6);
  dateCell.value = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  dateCell.numFmt = 'd-mmm-yy';
  dateCell.font = { name: 'Calibri', size: 12, bold: true };
  dateCell.alignment = { horizontal: 'center', vertical: 'middle' };

  const closedRowB1 = b1Start + 1;
  const ongoingRowB1 = b1Start + 5;
  const holdRowB1 = b1Start + 9;
  const totalRowB1 = b1Start + 10;

  const b1Rows: Array<{
    offset: number;
    label: string;
    labelFill?: string;
    labelFontColor?: string;
    valF: ExcelJS.CellValue;
    valG?: ExcelJS.CellValue;
    fillFG?: string;
    bold?: boolean;
  }> = [
    {
      offset: 1,
      label: 'CLOSED PROJECT',
      labelFill: 'FF21EC12',
      valF: { formula: `SUM(F${b1Start + 2}:F${b1Start + 4})`, result: closedTotal },
      valG: {
        formula: `IF($F$${totalRowB1}>0,F${closedRowB1}/$F$${totalRowB1},0)`,
        result: grandTotal ? closedTotal / grandTotal : 0,
      },
      fillFG: 'FFCCFFCC',
      bold: true,
    },
    {
      offset: 2,
      label: 'HEAVY PROJECT',
      labelFill: 'FFFF0000',
      labelFontColor: 'FFFFFFFF',
      valF: { formula: `COUNTIFS(${bRange},"HEAVY",${agRange},"CLOSED")`, result: closedH },
      fillFG: isMain ? 'FFCCFFCC' : undefined,
    },
    {
      offset: 3,
      label: 'MEDIUM PROJECT',
      labelFill: 'FF002060',
      labelFontColor: 'FFFFFFFF',
      valF: { formula: `COUNTIFS(${bRange},"MEDIUM",${agRange},"CLOSED")`, result: closedM },
    },
    {
      offset: 4,
      label: 'EASY PROJECT',
      labelFill: 'FFF24FBD',
      labelFontColor: 'FFFFFFFF',
      valF: { formula: `COUNTIFS(${bRange},"EASY",${agRange},"CLOSED")`, result: closedE },
    },
    {
      offset: 5,
      label: 'ON GOING PROJECT*',
      valF: { formula: `SUM(F${b1Start + 6}:F${b1Start + 8})`, result: ongoingTotal },
      valG: {
        formula: `IF($F$${totalRowB1}>0,F${ongoingRowB1}/$F$${totalRowB1},0)`,
        result: grandTotal ? ongoingTotal / grandTotal : 0,
      },
      bold: true,
    },
    {
      offset: 6,
      label: 'HEAVY PROJECT',
      labelFill: 'FFFF0000',
      labelFontColor: 'FFFFFFFF',
      valF: { formula: `COUNTIFS(${bRange},"HEAVY",${agRange},"ON GOING")`, result: ongoingH },
    },
    {
      offset: 7,
      label: 'MEDIUM PROJECT',
      labelFill: 'FF002060',
      labelFontColor: 'FFFFFFFF',
      valF: { formula: `COUNTIFS(${bRange},"MEDIUM",${agRange},"ON GOING")`, result: ongoingM },
    },
    {
      offset: 8,
      label: 'EASY PROJECT',
      labelFill: 'FFF24FBD',
      labelFontColor: 'FFFFFFFF',
      valF: { formula: `COUNTIFS(${bRange},"EASY",${agRange},"ON GOING")`, result: ongoingE },
    },
    {
      offset: 9,
      label: 'CANCEL/HOLD PROJECT',
      labelFill: 'FF7F7F7F',
      labelFontColor: 'FFFFFFFF',
      valF: { formula: `COUNTIFS(${agRange},"CANCEL/HOLD")`, result: holdTotal },
      valG: {
        formula: `IF($F$${totalRowB1}>0,F${holdRowB1}/$F$${totalRowB1},0)`,
        result: grandTotal ? holdTotal / grandTotal : 0,
      },
      bold: true,
    },
    {
      offset: 10,
      label: 'TOTAL PROJECT',
      valF: { formula: `SUM(F${closedRowB1},F${ongoingRowB1},F${holdRowB1})`, result: grandTotal },
      valG: {
        formula: `IF($F$${totalRowB1}>0,F${totalRowB1}/$F$${totalRowB1},0)`,
        result: grandTotal ? 1 : 0,
      },
      bold: true,
    },
  ];

  b1Rows.forEach((item) => {
    const r = b1Start + item.offset;
    sheet.getRow(r).height = 15.75;
    const cE = sheet.getCell(r, 5);
    const cF = sheet.getCell(r, 6);
    const cG = sheet.getCell(r, 7);

    cE.value = item.label;
    cE.font = {
      name: 'Calibri',
      size: 11,
      bold: Boolean(item.bold || item.labelFill),
      color: { argb: item.labelFontColor || 'FF000000' },
    };
    cE.alignment = { horizontal: 'left', vertical: 'middle' };
    if (item.labelFill) cE.fill = solidFill(item.labelFill);

    cF.value = item.valF;
    cF.font = { name: 'Calibri', size: 11, bold: Boolean(item.bold) };
    cF.alignment = { horizontal: 'center', vertical: 'middle' };
    if (item.fillFG) cF.fill = solidFill(item.fillFG);

    if (item.valG !== undefined) {
      cG.value = item.valG;
      cG.numFmt = '0.00%';
      cG.font = { name: 'Calibri', size: 11, bold: Boolean(item.bold) };
      cG.alignment = { horizontal: 'center', vertical: 'middle' };
      if (item.fillFG) cG.fill = solidFill(item.fillFG);
    }

    [cE, cF, cG].forEach((c) => {
      c.border = THIN_BORDER;
    });
  });

  // Helper cell H on CANCEL/HOLD row
  const activeHelperCell = sheet.getCell(holdRowB1, 8);
  activeHelperCell.value = isMain
    ? { formula: `F${closedRowB1}+F${ongoingRowB1}`, result: closedTotal + ongoingTotal }
    : { formula: `F${totalRowB1}-F${holdRowB1}`, result: closedTotal + ongoingTotal };
  activeHelperCell.font = { name: 'Calibri', size: 11, bold: true };
  activeHelperCell.alignment = { horizontal: 'center', vertical: 'middle' };
  activeHelperCell.border = THIN_BORDER;

  // Block 2 (Comparison table: Planned Target Jan..today vs Actual Achievement per today)
  const b2HeaderRow = totalRowB1 + (isMain ? 2 : 3);
  const b2TotalRow = b2HeaderRow + 10;
  const b2FontSize = isMain ? 11 : 12;
  const b2Headers = [
    'KATEGORI PROJECT',
    `TARGET JAN-${todayLabel}`,
    '%',
    `PENCAPAIAN PER ${todayLabel}`,
    '%',
  ];

  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;
  const isPlannedClosedByToday = (p: Project): boolean => {
    const eff = getEffectiveProjectStatus(p, cutoffDate);
    if (eff === 'Hold/Cancel') return false;
    const planDate = (p.initialTargetDate || p.targetPenyelesaian || '').slice(0, 10);
    if (isValidISODate(planDate)) return planDate <= todayIso;
    return false;
  };
  const isPlannedOngoingAfterToday = (p: Project): boolean => {
    const eff = getEffectiveProjectStatus(p, cutoffDate);
    if (eff === 'Hold/Cancel') return false;
    const planDate = (p.initialTargetDate || p.targetPenyelesaian || '').slice(0, 10);
    if (isValidISODate(planDate)) return planDate > todayIso;
    return false;
  };

  const targetClosedH = countBy(isPlannedClosedByToday, 'Heavy');
  const targetClosedM = countBy(isPlannedClosedByToday, 'Medium');
  const targetClosedE = countBy(isPlannedClosedByToday, 'Easy');
  const targetClosedTotal = targetClosedH + targetClosedM + targetClosedE;

  const targetOngoingH = countBy(isPlannedOngoingAfterToday, 'Heavy');
  const targetOngoingM = countBy(isPlannedOngoingAfterToday, 'Medium');
  const targetOngoingE = countBy(isPlannedOngoingAfterToday, 'Easy');
  const targetOngoingTotal = targetOngoingH + targetOngoingM + targetOngoingE;
  const targetGrandTotal = targetClosedTotal + targetOngoingTotal + holdTotal;

  const buildBlock2Border = (r: number, col: number): Partial<ExcelJS.Borders> => ({
    top: { style: r === b2HeaderRow ? 'medium' : 'thin', color: { argb: 'FF000000' } },
    bottom: { style: r === b2TotalRow ? 'medium' : 'thin', color: { argb: 'FF000000' } },
    left: { style: col === 5 ? 'medium' : 'thin', color: { argb: 'FF000000' } },
    right: { style: col === 9 ? 'medium' : 'thin', color: { argb: 'FF000000' } },
  });

  sheet.getRow(b2HeaderRow).height = 22;
  b2Headers.forEach((h, idx) => {
    const col = 5 + idx;
    const cell = sheet.getCell(b2HeaderRow, col);
    cell.value = h;
    cell.font = { name: 'Calibri', size: b2FontSize, bold: true, color: { argb: 'FF000000' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = buildBlock2Border(b2HeaderRow, col);
  });

  const dateRef = `$F$${b1Start}`;
  const b2Rows: Array<{
    offset: number;
    label: string;
    labelFill?: string;
    labelFontColor?: string;
    fVal: ExcelJS.CellValue;
    gVal?: ExcelJS.CellValue;
    hVal: ExcelJS.CellValue;
    iVal?: ExcelJS.CellValue;
    bold?: boolean;
  }> = [
    {
      offset: 1,
      label: 'CLOSED PROJECT',
      labelFill: 'FF21EC12',
      fVal: { formula: `SUM(F${b2HeaderRow + 2}:F${b2HeaderRow + 4})`, result: targetClosedTotal },
      gVal: {
        formula: `IF($F$${b2TotalRow}>0,F${b2HeaderRow + 1}/$F$${b2TotalRow},0)`,
        result: targetGrandTotal ? targetClosedTotal / targetGrandTotal : 0,
      },
      hVal: { formula: `SUM(H${b2HeaderRow + 2}:H${b2HeaderRow + 4})`, result: closedTotal },
      iVal: {
        formula: `IF($H$${b2TotalRow}>0,H${b2HeaderRow + 1}/$H$${b2TotalRow},0)`,
        result: grandTotal ? closedTotal / grandTotal : 0,
      },
      bold: true,
    },
    {
      offset: 2,
      label: 'HEAVY PROJECT',
      labelFill: 'FFFF0000',
      labelFontColor: 'FFFFFFFF',
      fVal: {
        formula: `COUNTIFS(${bRange},"HEAVY",${agRange},"<>CANCEL/HOLD",${agRange},"<>",${xRange},"<="&${dateRef})`,
        result: targetClosedH,
      },
      hVal: { formula: `F${b1Start + 2}`, result: closedH },
    },
    {
      offset: 3,
      label: 'MEDIUM PROJECT',
      labelFill: 'FF002060',
      labelFontColor: 'FFFFFFFF',
      fVal: {
        formula: `COUNTIFS(${bRange},"MEDIUM",${agRange},"<>CANCEL/HOLD",${agRange},"<>",${xRange},"<="&${dateRef})`,
        result: targetClosedM,
      },
      hVal: { formula: `F${b1Start + 3}`, result: closedM },
    },
    {
      offset: 4,
      label: 'EASY PROJECT',
      labelFill: 'FFF24FBD',
      labelFontColor: 'FFFFFFFF',
      fVal: {
        formula: `COUNTIFS(${bRange},"EASY",${agRange},"<>CANCEL/HOLD",${agRange},"<>",${xRange},"<="&${dateRef})`,
        result: targetClosedE,
      },
      hVal: { formula: `F${b1Start + 4}`, result: closedE },
    },
    {
      offset: 5,
      label: 'ON GOING PROJECT*',
      fVal: { formula: `SUM(F${b2HeaderRow + 6}:F${b2HeaderRow + 8})`, result: targetOngoingTotal },
      gVal: {
        formula: `IF($F$${b2TotalRow}>0,F${b2HeaderRow + 5}/$F$${b2TotalRow},0)`,
        result: targetGrandTotal ? targetOngoingTotal / targetGrandTotal : 0,
      },
      hVal: { formula: `SUM(H${b2HeaderRow + 6}:H${b2HeaderRow + 8})`, result: ongoingTotal },
      iVal: {
        formula: `IF($H$${b2TotalRow}>0,H${b2HeaderRow + 5}/$H$${b2TotalRow},0)`,
        result: grandTotal ? ongoingTotal / grandTotal : 0,
      },
      bold: true,
    },
    {
      offset: 6,
      label: 'HEAVY PROJECT',
      labelFill: 'FFFF0000',
      labelFontColor: 'FFFFFFFF',
      fVal: {
        formula: `COUNTIFS(${bRange},"HEAVY",${agRange},"<>CANCEL/HOLD",${agRange},"<>",${xRange},">"&${dateRef})`,
        result: targetOngoingH,
      },
      hVal: { formula: `F${b1Start + 6}`, result: ongoingH },
    },
    {
      offset: 7,
      label: 'MEDIUM PROJECT',
      labelFill: 'FF002060',
      labelFontColor: 'FFFFFFFF',
      fVal: {
        formula: `COUNTIFS(${bRange},"MEDIUM",${agRange},"<>CANCEL/HOLD",${agRange},"<>",${xRange},">"&${dateRef})`,
        result: targetOngoingM,
      },
      hVal: { formula: `F${b1Start + 7}`, result: ongoingM },
    },
    {
      offset: 8,
      label: 'EASY PROJECT',
      labelFill: 'FFF24FBD',
      labelFontColor: 'FFFFFFFF',
      fVal: {
        formula: `COUNTIFS(${bRange},"EASY",${agRange},"<>CANCEL/HOLD",${agRange},"<>",${xRange},">"&${dateRef})`,
        result: targetOngoingE,
      },
      hVal: { formula: `F${b1Start + 8}`, result: ongoingE },
    },
    {
      offset: 9,
      label: 'CANCEL/HOLD PROJECT',
      labelFill: 'FF7F7F7F',
      labelFontColor: 'FFFFFFFF',
      fVal: { formula: `F${holdRowB1}`, result: holdTotal },
      gVal: {
        formula: `IF($F$${b2TotalRow}>0,F${b2HeaderRow + 9}/$F$${b2TotalRow},0)`,
        result: targetGrandTotal ? holdTotal / targetGrandTotal : 0,
      },
      hVal: { formula: `F${holdRowB1}`, result: holdTotal },
      iVal: {
        formula: `IF($H$${b2TotalRow}>0,H${b2HeaderRow + 9}/$H$${b2TotalRow},0)`,
        result: grandTotal ? holdTotal / grandTotal : 0,
      },
      bold: true,
    },
    {
      offset: 10,
      label: 'TOTAL PROJECT',
      fVal: {
        formula: `F${b2HeaderRow + 1}+F${b2HeaderRow + 5}+F${b2HeaderRow + 9}`,
        result: targetGrandTotal,
      },
      gVal: {
        formula: `SUM(G${b2HeaderRow + 1},G${b2HeaderRow + 5},G${b2HeaderRow + 9})`,
        result: targetGrandTotal ? 1 : 0,
      },
      hVal: {
        formula: `H${b2HeaderRow + 1}+H${b2HeaderRow + 5}+H${b2HeaderRow + 9}`,
        result: grandTotal,
      },
      iVal: {
        formula: `SUM(I${b2HeaderRow + 1},I${b2HeaderRow + 5},I${b2HeaderRow + 9})`,
        result: grandTotal ? 1 : 0,
      },
      bold: true,
    },
  ];

  b2Rows.forEach((item) => {
    const r = b2HeaderRow + item.offset;
    sheet.getRow(r).height = 15.75;
    const vals: Array<[number, ExcelJS.CellValue | undefined, boolean]> = [
      [5, item.label, false],
      [6, item.fVal, false],
      [7, item.gVal, true],
      [8, item.hVal, false],
      [9, item.iVal, true],
    ];
    vals.forEach(([col, v, isPct]) => {
      const cell = sheet.getCell(r, col);
      if (v !== undefined) cell.value = v;
      if (isPct && v !== undefined) cell.numFmt = '0%';
      const isLabelCol = col === 5;
      if (isLabelCol && item.labelFill) {
        cell.fill = solidFill(item.labelFill);
      }
      cell.font = {
        name: 'Calibri',
        size: b2FontSize,
        bold: Boolean(item.bold || (isLabelCol && item.labelFill)),
        color: { argb: isLabelCol && item.labelFontColor ? item.labelFontColor : 'FF000000' },
      };
      cell.alignment = { horizontal: isLabelCol ? 'left' : 'center', vertical: 'middle' };
      cell.border = buildBlock2Border(r, col);
    });
  });

  return {
    sheetType,
    sheetName,
    totalRow: totalRowB1,
    closedRow: closedRowB1,
    ongoingRow: ongoingRowB1,
    cancelRow: holdRowB1,
    grandTotal,
    closedTotal,
    ongoingTotal,
    holdTotal,
  };
}

interface ScopedPicInfo {
  picKey: string;
  displayLabel: string;
  fullName: string;
  nik: string;
  section: Section;
  user?: UserAccount;
}

function resolveScopedPics(
  projects: Project[],
  effectiveSection: Section,
  ctx?: TimelineExportContext
): ScopedPicInfo[] {
  const teamUsers = ctx?.teamUsers || [];
  const currentUser = ctx?.currentUser;
  const manualKPIs = ctx?.manualKPIs || {};
  const picSet = new Set<string>();

  if (currentUser?.role === 'PIC / Staff') {
    picSet.add(currentUser.picKey.trim().toUpperCase());
  } else {
    // Include active users from teamUsers matching section scope
    teamUsers.forEach((u) => {
      if (!isUserActive(u)) return;
      if (u.role === 'Manager R&D' || u.role === 'Admin R&D') return;
      if (effectiveSection === 'All' || u.section === effectiveSection) {
        picSet.add(u.picKey.trim().toUpperCase());
      }
    });
    // Include registered PICs referenced by exported projects (exclude unregistered interns)
    projects.forEach((p) => {
      extractPICs(p.pic).forEach((pk) => {
        if (isRegisteredPic(pk, teamUsers)) picSet.add(pk);
      });
    });
    // Include registered PICs with SLA entries matching section scope
    Object.keys(manualKPIs).forEach((pk) => {
      const clean = pk.trim().toUpperCase();
      if (!isRegisteredPic(clean, teamUsers)) return;
      const matched = getUserByPicKey(clean, teamUsers);
      if (matched) {
        if (
          isUserActive(matched) &&
          matched.role !== 'Manager R&D' &&
          matched.role !== 'Admin R&D' &&
          (effectiveSection === 'All' || matched.section === effectiveSection)
        ) {
          picSet.add(clean);
        }
      } else if (effectiveSection === 'All') {
        picSet.add(clean);
      }
    });
  }

  return Array.from(picSet)
    .sort((a, b) => a.localeCompare(b))
    .map((picKey) => {
      const user = getUserByPicKey(picKey, teamUsers);
      const fullName = user?.fullName || picKey;
      const firstName = fullName.split(' ')[0] || picKey;
      return {
        picKey,
        displayLabel: picKey,
        fullName,
        nik: user?.nik || '-',
        section: (user?.section && user.section !== 'All' ? user.section : effectiveSection) as Section,
        user,
      };
    });
}

interface SlaRowItem {
  monthIdx: number;
  date?: string;
  picKey: string;
  activity: string;
}

function collectScopedSlaRows(
  scopedPics: ScopedPicInfo[],
  manualKPIs: Record<string, EmployeeSupportData>,
  resolvedYear: string
): SlaRowItem[] {
  const rows: SlaRowItem[] = [];
  const seen = new Set<string>();

  MONTHS.forEach((mKey, monthIdx) => {
    scopedPics.forEach((pic) => {
      const md = getMonthSupportData(manualKPIs, pic.picKey, resolvedYear, mKey);
      if (!md) return;

      const pushEntry = (activityRaw: string, dateRaw?: string) => {
        const activity = (activityRaw || '').trim();
        if (!activity) return;
        const date = (dateRaw || '').trim().slice(0, 10);
        const dedupeKey = `${monthIdx}|${pic.picKey}|${activity.toLowerCase()}`;
        if (seen.has(dedupeKey)) return;
        seen.add(dedupeKey);
        rows.push({
          monthIdx,
          date: isValidISODate(date) ? date : undefined,
          picKey: pic.picKey,
          activity,
        });
      };

      (md.slaEntries || []).forEach((e) => pushEntry(e.desc, e.date));
      (md.rtlStaff?.slaActivities || []).forEach((e) => pushEntry(e.activity, e.date));
      (md.rtlSectionHead?.slaActivities || []).forEach((e) => pushEntry(e.activity, e.date));
    });
  });

  return rows;
}

function buildSlaSheet(
  workbook: ExcelJS.Workbook,
  scopedPics: ScopedPicInfo[],
  manualKPIs: Record<string, EmployeeSupportData>,
  resolvedYear: string,
  effectiveSection: Section,
  currentUser?: UserAccount | null
): { picSlaRowMap: Record<string, { rowNum: number; count: number }>; totalSlaCount: number } {
  const meta = getSectionExcelMetadata(effectiveSection);
  const sheet = workbook.addWorksheet('SLA', {
    properties: { tabColor: { argb: 'FF00B050' } },
    views: [{ state: 'frozen', xSplit: 1, ySplit: 7, zoomScale: 100 }],
    pageSetup: { paperSize: 9, orientation: 'portrait' },
  });

  // Column widths per 9.5.1: A=3.0, B=7.0, C=15.0, D=14.0, E=12.0, F=72.0, G-H=15.0
  [3.0, 7.0, 15.0, 14.0, 12.0, 72.0, 15.0, 15.0].forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  sheet.getRow(2).height = 18.75;
  sheet.getRow(4).height = 18.75;
  sheet.getCell('B2').value = 'PT. EKA BOGAINTI';
  sheet.getCell('B2').font = { name: 'Calibri', size: 14, bold: true };
  sheet.getCell('B3').value = `SUB DEPT. PRODUCT RESEARCH — ${meta.bannerTitle}`;
  sheet.getCell('B3').font = { name: 'Calibri', size: 11, bold: true };
  sheet.getCell('B4').value = `REKAP AKTIVITAS SLA TIM ${meta.shortLabel} ${resolvedYear}`;
  sheet.getCell('B4').font = { name: 'Calibri', size: 14, bold: true };
  const roleScopeNote =
    currentUser?.role === 'PIC / Staff'
      ? `Cakupan Role: PIC (${currentUser.fullName}) · Tahun ${resolvedYear}`
      : `Cakupan Section: ${meta.shortLabel} · Tahun ${resolvedYear}`;
  sheet.getCell('B5').value = roleScopeNote;
  sheet.getCell('B5').font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF595959' } };

  // Header B7:H7
  sheet.getRow(7).height = 28;
  const headers = ['No', 'Bulan', 'Tanggal', 'PIC', 'Aktivitas SLA', 'Total / Bulan', 'Akumulatif'];
  headers.forEach((text, i) => {
    const cell = sheet.getCell(7, 2 + i);
    cell.value = text;
    cell.fill = solidFill('FFCCFFCC');
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  const allSlaRows = collectScopedSlaRows(scopedPics, manualKPIs, resolvedYear);
  const byMonth: SlaRowItem[][] = Array.from({ length: 12 }, () => []);
  allSlaRows.forEach((item) => {
    if (item.monthIdx >= 0 && item.monthIdx < 12) {
      byMonth[item.monthIdx].push(item);
    }
  });

  let rowNum = 8;
  let runningTotal = 0;

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const monthEntries = byMonth[mIdx];
    const rowCount = Math.max(1, monthEntries.length);
    const startRow = rowNum;
    const endRow = rowNum + rowCount - 1;
    const isEvenBlock = mIdx % 2 === 1;
    const blockFill = solidFill(isEvenBlock ? 'FFF4F7FB' : 'FFFFFFFF');
    runningTotal += monthEntries.length;

    for (let i = 0; i < rowCount; i++) {
      const r = startRow + i;
      sheet.getRow(r).height = 22;
      const entry = monthEntries[i];

      const cD = sheet.getCell(r, 4);
      const cE = sheet.getCell(r, 5);
      const cF = sheet.getCell(r, 6);

      if (entry) {
        const dt = isoToExcelDate(entry.date);
        if (dt) {
          cD.value = dt;
          cD.numFmt = SHORT_DATE_NUM_FMT;
        } else {
          cD.value = '-';
        }
        cE.value = entry.picKey;
        cF.value = entry.activity;
      } else {
        cD.value = '';
        cE.value = '';
        cF.value = '';
      }

      cD.fill = blockFill;
      cD.font = { name: 'Calibri', size: 10, color: { argb: 'FF1F1F1F' } };
      cD.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cD.border = THIN_BORDER;

      cE.fill = blockFill;
      cE.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F1F1F' } };
      cE.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cE.border = THIN_BORDER;

      cF.fill = blockFill;
      cF.font = { name: 'Calibri', size: 10, color: { argb: 'FF1F1F1F' } };
      cF.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      cF.border = THIN_BORDER;

      for (const colIdx of [2, 3, 7, 8]) {
        const mc = sheet.getCell(r, colIdx);
        mc.fill = blockFill;
        mc.border = THIN_BORDER;
      }
    }

    if (endRow > startRow) {
      sheet.mergeCells(`B${startRow}:B${endRow}`);
      sheet.mergeCells(`C${startRow}:C${endRow}`);
      sheet.mergeCells(`G${startRow}:G${endRow}`);
      sheet.mergeCells(`H${startRow}:H${endRow}`);
    }

    const cB = sheet.getCell(startRow, 2);
    cB.value = mIdx + 1;
    cB.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F1F1F' } };
    cB.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

    const cC = sheet.getCell(startRow, 3);
    cC.value = MONTHS_ID[mIdx];
    cC.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F1F1F' } };
    cC.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

    const cG = sheet.getCell(startRow, 7);
    cG.value = { formula: `COUNTA(F${startRow}:F${endRow})`, result: monthEntries.length };
    cG.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F1F1F' } };
    cG.alignment = { vertical: 'middle', horizontal: 'center' };

    const cH = sheet.getCell(startRow, 8);
    cH.value = { formula: `SUM($G$8:G${startRow})`, result: runningTotal };
    cH.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F1F1F' } };
    cH.alignment = { vertical: 'middle', horizontal: 'center' };

    rowNum = endRow + 1;
  }

  const lastMonthRow = rowNum - 1;
  const totalSlaRow = rowNum;
  sheet.getRow(totalSlaRow).height = 26;
  sheet.mergeCells(`B${totalSlaRow}:F${totalSlaRow}`);
  const cTotLabel = sheet.getCell(totalSlaRow, 2);
  cTotLabel.value = `TOTAL AKTIVITAS SLA ${resolvedYear}`;
  cTotLabel.font = { name: 'Calibri', size: 11, bold: true };
  cTotLabel.alignment = { vertical: 'middle', horizontal: 'center' };

  const cTotG = sheet.getCell(totalSlaRow, 7);
  cTotG.value = { formula: `SUM(G8:G${lastMonthRow})`, result: runningTotal };
  cTotG.font = { name: 'Calibri', size: 11, bold: true };
  cTotG.alignment = { vertical: 'middle', horizontal: 'center' };

  const cTotH = sheet.getCell(totalSlaRow, 8);
  cTotH.value = { formula: `G${totalSlaRow}`, result: runningTotal };
  cTotH.font = { name: 'Calibri', size: 11, bold: true };
  cTotH.alignment = { vertical: 'middle', horizontal: 'center' };

  for (let c = 2; c <= 8; c++) {
    const cell = sheet.getCell(totalSlaRow, c);
    cell.fill = solidFill('FFE6F9E6');
    cell.border = TOTAL_ROW_BORDER;
  }

  // Bottom Table: REKAP SLA PER PIC
  const recapTitleRow = totalSlaRow + 2;
  const recapHeaderRow = recapTitleRow + 1;
  sheet.getCell(recapTitleRow, 2).value = 'REKAP SLA PER PIC';
  sheet.getCell(recapTitleRow, 2).font = { name: 'Calibri', size: 11, bold: true };

  sheet.getRow(recapHeaderRow).height = 22;
  ['PIC', 'Total SLA', '% Kontribusi'].forEach((label, idx) => {
    const cell = sheet.getCell(recapHeaderRow, 3 + idx);
    cell.value = label;
    cell.fill = solidFill('FFCCFFCC');
    cell.font = { name: 'Calibri', size: 11, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  const picSlaRowMap: Record<string, { rowNum: number; count: number }> = {};
  const picList = scopedPics.length > 0 ? scopedPics : [];
  const firstPicRow = recapHeaderRow + 1;
  const lastPicRow = Math.max(firstPicRow, firstPicRow + picList.length - 1);
  const picTotalRow = picList.length > 0 ? lastPicRow + 1 : firstPicRow + 1;

  if (picList.length === 0) {
    sheet.getRow(firstPicRow).height = 20;
    sheet.getCell(firstPicRow, 3).value = '-';
    sheet.getCell(firstPicRow, 4).value = 0;
    sheet.getCell(firstPicRow, 5).value = 0;
    sheet.getCell(firstPicRow, 5).numFmt = '0.0%';
    for (let c = 3; c <= 5; c++) {
      sheet.getCell(firstPicRow, c).border = THIN_BORDER;
      sheet.getCell(firstPicRow, c).alignment = { vertical: 'middle', horizontal: 'center' };
    }
  } else {
    picList.forEach((pic, idx) => {
      const r = firstPicRow + idx;
      sheet.getRow(r).height = 20;
      const count = allSlaRows.filter((item) => item.picKey === pic.picKey).length;
      picSlaRowMap[pic.picKey] = { rowNum: r, count };
      const zebraFill = idx % 2 === 1 ? solidFill('FFF4F7FB') : null;

      const cPic = sheet.getCell(r, 3);
      cPic.value = pic.picKey;
      cPic.font = { name: 'Calibri', size: 10, color: { argb: 'FF1F1F1F' } };
      cPic.alignment = { vertical: 'middle', horizontal: 'center' };

      const cCnt = sheet.getCell(r, 4);
      cCnt.value = { formula: `COUNTIF($E$8:$E$${lastMonthRow},C${r})`, result: count };
      cCnt.numFmt = '#,##0';
      cCnt.font = { name: 'Calibri', size: 10, color: { argb: 'FF1F1F1F' } };
      cCnt.alignment = { vertical: 'middle', horizontal: 'center' };

      const cPct = sheet.getCell(r, 5);
      cPct.value = {
        formula: `IF($D$${picTotalRow}>0,D${r}/$D$${picTotalRow},0)`,
        result: runningTotal > 0 ? count / runningTotal : 0,
      };
      cPct.numFmt = '0.0%';
      cPct.font = { name: 'Calibri', size: 10, color: { argb: 'FF1F1F1F' } };
      cPct.alignment = { vertical: 'middle', horizontal: 'center' };

      [cPic, cCnt, cPct].forEach((cell) => {
        if (zebraFill) cell.fill = zebraFill;
        cell.border = THIN_BORDER;
      });
    });
  }

  sheet.getRow(picTotalRow).height = 22;
  const cPicTotLabel = sheet.getCell(picTotalRow, 3);
  cPicTotLabel.value = 'TOTAL';
  cPicTotLabel.font = { name: 'Calibri', size: 11, bold: true };
  cPicTotLabel.alignment = { vertical: 'middle', horizontal: 'center' };

  const cPicTotVal = sheet.getCell(picTotalRow, 4);
  cPicTotVal.value = {
    formula: `SUM(D${firstPicRow}:D${lastPicRow})`,
    result: runningTotal,
  };
  cPicTotVal.numFmt = '#,##0';
  cPicTotVal.font = { name: 'Calibri', size: 11, bold: true };
  cPicTotVal.alignment = { vertical: 'middle', horizontal: 'center' };

  const cPicTotPct = sheet.getCell(picTotalRow, 5);
  cPicTotPct.value = {
    formula: `SUM(E${firstPicRow}:E${lastPicRow})`,
    result: runningTotal > 0 ? 1 : 0,
  };
  cPicTotPct.numFmt = '0.0%';
  cPicTotPct.font = { name: 'Calibri', size: 11, bold: true };
  cPicTotPct.alignment = { vertical: 'middle', horizontal: 'center' };

  for (let c = 3; c <= 5; c++) {
    const cell = sheet.getCell(picTotalRow, c);
    cell.fill = solidFill('FFE6F9E6');
    cell.border = TOTAL_ROW_BORDER;
  }

  return { picSlaRowMap, totalSlaCount: runningTotal };
}

function resolveClosedProjectMonthIndex(p: Project): number {
  const candidates = [p.actualCloseDate, p.completedDate, p.ippMonth, p.targetPenyelesaian];
  for (const raw of candidates) {
    if (!raw) continue;
    const match = raw.match(/^\d{4}-(\d{2})/);
    if (match) {
      const m = parseInt(match[1], 10) - 1;
      if (m >= 0 && m < 12) return m;
    }
  }
  return 0;
}

function isProjectDelayedOnClose(p: Project): boolean {
  if ((p.delayDays || 0) > 0) return true;
  const closeDate = (p.actualCloseDate || p.completedDate || '').slice(0, 10);
  const targetDate = (p.targetPenyelesaian || '').slice(0, 10);
  if (isValidISODate(closeDate) && isValidISODate(targetDate)) {
    return closeDate > targetDate;
  }
  return false;
}

function computePicCostTrialTotal(
  picKey: string,
  picProjects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  resolvedYear: string
): number {
  let total = 0;
  MONTHS.forEach((m) => {
    const md = getMonthSupportData(manualKPIs, picKey, resolvedYear, m);
    if (!md) return;
    (md.costTrials || []).forEach((ct) => {
      (ct.materials || []).forEach((mat) => {
        total += Number(mat.totalPrice) || 0;
      });
    });
    (md.nplStaff?.costTrialForms || []).forEach((form) => {
      (form.rows || []).forEach((row) => {
        total += Number(row.cost) || 0;
      });
    });
    (md.sectionHead?.projectCostItems || []).forEach((item) => {
      total += Number(item.actualCost) || 0;
    });
  });
  picProjects.forEach((p) => {
    if (p.rtlMeta?.costActualRp) {
      total += Number(p.rtlMeta.costActualRp) || 0;
    }
  });
  return Math.round(total);
}

function computePicSectionMetrics(params: {
  pic: ScopedPicInfo;
  allProjects: Project[];
  picClosedProjects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  resolvedYear: string;
  teamUsers: UserAccount[];
  effectiveSection: Section;
}): {
  metric1: number;
  metric2: number;
  goalsScoreMax80: number;
  profileLabel: string;
} {
  const {
    pic,
    allProjects,
    picClosedProjects,
    manualKPIs,
    resolvedYear,
    teamUsers,
    effectiveSection,
  } = params;

  const unified = buildUnifiedEmployeeMonthlyKPI({
    projects: allProjects,
    picKey: pic.picKey,
    manualKPIs,
    selectedYear: resolvedYear,
    teamUsers,
    monthsList: MONTHS,
  });

  // Latest month with any active goal score
  let latestGoalsScore = 0;
  for (let i = MONTHS.length - 1; i >= 0; i--) {
    const m = MONTHS[i];
    const goalRows = unified.rows.filter((r) => r.category !== 'Behavior');
    const hasActive = goalRows.some((r) => r.months[m]?.active);
    if (hasActive) {
      latestGoalsScore = goalRows.reduce((sum, r) => sum + (r.months[m]?.valueNum ?? 0), 0);
      break;
    }
  }
  const goalsScoreMax80 = Number(Math.min(80, Math.max(0, latestGoalsScore)).toFixed(2));

  if (effectiveSection === 'NPL') {
    let launchCount = 0;
    MONTHS.forEach((m) => {
      const md = getMonthSupportData(manualKPIs, pic.picKey, resolvedYear, m);
      launchCount += md?.nplStaff?.launchEntries?.length || 0;
    });
    const costTotal = computePicCostTrialTotal(pic.picKey, picClosedProjects, manualKPIs, resolvedYear);
    return {
      metric1: launchCount > 0 ? launchCount : picClosedProjects.length,
      metric2: costTotal,
      goalsScoreMax80,
      profileLabel: unified.profileLabel,
    };
  }

  if (effectiveSection === 'IMP') {
    const benefitRow = unified.rows.find(
      (r) =>
        r.key.toLowerCase().includes('benefit') ||
        r.key.toLowerCase().includes('ppri') ||
        r.label.toLowerCase().includes('benefit')
    );
    let benefitPct = 0;
    if (benefitRow) {
      for (let i = MONTHS.length - 1; i >= 0; i--) {
        const cell = benefitRow.months[MONTHS[i]];
        if (cell?.active && cell.achPct !== null) {
          benefitPct = cell.achPct / 100;
          break;
        }
      }
    }
    return {
      metric1: picClosedProjects.length,
      metric2: Number(benefitPct.toFixed(4)),
      goalsScoreMax80,
      profileLabel: unified.profileLabel,
    };
  }

  const costTotal = computePicCostTrialTotal(pic.picKey, picClosedProjects, manualKPIs, resolvedYear);
  return {
    metric1: picClosedProjects.length,
    metric2: costTotal,
    goalsScoreMax80,
    profileLabel: unified.profileLabel,
  };
}

function buildRekapClosedSheet(
  workbook: ExcelJS.Workbook,
  sheetRefs: ProjectSheetSummaryRef[],
  projects: Project[],
  scopedPics: ScopedPicInfo[],
  picSlaRowMap: Record<string, { rowNum: number; count: number }>,
  manualKPIs: Record<string, EmployeeSupportData>,
  teamUsers: UserAccount[],
  resolvedYear: string,
  effectiveSection: Section,
  cutoffDate: Date
) {
  const meta = getSectionExcelMetadata(effectiveSection);
  const sheet = workbook.addWorksheet('REKAP CLOSED PROJECT', {
    properties: { tabColor: { argb: 'FF1F4E79' } },
    views: [{ state: 'frozen', xSplit: 1, ySplit: 3, zoomScale: 100 }],
    pageSetup: { paperSize: 9, orientation: 'landscape' },
  });

  // Column widths matching 9.6.1
  [3.0, 26.0, 14.0, 14.0, 15.0, 15.0, 16.0, 16.0, 15.0, 16.0, 52.0, 30.14].forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  sheet.getRow(2).height = 18.75;
  sheet.getCell('B2').value = `REKAP CLOSED PROJECT TIM ${meta.shortLabel} ${resolvedYear}`;
  sheet.getCell('B2').font = { name: 'Calibri', size: 14, bold: true };
  sheet.getCell('B3').value = `Sinkronisasi Otomatis Timeline SLA, Tab SLA & KPI ${meta.bannerTitle}`;
  sheet.getCell('B3').font = { name: 'Calibri', size: 10, italic: true };

  // =========================================================================
  // BLOCK 1: RINGKASAN STATUS PROJECT TIMELINE
  // =========================================================================
  sheet.getCell('B5').value = `1. RINGKASAN STATUS PROJECT TIMELINE ${resolvedYear}`;
  sheet.getCell('B5').font = { name: 'Calibri', size: 11, bold: true };

  sheet.getRow(6).height = 24;
  const b1Headers = [
    'Sumber Timeline',
    'Total Project',
    'Closed',
    'On Going*',
    'Cancel / Hold',
    '% Closed',
    '% On Going',
    '% Cancel/Hold',
  ];
  b1Headers.forEach((h, i) => {
    const cell = sheet.getCell(6, 2 + i);
    cell.value = h;
    cell.fill = solidFill('FFCCFFCC');
    cell.font = { name: 'Calibri', size: 11, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  const b1FirstRow = 7;
  sheetRefs.forEach((ref, idx) => {
    const r = b1FirstRow + idx;
    sheet.getRow(r).height = 22;
    const zebra = idx % 2 === 1 ? solidFill('FFF4F7FB') : null;
    const qName = `'${ref.sheetName.replace(/'/g, "''")}'`;

    const cB = sheet.getCell(r, 2);
    cB.value = ref.sheetName;
    cB.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

    const cC = sheet.getCell(r, 3);
    cC.value = { formula: `${qName}!F${ref.totalRow}`, result: ref.grandTotal };
    cC.numFmt = '#,##0';

    const cD = sheet.getCell(r, 4);
    cD.value = { formula: `${qName}!F${ref.closedRow}`, result: ref.closedTotal };
    cD.numFmt = '#,##0';

    const cE = sheet.getCell(r, 5);
    cE.value = { formula: `${qName}!F${ref.ongoingRow}`, result: ref.ongoingTotal };
    cE.numFmt = '#,##0';

    const cF = sheet.getCell(r, 6);
    cF.value = { formula: `${qName}!F${ref.cancelRow}`, result: ref.holdTotal };
    cF.numFmt = '#,##0';

    const cG = sheet.getCell(r, 7);
    cG.value = {
      formula: `IF(C${r}>0,D${r}/C${r},0)`,
      result: ref.grandTotal ? ref.closedTotal / ref.grandTotal : 0,
    };
    cG.numFmt = '0.0%';

    const cH = sheet.getCell(r, 8);
    cH.value = {
      formula: `IF(C${r}>0,E${r}/C${r},0)`,
      result: ref.grandTotal ? ref.ongoingTotal / ref.grandTotal : 0,
    };
    cH.numFmt = '0.0%';

    const cI = sheet.getCell(r, 9);
    cI.value = {
      formula: `IF(C${r}>0,F${r}/C${r},0)`,
      result: ref.grandTotal ? ref.holdTotal / ref.grandTotal : 0,
    };
    cI.numFmt = '0.0%';

    for (let c = 2; c <= 9; c++) {
      const cell = sheet.getCell(r, c);
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1F1F1F' } };
      if (c > 2) cell.alignment = { vertical: 'middle', horizontal: 'center' };
      if (zebra) cell.fill = zebra;
      cell.border = THIN_BORDER;
    }
  });

  const b1LastRow = b1FirstRow + sheetRefs.length - 1;
  const b1TotalRow = b1LastRow + 1;
  const sumGrand = sheetRefs.reduce((s, r) => s + r.grandTotal, 0);
  const sumClosed = sheetRefs.reduce((s, r) => s + r.closedTotal, 0);
  const sumOngoing = sheetRefs.reduce((s, r) => s + r.ongoingTotal, 0);
  const sumHold = sheetRefs.reduce((s, r) => s + r.holdTotal, 0);

  sheet.getRow(b1TotalRow).height = 24;
  sheet.getCell(b1TotalRow, 2).value = `TOTAL PROJECT ${meta.shortLabel} ${resolvedYear}`;
  sheet.getCell(b1TotalRow, 2).alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getCell(b1TotalRow, 3).value = { formula: `SUM(C${b1FirstRow}:C${b1LastRow})`, result: sumGrand };
  sheet.getCell(b1TotalRow, 4).value = { formula: `SUM(D${b1FirstRow}:D${b1LastRow})`, result: sumClosed };
  sheet.getCell(b1TotalRow, 5).value = { formula: `SUM(E${b1FirstRow}:E${b1LastRow})`, result: sumOngoing };
  sheet.getCell(b1TotalRow, 6).value = { formula: `SUM(F${b1FirstRow}:F${b1LastRow})`, result: sumHold };
  sheet.getCell(b1TotalRow, 7).value = {
    formula: `IF(C${b1TotalRow}>0,D${b1TotalRow}/C${b1TotalRow},0)`,
    result: sumGrand ? sumClosed / sumGrand : 0,
  };
  sheet.getCell(b1TotalRow, 8).value = {
    formula: `IF(C${b1TotalRow}>0,E${b1TotalRow}/C${b1TotalRow},0)`,
    result: sumGrand ? sumOngoing / sumGrand : 0,
  };
  sheet.getCell(b1TotalRow, 9).value = {
    formula: `IF(C${b1TotalRow}>0,F${b1TotalRow}/C${b1TotalRow},0)`,
    result: sumGrand ? sumHold / sumGrand : 0,
  };
  for (let c = 2; c <= 9; c++) {
    const cell = sheet.getCell(b1TotalRow, c);
    cell.fill = solidFill('FFE6F9E6');
    cell.font = { name: 'Calibri', size: 11, bold: true };
    if (c >= 3 && c <= 6) cell.numFmt = '#,##0';
    if (c >= 7) cell.numFmt = '0.0%';
    if (c > 2) cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = TOTAL_ROW_BORDER;
  }

  // =========================================================================
  // BLOCK 2: DISTRIBUSI PROJECT CLOSED BULANAN PER PIC
  // =========================================================================
  const closedProjects = projects.filter((p) => getEffectiveProjectStatus(p, cutoffDate) === 'Completed');
  const closedByPic = new Map<string, Project[]>();
  scopedPics.forEach((pic) => {
    const list = closedProjects.filter((p) => extractPICs(p.pic).includes(pic.picKey));
    closedByPic.set(pic.picKey, list);
  });

  const b2TitleRow = b1TotalRow + 3;
  const b2HeaderRow = b2TitleRow + 1;
  sheet.getCell(b2TitleRow, 2).value = '2. DISTRIBUSI PROJECT CLOSED BULANAN PER PIC';
  sheet.getCell(b2TitleRow, 2).font = { name: 'Calibri', size: 11, bold: true };

  sheet.getRow(b2HeaderRow).height = 24;
  const picCount = scopedPics.length;
  const b2TotalCol = 3 + picCount;

  const setB2Header = (col: number, label: string) => {
    const cell = sheet.getCell(b2HeaderRow, col);
    cell.value = label;
    cell.fill = solidFill('FFD0F3D0');
    cell.font = { name: 'Calibri', size: 11, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  };
  setB2Header(2, 'Bulan');
  scopedPics.forEach((pic, idx) => {
    const shortName = pic.fullName.split(' ')[0] || pic.picKey;
    const headerLabel = pic.nik && pic.nik !== '-' ? `${shortName} (${pic.nik})` : shortName;
    setB2Header(3 + idx, headerLabel);
  });
  setB2Header(b2TotalCol, 'Total Project');

  const b2FirstMonthRow = b2HeaderRow + 1;
  const picMonthlyCounts: number[][] = scopedPics.map((pic) => {
    const arr = Array(12).fill(0);
    (closedByPic.get(pic.picKey) || []).forEach((p) => {
      arr[resolveClosedProjectMonthIndex(p)] += 1;
    });
    return arr;
  });

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const r = b2FirstMonthRow + mIdx;
    sheet.getRow(r).height = 20;
    const zebra = mIdx % 2 === 1 ? solidFill('FFF4F7FB') : null;

    const cMonth = sheet.getCell(r, 2);
    cMonth.value = MONTHS_ID[mIdx];
    cMonth.font = { name: 'Calibri', size: 10, color: { argb: 'FF1F1F1F' } };
    cMonth.alignment = { vertical: 'middle', horizontal: 'left' };
    if (zebra) cMonth.fill = zebra;
    cMonth.border = THIN_BORDER;

    let monthSum = 0;
    scopedPics.forEach((_, pIdx) => {
      const val = picMonthlyCounts[pIdx][mIdx];
      monthSum += val;
      const cell = sheet.getCell(r, 3 + pIdx);
      cell.value = val;
      cell.numFmt = '#,##0';
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1F1F1F' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      if (zebra) cell.fill = zebra;
      cell.border = THIN_BORDER;
    });

    const cRowTot = sheet.getCell(r, b2TotalCol);
    if (picCount > 0) {
      const lastPicLetter = colIndexToLetter(2 + picCount);
      cRowTot.value = { formula: `SUM(C${r}:${lastPicLetter}${r})`, result: monthSum };
    } else {
      cRowTot.value = 0;
    }
    cRowTot.numFmt = '#,##0';
    cRowTot.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F1F1F' } };
    cRowTot.alignment = { vertical: 'middle', horizontal: 'center' };
    if (zebra) cRowTot.fill = zebra;
    cRowTot.border = THIN_BORDER;
  }

  const b2LastMonthRow = b2FirstMonthRow + 11;
  const b2TotalRow = b2LastMonthRow + 1;
  sheet.getRow(b2TotalRow).height = 24;
  const cB2TotLbl = sheet.getCell(b2TotalRow, 2);
  cB2TotLbl.value = `TOTAL PROJECT CLOSED ${resolvedYear}`;
  cB2TotLbl.fill = solidFill('FFE6F9E6');
  cB2TotLbl.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1F3864' } };
  cB2TotLbl.alignment = { vertical: 'middle', horizontal: 'left' };
  cB2TotLbl.border = TOTAL_ROW_BORDER;

  let b2GrandSum = 0;
  scopedPics.forEach((_, pIdx) => {
    const col = 3 + pIdx;
    const colLetter = colIndexToLetter(col);
    const picTotal = picMonthlyCounts[pIdx].reduce((s, n) => s + n, 0);
    b2GrandSum += picTotal;
    const cell = sheet.getCell(b2TotalRow, col);
    cell.value = {
      formula: `SUM(${colLetter}${b2FirstMonthRow}:${colLetter}${b2LastMonthRow})`,
      result: picTotal,
    };
    cell.numFmt = '#,##0';
    cell.fill = solidFill('FFE6F9E6');
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1F3864' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = TOTAL_ROW_BORDER;
  });

  const totColLetter = colIndexToLetter(b2TotalCol);
  const cB2Grand = sheet.getCell(b2TotalRow, b2TotalCol);
  cB2Grand.value = {
    formula: `SUM(${totColLetter}${b2FirstMonthRow}:${totColLetter}${b2LastMonthRow})`,
    result: b2GrandSum,
  };
  cB2Grand.numFmt = '#,##0';
  cB2Grand.fill = solidFill('FFE6F9E6');
  cB2Grand.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1F3864' } };
  cB2Grand.alignment = { vertical: 'middle', horizontal: 'center' };
  cB2Grand.border = TOTAL_ROW_BORDER;

  // =========================================================================
  // BLOCK 3: RINGKASAN KINERJA & REKONSILIASI PER PIC (TIMELINE + SLA + KPI)
  // =========================================================================
  const b3TitleRow = b2TotalRow + 3;
  const b3HeaderRow = b3TitleRow + 1;
  sheet.getCell(b3TitleRow, 2).value =
    '3. RINGKASAN KINERJA & REKONSILIASI PER PIC (TIMELINE + SLA + KPI)';
  sheet.getCell(b3TitleRow, 2).font = { name: 'Calibri', size: 11, bold: true };

  sheet.getRow(b3HeaderRow).height = 33;
  sheet.mergeCells(`J${b3HeaderRow}:L${b3HeaderRow}`);
  const b3Headers = [
    'Nama PIC (NIK)',
    'Total Project Closed',
    'On-Time (100%)',
    'Terlambat / Partial',
    'Total SLA (Tab SLA)',
    meta.rekapMetric1Header,
    meta.rekapMetric2Header,
    'Skor Goals (Max 80)',
    'Catatan Sinkronisasi',
  ];
  b3Headers.forEach((h, i) => {
    const col = 2 + i;
    const cell = sheet.getCell(b3HeaderRow, col);
    cell.value = h;
    cell.fill = solidFill('FFCCFFCC');
    cell.font = { name: 'Calibri', size: 11, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });
  sheet.getCell(b3HeaderRow, 11).border = THIN_BORDER;
  sheet.getCell(b3HeaderRow, 12).border = THIN_BORDER;

  const b3FirstRow = b3HeaderRow + 1;
  let sumOnTime = 0;
  let sumDelayed = 0;
  let sumSlaLinked = 0;
  let sumMetric1 = 0;
  let sumMetric2 = 0;
  let sumGoals = 0;

  if (scopedPics.length === 0) {
    sheet.getRow(b3FirstRow).height = 24;
    sheet.mergeCells(`J${b3FirstRow}:L${b3FirstRow}`);
    sheet.getCell(b3FirstRow, 2).value = 'Belum ada PIC pada filter aktif';
    for (let c = 2; c <= 12; c++) {
      sheet.getCell(b3FirstRow, c).border = THIN_BORDER;
    }
  } else {
    scopedPics.forEach((pic, idx) => {
      const r = b3FirstRow + idx;
      sheet.getRow(r).height = 28;
      sheet.mergeCells(`J${r}:L${r}`);
      const zebra = idx % 2 === 1 ? solidFill('FFF4F7FB') : null;

      const picClosed = closedByPic.get(pic.picKey) || [];
      const totalClosedPic = picClosed.length;
      const delayedCount = picClosed.filter(isProjectDelayedOnClose).length;
      const onTimeCount = Math.max(0, totalClosedPic - delayedCount);
      const slaInfo = picSlaRowMap[pic.picKey];
      const slaCount = slaInfo?.count ?? 0;

      const metrics = computePicSectionMetrics({
        pic,
        allProjects: projects,
        picClosedProjects: picClosed,
        manualKPIs,
        resolvedYear,
        teamUsers,
        effectiveSection,
      });

      sumOnTime += onTimeCount;
      sumDelayed += delayedCount;
      sumSlaLinked += slaCount;
      sumMetric1 += metrics.metric1;
      sumMetric2 += metrics.metric2;
      sumGoals += metrics.goalsScoreMax80;

      const picBlock2Letter = colIndexToLetter(3 + idx);
      const mainCnt = picClosed.filter((p) => classifySheetGroup(p) === 'MAIN').length;
      const addCnt = picClosed.filter((p) => classifySheetGroup(p) === 'ADDITIONAL').length;
      const panelMiCnt = picClosed.filter((p) => classifySheetGroup(p) === 'ADDITIONAL_PANEL_MI').length;
      const breakdownParts = [`Main: ${mainCnt}`, `Additional: ${addCnt}`];
      if (effectiveSection === 'IMP' || panelMiCnt > 0) {
        breakdownParts.push(`Panel MI: ${panelMiCnt}`);
      }
      const syncNote = `${totalClosedPic} Closed (${breakdownParts.join(', ')}) · ${metrics.profileLabel}`;

      const cB = sheet.getCell(r, 2);
      cB.value = pic.nik && pic.nik !== '-' ? `${pic.fullName} (${pic.nik})` : pic.fullName;
      cB.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

      const cC = sheet.getCell(r, 3);
      cC.value = { formula: `${picBlock2Letter}${b2TotalRow}`, result: totalClosedPic };
      cC.numFmt = '#,##0';

      const cD = sheet.getCell(r, 4);
      cD.value = { formula: `C${r}-E${r}`, result: onTimeCount };
      cD.numFmt = '#,##0';

      const cE = sheet.getCell(r, 5);
      cE.value = delayedCount;
      cE.numFmt = '#,##0';

      const cF = sheet.getCell(r, 6);
      cF.value = slaInfo
        ? { formula: `SLA!D${slaInfo.rowNum}`, result: slaCount }
        : slaCount;
      cF.numFmt = '#,##0';

      const cG = sheet.getCell(r, 7);
      cG.value = metrics.metric1;
      cG.numFmt = '#,##0';

      const cH = sheet.getCell(r, 8);
      cH.value = metrics.metric2;
      cH.numFmt = meta.rekapMetric2Format === 'percent' ? '0.0%' : '#,##0';
      cH.alignment = {
        vertical: 'middle',
        horizontal: meta.rekapMetric2Format === 'currency' ? 'right' : 'center',
      };

      const cI = sheet.getCell(r, 9);
      cI.value = metrics.goalsScoreMax80;
      cI.numFmt = '0.00';

      const cJ = sheet.getCell(r, 10);
      cJ.value = syncNote;
      cJ.fill = solidFill('FFE2EFDA');
      cJ.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

      for (let c = 2; c <= 12; c++) {
        const cell = sheet.getCell(r, c);
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1F1F1F' } };
        if (c >= 3 && c <= 9 && c !== 8) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
        if (zebra && c < 10) cell.fill = zebra;
        cell.border = THIN_BORDER;
      }
    });
  }

  const b3LastRow = Math.max(b3FirstRow, b3FirstRow + scopedPics.length - 1);
  const b3TotalRow = b3LastRow + 1;
  sheet.getRow(b3TotalRow).height = 24;
  sheet.mergeCells(`J${b3TotalRow}:L${b3TotalRow}`);

  sheet.getCell(b3TotalRow, 2).value = `TOTAL / RATA-RATA TIM ${meta.shortLabel}`;
  sheet.getCell(b3TotalRow, 2).alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getCell(b3TotalRow, 3).value = {
    formula: `SUM(C${b3FirstRow}:C${b3LastRow})`,
    result: b2GrandSum,
  };
  sheet.getCell(b3TotalRow, 4).value = {
    formula: `SUM(D${b3FirstRow}:D${b3LastRow})`,
    result: sumOnTime,
  };
  sheet.getCell(b3TotalRow, 5).value = {
    formula: `SUM(E${b3FirstRow}:E${b3LastRow})`,
    result: sumDelayed,
  };
  sheet.getCell(b3TotalRow, 6).value = {
    formula: `SUM(F${b3FirstRow}:F${b3LastRow})`,
    result: sumSlaLinked,
  };
  sheet.getCell(b3TotalRow, 7).value = {
    formula: `SUM(G${b3FirstRow}:G${b3LastRow})`,
    result: sumMetric1,
  };
  sheet.getCell(b3TotalRow, 8).value =
    meta.rekapMetric2Format === 'percent'
      ? {
          formula: `AVERAGE(H${b3FirstRow}:H${b3LastRow})`,
          result: scopedPics.length > 0 ? sumMetric2 / scopedPics.length : 0,
        }
      : {
          formula: `SUM(H${b3FirstRow}:H${b3LastRow})`,
          result: sumMetric2,
        };
  sheet.getCell(b3TotalRow, 9).value = {
    formula: `AVERAGE(I${b3FirstRow}:I${b3LastRow})`,
    result: scopedPics.length > 0 ? Number((sumGoals / scopedPics.length).toFixed(2)) : 0,
  };
  sheet.getCell(b3TotalRow, 10).value =
    effectiveSection === 'IMP'
      ? '*Seluruh perhitungan KPI IMP mencakup Main Project, Additional Project & Additional Panel MI.'
      : `*Rekonsiliasi otomatis berdasarkan data Timeline SLA & Support Data ${resolvedYear}.`;
  sheet.getCell(b3TotalRow, 10).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

  for (let c = 2; c <= 12; c++) {
    const cell = sheet.getCell(b3TotalRow, c);
    cell.fill = solidFill('FFE6F9E6');
    cell.font = { name: 'Calibri', size: 11, bold: true };
    if (c >= 3 && c <= 7) {
      cell.numFmt = '#,##0';
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    } else if (c === 8) {
      cell.numFmt = meta.rekapMetric2Format === 'percent' ? '0.0%' : '#,##0';
      cell.alignment = {
        vertical: 'middle',
        horizontal: meta.rekapMetric2Format === 'currency' ? 'right' : 'center',
      };
    } else if (c === 9) {
      cell.numFmt = '0.00';
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    }
    cell.border = TOTAL_ROW_BORDER;
  }

  // =========================================================================
  // BLOCK 4: DAFTAR RINCIAN REKAP CLOSED PROJECT PER PIC
  // =========================================================================
  const b4TitleRow = b3TotalRow + 3;
  sheet.getCell(b4TitleRow, 2).value = `4. DAFTAR RINCIAN REKAP CLOSED PROJECT ${resolvedYear} PER PIC`;
  sheet.getCell(b4TitleRow, 2).font = { name: 'Calibri', size: 11, bold: true };

  let curRow = b4TitleRow + 2;
  scopedPics.forEach((pic) => {
    const picClosed = closedByPic.get(pic.picKey) || [];
    if (picClosed.length === 0) return;

    // PIC Sub-table header
    sheet.getRow(curRow).height = 24;
    sheet.mergeCells(`E${curRow}:K${curRow}`);
    const subHeaders: Array<[number, string]> = [
      [2, 'PIC'],
      [3, 'NIK'],
      [4, 'Bulan'],
      [5, 'Nama Project'],
      [12, 'Total / Bulan'],
    ];
    subHeaders.forEach(([col, text]) => {
      const cell = sheet.getCell(curRow, col);
      cell.value = text;
      cell.fill = solidFill('FFCCFFCC');
      cell.font = { name: 'Calibri', size: 11, bold: true };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });
    for (let c = 2; c <= 12; c++) {
      sheet.getCell(curRow, c).border = THIN_BORDER;
    }
    curRow++;

    // Group PIC closed projects by month
    const byMonth = new Map<number, Project[]>();
    picClosed.forEach((p) => {
      const mIdx = resolveClosedProjectMonthIndex(p);
      if (!byMonth.has(mIdx)) byMonth.set(mIdx, []);
      byMonth.get(mIdx)!.push(p);
    });
    const sortedMonths = Array.from(byMonth.keys()).sort((a, b) => a - b);

    const picStartRow = curRow;
    sortedMonths.forEach((mIdx, mOrder) => {
      const monthProjects = byMonth.get(mIdx) || [];
      const mStart = curRow;
      const mEnd = curRow + monthProjects.length - 1;
      const mFill = solidFill(mOrder % 2 === 1 ? 'FFF4F7FB' : 'FFFFFFFF');

      monthProjects.forEach((p) => {
        const r = curRow;
        sheet.getRow(r).height = 20;
        sheet.mergeCells(`E${r}:K${r}`);

        const catLabel = getProjectSheetGroupLabel(classifySheetGroup(p));
        const cName = sheet.getCell(r, 5);
        cName.value = `${p.namaProject} (${catLabel})`;
        cName.fill = mFill;
        cName.font = { name: 'Calibri', size: 10, color: { argb: 'FF1F1F1F' } };
        cName.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

        for (let c = 2; c <= 12; c++) {
          const cell = sheet.getCell(r, c);
          if (c !== 2 && c !== 3) cell.fill = mFill;
          cell.border = THIN_BORDER;
        }
        curRow++;
      });

      if (mEnd > mStart) {
        sheet.mergeCells(`D${mStart}:D${mEnd}`);
        sheet.mergeCells(`L${mStart}:L${mEnd}`);
      }
      const cBulan = sheet.getCell(mStart, 4);
      cBulan.value = MONTHS_ID[mIdx];
      cBulan.fill = mFill;
      cBulan.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F1F1F' } };
      cBulan.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

      const cCount = sheet.getCell(mStart, 12);
      cCount.value = {
        formula: `COUNTA(E${mStart}:E${mEnd})&" PROJECT"`,
        result: `${monthProjects.length} PROJECT`,
      };
      cCount.fill = mFill;
      cCount.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F1F1F' } };
      cCount.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });

    const picEndRow = curRow - 1;
    if (picEndRow > picStartRow) {
      sheet.mergeCells(`B${picStartRow}:B${picEndRow}`);
      sheet.mergeCells(`C${picStartRow}:C${picEndRow}`);
    }
    const cPicName = sheet.getCell(picStartRow, 2);
    cPicName.value = pic.fullName;
    cPicName.fill = solidFill('FFFFFFFF');
    cPicName.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F1F1F' } };
    cPicName.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

    const cPicNik = sheet.getCell(picStartRow, 3);
    cPicNik.value = pic.nik;
    cPicNik.fill = solidFill('FFFFFFFF');
    cPicNik.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F1F1F' } };
    cPicNik.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

    curRow++; // Blank separator row before next PIC
  });
}

/**
 * Builds the standardized Project Hub Timeline SLA Excel workbook:
 * - Standard sections (NPL, RTL, MTPP, LAB, ADM): 4 sheets (`MAIN PROJECT <YEAR>`, `ADDITIONAL PROJECT`, `SLA`, `REKAP CLOSED PROJECT`)
 * - IMP (or when Additional Panel MI projects are present): 5 sheets (`+ ADDITIONAL PANEL MI`)
 */
export function buildTimelineWorkbook(
  projects: Project[],
  year: string = '2026',
  sectionScope: Section = 'MTPP',
  ctx?: TimelineExportContext
): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'R&D Synergy 2.0';
  workbook.created = new Date();

  const resolvedYear =
    year && year !== 'All'
      ? year
      : extractYearFromDate(projects.find((p) => p.targetPenyelesaian)?.targetPenyelesaian) ||
        String(new Date().getFullYear());

  const uniqueSections = Array.from(new Set(projects.map((p) => p.section)));
  const effectiveSection: Section =
    sectionScope !== 'All'
      ? sectionScope
      : uniqueSections.length === 1
      ? uniqueSections[0]
      : 'All';

  const cutoffDate = ctx?.cutoffDate || new Date();
  const manualKPIs = ctx?.manualKPIs || {};
  const teamUsers = ctx?.teamUsers || [];

  const mainProjects = projects.filter((p) => classifySheetGroup(p) === 'MAIN');
  const additionalProjects = projects.filter((p) => classifySheetGroup(p) === 'ADDITIONAL');
  const panelMiProjects = projects.filter((p) => classifySheetGroup(p) === 'ADDITIONAL_PANEL_MI');
  const includePanelMiSheet = effectiveSection === 'IMP' || panelMiProjects.length > 0;

  const sheetRefs: ProjectSheetSummaryRef[] = [];
  sheetRefs.push(
    buildStandardProjectSheet(workbook, 'MAIN', mainProjects, resolvedYear, effectiveSection, cutoffDate)
  );
  sheetRefs.push(
    buildStandardProjectSheet(
      workbook,
      'ADDITIONAL',
      additionalProjects,
      resolvedYear,
      effectiveSection,
      cutoffDate
    )
  );
  if (includePanelMiSheet) {
    sheetRefs.push(
      buildStandardProjectSheet(
        workbook,
        'ADDITIONAL_PANEL_MI',
        panelMiProjects,
        resolvedYear,
        effectiveSection,
        cutoffDate
      )
    );
  }

  const scopedPics = resolveScopedPics(projects, effectiveSection, ctx);
  const { picSlaRowMap } = buildSlaSheet(
    workbook,
    scopedPics,
    manualKPIs,
    resolvedYear,
    effectiveSection,
    ctx?.currentUser
  );

  buildRekapClosedSheet(
    workbook,
    sheetRefs,
    projects,
    scopedPics,
    picSlaRowMap,
    manualKPIs,
    teamUsers,
    resolvedYear,
    effectiveSection,
    cutoffDate
  );

  sanitizeWorkbookForExport(workbook);
  return workbook;
}

export async function exportToExcel(
  projects: Project[],
  role: Role,
  year: string = 'All',
  sectionScope: Section = 'All',
  ctx?: TimelineExportContext
) {
  const workbook = buildTimelineWorkbook(projects, year, sectionScope, ctx);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const sectionSuffix = sectionScope && sectionScope !== 'All' ? `_${sectionScope}` : '';
  downloadBlob(
    blob,
    `TIMELINE_SLA_${year}${sectionSuffix}_${role.replace(/[^a-zA-Z0-9]/g, '_')}_${getWibTodayISO()}.xlsx`
  );
}
