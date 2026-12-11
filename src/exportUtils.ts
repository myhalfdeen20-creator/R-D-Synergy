import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Project, Role, Section, EmployeeSupportData, SLA_STEPS } from './types';
import {
  getProjectKPI,
  getEffectiveProjectStatus,
  buildCumulativeMonthlyKPI,
  MONTHS,
  extractYearFromDate,
  isValidISODate,
} from './utils';
import {
  getSection10HeaderRow9,
  normalizeCodeSuffix,
  resolveSection10RowHeight,
  SECTION10_COL_WIDTHS_ADDITIONAL,
  SECTION10_COL_WIDTHS_MAIN,
  SECTION10_GROUP_HEIGHTS,
  SECTION10_HEADER_ROW10,
  SECTION10_MERGE_Z_CODES,
  SECTION10_SHARED_AF_PAIRS,
} from './excelSpec';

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

const formatTargetDate = (dateStr: string) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime())
    ? dateStr
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const SECTION_TITLES: Record<Section, string> = {
  All: 'ALL R&D SECTIONS (NPL, RTL, IMP, MTPP, LAB, ADM)',
  MTPP: 'SECTION MACHINE, TOOLS, PLANT, PACKAGING RESEARCH IMPROVEMENT',
  NPL: 'SECTION NEW PRODUCT LAUNCH (NPL)',
  RTL: 'SECTION READY TO EAT / LONG-TERM RESEARCH (RTL)',
  IMP: 'SECTION PRODUCT IMPROVEMENT (IMP)',
  LAB: 'SECTION LABORATORY & ANALYSIS (LAB)',
  ADM: 'SECTION ADMIN R&D (ADM)',
};

