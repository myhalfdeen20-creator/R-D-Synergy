import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { EmployeeSupportData, Project, SLA_STEPS } from '../types';
import { USER_ACCOUNTS, getAccessibleSections } from '../auth/users';
import { extractPICs } from '../utils';
import {
  MAX_CONCISE_WATCHLIST_ITEMS,
  MAX_PIC_PROJECT_ROWS_PER_SLIDE,
  MAX_TEAM_ROWS_PER_SLIDE,
  MAX_WATCHLIST_ROWS_PER_SLIDE,
  buildDashboardPptReportData,
  buildKpiGapAnatomy,
  buildSlaFourPhaseSummary,
  getAllowedHierarchyLevels,
  getAvailableSlideSections,
  paginateRows,
} from './dashboardPptData';
import {
  PPTX_MIME_TYPE,
  generateDashboardPptArrayBuffer,
  generateDashboardPptBlob,
} from './dashboardPptExport';

function makeProject(overrides: Partial<Project>): Project {
  const steps = new Array(SLA_STEPS.length).fill(false);
  return {
    id: overrides.id || 'p-1',
    kodeProject: overrides.kodeProject || 'MTP-001',
    namaProject: overrides.namaProject || 'Pengembangan Kemasan Baru',
    section: overrides.section || 'MTPP',
    kategori: overrides.kategori || 'Medium',
    requestBy: overrides.requestBy || 'MARKETING',
    pic: overrides.pic || 'YUDI',
    targetPenyelesaian: overrides.targetPenyelesaian || '2026-06-30',
    progress: overrides.progress ?? 50,
    status: overrides.status || 'On-Going',
    delayDays: overrides.delayDays ?? 0,
    notes: overrides.notes || 'Trial mesin tahap 1',
    steps: overrides.steps || steps,
    sheetGroup: overrides.sheetGroup || 'MAIN',
    ...overrides,
  };
}

const SAMPLE_PROJECTS: Project[] = [
  makeProject({
    id: 'p1',
    kodeProject: 'MTP-26-01',
    namaProject: 'Optimasi Mesin Filling Line 2',
    section: 'MTPP',
    kategori: 'Heavy',
    pic: 'YUDI',
    targetPenyelesaian: '2026-03-10',
    status: 'Overdue',
    delayDays: 12,
    progress: 64,
    steps: SLA_STEPS.map((_, i) => i < 9),
  }),
  makeProject({
    id: 'p2',
    kodeProject: 'MTP-26-02',
    namaProject: 'Alternatif Karton Box 5 Ply',
    section: 'MTPP',
    kategori: 'Easy',
    pic: 'YUDI',
    targetPenyelesaian: '2026-02-20',
    status: 'Completed',
    delayDays: 0,
    progress: 100,
    steps: SLA_STEPS.map(() => true),
    benefitResult: 'Sangat Baik',
    sensoricResult: 'Pass',
  }),
  makeProject({
    id: 'p3',
    kodeProject: 'MTP-26-03',
    namaProject: 'Validasi Moulding Cup 200ml',
    section: 'MTPP',
    kategori: 'Medium',
    pic: 'NAUFAL',
    targetPenyelesaian: '2026-04-20',
    status: 'On-Going',
    progress: 40,
    steps: SLA_STEPS.map((_, i) => i < 5),
    sheetGroup: 'ADDITIONAL',
  }),
  makeProject({
    id: 'p4',
    kodeProject: 'NPL-26-01',
    namaProject: 'Formulasi Minuman Botanikal Baru',
    section: 'NPL',
    kategori: 'Heavy',
    pic: 'JAFAR',
    targetPenyelesaian: '2026-03-01',
    status: 'Overdue',
    delayDays: 8,
    progress: 50,
    steps: SLA_STEPS.map((_, i) => i < 7),
    requestBy: 'BUSINESS DEV',
  }),
  makeProject({
    id: 'p5',
    kodeProject: 'IMP-26-01',
    namaProject: 'Efisiensi Energi Chiller',
    section: 'IMP',
    kategori: 'Medium',
    pic: 'AIDA',
    targetPenyelesaian: '2026-02-15',
    status: 'Completed',
    progress: 100,
    steps: SLA_STEPS.map(() => true),
    benefitResult: 'Baik',
    sensoricResult: 'Pass',
  }),
];

const SAMPLE_MANUAL_KPIS: Record<string, EmployeeSupportData> = {
  YUDI: {
    '2026-Feb': {
      kaizenEntries: [{ id: 'k1', desc: 'Standarisasi ceklist mesin', impact: 'Hemat 30 mnt' }],
      slaEntries: [{ id: 's1', desc: 'LHP tepat waktu' }],
      docScore: 95,
      behavior: { resp: 90, pos: 90, exc: 85, compas: 90, team: 90 },
    },
  },
};

const REF_DATE = new Date('2026-04-10T00:00:00Z');

test('allowed hierarchy levels strictly follow organizational role', () => {
  assert.deepEqual(getAllowedHierarchyLevels('Manager R&D'), ['BOD', 'SECTION', 'PIC']);
  assert.deepEqual(getAllowedHierarchyLevels('Admin R&D'), ['BOD', 'SECTION', 'PIC']);
  assert.deepEqual(getAllowedHierarchyLevels('Section Head'), ['SECTION', 'PIC']);
  assert.deepEqual(getAllowedHierarchyLevels('PIC / Staff'), ['PIC']);
});

