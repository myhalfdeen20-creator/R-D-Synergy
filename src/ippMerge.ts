import { Project, WorkSection } from './types';
import { extractPICs, getEffectiveProjectStatus, normalizeProject } from './utils';

export interface IPPMergeProjectsOptions {
  picKey: string;
  section: WorkSection;
  year: string;
  /** When true (Section Head IPP import), ONLY match/sync projects where picKey is the sole PIC — never touch staff or multi-PIC projects. */
  solePicOnly?: boolean;
}

export interface IPPMergeProjectsResult {
  mergedAllProjects: Project[];
  upsertedProjects: Project[];
  removedStaleIds: string[];
  addedCount: number;
  updatedCount: number;
  excludedLegacyCount: number;
}

export function normalizeProjectMatchKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/—/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Safely merges incoming IPP projects with existing projects for a given (picKey, section, year).
 * Preserves existing Tracker metadata (ID, kodeProject, kategori, requestBy, notes, On-Going projects,
 * and other PICs' projects) while updating IPP KPI fields 1:1.
 *
 * Unmatched existing closed (Completed / Hold/Cancel) projects for `(picKey, year)` are handled
 * non-destructively:
 * - Previously imported single-PIC `ipp-*` rows no longer in the latest IPP are removed.
 * - Regular Tracker / multi-PIC projects are preserved intact with `picKey` added to `ippExcludedPics`
 *   so Tracker history and other PICs' KPIs stay untouched while `picKey`'s KPI matches the IPP 1:1.
 * - When `solePicOnly` is true (Section Head import), only sole-PIC projects belonging exclusively
 *   to `picKey` are touched; staff and shared team projects are never modified.
 */
export function mergeIPPProjectsWithExisting(
  existingProjects: Project[],
  incomingProjects: Project[],
  options: IPPMergeProjectsOptions
): IPPMergeProjectsResult {
  const normPic = options.picKey.trim().toUpperCase();
  const targetYear = options.year.trim();
  const targetSection = options.section;
  const solePicOnly = Boolean(options.solePicOnly);
  const nowIso = new Date().toISOString();

  const nextById = new Map<string, Project>();
  existingProjects.forEach((p) => {
    const normalized = normalizeProject(p);
    nextById.set(normalized.id, normalized);
  });

  const existingCandidates = Array.from(nextById.values()).filter((p) => {
    const pYear = p.year || (p.targetPenyelesaian ? p.targetPenyelesaian.slice(0, 4) : '');
    if (pYear && targetYear && pYear !== targetYear) return false;
    const pics = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
    if (solePicOnly) {
      return pics.length === 1 && pics[0] === normPic;
    }
    return pics.includes(normPic) || p.section === targetSection;
  });

  const matchedExistingIds = new Set<string>();
  const upsertedProjects: Project[] = [];
  let addedCount = 0;
  let updatedCount = 0;

  incomingProjects.forEach((rawIncoming) => {
    const rawPics = rawIncoming.picKeys && rawIncoming.picKeys.length > 0
      ? rawIncoming.picKeys
      : extractPICs(rawIncoming.pic);
    if (solePicOnly && !(rawPics.length === 1 && rawPics[0] === normPic)) {
      return;
    }

    const incoming = normalizeProject({
      ...rawIncoming,
      section: targetSection,
      year: targetYear,
      pic: solePicOnly ? normPic : rawIncoming.pic,
      picKeys: solePicOnly
        ? [normPic]
        : Array.from(new Set([...rawPics, normPic])),
      updatedAt: nowIso,
    });

    const incKey = normalizeProjectMatchKey(incoming.namaProject);
    const incMonth =
      incoming.ippMonth ||
      (incoming.targetPenyelesaian ? incoming.targetPenyelesaian.slice(0, 7) : '');

    // Priority 1: exact id or kodeProject match
    let matched = existingCandidates.find(
      (cand) =>
        !matchedExistingIds.has(cand.id) &&
        (cand.id === incoming.id ||
          (cand.kodeProject &&
            incoming.kodeProject &&
            cand.kodeProject.trim().toUpperCase() === incoming.kodeProject.trim().toUpperCase()))
    );

    // Priority 2: exact normalized name + same month + same PIC
    if (!matched) {
      matched = existingCandidates.find((cand) => {
        if (matchedExistingIds.has(cand.id)) return false;
        const candPics =
          cand.picKeys && cand.picKeys.length > 0 ? cand.picKeys : extractPICs(cand.pic);
        if (!candPics.includes(normPic)) return false;
        const candMonth =
          cand.ippMonth ||
          (cand.targetPenyelesaian ? cand.targetPenyelesaian.slice(0, 7) : '');
        return (
          (normalizeProjectMatchKey(cand.namaProject) === incKey ||
            (cand.ippAliasName ? normalizeProjectMatchKey(cand.ippAliasName) === incKey : false)) &&
          candMonth === incMonth
        );
      });
    }

    // Priority 3: exact normalized name or alias + same PIC (any month in same year)
    if (!matched) {
      matched = existingCandidates.find((cand) => {
        if (matchedExistingIds.has(cand.id)) return false;
        const candPics =
          cand.picKeys && cand.picKeys.length > 0 ? cand.picKeys : extractPICs(cand.pic);
        if (!candPics.includes(normPic)) return false;
        return (
          normalizeProjectMatchKey(cand.namaProject) === incKey ||
          (cand.ippAliasName ? normalizeProjectMatchKey(cand.ippAliasName) === incKey : false)
        );
      });
    }

    if (matched) {
      matchedExistingIds.add(matched.id);
      const isOfficialHub = !matched.id.startsWith('ipp-');
      const titleDiffers =
        Boolean(incoming.namaProject) &&
        normalizeProjectMatchKey(incoming.namaProject) !==
          normalizeProjectMatchKey(matched.namaProject);
      const mergedPics = solePicOnly
        ? [normPic]
        : Array.from(new Set([...(matched.picKeys || extractPICs(matched.pic)), normPic]));
      const nextExcluded = Array.isArray(matched.ippExcludedPics)
        ? matched.ippExcludedPics.filter((p) => p.trim().toUpperCase() !== normPic)
        : undefined;
      const mergedProject = normalizeProject({
        ...matched,
        namaProject: isOfficialHub
          ? matched.namaProject
          : incoming.namaProject || matched.namaProject,
        ippAliasName: isOfficialHub
          ? titleDiffers
            ? incoming.namaProject
            : matched.ippAliasName
          : matched.ippAliasName,
        section: matched.section || targetSection,
        pic: solePicOnly
          ? normPic
          : matched.pic && extractPICs(matched.pic).includes(normPic)
            ? matched.pic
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
        status: matched.status === 'Hold/Cancel' ? 'Hold/Cancel' : 'Completed',
        progress: 100,
        delayDays: incoming.delayDays,
        steps: incoming.steps,
        targetDates: incoming.targetDates,
        initialTargetDates: incoming.initialTargetDates,
        actualDates: incoming.actualDates,
        skippedSteps: incoming.skippedSteps,
        pt2TargetDate: incoming.pt2TargetDate ?? matched.pt2TargetDate,
        extendHistory:
          incoming.extendHistory && incoming.extendHistory.length > 0
            ? incoming.extendHistory
            : matched.extendHistory,
        benefitResult: incoming.benefitResult || matched.benefitResult,
        sensoricResult: incoming.sensoricResult || matched.sensoricResult,
        documentRevisions:
          incoming.documentRevisions !== undefined
            ? incoming.documentRevisions
            : matched.documentRevisions,
        reportDocuments:
          incoming.reportDocuments && incoming.reportDocuments.length > 0
            ? incoming.reportDocuments
            : matched.reportDocuments,
        ...(incoming.nplMeta ? { nplMeta: incoming.nplMeta } : {}),
        ...(incoming.rtlMeta ? { rtlMeta: incoming.rtlMeta } : {}),
        updatedAt: nowIso,
      });

      nextById.set(mergedProject.id, mergedProject);
      upsertedProjects.push(mergedProject);
      updatedCount += 1;
    } else {
      const created = normalizeProject({
        ...incoming,
        pic: normPic,
        picKeys: [normPic],
        section: targetSection,
        year: targetYear,
        ippExcludedPics: undefined,
        updatedAt: nowIso,
      });
      nextById.set(created.id, created);
      upsertedProjects.push(created);
      addedCount += 1;
    }
  });

  const removedStaleIds: string[] = [];
  let excludedLegacyCount = 0;
  const importedIds = new Set(upsertedProjects.map((p) => p.id));

  existingCandidates.forEach((cand) => {
    if (matchedExistingIds.has(cand.id) || importedIds.has(cand.id)) return;
    const candPics =
      cand.picKeys && cand.picKeys.length > 0 ? cand.picKeys : extractPICs(cand.pic);
    if (!candPics.includes(normPic)) return;
    if (solePicOnly && !(candPics.length === 1 && candPics[0] === normPic)) return;
    const status = getEffectiveProjectStatus(cand);
    if (status !== 'Completed' && status !== 'Hold/Cancel') return;

    const isStaleSinglePicIppRow =
      (cand.id.startsWith(`ipp-${targetYear}-`) ||
        cand.id.startsWith(`ipp-sh-${targetYear}-`) ||
        cand.id.startsWith(`ipp-imp-${targetYear}-`) ||
        cand.id.startsWith(`ipp-npl-${targetYear}-`)) &&
      candPics.length === 1 &&
      candPics[0] === normPic;

    if (isStaleSinglePicIppRow) {
      nextById.delete(cand.id);
      removedStaleIds.push(cand.id);
      return;
    }

    if (solePicOnly) {
      // Never auto-exclude regular Tracker projects during Section Head import
      return;
    }

    const prevExcluded = Array.isArray(cand.ippExcludedPics)
      ? cand.ippExcludedPics.map((p) => p.trim().toUpperCase())
      : [];
    if (!prevExcluded.includes(normPic)) {
      const updatedLegacy = normalizeProject({
        ...cand,
        ippExcludedPics: [...prevExcluded, normPic],
        updatedAt: nowIso,
      });
      nextById.set(updatedLegacy.id, updatedLegacy);
      upsertedProjects.push(updatedLegacy);
      excludedLegacyCount += 1;
    }
  });

  return {
    mergedAllProjects: Array.from(nextById.values()),
    upsertedProjects,
    removedStaleIds,
    addedCount,
    updatedCount,
    excludedLegacyCount,
  };
}