const GROUP_TITLES: Record<string, string> = {
  MTP: 'OPTIMALISASI MESIN, TOOLS, IMPROVEMENT STORE DAN PLANT',
  PACK: 'ALTERNATIF CUTLERY/STUDY PACKAGING',
  MTADD: 'MESIN, TOOLS, IMPROVEMENT STORE DAN PLANT',
  PACKADD: 'PACKAGING (ALTERNATIF/STUDY/TRIAL)',
  NUTFACTS: 'NUTRITION FACTS & MATRIKS ALLERGEN',
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

const DATE_NUM_FMT = 'dddd, dd mmmm yyyy';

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

function inferSheetGroup(p: Project): 'MAIN' | 'ADDITIONAL' {
  if (p.sheetGroup === 'MAIN' || p.sheetGroup === 'ADDITIONAL') return p.sheetGroup;
  const code = (p.kodeProject || '').toUpperCase();
  if (code.includes('MTADD') || code.includes('PACKADD') || code.includes('NUTFACTS') || code.includes('ADD')) {
    return 'ADDITIONAL';
  }
  return 'MAIN';
}

function inferProjectGroup(p: Project, sheetType: 'MAIN' | 'ADDITIONAL'): string {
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
  return `${p.section} ${sheetType}`;
}

function resolveGroupTitle(groupKey: string): string {
  return GROUP_TITLES[groupKey] || groupKey;
}

function getStageColNumber(stageIdx: number): number {
  // B=2..H=8, I=9(S1), J=10(S2), K=11(S3), L=12(S4), M=13(S5), N=14(S6a), O=15(S6b), P=16(S7)..W=23(S14)
  return stageIdx <= 5 ? 9 + stageIdx : 10 + stageIdx;
}

function getCategoryStyle(kategori: Project['kategori']): { fill: ExcelJS.Fill; fontColor: string } {
  if (kategori === 'Heavy') return { fill: solidFill('FFFF0000'), fontColor: 'FF000000' };
  if (kategori === 'Medium') return { fill: solidFill('FF002060'), fontColor: 'FFFFFFFF' };
  return { fill: solidFill('FFF24FBD'), fontColor: 'FF000000' };
}

function getStatusRowFill(status: Project['status'], sheetType: 'MAIN' | 'ADDITIONAL'): ExcelJS.Fill | null {
  if (status === 'Completed') return solidFill('FF21EC12');
  if (status === 'Hold/Cancel') return solidFill(sheetType === 'MAIN' ? 'FFD9D9D9' : 'FF7F7F7F');
  return null;
}

function formatExcelNote(comment: string, sectionScope: Section): string {
  const trimmed = comment.trim();
  if (!trimmed) return '';
  if (/^(?!actual\b)[^\n:]+:\s*\r?\n/i.test(trimmed)) return trimmed;
  // Section 10.10 reference MTPP workbook expects author prefix on MTPP notes; other sections stay clean.
  if (sectionScope === 'MTPP') {
    return `melia.ningtyas:\n${trimmed}`;
  }
  return trimmed;
}

function buildSection10Sheet(
  workbook: ExcelJS.Workbook,
  sheetType: 'MAIN' | 'ADDITIONAL',
  sheetProjects: Project[],
  displayYear: string,
  sectionScope: Section
) {
  const isMain = sheetType === 'MAIN';
  const sheetName = isMain ? `MAIN PROJECT ${displayYear}` : 'ADDITIONAL PROJECT';
  const baseFontSize = isMain ? 14 : 12;

  const sheet = workbook.addWorksheet(sheetName, {
    properties: {
      tabColor: { argb: isMain ? 'FFFF0000' : 'FF002060' },
    },
    views: [{ state: 'frozen', xSplit: 8, ySplit: 11, zoomScale: 70 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'portrait',
      margins: { left: 0.75, right: 0.75, top: 1, bottom: 1, header: 0.3, footer: 0.3 },
    },
  });

  // Column widths matching Section 10.3
  const colWidths = isMain ? SECTION10_COL_WIDTHS_MAIN : SECTION10_COL_WIDTHS_ADDITIONAL;
  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  // Title rows height (Section 10.1)
  for (let r = 2; r <= 8; r++) {
    sheet.getRow(r).height = 15.75;
  }

  // Block Title (Rows 2–7, Section 10.4)
  const titleFont: Partial<ExcelJS.Font> = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF000000' } };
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
    : sectionScope === 'MTPP'
    ? `TIMELINE SLA - ADDITIONAL PROJECT ${displayYear} (MACHINE, TOOLS, PACKAGING & PLANT RESEARCH IMPROVEMENT)`
    : `TIMELINE SLA - ADDITIONAL PROJECT ${displayYear} (${sectionScope === 'All' ? 'ALL R&D SECTIONS' : sectionScope})`;
  sheet.getCell('B5').font = titleFont;

  const sectionLabelCell = sheet.getCell('B7');
  sectionLabelCell.value = SECTION_TITLES[sectionScope] || `SECTION ${sectionScope}`;
  sectionLabelCell.font = titleFont;
  // Extend yellow highlight across B7:E7 so full section title has continuous highlight
  for (let c = 2; c <= 5; c++) {
    sheet.getCell(7, c).fill = solidFill('FFFFFF00');
  }

  // Header Rows 9–10 (Section 10.1 & 10.5)
  sheet.getRow(9).height = isMain ? 40 : 77;
  sheet.getRow(10).height = isMain ? 143 : 80;

  const headerTextsRow9 = getSection10HeaderRow9(isMain);

  Object.entries(headerTextsRow9).forEach(([ref, text]) => {
    sheet.getCell(ref).value = text;
  });
  Object.entries(SECTION10_HEADER_ROW10).forEach(([ref, text]) => {
    sheet.getCell(ref).value = text;
  });

  // Merge Header Cells exactly per Section 10.5
  const verticalHeaderCols = ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'AB', 'AC', 'AD', 'AE', 'AF'];
  verticalHeaderCols.forEach((col) => {
    sheet.mergeCells(`${col}9:${col}10`);
  });
  sheet.mergeCells('N9:O9');
  sheet.mergeCells('X9:Y9');
  sheet.mergeCells('Z9:AA9');

  for (let r = 9; r <= 10; r++) {
    for (let c = 2; c <= 32; c++) {
      const cell = sheet.getCell(r, c);
      cell.fill = solidFill('FFCCFFCC');
      cell.font = { name: 'Calibri', size: baseFontSize, bold: true, color: { argb: 'FF000000' } };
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

  // Canonical order for MTPP groups
  const canonicalOrder = isMain ? ['MTP', 'PACK'] : ['MTADD', 'PACKADD', 'NUTFACTS'];
  orderedGroupKeys.sort((a, b) => {
    const ia = canonicalOrder.indexOf(a);
    const ib = canonicalOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  const holdFill = solidFill(isMain ? 'FFD9D9D9' : 'FF7F7F7F');
  let currentRow = 11;

  orderedGroupKeys.forEach((gk) => {
    const list = grouped.get(gk) || [];
    if (list.length === 0) return;

    // Group Title Row (Section 10.6)
    const groupRow = sheet.getRow(currentRow);
    groupRow.height = SECTION10_GROUP_HEIGHTS[gk] ?? (isMain ? 22 : 28);
    if (isMain) {
      sheet.mergeCells(`B${currentRow}:H${currentRow}`);
    } else if (gk === 'NUTFACTS') {
      sheet.mergeCells(`B${currentRow}:D${currentRow}`);
    }
    const groupCell = sheet.getCell(currentRow, 2);
    groupCell.value = resolveGroupTitle(gk);
    groupCell.font = { name: 'Calibri', size: baseFontSize, bold: true, italic: true, color: { argb: 'FF000000' } };
    groupCell.alignment = { vertical: 'middle', horizontal: 'left' };

    const groupBg = solidFill(isMain ? 'FFFFF2CC' : 'FFFFCC00');
    for (let c = 2; c <= 32; c++) {
      const cell = sheet.getCell(currentRow, c);
      cell.fill = groupBg;
      cell.border = THIN_BORDER;
    }
    currentRow++;

    // Track previous single-row project for Section 10.7 shared AF cross-project merges
    let prevRowInfo: { suffix: string; rowNum: number; hasNotes: boolean } | null = null;

    // Data Rows
    list.forEach((proj, idx) => {
      const baseRowNum = currentRow;
      const codeSuffix = normalizeCodeSuffix(proj.kodeProject);
      const extendsList = proj.extendHistory || [];
      const hasExtends = extendsList.length > 0;

      const row = sheet.getRow(baseRowNum);
      row.height = resolveSection10RowHeight(proj.kodeProject, 'Rencana', proj.notes, isMain);

      const statusFill = getStatusRowFill(proj.status, sheetType);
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

      // Determine which stage comments belong to the last Extend row (e.g. MTADD-15 S10 & S13 per Table D)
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

      // B: Kategori
      const cellB = sheet.getCell(baseRowNum, 2);
      cellB.value = proj.kategori.toUpperCase();
      cellB.fill = catStyle.fill;
      cellB.font = { name: 'Calibri', size: baseFontSize, bold: true, color: { argb: catStyle.fontColor } };
      cellB.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

      // C: No
      const cellC = sheet.getCell(baseRowNum, 3);
      cellC.value = idx + 1;
      cellC.font = { name: 'Calibri', size: baseFontSize };
      cellC.alignment = { vertical: 'middle', horizontal: 'center' };

      // D: Kode
      const cellD = sheet.getCell(baseRowNum, 4);
      cellD.value = proj.kodeProject;
      cellD.font = { name: 'Calibri', size: baseFontSize, bold: false };
      cellD.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

      // E: Nama Project (Section 10.11: restore ' — ' to newline; Section 10.7: center except PACK-01..10 left)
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

      // H: Target Penyelesaian (initial target date on Rencana row, or targetNote text if empty)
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

      // Status fill on C–H and AC–AF (Section 10.7)
      if (statusFill) {
        [3, 4, 5, 6, 7, 8, 29, 30, 31, 32].forEach((c) => {
          sheet.getCell(baseRowNum, c).fill = statusFill;
        });
      }

      // I..W: 14 Stages (with N=PT1, O=PT2) following Section 10.7 color rule
      const emptyStageFill = solidFill(
        proj.status === 'Hold/Cancel' && isMain ? 'FFD9D9D9' : 'FF7F7F7F'
      );
      // On Extend projects, the Rencana row displays original pre-extend stage dates while Extend rows display revised dates
      const stageTargetDates =
        hasExtends && proj.initialTargetDates
          ? { ...(proj.targetDates || {}), ...proj.initialTargetDates }
          : proj.targetDates || {};
      const stageComments = proj.stageComments || {};

      const resolveScheduledStageFill = (sIdx: number): ExcelJS.Fill | null => {
        if (proj.status === 'Completed' || proj.steps[sIdx]) {
          return solidFill('FFFBE5D6');
        }
        if (proj.status === 'Hold/Cancel') {
          return holdFill;
        }
        // On-Going / Overdue incomplete stage: no fill (white) per Section 10.7
        return null;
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
            cell.note = formatExcelNote(comment, sectionScope);
          }
        } else if (comment && !skipped[sIdx]) {
          // Shelf-life / text-valued stage cell (e.g. S7)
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

      // X (24): Target Awal, Y (25): Target Perubahan (Section 10.7 & 10.8)
      // When a project has Extend rows, the Rencana row shows initial target (X = Y, delay = 0);
      // revised target & cumulative delay live on the Extend rows directly underneath.
      const cellX = sheet.getCell(baseRowNum, 24);
      const cellY = sheet.getCell(baseRowNum, 25);
      const xDate = isoToExcelDate(proj.initialTargetDate || proj.targetPenyelesaian);
      const yDate = hasExtends ? xDate : isoToExcelDate(proj.targetPenyelesaian);

      if (xDate) {
        cellX.value = xDate;
        cellX.numFmt = DATE_NUM_FMT;
        if (proj.status === 'Completed') cellX.fill = solidFill('FFFBE5D6');
        else if (proj.status === 'Hold/Cancel') cellX.fill = holdFill;
      } else if (proj.status === 'Hold/Cancel') {
        cellX.fill = holdFill;
      }

      if (yDate) {
        cellY.value = yDate;
        cellY.numFmt = DATE_NUM_FMT;
        if (proj.status === 'Completed') cellY.fill = solidFill('FFFBE5D6');
        else if (proj.status === 'Hold/Cancel') cellY.fill = holdFill;
      } else if (proj.status === 'Hold/Cancel') {
        cellY.fill = holdFill;
      }

      cellX.font = { name: 'Calibri', size: baseFontSize };
      cellX.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cellY.font = { name: 'Calibri', size: baseFontSize };
      cellY.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

      // Z (26): Durasi Awal, AA (27): Durasi Perubahan, AB (28): Kemunduran (Formulas per Section 10.8)
      const cellZ = sheet.getCell(baseRowNum, 26);
      const cellAA = sheet.getCell(baseRowNum, 27);
      const cellAB = sheet.getCell(baseRowNum, 28);

      const s1Date = isoToExcelDate(stageTargetDates[0]);
      if (xDate && s1Date) {
        const zVal = Math.round((xDate.getTime() - s1Date.getTime()) / 86400000);
        cellZ.value = { formula: `X${baseRowNum}-I${baseRowNum}`, result: zVal };
      } else {
        cellZ.value = '';
      }

      if (yDate && s1Date) {
        const aaVal = Math.round((yDate.getTime() - s1Date.getTime()) / 86400000);
        cellAA.value = { formula: `Y${baseRowNum}-I${baseRowNum}`, result: aaVal };
      } else {
        cellAA.value = '';
      }

      const baseDelayVal = hasExtends ? 0 : proj.delayDays || 0;
      const baseHasDelay = baseDelayVal > 0;
      if (xDate && yDate && s1Date) {
        const abVal = hasExtends
          ? 0
          : Math.max(0, Math.round((yDate.getTime() - xDate.getTime()) / 86400000));
        cellAB.value = { formula: `AA${baseRowNum}-Z${baseRowNum}`, result: abVal };
      } else if (baseHasDelay) {
        cellAB.value = baseDelayVal;
      } else if (totalProses > 0) {
        cellAB.value = 0;
      } else {
        cellAB.value = '';
      }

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
      if (proj.status === 'Hold/Cancel') {
        cellZ.fill = holdFill;
        cellAA.fill = holdFill;
        cellAB.fill = holdFill;
      }

      // AC (29): Total Proses, AD (30): Actual Proses, AE (31): Progress (%), AF (32): PROGRESS narasi
      const cellAC = sheet.getCell(baseRowNum, 29);
      const cellAD = sheet.getCell(baseRowNum, 30);
      const cellAE = sheet.getCell(baseRowNum, 31);
      const cellAF = sheet.getCell(baseRowNum, 32);

      cellAC.value = totalProses > 0 ? totalProses : '';
      cellAD.value = totalProses > 0 ? actualProses : '';
      if (totalProses > 0) {
        cellAE.value = {
          formula: `IF(AC${baseRowNum}>0,AD${baseRowNum}/AC${baseRowNum},0)`,
          result: actualProses / totalProses,
        };
        cellAE.numFmt = '0.0%';
      } else {
        cellAE.value = '';
      }
      cellAF.value = proj.notes || '';

      [cellAC, cellAD, cellAE].forEach((cell) => {
        cell.font = { name: 'Calibri', size: baseFontSize, bold: cell === cellAE };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });
      cellAF.font = { name: 'Calibri', size: baseFontSize };
      cellAF.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

      for (let c = 2; c <= 32; c++) {
        sheet.getCell(baseRowNum, c).border = THIN_BORDER;
      }

      // Section 10.7 cross-project shared AF merge (e.g. MTADD-45/46, PACKADD-24/25, PACKADD-28/29)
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

      // Write Extend Rows directly below parent (Section 10.7 & 10.8)
      if (hasExtends) {
        const shortName = proj.namaProject.split(' — ')[0].trim();
        const mergeColX = extendsList.every((ext) => !ext.initialTarget);
        const mergeColZ = SECTION10_MERGE_Z_CODES.has(codeSuffix);
        const extScheduledFill =
          proj.status === 'Completed'
            ? solidFill('FFFBE5D6')
            : proj.status === 'Hold/Cancel'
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

          // E: yellow background + (extend process)
          const extE = sheet.getCell(extRowNum, 5);
          extE.value = `${shortName}\n(extend process)`;
          extE.fill = solidFill('FFFFFF00');
          extE.font = { name: 'Calibri', size: baseFontSize, bold: true, color: { argb: 'FF000000' } };
          extE.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

          // H: extend target
          const extH = sheet.getCell(extRowNum, 8);
          const extHDate = isoToExcelDate(ext.targetDate || ext.revisedTarget);
          if (extHDate) {
            extH.value = extHDate;
            extH.numFmt = DATE_NUM_FMT;
          }
          extH.font = { name: 'Calibri', size: baseFontSize, bold: true, color: { argb: 'FF1F4E79' } };
          extH.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
          if (statusFill) extH.fill = statusFill;

          // Stage dates I..W (Section 10.7: #FBE5D6 only if CLOSED, none if ON GOING/OVERDUE, #7F7F7F if empty)
          const extTargets = ext.targetDates || {};
          for (let sIdx = 0; sIdx < SLA_STEPS.length; sIdx++) {
            const colNum = getStageColNumber(sIdx);
            const cell = sheet.getCell(extRowNum, colNum);
            const dt = isoToExcelDate(extTargets[sIdx]);
            if (dt) {
              cell.value = dt;
              cell.numFmt = DATE_NUM_FMT;
              if (extScheduledFill) cell.fill = extScheduledFill;
              cell.font = { name: 'Calibri', size: baseFontSize, bold: true, color: { argb: 'FF1F4E79' } };
              if (extendCommentTargetIdx.get(sIdx) === extIdx && stageComments[sIdx]) {
                cell.note = formatExcelNote(stageComments[sIdx], sectionScope);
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
                if (extScheduledFill) pt2Cell.fill = extScheduledFill;
                pt2Cell.font = { name: 'Calibri', size: baseFontSize, bold: true, color: { argb: 'FF1F4E79' } };
              } else {
                pt2Cell.value = '';
                pt2Cell.fill = solidFill('FF7F7F7F');
              }
              pt2Cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
            }
          }

          // X, Y, Z, AA, AB on Extend row (Section 10.7 & 10.8)
          const extXDate = mergeColX ? null : isoToExcelDate(ext.initialTarget);
          const extYDate = isoToExcelDate(ext.revisedTarget || ext.targetDate);
          const extX = sheet.getCell(extRowNum, 24);
          const extY = sheet.getCell(extRowNum, 25);

          if (!mergeColX) {
            if (extXDate) {
              extX.value = extXDate;
              extX.numFmt = DATE_NUM_FMT;
              if (extScheduledFill) extX.fill = extScheduledFill;
            }
            extX.font = { name: 'Calibri', size: baseFontSize, bold: true, color: { argb: 'FF1F4E79' } };
            extX.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
          }

          if (extYDate) {
            extY.value = extYDate;
            extY.numFmt = DATE_NUM_FMT;
            if (extScheduledFill) extY.fill = extScheduledFill;
          }
          extY.font = { name: 'Calibri', size: baseFontSize, bold: true, color: { argb: 'FF1F4E79' } };
          extY.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

          const extZ = sheet.getCell(extRowNum, 26);
          const extAA = sheet.getCell(extRowNum, 27);
          const extAB = sheet.getCell(extRowNum, 28);

          if (!mergeColZ) {
            const zRefDate = extXDate || xDate;
            const zFormulaXCell = mergeColX ? `X${baseRowNum}` : `X${extRowNum}`;
            if (zRefDate && s1Date) {
              extZ.value = {
                formula: `${zFormulaXCell}-I${baseRowNum}`,
                result: Math.round((zRefDate.getTime() - s1Date.getTime()) / 86400000),
              };
            }
            extZ.font = { name: 'Calibri', size: baseFontSize };
            extZ.alignment = { vertical: 'middle', horizontal: 'center' };
          }

          if (extYDate && s1Date) {
            extAA.value = {
              formula: `Y${extRowNum}-I${baseRowNum}`,
              result: Math.round((extYDate.getTime() - s1Date.getTime()) / 86400000),
            };
          }

          const extDelay =
            ext.delayDays !== undefined
              ? ext.delayDays
              : extYDate && xDate
              ? Math.max(0, Math.round((extYDate.getTime() - xDate.getTime()) / 86400000))
              : 0;
          const extHasDelay = extDelay > 0;

          if (extYDate && xDate && s1Date) {
            // Section 10.8: Extend cumulative delay compares AA{r} against base Rencana duration Z{b}
            extAB.value = {
              formula: `AA${extRowNum}-Z${baseRowNum}`,
              result: extDelay,
            };
          } else {
            extAB.value = extDelay;
          }

          extAA.font = {
            name: 'Calibri',
            size: baseFontSize,
            bold: extHasDelay,
            color: { argb: extHasDelay ? 'FFFF0000' : 'FF000000' },
          };
          extAB.font = {
            name: 'Calibri',
            size: baseFontSize,
            bold: extHasDelay,
            color: { argb: extHasDelay ? 'FFFF0000' : 'FF000000' },
          };
          extAA.alignment = { vertical: 'middle', horizontal: 'center' };
          extAB.alignment = { vertical: 'middle', horizontal: 'center' };

          for (let c = 2; c <= 32; c++) {
            sheet.getCell(extRowNum, c).border = THIN_BORDER;
          }
          currentRow++;
        });

        // Vertically merge shared columns across parent + extend rows (Section 10.7)
        const lastExtRow = currentRow - 1;
        const mergeCols = ['B', 'C', 'D', 'F', 'G', 'AC', 'AD', 'AE', 'AF'];
        if (mergeColX) mergeCols.push('X');
        if (mergeColZ) mergeCols.push('Z');
        mergeCols.forEach((col) => {
          sheet.mergeCells(`${col}${baseRowNum}:${col}${lastExtRow}`);
        });
      }
    });
  });

  const lastDataRow = Math.max(10, currentRow - 1);

  // Clean AutoFilter ONLY on data rows (Section 10.12: do NOT cover recap blocks)
  sheet.autoFilter = {
    from: { row: 10, column: 2 },
    to: { row: lastDataRow, column: 32 },
  };

  // Dynamic Recap Blocks (Section 10.9)
  const countBy = (statusPred: (p: Project) => boolean, kat?: Project['kategori']) =>
    sheetProjects.filter((p) => statusPred(p) && (!kat || p.kategori === kat)).length;

  const closedH = countBy((p) => getEffectiveProjectStatus(p) === 'Completed', 'Heavy');
  const closedM = countBy((p) => getEffectiveProjectStatus(p) === 'Completed', 'Medium');
  const closedE = countBy((p) => getEffectiveProjectStatus(p) === 'Completed', 'Easy');
  const closedTotal = closedH + closedM + closedE;

  const ongoingH = countBy((p) => {
    const eff = getEffectiveProjectStatus(p);
    return eff === 'On-Going' || eff === 'Overdue';
  }, 'Heavy');
  const ongoingM = countBy((p) => {
    const eff = getEffectiveProjectStatus(p);
    return eff === 'On-Going' || eff === 'Overdue';
  }, 'Medium');
  const ongoingE = countBy((p) => {
    const eff = getEffectiveProjectStatus(p);
    return eff === 'On-Going' || eff === 'Overdue';
  }, 'Easy');
  const ongoingTotal = ongoingH + ongoingM + ongoingE;

  const holdTotal = countBy((p) => getEffectiveProjectStatus(p) === 'Hold/Cancel');
  const grandTotal = closedTotal + ongoingTotal + holdTotal;

  // Section 10.9 row offsets: MAIN starts at lastDataRow + 4 (row 53), ADDITIONAL at lastDataRow + 2 (row 131)
  const b1Start = lastDataRow + (isMain ? 4 : 2);
  const today = new Date();
  const todayLabel = today.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase();
  const medFillHex = isMain ? 'FF031DBD' : 'FF002060';
  const easyFillHex = isMain ? 'FFF24ABD' : 'FFF24FBD';

  // Helper cell in Column C showing total project count (MAIN: C51 = lastDataRow+2; ADDITIONAL: C132 = b1Start+1)
  const totalHelperRow = isMain ? lastDataRow + 2 : b1Start + 1;
  const totalHelperCell = sheet.getCell(totalHelperRow, 3);
  totalHelperCell.value = grandTotal;
  totalHelperCell.font = { name: 'Calibri', size: 11, bold: true };
  totalHelperCell.alignment = { horizontal: 'center', vertical: 'middle' };
  totalHelperCell.border = THIN_BORDER;

  // Block 1
  sheet.getCell(b1Start, 5).value = 'PENCAPAIAN PER';
  sheet.getCell(b1Start, 5).font = { name: 'Calibri', size: 12, bold: true };
  sheet.getCell(b1Start, 5).alignment = { horizontal: 'center', vertical: 'middle' };
  const dateCell = sheet.getCell(b1Start, 6);
  dateCell.value = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  dateCell.numFmt = 'd-mmm-yy';
  dateCell.font = { name: 'Calibri', size: 12, bold: true };
  dateCell.alignment = { horizontal: 'center', vertical: 'middle' };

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
      labelFill: 'FF1BFF20',
      valF: { formula: `SUM(F${b1Start + 2}:F${b1Start + 4})`, result: closedTotal },
      valG: { formula: `IF($F$${totalRowB1}>0,F${b1Start + 1}/$F$${totalRowB1},0)`, result: grandTotal ? closedTotal / grandTotal : 0 },
      fillFG: 'FFCCFFCC',
      bold: true,
    },
    { offset: 2, label: 'HEAVY PROJECT', labelFill: 'FFFF0000', valF: closedH, fillFG: isMain ? 'FFCCFFCC' : undefined },
    { offset: 3, label: 'MEDIUM PROJECT', labelFill: medFillHex, labelFontColor: 'FFFFFFFF', valF: closedM },
    { offset: 4, label: 'EASY PROJECT', labelFill: easyFillHex, valF: closedE },
    {
      offset: 5,
      label: 'ON GOING PROJECT*',
      valF: { formula: `SUM(F${b1Start + 6}:F${b1Start + 8})`, result: ongoingTotal },
      valG: { formula: `IF($F$${totalRowB1}>0,F${b1Start + 5}/$F$${totalRowB1},0)`, result: grandTotal ? ongoingTotal / grandTotal : 0 },
      bold: true,
    },
    { offset: 6, label: 'HEAVY PROJECT', labelFill: 'FFFF0000', valF: ongoingH },
    { offset: 7, label: 'MEDIUM PROJECT', labelFill: medFillHex, labelFontColor: 'FFFFFFFF', valF: ongoingM },
    { offset: 8, label: 'EASY PROJECT', labelFill: easyFillHex, valF: ongoingE },
    {
      offset: 9,
      label: 'CANCEL/HOLD PROJECT',
      labelFill: 'FF7F7F7F',
      labelFontColor: 'FFFFFFFF',
      valF: holdTotal,
      valG: { formula: `IF($F$${totalRowB1}>0,F${b1Start + 9}/$F$${totalRowB1},0)`, result: grandTotal ? holdTotal / grandTotal : 0 },
      bold: true,
    },
    {
      offset: 10,
      label: 'TOTAL PROJECT',
      valF: { formula: `SUM(F${b1Start + 1},F${b1Start + 5},F${b1Start + 9})`, result: grandTotal },
      valG: { formula: `IF($F$${totalRowB1}>0,F${totalRowB1}/$F$${totalRowB1},0)`, result: grandTotal ? 1 : 0 },
      bold: true,
    },
  ];

  b1Rows.forEach((item) => {
    const r = b1Start + item.offset;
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

  // Helper cell H on CANCEL/HOLD row (MAIN: H62 = F54+F58; ADDITIONAL: H140 = F141-F140)
  const holdRowB1 = b1Start + 9;
  const activeHelperCell = sheet.getCell(holdRowB1, 8);
  activeHelperCell.value = isMain
    ? { formula: `F${b1Start + 1}+F${b1Start + 5}`, result: closedTotal + ongoingTotal }
    : { formula: `F${totalRowB1}-F${holdRowB1}`, result: closedTotal + ongoingTotal };
  activeHelperCell.font = { name: 'Calibri', size: 11, bold: true };
  activeHelperCell.alignment = { horizontal: 'center', vertical: 'middle' };
  activeHelperCell.border = THIN_BORDER;

  // Block 2 (Comparison table per Section 10.9 & reference layout)
  const b2HeaderRow = totalRowB1 + (isMain ? 2 : 3);
  const b2TotalRow = b2HeaderRow + 10;
  const b2FontSize = isMain ? 11 : 12;
  const b2Headers = ['KATEGORI PROJECT', `TARGET JAN-${todayLabel}`, '%', `PENCAPAIAN PER ${todayLabel}`, '%'];

  const buildBlock2Border = (r: number, col: number): Partial<ExcelJS.Borders> => ({
    top: { style: r === b2HeaderRow ? 'medium' : 'thin', color: { argb: 'FF000000' } },
    bottom: { style: r === b2TotalRow ? 'medium' : 'thin', color: { argb: 'FF000000' } },
    left: { style: col === 5 ? 'medium' : 'thin', color: { argb: 'FF000000' } },
    right: { style: col === 9 ? 'medium' : 'thin', color: { argb: 'FF000000' } },
  });

  b2Headers.forEach((h, idx) => {
    const col = 5 + idx;
    const cell = sheet.getCell(b2HeaderRow, col);
    cell.value = h;
    cell.font = { name: 'Calibri', size: b2FontSize, bold: true, color: { argb: 'FF000000' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = buildBlock2Border(b2HeaderRow, col);
  });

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
      labelFill: 'FF1BFF20',
      fVal: { formula: `SUM(F${b2HeaderRow + 2}:F${b2HeaderRow + 4})`, result: closedTotal },
      gVal: { formula: `IF($F$${b2TotalRow}>0,F${b2HeaderRow + 1}/$F$${b2TotalRow},0)`, result: grandTotal ? closedTotal / grandTotal : 0 },
      hVal: { formula: `SUM(H${b2HeaderRow + 2}:H${b2HeaderRow + 4})`, result: closedTotal },
      iVal: { formula: `IF($H$${b2TotalRow}>0,H${b2HeaderRow + 1}/$H$${b2TotalRow},0)`, result: grandTotal ? closedTotal / grandTotal : 0 },
      bold: true,
    },
    { offset: 2, label: 'HEAVY PROJECT', labelFill: 'FFFF0000', fVal: closedH, hVal: closedH },
    { offset: 3, label: 'MEDIUM PROJECT', labelFill: medFillHex, labelFontColor: 'FFFFFFFF', fVal: closedM, hVal: closedM },
    { offset: 4, label: 'EASY PROJECT', labelFill: easyFillHex, fVal: closedE, hVal: closedE },
    {
      offset: 5,
      label: 'ON GOING PROJECT*',
      fVal: { formula: `SUM(F${b2HeaderRow + 6}:F${b2HeaderRow + 8})`, result: ongoingTotal },
      gVal: { formula: `IF($F$${b2TotalRow}>0,F${b2HeaderRow + 5}/$F$${b2TotalRow},0)`, result: grandTotal ? ongoingTotal / grandTotal : 0 },
      hVal: { formula: `SUM(H${b2HeaderRow + 6}:H${b2HeaderRow + 8})`, result: ongoingTotal },
      iVal: { formula: `IF($H$${b2TotalRow}>0,H${b2HeaderRow + 5}/$H$${b2TotalRow},0)`, result: grandTotal ? ongoingTotal / grandTotal : 0 },
      bold: true,
    },
    { offset: 6, label: 'HEAVY PROJECT', labelFill: 'FFFF0000', fVal: ongoingH, hVal: ongoingH },
    { offset: 7, label: 'MEDIUM PROJECT', labelFill: medFillHex, labelFontColor: 'FFFFFFFF', fVal: ongoingM, hVal: ongoingM },
    { offset: 8, label: 'EASY PROJECT', labelFill: easyFillHex, fVal: ongoingE, hVal: ongoingE },
    {
      offset: 9,
      label: 'CANCEL/HOLD PROJECT',
      labelFill: 'FF7F7F7F',
      labelFontColor: 'FFFFFFFF',
      fVal: holdTotal,
      gVal: { formula: `IF($F$${b2TotalRow}>0,F${b2HeaderRow + 9}/$F$${b2TotalRow},0)`, result: grandTotal ? holdTotal / grandTotal : 0 },
      hVal: holdTotal,
      iVal: { formula: `IF($H$${b2TotalRow}>0,H${b2HeaderRow + 9}/$H$${b2TotalRow},0)`, result: grandTotal ? holdTotal / grandTotal : 0 },
      bold: true,
    },
    {
      offset: 10,
      label: 'TOTAL PROJECT',
      fVal: { formula: `F${b2HeaderRow + 1}+F${b2HeaderRow + 5}+F${b2HeaderRow + 9}`, result: grandTotal },
      gVal: { formula: `SUM(G${b2HeaderRow + 1}:G${b2HeaderRow + 9})`, result: grandTotal ? 1 : 0 },
      hVal: { formula: `H${b2HeaderRow + 1}+H${b2HeaderRow + 5}+H${b2HeaderRow + 9}`, result: grandTotal },
      iVal: { formula: `SUM(I${b2HeaderRow + 1}:I${b2HeaderRow + 9})`, result: grandTotal ? 1 : 0 },
      bold: true,
    },
  ];

  b2Rows.forEach((item) => {
    const r = b2HeaderRow + item.offset;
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

  return sheet;
}

/**
 * Builds the official 2-sheet Timeline SLA Excel workbook following Section 10 specification
 * (`MAIN PROJECT <YEAR>` + `ADDITIONAL PROJECT`), exported cleanly for both browser download and unit testing.
 */
export function buildTimelineWorkbook(
  projects: Project[],
  year: string = '2026',
  sectionScope: Section = 'MTPP'
): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'R&D Synergy 2.0';
  workbook.created = new Date();

  const resolvedYear =
    year && year !== 'All'
      ? year
      : extractYearFromDate(projects.find((p) => p.targetPenyelesaian)?.targetPenyelesaian) ||
        String(new Date().getFullYear());

  // Infer sectionScope from projects if 'All' and all projects belong to one section
  const uniqueSections = Array.from(new Set(projects.map((p) => p.section)));
  const effectiveSection: Section =
    sectionScope !== 'All'
      ? sectionScope
      : uniqueSections.length === 1
      ? uniqueSections[0]
      : 'All';

  const mainProjects = projects.filter((p) => inferSheetGroup(p) === 'MAIN');
  const additionalProjects = projects.filter((p) => inferSheetGroup(p) === 'ADDITIONAL');

  buildSection10Sheet(workbook, 'MAIN', mainProjects, resolvedYear, effectiveSection);
  buildSection10Sheet(workbook, 'ADDITIONAL', additionalProjects, resolvedYear, effectiveSection);

  return workbook;
}

export async function exportToExcel(
  projects: Project[],
  role: Role,
  year: string = 'All',
  sectionScope: Section = 'All'
) {
  const workbook = buildTimelineWorkbook(projects, year, sectionScope);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const sectionSuffix = sectionScope && sectionScope !== 'All' ? `_${sectionScope}` : '';
  downloadBlob(
    blob,
    `TIMELINE_SLA_${year}${sectionSuffix}_${role.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`
  );
}

export function exportToPDF(projects: Project[], role: Role, year: string = 'All') {
  const doc = new jsPDF('landscape');

  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, doc.internal.pageSize.width, 40, 'F');

  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`R&D Performance Report (${year === 'All' ? 'All Years' : year})`, 14, 21);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Role: ${role} • Total Projects: ${projects.length}`, 14, 30);
  doc.text(
    `Exported: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}`,
    doc.internal.pageSize.width - 14,
    30,
    { align: 'right' }
  );

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, 36, doc.internal.pageSize.width - 14, 36);

  const tableData = projects.map((p) => {
    const kpi = getProjectKPI(p);
    return [
      p.kodeProject,
      p.namaProject,
      p.section,
      p.kategori,
      p.pic,
      getEffectiveProjectStatus(p),
      `${p.progress}%`,
      p.targetPenyelesaian ? formatTargetDate(p.targetPenyelesaian) : p.targetNote || '—',
      p.delayDays,
      kpi.timeline,
      kpi.benefit,
      kpi.sensoric,
      kpi.comp,
      kpi.speed,
      kpi.basic,
    ];
  });

  autoTable(doc, {
    startY: 45,
    head: [
      [
        'Code',
        'Project Name',
        'Sec',
        'Cat',
        'PIC',
        'Status',
        'Prog',
        'Target',
        'Dly',
        'Time',
        'Ben',
        'Sens',
        'Comp',
        'Spd',
        'Bsc',
      ],
    ],
    body: tableData,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.5,
      lineColor: [241, 245, 249],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
      fontSize: 7,
    },
    alternateRowStyles: {
      fillColor: [250, 250, 250],
    },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold', textColor: [71, 85, 105] },
      1: { cellWidth: 52 },
      2: { cellWidth: 12, halign: 'center' },
      3: { cellWidth: 14, halign: 'center' },
      4: { cellWidth: 24 },
      5: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
      6: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: 20, halign: 'center' },
      8: { cellWidth: 10, halign: 'center' },
      9: { cellWidth: 12, halign: 'center' },
      10: { cellWidth: 12, halign: 'center' },
      11: { cellWidth: 12, halign: 'center' },
      12: { cellWidth: 12, halign: 'center' },
      13: { cellWidth: 12, halign: 'center' },
      14: { cellWidth: 12, halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const status = data.cell.raw;
        if (status === 'Completed') {
          data.cell.styles.textColor = [16, 185, 129];
        } else if (status === 'On-Going') {
          data.cell.styles.textColor = [245, 158, 11];
        } else if (status === 'Overdue') {
          data.cell.styles.textColor = [244, 63, 94];
        } else if (status === 'Hold/Cancel') {
          data.cell.styles.textColor = [148, 163, 184];
        }
      }
    },
  });

  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Page ${i} of ${pageCount}`,
      doc.internal.pageSize.width - 14,
      doc.internal.pageSize.height - 10,
      { align: 'right' }
    );
  }

  doc.save(
    `Report_${year}_${role.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`
  );
}

