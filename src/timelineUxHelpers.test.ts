import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasFilledSupportRowContent,
  keepTimelineStepExpanded,
  shouldCollapseTimelineStep,
  shouldCommitInlineDate,
} from './timelineUxHelpers';

test('shouldCollapseTimelineStep never collapses a step that was edited/expanded in the current session', () => {
  // Completed step that has NOT been expanded stays collapsed when compactCompleted is on
  assert.equal(
    shouldCollapseTimelineStep({
      compactCompleted: true,
      isCompleted: true,
      isSkipped: false,
      isExpanded: false,
    }),
    true
  );

  // Once user starts editing Actual Date or clicks Mark Done, keepTimelineStepExpanded marks it open
  const expanded = keepTimelineStepExpanded({}, 3);
  assert.equal(expanded[3], true);
  assert.equal(
    shouldCollapseTimelineStep({
      compactCompleted: true,
      isCompleted: true,
      isSkipped: false,
      isExpanded: Boolean(expanded[3]),
    }),
    false
  );

  // Pending step is never collapsed regardless of compactCompleted
  assert.equal(
    shouldCollapseTimelineStep({
      compactCompleted: true,
      isCompleted: false,
      isSkipped: false,
      isExpanded: false,
    }),
    false
  );
});

test('shouldCommitInlineDate only commits valid changed YYYY-MM-DD dates', () => {
  assert.equal(shouldCommitInlineDate('2026-04-15', '2026-04-15'), false);
  assert.equal(shouldCommitInlineDate('2026-04-15T00:00:00Z', '2026-04-15'), false);
  assert.equal(shouldCommitInlineDate('2026-04-15', ''), false);
  assert.equal(shouldCommitInlineDate('2026-04-15', '2026-05'), false);
  assert.equal(shouldCommitInlineDate('2026-04-15', '2026-05-20'), true);
  assert.equal(shouldCommitInlineDate('', '2026-05-20'), true);
});

test('hasFilledSupportRowContent detects non-empty text or positive numeric fields', () => {
  assert.equal(hasFilledSupportRowContent(['', '   ', null, undefined, 0]), false);
  assert.equal(hasFilledSupportRowContent(['', 'Optimasi proses', 0]), true);
  assert.equal(hasFilledSupportRowContent(['', null, 150000]), true);
});