test('PIC user is strictly isolated to own projects even if requesting BOD or another PIC', () => {
  const yudi = USER_ACCOUNTS.find((u) => u.picKey === 'YUDI')!;
  const report = buildDashboardPptReportData({
    currentUser: yudi,
    accessibleSections: getAccessibleSections(yudi),
    projects: SAMPLE_PROJECTS,
    manualKPIs: SAMPLE_MANUAL_KPIS,
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'BOD', // Attempted escalation
    targetSection: 'All',
    targetPic: 'JAFAR', // Attempted cross-PIC access
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    referenceDate: REF_DATE,
  });

  assert.equal(report.hierarchyLevel, 'PIC');
  assert.equal(report.sectionScope, 'MTPP');
  assert.equal(report.targetPicKey, 'YUDI');
  assert.equal(report.stats.totalProjects, 2);
  assert.ok(report.filteredProjects.every((p) => p.pic === 'YUDI' && p.section === 'MTPP'));
  assert.equal(report.sectionScorecard.length, 0);
  assert.equal(report.teamWorkload.length, 0);
  assert.equal(report.picProjectRows.length, 2);
  assert.match(report.fileName, /^Laporan_Dashboard_PIC_YUDI_2026_YTD\.pptx$/);
});

test('Section Head is strictly isolated to own section even if requesting BOD or another section', () => {
  const melia = USER_ACCOUNTS.find((u) => u.picKey === 'MELIA')!;
  const report = buildDashboardPptReportData({
    currentUser: melia,
    accessibleSections: getAccessibleSections(melia),
    projects: SAMPLE_PROJECTS,
    manualKPIs: SAMPLE_MANUAL_KPIS,
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'BOD', // Attempted escalation
    targetSection: 'NPL', // Attempted cross-section access
    targetPic: 'All',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    referenceDate: REF_DATE,
  });

  assert.equal(report.hierarchyLevel, 'SECTION');
  assert.equal(report.sectionScope, 'MTPP');
  assert.equal(report.stats.totalProjects, 3);
  assert.ok(report.filteredProjects.every((p) => p.section === 'MTPP'));
  assert.equal(report.teamWorkload.length, 2); // YUDI and NAUFAL
  assert.equal(report.sectionScorecard.length, 0);
  assert.match(report.fileName, /^Laporan_Dashboard_Section_MTPP_2026_YTD\.pptx$/);
});

test('Manager R&D BOD deck aggregates all sections with full section scorecard', () => {
  const dyah = USER_ACCOUNTS.find((u) => u.role === 'Manager R&D')!;
  const report = buildDashboardPptReportData({
    currentUser: dyah,
    accessibleSections: getAccessibleSections(dyah),
    projects: SAMPLE_PROJECTS,
    manualKPIs: SAMPLE_MANUAL_KPIS,
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'BOD',
    targetSection: 'All',
    targetPic: 'All',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    referenceDate: REF_DATE,
  });

  assert.equal(report.hierarchyLevel, 'BOD');
  assert.equal(report.sectionScope, 'All');
  assert.equal(report.stats.totalProjects, 5);
  assert.equal(report.sectionScorecard.length, 6);
  assert.equal(report.includedSections.sectionScorecard, true);
  assert.match(report.fileName, /^Laporan_Dashboard_RD_BOD_2026_YTD\.pptx$/);
});

test('pagination splits large watchlist and PIC tables cleanly without dropping rows', () => {
  const manyProjects = Array.from({ length: 19 }, (_, idx) =>
    makeProject({
      id: `bulk-${idx + 1}`,
      kodeProject: `MTP-BULK-${idx + 1}`,
      namaProject: `Project Bulk ${idx + 1}`,
      section: 'MTPP',
      pic: 'YUDI',
      targetPenyelesaian: '2026-03-01',
      status: 'Overdue',
      delayDays: idx + 1,
    })
  );

  const yudi = USER_ACCOUNTS.find((u) => u.picKey === 'YUDI')!;
  const report = buildDashboardPptReportData({
    currentUser: yudi,
    accessibleSections: getAccessibleSections(yudi),
    projects: manyProjects,
    manualKPIs: {},
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'PIC',
    targetSection: 'MTPP',
    targetPic: 'YUDI',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    referenceDate: REF_DATE,
  });

  assert.equal(report.picProjectPages.length, Math.ceil(19 / MAX_PIC_PROJECT_ROWS_PER_SLIDE));
  assert.equal(report.watchlistPages.length, Math.ceil(19 / MAX_WATCHLIST_ROWS_PER_SLIDE));
  assert.equal(
    report.picProjectPages.reduce((sum, page) => sum + page.length, 0),
    19
  );
  assert.deepEqual(paginateRows([], 5), []);
});

