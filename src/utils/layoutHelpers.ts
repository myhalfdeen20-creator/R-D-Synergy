/**
 * Responsive layout and inline-editing helpers for desktop/laptop viewports.
 */

export const SIDEBAR_AUTO_COLLAPSE_MAX_WIDTH = 1279;

/**
 * Automatically collapses the desktop sidebar on narrower laptop viewports
 * (e.g. 1024px–1279px) so multi-column tables and dashboards retain generous horizontal room.
 */
export function shouldAutoCollapseSidebar(viewportWidth: number): boolean {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) return false;
  return viewportWidth <= SIDEBAR_AUTO_COLLAPSE_MAX_WIDTH;
}

export interface InlineEditCell {
  projectId: string;
  field: 'target' | 'status';
}

export function isInlineCellEditing(
  activeCell: InlineEditCell | null,
  projectId: string,
  field: 'target' | 'status'
): boolean {
  return Boolean(
    activeCell && activeCell.projectId === projectId && activeCell.field === field
  );
}
