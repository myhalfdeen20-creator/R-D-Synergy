import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_SYNC_INTERVAL_MS,
  FOCUS_SYNC_COOLDOWN_MS,
  IDLE_SYNC_INTERVAL_MS,
  IDLE_THRESHOLD_MS,
  computeNextSyncIntervalMs,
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
