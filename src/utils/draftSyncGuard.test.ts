import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateUniqueProjectId,
  reconcileRemoteDraft,
  serializeDraftSnapshot,
} from './draftSyncGuard';
import { getUserPermissions } from '../auth/users';
import { UserAccount } from '../types';

test('reconcileRemoteDraft resets when switching to a different project or context', () => {
  const snapA = serializeDraftSnapshot({ id: 'p1', notes: 'A' });
  const snapB = serializeDraftSnapshot({ id: 'p2', notes: 'B' });

  const action = reconcileRemoteDraft({
    prevContextId: 'p1',
    nextContextId: 'p2',
    isDirty: true,
    baseSnapshot: snapA,
    incomingSnapshot: snapB,
  });

  assert.equal(action, 'reset');
});

test('reconcileRemoteDraft preserves dirty local edits when same entity changes remotely', () => {
  const baseSnap = serializeDraftSnapshot({ id: 'p1', notes: 'Awal', updatedAt: '2026-01-01T00:00:00Z' });
  const remoteSnap = serializeDraftSnapshot({ id: 'p1', notes: 'Edit Rekan', updatedAt: '2026-01-01T00:01:00Z' });

  const action = reconcileRemoteDraft({
    prevContextId: 'p1',
    nextContextId: 'p1',
    isDirty: true,
    baseSnapshot: baseSnap,
    incomingSnapshot: remoteSnap,
  });

  assert.equal(action, 'remote-update-pending');
});

test('reconcileRemoteDraft returns noop when auto-sync emits an identical snapshot', () => {
  const snap = serializeDraftSnapshot({ id: 'p1', notes: 'Same' });

  const dirtyAction = reconcileRemoteDraft({
    prevContextId: 'p1',
    nextContextId: 'p1',
    isDirty: true,
    baseSnapshot: snap,
    incomingSnapshot: snap,
  });
  const cleanAction = reconcileRemoteDraft({
    prevContextId: 'p1',
    nextContextId: 'p1',
    isDirty: false,
    baseSnapshot: snap,
    incomingSnapshot: snap,
  });

  assert.equal(dirtyAction, 'noop');
  assert.equal(cleanAction, 'noop');
});

test('reconcileRemoteDraft silently applies remote update when form is clean (not dirty)', () => {
  const baseSnap = serializeDraftSnapshot({ id: 'p1', notes: 'Old' });
  const remoteSnap = serializeDraftSnapshot({ id: 'p1', notes: 'Fresh' });

  const action = reconcileRemoteDraft({
    prevContextId: 'p1',
    nextContextId: 'p1',
    isDirty: false,
    baseSnapshot: baseSnap,
    incomingSnapshot: remoteSnap,
  });

  assert.equal(action, 'reset');
});

test('generateUniqueProjectId creates unique collision-proof IDs decoupled from project codes', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 50; i += 1) {
    const id = generateUniqueProjectId();
    assert.ok(id.startsWith('proj-'), `Expected proj- prefix, got ${id}`);
    assert.ok(id.length >= 16, `Expected sufficiently long unique id, got ${id}`);
    ids.add(id);
  }
  assert.equal(ids.size, 50);
});

test('getUserPermissions matches backend Excel import RBAC (disabled for PIC / Staff)', () => {
  const makeUser = (role: UserAccount['role'], section: UserAccount['section']): UserAccount => ({
    id: `u-${role}`,
    fullName: role,
    picKey: 'TEST',
    role,
    section,
    title: role,
    initials: 'TS',
  });

  assert.equal(getUserPermissions(makeUser('Manager R&D', 'All')).canImportExcel, true);
  assert.equal(getUserPermissions(makeUser('Admin R&D', 'All')).canImportExcel, true);
  assert.equal(getUserPermissions(makeUser('Section Head', 'MTPP')).canImportExcel, true);
  assert.equal(getUserPermissions(makeUser('PIC / Staff', 'MTPP')).canImportExcel, false);
});
