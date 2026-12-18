import {
  EmployeeSupportData,
  IPPImportScope,
  IPPProjectSyncMode,
  KPISnapshotMeta,
  MonthData,
  Project,
  WorkSection,
} from './types';
import {
  MONTHS,
  extractPICs,
  extractYearFromDate,
  getEffectiveProjectStatus,
  getMonthSupportData,
  getProjectKPI,
  isProjectIncludedInPicKPI,
  normalizeProject,
  resolveProjectCompletionDate,
  resolveProjectKpiDate,
} from './utils';
import { normalizeProjectMatchKey } from './ippMerge';

export type ReconciliationItemStatus =
  | 'synced'
  | 'field-mismatch'
  | 'only-in-ipp'
  | 'only-in-hub';

export type ReconciliationDiffField = 'status' | 'month' | 'targetDate' | 'actualDate' | 'sop';

export interface ReconciliationFieldDiff {
  field: ReconciliationDiffField;
  label: string;
  hubValue: string;
  ippValue: string;
}

export interface FuzzyHubCandidate {
  hubProjectId: string;
  kodeProject: string;
  namaProject: string;
  month: string;
  status: string;
  similarityPct: number;
}

export interface ReconciliationItem {
  key: string;
  status: ReconciliationItemStatus;
  ippProject?: Project;
  hubProject?: Project;
  diffs: ReconciliationFieldDiff[];
  fuzzyCandidates: FuzzyHubCandidate[];
  /** True when an only-in-hub item looks like a leftover `ipp-*` ghost/duplicate from an earlier import */
  isStaleIppGhost: boolean;
  /** True when this only-in-hub item can safely be deleted (sole-PIC `ipp-*` row) vs only excluded from KPI */
  canDeleteFromHub: boolean;
}

export interface ReconciliationReport {
  items: ReconciliationItem[];
  syncedCount: number;
  mismatchCount: number;
  onlyInIppCount: number;
  onlyInHubCount: number;
  staleGhostCount: number;
  totalIppProjects: number;
  totalRelevantHubProjects: number;
  hasDiscrepancies: boolean;
}

export interface ReconcileOptions {
  picKey: string;
  section: WorkSection;
  year: string;
  importScope: IPPImportScope;
}

export interface SelectiveSyncDecision {
  /** Incoming project IDs approved to upsert/update in Project Hub */
  selectedIncomingIds: Set<string>;
  /** Incoming project ID -> existing Hub project ID chosen by user via fuzzy link */
  hubLinkMap: Record<string, string>;
  /** Stale `ipp-*` Hub project IDs approved for deletion */
  removeHubIds: Set<string>;
  /** Non-`ipp-*` Hub project IDs approved to exclude from this PIC's KPI (non-destructive) */
  excludeHubIds: Set<string>;
}

export interface SelectiveHubSyncResult {
  mergedAllProjects: Project[];
  upsertedProjects: Project[];
  removedStaleIds: string[];
  addedCount: number;
  updatedCount: number;
  excludedLegacyCount: number;
}

function getProjectMonthKey(p: Project): string {
  if (p.ippMonth && /^\d{4}-\d{2}$/.test(p.ippMonth)) return p.ippMonth;
  const kpiDate = resolveProjectKpiDate(p);
  if (kpiDate && kpiDate.length >= 7) return kpiDate.slice(0, 7);
  if (p.targetPenyelesaian && p.targetPenyelesaian.length >= 7) {
    return p.targetPenyelesaian.slice(0, 7);
  }
  return '';
}

function formatMonthShort(ym: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return '—';
  const mIdx = Number(ym.slice(5, 7)) - 1;
  return mIdx >= 0 && mIdx < 12 ? `${MONTHS[mIdx]} ${ym.slice(0, 4)}` : ym;
}

export function calculateProjectTitleSimilarity(nameA: string, nameB: string): number {
  const na = normalizeProjectMatchKey(nameA);
  const nb = normalizeProjectMatchKey(nameB);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    const ratio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length);
    return Math.max(0.72, ratio);
  }
  const tokensA = new Set(na.split(' ').filter((t) => t.length >= 2));
  const tokensB = new Set(nb.split(' ').filter((t) => t.length >= 2));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let overlap = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) overlap++;
  });
  return (2 * overlap) / (tokensA.size + tokensB.size);
}

