export const AUTO_SYNC_INTERVAL_MS = 45_000;
export const FOCUS_SYNC_COOLDOWN_MS = 4_000;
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
