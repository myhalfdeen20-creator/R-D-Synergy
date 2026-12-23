// Standardized Project Hub Excel Layout Specification constants (B..AG + SLA + REKAP CLOSED PROJECT)
import type { ProjectSheetGroup, Section } from './types';

export const SECTION10_COL_WIDTHS_MAIN: number[] = [
  2.2, 21.0, 10.7, 19.7, 94.3, 25.8, 20.2, 30.3,
  36.2, 34.7, 35.2, 34.2, 33.7, 35.3, 25.5, 34.2,
  32.7, 25.5, 37.3, 31.2, 31.7, 32.8, 32.7,
  34.2, 30.8, 16.8, 17.0, 16.7, 12.5, 14.3, 16.5, 93.7, 16.0,
];

export const SECTION10_COL_WIDTHS_ADDITIONAL: number[] = [
  3.2, 17.8, 10.3, 22.8, 121.8, 23.3, 18.3, 40.2,
  43.5, 36.2, 35.2, 39.8, 34.8, 36.7, 31.7, 37.3,
  31.2, 35.2, 42.0, 34.0, 30.2, 39.3, 42.0,
  38.3, 40.8, 12.2, 13.5, 15.8, 13.2, 12.0, 13.0, 64.3, 16.0,
];

export interface SectionExcelMetadata {
  code: Section;
  shortLabel: string;
  bannerTitle: string;
  mainGroupLabel: string;
  additionalGroupLabel: string;
  panelMiGroupLabel?: string;
  hasPanelMiTab: boolean;
  rekapMetric1Header: string;
  rekapMetric2Header: string;
  rekapMetric2Format: 'currency' | 'percent' | 'count';
}

export const SECTION_EXCEL_METADATA: Record<Section, SectionExcelMetadata> = {
  NPL: {
    code: 'NPL',
    shortLabel: 'NPL',
    bannerTitle: 'SECTION NEW PRODUCT LAUNCH (NPL)',
    mainGroupLabel: 'NPL MAIN',
    additionalGroupLabel: 'NPL ADDITIONAL',
    hasPanelMiTab: false,
    rekapMetric1Header: 'Menu NPL Launch',
    rekapMetric2Header: 'Total Cost Trial (Rp)',
    rekapMetric2Format: 'currency',
  },
  IMP: {
    code: 'IMP',
    shortLabel: 'IMP',
    bannerTitle: 'SECTION PRODUCT IMPROVEMENT (IMP)',
    mainGroupLabel: 'A. PRODUCT IMPROVEMENT',
    additionalGroupLabel: 'A. PRODUCT IMPROVEMENT',
    panelMiGroupLabel: 'C. ADDITIONAL PANEL MENU INNOVATION (MI)',
    hasPanelMiTab: true,
    rekapMetric1Header: 'Project PPRI Closed',
    rekapMetric2Header: 'Rata-rata Benefit (%)',
    rekapMetric2Format: 'percent',
  },
  RTL: {
    code: 'RTL',
    shortLabel: 'RTL',
    bannerTitle: 'SECTION READY TO LAUNCH (RTL)',
    mainGroupLabel: 'RTL MAIN',
    additionalGroupLabel: 'RTL ADDITIONAL',
    hasPanelMiTab: false,
    rekapMetric1Header: 'Menu RTL Closed',
    rekapMetric2Header: 'Total Cost Trial (Rp)',
    rekapMetric2Format: 'currency',
  },
  MTPP: {
    code: 'MTPP',
    shortLabel: 'MTPP',
    bannerTitle: 'SECTION MACHINE, TOOLS & PACKAGING (MTPP)',
    mainGroupLabel: 'MTP',
    additionalGroupLabel: 'MTADD',
    hasPanelMiTab: false,
    rekapMetric1Header: 'Project MTPP Closed',
    rekapMetric2Header: 'Total Cost Trial (Rp)',
    rekapMetric2Format: 'currency',
  },
  LAB: {
    code: 'LAB',
    shortLabel: 'LAB',
    bannerTitle: 'SECTION LABORATORY (LAB)',
    mainGroupLabel: 'LAB MAIN',
    additionalGroupLabel: 'LAB ADDITIONAL',
    hasPanelMiTab: false,
    rekapMetric1Header: 'Project LAB Closed',
    rekapMetric2Header: 'Total Cost Trial (Rp)',
    rekapMetric2Format: 'currency',
  },
  ADM: {
    code: 'ADM',
    shortLabel: 'ADM',
    bannerTitle: 'SECTION ADMINISTRATION (ADM)',
    mainGroupLabel: 'ADM MAIN',
    additionalGroupLabel: 'ADM ADDITIONAL',
    hasPanelMiTab: false,
    rekapMetric1Header: 'Project ADM Closed',
    rekapMetric2Header: 'Total Cost Trial (Rp)',
    rekapMetric2Format: 'currency',
  },
  All: {
    code: 'All',
    shortLabel: 'ALL SECTIONS',
    bannerTitle: 'ALL SECTIONS — PRODUCT RESEARCH SUB DEPT.',
    mainGroupLabel: 'MAIN PROJECT',
    additionalGroupLabel: 'ADDITIONAL PROJECT',
    panelMiGroupLabel: 'C. ADDITIONAL PANEL MENU INNOVATION (MI)',
    hasPanelMiTab: false,
    rekapMetric1Header: 'Project Selesai',
    rekapMetric2Header: 'Total Cost Trial (Rp)',
    rekapMetric2Format: 'currency',
  },
};

