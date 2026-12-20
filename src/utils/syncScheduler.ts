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

export interface SyncRevisionsShape {
  revision: string;
  projectsRev: string;
  kpisRev: string;
  yearsRev: string;
  usersRev: string;
}

export type SyncMutationScope = 'projects' | 'kpis' | 'years' | 'users';

function updateScopedRevisionWatermark(
  prevScoped: string,
  nextRev: string,
  target: 'year' | 'all' | 'both'
): string {
  let prevYear = '0';
  let prevAll = '0';
  if (prevScoped && prevScoped !== '0') {
    const sepIdx = prevScoped.indexOf('|');
    if (sepIdx >= 0) {
      prevYear = prevScoped.slice(0, sepIdx) || '0';
      prevAll = prevScoped.slice(sepIdx + 1) || '0';
    } else {
      prevYear = prevScoped;
      prevAll = '0';
    }
  }
  const nextYear = target === 'year' || target === 'both' ? nextRev : prevYear;
  const nextAll = target === 'all' || target === 'both' ? nextRev : prevAll;
  return `${nextYear}|${nextAll}`;
}

/**
 * Updates the client-side sync watermark immediately after a local mutation,
 * preserving the server's exact `${yearRev}|${allRev}` format for projectsRev & kpisRev
 * so subsequent `/api/sync` polls never trigger false-positive full reloads on untouched domains.
 */
export function applyLocalMutationRevision(
  prev: SyncRevisionsShape,
  piggybackedRev: string,
  scopes: SyncMutationScope[],
  selectedYear: string,
  options: { yearScope?: 'year' | 'all' | 'both' } = {}
): SyncRevisionsShape {
  const cleanRev = piggybackedRev.trim();
  if (!cleanRev) return prev;
  const scopeSet = new Set(scopes);
  const resolvedTarget: 'year' | 'all' | 'both' =
    options.yearScope ?? (/^\d{4}$/.test(selectedYear.trim()) ? 'year' : 'all');

  return {
    revision: cleanRev,
    projectsRev: scopeSet.has('projects')
      ? updateScopedRevisionWatermark(prev.projectsRev, cleanRev, resolvedTarget)
      : prev.projectsRev,
    kpisRev: scopeSet.has('kpis')
      ? updateScopedRevisionWatermark(prev.kpisRev, cleanRev, resolvedTarget)
      : prev.kpisRev,
    yearsRev: scopeSet.has('years') ? cleanRev : prev.yearsRev,
    usersRev: scopeSet.has('users') ? cleanRev : prev.usersRev,
  };
}

/**
 * Computes all cached year keys that must be invalidated alongside a mutation so
 * switching between a specific year (e.g. "2026"), "All", and adjacent carry-over years
 * never serves stale data.
 */
export function getRelatedYearsToInvalidate(params: {
  selectedYear: string;
  mutatedYears?: Array<string | undefined | null>;
  includeAdjacent?: boolean;
}): string[] {
  const result = new Set<string>();
  const active = params.selectedYear.trim();

  if (active !== 'All') {
    result.add('All');
  }

  for (const rawYr of params.mutatedYears || []) {
    const yr = typeof rawYr === 'string' ? rawYr.trim() : '';
    if (!yr) continue;
    if (yr !== active) {
      result.add(yr);
    }
    if (params.includeAdjacent && /^\d{4}$/.test(yr)) {
      const yrNum = parseInt(yr, 10);
      const prevYr = String(yrNum - 1);
      const nextYr = String(yrNum + 1);
      if (prevYr !== active) result.add(prevYr);
      if (nextYr !== active) result.add(nextYr);
    }
  }

  return Array.from(result);
}

