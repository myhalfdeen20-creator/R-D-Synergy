/**
 * Pure UX helpers for Timeline step expansion, delay warnings, and confirmation prompts.
 * Decoupled from React components so edge cases can be deterministically unit-tested.
 */

export interface StepCollapseInput {
  compactCompleted: boolean;
  isCompleted: boolean;
  isSkipped: boolean;
  isExpanded: boolean;
}

/**
 * Determines whether an SLA step card should render in its collapsed summary state.
 * A step explicitly expanded or edited in the current modal session stays open
 * so native date pickers never unmount mid-interaction.
 */
export function shouldCollapseTimelineStep({
  compactCompleted,
  isCompleted,
  isSkipped,
  isExpanded,
}: StepCollapseInput): boolean {
  if (!compactCompleted) return false;
  if (!isCompleted && !isSkipped) return false;
  return !isExpanded;
}

/**
 * Returns a new expanded-indices map keeping `stepIndex` open during/after editing
 * Actual Date or toggling Mark Done.
 */
export function keepTimelineStepExpanded(
  expandedStepIndices: Record<number, boolean>,
  stepIndex: number
): Record<number, boolean> {
  if (expandedStepIndices[stepIndex]) return expandedStepIndices;
  return {
    ...expandedStepIndices,
    [stepIndex]: true,
  };
}

/**
 * Checks whether an edited inline date value should be committed on blur/submit.
 * Prevents committing unchanged or blank values when the user cancels or scrolls months.
 */
export function shouldCommitInlineDate(
  initialValue: string,
  draftValue: string
): boolean {
  const cleanInitial = (initialValue || '').trim().slice(0, 10);
  const cleanDraft = (draftValue || '').trim().slice(0, 10);
  if (!cleanDraft || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDraft)) return false;
  return cleanDraft !== cleanInitial;
}

/**
 * Returns true if a Support Data row has user-entered content worth confirming before deletion.
 */
export function hasFilledSupportRowContent(fields: Array<string | number | null | undefined>): boolean {
  return fields.some((value) => {
    if (typeof value === 'number') return Number.isFinite(value) && value > 0;
    if (typeof value === 'string') return value.trim().length > 0;
    return false;
  });
}