export function getSectionExcelMetadata(section: Section): SectionExcelMetadata {
  return SECTION_EXCEL_METADATA[section] || SECTION_EXCEL_METADATA.All;
}

export function getProjectSheetGroupLabel(sheetGroup?: ProjectSheetGroup): string {
  if (sheetGroup === 'ADDITIONAL_PANEL_MI') return 'Additional Panel MI';
  if (sheetGroup === 'ADDITIONAL') return 'Additional Project';
  return 'Main Project';
}

export function getSection10HeaderRow9(isMain: boolean): Record<string, string> {
  return {
    B9: 'KATEGORI PROJECT',
    C9: 'NO',
    D9: 'KODE PROJECT',
    E9: 'NAMA PROJECT',
    F9: 'REQUEST BY',
    G9: 'PIC',
    H9: 'TARGET PENYELESAIAN',
    I9: '1\nBRIEF PRF & TIMELINE PLANNING (PER ACTIVITY)\nuntuk project IMP, proses ini adalah  pengajuan PRF oleh departement terkait)',
    J9: '2\nREVIEW PRF, PROSES & PLANNING',
    K9: '3\nPEMENUHAN BAHAN BAKU (& ALAT)',
    L9: '4\nTRIAL INTERMEDIATE PRODUK/VERIFIKASI TRIAL\n(LAB SCALE)',
    M9: '5\nBENCHTOP PRODUKSI\n(PR, PE, Prod, QA)\nBenchtop Produksi dilakukan untuk pembahasan jika diperlukan aplikasi di line produksi dan kapasitas maksimal Proses Produksi',
    N9: '6',
    P9: '7\nEVALUASI PRODUK\n(PR, QA, QC, PROD, PANELIS)\nUntuk Produk IMP, proses evaluasi bisa dilakukan atau tidak, disesuaikan dengan kebutuhan (atau mengirimkan produk hasil  PT untuk verifikasi oleh BOD)',
    Q9: '8\nBENCHTOP STORE\n(Ops, LDC, QA, PR)\nuntuk produk IMP, proses ini dapat atau tidak dilakukan disesuaikan dengan kebutuhan (didiskusikan dengan tim Operational dan QA)',
    R9: '9\nINFORMASI UPDATE KOMPOSISI & KEBUTUHAN BAHAN\n(COST CONTROL)\nUntuk Produk IMP, Informasi update komposisi dan kebutuhan proses ini tidak dilakukan kecuali jika diperlukan tambahan item baru atau perubahan item bahan/menu pada produk ybs',
    S9: '10\nSURAT INFORMASI/LHP/RESUME INTERNAL\n(PURCH, LOGISTIK, PRODUKSI/PE, QA)\n(maks. 5 hari kerja dari evaluasi prod)',
    T9: '11\nPENGAJUAN KODE BARANG\n(LOGISTIK)\n(maks. 5 hari kerja dari evaluasi prod)\nUntuk Produk IMP, proses ini tidak dilakukan kecuali jika diperlukan tambahan item baru atau perubahan item bahan/menu pada produk Ybs',
    U9: '12\nRANCANGAN MUTU (PERSIAPAN, PROSES & PENYAJIAN)\n(ACC PAK PAULUS)\n(maks. 9 hari kerja dari pengajuan kode barang)\nUntuk Produk IMP, proses ini tidak dilakukan kecuali jika diperlukan tambahan item baru atau perubahan item bahan/menu pada produk Ybs',
    V9: isMain
      ? '13\nSERAH TERIMA DOK RANC MUTU, STANDAR & FLOW PROSES KE QA\n(QA)\n(maks. 9 hari kerja dari pengajuan kode barang)'
      : '13\nSERAH TERIMA DOK RANC MUTU, STANDAR & FLOW PROSES KE REQ\n(maks. 9 hari kerja dari pengajuan kode barang)',
    W9: '14\nKOORDINASI DENGAN ONT UNTUK SOSIALISASI\n(maks. 9 hari kerja dari pengajuan kode barang)\nUntuk Produk IMP, proses ini tidak dilakukan kecuali jika diperlukan verifikasi proses atau refreshment proses',
    X9: 'Target Penyelesaian',
    Z9: isMain
      ? 'Standar durasi pengujian\n(hari)\nNote : dihitung dari tgl . prod. knowledge'
      : 'Standar durasi pengujian (hari)\nNote : dihitung dari tgl . prod. knowledge',
    AB9: 'Akumulasi Kemunduran (hari)',
    AC9: 'Total Proses',
    AD9: 'Actual Proses',
    AE9: 'Progress (%)',
    AF9: 'PROGRESS',
    AG9: 'STATUS PROJECT',
  };
}