test('generates valid editable OpenXML .pptx archives for BOD, SECTION, PIC, and empty state', async () => {
  const dyah = USER_ACCOUNTS.find((u) => u.role === 'Manager R&D')!;
  const melia = USER_ACCOUNTS.find((u) => u.picKey === 'MELIA')!;
  const yudi = USER_ACCOUNTS.find((u) => u.picKey === 'YUDI')!;

  const scenarios = [
    buildDashboardPptReportData({
      currentUser: dyah,
      accessibleSections: getAccessibleSections(dyah),
      projects: SAMPLE_PROJECTS,
      manualKPIs: SAMPLE_MANUAL_KPIS,
      teamUsers: USER_ACCOUNTS,
      selectedYear: '2026',
      hierarchyLevel: 'BOD',
      targetSection: 'All',
      targetPic: 'All',
      periodFilter: 'FULL_YEAR',
      scopeFilter: 'ALL',
      kpiTrendMode: 'cumulative',
      referenceDate: REF_DATE,
    }),
    buildDashboardPptReportData({
      currentUser: melia,
      accessibleSections: getAccessibleSections(melia),
      projects: SAMPLE_PROJECTS,
      manualKPIs: SAMPLE_MANUAL_KPIS,
      teamUsers: USER_ACCOUNTS,
      selectedYear: '2026',
      hierarchyLevel: 'SECTION',
      targetSection: 'MTPP',
      targetPic: 'All',
      periodFilter: 'FULL_YEAR',
      scopeFilter: 'ALL',
      kpiTrendMode: 'monthly',
      referenceDate: REF_DATE,
    }),
    buildDashboardPptReportData({
      currentUser: yudi,
      accessibleSections: getAccessibleSections(yudi),
      projects: SAMPLE_PROJECTS,
      manualKPIs: SAMPLE_MANUAL_KPIS,
      teamUsers: USER_ACCOUNTS,
      selectedYear: '2026',
      hierarchyLevel: 'PIC',
      targetSection: 'MTPP',
      targetPic: 'YUDI',
      periodFilter: 'FULL_YEAR',
      scopeFilter: 'ALL',
      kpiTrendMode: 'cumulative',
      referenceDate: REF_DATE,
    }),
    // Empty project dataset should still produce a valid PPTX without crashing
    buildDashboardPptReportData({
      currentUser: dyah,
      accessibleSections: getAccessibleSections(dyah),
      projects: [],
      manualKPIs: {},
      teamUsers: USER_ACCOUNTS,
      selectedYear: '2026',
      hierarchyLevel: 'BOD',
      targetSection: 'All',
      targetPic: 'All',
      periodFilter: 'Q1',
      scopeFilter: 'MAIN',
      kpiTrendMode: 'cumulative',
      referenceDate: REF_DATE,
    }),
  ];

  const directBuffer = await generateDashboardPptArrayBuffer(scenarios[0]);
  assert.ok(directBuffer.byteLength > 20_000);

  for (const report of scenarios) {
    const blob = await generateDashboardPptBlob(report);
    assert.equal(blob.type, PPTX_MIME_TYPE, `Expected PPTX MIME type for ${report.fileName}`);

    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    assert.equal(blob.size, bytes.byteLength, `Expected Blob size to match buffer for ${report.fileName}`);

    // Valid ZIP header (PK\x03\x04) used by OpenXML .pptx files
    assert.equal(bytes[0], 0x50, `Expected 'P' signature for ${report.fileName}`);
    assert.equal(bytes[1], 0x4b, `Expected 'K' signature for ${report.fileName}`);
    assert.equal(bytes[2], 0x03, `Expected 0x03 signature for ${report.fileName}`);
    assert.equal(bytes[3], 0x04, `Expected 0x04 signature for ${report.fileName}`);
    assert.ok(bytes.byteLength > 20_000, `Expected non-empty PPTX archive for ${report.fileName}`);

    // Verify OpenXML package parts exist in ZIP central directory
    const asciiView = Buffer.from(bytes).toString('latin1');
    assert.ok(
      asciiView.includes('[Content_Types].xml'),
      `Missing [Content_Types].xml in ${report.fileName}`
    );
    assert.ok(
      asciiView.includes('ppt/presentation.xml'),
      `Missing ppt/presentation.xml in ${report.fileName}`
    );
    assert.ok(
      asciiView.includes('ppt/slides/slide1.xml'),
      `Missing slide1.xml in ${report.fileName}`
    );
    assert.ok(
      asciiView.includes('ppt/notesSlides/notesSlide1.xml'),
      `Missing speaker notes in ${report.fileName}`
    );
    if (report.stats.totalProjects > 0) {
      assert.match(
        asciiView,
        /ppt\/charts\/chart\d+\.xml/,
        `Missing native editable chart in ${report.fileName}`
      );
    }
  }
});

