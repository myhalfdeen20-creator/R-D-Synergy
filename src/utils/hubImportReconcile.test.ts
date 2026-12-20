import test from 'node:test';
import assert from 'node:assert/strict';
import { Project, SLA_STEPS } from '../types';
import {
  previewHubReplaceImpact,
  reconcileHubExcelImport,
} from './hubImportReconcile';
import { applyExcelImport } from '../utils';
import { parseFlexibleDate, resolveSafeYearTypoFix } from '../excelImport';
import { getUserPermissions, USER_ACCOUNTS } from '../auth/users';

function makeProj(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p-default',
    kodeProject: 'MTPP26-01',
    namaProject: 'Default Project',
    section: 'MTPP',
    kategori: 'Medium',
    requestBy: 'Internal',
    pic: 'YUDI',
    picKeys: ['YUDI'],
    year: '2026',
    targetPenyelesaian: '2026-06-20',
    progress: 50,
    status: 'On-Going',
    delayDays: 0,
    notes: '',
    steps: Array(SLA_STEPS.length).fill(false),
    ...overrides,
  };
}

test('reconcileHubExcelImport classifies exact-code, absorb-ipp-ghost, AUTO/fuzzy duplicates, in-file duplicates, and new projects', () => {
  const existingHub: Project[] = [
    makeProj({
      id: 'hub-exact',
      kodeProject: 'MTPP26-01',
      namaProject: 'Trial Blender Heavy Duty',
      pic: 'YUDI',
      picKeys: ['YUDI'],
    }),
    makeProj({
      id: 'hub-panci',
      kodeProject: 'MTPP26-MTADD-64',
      namaProject: 'Alternatif Panci 26 cm',
      pic: 'YUDI',
      picKeys: ['YUDI'],
    }),
    makeProj({
      id: 'hub-nampan',
      kodeProject: 'MTPP26-ADD047',
      namaProject: 'Nampan HokBen Baru',
      pic: 'NAUFAL',
      picKeys: ['NAUFAL'],
    }),
    makeProj({
      id: 'ipp-2026-yudi-05',
      kodeProject: 'MTPP-2026-IPP-YUDI-05',
      namaProject: 'Trial Rice Cooker Commercial',
      pic: 'YUDI',
      picKeys: ['YUDI'],
      status: 'Completed',
      progress: 100,
    }),
  ];

  const incomingExcel: Project[] = [
    // 1. Exact kodeProject match
    makeProj({
      id: 'inc-1',
      kodeProject: 'MTPP26-01',
      namaProject: 'Trial Blender Heavy Duty',
      pic: 'YUDI',
    }),
    // 2. Different code + R&D abbreviation & unit spacing variant -> auto-link to hub-panci
    makeProj({
      id: 'inc-2',
      kodeProject: 'MTPP26-MTADD-68',
      namaProject: 'Alt Panci 26cm',
      pic: 'YUDI',
    }),
    // 3. -AUTO- code matching existing official Hub title -> auto-link to hub-nampan
    makeProj({
      id: 'inc-3',
      kodeProject: 'MTPP26-AUTO-01',
      namaProject: 'Nampan HokBen Baru',
      pic: 'NAUFAL',
    }),
    // 4. Official code matching legacy synthetic ipp-* ghost -> absorb-ipp-ghost
    makeProj({
      id: 'inc-4',
      kodeProject: 'MTPP26-099',
      namaProject: 'Trial Rice Cooker Commercial',
      pic: 'YUDI',
    }),
    // 5. Truly new project
    makeProj({
      id: 'inc-5',
      kodeProject: 'MTPP26-100',
      namaProject: 'Pengadaan Mesin Vacuum Sealer Otomatis',
      pic: 'YUDI',
    }),
    // 6. In-file duplicate of inc-5 with different code
    makeProj({
      id: 'inc-6',
      kodeProject: 'MTPP26-AUTO-02',
      namaProject: 'Pengadaan Mesin Vacuum Sealer Otomatis',
      pic: 'YUDI',
    }),
  ];

  const report = reconcileHubExcelImport(existingHub, incomingExcel, {
    section: 'MTPP',
    year: '2026',
  });

  assert.equal(report.exactCodeCount, 1);
  assert.equal(report.absorbGhostCount, 1);
  assert.equal(report.potentialDuplicateCount, 2);
  assert.equal(report.autoLinkedDuplicateCount, 2);
  assert.equal(report.newProjectCount, 2);
  assert.equal(report.inFileDuplicateCount, 1);
  assert.equal(report.hasDuplicateRisks, true);

  assert.equal(report.byIncomingId['inc-1'].kind, 'exact-code');
  assert.equal(report.byIncomingId['inc-2'].kind, 'potential-duplicate');
  assert.equal(report.byIncomingId['inc-2'].suggestedLinkHubId, 'hub-panci');
  assert.equal(report.byIncomingId['inc-3'].kind, 'potential-duplicate');
  assert.equal(report.byIncomingId['inc-3'].isAutoCode, true);
  assert.equal(report.byIncomingId['inc-3'].suggestedLinkHubId, 'hub-nampan');
  assert.equal(report.byIncomingId['inc-4'].kind, 'absorb-ipp-ghost');
  assert.equal(report.byIncomingId['inc-4'].matchedHubProject?.id, 'ipp-2026-yudi-05');
  assert.equal(report.byIncomingId['inc-5'].kind, 'new-project');
  assert.equal(report.byIncomingId['inc-6'].inFileDuplicateOfCode, 'MTPP26-100');
});

