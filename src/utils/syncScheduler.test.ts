import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOCUS_SYNC_COOLDOWN_MS,
  shouldReloadForRevision,
  shouldRunSyncCheck,
} from './syncScheduler';

test('shouldRunSyncCheck protects D1 quota by blocking hidden, offline, concurrent, and cooldown checks', () => {
  const base = {
    isAuthenticated: true,
    isVisible: true,
    isOnline: true,
    isInFlight: false,
    nowMs: 10_000,
    lastCheckedAtMs: 0,
  };

  assert.equal(shouldRunSyncCheck(base), true);
  assert.equal(shouldRunSyncCheck({ ...base, isAuthenticated: false }), false);
  assert.equal(shouldRunSyncCheck({ ...base, isVisible: false }), false);
  assert.equal(shouldRunSyncCheck({ ...base, isOnline: false }), false);
  assert.equal(shouldRunSyncCheck({ ...base, isInFlight: true }), false);

  // Within cooldown window -> skip
  assert.equal(
    shouldRunSyncCheck({ ...base, lastCheckedAtMs: 10_000 - (FOCUS_SYNC_COOLDOWN_MS - 100) }),
    false
  );
  // Past cooldown window -> allow
  assert.equal(
    shouldRunSyncCheck({ ...base, lastCheckedAtMs: 10_000 - FOCUS_SYNC_COOLDOWN_MS }),
    true
  );
  // Explicit bypass (e.g. BroadcastChannel same-browser tab notification)
  assert.equal(
    shouldRunSyncCheck({ ...base, lastCheckedAtMs: 9_999, minCooldownMs: 0 }),
    true
  );
});

test('shouldReloadForRevision only triggers full reload when watermark actually changes after baseline', () => {
  assert.equal(shouldReloadForRevision(null, '2026-12-11T00:00:00.000Z_abc123'), false);
  assert.equal(shouldReloadForRevision('rev_1', ''), false);
  assert.equal(shouldReloadForRevision('rev_1', '   '), false);
  assert.equal(shouldReloadForRevision('rev_1', 'rev_1'), false);
  assert.equal(shouldReloadForRevision('rev_1', 'rev_2'), true);
});