function compareProjectFields(hubProj: Project, ippProj: Project): ReconciliationFieldDiff[] {
  const diffs: ReconciliationFieldDiff[] = [];

  const hubStatus = getEffectiveProjectStatus(hubProj);
  const ippStatus = ippProj.status || 'Completed';
  if (hubStatus !== ippStatus) {
    diffs.push({
      field: 'status',
      label: 'Status',
      hubValue: hubStatus,
      ippValue: ippStatus,
    });
  }

  const hubMonth = getProjectMonthKey(hubProj);
  const ippMonth = getProjectMonthKey(ippProj);
  if (hubMonth !== ippMonth) {
    diffs.push({
      field: 'month',
      label: 'Bulan Selesai',
      hubValue: formatMonthShort(hubMonth),
      ippValue: formatMonthShort(ippMonth),
    });
  }

  const hubTarget = (hubProj.targetPenyelesaian || '').slice(0, 10);
  const ippTarget = (ippProj.targetPenyelesaian || '').slice(0, 10);
  if (hubTarget && ippTarget && hubTarget !== ippTarget) {
    diffs.push({
      field: 'targetDate',
      label: 'Target Jadwal',
      hubValue: hubTarget,
      ippValue: ippTarget,
    });
  }

  const hubActual = (resolveProjectCompletionDate(hubProj) || '').slice(0, 10);
  const ippActual = (resolveProjectCompletionDate(ippProj) || '').slice(0, 10);
  if (hubActual && ippActual && hubActual !== ippActual) {
    diffs.push({
      field: 'actualDate',
      label: 'Tanggal Aktual',
      hubValue: hubActual,
      ippValue: ippActual,
    });
  }

  const hubKpi = getProjectKPI(hubProj);
  const ippKpi = getProjectKPI(ippProj);
  if (Math.abs(hubKpi.comp - ippKpi.comp) >= 0.5 || Math.abs(hubKpi.speed - ippKpi.speed) >= 0.5) {
    diffs.push({
      field: 'sop',
      label: 'SOP / Compliance',
      hubValue: `Comp ${hubKpi.comp.toFixed(0)}% · Speed ${hubKpi.speed.toFixed(0)}%`,
      ippValue: `Comp ${ippKpi.comp.toFixed(0)}% · Speed ${ippKpi.speed.toFixed(0)}%`,
    });
  }

  return diffs;
}

/**
 * Pure reconciliation engine comparing Excel IPP projects against Project Hub projects
 * for a given `(picKey, section, year, importScope)`.
 * Never mutates either input array.
 */