/** Minimal ZIP reader using built-in node:zlib so tests have zero external type dependencies. */
function readZipTextEntries(buffer: ArrayBuffer): Map<string, string> {
  const bytes = Buffer.from(buffer);
  const entries = new Map<string, string>();
  // Locate End of Central Directory (PK\x05\x06)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, 'ZIP EOCD header not found');
  const cdSize = bytes.readUInt32LE(eocdOffset + 12);
  const cdOffset = bytes.readUInt32LE(eocdOffset + 16);

  let pos = cdOffset;
  const cdEnd = cdOffset + cdSize;
  while (pos < cdEnd) {
    assert.equal(bytes.readUInt32LE(pos), 0x02014b50, 'Invalid ZIP central directory signature');
    const compressionMethod = bytes.readUInt16LE(pos + 10);
    const compressedSize = bytes.readUInt32LE(pos + 20);
    const nameLen = bytes.readUInt16LE(pos + 28);
    const extraLen = bytes.readUInt16LE(pos + 30);
    const commentLen = bytes.readUInt16LE(pos + 32);
    const localHeaderOffset = bytes.readUInt32LE(pos + 42);
    const name = bytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

    const localNameLen = bytes.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = bytes.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawData = bytes.subarray(dataStart, dataStart + compressedSize);

    if (name.endsWith('.xml')) {
      const content =
        compressionMethod === 0
          ? rawData.toString('utf8')
          : compressionMethod === 8
          ? inflateRawSync(rawData).toString('utf8')
          : '';
      if (content) entries.set(name, content);
    }

    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

test('extractPICs strips parenthetical notes and deduplicates PIC tokens', () => {
  assert.deepEqual(extractPICs('TIARA (SUPPORT: ALL)'), ['TIARA']);
  assert.deepEqual(extractPICs('Yudi, NAUFAL / yudi (backup)'), ['YUDI', 'NAUFAL']);
});

test('active PIC with 0 projects in period is preserved without silent substitution and has clean empty states', async () => {
  const dyah = USER_ACCOUNTS.find((u) => u.role === 'Manager R&D')!;
  const esa = USER_ACCOUNTS.find((u) => u.picKey === 'ESA')!;
  const report = buildDashboardPptReportData({
    currentUser: dyah,
    accessibleSections: getAccessibleSections(dyah),
    projects: SAMPLE_PROJECTS, // JAFAR has a project in NPL, while ESA has 0
    manualKPIs: {},
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'PIC',
    targetSection: esa.section,
    targetPic: 'ESA',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    referenceDate: REF_DATE,
  });

  assert.equal(report.targetPicKey, 'ESA');
  assert.equal(report.stats.totalProjects, 0);
  const allActionText = report.actionPlanBlocks.flatMap((b) => b.bullets).join(' ');
  assert.doesNotMatch(allActionText, /Menjaga progres 0 project/i);

  const buf = await generateDashboardPptArrayBuffer(report);
  const entries = readZipTextEntries(buf);
  const chartKeys = Array.from(entries.keys()).filter((k) => k.startsWith('ppt/charts/'));
  assert.equal(chartKeys.length, 0, 'Zero-project PIC should not plot a misleading flatline KPI chart');
});

test('BOD concise mode caps large watchlist to Top 16 while full mode includes all rows', () => {
  const dyah = USER_ACCOUNTS.find((u) => u.role === 'Manager R&D')!;
  const manyOverdue = Array.from({ length: 30 }, (_, idx) =>
    makeProject({
      id: `ov-${idx + 1}`,
      kodeProject: `MTPP26-PACKADD-${String(idx + 1).padStart(2, '0')}`,
      namaProject: `Project Kritis ${idx + 1}`,
      section: 'MTPP',
      pic: 'YUDI',
      targetPenyelesaian: '2026-03-01',
      status: 'Overdue',
      delayDays: 10 + idx,
    })
  );

  const concise = buildDashboardPptReportData({
    currentUser: dyah,
    accessibleSections: getAccessibleSections(dyah),
    projects: manyOverdue,
    manualKPIs: {},
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'BOD',
    targetSection: 'All',
    targetPic: 'All',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    referenceDate: REF_DATE,
  });

  assert.equal(concise.watchlistMode, 'concise');
  assert.equal(concise.watchlistDisplayedCount, MAX_CONCISE_WATCHLIST_ITEMS);
  assert.equal(concise.watchlistOmittedCount, 14);
  assert.equal(concise.watchlistPages.length, 2);

  const full = buildDashboardPptReportData({
    currentUser: dyah,
    accessibleSections: getAccessibleSections(dyah),
    projects: manyOverdue,
    manualKPIs: {},
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'BOD',
    targetSection: 'All',
    targetPic: 'All',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    watchlistMode: 'full',
    referenceDate: REF_DATE,
  });

  assert.equal(full.watchlistMode, 'full');
  assert.equal(full.watchlistDisplayedCount, 30);
  assert.equal(full.watchlistOmittedCount, 0);
  assert.equal(full.watchlistPages.length, Math.ceil(30 / MAX_WATCHLIST_ROWS_PER_SLIDE));
  assert.equal(MAX_TEAM_ROWS_PER_SLIDE, 10);
});

test('generated PPTX XML has HokBen branding, zero draft text, accurate overdue/100% labels, untruncated codes, and exact BOD slide order', async () => {
  const dyah = USER_ACCOUNTS.find((u) => u.role === 'Manager R&D')!;
  const edgeProjects: Project[] = [
    // Overdue via SLA delay even though revised target is 18 days in the future
    makeProject({
      id: 'edge-future-overdue',
      kodeProject: 'MTPP26-PACKADD-33',
      namaProject: 'Improvement Kompartemen Menu Basah',
      section: 'MTPP',
      pic: 'YUDI',
      targetPenyelesaian: '2026-04-28', // +18 days from REF_DATE 2026-04-10
      status: 'Overdue',
      delayDays: 153,
      progress: 78,
      steps: SLA_STEPS.map((_, i) => i < 10),
    }),
    // Overdue past target with all steps completed (100% progress, stageNumber = 0)
    makeProject({
      id: 'edge-done-steps-overdue',
      kodeProject: 'RTL-LABEXT-01-26-001',
      namaProject: 'Uji Lab Eksternal Tamago',
      section: 'RTL',
      pic: 'RIFKY',
      targetPenyelesaian: '2026-03-01', // -40 days from REF_DATE
      status: 'Overdue',
      delayDays: 40,
      progress: 100,
      steps: SLA_STEPS.map(() => true),
    }),
  ];

  const report = buildDashboardPptReportData({
    currentUser: dyah,
    accessibleSections: getAccessibleSections(dyah),
    projects: edgeProjects,
    manualKPIs: SAMPLE_MANUAL_KPIS,
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'BOD',
    targetSection: 'All',
    targetPic: 'All',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    referenceDate: REF_DATE,
  });

  const buf = await generateDashboardPptArrayBuffer(report);
  const entries = readZipTextEntries(buf);
  const slideKeys = Array.from(entries.keys())
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));

  assert.equal(slideKeys.length, report.estimatedSlideCount);

  const slideTexts = slideKeys.map((k) => {
    const xml = entries.get(k) || '';
    return Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g))
      .map((m) => m[1])
      .join(' ');
  });
  const allSlidesJoined = slideTexts.join('\n');

  // 1. Zero draft/meta wording on visible slides
  assert.doesNotMatch(allSlidesJoined, /editable|siap diedit|tambahkan catatan/i);

  // 2. HokBen corporate branding & red accent present
  assert.ok(allSlidesJoined.includes('PT EKA BOGAINTI (HOKBEN)'), 'Missing HokBen cover brand');
  assert.ok(allSlidesJoined.includes('PT Eka Bogainti (HokBen)'), 'Missing HokBen footer brand');
  assert.ok((entries.get('ppt/slides/slide1.xml') || '').includes('D9232E'), 'Missing HokBen red accent');

  // 3. Full 17-20 char HokBen codes untruncated
  assert.ok(allSlidesJoined.includes('MTPP26-PACKADD-33'), 'Expected untruncated 17-char code');
  assert.ok(allSlidesJoined.includes('RTL-LABEXT-01-26-001'), 'Expected untruncated 20-char code');

  // 4. Accurate Overdue label for future target date & accurate stage label for 100% progress
  assert.ok(allSlidesJoined.includes('Delay SLA (153h)'), 'Future-target overdue must show Delay SLA (153h)');
  assert.ok(!allSlidesJoined.includes('Terlambat (18h)'), 'Must never label +18 future days as Terlambat (18h)');
  assert.ok(allSlidesJoined.includes('Lewat Target (40h)'), 'Past-target overdue must show Lewat Target (40h)');
  assert.ok(allSlidesJoined.includes('Semua Tahap Selesai'), '100% progress watchlist row must show Semua Tahap Selesai');
  assert.ok(!allSlidesJoined.includes('Belum dimulai'), '100% progress watchlist row must not show Belum dimulai');

  // 5. BOD slide order strictly follows getAvailableSlideSections('BOD') (Watchlist before Team Workload)
  const bodKeys = getAvailableSlideSections('BOD').map((s) => s.key);
  assert.ok(bodKeys.indexOf('watchlistRisk') < bodKeys.indexOf('teamWorkload'));
  const watchlistSlideIdx = slideTexts.findIndex((t) => t.includes('WATCHLIST RISIKO'));
  const workloadSlideIdx = slideTexts.findIndex((t) => t.includes('KAPASITAS &amp; KINERJA TIM') || t.includes('KAPASITAS & KINERJA TIM'));
  assert.ok(watchlistSlideIdx > 0 && workloadSlideIdx > 0, 'Missing Watchlist or Team Workload slides');
  assert.ok(watchlistSlideIdx < workloadSlideIdx, 'Watchlist must appear before Team Workload in BOD deck');

  // 6. KPI combo line chart has showVal=1 for actual KPI and showVal=0 for Target 80.0
  const chartXmls = Array.from(entries.entries())
    .filter(([k]) => /^ppt\/charts\/chart\d+\.xml$/.test(k))
    .map(([, v]) => v);
  const kpiChart = chartXmls.find((xml) => xml.includes('Target Ideal (80.0)'));
  assert.ok(kpiChart, 'Missing KPI Trend chart XML');
  assert.ok(kpiChart.includes('<c:showVal val="1"/>'), 'KPI actual line should show data labels');
  assert.ok(kpiChart.includes('<c:showVal val="0"/>'), 'KPI target 80.0 line should hide redundant data labels');
});

