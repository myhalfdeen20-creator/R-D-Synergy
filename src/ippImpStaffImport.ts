import ExcelJS from 'exceljs';
import {
  BehaviorScores,
  CostTrialEntry,
  CostTrialMaterial,
  ImpReportAccuracyEntry,
  ImpSensoryEntry,
  KaizenEntry,
  MonthData,
  Project,
  SLAEntry,
  SLA_STEPS,
  UserAccount,
  WorkSection,
} from './types';
import { MONTHS, diffCalendarDays, isValidISODate, normalizeProject } from './utils';
import { IPPDetectedMetadata, IPPImportParseOptions, IPPImportWarning } from './ippImport';
import {
  IMP_COMPLIANCE_STAGES,
  normalizeImpSensoryResult,
} from './impStaffKpi';
import {
  SYNERGY_META_SHEET_NAME,
  matchSynergyMetaEntry,
  readSynergyMetaSheet,
} from './ippHelpers';

export interface ImpStaffIPPParseResult {
  format: 'imp-staff';
  metadata: IPPDetectedMetadata;
  projects: Project[];
  months: Record<string, MonthData>;
  scorecardTotals: Record<string, number | null>;
  scorecardBehaviorPopulated: boolean;
  sensoryTotal: number;
  reportDocTotal: number;
  kaizenTotal: number;
  slaTotal: number;
  costTrialTotalParsed: number;
  populatedDocQuarters: number;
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

function unwrapCellValue(raw: unknown): unknown {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) return raw;
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined) {
      return unwrapCellValue(obj.result);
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

function cellText(ws: ExcelJS.Worksheet, r: number, c: number): string {
  const val = unwrapCellValue(ws.getCell(r, c).value);
  if (val instanceof Date) return dateToISO(val);
  return String(val ?? '').trim();
}

function cellNumber(ws: ExcelJS.Worksheet, r: number, c: number): number | null {
  const val = unwrapCellValue(ws.getCell(r, c).value);
  if (val === '' || val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val)
    .replace(/rp\.?/gi, '')
    .replace(/%/g, '')
    .replace(/\s+/g, '')
    .replace(/,/g, '.');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function dateToISO(d: Date): string {
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseExcelDateCell(ws: ExcelJS.Worksheet, r: number, c: number): string {
  const raw = unwrapCellValue(ws.getCell(r, c).value);
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return dateToISO(raw);
  }
  if (typeof raw === 'number' && raw > 30000 && raw < 65000) {
    const epoch = Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000;
    return dateToISO(new Date(epoch));
  }
  const str = String(raw ?? '').trim();
  if (!str) return '';
  if (isValidISODate(str.slice(0, 10))) return str.slice(0, 10);
  const dmy = str.match(/^(\d{1,2})[\s\-/]([A-Za-z]{3,9}|\d{1,2})[\s\-/](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const monthPart = dmy[2].toLowerCase();
    const monthNum = /^\d+$/.test(monthPart) ? Number(monthPart) : MONTH_ALIASES[monthPart] || 0;
    let yr = Number(dmy[3]);
    if (yr < 100) yr += 2000;
    if (monthNum >= 1 && monthNum <= 12 && day >= 1 && day <= 31) {
      return `${yr}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return '';
}

function parseMonthNumber(raw: unknown): number | null {
  const val = unwrapCellValue(raw);
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.getUTCMonth() + 1;
  }
  const str = String(val ?? '').trim().toLowerCase();
  if (!str) return null;
  if (MONTH_ALIASES[str]) return MONTH_ALIASES[str];
  for (const [alias, num] of Object.entries(MONTH_ALIASES)) {
    if (alias.length >= 3 && str.startsWith(alias)) return num;
  }
  return null;
}

function normalizeMatchKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/—/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function createEmptyImpMonth(): MonthData {
  return {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 0,
    behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
    costTrials: [],
    impStaff: {
      sensoryEntries: [],
      reportAccuracyEntries: [],
      docAuditScore: null,
    },
  };
}

function resolvePicKeyFromMetadata(
  detectedName: string,
  detectedNik: string,
  fileName: string | undefined,
  teamUsers: UserAccount[],
  fallbackPicKey?: string
): string {
  const normNik = detectedNik.replace(/[^0-9]/g, '');
  if (normNik) {
    const byNik = teamUsers.find((u) => (u.nik || '').replace(/[^0-9]/g, '') === normNik);
    if (byNik) return byNik.picKey.trim().toUpperCase();
  }
  const normName = normalizeMatchKey(detectedName);
  if (normName) {
    const byExact = teamUsers.find(
      (u) =>
        normalizeMatchKey(u.fullName) === normName ||
        normalizeMatchKey(u.picKey) === normName ||
        (u.username && normalizeMatchKey(u.username) === normName)
    );
    if (byExact) return byExact.picKey.trim().toUpperCase();
    const byPrefix = teamUsers.find((u) => {
      const uName = normalizeMatchKey(u.fullName);
      const uPic = normalizeMatchKey(u.picKey);
      return (
        (uName && (normName.includes(uName) || uName.includes(normName))) ||
        (uPic && normName.startsWith(uPic))
      );
    });
    if (byPrefix) return byPrefix.picKey.trim().toUpperCase();
  }
  if (fileName) {
    const fNorm = normalizeMatchKey(fileName);
    const byFile = teamUsers.find(
      (u) =>
        u.section === 'IMP' &&
        (fNorm.includes(normalizeMatchKey(u.fullName)) || fNorm.includes(normalizeMatchKey(u.picKey)))
    );
    if (byFile) return byFile.picKey.trim().toUpperCase();
  }
  return (fallbackPicKey || 'RUBI').trim().toUpperCase();
}

function findVisibleSheetByMatcher(
  wb: ExcelJS.Workbook,
  predicate: (nameLower: string, ws: ExcelJS.Worksheet) => boolean
): ExcelJS.Worksheet | null {
  for (const ws of wb.worksheets) {
    if (ws.state === 'hidden' || ws.state === 'veryHidden') continue;
    if (predicate(ws.name.trim().toLowerCase(), ws)) return ws;
  }
  return null;
}

function parseKaizenNarrativeBlock(rawText: string): {
  contoh?: string;
  desc?: string;
  tujuan?: string;
} {
  const text = rawText.trim();
  if (!text) return {};
  const lines = text
    .split(/\r?\n|\s+\/\s+/)
    .map((l) => l.trim())
    .filter(Boolean);

  let contoh = '';
  let desc = '';
  let tujuan = '';
  let currentField: 'contoh' | 'desc' | 'tujuan' | null = null;

  for (const line of lines) {
    const mContoh = line.match(/^contoh\s*:\s*(.*)$/i);
    const mImp = line.match(/^(?:judul\s+improvement|improvement|judul)\s*:\s*(.*)$/i);
    const mTujuan = line.match(/^tujuan\s*:\s*(.*)$/i);
    if (mContoh) {
      currentField = 'contoh';
      contoh = mContoh[1].trim();
    } else if (mImp) {
      currentField = 'desc';
      desc = mImp[1].trim();
    } else if (mTujuan) {
      currentField = 'tujuan';
      tujuan = mTujuan[1].trim();
    } else if (currentField === 'contoh') {
      contoh = `${contoh} ${line}`.trim();
    } else if (currentField === 'desc') {
      desc = `${desc} ${line}`.trim();
    } else if (currentField === 'tujuan') {
      tujuan = `${tujuan} ${line}`.trim();
    } else {
      desc = desc ? `${desc} ${line}` : line;
    }
  }

  return {
    ...(contoh ? { contoh } : {}),
    ...(desc ? { desc } : {}),
    ...(tujuan ? { tujuan } : {}),
  };
}

/**
 * Parses a 6-sheet IMP PPRI IPP workbook (such as Rubiyatun's 2026 R_02 file or any
 * workbook exported by `buildImpStaffIPPWorkbook`) into normalized Projects + MonthData (with `impStaff`).
 */
export async function parseImpStaffIPPWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  options: IPPImportParseOptions = {}
): Promise<ImpStaffIPPParseResult> {
  const wb = new ExcelJS.Workbook();
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  await wb.xlsx.load(data as unknown as ArrayBuffer);

  const ignoredHiddenSheets: string[] = [];
  const sheetsRead: string[] = [];
  const synergyMetaEntries = readSynergyMetaSheet(wb);
  const usedMetaIds = new Set<string>();

  wb.worksheets.forEach((ws) => {
    if (ws.name.trim().toUpperCase() === SYNERGY_META_SHEET_NAME) return;
    if (ws.state === 'hidden' || ws.state === 'veryHidden') {
      ignoredHiddenSheets.push(ws.name);
    }
  });

  const wsScore = findVisibleSheetByMatcher(
    wb,
    (n) => n.startsWith('ipp sr staff') || n.includes('sr staff') || n.includes('scorecard')
  );
  const wsS1 = findVisibleSheetByMatcher(
    wb,
    (n) => n.includes('quality of ppri') || (n.startsWith('1.') && n.includes('ppri'))
  );
  const wsS2 = findVisibleSheetByMatcher(
    wb,
    (n) => n.includes('productivity') && (n.includes('imp') || n.startsWith('2.'))
  );
  const wsS3 = findVisibleSheetByMatcher(
    wb,
    (n) => n.includes('maintaining ppri') || n.includes('system std') || n.startsWith('3.')
  );
  const wsCost = findVisibleSheetByMatcher(wb, (n) => n.includes('cost trial'));
  const wsImp = findVisibleSheetByMatcher(wb, (n) => n === 'improvement' || n.includes('kaizen'));

  if (!wsS1) {
    throw new Error(
      'Sheet "1. Quality of PPRI" tidak ditemukan pada file Excel IPP IMP.'
    );
  }

  [wsScore, wsS1, wsS2, wsS3, wsCost, wsImp].forEach((s) => {
    if (s) sheetsRead.push(s.name);
  });

  const warnings: IPPImportWarning[] = [];

  // 1. Extract metadata from Scorecard
  let detectedName = '';
  let detectedPosition = '';
  let detectedNik = '';
  let detectedYear = options.fallbackYear || '';

  if (wsScore) {
    for (let r = 1; r <= 12; r++) {
      const label = cellText(wsScore, r, 2).toUpperCase();
      const val = cellText(wsScore, r, 6).replace(/^:\s*/, '').trim();
      if (label === 'NAME' || label.startsWith('NAMA')) {
        if (val) detectedName = val;
      } else if (label.includes('DEPARTMENT') || label.includes('POSITION') || label.includes('JABATAN')) {
        if (val) detectedPosition = val;
      } else if (label.includes('NIK')) {
        const nikMatch = val.match(/\b(\d{5,10})\b/);
        if (nikMatch) detectedNik = nikMatch[1];
        const yrMatch = val.match(/\b(20\d{2})\b/);
        if (yrMatch) detectedYear = yrMatch[1];
      }
      const rowBanner = cellText(wsScore, r, 2);
      if (!detectedYear) {
        const ym = rowBanner.match(/\b(20\d{2})\b/);
        if (ym) detectedYear = ym[1];
      }
    }
  }
  if (!detectedYear && options.fileName) {
    const ym = options.fileName.match(/\b(20\d{2})\b/);
    if (ym) detectedYear = ym[1];
  }
  if (!detectedYear) detectedYear = String(new Date().getFullYear());

  const teamUsers = options.teamUsers || [];
  const detectedPicKey = resolvePicKeyFromMetadata(
    detectedName,
    detectedNik,
    options.fileName,
    teamUsers,
    options.fallbackPicKey
  );
  const targetSection: WorkSection = (options.fallbackSection || 'IMP') as WorkSection;

  const months: Record<string, MonthData> = {};
  MONTHS.forEach((m) => {
    months[m] = createEmptyImpMonth();
  });

  // 2. Parse Scorecard totals & Behavior scores
  const scorecardTotals: Record<string, number | null> = {};
  MONTHS.forEach((m) => {
    scorecardTotals[m] = null;
  });
  let scorecardBehaviorPopulated = false;

  if (wsScore) {
    const parseSemester = (
      totalRowHint: number,
      behStartHint: number,
      monthOffset: number
    ) => {
      // Find actual TOTAL IPP row dynamically around hint
      let totalRow = totalRowHint;
      for (let r = Math.max(1, totalRowHint - 5); r <= Math.min(wsScore.rowCount, totalRowHint + 5); r++) {
        const bTxt = cellText(wsScore, r, 2).toUpperCase();
        const eTxt = cellText(wsScore, r, 5).toUpperCase();
        if (
          bTxt.includes('TOTAL IPP') ||
          bTxt.includes('TOTAL SKOR IPP') ||
          eTxt.includes('SKOR TOTAL') ||
          eTxt.includes('TOTAL SKOR IPP')
        ) {
          totalRow = r;
          break;
        }
      }
      for (let i = 0; i < 6; i++) {
        const valCol = 9 + i * 3 + 2;
        const tot = cellNumber(wsScore, totalRow, valCol);
        scorecardTotals[MONTHS[monthOffset + i]] = tot !== null ? Number(tot.toFixed(2)) : null;
      }

      // Behavior 5 rows (Responsiveness..Teamwork)
      const behMap: (keyof BehaviorScores)[] = ['resp', 'pos', 'exc', 'compas', 'team'];
      for (let bIdx = 0; bIdx < 5; bIdx++) {
        const r = behStartHint + bIdx;
        if (r > wsScore.rowCount) continue;
        for (let i = 0; i < 6; i++) {
          const actCol = 9 + i * 3;
          const rawAct = cellNumber(wsScore, r, actCol);
          if (rawAct !== null && rawAct > 0) {
            scorecardBehaviorPopulated = true;
            const pct = rawAct <= 1 ? Math.round(rawAct * 100) : Math.round(rawAct);
            months[MONTHS[monthOffset + i]].behavior![behMap[bIdx]] = Math.max(0, Math.min(100, pct));
          }
        }
      }
    };

    parseSemester(36, 30, 0);
    parseSemester(66, 60, 6);
  }

  // 3. Parse Sheet 1: 1. Quality of PPRI (Tabel A Benefit, Tabel B Uji Beda, Tabel C Speed)
  interface ParsedImpProjectDraft {
    seqNo: number;
    monthNum: number;
    monthKey: string;
    namaProject: string;
    benefitResult: string;
    speedStdDays?: number;
    speedActualDays?: number;
    targetEndDate?: string;
    actualEndDate?: string;
    targetDates: Record<number, string>;
    actualDates: Record<number, string>;
  }
  const projectDrafts: ParsedImpProjectDraft[] = [];
  const draftBySeq = new Map<number, ParsedImpProjectDraft>();
  const draftByNameMonth = new Map<string, ParsedImpProjectDraft>();

  let s1Section: 'none' | 'benefit' | 'sensory' | 'speed' = 'none';
  let sensoryTotal = 0;

  for (let r = 1; r <= wsS1.rowCount; r++) {
    const bTxt = cellText(wsS1, r, 2);
    const bUpper = bTxt.toUpperCase();
    const cTxt = cellText(wsS1, r, 3);
    const dTxt = cellText(wsS1, r, 4);

    if (bUpper.startsWith('A. BENEFIT')) {
      s1Section = 'benefit';
      continue;
    }
    if (bUpper.startsWith('B. UJI BEDA') || bUpper.includes('UJI MUTU HEDONIK')) {
      s1Section = 'sensory';
      continue;
    }
    if (bUpper.startsWith('C. SPEED')) {
      s1Section = 'speed';
      continue;
    }
    if (bUpper === 'NO' || bUpper.startsWith('DEFINISI:') || bUpper.startsWith('KETERANGAN:')) {
      continue;
    }

    const seqNum = cellNumber(wsS1, r, 2);
    const mNum = parseMonthNumber(cTxt);

    if (s1Section === 'benefit' && seqNum !== null && mNum !== null && dTxt) {
      const mKey = MONTHS[mNum - 1];
      const draft: ParsedImpProjectDraft = {
        seqNo: Math.round(seqNum),
        monthNum: mNum,
        monthKey: mKey,
        namaProject: dTxt,
        benefitResult: cellText(wsS1, r, 11),
        targetDates: {},
        actualDates: {},
      };
      projectDrafts.push(draft);
      draftBySeq.set(draft.seqNo, draft);
      draftByNameMonth.set(`${mNum}::${normalizeMatchKey(dTxt)}`, draft);
    } else if (s1Section === 'sensory' && mNum !== null && dTxt) {
      const rawRes = cellText(wsS1, r, 7);
      const normRes = normalizeImpSensoryResult(rawRes);
      if (normRes) {
        const mKey = MONTHS[mNum - 1];
        const entry: ImpSensoryEntry = {
          id: `imp-sens-${detectedYear}-${mKey}-${(months[mKey].impStaff!.sensoryEntries!.length || 0) + 1}`,
          testName: dTxt,
          result: normRes,
          ...(cellText(wsS1, r, 11) ? { note: cellText(wsS1, r, 11) } : {}),
        };
        months[mKey].impStaff!.sensoryEntries!.push(entry);
        sensoryTotal += 1;
      }
    } else if (s1Section === 'speed' && dTxt) {
      const targetDraft =
        (seqNum !== null ? draftBySeq.get(Math.round(seqNum)) : undefined) ||
        (mNum !== null ? draftByNameMonth.get(`${mNum}::${normalizeMatchKey(dTxt)}`) : undefined);
      if (targetDraft) {
        const stdDays = cellNumber(wsS1, r, 6);
        const actDays = cellNumber(wsS1, r, 7);
        if (stdDays !== null) targetDraft.speedStdDays = Math.round(stdDays);
        if (actDays !== null) targetDraft.speedActualDays = Math.round(actDays);
      }
    }
  }

  // 4. Parse Sheet 2: 2. Productivity & Imp. Level (Tabel B Kaizen, Tabel C SLA)
  let kaizenTotal = 0;
  let slaTotal = 0;

  if (wsS2) {
    let s2Section: 'none' | 'prod' | 'kaizen' | 'sla' = 'none';
    for (let r = 1; r <= wsS2.rowCount; r++) {
      const bUpper = cellText(wsS2, r, 2).toUpperCase();
      if (bUpper.startsWith('A. PRODUCTIVITY')) {
        s2Section = 'prod';
        continue;
      }
      if (bUpper.startsWith('B. IMPROVEMENT')) {
        s2Section = 'kaizen';
        continue;
      }
      if (bUpper.startsWith('C. SERVICE LEVEL') || bUpper.startsWith('C. SLA')) {
        s2Section = 'sla';
        continue;
      }
      if (bUpper === 'NO' || bUpper.startsWith('DEFINISI:') || bUpper.startsWith('KETERANGAN:')) {
        continue;
      }

      const mNum = parseMonthNumber(cellText(wsS2, r, 3));
      const dTxt = cellText(wsS2, r, 4);
      if (mNum === null || !dTxt) continue;
      const mKey = MONTHS[mNum - 1];

      if (s2Section === 'kaizen') {
        const entry: KaizenEntry = {
          id: `kz-imp-${detectedYear}-${mKey}-${months[mKey].kaizenEntries.length + 1}`,
          desc: dTxt,
          impact: cellText(wsS2, r, 11) || 'Completed',
        };
        months[mKey].kaizenEntries.push(entry);
        kaizenTotal += 1;
      } else if (s2Section === 'sla') {
        const entry: SLAEntry = {
          id: `sla-imp-${detectedYear}-${mKey}-${months[mKey].slaEntries.length + 1}`,
          desc: dTxt,
        };
        months[mKey].slaEntries.push(entry);
        slaTotal += 1;
      }
    }
  }

  // 5. Parse Sheet 3: 3. Maintaining PPRI System Std. (A Compliance, B1 Timeline, B2 Report Acc, C Audit Q1-Q4)
  let reportDocTotal = 0;
  let populatedDocQuarters = 0;

  if (wsS3) {
    let s3Section: 'none' | 'compliance' | 'timeline' | 'report' | 'doc' = 'none';
    let currentCompDraft: ParsedImpProjectDraft | null = null;
    const stageByLetter = new Map(IMP_COMPLIANCE_STAGES.map((st) => [st.letter, st]));

    for (let r = 1; r <= wsS3.rowCount; r++) {
      const bTxt = cellText(wsS3, r, 2);
      const bUpper = bTxt.toUpperCase();
      const cTxt = cellText(wsS3, r, 3);
      const dTxt = cellText(wsS3, r, 4);

      if (bUpper.startsWith('A. SISTEM COMPLIANCE')) {
        s3Section = 'compliance';
        currentCompDraft = null;
        continue;
      }
      if (bUpper.startsWith('B1.') || bUpper.includes('TIMELINE ACCURACY')) {
        s3Section = 'timeline';
        currentCompDraft = null;
        continue;
      }
      if (bUpper.startsWith('B2.') || bUpper.includes('REPORT ACCURACY')) {
        s3Section = 'report';
        continue;
      }
      if (bUpper.startsWith('C. DOCUMENTATION')) {
        s3Section = 'doc';
        continue;
      }
      if (bUpper === 'NO' || bUpper.startsWith('DEFINISI:') || bUpper.startsWith('KETERANGAN:')) {
        continue;
      }

      if (s3Section === 'compliance') {
        const seqNum = cellNumber(wsS3, r, 2);
        const mNum = parseMonthNumber(cTxt);
        if (seqNum !== null && dTxt) {
          currentCompDraft =
            draftBySeq.get(Math.round(seqNum)) ||
            (mNum !== null ? draftByNameMonth.get(`${mNum}::${normalizeMatchKey(dTxt)}`) : undefined) ||
            null;
          continue;
        }
        if (currentCompDraft && dTxt) {
          const letterMatch = dTxt.match(/^([a-l])\.\s*/i);
          if (letterMatch) {
            const stDef = stageByLetter.get(letterMatch[1].toLowerCase());
            if (stDef) {
              const tIso = parseExcelDateCell(wsS3, r, 6);
              const aIso = parseExcelDateCell(wsS3, r, 7);
              if (tIso) currentCompDraft.targetDates[stDef.stepIndex] = tIso;
              if (aIso) currentCompDraft.actualDates[stDef.stepIndex] = aIso;
            }
          }
        }
      } else if (s3Section === 'timeline') {
        const seqNum = cellNumber(wsS3, r, 2);
        const mNum = parseMonthNumber(cTxt);
        if (!dTxt) continue;
        const targetDraft =
          (seqNum !== null ? draftBySeq.get(Math.round(seqNum)) : undefined) ||
          (mNum !== null ? draftByNameMonth.get(`${mNum}::${normalizeMatchKey(dTxt)}`) : undefined);
        if (targetDraft) {
          const tEnd = parseExcelDateCell(wsS3, r, 6);
          const aEnd = parseExcelDateCell(wsS3, r, 7);
          if (tEnd) targetDraft.targetEndDate = tEnd;
          if (aEnd) targetDraft.actualEndDate = aEnd;
        }
      } else if (s3Section === 'report') {
        const mNum = parseMonthNumber(cTxt);
        if (mNum === null || !dTxt) continue;
        const revNum = cellNumber(wsS3, r, 7);
        if (revNum === null) continue;
        const mKey = MONTHS[mNum - 1];
        const entry: ImpReportAccuracyEntry = {
          id: `imp-rep-${detectedYear}-${mKey}-${(months[mKey].impStaff!.reportAccuracyEntries!.length || 0) + 1}`,
          documentName: dTxt,
          revisions: Math.max(0, Math.round(revNum)),
          ...(cellText(wsS3, r, 11) ? { note: cellText(wsS3, r, 11) } : {}),
        };
        months[mKey].impStaff!.reportAccuracyEntries!.push(entry);
        reportDocTotal += 1;
      } else if (s3Section === 'doc') {
        const cUp = cTxt.toUpperCase();
        const qMatch = cUp.match(/Q([1-4])/);
        let qNum: number | null = qMatch ? Number(qMatch[1]) : null;
        if (qNum === null) {
          if (cUp.includes('JAN') && cUp.includes('MAR')) qNum = 1;
          else if (cUp.includes('APR') && cUp.includes('JUN')) qNum = 2;
          else if (cUp.includes('JUL') && cUp.includes('SEP')) qNum = 3;
          else if ((cUp.includes('OKT') || cUp.includes('OCT')) && (cUp.includes('DES') || cUp.includes('DEC'))) qNum = 4;
        }
        if (qNum === null) continue;
        const qMonthIndices = [(qNum - 1) * 3, (qNum - 1) * 3 + 1, (qNum - 1) * 3 + 2];
        const actualAudit = cellNumber(wsS3, r, 7);
        const subject = dTxt;
        const note = cellText(wsS3, r, 11);

        if (actualAudit !== null) {
          const pct = actualAudit <= 1 ? Math.round(actualAudit * 100) : Math.round(actualAudit);
          populatedDocQuarters += 1;
          qMonthIndices.forEach((mIdx) => {
            const mKey = MONTHS[mIdx];
            months[mKey].docScore = pct;
            months[mKey].impStaff!.docAuditScore = pct;
            if (subject) months[mKey].impStaff!.docAuditSubject = subject;
            if (note) months[mKey].impStaff!.docAuditNote = note;
          });
        } else {
          // Empty quarter stays null / 0 so Apr-Nov max = 72.00
          qMonthIndices.forEach((mIdx) => {
            const mKey = MONTHS[mIdx];
            months[mKey].docScore = 0;
            months[mKey].impStaff!.docAuditScore = null;
            if (subject) months[mKey].impStaff!.docAuditSubject = subject;
            if (note) months[mKey].impStaff!.docAuditNote = note;
          });
        }
      }
    }
  }

  // 6. Parse Sheet 5: Cost Trial (only populated material rows)
  let costTrialTotalParsed = 0;
  if (wsCost) {
    let activeMonthNum: number | null = null;
    let activeProjectName = '';
    let activeMaterials: CostTrialMaterial[] = [];

    const flushCostProject = () => {
      if (activeMonthNum !== null && activeProjectName && activeMaterials.length > 0) {
        const mKey = MONTHS[activeMonthNum - 1];
        const entry: CostTrialEntry = {
          id: `ct-imp-${detectedYear}-${mKey}-${(months[mKey].costTrials?.length || 0) + 1}`,
          projectName: activeProjectName,
          materials: activeMaterials,
        };
        months[mKey].costTrials!.push(entry);
      }
      activeProjectName = '';
      activeMaterials = [];
    };

    for (let r = 1; r <= wsCost.rowCount; r++) {
      const aTxt = cellText(wsCost, r, 1);
      const aUpper = aTxt.toUpperCase();

      if (aUpper.startsWith('COSTING LAB TRIAL') || aUpper.startsWith('COST TRIAL')) {
        flushCostProject();
        for (const [alias, num] of Object.entries(MONTH_ALIASES)) {
          if (alias.length >= 3 && aUpper.includes(alias.toUpperCase())) {
            activeMonthNum = num;
            break;
          }
        }
        continue;
      }
      if (aUpper.startsWith('SUBTOTAL') || aUpper.startsWith('TOTAL PROJECT')) {
        flushCostProject();
        continue;
      }
      const projHeaderMatch = aTxt.match(/^\d+\.\s+(.+)$/);
      if (projHeaderMatch && !projHeaderMatch[1].startsWith('(Slot Project')) {
        flushCostProject();
        activeProjectName = projHeaderMatch[1].trim();
        continue;
      }
      const itemNo = cellNumber(wsCost, r, 1);
      if (itemNo !== null && activeProjectName) {
        const matName = cellText(wsCost, r, 2);
        const qtyStr = cellText(wsCost, r, 3);
        const unit = cellText(wsCost, r, 4);
        const unitPrice = cellNumber(wsCost, r, 5);
        const totalPrice = cellNumber(wsCost, r, 6);
        const note = cellText(wsCost, r, 7);
        if (matName || (totalPrice !== null && totalPrice > 0)) {
          const safeTotal = totalPrice !== null && totalPrice >= 0 ? Math.round(totalPrice) : 0;
          costTrialTotalParsed += safeTotal;
          activeMaterials.push({
            id: `ctm-imp-${r}`,
            name: matName || 'Bahan Trial',
            qty: qtyStr,
            unit,
            ...(unitPrice !== null && unitPrice > 0 ? { unitPrice: Math.round(unitPrice) } : {}),
            totalPrice: safeTotal,
            ...(note ? { note } : {}),
          });
        }
      }
    }
    flushCostProject();
  }

  // 7. Parse Sheet 6: Improvement (horizontal row 12 -> enrich Kaizen contoh & tujuan)
  if (wsImp) {
    // Locate month header row (usually row 11) and narrative row directly below (row 12)
    let monthHdrRow = 11;
    for (let r = 8; r <= Math.min(16, wsImp.rowCount); r++) {
      const cVal = parseMonthNumber(wsImp.getCell(r, 3).value);
      const dVal = parseMonthNumber(wsImp.getCell(r, 4).value);
      if (cVal === 1 && dVal === 2) {
        monthHdrRow = r;
        break;
      }
    }
    const narrativeRow = monthHdrRow + 1;
    if (narrativeRow <= wsImp.rowCount) {
      for (let c = 3; c <= 14; c++) {
        const mNum = parseMonthNumber(wsImp.getCell(monthHdrRow, c).value);
        if (mNum === null) continue;
        const mKey = MONTHS[mNum - 1];
        const rawNarrative = cellText(wsImp, narrativeRow, c);
        if (!rawNarrative) continue;
        const parsedBlock = parseKaizenNarrativeBlock(rawNarrative);
        if (months[mKey].kaizenEntries.length > 0) {
          const first = months[mKey].kaizenEntries[0];
          if (parsedBlock.contoh) first.contoh = parsedBlock.contoh;
          if (parsedBlock.tujuan) first.tujuan = parsedBlock.tujuan;
        } else if (parsedBlock.desc || parsedBlock.contoh) {
          months[mKey].kaizenEntries.push({
            id: `kz-imp-${detectedYear}-${mKey}-1`,
            desc: parsedBlock.desc || parsedBlock.contoh || rawNarrative.slice(0, 120),
            impact: parsedBlock.tujuan || 'Completed',
            ...(parsedBlock.contoh ? { contoh: parsedBlock.contoh } : {}),
            ...(parsedBlock.tujuan ? { tujuan: parsedBlock.tujuan } : {}),
          });
          kaizenTotal += 1;
        }
      }
    }
  }

  // 8. Build normalized Project[] from projectDrafts
  const projects: Project[] = projectDrafts.map((draft) => {
    const mm = String(draft.monthNum).padStart(2, '0');
    const ippMonth = `${detectedYear}-${mm}`;
    const targetEnd = draft.targetEndDate || `${detectedYear}-${mm}-28`;
    const actualEnd = draft.actualEndDate || targetEnd;

    // Ensure at least one actual date reflects actualEndDate if SOP stages didn't carry it
    const actualDates = { ...draft.actualDates };
    const targetDates = { ...draft.targetDates };
    const skippedSteps: Record<number, boolean> = {};
    const steps: boolean[] = Array(SLA_STEPS.length).fill(false);

    let hasAnyStage = false;
    for (let i = 0; i < SLA_STEPS.length; i++) {
      if (targetDates[i] || actualDates[i]) {
        steps[i] = true;
        hasAnyStage = true;
      } else {
        skippedSteps[i] = true;
      }
    }
    if (!hasAnyStage) {
      targetDates[9] = targetEnd;
      actualDates[9] = actualEnd;
      steps[9] = true;
      delete skippedSteps[9];
    }

    const delayDiff = diffCalendarDays(targetEnd, actualEnd);
    const delayDays = delayDiff !== null && delayDiff > 0 ? delayDiff : 0;

    const metaMatch = matchSynergyMetaEntry(
      synergyMetaEntries,
      usedMetaIds,
      draft.namaProject,
      ippMonth
    );

    return normalizeProject({
      id:
        metaMatch?.projectId ||
        `ipp-imp-${detectedYear}-${detectedPicKey.toLowerCase()}-${String(draft.seqNo).padStart(3, '0')}`,
      kodeProject:
        metaMatch?.kodeProject || `IMP-${detectedYear}-${String(draft.seqNo).padStart(3, '0')}`,
      namaProject: draft.namaProject,
      section: targetSection,
      kategori: 'Medium',
      requestBy: 'Product Research',
      pic: detectedPicKey,
      picKeys: [detectedPicKey],
      targetPenyelesaian: targetEnd,
      initialTargetDate: targetEnd,
      ...(draft.actualEndDate ? { actualCloseDate: draft.actualEndDate } : {}),
      year: detectedYear,
      progress: 100,
      status: 'Completed',
      delayDays,
      notes: draft.benefitResult || '',
      benefitResult: draft.benefitResult || 'Closed',
      steps,
      targetDates,
      initialTargetDates: { ...targetDates },
      actualDates,
      skippedSteps,
      ippMonth,
      ...(typeof draft.speedStdDays === 'number' ? { ippSpeedStdDays: draft.speedStdDays } : {}),
      ...(typeof draft.speedActualDays === 'number' ? { ippSpeedActualDays: draft.speedActualDays } : {}),
    });
  });

  if (ignoredHiddenSheets.length > 0) {
    warnings.push({
      severity: 'info',
      code: 'HIDDEN_SHEETS_SKIPPED',
      message: `${ignoredHiddenSheets.length} sheet template tersembunyi diabaikan otomatis.`,
    });
  }
  if (populatedDocQuarters < 4) {
    warnings.push({
      severity: 'info',
      code: 'PARTIAL_AUDIT_QUARTERS',
      message: `Audit Documentation & Filling terisi ${populatedDocQuarters}/4 kuartal; kuartal kosong dibiarkan blank (bukan 0%).`,
    });
  }

  return {
    format: 'imp-staff',
    metadata: {
      detectedName,
      detectedPosition,
      detectedNik,
      detectedPicKey,
      detectedYear,
      scorecardSheetName: wsScore?.name || `IPP Sr Staff ${detectedYear}`,
      sheetsRead,
      ignoredHiddenSheets,
      ignoredHiddenColumns: false,
    },
    projects,
    months,
    scorecardTotals,
    scorecardBehaviorPopulated,
    sensoryTotal,
    reportDocTotal,
    kaizenTotal,
    slaTotal,
    costTrialTotalParsed,
    populatedDocQuarters,
    warnings,
  };
}
