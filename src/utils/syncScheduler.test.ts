import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_SYNC_INTERVAL_MS,
  FOCUS_SYNC_COOLDOWN_MS,
  IDLE_SYNC_INTERVAL_MS,
  IDLE_THRESHOLD_MS,
  applyLocalMutationRevision,
  computeNextSyncIntervalMs,
  getRelatedYearsToInvalidate,
  shouldReloadForRevision,
  shouldRunSyncCheck,
} from './syncScheduler';

test('shouldRunSyncCheck protects D1 quota by blocking hidden, offline, concurrent, and cooldown checks', () => {
  const base = {
    isAuthenticated: true,
    isVisible: true,
    isOnline: true,
    isInFlight: false,
    nowMs: 20_000,
    lastCheckedAtMs: 0,
  };

  assert.equal(shouldRunSyncCheck(base), true);
  assert.equal(shouldRunSyncCheck({ ...base, isAuthenticated: false }), false);
  assert.equal(shouldRunSyncCheck({ ...base, isVisible: false }), false);
  assert.equal(shouldRunSyncCheck({ ...base, isOnline: false }), false);
  assert.equal(shouldRunSyncCheck({ ...base, isInFlight: true }), false);

  // Within cooldown window -> skip
  assert.equal(
    shouldRunSyncCheck({ ...base, lastCheckedAtMs: 20_000 - (FOCUS_SYNC_COOLDOWN_MS - 100) }),
    false
  );
  // Past cooldown window -> allow
  assert.equal(
    shouldRunSyncCheck({ ...base, lastCheckedAtMs: 20_000 - FOCUS_SYNC_COOLDOWN_MS }),
    true
  );
  // Explicit bypass (e.g. BroadcastChannel same-browser tab notification)
  assert.equal(
    shouldRunSyncCheck({ ...base, lastCheckedAtMs: 19_999, minCooldownMs: 0 }),
    true
  );
});

test('computeNextSyncIntervalMs uses 90s while active and backs off to 5m when idle', () => {
  const t0 = 1_000_000;
  assert.equal(
    computeNextSyncIntervalMs({ nowMs: t0 + 30_000, lastActivityAtMs: t0 }),
    AUTO_SYNC_INTERVAL_MS
  );
  assert.equal(
    computeNextSyncIntervalMs({ nowMs: t0 + IDLE_THRESHOLD_MS - 1, lastActivityAtMs: t0 }),
    AUTO_SYNC_INTERVAL_MS
  );
  assert.equal(
    computeNextSyncIntervalMs({ nowMs: t0 + IDLE_THRESHOLD_MS, lastActivityAtMs: t0 }),
    IDLE_SYNC_INTERVAL_MS
  );
  assert.equal(
    computeNextSyncIntervalMs({ nowMs: t0 + IDLE_THRESHOLD_MS + 600_000, lastActivityAtMs: t0 }),
    IDLE_SYNC_INTERVAL_MS
  );
});

test('shouldReloadForRevision only triggers full reload when watermark actually changes after baseline', () => {
  assert.equal(shouldReloadForRevision(null, '2026-12-11T00:00:00.000Z_abc123'), false);
  assert.equal(shouldReloadForRevision('rev_1', ''), false);
  assert.equal(shouldReloadForRevision('rev_1', '   '), false);
  assert.equal(shouldReloadForRevision('rev_1', 'rev_1'), false);
  assert.equal(shouldReloadForRevision('rev_1', 'rev_2'), true);
});

test('Prioritas 0: applyLocalMutationRevision preserves composite year|all watermark so subsequent /api/sync matches server exactly', () => {
  const baseline = {
    revision: 'rev_0',
    projectsRev: 'rev_p26|rev_pall',
    kpisRev: 'rev_k26|rev_kall',
    yearsRev: 'rev_y0',
    usersRev: 'rev_u0',
  };

  // Single-year project edit on 2026 updates ONLY the year part of projectsRev and leaves kpisRev untouched
  const afterProjectEdit = applyLocalMutationRevision(baseline, 'rev_1', ['projects'], '2026');
  assert.equal(afterProjectEdit.revision, 'rev_1');
  assert.equal(afterProjectEdit.projectsRev, 'rev_1|rev_pall');
  assert.equal(afterProjectEdit.kpisRev, 'rev_k26|rev_kall');
  assert.equal(afterProjectEdit.yearsRev, 'rev_y0');

  // Subsequent /api/sync returning the exact same server composite string must NOT trigger a reload
  assert.equal(shouldReloadForRevision(afterProjectEdit.projectsRev, 'rev_1|rev_pall'), false);

  // Full restore with yearScope: 'both' updates both sides of projectsRev & kpisRev
  const afterRestore = applyLocalMutationRevision(
    baseline,
    'rev_2',
    ['projects', 'kpis', 'years'],
    '2026',
    { yearScope: 'both' }
  );
  assert.equal(afterRestore.projectsRev, 'rev_2|rev_2');
  assert.equal(afterRestore.kpisRev, 'rev_2|rev_2');
  assert.equal(afterRestore.yearsRev, 'rev_2');
  assert.equal(afterRestore.usersRev, 'rev_u0');
});

test('Prioritas 0: getRelatedYearsToInvalidate invalidates All, cross-year targets, and optional adjacent carry-over years', () => {
  assert.deepEqual(
    getRelatedYearsToInvalidate({ selectedYear: '2026', mutatedYears: ['2026'] }),
    ['All']
  );

  // Cross-year project move 2026 -> 2027 invalidates All & 2027 (not active 2026)
  assert.deepEqual(
    getRelatedYearsToInvalidate({ selectedYear: '2026', mutatedYears: ['2026', '2027'] }).sort(),
    ['2027', 'All']
  );

  // Excel import on 2026 with includeAdjacent invalidates All, 2025, and 2027
  assert.deepEqual(
    getRelatedYearsToInvalidate({
      selectedYear: '2026',
      mutatedYears: ['2026'],
      includeAdjacent: true,
    }).sort(),
    ['2025', '2027', 'All']
  );

  // Editing while viewing 'All' invalidates the specific mutated year without duplicating 'All'
  assert.deepEqual(
    getRelatedYearsToInvalidate({ selectedYear: 'All', mutatedYears: ['2026'] }),
    ['2026']
  );
});