test('Keynote (TEDx Style) BOD deck matches estimatedSlideCount with and without Appendix Q&A, uses _Keynote filename, and enforces clean editorial copy', async () => {
  const dyah = USER_ACCOUNTS.find((u) => u.role === 'Manager R&D')!;

  // 1. Keynote WITH Appendix Q&A (default ON)
  const keynoteWithAppendix = buildDashboardPptReportData({
    currentUser: dyah,
    accessibleSections: getAccessibleSections(dyah),
    projects: SAMPLE_PROJECTS,
    manualKPIs: SAMPLE_MANUAL_KPIS,
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'BOD',
    targetSection: 'All',
    targetPic: 'All',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    presentationStyle: 'keynote',
    includeKeynoteAppendix: true,
    referenceDate: REF_DATE,
  });

  assert.equal(keynoteWithAppendix.presentationStyle, 'keynote');
  assert.equal(keynoteWithAppendix.includeKeynoteAppendix, true);
  assert.equal(keynoteWithAppendix.keynoteStorySlideCount, 6);
  assert.ok(keynoteWithAppendix.keynoteAppendixSlideCount >= 2);
  assert.equal(
    keynoteWithAppendix.estimatedSlideCount,
    6 + keynoteWithAppendix.keynoteAppendixSlideCount
  );
  assert.ok(
    keynoteWithAppendix.fileName.endsWith('_Keynote.pptx'),
    `Expected _Keynote.pptx suffix, got ${keynoteWithAppendix.fileName}`
  );

  const bufWithApp = await generateDashboardPptArrayBuffer(keynoteWithAppendix);
  const entriesWithApp = readZipTextEntries(bufWithApp);
  const slideKeysWithApp = Array.from(entriesWithApp.keys())
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));

  assert.equal(slideKeysWithApp.length, keynoteWithAppendix.estimatedSlideCount);

  const slideTexts = slideKeysWithApp.map((k) => {
    const xml = entriesWithApp.get(k) || '';
    return Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g))
      .map((m) => m[1])
      .join(' ');
  });
  const allText = slideTexts.join('\n');

  // Verify dark/light alternating Keynote rhythm on core slides
  assert.ok((entriesWithApp.get('ppt/slides/slide1.xml') || '').includes('111318'), 'Slide 1 should use Keynote dark stage background');
  assert.ok((entriesWithApp.get('ppt/slides/slide4.xml') || '').includes('161922'), 'Slide 4 should use dark challenge contrast background');
  assert.ok((entriesWithApp.get('ppt/slides/slide6.xml') || '').includes('111318'), 'Slide 6 closing should use dark stage background');

  // Verify editorial copy, appendix chapter divider, and zero draft text
  assert.ok(allText.includes('01. SOROTAN UTAMA'), 'Missing Keynote Slide 2 kicker');
  assert.ok(allText.includes('Tiga Fokus Keputusan'), 'Missing Keynote Slide 6 decision headline');
  assert.ok(allText.includes('LAMPIRAN DATA'), 'Missing Keynote Appendix divider slide');
  assert.doesNotMatch(allText, /editable|siap diedit|tambahkan catatan|NaN|undefined/i);

  // Verify Keynote KPI combo chart XML exists with proper showVal configuration
  const chartXmls = Array.from(entriesWithApp.entries())
    .filter(([k]) => /^ppt\/charts\/chart\d+\.xml$/.test(k))
    .map(([, v]) => v);
  const kpiChart = chartXmls.find((xml) => xml.includes('Target Ideal (80.0)'));
  assert.ok(kpiChart, 'Missing Keynote KPI trajectory chart XML');
  assert.ok(kpiChart.includes('<c:showVal val="1"/>'));
  assert.ok(kpiChart.includes('<c:showVal val="0"/>'));

  // 2. Keynote WITHOUT Appendix Q&A -> strictly 6 slides
  const keynoteCoreOnly = buildDashboardPptReportData({
    currentUser: dyah,
    accessibleSections: getAccessibleSections(dyah),
    projects: SAMPLE_PROJECTS,
    manualKPIs: SAMPLE_MANUAL_KPIS,
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'BOD',
    targetSection: 'All',
    targetPic: 'All',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    presentationStyle: 'keynote',
    includeKeynoteAppendix: false,
    referenceDate: REF_DATE,
  });

  assert.equal(keynoteCoreOnly.keynoteAppendixSlideCount, 0);
  assert.equal(keynoteCoreOnly.estimatedSlideCount, 6);

  const bufCore = await generateDashboardPptArrayBuffer(keynoteCoreOnly);
  const entriesCore = readZipTextEntries(bufCore);
  const slideKeysCore = Array.from(entriesCore.keys()).filter((k) =>
    /^ppt\/slides\/slide\d+\.xml$/.test(k)
  );
  assert.equal(slideKeysCore.length, 6);
  const coreText = slideKeysCore
    .map((k) => entriesCore.get(k) || '')
    .join('\n');
  assert.ok(!coreText.includes('LAMPIRAN DATA'), 'Appendix divider must not appear when includeKeynoteAppendix is false');
});

