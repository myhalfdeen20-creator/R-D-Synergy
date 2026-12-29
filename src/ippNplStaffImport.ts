import ExcelJS from 'exceljs';
import { loadExcelWorkbookSafe } from './utils/safeExcelLoad';
import {
  MonthData,
  NplAuditPeriodKey,
  NplComplianceStageRecord,
  NplCostTrialActivityRow,
  NplCostTrialForm,
  NplDocAuditEntry,
  NplLaunchEntry,
  NplRecommendationEntry,
  NplReportAccuracyEntry,
  NplSensoryTestEntry,
  Project,
  UserAccount,
} from './types';
import { MONTHS } from './utils';
import {
  NPL_AUDIT_PERIODS,
  NPL_MAX_REPORT_REVISIONS,
  NPL_MONTHS_ID,
} from './nplStaffKpi';
import {
  IPP_HEADER_PATTERNS,
  isLikelyDetailHeaderRow,
  resolveHeaderColumns,
} from './ippHeaderDetect';

export interface NplStaffIPPParseMetadata {
  detectedPicKey: string;
  detectedFullName: string;
  detectedNik: string;
  detectedPosition: string;
  detectedYear: string;
  sheetNames: string[];
}

export interface NplStaffIPPParseResult {
  format: 'npl-staff';
  metadata: NplStaffIPPParseMetadata;
  projects: Project[];
  months: Record<string, MonthData>;
  scorecardTotals: Record<string, number>;
  recommendationCount: number;
  kaizenCount: number;
  slaCount: number;
  sensoryTestCount: number;
  reportDocCount: number;
  auditCount: number;
  launchCount: number;
  costTrialFormCount: number;
  costTrialTotalRp: number;
  warnings: string[];
}

function unwrapCellValue(val: ExcelJS.CellValue): unknown {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if (val instanceof Date) return val;
    if ('result' in val && (val as { result?: unknown }).result !== undefined) {
      return (val as { result?: unknown }).result;
    }
    if ('richText' in val && Array.isArray((val as { richText?: { text: string }[] }).richText)) {
      return (val as { richText: { text: string }[] }).richText.map((r) => r.text).join('');
    }
    if ('text' in val && typeof (val as { text?: unknown }).text === 'string') {
      return (val as { text: string }).text;
    }
    if ('formula' in val) {
      return '';
    }
  }
  return val;
}

function cellText(ws: ExcelJS.Worksheet, r: number, c: number): string {
  const raw = unwrapCellValue(ws.getCell(r, c).value);
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) return formatDateIso(raw);
  return String(raw).trim();
}

function cellNumber(ws: ExcelJS.Worksheet, r: number, c: number): number | null {
  const raw = unwrapCellValue(ws.getCell(r, c).value);
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const cleaned = String(raw)
    .replace(/rp\.?\s*/gi, '')
    .replace(/%/g, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned || cleaned === '-') return null;
  // Handle Indonesian thousand/decimal separators safely
  const num = Number(cleaned.replace(/,/g, '.'));
  return Number.isFinite(num) ? num : null;
}

function formatDateIso(d: Date): string {
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseIsoDateCell(ws: ExcelJS.Worksheet, r: number, c: number): string {
  const raw = unwrapCellValue(ws.getCell(r, c).value);
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return formatDateIso(raw);
  }
  const s = String(raw ?? '').trim();
  if (!s || s === '-') return '';
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return '';
}

function resolveMonthIndex(raw: string): number {
  const s = raw.trim().toLowerCase();
  if (!s) return -1;
  const map: [string[], number][] = [
    [['januari', 'jan'], 0],
    [['februari', 'feb', 'pebruari'], 1],
    [['maret', 'mar'], 2],
    [['april', 'apr'], 3],
    [['mei', 'may'], 4],
    [['juni', 'jun'], 5],
    [['juli', 'jul', 'julli'], 6],
    [['agustus', 'ags', 'aug', 'agu'], 7],
    [['september', 'sep', 'sept'], 8],
    [['oktober', 'okt', 'oct'], 9],
    [['november', 'nov', 'nop'], 10],
    [['desember', 'des', 'dec'], 11],
  ];
  for (const [tokens, idx] of map) {
    if (tokens.some((t) => s === t || s.startsWith(`${t} `) || s.startsWith(`${t}(`))) {
      return idx;
    }
  }
  return -1;
}

function resolveAuditPeriodKey(raw: string): NplAuditPeriodKey | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  if (s.includes('jan') && s.includes('feb')) return 'Jan-Feb';
  if (s.includes('mar') && s.includes('apr')) return 'Mar-Apr';
  if ((s.includes('mei') || s.includes('may')) && s.includes('jun')) return 'Mei-Jun';
  if (s.includes('jul') && (s.includes('ags') || s.includes('aug') || s.includes('agu'))) return 'Jul-Ags';
  if (s.includes('sep') && (s.includes('okt') || s.includes('oct'))) return 'Sep-Okt';
  if (s.includes('nov') && (s.includes('des') || s.includes('dec'))) return 'Nov-Des';
  return null;
}

function createEmptyNplMonth(): MonthData {
  return {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 0,
    behavior: { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 },
    costTrials: [],
    nplStaff: {
      recommendations: [],
      sensoryTests: [],
      reportDocs: [],
      docAudits: [],
      launchEntries: [],
      costTrialForms: [],
      projectOverrides: {},
    },
  };
}

function normalizeMatchTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^timeline\s+/i, '')
    .replace(/^(main|additional)\s+pro[je]+ct\s*[-:]?\s*/i, '')
    .replace(/\((main|additional)(\s+project)?\)/gi, '')
    .replace(/-\s*(main|additional)\s+project$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findSheetByKeywords(
  wb: ExcelJS.Workbook,
  keywords: string[],
  contentMatchers?: RegExp[]
): ExcelJS.Worksheet | undefined {
  const byName = wb.worksheets.find((ws) => {
    if (ws.state === 'hidden' || ws.state === 'veryHidden') return false;
    const n = ws.name.trim().toLowerCase();
    return keywords.some((kw) => n.includes(kw));
  });
  if (byName || !contentMatchers || contentMatchers.length === 0) return byName;

  return wb.worksheets.find((ws) => {
    if (ws.state === 'hidden' || ws.state === 'veryHidden') return false;
    const maxR = Math.min(ws.rowCount || 35, 35);
    const maxC = Math.min(ws.columnCount || 12, 12);
    const chunks: string[] = [];
    for (let r = 1; r <= maxR; r++) {
      for (let c = 1; c <= maxC; c++) {
        const s = cellText(ws, r, c);
        if (s) chunks.push(s);
      }
    }
    const text = chunks.join(' ');
    return contentMatchers.some((rx) => rx.test(text));
  });
}

function detectPicFromIdentity(
  fullName: string,
  nik: string,
  fileName: string,
  teamUsers: UserAccount[],
  fallbackPicKey?: string
): string {
  const cleanNik = nik.replace(/[^0-9]/g, '');
  if (cleanNik) {
    const byNik = teamUsers.find((u) => (u.nik || '').replace(/[^0-9]/g, '') === cleanNik);
    if (byNik) return byNik.picKey.toUpperCase();
  }
  const haystack = `${fullName} ${fileName}`.toLowerCase();
  const nplStaffs = teamUsers.filter((u) => u.section === 'NPL' && u.role === 'PIC / Staff');
  for (const u of nplStaffs) {
    if (
      haystack.includes(u.fullName.toLowerCase()) ||
      haystack.includes(u.picKey.toLowerCase())
    ) {
      return u.picKey.toUpperCase();
    }
  }
  if (fallbackPicKey) return fallbackPicKey.trim().toUpperCase();
  return nplStaffs[0]?.picKey.toUpperCase() || 'ESA';
}

/**
 * Parses a 7-sheet NPL Sr. Staff IPP Excel workbook (both R&D Synergy exports and
 * synced legacy NPL Sr. Staff workbooks like Esa & Jafar 2026) into normalized
 * `Project[]` and 12-month `MonthData` (with `nplStaff`).
 */
export async function parseNplStaffIPPWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  options?: {
    fallbackPicKey?: string;
    fallbackYear?: string;
    fileName?: string;
    teamUsers?: UserAccount[];
  }
): Promise<NplStaffIPPParseResult> {
  const wb = await loadExcelWorkbookSafe(buffer);

  const warnings: string[] = [];
  const teamUsers = options?.teamUsers || [];
  const fileName = options?.fileName || '';
  const visibleSheets = wb.worksheets.filter(
    (ws) => ws.state !== 'hidden' && ws.state !== 'veryHidden'
  );
  const sheetNames = visibleSheets.map((ws) => ws.name);

  // 1. Read metadata from `_SYNERGY_META` or `Scorecard`
  let detectedPicKey = '';
  let detectedFullName = '';
  let detectedNik = '';
  let detectedPosition = 'NPL Sr. Staff';
  let detectedYear = options?.fallbackYear || String(new Date().getFullYear());

  const wsMeta = wb.getWorksheet('_SYNERGY_META');
  if (wsMeta) {
    for (let r = 1; r <= Math.min(wsMeta.rowCount, 12); r++) {
      const k = cellText(wsMeta, r, 1).toLowerCase();
      const v = cellText(wsMeta, r, 2);
      if (k === 'pickey' && v) detectedPicKey = v.toUpperCase();
      if (k === 'fullname' && v) detectedFullName = v;
      if (k === 'nik' && v && v !== '-') detectedNik = v;
      if (k === 'year' && /^\d{4}$/.test(v)) detectedYear = v;
    }
  }

  const wsScorecard =
    findSheetByKeywords(wb, ['scorecard', 'ipp']) || visibleSheets[0];

  const scorecardTotals: Record<string, number> = {};
  if (wsScorecard) {
    for (let r = 1; r <= Math.min(wsScorecard.rowCount, 10); r++) {
      for (let c = 1; c <= 10; c++) {
        const txt = cellText(wsScorecard, r, c).toLowerCase();
        if (txt === 'nama' || txt === 'name') {
          const val = (cellText(wsScorecard, r, c + 2) || cellText(wsScorecard, r, c + 1))
            .replace(/^:\s*/, '')
            .trim();
          if (val && !detectedFullName) detectedFullName = val;
        }
        if (txt === 'nik') {
          const val = (cellText(wsScorecard, r, c + 2) || cellText(wsScorecard, r, c + 1))
            .replace(/^:\s*/, '')
            .trim();
          if (val && val !== '-' && !detectedNik) detectedNik = val;
        }
        if (txt === 'posisi' || txt === 'jabatan') {
          const val = (cellText(wsScorecard, r, c + 2) || cellText(wsScorecard, r, c + 1))
            .replace(/^:\s*/, '')
            .trim();
          if (val) detectedPosition = val;
        }
        if (txt === 'periode' || txt === 'tahun') {
          const val = (cellText(wsScorecard, r, c + 2) || cellText(wsScorecard, r, c + 1))
            .replace(/^:\s*/, '')
            .trim();
          const ym = val.match(/(20\d{2})/);
          if (ym) detectedYear = ym[1];
        }
      }
    }

    // Parse Scorecard TOTAL row across Jan–Des (cols J..AS: 10 + mIdx*3 + 2)
    let totalRowIdx = -1;
    let monthHeaderRowIdx = -1;
    for (let r = 1; r <= Math.min(wsScorecard.rowCount, 45); r++) {
      const rowJoin = `${cellText(wsScorecard, r, 1)} ${cellText(wsScorecard, r, 2)} ${cellText(wsScorecard, r, 3)} ${cellText(wsScorecard, r, 6)}`.toLowerCase();
      if (rowJoin.includes('total')) {
        totalRowIdx = r;
      }
      if (monthHeaderRowIdx === -1) {
        const c10 = cellText(wsScorecard, r, 10).toLowerCase();
        if (c10.includes('januari') || c10 === 'jan') {
          monthHeaderRowIdx = r;
        }
      }
    }

    if (totalRowIdx > 0) {
      const colStart = monthHeaderRowIdx > 0 ? 10 : 10;
      for (let mIdx = 0; mIdx < 12; mIdx++) {
        const valCol = colStart + mIdx * 3 + 2;
        const tot = cellNumber(wsScorecard, totalRowIdx, valCol);
        if (tot !== null && tot > 0) {
          scorecardTotals[MONTHS[mIdx]] = Number(tot.toFixed(2));
        }
      }
    }
  }

  if (!detectedPicKey) {
    detectedPicKey = detectPicFromIdentity(
      detectedFullName,
      detectedNik,
      fileName,
      teamUsers,
      options?.fallbackPicKey
    );
  }
  if (!detectedFullName) {
    const matchedUser = teamUsers.find((u) => u.picKey.toUpperCase() === detectedPicKey);
    detectedFullName = matchedUser?.fullName || detectedPicKey;
  }

  // Initialize 12 empty months
  const months: Record<string, MonthData> = {};
  MONTHS.forEach((m) => {
    months[m] = createEmptyNplMonth();
  });

  const projects: Project[] = [];
  const projectsByMonthAndKey = new Map<string, Project>();

  const defaultNplDetailCols = {
    no: 2,
    goals: 3,
    indicator: 4,
    pic: 5,
    target: 6,
    month: 7,
    actual: 8,
    index: 10,
    note: 13,
  };

  const resolveNplDetailCols = (ws: ExcelJS.Worksheet, headerRow: number) =>
    resolveHeaderColumns(
      ws,
      headerRow,
      [
        { key: 'no', patterns: [...IPP_HEADER_PATTERNS.no], fallback: defaultNplDetailCols.no },
        { key: 'goals', patterns: [...IPP_HEADER_PATTERNS.goals], fallback: defaultNplDetailCols.goals },
        { key: 'indicator', patterns: [...IPP_HEADER_PATTERNS.indicator], fallback: defaultNplDetailCols.indicator },
        { key: 'pic', patterns: [...IPP_HEADER_PATTERNS.pic], fallback: defaultNplDetailCols.pic },
        { key: 'target', patterns: [...IPP_HEADER_PATTERNS.target], fallback: defaultNplDetailCols.target },
        { key: 'month', patterns: [...IPP_HEADER_PATTERNS.month], fallback: defaultNplDetailCols.month },
        {
          key: 'actual',
          patterns: [...IPP_HEADER_PATTERNS.actual],
          fallback: defaultNplDetailCols.actual,
          exclude: [/%-?\s*ach/i, /per\s*(bulan|kuartal)/i],
        },
        {
          key: 'index',
          patterns: [...IPP_HEADER_PATTERNS.index],
          fallback: defaultNplDetailCols.index,
          exclude: [/rata-?rata/i],
        },
        { key: 'note', patterns: [...IPP_HEADER_PATTERNS.note], fallback: defaultNplDetailCols.note },
      ],
      { minCol: 1, maxCol: 16 }
    );

  // ============================================================================
  // SHEET 2: 1. NPL Dev Project (Tables 2a Timeline, 2b Recommendation, 2c Closed)
  // ============================================================================
  const wsDevProj = findSheetByKeywords(
    wb,
    ['npl dev project', '1. npl dev'],
    [/2a\.\s*timeline/i, /2b\.\s*recommendation/i]
  );
  if (wsDevProj) {
    let section: 'none' | '2a' | '2b' | '2c' = 'none';
    let lastMonthIdx = -1;
    let projSeq = 1;
    let cols2 = { ...defaultNplDetailCols };

    for (let r = 1; r <= wsDevProj.rowCount; r++) {
      const rowBanner = [1, 2, 3, 4, 5].map((c) => cellText(wsDevProj, r, c)).join(' ').toLowerCase();
      const rawDTxt = cellText(wsDevProj, r, cols2.indicator);

      if (rowBanner.includes('2a.') || rowBanner.includes('timeline accuracy')) {
        section = '2a';
        lastMonthIdx = -1;
        cols2 = { ...defaultNplDetailCols };
        continue;
      }
      if (rowBanner.includes('2b.') || (rowBanner.includes('recommendation') && !rawDTxt)) {
        section = '2b';
        lastMonthIdx = -1;
        cols2 = { ...defaultNplDetailCols };
        continue;
      }
      if (rowBanner.includes('2c.') || (rowBanner.includes('closed project') && !rawDTxt)) {
        section = '2c';
        lastMonthIdx = -1;
        cols2 = { ...defaultNplDetailCols };
        continue;
      }

      if (section !== 'none' && isLikelyDetailHeaderRow(wsDevProj, r, 1, 16)) {
        cols2 = resolveNplDetailCols(wsDevProj, r);
        continue;
      }

      const bTxt = cellText(wsDevProj, r, cols2.no);
      const dTxt = cellText(wsDevProj, r, cols2.indicator);
      const eTxt = cellText(wsDevProj, r, cols2.pic);
      const gTxt = cellText(wsDevProj, r, cols2.month);

      if (bTxt.toLowerCase() === 'no' && dTxt.toLowerCase().includes('indikator')) {
        continue;
      }
      if (!dTxt && !gTxt) continue;

      const parsedMIdx = resolveMonthIndex(gTxt);
      if (parsedMIdx >= 0) lastMonthIdx = parsedMIdx;
      const mIdx = parsedMIdx >= 0 ? parsedMIdx : lastMonthIdx;
      if (mIdx < 0 || mIdx > 11) continue;
      const mKey = MONTHS[mIdx];

      if (section === '2a') {
        if (!dTxt || /^tidak ada project/i.test(dTxt)) continue;
        const targetIso = parseIsoDateCell(wsDevProj, r, cols2.target);
        const actualIso = parseIsoDateCell(wsDevProj, r, cols2.actual);
        const idxNum = cellNumber(wsDevProj, r, cols2.index);
        const note = cellText(wsDevProj, r, cols2.note);
        const isMain =
          /main project/i.test(eTxt) ||
          /\(main project\)/i.test(dTxt) ||
          /^main project/i.test(note);
        const projectType: 'Main Project' | 'Additional Project' = isMain
          ? 'Main Project'
          : 'Additional Project';
        const cleanName = dTxt
          .replace(/^Timeline\s+/i, '')
          .replace(/\s*\((Main|Additional)(\s+Project)?\)\s*$/i, '')
          .trim();
        const timelineIndex: 0 | 1 =
          idxNum === 0 || idxNum === 1
            ? (idxNum as 0 | 1)
            : targetIso && actualIso
              ? actualIso <= targetIso
                ? 1
                : 0
              : 1;

        const mmStr = String(mIdx + 1).padStart(2, '0');
        const ippMonth = `${detectedYear}-${mmStr}`;
        const proj: Project = {
          id: `ipp-npl-${detectedYear}-${detectedPicKey.toLowerCase()}-${String(projSeq).padStart(3, '0')}`,
          kodeProject: `NPL-${detectedYear.slice(-2)}-${String(projSeq).padStart(3, '0')}`,
          namaProject: cleanName || dTxt,
          section: 'NPL',
          kategori: isMain ? 'Heavy' : 'Medium',
          requestBy: 'NPL',
          pic: detectedPicKey,
          picKeys: [detectedPicKey],
          targetPenyelesaian: targetIso || actualIso || `${ippMonth}-28`,
          initialTargetDate: targetIso || undefined,
          actualCloseDate: actualIso || targetIso || undefined,
          sheetGroup: isMain ? 'MAIN' : 'ADDITIONAL',
          year: detectedYear,
          progress: 100,
          status: 'Completed',
          delayDays: timelineIndex === 0 ? 1 : 0,
          notes: note,
          steps: Array(14).fill(true),
          ippMonth,
          nplMeta: {
            ippSeqNo: projSeq,
            projectType,
            timelineTargetDate: targetIso || undefined,
            timelineActualDate: actualIso || undefined,
            timelineIndex,
            timelineNote: note || undefined,
            complianceCode: `SC${String(projSeq).padStart(2, '0')}`,
            complianceStages: [],
          },
        };
        projects.push(proj);
        projectsByMonthAndKey.set(`${mIdx}::${normalizeMatchTitle(cleanName || dTxt)}`, proj);
        projSeq++;
      } else if (section === '2b') {
        if (!dTxt || gTxt.includes('(0)')) continue;
        const rec: NplRecommendationEntry = {
          id: `npl-rec-${detectedYear}-${mKey}-${(months[mKey].nplStaff!.recommendations?.length || 0) + 1}`,
          indicator: dTxt,
          note: cellText(wsDevProj, r, cols2.note) || undefined,
        };
        months[mKey].nplStaff!.recommendations!.push(rec);
      }
    }
  } else {
    warnings.push('Sheet "1. NPL Dev Project" tidak ditemukan.');
  }

  // ============================================================================
  // SHEET 3: 2. NPL Dev Operation (3a Productivity, 3b Kaizen, 3c SLA)
  // ============================================================================
  const wsDevOp = findSheetByKeywords(
    wb,
    ['npl dev operation', '2. npl dev'],
    [/3a\.\s*productivity/i, /3b\.\s*improvement/i, /3c\.\s*sla/i]
  );
  if (wsDevOp) {
    let section: 'none' | '3a' | '3b' | '3c' = 'none';
    let lastMonthIdx = -1;
    let cols3 = { ...defaultNplDetailCols };

    for (let r = 1; r <= wsDevOp.rowCount; r++) {
      const rowBanner = [1, 2, 3, 4, 5].map((c) => cellText(wsDevOp, r, c)).join(' ').toLowerCase();
      const rawGTxt = cellText(wsDevOp, r, cols3.month);

      if (rowBanner.includes('3a.') || (rowBanner.includes('productivity level') && !rawGTxt)) {
        section = '3a';
        lastMonthIdx = -1;
        cols3 = { ...defaultNplDetailCols };
        continue;
      }
      if (rowBanner.includes('3b.') || (rowBanner.includes('improvement level') && !rawGTxt)) {
        section = '3b';
        lastMonthIdx = -1;
        cols3 = { ...defaultNplDetailCols };
        continue;
      }
      if (rowBanner.includes('3c.') || (rowBanner.includes('sla completed') && !rawGTxt)) {
        section = '3c';
        lastMonthIdx = -1;
        cols3 = { ...defaultNplDetailCols };
        continue;
      }

      if (section !== 'none' && isLikelyDetailHeaderRow(wsDevOp, r, 1, 16)) {
        cols3 = resolveNplDetailCols(wsDevOp, r);
        continue;
      }

      const bTxt = cellText(wsDevOp, r, cols3.no);
      const dTxt = cellText(wsDevOp, r, cols3.indicator);
      const gTxt = cellText(wsDevOp, r, cols3.month);

      if (bTxt.toLowerCase() === 'no' && (dTxt.toLowerCase().includes('indikator') || dTxt.toLowerCase().includes('output'))) {
        continue;
      }

      const parsedMIdx = resolveMonthIndex(gTxt);
      if (parsedMIdx >= 0) lastMonthIdx = parsedMIdx;
      const mIdx = parsedMIdx >= 0 ? parsedMIdx : lastMonthIdx;
      if (mIdx < 0 || mIdx > 11) continue;
      const mKey = MONTHS[mIdx];

      if (section === '3a') {
        const wDays = cellNumber(wsDevOp, r, cols3.target);
        const note = cellText(wsDevOp, r, cols3.note);
        if (wDays !== null && wDays > 0) {
          months[mKey].nplStaff!.workingDays = Math.round(wDays);
        }
        if (note) months[mKey].nplStaff!.workingDaysNote = note;
      } else if (section === '3b') {
        const achNum = cellNumber(wsDevOp, r, cols3.actual);
        const note = cellText(wsDevOp, r, cols3.note);
        const isBlankPlaceholder =
          /^\[input kaizen/i.test(dTxt) || (achNum === null && !dTxt);
        if (isBlankPlaceholder) {
          months[mKey].nplStaff!.kaizenBlankSlot = true;
          if (note) months[mKey].nplStaff!.kaizenNote = note;
        } else if (achNum === 0) {
          months[mKey].nplStaff!.kaizenActualOverride = 0;
          if (note) months[mKey].nplStaff!.kaizenNote = note;
        } else if (dTxt && !/^belum ada kaizen/i.test(dTxt)) {
          months[mKey].kaizenEntries.push({
            id: `npl-kz-${detectedYear}-${mKey}-${months[mKey].kaizenEntries.length + 1}`,
            desc: dTxt,
            impact: note || '',
          });
          if (note) months[mKey].nplStaff!.kaizenNote = note;
        }
      } else if (section === '3c') {
        const note = cellText(wsDevOp, r, cols3.note);
        if (/^\[input aktivitas sla/i.test(dTxt)) {
          months[mKey].nplStaff!.slaBlankSlot = true;
          if (note) months[mKey].nplStaff!.slaNote = note;
        } else if (dTxt && dTxt !== '-') {
          months[mKey].slaEntries.push({
            id: `npl-sla-${detectedYear}-${mKey}-${months[mKey].slaEntries.length + 1}`,
            desc: dTxt,
          });
        }
      }
    }
  } else {
    warnings.push('Sheet "2. NPL Dev Operation" tidak ditemukan.');
  }

  // ============================================================================
  // SHEET 4: 3. Sensory & Report (4a Sensory Analysis Quality, 4b Accuracy of Report)
  // ============================================================================
  const wsSensRep = findSheetByKeywords(
    wb,
    ['sensory', '3. sensory'],
    [/4a\.\s*sensory/i, /4b\.\s*accuracy\s*of\s*report/i]
  );
  if (wsSensRep) {
    let section: 'none' | '4a' | '4b' = 'none';
    let lastMonthIdx = -1;
    let cols4 = { ...defaultNplDetailCols };
    let pendingSensory: {
      mKey: string;
      entry: NplSensoryTestEntry;
    } | null = null;

    const flushSensory = () => {
      if (pendingSensory) {
        months[pendingSensory.mKey].nplStaff!.sensoryTests!.push(pendingSensory.entry);
        pendingSensory = null;
      }
    };

    for (let r = 1; r <= wsSensRep.rowCount; r++) {
      const rowBanner = [1, 2, 3, 4, 5].map((c) => cellText(wsSensRep, r, c)).join(' ').toLowerCase();
      const rawGTxt = cellText(wsSensRep, r, cols4.month);

      if (rowBanner.includes('4a.') || (rowBanner.includes('sensory analysis quality') && !rawGTxt)) {
        flushSensory();
        section = '4a';
        lastMonthIdx = -1;
        cols4 = { ...defaultNplDetailCols };
        continue;
      }
      if (rowBanner.includes('4b.') || (rowBanner.includes('accuracy of report') && !rawGTxt)) {
        flushSensory();
        section = '4b';
        lastMonthIdx = -1;
        cols4 = { ...defaultNplDetailCols };
        continue;
      }

      if (section !== 'none' && isLikelyDetailHeaderRow(wsSensRep, r, 1, 16)) {
        cols4 = resolveNplDetailCols(wsSensRep, r);
        continue;
      }

      const bTxt = cellText(wsSensRep, r, cols4.no);
      const dTxt = cellText(wsSensRep, r, cols4.indicator);
      const eTxt = cellText(wsSensRep, r, cols4.pic);
      const fTxt = cellText(wsSensRep, r, cols4.target);
      const gTxt = cellText(wsSensRep, r, cols4.month);
      const hTxt = cellText(wsSensRep, r, cols4.actual);

      if (bTxt.toLowerCase() === 'no' && dTxt.toLowerCase().includes('indikator')) {
        continue;
      }

      const parsedMIdx = resolveMonthIndex(gTxt);
      if (parsedMIdx >= 0) lastMonthIdx = parsedMIdx;
      const mIdx = parsedMIdx >= 0 ? parsedMIdx : lastMonthIdx;
      if (mIdx < 0 || mIdx > 11) continue;
      const mKey = MONTHS[mIdx];

      if (section === '4a') {
        const note = cellText(wsSensRep, r, cols4.note);
        if (/^\[input uji sensori/i.test(dTxt)) {
          flushSensory();
          months[mKey].nplStaff!.sensoryBlankSlot = true;
          if (note) months[mKey].nplStaff!.sensoryBlankNote = note;
          continue;
        }
        const attrLow = eTxt.toLowerCase();
        const idxNum = cellNumber(wsSensRep, r, cols4.index);
        if (attrLow.includes('metode')) {
          flushSensory();
          pendingSensory = {
            mKey,
            entry: {
              id: `npl-sens-${detectedYear}-${mKey}-${(months[mKey].nplStaff!.sensoryTests?.length || 0) + 1}`,
              testName: dTxt,
              methodStandard: fTxt || 'Uji Hedonik',
              methodActual: hTxt,
              methodIndex: idxNum === 0 || idxNum === 1 ? (idxNum as 0 | 1) : null,
              attributeStandard: '5 Parameter',
              attributeActual: '',
              attributeIndex: null,
              note: note || undefined,
            },
          };
        } else if (attrLow.includes('atribut') && pendingSensory) {
          pendingSensory.entry.attributeStandard = fTxt || '5 Parameter';
          pendingSensory.entry.attributeActual = hTxt;
          pendingSensory.entry.attributeIndex =
            idxNum === 0 || idxNum === 1 ? (idxNum as 0 | 1) : null;
          flushSensory();
        }
      } else if (section === '4b') {
        if (!dTxt) continue;
        const maxRev = cellNumber(wsSensRep, r, cols4.target) ?? NPL_MAX_REPORT_REVISIONS;
        const revNum = cellNumber(wsSensRep, r, cols4.actual) ?? 0;
        const doc: NplReportAccuracyEntry = {
          id: `npl-rep-${detectedYear}-${mKey}-${(months[mKey].nplStaff!.reportDocs?.length || 0) + 1}`,
          documentName: dTxt,
          maxRevisions: maxRev,
          revisions: revNum,
          note: cellText(wsSensRep, r, cols4.note) || undefined,
        };
        months[mKey].nplStaff!.reportDocs!.push(doc);
      }
    }
    flushSensory();
  } else {
    warnings.push('Sheet "3. Sensory & Report" tidak ditemukan.');
  }

  // ============================================================================
  // SHEET 5: 4. Maintaining NPL System Std. (5a Compliance, 5b Complain, 5c Audit)
  // ============================================================================
  const wsMaint = findSheetByKeywords(
    wb,
    ['maintaining npl', '4. maintaining'],
    [/5a\.\s*system\s*compliance/i, /5b\.\s*number\s*of\s*complain/i, /5c\.\s*documentation/i]
  );
  if (wsMaint) {
    let section: 'none' | '5a' | '5b' | '5c' = 'none';
    let lastMonthIdx = -1;
    let lastPeriodKey: NplAuditPeriodKey | null = null;
    let curComplianceProj: Project | null = null;
    let cols5 = { ...defaultNplDetailCols };

    for (let r = 1; r <= wsMaint.rowCount; r++) {
      const rowBanner = [1, 2, 3, 4, 5].map((c) => cellText(wsMaint, r, c)).join(' ').toLowerCase();
      const rawETxt = cellText(wsMaint, r, cols5.pic);
      const rawGTxt = cellText(wsMaint, r, cols5.month);

      if (rowBanner.includes('5a.') || (rowBanner.includes('system compliance') && !rawETxt)) {
        section = '5a';
        lastMonthIdx = -1;
        curComplianceProj = null;
        cols5 = { ...defaultNplDetailCols };
        continue;
      }
      if (rowBanner.includes('5b.') || (rowBanner.includes('number of complain') && !rawGTxt)) {
        section = '5b';
        lastMonthIdx = -1;
        cols5 = { ...defaultNplDetailCols };
        continue;
      }
      if (rowBanner.includes('5c.') || (rowBanner.includes('documentation') && !rawGTxt)) {
        section = '5c';
        lastPeriodKey = null;
        cols5 = { ...defaultNplDetailCols };
        continue;
      }

      if (section !== 'none' && isLikelyDetailHeaderRow(wsMaint, r, 1, 16)) {
        cols5 = resolveNplDetailCols(wsMaint, r);
        continue;
      }

      const bTxt = cellText(wsMaint, r, cols5.no);
      const dTxt = cellText(wsMaint, r, cols5.indicator);
      const eTxt = cellText(wsMaint, r, cols5.pic);
      const gTxt = cellText(wsMaint, r, cols5.month);

      if (bTxt.toLowerCase() === 'no' && dTxt.toLowerCase().includes('indikator')) {
        continue;
      }

      if (section === '5a') {
        const parsedMIdx = resolveMonthIndex(gTxt);
        if (parsedMIdx >= 0) lastMonthIdx = parsedMIdx;
        if (!eTxt) continue;

        if (dTxt) {
          const normTitle = normalizeMatchTitle(dTxt);
          const matched =
            projectsByMonthAndKey.get(`${lastMonthIdx}::${normTitle}`) ||
            projects.find(
              (p) =>
                (bTxt && p.nplMeta?.complianceCode === bTxt) ||
                normalizeMatchTitle(p.namaProject) === normTitle
            );
          if (matched) {
            curComplianceProj = matched;
            if (bTxt && curComplianceProj.nplMeta) {
              curComplianceProj.nplMeta.complianceCode = bTxt;
            }
            const note5a = cellText(wsMaint, r, cols5.note);
            if (note5a && curComplianceProj.nplMeta && !curComplianceProj.nplMeta.complianceNote) {
              curComplianceProj.nplMeta.complianceNote = note5a;
            }
          }
        }

        if (curComplianceProj) {
          const targetIso = parseIsoDateCell(wsMaint, r, cols5.target);
          const actualIso = parseIsoDateCell(wsMaint, r, cols5.actual);
          const idxNum = cellNumber(wsMaint, r, cols5.index);
          const stRec: NplComplianceStageRecord = {
            stageName: eTxt,
            targetDate: targetIso || undefined,
            actualDate: actualIso || undefined,
            index: idxNum === 0 || idxNum === 1 ? (idxNum as 0 | 1) : null,
            note: cellText(wsMaint, r, cols5.note) || undefined,
          };
          curComplianceProj.nplMeta = {
            ...(curComplianceProj.nplMeta || {}),
            complianceStages: [...(curComplianceProj.nplMeta?.complianceStages || []), stRec],
          };
        }
      } else if (section === '5b') {
        const parsedMIdx = resolveMonthIndex(gTxt);
        if (parsedMIdx >= 0) lastMonthIdx = parsedMIdx;
        if (lastMonthIdx < 0 || lastMonthIdx > 11) continue;
        const mKey = MONTHS[lastMonthIdx];
        const compCnt = cellNumber(wsMaint, r, cols5.actual);
        const note = cellText(wsMaint, r, cols5.note);
        if (compCnt !== null) {
          months[mKey].nplStaff!.complainCount = Math.max(0, Math.round(compCnt));
        }
        if (note) months[mKey].nplStaff!.complainNote = note;
      } else if (section === '5c') {
        const pKey = resolveAuditPeriodKey(gTxt) || lastPeriodKey;
        if (pKey) lastPeriodKey = pKey;
        if (!pKey || !dTxt) continue;

        const targetRaw = cellNumber(wsMaint, r, cols5.target);
        const actualRaw = cellNumber(wsMaint, r, cols5.actual);
        const targetPct =
          targetRaw !== null ? (targetRaw <= 1 ? Math.round(targetRaw * 100) : targetRaw) : 100;
        const actualPct =
          actualRaw !== null
            ? actualRaw <= 1
              ? Number((actualRaw * 100).toFixed(2))
              : actualRaw
            : null;
        const pDef = NPL_AUDIT_PERIODS.find((p) => p.key === pKey);
        const storeMonthKey = pDef ? pDef.startMonthKey : 'Jan';
        const auditItem: NplDocAuditEntry = {
          id: `npl-aud-${detectedYear}-${pKey}-${(months[storeMonthKey].nplStaff!.docAudits?.length || 0) + 1}`,
          period: pKey,
          auditName: dTxt,
          targetPct,
          actualPct,
          note: cellText(wsMaint, r, cols5.note) || undefined,
        };
        months[storeMonthKey].nplStaff!.docAudits!.push(auditItem);
      }
    }
  } else {
    warnings.push('Sheet "4. Maintaining NPL System Std." tidak ditemukan.');
  }

  // ============================================================================
  // SHEET 6: NPL Launch
  // ============================================================================
  const wsLaunch = findSheetByKeywords(wb, ['npl launch', 'launch'], [/nama\s*menu/i, /tanggal\s*launch/i]);
  const launchEntries: NplLaunchEntry[] = [];
  if (wsLaunch) {
    let launchCols = { no: 2, menuName: 3, launchDate: 4 };
    for (let r = 1; r <= wsLaunch.rowCount; r++) {
      const probe = [1, 2, 3, 4, 5, 6].map((c) => cellText(wsLaunch, r, c).toLowerCase()).join(' ');
      if (/\bno\.?\b/.test(probe) && /\b(nama\s*menu|menu|produk)\b/.test(probe)) {
        launchCols = resolveHeaderColumns(
          wsLaunch,
          r,
          [
            { key: 'no', patterns: [/^no\.?$/i], fallback: 2 },
            { key: 'menuName', patterns: [/nama\s*menu/i, /\bmenu\b/i, /\bproduk\b/i], fallback: 3 },
            { key: 'launchDate', patterns: [/tanggal/i, /launch/i, /date/i], fallback: 4 },
          ],
          { minCol: 1, maxCol: 8 }
        );
        continue;
      }
      const noTxt = cellText(wsLaunch, r, launchCols.no);
      const menuName = cellText(wsLaunch, r, launchCols.menuName);
      const launchDate = cellText(wsLaunch, r, launchCols.launchDate);
      if (!menuName) continue;
      if (noTxt.toLowerCase() === 'no' || menuName.toLowerCase() === 'nama menu') continue;
      // Skip merged title banner rows (e.g. B2:D2 "NPL LAUNCH 2026 — ...")
      if (noTxt && noTxt === menuName && menuName === launchDate) continue;
      if (!/^\d+$/.test(noTxt) && !launchDate) continue;
      launchEntries.push({
        id: `npl-launch-${detectedYear}-${launchEntries.length + 1}`,
        menuName,
        launchDate,
      });
    }
    months.Jan.nplStaff!.launchEntries = launchEntries;
  }

  // ============================================================================
  // SHEET 7: Cost Trial (Main Menu cols E..J & Additional Non Sampel cols O..T)
  // ============================================================================
  const wsCost = findSheetByKeywords(wb, ['cost trial']);
  const costTrialForms: NplCostTrialForm[] = [];

  const parseCostFormColumn = (
    ws: ExcelJS.Worksheet,
    baseCol: number,
    formType: 'main' | 'additional'
  ) => {
    let r = 1;
    while (r <= ws.rowCount) {
      const label = cellText(ws, r, baseCol).toLowerCase();
      if (label === 'nama project' || label.startsWith('nama project')) {
        const projectName = cellText(ws, r, baseCol + 1).replace(/^:\s*/, '').trim();
        let targetFinish = '';
        let pic = '';
        let scanR = r + 1;
        while (scanR <= Math.min(ws.rowCount, r + 5)) {
          const l2 = cellText(ws, scanR, baseCol).toLowerCase();
          if (l2.includes('target selesai')) {
            targetFinish = cellText(ws, scanR, baseCol + 1).replace(/^:\s*/, '').trim();
          } else if (l2 === 'pic' || l2.startsWith('pic')) {
            pic = cellText(ws, scanR, baseCol + 1).replace(/^:\s*/, '').trim();
          } else if (l2 === 'no' && cellText(ws, scanR, baseCol + 1).toLowerCase().includes('aktivitas')) {
            scanR++;
            break;
          }
          scanR++;
        }

        const rows: NplCostTrialActivityRow[] = [];
        while (scanR <= ws.rowCount) {
          const c0 = cellText(ws, scanR, baseCol).toLowerCase();
          if (c0 === 'total' || c0.startsWith('dibuat oleh') || c0.startsWith('form cost trial') || c0.startsWith('rekap cost')) {
            break;
          }
          const activity = cellText(ws, scanR, baseCol + 1);
          const dateIso = parseIsoDateCell(ws, scanR, baseCol + 2) || cellText(ws, scanR, baseCol + 2);
          const costVal = cellNumber(ws, scanR, baseCol + 3);
          const note = cellText(ws, scanR, baseCol + 4);
          const status = cellText(ws, scanR, baseCol + 5);
          if (activity || costVal !== null || note) {
            rows.push({
              id: `npl-ct-row-${costTrialForms.length + 1}-${rows.length + 1}`,
              activity,
              date: dateIso,
              cost: costVal,
              note: note || undefined,
              status: status || undefined,
            });
          }
          scanR++;
        }

        if (projectName || rows.length > 0) {
          costTrialForms.push({
            id: `npl-ct-form-${formType}-${costTrialForms.length + 1}`,
            formType,
            projectName: projectName || `Project ${costTrialForms.length + 1}`,
            targetFinish: targetFinish || undefined,
            pic: pic || undefined,
            rows,
          });
        }
        r = scanR + 1;
        continue;
      }
      r++;
    }
  };

  if (wsCost) {
    parseCostFormColumn(wsCost, 5, 'main');
    parseCostFormColumn(wsCost, 15, 'additional');
    months.Jan.nplStaff!.costTrialForms = costTrialForms;
  }

  // Summary counters
  let recommendationCount = 0;
  let kaizenCount = 0;
  let slaCount = 0;
  let sensoryTestCount = 0;
  let reportDocCount = 0;
  let auditCount = 0;

  MONTHS.forEach((m) => {
    const md = months[m];
    recommendationCount += (md.nplStaff?.recommendations || []).length;
    kaizenCount += (md.kaizenEntries || []).length;
    slaCount += (md.slaEntries || []).length;
    sensoryTestCount += (md.nplStaff?.sensoryTests || []).filter((s) => s.testName.trim()).length;
    reportDocCount += (md.nplStaff?.reportDocs || []).length;
    auditCount += (md.nplStaff?.docAudits || []).length;
  });

  const costTrialTotalRp = costTrialForms.reduce(
    (sum, form) =>
      sum +
      form.rows.reduce(
        (s, r) => s + (typeof r.cost === 'number' && Number.isFinite(r.cost) ? r.cost : 0),
        0
      ),
    0
  );

  return {
    format: 'npl-staff',
    metadata: {
      detectedPicKey,
      detectedFullName,
      detectedNik,
      detectedPosition,
      detectedYear,
      sheetNames,
    },
    projects,
    months,
    scorecardTotals,
    recommendationCount,
    kaizenCount,
    slaCount,
    sensoryTestCount,
    reportDocCount,
    auditCount,
    launchCount: launchEntries.length,
    costTrialFormCount: costTrialForms.length,
    costTrialTotalRp: Math.round(costTrialTotalRp),
    warnings,
  };
}