export function reconcileIPPProjectsWithHub(
  existingProjects: Project[],
  incomingProjects: Project[],
  options: ReconcileOptions
): ReconciliationReport {
  const normPic = options.picKey.trim().toUpperCase();
  const targetYear = options.year.trim();
  const solePicOnly = options.importScope === 'section-head';

  const normalizedExisting = existingProjects.map((p) => normalizeProject(p));
  const relevantHub = normalizedExisting.filter((p) => {
    const pYear =
      extractYearFromDate(resolveProjectKpiDate(p)) ||
      p.year ||
      (p.targetPenyelesaian ? p.targetPenyelesaian.slice(0, 4) : '');
    if (pYear && targetYear && pYear !== targetYear) return false;
    const pics = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
    if (solePicOnly) {
      return pics.length === 1 && pics[0] === normPic;
    }
    return pics.includes(normPic) && isProjectIncludedInPicKPI(p, normPic);
  });

  // Wider pool in same section+year for fuzzy link suggestions (e.g., if PIC wasn't tagged yet or slightly renamed)
  const fuzzyPool = normalizedExisting.filter((p) => {
    const pYear =
      extractYearFromDate(resolveProjectKpiDate(p)) ||
      p.year ||
      (p.targetPenyelesaian ? p.targetPenyelesaian.slice(0, 4) : '');
    if (pYear && targetYear && pYear !== targetYear) return false;
    const pics = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
    if (solePicOnly) return pics.length === 1 && pics[0] === normPic;
    return pics.includes(normPic) || p.section === options.section;
  });

  const matchedHubIds = new Set<string>();
  const items: ReconciliationItem[] = [];

  for (const rawInc of incomingProjects) {
    const inc = normalizeProject({
      ...rawInc,
      section: options.section,
      year: targetYear,
    });
    const incKey = normalizeProjectMatchKey(inc.namaProject);
    const incMonth = getProjectMonthKey(inc);

    // 1. Exact ID or kodeProject match
    let matchedHub = relevantHub.find(
      (h) =>
        !matchedHubIds.has(h.id) &&
        (h.id === inc.id ||
          (h.kodeProject &&
            inc.kodeProject &&
            h.kodeProject.trim().toUpperCase() === inc.kodeProject.trim().toUpperCase()))
    );

    // 2. Exact normalized title + same month
    if (!matchedHub) {
      matchedHub = relevantHub.find(
        (h) =>
          !matchedHubIds.has(h.id) &&
          normalizeProjectMatchKey(h.namaProject) === incKey &&
          getProjectMonthKey(h) === incMonth
      );
    }

    // 3. Exact normalized title (any month in same year)
    if (!matchedHub) {
      matchedHub = relevantHub.find(
        (h) => !matchedHubIds.has(h.id) && normalizeProjectMatchKey(h.namaProject) === incKey
      );
    }

    if (matchedHub) {
      matchedHubIds.add(matchedHub.id);
      const diffs = compareProjectFields(matchedHub, inc);
      items.push({
        key: `matched-${inc.id}`,
        status: diffs.length === 0 ? 'synced' : 'field-mismatch',
        ippProject: inc,
        hubProject: matchedHub,
        diffs,
        fuzzyCandidates: [],
        isStaleIppGhost: false,
        canDeleteFromHub: false,
      });
    } else {
      // Collect top 3 fuzzy suggestions from unmatched Hub projects
      const candidates: FuzzyHubCandidate[] = [];
      for (const h of fuzzyPool) {
        if (matchedHubIds.has(h.id)) continue;
        const baseSim = calculateProjectTitleSimilarity(inc.namaProject, h.namaProject);
        const sameMonthBonus = getProjectMonthKey(h) === incMonth && incMonth ? 0.1 : 0;
        const pics = h.picKeys && h.picKeys.length > 0 ? h.picKeys : extractPICs(h.pic);
        const samePicBonus = pics.includes(normPic) ? 0.05 : 0;
        const score = Math.min(0.99, baseSim + sameMonthBonus + samePicBonus);
        if (baseSim >= 0.35) {
          candidates.push({
            hubProjectId: h.id,
            kodeProject: h.kodeProject,
            namaProject: h.namaProject,
            month: formatMonthShort(getProjectMonthKey(h)),
            status: getEffectiveProjectStatus(h),
            similarityPct: Math.round(score * 100),
          });
        }
      }
      candidates.sort((a, b) => b.similarityPct - a.similarityPct);

      items.push({
        key: `ipp-only-${inc.id}`,
        status: 'only-in-ipp',
        ippProject: inc,
        diffs: [],
        fuzzyCandidates: candidates.slice(0, 3),
        isStaleIppGhost: false,
        canDeleteFromHub: false,
      });
    }
  }

  // Remaining unmatched Hub closed projects (Completed / Hold/Cancel) -> Only in Hub
  for (const h of relevantHub) {
    if (matchedHubIds.has(h.id)) continue;
    const effStatus = getEffectiveProjectStatus(h);
    if (effStatus !== 'Completed' && effStatus !== 'Hold/Cancel') continue;

    const pics = h.picKeys && h.picKeys.length > 0 ? h.picKeys : extractPICs(h.pic);
    const isSolePic = pics.length === 1 && pics[0] === normPic;
    const isOldIppRow = h.id.startsWith('ipp-');
    const isSimilarToIncoming = incomingProjects.some(
      (inc) => calculateProjectTitleSimilarity(inc.namaProject, h.namaProject) >= 0.55
    );
    const isStaleIppGhost = isOldIppRow || isSimilarToIncoming;

    items.push({
      key: `hub-only-${h.id}`,
      status: 'only-in-hub',
      hubProject: h,
      diffs: [],
      fuzzyCandidates: [],
      isStaleIppGhost,
      canDeleteFromHub: isOldIppRow && isSolePic,
    });
  }

  const syncedCount = items.filter((i) => i.status === 'synced').length;
  const mismatchCount = items.filter((i) => i.status === 'field-mismatch').length;
  const onlyInIppCount = items.filter((i) => i.status === 'only-in-ipp').length;
  const onlyInHubCount = items.filter((i) => i.status === 'only-in-hub').length;
  const staleGhostCount = items.filter((i) => i.status === 'only-in-hub' && i.isStaleIppGhost).length;

  return {
    items,
    syncedCount,
    mismatchCount,
    onlyInIppCount,
    onlyInHubCount,
    staleGhostCount,
    totalIppProjects: incomingProjects.length,
    totalRelevantHubProjects: relevantHub.length,
    hasDiscrepancies: mismatchCount > 0 || onlyInIppCount > 0 || onlyInHubCount > 0,
  };
}