test('Keynote (TEDx Style) generates valid slide counts across SECTION, PIC, and 0-project empty states', async () => {
  const dyah = USER_ACCOUNTS.find((u) => u.role === 'Manager R&D')!;
  const shNpl = USER_ACCOUNTS.find((u) => u.role === 'Section Head' && u.section === 'NPL')!;
  const picJafar = USER_ACCOUNTS.find((u) => u.picKey === 'JAFAR')!;

  const scenarios = [
    buildDashboardPptReportData({
      currentUser: shNpl,
      accessibleSections: getAccessibleSections(shNpl),
      projects: SAMPLE_PROJECTS,
      manualKPIs: SAMPLE_MANUAL_KPIS,
      teamUsers: USER_ACCOUNTS,
      selectedYear: '2026',
      hierarchyLevel: 'SECTION',
      targetSection: 'NPL',
      targetPic: 'All',
      periodFilter: 'FULL_YEAR',
      scopeFilter: 'ALL',
      kpiTrendMode: 'cumulative',
      presentationStyle: 'keynote',
      includeKeynoteAppendix: true,
      referenceDate: REF_DATE,
    }),
    buildDashboardPptReportData({
      currentUser: picJafar,
      accessibleSections: getAccessibleSections(picJafar),
      projects: SAMPLE_PROJECTS,
      manualKPIs: SAMPLE_MANUAL_KPIS,
      teamUsers: USER_ACCOUNTS,
      selectedYear: '2026',
      hierarchyLevel: 'PIC',
      targetSection: 'NPL',
      targetPic: 'JAFAR',
      periodFilter: 'FULL_YEAR',
      scopeFilter: 'ALL',
      kpiTrendMode: 'monthly',
      presentationStyle: 'keynote',
      includeKeynoteAppendix: true,
      referenceDate: REF_DATE,
    }),
    buildDashboardPptReportData({
      currentUser: dyah,
      accessibleSections: getAccessibleSections(dyah),
      projects: [],
      manualKPIs: {},
      teamUsers: USER_ACCOUNTS,
      selectedYear: '2026',
      hierarchyLevel: 'BOD',
      targetSection: 'All',
      targetPic: 'All',
      periodFilter: 'Q4',
      scopeFilter: 'ALL',
      kpiTrendMode: 'cumulative',
      presentationStyle: 'keynote',
      includeKeynoteAppendix: false,
      referenceDate: REF_DATE,
    }),
  ];

  for (const report of scenarios) {
    const buf = await generateDashboardPptArrayBuffer(report);
    const entries = readZipTextEntries(buf);
    const slideKeys = Array.from(entries.keys()).filter((k) =>
      /^ppt\/slides\/slide\d+\.xml$/.test(k)
    );
    assert.equal(
      slideKeys.length,
      report.estimatedSlideCount,
      `Slide mismatch for Keynote ${report.hierarchyLevel} (total=${report.stats.totalProjects})`
    );
    const chartKeys = Array.from(entries.keys()).filter((k) =>
      /^ppt\/charts\/chart\d+\.xml$/.test(k)
    );
    if (report.stats.totalProjects === 0) {
      assert.equal(chartKeys.length, 0, 'Empty Keynote deck should render clean empty states without charts');
    } else {
      assert.ok(chartKeys.length >= 2, `Expected >=2 native charts for Keynote ${report.hierarchyLevel}`);
    }
  }
});

