import assert from 'node:assert/strict';
import test from 'node:test';
import { EmployeeSupportData, Project, YearlyBackupPayload } from '../types';
import { analyzeBackupRestoreDiff } from './backupRestoreDiff';
import { applyExcelImport, applyYearlyBackup } from '../utils';

function mkProject(overrides: Partial<Project>): Project {
  return {
    id: overrides.id || 'p-1',
    section: overrides.section || 'MTPP',
    kodeProject: overrides.kodeProject || 'MTPP26-01',
    namaProject: overrides.namaProject || 'Project 1',
    kategori: overrides.kategori || 'Medium',
    requestBy: overrides.requestBy || 'Internal',
    pic: overrides.pic || 'YUDI',
    picKeys: overrides.picKeys || ['YUDI'],
    targetPenyelesaian: overrides.targetPenyelesaian || '2026-05-01',
    year: overrides.year || '2026',
    status: overrides.status || 'On-Going',
    progress: overrides.progress ?? 50,
    delayDays: overrides.delayDays ?? 0,
    notes: overrides.notes || '',
    steps: overrides.steps || Array(14).fill(false),
    ...overrides,
  };
}

test('analyzeBackupRestoreDiff detects ID matches, duplicate codes, new items, and orphan records', () => {
  const currentProjects: Project[] = [
    mkProject({ id: 'id-1', kodeProject: 'MTPP26-01', namaProject: 'Old 1' }),
    mkProject({ id: 'id-2', kodeProject: 'MTPP26-02', namaProject: 'Duplicate Code Target' }),
    mkProject({ id: 'id-orphan', kodeProject: 'MTPP26-99', namaProject: 'Orphan Only In DB' }),
  ];

  const currentKPIs: Record<string, EmployeeSupportData> = {
    YUDI: { '2026-Jan': { docScore: 4, kaizenEntries: [], slaEntries: [] } },
    ORPHANPIC: { '2026-Jan': { docScore: 3, kaizenEntries: [], slaEntries: [] } },
  };

  const backup: YearlyBackupPayload = {
    schemaVersion: 1,
    app: 'R&D Synergy 2.0',
    year: '2026',
    exportedAt: '2026-02-01T00:00:00.000Z',
    projects: [
      mkProject({ id: 'id-1', kodeProject: 'MTPP26-01', namaProject: 'Updated 1' }),
      // Same code MTPP26-02, different ID -> duplicate code match!
      mkProject({ id: 'id-2-from-backup', kodeProject: 'MTPP26-02', namaProject: 'Updated 2' }),
      mkProject({ id: 'id-new', kodeProject: 'MTPP26-03', namaProject: 'Brand New' }),
    ],
    manualKPIs: {
      YUDI: { '2026-Jan': { docScore: 5, kaizenEntries: [], slaEntries: [] } },
    },
    summary: { projectCount: 3, kpiEmployeeCount: 1, kpiMonthEntryCount: 1 },
  };

  const diff = analyzeBackupRestoreDiff(currentProjects, currentKPIs, backup);
  assert.equal(diff.matchedByIdProjects.length, 1);
  assert.equal(diff.duplicateCodeMatches.length, 1);
  assert.equal(diff.defaultLinkMap['id-2-from-backup'], 'id-2');
  assert.equal(diff.newProjects.length, 1);
  assert.equal(diff.orphanExistingProjects.length, 1);
  assert.equal(diff.orphanExistingProjects[0].id, 'id-orphan');
  assert.equal(diff.orphanKpiDocs.length, 1);
  assert.equal(diff.orphanKpiDocs[0].docId, 'ORPHANPIC__2026');

  // Sync mode WITHOUT selecting orphans keeps orphan project & orphan KPI intact AND links duplicate code!
  const syncedKeepOrphans = applyYearlyBackup(currentProjects, currentKPIs, backup, 'sync', {
    deleteProjectIds: [],
    deleteKpiDocIds: [],
    linkToExistingMap: diff.defaultLinkMap,
  });
  assert.equal(syncedKeepOrphans.projects.length, 4);
  assert.ok(syncedKeepOrphans.projects.some((p) => p.id === 'id-orphan'));
  // Duplicate code merged onto existing id-2 (no duplicate created!)
  assert.equal(
    syncedKeepOrphans.projects.filter((p) => p.kodeProject === 'MTPP26-02').length,
    1
  );
  assert.ok(syncedKeepOrphans.projects.some((p) => p.id === 'id-2' && p.namaProject === 'Updated 2'));
  assert.ok(syncedKeepOrphans.manualKPIs.ORPHANPIC?.['2026-Jan']);

  // Sync mode WITH explicitly selected orphan IDs deletes ONLY those selected records
  const syncedDeleteSelected = applyYearlyBackup(currentProjects, currentKPIs, backup, 'sync', {
    deleteProjectIds: ['id-orphan'],
    deleteKpiDocIds: ['ORPHANPIC__2026'],
    linkToExistingMap: diff.defaultLinkMap,
  });
  assert.equal(syncedDeleteSelected.projects.length, 3);
  assert.equal(syncedDeleteSelected.projects.some((p) => p.id === 'id-orphan'), false);
  assert.equal(syncedDeleteSelected.manualKPIs.ORPHANPIC, undefined);
});

test('applyExcelImport sync mode preserves unselected orphans and only removes explicitly chosen IDs within target scope', () => {
  const current: Project[] = [
    mkProject({ id: 'm1', section: 'MTPP', year: '2026', kodeProject: 'MTPP26-01' }),
    mkProject({ id: 'm2', section: 'MTPP', year: '2026', kodeProject: 'MTPP26-02' }),
    mkProject({ id: 'm3', section: 'MTPP', year: '2026', kodeProject: 'MTPP26-03' }),
    mkProject({ id: 'other-sec', section: 'IMP', year: '2026', kodeProject: 'IMP26-01' }),
  ];

  const incoming: Project[] = [
    mkProject({ id: 'inc-1', section: 'MTPP', year: '2026', kodeProject: 'MTPP26-01', namaProject: 'Updated 01' }),
  ];

  // Try passing an out-of-scope ID ('other-sec') + valid orphan ('m2'), while leaving 'm3' unchecked
  const res = applyExcelImport(current, incoming, {
    mode: 'sync',
    section: 'MTPP',
    year: '2026',
    deleteExistingIds: ['m2', 'other-sec'],
  });

  assert.equal(res.removedIds.length, 1);
  assert.deepEqual(res.removedIds, ['m2']);
  assert.equal(res.projects.some((p) => p.id === 'm2'), false);
  assert.equal(res.projects.some((p) => p.id === 'm3'), true);
  // Out-of-scope section project MUST NEVER be deleted
  assert.equal(res.projects.some((p) => p.id === 'other-sec'), true);
});