/**
 * Applies selective user-approved Hub sync/link/cleanup decisions to `existingProjects`.
 * Used identically on client preview, local dataStore, and Cloudflare D1 server.
 */
export function applySelectiveHubSync(
  existingProjects: Project[],
  selectedIncomingProjects: Project[],
  options: {
    picKey: string;
    section: WorkSection;
    year: string;
    solePicOnly?: boolean;
    hubLinkMap?: Record<string, string>;
    removeHubProjectIds?: string[];
    excludeHubProjectIds?: string[];
  }
): SelectiveHubSyncResult {
  const normPic = options.picKey.trim().toUpperCase();
  const targetYear = options.year.trim();
  const targetSection = options.section;
  const solePicOnly = Boolean(options.solePicOnly);
  const hubLinkMap = options.hubLinkMap || {};
  const removeSet = new Set((options.removeHubProjectIds || []).filter(Boolean));
  const excludeSet = new Set((options.excludeHubProjectIds || []).filter(Boolean));
  const nowIso = new Date().toISOString();

  const nextById = new Map<string, Project>();
  existingProjects.forEach((p) => {
    const normalized = normalizeProject(p);
    nextById.set(normalized.id, normalized);
  });

  const upsertedProjects: Project[] = [];
  const removedStaleIds: string[] = [];
  let addedCount = 0;
  let updatedCount = 0;
  let excludedLegacyCount = 0;

  // 1. Upsert or link only user-approved incoming projects
  for (const rawInc of selectedIncomingProjects) {
    const rawPics =
      rawInc.picKeys && rawInc.picKeys.length > 0 ? rawInc.picKeys : extractPICs(rawInc.pic);
    if (solePicOnly && !(rawPics.length === 1 && rawPics[0] === normPic)) {
      continue;
    }

    const incoming = normalizeProject({
      ...rawInc,
      section: targetSection,
      year: targetYear,
      pic: solePicOnly ? normPic : rawInc.pic,
      picKeys: solePicOnly ? [normPic] : Array.from(new Set([...rawPics, normPic])),
      updatedAt: nowIso,
    });

    const explicitLinkId = hubLinkMap[rawInc.id] || hubLinkMap[incoming.id];
    let targetExisting = explicitLinkId ? nextById.get(explicitLinkId) : nextById.get(incoming.id);

    if (!targetExisting) {
      const incKey = normalizeProjectMatchKey(incoming.namaProject);
      const incMonth = getProjectMonthKey(incoming);
      targetExisting = Array.from(nextById.values()).find((cand) => {
        const cYear = cand.year || (cand.targetPenyelesaian ? cand.targetPenyelesaian.slice(0, 4) : '');
        if (cYear && targetYear && cYear !== targetYear) return false;
        const cPics = cand.picKeys && cand.picKeys.length > 0 ? cand.picKeys : extractPICs(cand.pic);
        if (!cPics.includes(normPic)) return false;
        return normalizeProjectMatchKey(cand.namaProject) === incKey && getProjectMonthKey(cand) === incMonth;
      });
    }

    if (targetExisting) {
      const mergedPics = solePicOnly
        ? [normPic]
        : Array.from(new Set([...(targetExisting.picKeys || extractPICs(targetExisting.pic)), normPic]));
      const nextExcluded = Array.isArray(targetExisting.ippExcludedPics)
        ? targetExisting.ippExcludedPics.filter((p) => p.trim().toUpperCase() !== normPic)
        : undefined;
      const mergedProject = normalizeProject({
        ...targetExisting,
        namaProject: incoming.namaProject || targetExisting.namaProject,
        section: targetExisting.section || targetSection,
        pic: solePicOnly
          ? normPic
          : targetExisting.pic && extractPICs(targetExisting.pic).includes(normPic)
            ? targetExisting.pic
            : mergedPics.join(', '),
        picKeys: mergedPics,
        year: targetYear,
        targetPenyelesaian: incoming.targetPenyelesaian,
        initialTargetDate: incoming.initialTargetDate || incoming.targetPenyelesaian,
        ippMonth: incoming.ippMonth,
        ippSpeedStdDays: incoming.ippSpeedStdDays,
        ippSpeedActualDays: incoming.ippSpeedActualDays,
        ...(incoming.ippComplianceStageIndices
          ? { ippComplianceStageIndices: incoming.ippComplianceStageIndices }
          : {}),
        ...(incoming.ippCompliancePt2Index !== undefined
          ? { ippCompliancePt2Index: incoming.ippCompliancePt2Index }
          : {}),
        ippExcludedPics: nextExcluded && nextExcluded.length > 0 ? nextExcluded : undefined,
        status: 'Completed',
        progress: 100,
        delayDays: incoming.delayDays,
        steps: incoming.steps,
        targetDates: incoming.targetDates,
        initialTargetDates: incoming.initialTargetDates,
        actualDates: incoming.actualDates,
        skippedSteps: incoming.skippedSteps,
        pt2TargetDate: incoming.pt2TargetDate ?? targetExisting.pt2TargetDate,
        extendHistory:
          incoming.extendHistory && incoming.extendHistory.length > 0
            ? incoming.extendHistory
            : targetExisting.extendHistory,
        benefitResult: incoming.benefitResult,
        sensoricResult: incoming.sensoricResult,
        documentRevisions: incoming.documentRevisions,
        reportDocuments: incoming.reportDocuments,
        updatedAt: nowIso,
      });

      nextById.set(mergedProject.id, mergedProject);
      upsertedProjects.push(mergedProject);
      updatedCount += 1;
    } else {
      nextById.set(incoming.id, incoming);
      upsertedProjects.push(incoming);
      addedCount += 1;
    }
  }

  // 2. Delete only user-approved stale sole-PIC `ipp-*` ghost rows
  for (const staleId of removeSet) {
    const cand = nextById.get(staleId);
    if (!cand) continue;
    const pics = cand.picKeys && cand.picKeys.length > 0 ? cand.picKeys : extractPICs(cand.pic);
    const isSolePic = pics.length === 1 && pics[0] === normPic;
    if (cand.id.startsWith('ipp-') && isSolePic) {
      nextById.delete(cand.id);
      removedStaleIds.push(cand.id);
      excludedLegacyCount += 1;
    } else {
      // Safety fallback: never hard-delete shared or regular Hub projects; only exclude from this PIC's KPI
      const existingExcluded = Array.isArray(cand.ippExcludedPics) ? cand.ippExcludedPics : [];
      if (!existingExcluded.some((p) => p.trim().toUpperCase() === normPic)) {
        const updated = normalizeProject({
          ...cand,
          ippExcludedPics: [...existingExcluded, normPic],
          updatedAt: nowIso,
        });
        nextById.set(updated.id, updated);
        upsertedProjects.push(updated);
        excludedLegacyCount += 1;
      }
    }
  }

  // 3. Non-destructively exclude user-approved regular Hub projects from this PIC's KPI
  for (const exclId of excludeSet) {
    if (removeSet.has(exclId)) continue;
    const cand = nextById.get(exclId);
    if (!cand) continue;
    const existingExcluded = Array.isArray(cand.ippExcludedPics) ? cand.ippExcludedPics : [];
    if (!existingExcluded.some((p) => p.trim().toUpperCase() === normPic)) {
      const updated = normalizeProject({
        ...cand,
        ippExcludedPics: [...existingExcluded, normPic],
        updatedAt: nowIso,
      });
      nextById.set(updated.id, updated);
      upsertedProjects.push(updated);
      excludedLegacyCount += 1;
    }
  }

  return {
    mergedAllProjects: Array.from(nextById.values()),
    upsertedProjects,
    removedStaleIds,
    addedCount,
    updatedCount,
    excludedLegacyCount,
  };
}