test('Keynote & Boardroom decks meet international presentation standards (embedded HokBen PNG logo, concise Keynote word budget, >=14pt stage body text, visual bottleneck flow)', async () => {
  const dyah = USER_ACCOUNTS.find((u) => u.role === 'Manager R&D')!;

  const keynoteReport = buildDashboardPptReportData({
    currentUser: dyah,
    accessibleSections: getAccessibleSections(dyah),
    projects: SAMPLE_PROJECTS,
    manualKPIs: SAMPLE_MANUAL_KPIS,
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'BOD',
    targetSection: 'All',
    targetPic: 'All',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    presentationStyle: 'keynote',
    includeKeynoteAppendix: false,
    referenceDate: REF_DATE,
  });

  const keynoteBuf = await generateDashboardPptArrayBuffer(keynoteReport);
  const keynoteEntries = readZipTextEntries(keynoteBuf);

  // 1. Official HokBen PNG logo embedded on Cover & Closing slides
  const slide1Xml = keynoteEntries.get('ppt/slides/slide1.xml') || '';
  const slide6Xml = keynoteEntries.get('ppt/slides/slide6.xml') || '';
  assert.ok(slide1Xml.includes('<p:pic>'), 'Keynote Slide 1 Cover must embed official HokBen PNG logo');
  assert.ok(slide6Xml.includes('<p:pic>'), 'Keynote Slide 6 Closing must embed official HokBen PNG logo');

  // 2. Concise TEDx word count (<= 85 alphanumeric words on every core slide) & projector-ready typography (>= 11pt labels/body, footer 9.5pt)
  for (let i = 1; i <= 6; i++) {
    const xml = keynoteEntries.get(`ppt/slides/slide${i}.xml`) || '';
    const texts = Array.from(xml.matchAll(/<a:t>([^<]*)<\/a:t>/g))
      .map((m) => m[1])
      .filter(Boolean);
    const words = texts
      .join(' ')
      .trim()
      .split(/\s+/)
      .filter((tok) => /[A-Za-z0-9]/.test(tok)).length;
    assert.ok(
      words <= 85,
      `Keynote Slide ${i} exceeded international word budget (got ${words} words, max 85)`
    );

    const fontSizes = Array.from(xml.matchAll(/sz="(\d+)"/g)).map((m) => Number(m[1]) / 100);
    const nonFooterSizes = fontSizes.filter((sz) => sz !== 9.5);
    assert.ok(
      Math.min(...nonFooterSizes) >= 11,
      `Keynote Slide ${i} has non-footer font smaller than 11pt (min=${Math.min(...nonFooterSizes)}pt)`
    );
    assert.ok(
      fontSizes.some((sz) => sz >= 14),
      `Keynote Slide ${i} must include >=14pt projector-ready body/display text`
    );
  }

  // 3. 4-Phase SLA Infographic & KPI Gap Anatomy Infographic rendered as native shapes (not raster images)
  const slide4Xml = keynoteEntries.get('ppt/slides/slide4.xml') || '';
  assert.ok(slide4Xml.includes('T1–3') && slide4Xml.includes('T4–6') && slide4Xml.includes('T7–9') && slide4Xml.includes('T10–14'), 'Keynote Slide 4 must render all 4 SLA phases');
  assert.ok(slide4Xml.includes('→'), 'Keynote Slide 4 should render directional phase arrows');
  assert.ok(slide4Xml.includes('! HOTSPOT'), 'Keynote Slide 4 should highlight primary bottleneck phase with color-blind safe hotspot badge');
  assert.ok(!slide4Xml.includes('<p:pic>'), 'SLA infographic must use 100% native editable shapes, not static raster images');

  const slide5Xml = keynoteEntries.get('ppt/slides/slide5.xml') || '';
  assert.ok(slide5Xml.includes('POSISI VS TARGET 80'), 'Keynote Slide 5 must render KPI Target 80 gauge');
  assert.ok(slide5Xml.includes('Benefit') && slide5Xml.includes('Sensorik'), 'Keynote Slide 5 must render KPI data-readiness bars');
  assert.ok(!slide5Xml.includes('<p:pic>'), 'KPI Gap Anatomy infographic must use 100% native editable shapes');

  // 4. Boardroom Cover also embeds official HokBen PNG logo and includes both infographics natively
  const boardroomReport = buildDashboardPptReportData({
    currentUser: dyah,
    accessibleSections: getAccessibleSections(dyah),
    projects: SAMPLE_PROJECTS,
    manualKPIs: SAMPLE_MANUAL_KPIS,
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'BOD',
    targetSection: 'All',
    targetPic: 'All',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    presentationStyle: 'boardroom',
    referenceDate: REF_DATE,
  });
  const boardroomBuf = await generateDashboardPptArrayBuffer(boardroomReport);
  const boardroomEntries = readZipTextEntries(boardroomBuf);
  assert.ok(
    (boardroomEntries.get('ppt/slides/slide1.xml') || '').includes('<p:pic>'),
    'Boardroom Detail Cover must embed official HokBen PNG logo'
  );
  const allBoardroomXml = Array.from(boardroomEntries.entries())
    .filter(([k]) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .map(([, v]) => v)
    .join('\n');
  assert.ok(allBoardroomXml.includes('Anatomi Gap vs Target 80.0'), 'Boardroom KPI slide must include KPI Gap Anatomy infographic');
  assert.ok(allBoardroomXml.includes('Peta Alur 4 Fase SLA'), 'Boardroom Bottleneck slide must include 4-Phase SLA infographic');
});

test('buildSlaFourPhaseSummary and buildKpiGapAnatomy compute exact hotspot & readiness metrics cleanly across active and empty states', () => {
  const dyah = USER_ACCOUNTS.find((u) => u.role === 'Manager R&D')!;

  const activeReport = buildDashboardPptReportData({
    currentUser: dyah,
    accessibleSections: getAccessibleSections(dyah),
    projects: SAMPLE_PROJECTS,
    manualKPIs: SAMPLE_MANUAL_KPIS,
    teamUsers: USER_ACCOUNTS,
    selectedYear: '2026',
    hierarchyLevel: 'BOD',
    targetSection: 'All',
    targetPic: 'All',
    periodFilter: 'FULL_YEAR',
    scopeFilter: 'ALL',
    kpiTrendMode: 'cumulative',
    referenceDate: REF_DATE,
  });

  // SLA 4 phases sum to all 14 stages and pick exactly 1 hotspot when active queues exist
  assert.equal(activeReport.slaFourPhases.length, 4);
  const hotspots = activeReport.slaFourPhases.filter((p) => p.isHotspot);
  assert.equal(hotspots.length, 1);
  assert.ok(hotspots[0].activeQueueCount > 0 || hotspots[0].avgDelayWorkingDays > 0);

  // KPI Gap Anatomy preserves exact score + target 80 + 3 readiness bars
  assert.equal(activeReport.kpiGapAnatomy.targetScore, 80);
  assert.equal(activeReport.kpiGapAnatomy.readinessBars.length, 3);
  assert.equal(
    Number((activeReport.kpiGapAnatomy.recordedScore + activeReport.kpiGapAnatomy.gapToTarget).toFixed(1)),
    activeReport.kpiGapAnatomy.isOnTarget ? activeReport.kpiGapAnatomy.recordedScore : 80
  );

  // Empty state: 0 hotspots & empty readiness
  const emptyPhases = buildSlaFourPhaseSummary([]);
  assert.equal(emptyPhases.length, 4);
  assert.equal(emptyPhases.filter((p) => p.isHotspot).length, 0);

  const emptyAnatomy = buildKpiGapAnatomy(
    0,
    {
      missingBenefitCount: 0,
      missingSensoricCount: 0,
      missingQualitativeProjects: [],
      missingSupportEmployees: [],
      referenceMonthName: 'Jan',
      weakestComponents: [],
    },
    {
      totalProjects: 0,
      completedProjects: 0,
    },
    0
  );
  assert.equal(emptyAnatomy.readinessStatus, 'empty');
  assert.equal(emptyAnatomy.gapToTarget, 80);
});