export const SECTION10_HEADER_ROW10: Record<string, string> = {
  N10: 'PT1\nuntuk Produk Improvement\nProduction Trial dilakukan jika diperlukan verifikasi proses untuk verifikasi proses/ verifikasi kapasitas 1 batch proses produksi',
  O10: 'PT2\nuntuk Produk Improvement\nProduction Trial dilakukan jika diperlukan verifikasi proses untuk verifikasi proses/ verifikasi kapasitas 1 batch proses produksi',
  X10: 'Awal',
  Y10: 'Perubahan',
  Z10: 'Awal',
  AA10: 'Perubahan',
};

/**
 * Strips leading section+year prefix (e.g. "MTPP26-MTP-01" -> "MTP-01",
 * "MTPP26-PACK-01 to MTPP26-PACK-10" -> "PACK-01 to PACK-10") so layout lookups
 * work identically regardless of code prefix.
 */
export function normalizeCodeSuffix(kodeProject: string): string {
  return kodeProject
    .trim()
    .toUpperCase()
    .replace(/\b[A-Z]{2,5}\d{2}-/g, '');
}

/**
 * Section 10.6 group row heights (pt).
 */
export const SECTION10_GROUP_HEIGHTS: Record<string, number> = {
  MTP: 22,
  PACK: 45,
  MTADD: 28,
  PACKADD: 27,
  NUTFACTS: 31,
};

/**
 * Section 10.7 cross-project shared AF narrative pairs (suffix -> next suffix).
 */
export const SECTION10_SHARED_AF_PAIRS: Record<string, string> = {
  'MTADD-45': 'MTADD-46',
  'PACKADD-24': 'PACKADD-25',
  'PACKADD-28': 'PACKADD-29',
};

