import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeYearsMetadataState,
  normalizeYearsMetadata,
  parseJsonApiPayload,
} from './apiResponseGuard';
import { YearsMetadataDoc } from '../types';

describe('apiResponseGuard', () => {
  it('parseJsonApiPayload parses valid 200 JSON object', async () => {
    const res = new Response(JSON.stringify({ metadata: { years: ['2026'], customYears: [] } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await parseJsonApiPayload<{ metadata: { years: string[] } }>(res, 'Fallback');
    assert.deepEqual(data.metadata.years, ['2026']);
  });

  it('parseJsonApiPayload rejects 200 HTML fallback instead of silently returning {}', async () => {
    const htmlRes = new Response('<!doctype html><html><body>SPA</body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });
    await assert.rejects(
      () => parseJsonApiPayload(htmlRes, 'Fallback'),
      /bukan JSON/i
    );
  });

  it('parseJsonApiPayload rejects empty 200 body', async () => {
    const emptyRes = new Response('', { status: 200 });
    await assert.rejects(
      () => parseJsonApiPayload(emptyRes, 'Fallback'),
      /bukan JSON/i
    );
  });

  it('parseJsonApiPayload surfaces JSON error message on non-2xx responses', async () => {
    const errRes = new Response(JSON.stringify({ error: 'Sesi telah berakhir.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
    await assert.rejects(
      () => parseJsonApiPayload(errRes, 'Fallback'),
      /Sesi telah berakhir/
    );
  });

  it('parseJsonApiPayload falls back cleanly on non-JSON 502 error page', async () => {
    const errRes = new Response('<html>502 Bad Gateway</html>', { status: 502 });
    await assert.rejects(
      () => parseJsonApiPayload(errRes, 'Gagal memuat data.'),
      /Gagal memuat data/
    );
  });

  it('normalizeYearsMetadata rejects undefined, null, and objects missing years array', () => {
    assert.equal(normalizeYearsMetadata(undefined), null);
    assert.equal(normalizeYearsMetadata(null), null);
    assert.equal(normalizeYearsMetadata({}), null);
    assert.equal(normalizeYearsMetadata({ years: '2026' }), null);
  });

  it('normalizeYearsMetadata normalizes valid metadata and defaults missing customYears', () => {
    const normalized = normalizeYearsMetadata({
      years: ['2025', ' 2026 ', ''],
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    assert.ok(normalized);
    assert.deepEqual(normalized.years, ['2025', '2026']);
    assert.deepEqual(normalized.customYears, []);
  });

  it('mergeYearsMetadataState never throws when incoming is undefined and preserves previous state', () => {
    const prev: YearsMetadataDoc = {
      years: ['2025', '2026'],
      customYears: ['2027'],
      yearStats: {
        '2026': {
          projectCount: 10,
          kpiDocCount: 4,
          kpiEntryCount: 12,
          rawBytes: 2048,
          estimatedFirestoreBytes: 4096,
        },
      },
      databaseBytes: 102400,
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const unchanged = mergeYearsMetadataState(prev, undefined, { preserveStats: true });
    assert.equal(unchanged, prev);

    const unchangedNull = mergeYearsMetadataState(null, undefined, { preserveStats: true });
    assert.equal(unchangedNull, null);

    const merged = mergeYearsMetadataState(
      prev,
      {
        years: ['2025', '2026', '2027'],
        customYears: ['2027'],
        backupHistory: { '2026': '2026-06-01T00:00:00.000Z' },
        updatedAt: '2026-06-01T00:00:00.000Z',
      },
      { preserveStats: true }
    );
    assert.ok(merged);
    assert.deepEqual(merged.years, ['2025', '2026', '2027']);
    assert.deepEqual(merged.yearStats, prev.yearStats);
    assert.equal(merged.databaseBytes, 102400);
    assert.deepEqual(merged.backupHistory, { '2026': '2026-06-01T00:00:00.000Z' });
  });
});
