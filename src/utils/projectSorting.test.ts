import test from 'node:test';
import assert from 'node:assert/strict';
import { sortProjects, toggleProjectSort } from './projectSorting';
import { Project } from '../types';

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: overrides.id || 'p-1',
    kodeProject: overrides.kodeProject || 'MTPP-001',
    namaProject: overrides.namaProject || 'Project Alpha',
    section: overrides.section || 'MTPP',
    kategori: overrides.kategori || 'Medium',
    requestBy: overrides.requestBy || 'INTERNAL',
    pic: overrides.pic || 'ANANG',
    targetPenyelesaian: overrides.targetPenyelesaian ?? '2026-06-15',
    progress: overrides.progress ?? 50,
    delayDays: overrides.delayDays ?? 0,
    status: overrides.status || 'On-Going',
    steps: overrides.steps || Array(12).fill(false),
    actualDates: overrides.actualDates || {},
    notes: overrides.notes || '',
    year: overrides.year || '2026',
  };
}

test('toggleProjectSort cycles progress (desc -> asc -> null) and text columns (asc -> desc -> null)', () => {
  const p1 = toggleProjectSort(null, 'progress');
  assert.deepEqual(p1, { key: 'progress', direction: 'desc' });

  const p2 = toggleProjectSort(p1, 'progress');
  assert.deepEqual(p2, { key: 'progress', direction: 'asc' });

  const p3 = toggleProjectSort(p2, 'progress');
  assert.equal(p3, null);

  const c1 = toggleProjectSort(p1, 'kodeProject');
  assert.deepEqual(c1, { key: 'kodeProject', direction: 'asc' });

  const c2 = toggleProjectSort(c1, 'kodeProject');
  assert.deepEqual(c2, { key: 'kodeProject', direction: 'desc' });

  const c3 = toggleProjectSort(c2, 'kodeProject');
  assert.equal(c3, null);
});

test('sortProjects orders by kodeProject, progress, targetPenyelesaian (blanks last), and status severity', () => {
  const list: Project[] = [
    makeProject({
      id: '1',
      kodeProject: 'MTPP-010',
      namaProject: 'Zebra',
      pic: 'YUDI',
      targetPenyelesaian: '2026-08-01',
      progress: 100,
      status: 'Completed',
    }),
    makeProject({
      id: '2',
      kodeProject: 'MTPP-002',
      namaProject: 'Alpha',
      pic: 'ANANG',
      targetPenyelesaian: '',
      progress: 25,
      status: 'Hold/Cancel',
    }),
    makeProject({
      id: '3',
      kodeProject: 'MTPP-001',
      namaProject: 'Beta',
      pic: 'DEWI',
      targetPenyelesaian: '2026-04-10',
      progress: 40,
      status: 'Overdue',
      delayDays: 5,
    }),
  ];

  // Natural numeric sort on kodeProject
  const byCode = sortProjects(list, { key: 'kodeProject', direction: 'asc' });
  assert.deepEqual(
    byCode.map((p) => p.kodeProject),
    ['MTPP-001', 'MTPP-002', 'MTPP-010']
  );

  // Progress asc: 25 -> 40 -> 100
  const byProgressAsc = sortProjects(list, { key: 'progress', direction: 'asc' });
  assert.deepEqual(
    byProgressAsc.map((p) => p.id),
    ['2', '3', '1']
  );

  // Target date asc pushes empty target dates to bottom
  const byTargetAsc = sortProjects(list, { key: 'targetPenyelesaian', direction: 'asc' });
  assert.deepEqual(
    byTargetAsc.map((p) => p.id),
    ['3', '1', '2']
  );

  // Status asc puts Overdue first
  const byStatusAsc = sortProjects(list, { key: 'status', direction: 'asc' });
  assert.equal(byStatusAsc[0].id, '3');

  // Null sort returns original order without mutating input
  const unchanged = sortProjects(list, null);
  assert.deepEqual(
    unchanged.map((p) => p.id),
    ['1', '2', '3']
  );
});