/**
 * Computes the exact projected `Project[]` array for live 12-month Scorecard preview
 * inside ImportIPPModal depending on the selected `projectSyncMode`.
 */
export function buildProjectedProjectsForSyncMode(
  existingProjects: Project[],
  incomingProjects: Project[],
  mode: IPPProjectSyncMode,
  options: ReconcileOptions,
  decision?: SelectiveSyncDecision
): Project[] {
  if (mode === 'kpi-only') {
    return existingProjects;
  }

  const normPic = options.picKey.trim().toUpperCase();
  const targetYear = options.year.trim();
  const solePicOnly = options.importScope === 'section-head';

  if (mode === 'kpi-snapshot') {
    const preserved = existingProjects.filter((p) => {
      const pYear =
        extractYearFromDate(resolveProjectKpiDate(p)) ||
        p.year ||
        (p.targetPenyelesaian ? p.targetPenyelesaian.slice(0, 4) : '');
      if (pYear && targetYear && pYear !== targetYear) return true;
      const pics = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
      if (solePicOnly) {
        return !(pics.length === 1 && pics[0] === normPic);
      }
      return !pics.includes(normPic);
    });
    const normalizedIncoming = incomingProjects.map((p) =>
      normalizeProject({
        ...p,
        section: options.section,
        year: targetYear,
        picKeys: solePicOnly
          ? [normPic]
          : Array.from(new Set([...(p.picKeys || extractPICs(p.pic)), normPic])),
      })
    );
    return [...preserved, ...normalizedIncoming];
  }

  // mode === 'sync-selected'
  const selectedIncoming = decision
    ? incomingProjects.filter((p) => decision.selectedIncomingIds.has(p.id))
    : incomingProjects;
  const syncRes = applySelectiveHubSync(existingProjects, selectedIncoming, {
    picKey: normPic,
    section: options.section,
    year: targetYear,
    solePicOnly,
    hubLinkMap: decision?.hubLinkMap,
    removeHubProjectIds: decision ? Array.from(decision.removeHubIds) : [],
    excludeHubProjectIds: decision ? Array.from(decision.excludeHubIds) : [],
  });
  return syncRes.mergedAllProjects;
}

