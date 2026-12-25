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
  /** High-confidence Hub project ID recommended for automatic linking (prevents accidental duplicate creation) */
  suggestedAutoLinkHubId?: string;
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

function computeBigramDice(a: string, b: string): number {
  const ca = a.replace(/\s+/g, '');
  const cb = b.replace(/\s+/g, '');
  if (ca.length < 2 || cb.length < 2) return 0;
  const counts = new Map<string, number>();
  for (let i = 0; i < ca.length - 1; i++) {
    const bg = ca.slice(i, i + 2);
    counts.set(bg, (counts.get(bg) || 0) + 1);
  }
  let matches = 0;
  for (let i = 0; i < cb.length - 1; i++) {
    const bg = cb.slice(i, i + 2);
    const prev = counts.get(bg) || 0;
    if (prev > 0) {
      matches++;
      counts.set(bg, prev - 1);
    }
  }
  return (2 * matches) / (ca.length - 1 + (cb.length - 1));
}

const RD_TITLE_ABBREVIATIONS: Record<string, string> = {
  alt: 'alternatif',
  std: 'standar',
  spec: 'spesifikasi',
  spek: 'spesifikasi',
  pkg: 'packaging',
  pack: 'packaging',
  dev: 'development',
  rev: 'revisi',
  prod: 'produksi',
  eq: 'equipment',
  equip: 'equipment',
  mat: 'material',
  supp: 'supplier',
};

function expandRdTitleForSimilarity(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/—/g, ' ')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => RD_TITLE_ABBREVIATIONS[tok] || tok)
    .join(' ');
}

export function calculateProjectTitleSimilarity(nameA: string, nameB: string): number {
  const na = expandRdTitleForSimilarity(nameA);
  const nb = expandRdTitleForSimilarity(nameB);
  if (!na || !nb) return 0;
  if (na === nb) return 0.99;

  // Compact space-stripped check catches spacing variants like "26cm" vs "26 cm"
  const compactA = na.replace(/\s+/g, '');
  const compactB = nb.replace(/\s+/g, '');
  if (compactA === compactB) return 0.98;

  if (na.includes(nb) || nb.includes(na) || compactA.includes(compactB) || compactB.includes(compactA)) {
    const ratio = Math.min(compactA.length, compactB.length) / Math.max(compactA.length, compactB.length);
    return Math.max(0.76, ratio);
  }

  const tokensA = new Set(na.split(' ').filter((t) => t.length >= 2));
  const tokensB = new Set(nb.split(' ').filter((t) => t.length >= 2));
  let tokenDice = 0;
  let tokenContainment = 0;
  if (tokensA.size > 0 && tokensB.size > 0) {
    let overlap = 0;
    tokensA.forEach((t) => {
      if (tokensB.has(t)) overlap++;
    });
    tokenDice = (2 * overlap) / (tokensA.size + tokensB.size);
    const minSize = Math.min(tokensA.size, tokensB.size);
    if (minSize >= 2 && overlap / minSize >= 0.8) {
      tokenContainment = (overlap / minSize) * 0.85;
    }
  }

  const bigramDice = computeBigramDice(na, nb);
  return Math.max(tokenDice, tokenContainment, bigramDice * 0.92);
}

