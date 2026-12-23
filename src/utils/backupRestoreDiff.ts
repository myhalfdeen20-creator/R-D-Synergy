import {
  EmployeeSupportData,
  Project,
  YearlyBackupPayload,
} from '../types';
import {
  extractYearFromDate,
  normalizeProject,
} from '../utils';

export interface BackupCodeDuplicateItem {
  incomingProject: Project;
  existingProject: Project;
}

export interface BackupOrphanKpiDoc {
  docId: string;
  picKey: string;
  year: string;
  monthCount: number;
}

export interface BackupRestoreDiffReport {
  targetYear: string;
  existingInScopeCount: number;
  incomingCount: number;
  matchedByIdCount: number;
  matchedByIdProjects: Project[];
  duplicateByCodeItems: BackupCodeDuplicateItem[];
  duplicateCodeMatches: BackupCodeDuplicateItem[];
  newProjectsCount: number;
  newProjects: Project[];
  orphanExistingProjects: Project[];
  existingKpiDocIds: string[];
  incomingKpiDocIds: string[];
  orphanKpiDocIds: string[];
  orphanKpiDocs: BackupOrphanKpiDoc[];
  defaultLinkMap: Record<string, string>;
}

function resolveYear(p: Project): string {
  return extractYearFromDate(p.targetPenyelesaian) || p.year || '';
}

function collectKpiDocMap(
  manualKPIs: Record<string, EmployeeSupportData>,
  targetYear: string
): Map<string, BackupOrphanKpiDoc> {
  const map = new Map<string, BackupOrphanKpiDoc>();
  Object.entries(manualKPIs || {}).forEach(([rawEmp, empData]) => {
    const picKey = rawEmp.trim().toUpperCase();
    if (!picKey || !empData || typeof empData !== 'object') return;
    Object.keys(empData).forEach((monthKey) => {
      const m = monthKey.match(/^(\d{4})-([A-Za-z]+)$/);
      if (!m) return;
      const yr = m[1];
      if (targetYear !== 'All' && yr !== targetYear) return;
      const docId = `${picKey}__${yr}`;
      const existing = map.get(docId);
      if (existing) {
        existing.monthCount += 1;
      } else {
        map.set(docId, { docId, picKey, year: yr, monthCount: 1 });
      }
    });
  });
  return map;
}

/**
 * Pure diff & duplicate analyzer for Yearly JSON Backup Restore.
 * Compares existing DB data in target year against the backup JSON payload so users can
 * inspect updates, code duplicates (different ID, same section+code), and orphan existing records
 * before deciding whether to sync selectively or run a full Reset (Ubah Semua).
 */
export function analyzeBackupRestoreDiff(
  currentProjects: Project[],
  currentKPIs: Record<string, EmployeeSupportData>,
  payload: YearlyBackupPayload
): BackupRestoreDiffReport {
  const targetYear = payload.year || 'All';

  const existingInScope = currentProjects
    .map((p) => normalizeProject(p))
    .filter((p) => targetYear === 'All' || resolveYear(p) === targetYear);

  const incomingNormalized = (payload.projects || []).map((p) => normalizeProject(p));

  const existingById = new Map<string, Project>();
  const existingBySectionCode = new Map<string, Project>();

  existingInScope.forEach((p) => {
    existingById.set(p.id, p);
    const codeKey = `${p.section}|${resolveYear(p)}|${p.kodeProject.trim().toUpperCase()}`;
    if (p.kodeProject.trim() && !existingBySectionCode.has(codeKey)) {
      existingBySectionCode.set(codeKey, p);
    }
  });

  const matchedExistingIds = new Set<string>();
  const matchedByIdProjects: Project[] = [];
  const duplicateByCodeItems: BackupCodeDuplicateItem[] = [];
  const newProjects: Project[] = [];
  const defaultLinkMap: Record<string, string> = {};

  for (const inc of incomingNormalized) {
    const byId = existingById.get(inc.id);
    if (byId) {
      matchedExistingIds.add(byId.id);
      matchedByIdProjects.push(inc);
      continue;
    }

    const codeKey = `${inc.section}|${resolveYear(inc)}|${inc.kodeProject.trim().toUpperCase()}`;
    const byCode = inc.kodeProject.trim() ? existingBySectionCode.get(codeKey) : undefined;
    if (byCode && !matchedExistingIds.has(byCode.id)) {
      matchedExistingIds.add(byCode.id);
      duplicateByCodeItems.push({
        incomingProject: inc,
        existingProject: byCode,
      });
      defaultLinkMap[inc.id] = byCode.id;
      continue;
    }

    newProjects.push(inc);
  }

  const orphanExistingProjects = existingInScope.filter((p) => !matchedExistingIds.has(p.id));

  const existingKpiMap = collectKpiDocMap(currentKPIs, targetYear);
  const incomingKpiMap = collectKpiDocMap(payload.manualKPIs || {}, targetYear);
  const existingKpiDocIds = Array.from(existingKpiMap.keys()).sort();
  const incomingKpiDocIds = Array.from(incomingKpiMap.keys()).sort();
  const orphanKpiDocIds = existingKpiDocIds.filter((id) => !incomingKpiMap.has(id));
  const orphanKpiDocs = orphanKpiDocIds
    .map((id) => existingKpiMap.get(id))
    .filter((d): d is BackupOrphanKpiDoc => Boolean(d));

  return {
    targetYear,
    existingInScopeCount: existingInScope.length,
    incomingCount: incomingNormalized.length,
    matchedByIdCount: matchedByIdProjects.length,
    matchedByIdProjects,
    duplicateByCodeItems,
    duplicateCodeMatches: duplicateByCodeItems,
    newProjectsCount: newProjects.length,
    newProjects,
    orphanExistingProjects,
    existingKpiDocIds,
    incomingKpiDocIds,
    orphanKpiDocIds,
    orphanKpiDocs,
    defaultLinkMap,
  };
}
