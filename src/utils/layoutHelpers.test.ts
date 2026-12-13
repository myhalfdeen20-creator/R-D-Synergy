import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SIDEBAR_AUTO_COLLAPSE_MAX_WIDTH,
  isInlineCellEditing,
  shouldAutoCollapseSidebar,
} from './layoutHelpers';

describe('shouldAutoCollapseSidebar', () => {
  it('auto-collapses sidebar on 1024px laptops and narrower widths up to 1279px', () => {
    assert.equal(shouldAutoCollapseSidebar(1024), true);
    assert.equal(shouldAutoCollapseSidebar(1180), true);
    assert.equal(shouldAutoCollapseSidebar(SIDEBAR_AUTO_COLLAPSE_MAX_WIDTH), true);
  });

  it('keeps sidebar expanded on 1280px+ desktop viewports', () => {
    assert.equal(shouldAutoCollapseSidebar(1280), false);
    assert.equal(shouldAutoCollapseSidebar(1440), false);
    assert.equal(shouldAutoCollapseSidebar(1920), false);
  });

  it('handles invalid widths safely without throwing', () => {
    assert.equal(shouldAutoCollapseSidebar(0), false);
    assert.equal(shouldAutoCollapseSidebar(-100), false);
    assert.equal(shouldAutoCollapseSidebar(Number.NaN), false);
  });
});

describe('isInlineCellEditing', () => {
  it('matches only the exact active projectId and field', () => {
    const active = { projectId: 'proj-1', field: 'target' as const };
    assert.equal(isInlineCellEditing(active, 'proj-1', 'target'), true);
    assert.equal(isInlineCellEditing(active, 'proj-1', 'status'), false);
    assert.equal(isInlineCellEditing(active, 'proj-2', 'target'), false);
    assert.equal(isInlineCellEditing(null, 'proj-1', 'target'), false);
  });
});
