import test from 'node:test';
import assert from 'node:assert/strict';
import { isDynamicImportError } from './chunkRecovery';
import worker from '../../cloudflare/worker';

test('isDynamicImportError recognizes stale Vite/browser dynamic import failures', () => {
  assert.equal(
    isDynamicImportError(
      new TypeError(
        'Failed to fetch dynamically imported module: https://r-d-synergy.pr-specific.workers.dev/assets/ippSectionHeadExport-veufI590.js'
      )
    ),
    true
  );
  assert.equal(isDynamicImportError(new Error('Importing a module script failed.')), true);
  assert.equal(isDynamicImportError(new Error('error loading dynamically imported module')), true);
  assert.equal(isDynamicImportError(new Error('ChunkLoadError: Loading chunk 42 failed')), true);
  assert.equal(isDynamicImportError(new Error('Unable to preload CSS for /assets/foo.css')), true);

  assert.equal(isDynamicImportError(new Error('Gagal menyimpan proyek')), false);
  assert.equal(isDynamicImportError(null), false);
});

test('Cloudflare worker returns 404 no-store when missing /assets/*.js falls back to index.html', async () => {
  const htmlFallbackAssets = {
    async fetch() {
      return new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    },
  };

  const missingAssetRes = await worker.fetch(
    new Request('https://r-d-synergy.pr-specific.workers.dev/assets/ippSectionHeadExport-old.js'),
    { ASSETS: htmlFallbackAssets } as never
  );
  assert.equal(missingAssetRes.status, 404);
  assert.equal(missingAssetRes.headers.get('cache-control'), 'no-store');

  const validJsAssets = {
    async fetch() {
      return new Response('export const ok = true;', {
        status: 200,
        headers: { 'content-type': 'application/javascript; charset=utf-8' },
      });
    },
  };

  const validAssetRes = await worker.fetch(
    new Request('https://r-d-synergy.pr-specific.workers.dev/assets/ippSectionHeadExport-new.js'),
    { ASSETS: validJsAssets } as never
  );
  assert.equal(validAssetRes.status, 200);
  assert.match(validAssetRes.headers.get('content-type') || '', /javascript/);

  // Regular SPA routes still return index.html cleanly
  const spaRouteRes = await worker.fetch(
    new Request('https://r-d-synergy.pr-specific.workers.dev/kpi'),
    { ASSETS: htmlFallbackAssets } as never
  );
  assert.equal(spaRouteRes.status, 200);
  assert.match(spaRouteRes.headers.get('content-type') || '', /text\/html/);
});