function matchesProjectTitleOrAlias(hubProject: Project, targetKey: string): boolean {
  if (!targetKey) return false;
  if (normalizeProjectMatchKey(hubProject.namaProject) === targetKey) return true;
  if (hubProject.ippAliasName && normalizeProjectMatchKey(hubProject.ippAliasName) === targetKey) {
    return true;
  }
  return false;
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
  const solePicOnly = options.importScope === 'section-head' || options.importScope === 'rtl-section-head';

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
  const suggestedAutoLinkHubIds = new Set<string>();
  const items: ReconciliationItem[] = [];

  for (const rawInc of incomingProjects) {
    const inc = normalizeProject({
      ...rawInc,
      section: options.section,
      year: targetYear,
    });
    const incKey = normalizeProjectMatchKey(inc.namaProject);
    const incMonth = getProjectMonthKey(inc);

    // 1. Exact ID or kodeProject match (works reliably via _SYNERGY_META round-trip!)
    let matchedHub =
      relevantHub.find(
        (h) =>
          !matchedHubIds.has(h.id) &&
          (h.id === inc.id ||
            (h.kodeProject &&
              inc.kodeProject &&
              h.kodeProject.trim().toUpperCase() === inc.kodeProject.trim().toUpperCase()))
      ) ||
      fuzzyPool.find(
        (h) =>
          !matchedHubIds.has(h.id) &&
          (h.id === inc.id ||
            (h.kodeProject &&
              inc.kodeProject &&
              !inc.kodeProject.toUpperCase().includes('-IPP-') &&
              h.kodeProject.trim().toUpperCase() === inc.kodeProject.trim().toUpperCase()))
      );

    // 2. Exact normalized title or remembered ippAliasName + same month
    if (!matchedHub) {
      matchedHub = relevantHub.find(
        (h) =>
          !matchedHubIds.has(h.id) &&
          matchesProjectTitleOrAlias(h, incKey) &&
          getProjectMonthKey(h) === incMonth
      );
    }

    // 3. Exact normalized title or remembered ippAliasName (any month in same year)
    if (!matchedHub) {
      matchedHub = relevantHub.find(
        (h) => !matchedHubIds.has(h.id) && matchesProjectTitleOrAlias(h, incKey)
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
      const scoredCandidates: {
        candidate: FuzzyHubCandidate;
        baseSim: number;
        sameMonth: boolean;
        samePic: boolean;
      }[] = [];

      for (const h of fuzzyPool) {
        if (matchedHubIds.has(h.id)) continue;
        const simTitle = calculateProjectTitleSimilarity(inc.namaProject, h.namaProject);
        const simAlias = h.ippAliasName
          ? calculateProjectTitleSimilarity(inc.namaProject, h.ippAliasName)
          : 0;
        const baseSim = Math.max(simTitle, simAlias);
        const sameMonth = Boolean(incMonth && getProjectMonthKey(h) === incMonth);
        const pics = h.picKeys && h.picKeys.length > 0 ? h.picKeys : extractPICs(h.pic);
        const samePic = pics.includes(normPic);
        const sameMonthBonus = sameMonth ? 0.1 : 0;
        const samePicBonus = samePic ? 0.05 : 0;
        const score = Math.min(0.99, baseSim + sameMonthBonus + samePicBonus);
        if (baseSim >= 0.35) {
          scoredCandidates.push({
            candidate: {
              hubProjectId: h.id,
              kodeProject: h.kodeProject,
              namaProject: h.namaProject,
              month: formatMonthShort(getProjectMonthKey(h)),
              status: getEffectiveProjectStatus(h),
              similarityPct: Math.round(score * 100),
            },
            baseSim,
            sameMonth,
            samePic,
          });
        }
      }
      scoredCandidates.sort(
        (a, b) => b.candidate.similarityPct - a.candidate.similarityPct || b.baseSim - a.baseSim
      );

      // High-confidence auto-link suggestion so minor title edits link automatically instead of creating duplicates
      let suggestedAutoLinkHubId: string | undefined;
      const top = scoredCandidates[0];
      const runnerUp = scoredCandidates[1];
      if (
        top &&
        !suggestedAutoLinkHubIds.has(top.candidate.hubProjectId) &&
        (top.baseSim >= 0.78 || (top.baseSim >= 0.68 && top.sameMonth && top.samePic)) &&
        (!runnerUp || top.candidate.similarityPct - runnerUp.candidate.similarityPct >= 5)
      ) {
        suggestedAutoLinkHubId = top.candidate.hubProjectId;
        suggestedAutoLinkHubIds.add(top.candidate.hubProjectId);
      }

      items.push({
        key: `ipp-only-${inc.id}`,
        status: 'only-in-ipp',
        ippProject: inc,
        diffs: [],
        fuzzyCandidates: scoredCandidates.slice(0, 3).map((s) => s.candidate),
        suggestedAutoLinkHubId,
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
    /** When false (e.g. PIC / Staff without delete permission), stale ipp-* rows are excluded non-destructively instead of hard-deleted */
    allowDeleteStaleIpp?: boolean;
  }
): SelectiveHubSyncResult {
  const normPic = options.picKey.trim().toUpperCase();
  const targetYear = options.year.trim();
  const targetSection = options.section;
  const solePicOnly = Boolean(options.solePicOnly);
  const allowDeleteStaleIpp = options.allowDeleteStaleIpp !== false;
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

    const isAllowedSectionTarget = (cand?: Project): cand is Project =>
      Boolean(cand && cand.section === targetSection);

    const explicitLinkId = hubLinkMap[rawInc.id] || hubLinkMap[incoming.id];
    const directCandidate = explicitLinkId ? nextById.get(explicitLinkId) : nextById.get(incoming.id);
    let targetExisting: Project | undefined = isAllowedSectionTarget(directCandidate)
      ? directCandidate
      : undefined;

    if (!targetExisting && incoming.kodeProject && !incoming.kodeProject.toUpperCase().includes('-IPP-')) {
      const incCodeUpper = incoming.kodeProject.trim().toUpperCase();
      targetExisting = Array.from(nextById.values()).find(
        (cand) =>
          cand.section === targetSection &&
          cand.kodeProject &&
          cand.kodeProject.trim().toUpperCase() === incCodeUpper
      );
    }

    if (!targetExisting) {
      const incKey = normalizeProjectMatchKey(incoming.namaProject);
      const incMonth = getProjectMonthKey(incoming);
      targetExisting = Array.from(nextById.values()).find((cand) => {
        const cYear = cand.year || (cand.targetPenyelesaian ? cand.targetPenyelesaian.slice(0, 4) : '');
        if (cYear && targetYear && cYear !== targetYear) return false;
        const cPics = cand.picKeys && cand.picKeys.length > 0 ? cand.picKeys : extractPICs(cand.pic);
        if (!cPics.includes(normPic)) return false;
        return matchesProjectTitleOrAlias(cand, incKey) && getProjectMonthKey(cand) === incMonth;
      });
    }

    if (!targetExisting) {
      const incKey = normalizeProjectMatchKey(incoming.namaProject);
      targetExisting = Array.from(nextById.values()).find((cand) => {
        const cYear = cand.year || (cand.targetPenyelesaian ? cand.targetPenyelesaian.slice(0, 4) : '');
        if (cYear && targetYear && cYear !== targetYear) return false;
        const cPics = cand.picKeys && cand.picKeys.length > 0 ? cand.picKeys : extractPICs(cand.pic);
        if (!cPics.includes(normPic)) return false;
        return matchesProjectTitleOrAlias(cand, incKey);
      });
    }

    if (targetExisting) {
      const isOfficialHubProject = !targetExisting.id.startsWith('ipp-');
      const mergedPics = solePicOnly
        ? [normPic]
        : Array.from(new Set([...(targetExisting.picKeys || extractPICs(targetExisting.pic)), normPic]));
      const nextExcluded = Array.isArray(targetExisting.ippExcludedPics)
        ? targetExisting.ippExcludedPics.filter((p) => p.trim().toUpperCase() !== normPic)
        : undefined;

      // Field Ownership Boundary:
      // - Official Hub projects KEEP their canonical `namaProject` and 14-stage operational history;
      //   different IPP titles are stored in `ippAliasName` for future auto-matching.
      const incomingTitleDiffers =
        Boolean(incoming.namaProject) &&
        normalizeProjectMatchKey(incoming.namaProject) !==
          normalizeProjectMatchKey(targetExisting.namaProject);

      const hubHasOperationalStages =
        isOfficialHubProject &&
        (Object.keys(targetExisting.targetDates || {}).length > 0 ||
          Object.keys(targetExisting.stageComments || {}).length > 0 ||
          (targetExisting.actualDates &&
            !Array.isArray(targetExisting.actualDates) &&
            Object.keys(targetExisting.actualDates).length > 0));

      const mergedSteps = hubHasOperationalStages
        ? targetExisting.steps.map((done, idx) => Boolean(done || incoming.steps[idx]))
        : incoming.steps;
      const mergedSkippedSteps = hubHasOperationalStages
        ? targetExisting.skippedSteps
        : incoming.skippedSteps;
      const mergedTargetDates = hubHasOperationalStages
        ? { ...(incoming.targetDates || {}), ...(targetExisting.targetDates || {}) }
        : incoming.targetDates;
      const mergedInitialTargetDates = hubHasOperationalStages
        ? { ...(incoming.initialTargetDates || {}), ...(targetExisting.initialTargetDates || {}) }
        : incoming.initialTargetDates;
      const existingActualRecord =
        targetExisting.actualDates && !Array.isArray(targetExisting.actualDates)
          ? targetExisting.actualDates
          : {};
      const incomingActualRecord =
        incoming.actualDates && !Array.isArray(incoming.actualDates)
          ? incoming.actualDates
          : {};
      const mergedActualDates = hubHasOperationalStages
        ? { ...incomingActualRecord, ...existingActualRecord }
        : incoming.actualDates;

      const mergedProject = normalizeProject({
        ...targetExisting,
        namaProject: isOfficialHubProject
          ? targetExisting.namaProject
          : incoming.namaProject || targetExisting.namaProject,
        ippAliasName: isOfficialHubProject
          ? incomingTitleDiffers
            ? incoming.namaProject
            : targetExisting.ippAliasName
          : targetExisting.ippAliasName,
        section: targetExisting.section || targetSection,
        pic: solePicOnly
          ? normPic
          : targetExisting.pic && extractPICs(targetExisting.pic).includes(normPic)
            ? targetExisting.pic
            : mergedPics.join(', '),
        picKeys: mergedPics,
        year: targetYear,
        targetPenyelesaian: incoming.targetPenyelesaian || targetExisting.targetPenyelesaian,
        initialTargetDate:
          incoming.initialTargetDate ||
          incoming.targetPenyelesaian ||
          targetExisting.initialTargetDate,
        ippMonth: incoming.ippMonth || targetExisting.ippMonth,
        ippSpeedStdDays:
          incoming.ippSpeedStdDays !== undefined
            ? incoming.ippSpeedStdDays
            : targetExisting.ippSpeedStdDays,
        ippSpeedActualDays:
          incoming.ippSpeedActualDays !== undefined
            ? incoming.ippSpeedActualDays
            : targetExisting.ippSpeedActualDays,
        ...(incoming.ippComplianceStageIndices
          ? { ippComplianceStageIndices: incoming.ippComplianceStageIndices }
          : {}),
        ...(incoming.ippCompliancePt2Index !== undefined
          ? { ippCompliancePt2Index: incoming.ippCompliancePt2Index }
          : {}),
        ippExcludedPics: nextExcluded && nextExcluded.length > 0 ? nextExcluded : undefined,
        status: targetExisting.status === 'Hold/Cancel' ? 'Hold/Cancel' : 'Completed',
        progress: 100,
        delayDays: incoming.delayDays,
        steps: mergedSteps,
        targetDates: mergedTargetDates,
        initialTargetDates: mergedInitialTargetDates,
        actualDates: mergedActualDates,
        skippedSteps: mergedSkippedSteps,
        pt2TargetDate: incoming.pt2TargetDate ?? targetExisting.pt2TargetDate,
        extendHistory:
          incoming.extendHistory && incoming.extendHistory.length > 0
            ? incoming.extendHistory
            : targetExisting.extendHistory,
        benefitResult: incoming.benefitResult || targetExisting.benefitResult,
        sensoricResult: incoming.sensoricResult || targetExisting.sensoricResult,
        documentRevisions:
          incoming.documentRevisions !== undefined
            ? incoming.documentRevisions
            : targetExisting.documentRevisions,
        reportDocuments:
          incoming.reportDocuments && incoming.reportDocuments.length > 0
            ? incoming.reportDocuments
            : targetExisting.reportDocuments,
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

  // 2. Delete only user-approved stale sole-PIC `ipp-*` ghost rows (if caller role permits deletion)
  for (const staleId of removeSet) {
    const cand = nextById.get(staleId);
    if (!cand || cand.section !== targetSection) continue;
    const pics = cand.picKeys && cand.picKeys.length > 0 ? cand.picKeys : extractPICs(cand.pic);
    const isSolePic = pics.length === 1 && pics[0] === normPic;
    if (allowDeleteStaleIpp && cand.id.startsWith('ipp-') && isSolePic) {
      nextById.delete(cand.id);
      removedStaleIds.push(cand.id);
      excludedLegacyCount += 1;
    } else if (pics.includes(normPic)) {
      // Safety fallback: never hard-delete shared/regular Hub projects or when caller lacks delete permission;
      // non-destructively exclude from this PIC's KPI instead.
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
    if (!cand || cand.section !== targetSection) continue;
    const pics = cand.picKeys && cand.picKeys.length > 0 ? cand.picKeys : extractPICs(cand.pic);
    if (!pics.includes(normPic)) continue;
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
  const solePicOnly = options.importScope === 'section-head' || options.importScope === 'rtl-section-head';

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
 * Strips bulky non-KPI operational prose (stageComments, verbose notes, empty maps, timestamps)
 * from a project before embedding it inside `kpi_yearly.months_json` so KPI snapshot rows
 * remain compact and safely below Cloudflare D1's 1 MB per-row limit.
 * Preserves 100% of fields required by KPI scoring and IPP Excel exports.
 */
export function compactProjectForKPISnapshot(project: Project): Project {
  const normalized = normalizeProject(project);
  const compact: Project = {
    id: normalized.id,
    kodeProject: normalized.kodeProject,
    namaProject: normalized.namaProject,
    section: normalized.section,
    kategori: normalized.kategori,
    requestBy: normalized.requestBy,
    pic: normalized.pic,
    ...(normalized.picKeys && normalized.picKeys.length > 0 ? { picKeys: normalized.picKeys } : {}),
    targetPenyelesaian: normalized.targetPenyelesaian,
    ...(normalized.initialTargetDate ? { initialTargetDate: normalized.initialTargetDate } : {}),
    ...(normalized.actualCloseDate ? { actualCloseDate: normalized.actualCloseDate } : {}),
    ...(normalized.completedDate ? { completedDate: normalized.completedDate } : {}),
    ...(normalized.targetNote ? { targetNote: normalized.targetNote.slice(0, 120) } : {}),
    ...(normalized.sheetGroup ? { sheetGroup: normalized.sheetGroup } : {}),
    ...(normalized.projectGroup ? { projectGroup: normalized.projectGroup } : {}),
    ...(normalized.year ? { year: normalized.year } : {}),
    progress: normalized.progress,
    status: normalized.status,
    delayDays: normalized.delayDays,
    notes: normalized.notes ? normalized.notes.trim().slice(0, 200) : '',
    steps: normalized.steps,
  };

  if (normalized.actualDates) {
    if (Array.isArray(normalized.actualDates)) {
      if (normalized.actualDates.some(Boolean)) compact.actualDates = normalized.actualDates;
    } else if (Object.keys(normalized.actualDates).length > 0) {
      compact.actualDates = normalized.actualDates;
    }
  }
  if (normalized.targetDates && Object.keys(normalized.targetDates).length > 0) {
    compact.targetDates = normalized.targetDates;
  }
  if (normalized.initialTargetDates && Object.keys(normalized.initialTargetDates).length > 0) {
    compact.initialTargetDates = normalized.initialTargetDates;
  }
  if (normalized.pt2TargetDate) compact.pt2TargetDate = normalized.pt2TargetDate;
  if (normalized.skippedSteps && Object.keys(normalized.skippedSteps).length > 0) {
    compact.skippedSteps = normalized.skippedSteps;
  }
  if (normalized.extendedSteps && Object.keys(normalized.extendedSteps).length > 0) {
    compact.extendedSteps = normalized.extendedSteps;
  }
  if (normalized.extendHistory && normalized.extendHistory.length > 0) {
    compact.extendHistory = normalized.extendHistory.slice(0, 10).map((ext) => ({
      rev: ext.rev,
      ...(ext.targetDate ? { targetDate: ext.targetDate } : {}),
      ...(ext.pt2TargetDate ? { pt2TargetDate: ext.pt2TargetDate } : {}),
      ...(ext.initialTarget ? { initialTarget: ext.initialTarget } : {}),
      ...(ext.revisedTarget ? { revisedTarget: ext.revisedTarget } : {}),
      ...(ext.delayDays !== undefined ? { delayDays: ext.delayDays } : {}),
    }));
  }
  if (normalized.benefitResult) compact.benefitResult = normalized.benefitResult.slice(0, 300);
  if (normalized.sensoricResult) compact.sensoricResult = normalized.sensoricResult.slice(0, 300);
  if (normalized.documentRevisions !== undefined) {
    compact.documentRevisions = normalized.documentRevisions;
  }
  if (normalized.reportDocuments && normalized.reportDocuments.length > 0) {
    compact.reportDocuments = normalized.reportDocuments.slice(0, 30);
  }
  if (normalized.ippMonth) compact.ippMonth = normalized.ippMonth;
  if (normalized.ippSpeedStdDays !== undefined) compact.ippSpeedStdDays = normalized.ippSpeedStdDays;
  if (normalized.ippSpeedActualDays !== undefined) {
    compact.ippSpeedActualDays = normalized.ippSpeedActualDays;
  }
  if (
    normalized.ippComplianceStageIndices &&
    Object.keys(normalized.ippComplianceStageIndices).length > 0
  ) {
    compact.ippComplianceStageIndices = normalized.ippComplianceStageIndices;
  }
  if (normalized.ippCompliancePt2Index !== undefined) {
    compact.ippCompliancePt2Index = normalized.ippCompliancePt2Index;
  }
  if (normalized.ippExcludedPics && normalized.ippExcludedPics.length > 0) {
    compact.ippExcludedPics = normalized.ippExcludedPics;
  }
  if (normalized.ippAliasName) compact.ippAliasName = normalized.ippAliasName.slice(0, 300);
  if (normalized.rtlMeta) compact.rtlMeta = normalized.rtlMeta;
  if (normalized.nplMeta) compact.nplMeta = normalized.nplMeta;

  return compact;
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
    byMonth[mName].push(compactProjectForKPISnapshot(p));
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