/**
 * Attaches isolated IPP project snapshots into `months` (bucketed by month short name `Jan..Dec`)
 * so `kpi-snapshot` mode persists inside `kpi_yearly.months_json` with ZERO schema changes and
 * ZERO writes to the `projects` table.
 */
export function attachKPISnapshotToMonths(
  months: Record<string, MonthData>,
  snapshotProjects: Project[],
  meta: Omit<KPISnapshotMeta, 'totalProjects'>
): Record<string, MonthData> {
  const byMonth: Record<string, Project[]> = {};
  MONTHS.forEach((m) => {
    byMonth[m] = [];
  });
  snapshotProjects.forEach((p) => {
    const ym = getProjectMonthKey(p);
    const mIdx = ym && ym.length >= 7 ? Number(ym.slice(5, 7)) - 1 : -1;
    const mName = mIdx >= 0 && mIdx < 12 ? MONTHS[mIdx] : 'Jan';
    byMonth[mName].push(normalizeProject(p));
  });

  const fullMeta: KPISnapshotMeta = {
    ...meta,
    totalProjects: snapshotProjects.length,
  };

  const next: Record<string, MonthData> = {};
  MONTHS.forEach((m) => {
    const base = months[m] || { kaizenEntries: [], slaEntries: [], docScore: 0 };
    next[m] = {
      ...base,
      kpiSnapshotProjects: byMonth[m],
      ...(m === 'Jan' ? { kpiSnapshotMeta: fullMeta } : { kpiSnapshotMeta: undefined }),
    };
  });
  return next;
}