const KPI_ROWS = [
  { label: 'Timeline Accuracy', weight: '15%', key: 'timeline' },
  { label: 'Benefit', weight: '15%', key: 'benefit' },
  { label: 'Sensoric Test level', weight: '10%', key: 'sensoric' },
  { label: 'Speed', weight: '10%', key: 'speed' },
  { label: 'Productivity level', weight: '10%', key: 'prod' },
  { label: 'Improvement level (Kaizen)', weight: '5%', key: 'imp' },
  { label: 'SLA Tasks', weight: '5%', key: 'sla' },
  { label: 'Sistem Compliance', weight: '10%', key: 'comp' },
  { label: 'Basic Principle', weight: '10%', key: 'basic' },
  { label: 'Documentation', weight: '10%', key: 'doc' },
  { label: 'Responsiveness', weight: '20% (of 20%)', key: 'resp' },
  { label: 'Positivity', weight: '20% (of 20%)', key: 'pos' },
  { label: 'Excellence', weight: '20% (of 20%)', key: 'exc' },
  { label: 'Compassion', weight: '20% (of 20%)', key: 'compas' },
  { label: 'Teamwork', weight: '20% (of 20%)', key: 'team' },
] as const;

export async function exportKPIToExcel(
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  employee: string,
  year: string
) {
  const cumulative = buildCumulativeMonthlyKPI(projects, employee, manualKPIs, year);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'R&D Synergy 2.0';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(`KPI_${employee}_${year}`, {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }],
  });

  sheet.columns = [
    { header: 'Indicator', key: 'indicator', width: 28 },
    { header: 'Weight', key: 'weight', width: 14 },
    ...MONTHS.map((m) => ({ header: `${m} (Val)`, key: m, width: 11 })),
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 24;

  KPI_ROWS.forEach((item, idx) => {
    const rowData: Record<string, string> = {
      indicator: item.label,
      weight: item.weight,
    };
    MONTHS.forEach((m) => {
      rowData[m] = cumulative[m][item.key].val;
    });
    const row = sheet.addRow(rowData);
    if (idx % 2 !== 0) {
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    }
    MONTHS.forEach((m) => {
      row.getCell(m).alignment = { horizontal: 'center' };
    });
    row.getCell('weight').alignment = { horizontal: 'center' };
  });

  const totalData: Record<string, string> = {
    indicator: 'TOTAL FINAL SCORE',
    weight: '100%',
  };
  MONTHS.forEach((m) => {
    totalData[m] = cumulative[m].totalScore;
  });
  const totalRow = sheet.addRow(totalData);
  totalRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  totalRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  MONTHS.forEach((m) => {
    totalRow.getCell(m).alignment = { horizontal: 'center' };
  });
  totalRow.getCell('weight').alignment = { horizontal: 'center' };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, `KPI_${employee}_${year}_${new Date().toISOString().split('T')[0]}.xlsx`);
}

