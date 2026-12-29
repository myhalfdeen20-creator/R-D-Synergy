import ExcelJS from 'exceljs';

/**
 * Unified "MTPP Clean Blue" visual design system for IPP Excel exports
 * (IMP Staff, RTL Staff, RTL Section Head).
 *
 * Keeps visual styling calm, crisp, and print-friendly (matching MTPP Staff's
 * signature light blue `#8EB4E3` table headers + clean white `#FFFFFF` data rows)
 * while preserving each section's exact formulas, row coordinates, and special states.
 */
export const MTPP_EXCEL_THEME = {
  fontName: 'Arial',
  headerBg: 'FF8EB4E3', // MTPP Staff signature soft blue header
  headerText: 'FF0F172A', // Crisp dark slate text on light blue header
  sectionStripBg: 'FFEAF1FB', // Soft ice-blue for group/section headers & monthly/cumulative recaps
  subGroupBg: 'FFF1F5F9', // Very light slate tint for sub-headers / project headers
  totalBg: 'FFD9E1F2', // Clean accent light blue for Scorecard TOTAL rows
  dataWhite: 'FFFFFFFF', // Pure white main data rows (zero heavy zebra striping)
  metaBg: 'FFF8FAFC', // Subtle off-white for identity metadata cells
  emptySlotBg: 'FFF8FAFC', // Calm light gray-white for empty Sem 2 / input slots
  default100Bg: 'FFFFF9E6', // Very soft warm cream for Default 100% Sem 2 notice cells
  ongoingBg: 'FFE2EFDA', // Soft pastel green for RTL SH 1A dynamic On-Going Dec slots
  delayBg: 'FFFCE8E6', // Very soft pastel rose for <85% / delay alerts
  textDark: 'FF1E293B',
  textTitle: 'FF0F172A',
  textMuted: 'FF475569',
  textGreen: 'FF137333',
  textAmber: 'FFB06000',
  textRed: 'FFC5221F',
  borderColor: 'FFBFBFBF',
  borderDark: 'FF475569',
} as const;

export const CLEAN_THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: MTPP_EXCEL_THEME.borderColor } },
  bottom: { style: 'thin', color: { argb: MTPP_EXCEL_THEME.borderColor } },
  left: { style: 'thin', color: { argb: MTPP_EXCEL_THEME.borderColor } },
  right: { style: 'thin', color: { argb: MTPP_EXCEL_THEME.borderColor } },
};

export const CLEAN_TOTAL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: MTPP_EXCEL_THEME.borderDark } },
  bottom: { style: 'medium', color: { argb: MTPP_EXCEL_THEME.borderDark } },
  left: { style: 'thin', color: { argb: MTPP_EXCEL_THEME.borderColor } },
  right: { style: 'thin', color: { argb: MTPP_EXCEL_THEME.borderColor } },
};

export function cleanSolidFill(argb: string): ExcelJS.Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

/** Crisp yellow detail table header for Section Head exports (Scorecard remains Clean Blue). */
export const SH_DETAIL_HEADER_YELLOW_BG = 'FFFFFF00';

/**
 * 12-month soft pastel palette for Section Head detail table data columns (`No`..`Indeks`).
 * Summary columns (`Achievement per bulan`, `Act Performance`, `Keterangan`) stay clean white.
 */
export const SH_MONTH_PASTEL_BG: readonly string[] = [
  'FFFDE9D9', // 1. Januari  — Soft Peach
  'FFDDEBF7', // 2. Februari — Soft Ice Blue
  'FFEDE7F6', // 3. Maret    — Soft Lavender
  'FFE2EFDA', // 4. April    — Soft Mint Green
  'FFFCE4EC', // 5. Mei      — Soft Rose Blush
  'FFE3F2FD', // 6. Juni     — Soft Powder Blue
  'FFF3E5F5', // 7. Juli     — Soft Orchid Pink
  'FFFFF9C4', // 8. Agustus  — Soft Butter Yellow
  'FFE0F7FA', // 9. September— Soft Aqua Cyan
  'FFDCEDC8', // 10. Oktober — Soft Sage Green
  'FFFFE0B2', // 11. November— Soft Warm Apricot
  'FFD9E2F3', // 12. Desember— Soft Periwinkle Blue
] as const;

export function getShMonthPastelArgb(month1Based: number): string {
  const clamped = Math.max(1, Math.min(12, Math.round(month1Based || 1)));
  return SH_MONTH_PASTEL_BG[clamped - 1];
}

export function getShMonthPastelFill(month1Based: number): ExcelJS.Fill {
  return cleanSolidFill(getShMonthPastelArgb(month1Based));
}

export function safeMergeCells(
  ws: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number
): void {
  if (r2 > r1 || c2 > c1) {
    ws.mergeCells(r1, c1, r2, c2);
  }
}

export function styleCleanHeaderCell(
  cell: ExcelJS.Cell,
  options?: {
    bgArgb?: string;
    fontSize?: number;
    border?: Partial<ExcelJS.Borders>;
    horizontal?: ExcelJS.Alignment['horizontal'];
  }
): void {
  cell.font = {
    name: MTPP_EXCEL_THEME.fontName,
    size: options?.fontSize ?? 9,
    bold: true,
    color: { argb: MTPP_EXCEL_THEME.headerText },
  };
  cell.fill = cleanSolidFill(options?.bgArgb ?? MTPP_EXCEL_THEME.headerBg);
  cell.alignment = {
    vertical: 'middle',
    horizontal: options?.horizontal ?? 'center',
    wrapText: true,
  };
  cell.border = options?.border ?? CLEAN_THIN_BORDER;
}

export function styleCleanSectionTitleRow(
  ws: ExcelJS.Worksheet,
  rowNum: number,
  startCol: number,
  endCol: number,
  title: string,
  options?: {
    fontSize?: number;
    rowHeight?: number;
    fillArgb?: string;
    horizontal?: ExcelJS.Alignment['horizontal'];
  }
): void {
  safeMergeCells(ws, rowNum, startCol, rowNum, endCol);
  const master = ws.getCell(rowNum, startCol);
  master.value = title;
  for (let c = startCol; c <= endCol; c++) {
    const cell = ws.getCell(rowNum, c);
    cell.font = {
      name: MTPP_EXCEL_THEME.fontName,
      size: options?.fontSize ?? 10,
      bold: true,
      color: { argb: MTPP_EXCEL_THEME.textTitle },
    };
    if (options?.fillArgb) {
      cell.fill = cleanSolidFill(options.fillArgb);
    }
    cell.alignment = {
      vertical: 'middle',
      horizontal: options?.horizontal ?? 'left',
      wrapText: true,
    };
  }
  const desiredHeight = options?.rowHeight ?? 21;
  ws.getRow(rowNum).height = Math.max(ws.getRow(rowNum).height || 0, desiredHeight);
}

export function estimateAdaptiveRowHeight(
  texts: Array<{ value: unknown; colWidth: number }>,
  minHeight = 20,
  lineHeight = 13.5
): number {
  let maxLines = 1;
  for (const item of texts) {
    if (typeof item.value !== 'string' || !item.value.trim()) continue;
    const widthChars = Math.max(10, Math.floor(item.colWidth - 2));
    let lines = 0;
    for (const part of item.value.split('\n')) {
      lines += Math.max(1, Math.ceil(part.length / widthChars));
    }
    if (lines > maxLines) maxLines = lines;
  }
  return Math.max(minHeight, Math.ceil(maxLines * lineHeight + 6));
}
