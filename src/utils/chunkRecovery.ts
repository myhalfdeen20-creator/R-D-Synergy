const RELOAD_GUARD_KEY = 'rnd_synergy_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;
const LEGACY_POISONED_CACHES = ['ondemand-export-chunks'];

export const STALE_CHUNK_USER_MESSAGE =
  'Versi aplikasi terbaru sudah tersedia. Muat ulang halaman (Ctrl+Shift+R) lalu coba lagi.';

/**
 * Detects browser dynamic-import / stale Vite chunk load errors across Chromium,
 * Firefox, and Safari (e.g. after a Cloudflare Workers deploy replaces hashed asset files).
 */
export function isDynamicImportError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
      ? error
      : typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : '';

  return (
    /failed to fetch dynamically imported module/i.test(msg) ||
    /importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /chunkloaderror/i.test(msg) ||
    /loading chunk [\w-]+ failed/i.test(msg) ||
    /unable to preload css/i.test(msg) ||
    /expected a javascript(?:-or-wasm)? module script/i.test(msg)
  );
}

/**
 * Deletes legacy runtime asset caches that could hold stale HTML fallback responses
 * for hashed `.js` chunks after a deploy.
 */
export async function purgeStaleAssetCaches(clearAllWorkbox = false): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const keys = await window.caches.keys();
    await Promise.all(
      keys.map((key) => {
        const shouldDelete =
          LEGACY_POISONED_CACHES.includes(key) ||
          (clearAllWorkbox && /workbox|precache|ondemand/i.test(key));
        return shouldDelete ? window.caches.delete(key) : Promise.resolve(false);
      })
    );
  } catch {
    // Ignore storage quota / sandbox restrictions
  }
}

/**
 * Attempts a single guarded reload to fetch fresh HTML + chunk hashes when a stale
 * dynamic import fails. Returns `true` if a reload was initiated, or `false` if not a
 * chunk error or if a reload was already attempted within the cooldown window.
 */
export async function recoverFromStaleChunk(error: unknown): Promise<boolean> {
  if (!isDynamicImportError(error) || typeof window === 'undefined') {
    return false;
  }

  try {
    const lastReload = Number(window.sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
    const now = Date.now();
    if (Number.isFinite(lastReload) && now - lastReload < RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(now));
  } catch {
    // sessionStorage unavailable (e.g. private mode); still allow cache purge & reload once
  }

  await purgeStaleAssetCaches(true);

  if ('serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (reg) => {
          try {
            await reg.update();
          } catch {
            // Ignore update network errors
          }
        })
      );
    } catch {
      // Ignore SW lookup errors
    }
  }

  window.location.reload();
  return true;
}

/**
 * Installs global Vite preload error recovery and cleans up legacy poisoned export caches
 * on application startup.
 */
export function installGlobalChunkRecovery(): void {
  if (typeof window === 'undefined') return;

  void purgeStaleAssetCaches(false);

  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    const preloadErr =
      ('payload' in event ? (event as { payload?: unknown }).payload : null) ??
      new Error('Failed to fetch dynamically imported module');
    void recoverFromStaleChunk(preloadErr);
  });
}
