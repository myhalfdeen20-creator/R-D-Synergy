import { Project, Status } from '../types';
import { getEffectiveProjectStatus } from '../utils';

export type ProjectSortKey =
  | 'kodeProject'
  | 'namaProject'
  | 'pic'
  | 'targetPenyelesaian'
  | 'progress'
  | 'status';

export type SortDirection = 'asc' | 'desc';

export interface ProjectSortState {
  key: ProjectSortKey;
  direction: SortDirection;
}

const STATUS_SORT_RANK: Record<Status, number> = {
  Overdue: 0,
  'On-Going': 1,
  Completed: 2,
  'Hold/Cancel': 3,
};

export function toggleProjectSort(
  current: ProjectSortState | null,
  key: ProjectSortKey
): ProjectSortState | null {
  if (!current || current.key !== key) {
    return { key, direction: key === 'progress' ? 'desc' : 'asc' };
  }
  if (current.direction === 'asc') {
    return key === 'progress' ? null : { key, direction: 'desc' };
  }
  return key === 'progress' ? { key, direction: 'asc' } : null;
}

export function sortProjects(
  projects: Project[],
  sortState: ProjectSortState | null
): Project[] {
  if (!sortState || projects.length <= 1) return projects;
  const { key, direction } = sortState;
  const dir = direction === 'asc' ? 1 : -1;

  return [...projects].sort((a, b) => {
    let cmp = 0;

    switch (key) {
      case 'kodeProject':
        cmp = a.kodeProject.localeCompare(b.kodeProject, 'id', { numeric: true, sensitivity: 'base' });
        break;
      case 'namaProject':
        cmp = a.namaProject.localeCompare(b.namaProject, 'id', { numeric: true, sensitivity: 'base' });
        break;
      case 'pic':
        cmp = (a.pic || '').localeCompare(b.pic || '', 'id', { sensitivity: 'base' });
        break;
      case 'targetPenyelesaian': {
        const dateA = (a.targetPenyelesaian || '').trim();
        const dateB = (b.targetPenyelesaian || '').trim();
        if (!dateA && !dateB) {
          cmp = 0;
        } else if (!dateA) {
          return 1; // Always push projects without target dates to the bottom
        } else if (!dateB) {
          return -1;
        } else {
          cmp = dateA.localeCompare(dateB);
        }
        break;
      }
      case 'progress':
        cmp = (Number(a.progress) || 0) - (Number(b.progress) || 0);
        break;
      case 'status': {
        const rankA = STATUS_SORT_RANK[getEffectiveProjectStatus(a)] ?? 99;
        const rankB = STATUS_SORT_RANK[getEffectiveProjectStatus(b)] ?? 99;
        cmp = rankA - rankB;
        break;
      }
    }

    if (cmp !== 0) return cmp * dir;
    return a.kodeProject.localeCompare(b.kodeProject, 'id', { numeric: true, sensitivity: 'base' });
  });
}