test('cross-year carry-over projects update in-place without duplicating, Replace impact previews deletions accurately, and year typo fixing stays S1-relative', () => {
  // 1. Safe S1-relative year typo fix & cross-year yearless dates
  assert.equal(resolveSafeYearTypoFix('2025-04-15', '2026-03-01'), '2026-04-15');
  assert.equal(resolveSafeYearTypoFix('2026-04-15', '2027-02-01'), '2027-04-15');
  // Must NOT jump a same-year carry-over date in mid-year into next year
  assert.equal(resolveSafeYearTypoFix('2026-05-20', '2026-06-01'), null);
  // Q4 S1 rolling into Q1 next year
  assert.equal(resolveSafeYearTypoFix('2026-02-15', '2026-11-10'), '2027-02-15');
  // Legitimate next-year date untouched
  assert.equal(resolveSafeYearTypoFix('2027-02-15', '2026-11-10'), null);
  // Yearless date after late-year S1 rolls cleanly into next year
  assert.equal(parseFlexibleDate('15-Jan', '2026', '2026-11-10'), '2027-01-15');

  // 2. Cross-year extended project (MTPP26-015 moves from 2026-12-20 -> 2027-01-20)
  const existingHub: Project[] = [
    makeProj({
      id: 'hub-carry-15',
      kodeProject: 'MTPP26-015',
      namaProject: 'Trial Oven Conveyor Baru',
      year: '2026',
      targetPenyelesaian: '2026-12-20',
      benefitResult: 'Accepted',
    }),
    makeProj({
      id: 'hub-old-deleted',
      kodeProject: 'MTPP26-088',
      namaProject: 'Proyek Lama Yang Tidak Di Excel',
      year: '2026',
      targetPenyelesaian: '2026-09-10',
      sensoricResult: 'Accepted',
    }),
  ];

  const incomingExtended: Project[] = [
    makeProj({
      id: 'proj-fresh-uuid-1',
      kodeProject: 'MTPP26-015',
      namaProject: 'Trial Oven Conveyor Baru',
      year: '2027',
      targetPenyelesaian: '2027-01-20',
      progress: 80,
    }),
    makeProj({
      id: 'proj-fresh-uuid-2',
      kodeProject: 'MTPP26-101',
      namaProject: 'Mesin Pengemas Baru',
      year: '2026',
      targetPenyelesaian: '2026-10-15',
    }),
  ];

  const rec = reconcileHubExcelImport(existingHub, incomingExtended, {
    section: 'MTPP',
    year: '2026',
  });
  assert.equal(rec.exactCodeCount, 1);
  assert.equal(rec.crossYearShiftCount, 1);
  assert.equal(rec.byIncomingId['proj-fresh-uuid-1'].isCrossYearShift, true);

  const merged = applyExcelImport(existingHub, incomingExtended, {
    mode: 'merge',
    section: 'MTPP',
    year: '2026',
  });
  assert.equal(merged.updated, 1);
  assert.equal(merged.added, 1);
  assert.equal(merged.projects.length, 3);
  const updatedCarry = merged.projects.find((p) => p.kodeProject === 'MTPP26-015')!;
  assert.equal(updatedCarry.id, 'hub-carry-15');
  assert.equal(updatedCarry.targetPenyelesaian, '2027-01-20');
  assert.equal(updatedCarry.benefitResult, 'Accepted');

  // 3. Replace impact preview accurately identifies MTPP26-088 as deleted
  const impact = previewHubReplaceImpact(existingHub, incomingExtended, {
    section: 'MTPP',
    year: '2026',
  });
  assert.equal(impact.willUpdateCount, 1);
  assert.equal(impact.willAddCount, 1);
  assert.equal(impact.willDeleteProjects.length, 1);
  assert.equal(impact.willDeleteProjects[0].kodeProject, 'MTPP26-088');
  assert.equal(impact.crossYearIncomingCount, 1);

  // 4. RBAC: Reset/Replace mode restricted to Manager R&D and Admin R&D
  const manager = USER_ACCOUNTS.find((u) => u.role === 'Manager R&D')!;
  const admin = USER_ACCOUNTS.find((u) => u.role === 'Admin R&D')!;
  const sectionHead = USER_ACCOUNTS.find((u) => u.role === 'Section Head')!;
  const staff = USER_ACCOUNTS.find((u) => u.role === 'PIC / Staff')!;
  assert.equal(getUserPermissions(manager).canReplaceExcelImport, true);
  assert.equal(getUserPermissions(admin).canReplaceExcelImport, true);
  assert.equal(getUserPermissions(sectionHead).canReplaceExcelImport, false);
  assert.equal(getUserPermissions(staff).canReplaceExcelImport, false);
});
