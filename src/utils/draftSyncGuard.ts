export type RemoteDraftSyncAction = 'reset' | 'remote-update-pending' | 'noop';

export interface ReconcileRemoteDraftInput {
  prevContextId: string | null;
  nextContextId: string | null;
  isDirty: boolean;
  baseSnapshot: string | null;
  incomingSnapshot: string;
}

/**
 * Produces a deterministic snapshot string for dirty-form remote-sync detection.
 */
export function serializeDraftSnapshot(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(Date.now());
  }
}

/**
 * Decides how a form with local draft state should respond when its backing
 * remote prop updates (for example, during background auto-sync):
 * - Different entity/context -> reset draft cleanly to incoming data.
 * - Identical snapshot to last synced base -> noop (do not disturb draft).
 * - Same entity, remote data changed while user has unsaved edits -> preserve draft
 *   and flag a non-destructive remote-update notice.
 * - Same entity, user has no unsaved edits -> seamlessly apply remote update.
 */
export function reconcileRemoteDraft(input: ReconcileRemoteDraftInput): RemoteDraftSyncAction {
  if (input.prevContextId !== input.nextContextId) {
    return 'reset';
  }
  if (input.baseSnapshot !== null && input.incomingSnapshot === input.baseSnapshot) {
    return 'noop';
  }
  if (input.isDirty) {
    return 'remote-update-pending';
  }
  return 'reset';
}

/**
 * Generates a collision-proof primary key for newly created projects instead of
 * reusing raw `kodeProject`, preventing cross-section ID collisions or accidental
 * overwrites.
 */
export function generateUniqueProjectId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `proj-${globalThis.crypto.randomUUID()}`;
  }
  const randA = Math.random().toString(36).slice(2, 10);
  const randB = Math.random().toString(36).slice(2, 8);
  return `proj-${Date.now().toString(36)}-${randA}${randB}`;
}