export function exportKPIToPDF(
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  employee: string,
  year: string
) {
  const cumulative = buildCumulativeMonthlyKPI(projects, employee, manualKPIs, year);
  const doc = new jsPDF('landscape');

  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, doc.internal.pageSize.width, 36, 'F');
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Individual KPI Matrix - ${employee} (${year === 'All' ? 'All Years' : year})`, 14, 18);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Cumulative Weighted Monthly Score • Exported ${new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })}`,
    14,
    27
  );

  const body = KPI_ROWS.map((item) => [
    item.label,
    item.weight,
    ...MONTHS.map((m) => cumulative[m][item.key].val),
  ]);
  body.push(['TOTAL FINAL SCORE', '100%', ...MONTHS.map((m) => cumulative[m].totalScore)]);

  autoTable(doc, {
    startY: 42,
    head: [['Indicator', 'Weight', ...MONTHS]],
    body,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 2.5, halign: 'center' },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 0: { halign: 'left', cellWidth: 46 }, 1: { cellWidth: 22 } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === body.length - 1) {
        data.cell.styles.fillColor = [15, 23, 42];
        data.cell.styles.textColor = [52, 211, 153];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  doc.save(`KPI_${employee}_${year}_${new Date().toISOString().split('T')[0]}.pdf`);
}
