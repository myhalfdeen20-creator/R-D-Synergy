import test from 'node:test';
import assert from 'node:assert/strict';
import { EmployeeSupportData, Project, SLA_STEPS } from '../types';
import { USER_ACCOUNTS, getAccessibleSections } from '../auth/users';
import {
  MAX_PIC_PROJECT_ROWS_PER_SLIDE,
  MAX_WATCHLIST_ROWS_PER_SLIDE,
  buildDashboardPptReportData,
  getAllowedHierarchyLevels,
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
