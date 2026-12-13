export const AUTO_SYNC_INTERVAL_MS = 90_000;
export const IDLE_SYNC_INTERVAL_MS = 300_000;
export const IDLE_THRESHOLD_MS = 180_000;
export const FOCUS_SYNC_COOLDOWN_MS = 10_000;
export const SYNC_BROADCAST_CHANNEL = 'rd_synergy_sync';

export interface SyncCheckGateInput {
  isAuthenticated: boolean;
  isVisible: boolean;
  isOnline: boolean;
  isInFlight: boolean;
  nowMs: number;
  lastCheckedAtMs: number;
  minCooldownMs?: number;
}

export interface AdaptiveSyncIntervalInput {
  nowMs: number;
  lastActivityAtMs: number;
}

/**
 * Pure guard deciding whether a lightweight 1-row `/api/sync` watermark check
 * should run right now. Skips hidden tabs, offline clients, concurrent requests,
 * and rapid-fire focus events inside the cooldown window to protect Cloudflare D1 quota.
 */
export function shouldRunSyncCheck(input: SyncCheckGateInput): boolean {
  if (!input.isAuthenticated) return false;
  if (!input.isVisible) return false;
  if (!input.isOnline) return false;
  if (input.isInFlight) return false;
  const cooldown = input.minCooldownMs ?? FOCUS_SYNC_COOLDOWN_MS;
  if (cooldown > 0 && input.lastCheckedAtMs > 0 && input.nowMs - input.lastCheckedAtMs < cooldown) {
    return false;
  }
  return true;
}

/**
 * Computes the next background sync poll delay based on user activity:
 * - Active session (interaction within last 3 min): 90s
 * - Idle session (no interaction for >= 3 min): 5 min
 * Cuts Cloudflare Workers & D1 idle polling requests by ~65-85%.
 */
export function computeNextSyncIntervalMs(input: AdaptiveSyncIntervalInput): number {
  const idleMs = Math.max(0, input.nowMs - input.lastActivityAtMs);
  return idleMs >= IDLE_THRESHOLD_MS ? IDLE_SYNC_INTERVAL_MS : AUTO_SYNC_INTERVAL_MS;
}

/**
 * Returns true only when we already have an established baseline revision
 * and the server reports a strictly different non-empty revision watermark.
 */
export function shouldReloadForRevision(
  lastKnownRevision: string | null,
  incomingRevision: string
): boolean {
  const cleanIncoming = incomingRevision.trim();
  if (!cleanIncoming) return false;
  if (lastKnownRevision === null) return false;
  return cleanIncoming !== lastKnownRevision;
}