/**
 * Section 10.7 Extend projects where column Z is merged vertically across Rencana + Extend rows.
 */
export const SECTION10_MERGE_Z_CODES = new Set<string>([
  'MTADD-39',
  'PACKADD-33',
  'NUTFACTS-03',
]);

/**
 * Section 10.13 exact row heights (pt) keyed by "<normalizedCodeSuffix>|<Rev>".
 */
export const SECTION10_ROW_HEIGHTS: Record<string, number> = {
  'MTP-01|Rencana': 177,
  'MTP-02|Rencana': 186,
  'MTP-03|Rencana': 148,
  'MTP-04|Rencana': 168,
  'MTP-05|Rencana': 175,
  'MTP-06|Rencana': 409,
  'MTP-07|Rencana': 163,
  'MTP-08|Rencana': 163,
  'MTP-09|Rencana': 163,
  'MTP-10|Rencana': 163,
  'MTP-11|Rencana': 163,
  'MTP-12|Rencana': 163,
  'MTP-13|Rencana': 163,
  'MTP-14|Rencana': 163,
  'MTP-15|Rencana': 332,
  'MTP-16|Rencana': 163,
  'MTP-17|Rencana': 163,
  'MTP-18|Rencana': 252,
  'MTP-19|Rencana': 277,
  'MTP-20|Rencana': 331,
  'MTP-21|Rencana': 275,
  'MTP-22|Rencana': 225,
  'MTP-23|Rencana': 260,
  'MTP-24|Rencana': 231,
  'MTP-25|Rencana': 352,
  'MTP-26|Rencana': 262,
  'MTP-27|Rencana': 342,
  'MTP-28|Rencana': 408,
  'MTP-29|Rencana': 407,
  'MTP-30|Rencana': 243,
  'MTP-31|Rencana': 193,
  'MTP-32|Rencana': 197,
  'MTP-33|Rencana': 197,
  'MTP-34|Rencana': 392,
  'MTP-35|Rencana': 215,
  'MTP-36|Rencana': 215,
  'PACK-01 TO PACK-10|Rencana': 409,
  'MTADD-01|Rencana': 90,
  'MTADD-02|Rencana': 90,
  'MTADD-03|Rencana': 90,
  'MTADD-04|Rencana': 90,
  'MTADD-04|Extend-1': 90,
  'MTADD-05|Rencana': 90,
  'MTADD-06|Rencana': 90,
  'MTADD-07|Rencana': 110,
  'MTADD-08|Rencana': 90,
  'MTADD-09|Rencana': 90,
  'MTADD-10|Rencana': 90,
  'MTADD-11|Rencana': 90,
  'MTADD-12|Rencana': 90,
  'MTADD-13|Rencana': 123,
  'MTADD-14|Rencana': 141,
  'MTADD-15|Rencana': 103,
  'MTADD-15|Extend-1': 102,
  'MTADD-16|Rencana': 102,
  'MTADD-16|Extend-1': 96,
  'MTADD-17|Rencana': 207,
  'MTADD-18|Rencana': 146,
  'MTADD-19|Rencana': 117,
  'MTADD-20|Rencana': 132,
  'MTADD-21|Rencana': 132,
  'MTADD-22|Rencana': 132,
  'MTADD-23|Rencana': 132,
  'MTADD-24|Rencana': 132,
  'MTADD-25|Rencana': 132,
  'MTADD-26|Rencana': 132,
  'MTADD-27|Rencana': 160,
  'MTADD-28|Rencana': 132,
  'MTADD-29|Rencana': 132,
  'MTADD-30|Rencana': 132,
  'MTADD-31|Rencana': 132,
  'MTADD-32|Rencana': 132,
  'MTADD-33|Rencana': 132,
  'MTADD-34|Rencana': 132,
  'MTADD-35|Rencana': 203,
  'MTADD-36|Rencana': 132,
  'MTADD-37|Rencana': 132,
  'MTADD-38|Rencana': 132,
  'MTADD-39|Rencana': 132,
  'MTADD-39|Extend-1': 132,
  'MTADD-39|Extend-2': 132,
  'MTADD-39|Extend-3': 132,
  'MTADD-39|Extend-4': 132,
  'MTADD-40|Rencana': 132,
  'MTADD-41|Rencana': 132,
  'MTADD-42|Rencana': 132,
  'MTADD-43|Rencana': 132,
  'MTADD-44|Rencana': 132,
  'MTADD-45|Rencana': 132,
  'MTADD-46|Rencana': 132,
  'MTADD-47|Rencana': 145,
  'MTADD-48|Rencana': 132,
  'MTADD-49|Rencana': 132,
  'MTADD-50|Rencana': 132,
  'MTADD-51|Rencana': 132,
  'MTADD-52|Rencana': 132,
  'MTADD-53|Rencana': 132,
  'MTADD-54|Rencana': 132,
  'MTADD-55|Rencana': 132,
  'MTADD-56|Rencana': 132,
  'MTADD-57|Rencana': 132,
  'MTADD-58|Rencana': 132,
  'MTADD-59|Rencana': 132,
  'MTADD-60|Rencana': 132,
  'MTADD-61|Rencana': 132,
  'MTADD-62|Rencana': 132,
  'MTADD-63|Rencana': 132,
  'PACKADD-01|Rencana': 90,
  'PACKADD-02|Rencana': 90,
  'PACKADD-03|Rencana': 90,
  'PACKADD-04|Rencana': 90,
  'PACKADD-05|Rencana': 90,
  'PACKADD-06|Rencana': 90,
  'PACKADD-07|Rencana': 90,
  'PACKADD-08|Rencana': 90,
  'PACKADD-09|Rencana': 90,
  'PACKADD-10|Rencana': 90,
  'PACKADD-11|Rencana': 90,
  'PACKADD-12|Rencana': 90,
  'PACKADD-13|Rencana': 90,
  'PACKADD-14|Rencana': 90,
  'PACKADD-15|Rencana': 90,
  'PACKADD-16|Rencana': 90,
  'PACKADD-17|Rencana': 90,
  'PACKADD-17|Extend-1': 90,
  'PACKADD-18|Rencana': 90,
  'PACKADD-18|Extend-1': 90,
  'PACKADD-19|Rencana': 103,
  'PACKADD-20|Rencana': 103,
  'PACKADD-21|Rencana': 103,
  'PACKADD-22|Rencana': 103,
  'PACKADD-23|Rencana': 103,
  'PACKADD-24|Rencana': 103,
  'PACKADD-25|Rencana': 103,
  'PACKADD-26|Rencana': 103,
  'PACKADD-27|Rencana': 103,
  'PACKADD-28|Rencana': 103,
  'PACKADD-29|Rencana': 103,
  'PACKADD-30|Rencana': 103,
  'PACKADD-31|Rencana': 103,
  'PACKADD-32|Rencana': 103,
  'PACKADD-33|Rencana': 193,
  'PACKADD-33|Extend-1': 193,
  'PACKADD-34|Rencana': 103,
  'PACKADD-35|Rencana': 103,
  'PACKADD-36|Rencana': 103,
  'PACKADD-37|Rencana': 103,
  'PACKADD-38|Rencana': 103,
  'PACKADD-39|Rencana': 103,
  'NUTFACTS-01|Rencana': 120,
  'NUTFACTS-02|Rencana': 120,
  'NUTFACTS-03|Rencana': 105,
  'NUTFACTS-03|Extend-1': 100,
};

export function resolveSection10RowHeight(
  kodeProject: string,
  rev: string,
  notes: string,
  isMain: boolean
): number {
  const key = `${normalizeCodeSuffix(kodeProject)}|${rev}`;
  if (SECTION10_ROW_HEIGHTS[key] !== undefined) {
    return SECTION10_ROW_HEIGHTS[key];
  }
  const lineCount = Math.max(2, (notes || '').split('\n').length);
  return Math.min(260, Math.max(isMain ? 120 : 90, lineCount * 18 + 20));
}