export function stripKPISnapshotFromMonths(
  months: Record<string, MonthData>
): Record<string, MonthData> {
  const next: Record<string, MonthData> = {};
  Object.entries(months).forEach(([m, data]) => {
    const rest = { ...data };
    delete rest.kpiSnapshotProjects;
    delete rest.kpiSnapshotMeta;
    next[m] = rest;
  });
  return next;
}

export interface ActiveKPISnapshotInfo {
  isActive: boolean;
  meta: KPISnapshotMeta | null;
  snapshotProjects: Project[];
}

/**
 * Inspects `manualKPIs` for `(picKey, year)` and extracts any active isolated KPI snapshot.
 */
export function getActiveKPISnapshotInfo(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string
): ActiveKPISnapshotInfo {
  if (!picKey || !year || year === 'All') {
    return { isActive: false, meta: null, snapshotProjects: [] };
  }
  let meta: KPISnapshotMeta | null = null;
  const snapshotProjects: Project[] = [];
  let hasSnapshotField = false;

  for (const m of MONTHS) {
    const mData = getMonthSupportData(manualKPIs, picKey, year, m);
    if (!mData) continue;
    if (mData.kpiSnapshotMeta) {
      meta = mData.kpiSnapshotMeta;
      hasSnapshotField = true;
    }
    if (Array.isArray(mData.kpiSnapshotProjects)) {
      hasSnapshotField = true;
      mData.kpiSnapshotProjects.forEach((p) => {
        snapshotProjects.push(normalizeProject(p));
      });
    }
  }

  if (!hasSnapshotField || (!meta && snapshotProjects.length === 0)) {
    return { isActive: false, meta: null, snapshotProjects: [] };
  }

  return {
    isActive: true,
    meta: meta || {
      importedAt: '',
      importScope: 'staff',
      totalProjects: snapshotProjects.length,
    },
    snapshotProjects,
  };
}

/**
 * Returns the effective project list for KPI scoring & Excel export:
 * - If an isolated KPI Snapshot is active for `(picKey, year)`, replaces this PIC's
 *   (or SH's sole-PIC) year projects with the snapshot while preserving other PICs/years.
 * - Otherwise returns `hubProjects` unchanged.
 */
export function resolveEffectiveKPIProjects(
  hubProjects: Project[],
  picKey: string,
  manualKPIs: Record<string, EmployeeSupportData>,
  year: string,
  options?: { isSectionHead?: boolean }
): { projects: Project[]; snapshotInfo: ActiveKPISnapshotInfo } {
  const snapshotInfo = getActiveKPISnapshotInfo(manualKPIs, picKey, year);
  if (!snapshotInfo.isActive) {
    return { projects: hubProjects, snapshotInfo };
  }
  const normPic = picKey.trim().toUpperCase();
  const solePicOnly = Boolean(options?.isSectionHead);

  const otherProjects = hubProjects.filter((p) => {
    const pYear =
      extractYearFromDate(resolveProjectKpiDate(p)) ||
      p.year ||
      (p.targetPenyelesaian ? p.targetPenyelesaian.slice(0, 4) : '');
    if (pYear && year && pYear !== year) return true;
    const pics = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
    if (solePicOnly) {
      return !(pics.length === 1 && pics[0] === normPic);
    }
    return !pics.includes(normPic);
  });

  return {
    projects: [...otherProjects, ...snapshotInfo.snapshotProjects],
    snapshotInfo,
  };
}
