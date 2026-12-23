import {
  ActivityLogEntry,
  BackupRestoreOptions,
  EmployeeSupportData,
  EmployeeYearKPIDoc,
  HandoverResult,
  IPPImportPayload,
  IPPImportResultSummary,
  IPPImportScope,
  IPPProjectSyncMode,
  MonthData,
  PicProjectCounts,
  Project,
  RestoreMode,
  Section,
  SystemHealthStatus,
  UserAccount,
  WaReminderAckInfo,
  WorkSection,
  YearlyBackupPayload,
  YearsMetadataDoc,
  YearStatSummary,
} from '../types';
import {
  applySelectiveHubSync,
  attachKPISnapshotToMonths,
  stripKPISnapshotFromMonths,
} from '../ippReconcile';
import {
  applyExcelImport,
  applyYearlyBackup,
  countEmployeeYearKPIDocuments,
  countKPIEntriesForYear,
  deleteYearData,
  estimateYearStorageBytes,
  ExcelImportMode,
  extractPICs,
  extractYearFromDate,
  filterProjectsByYear,
  getAvailableYears,
  getEffectiveProjectStatus,
  getSupportMonthKey,
  normalizeProject,
  normalizeProjects,
} from '../utils';
import {
  USER_ACCOUNTS,
  applyProjectHandover,
  filterProjectsForUser,
  getUserByPicKey,
} from '../auth/users';

// V3 storage keys structured for 1:1 parity with Firestore collections:
// - projects/{projectId}        -> indexed by `year`, `section`, `picKeys[]`
// - kpi_yearly/{picKey}__{year} -> 1 doc per employee per year, indexed by `year`, `section`, `picKey` (92% fewer Firestore reads)
// - meta/years                  -> single lightweight doc for year selector & yearStats summaries (1 read total, zero collection scans)
// - meta/teamDirectory          -> single lightweight doc for all team accounts (1 read)
const PROJECTS_V3_KEY = 'rd_synergy_projects_v3';
const KPI_YEARLY_V3_KEY = 'rd_synergy_kpi_yearly_v3';
const META_YEARS_V1_KEY = 'rd_synergy_meta_years_v1';
const TEAM_DIRECTORY_V1_KEY = 'rd_synergy_team_directory_v1';
const CUSTOM_YEARS_KEY = 'rd_synergy_custom_years_v1';
const SELECTED_YEAR_KEY = 'rd_synergy_selected_year_v1';
const BACKUP_HISTORY_KEY = 'rd_synergy_backup_history_v1';
const ACTIVE_USER_KEY = 'rd_synergy_active_user_v1';
const MTPP_2026_V2_MIGRATED_KEY = 'rd_synergy_mtpp_2026_v2_migrated';
const MTPP_2026_V3_INIT_DATES_KEY = 'rd_synergy_mtpp_2026_v3_init_dates';

// Legacy v2 keys for automatic one-time migration
const LEGACY_PROJECTS_V2_KEY = 'rd_synergy_projects_v2';
const LEGACY_KPIS_V2_KEY = 'rd_synergy_manual_kpis_v2';

export interface ProjectQueryFilter {
  year?: string;
  user?: UserAccount;
}

export interface KPIQueryFilter {
  year?: string;
  /** Preferred Firestore filter for Section Head (avoids 30-item `in` query limit) */
  section?: Section;
  employeeKeys?: string[];
}

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SyncRevisions {
  revision: string;
  projectsRev: string;
  kpisRev: string;
  yearsRev: string;
  usersRev: string;
}

export interface WorkspaceBootstrapResult {
  authenticated: boolean;
  user: UserAccount | null;
  users?: UserAccount[];
  resolvedYear?: string;
  projects?: Project[];
  manualKPIs?: Record<string, EmployeeSupportData>;
  yearsMetadata?: YearsMetadataDoc;
  syncRevisions?: SyncRevisions;
  defaultPasswordConfigured?: boolean;
}

export interface DataStoreAdapter {
  // Query methods (mirrors Firestore where() queries — scoped by year & user)
  listProjects(filter?: ProjectQueryFilter): Promise<Project[]>;
  listKPIs(filter?: KPIQueryFilter): Promise<Record<string, EmployeeSupportData>>;
  listKPIDocs(filter?: KPIQueryFilter): Promise<EmployeeYearKPIDoc[]>;
  /** Reads lightweight `meta/years` doc (1 read total — NEVER scans projects/KPIs collections) */
  listAvailableYears(user?: UserAccount): Promise<string[]>;
  getYearsMetadata(options?: { light?: boolean }): Promise<YearsMetadataDoc>;
  /** Aggregates active & closed project counts per PIC across ALL years (use sparingly; prefer getPicProjectCounts for single member) */
  getAllProjectCountsByPic(): Promise<Record<string, PicProjectCounts>>;
  /** Quota-friendly targeted count for a single PIC across all years (maps to Firestore getCountFromServer) */
  getPicProjectCounts(picKey: string): Promise<PicProjectCounts>;
  /** Quota-friendly duplicate code validation across full dataset (maps to Firestore limit(1) query) */
  hasDuplicateProjectCode(
    kodeProject: string,
    section: Section,
    year: string,
    excludeId?: string
  ): Promise<boolean>;

  /** Single-request startup bootstrap (auth + users + scoped projects + KPIs + years + syncRevisions) */
  bootstrapWorkspace?(options?: {
    year?: string;
    optional?: boolean;
  }): Promise<WorkspaceBootstrapResult>;
  /** Quota-friendly revision watermark check (`GET /api/sync`) for auto-sync */
  getSyncRevision?(year?: string): Promise<string>;
  /** Granular year & domain-scoped sync watermarks (`GET /api/sync?year=...`) to avoid reloading untouched slices */
  getSyncRevisions?(year?: string): Promise<SyncRevisions>;
  /** Consumes the sync revision piggybacked on the most recent mutation response (avoids extra GET /api/sync round-trip) */
  consumeLatestMutationRevision?(): string | null;

  // Granular 1-write CRUD (NEVER overwrites whole collection in Firestore)
  createProject(project: Project): Promise<Project>;
  updateProject(
    project: Project,
    options?: { expectedUpdatedAt?: string; forceOverwrite?: boolean }
  ): Promise<Project>;
  deleteProject(projectId: string): Promise<void>;

  // Audit Trail & Admin System Monitoring
  listActivityLogs?(limit?: number): Promise<ActivityLogEntry[]>;
  getSystemStatus?(): Promise<SystemHealthStatus>;
  recordWaReminderAck?(weekKey: string, note?: string): Promise<WaReminderAckInfo>;

  // Granular 1-write KPI update (writes ONLY `${picKey}__${year}` doc)
  saveEmployeeMonthKPI(
    picKey: string,
    year: string,
    month: string,
    data: MonthData,
    section?: Section
  ): Promise<EmployeeYearKPIDoc>;

  // Batch operations (maps to Firestore writeBatch, max 500 ops/batch)
  addCustomYear(year: string): Promise<string[]>;
  deleteYear(year: string): Promise<{ removedProjects: number; removedKPIEntries: number }>;
  restoreYearlyBackup(
    payload: YearlyBackupPayload,
    mode: RestoreMode,
    options?: BackupRestoreOptions
  ): Promise<{ projects: Project[]; manualKPIs: Record<string, EmployeeSupportData> }>;
  importProjects(
    importedProjects: Project[],
    options: {
      mode: ExcelImportMode;
      section: WorkSection;
      year: string;
      linkToExistingMap?: Record<string, string>;
      deleteExistingIds?: string[];
    }
  ): Promise<{
    added: number;
    updated: number;
    total: number;
    removedGhostCount?: number;
    removedCount?: number;
  }>;
  importIPPData(payload: IPPImportPayload): Promise<IPPImportResultSummary>;
  /** Persists yearly JSON backup timestamps in shared backend metadata so backup status syncs across devices */
  recordBackupHistory?(year: string, availableYears?: string[]): Promise<Record<string, string>>;

  // Single-doc team directory (1 Firestore read for whole R&D department) & handover batch
  loadTeamDirectory(): UserAccount[];
  loadTeamDirectoryAsync(): Promise<UserAccount[]>;
  saveTeamDirectory(users: UserAccount[]): Promise<UserAccount[]>;
  handoverActiveProjects(
    fromPicKey: string,
    toPicKey: string,
    reason?: string
  ): Promise<HandoverResult>;

  // Synchronous local session & UI preference helpers
  loadCustomYears(): string[];
  loadSelectedYear(defaultYear?: string): string;
  persistSelectedYear(year: string): void;
  loadBackupHistory(): Record<string, string>;
  persistBackupHistory(history: Record<string, string>): void;
  loadCurrentUserId(): string | null;
  persistCurrentUserId(userId: string | null): void;
  downloadYearlyBackupJSON(payload: YearlyBackupPayload): string;
}

function getDefaultStorage(): StorageBackend {
  if (typeof localStorage !== 'undefined') {
    return localStorage;
  }
  const memory = new Map<string, string>();
  return {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => {
      memory.set(k, v);
    },
    removeItem: (k) => {
      memory.delete(k);
    },
  };
}

// Production seeds live strictly on the server (D1 / SQLite). Keeping the client fallback empty
// prevents Vite from bundling the 210+ KB mockProjects dataset into client dist/.
async function loadDefaultSeedProjects(): Promise<Project[]> {
  return [];
}

export const FIRESTORE_BATCH_LIMIT = 450;

/**
 * Splits bulk Firestore mutations into chunks <= 450 ops (safely below the 500-op writeBatch limit).
 */
export function chunkForBatch<T>(items: T[], chunkSize = FIRESTORE_BATCH_LIMIT): T[][] {
  const safeSize = Math.max(1, Math.min(500, Math.floor(chunkSize)));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

export function buildKPIDocId(picKey: string, year: string): string {
  return `${picKey.trim().toUpperCase()}__${year.trim()}`;
}

export function kpiDocsToRecord(
  docs: EmployeeYearKPIDoc[]
): Record<string, EmployeeSupportData> {
  const result: Record<string, EmployeeSupportData> = {};
  docs.forEach((doc) => {
    const emp = doc.picKey.trim().toUpperCase();
    if (!emp || !/^\d{4}$/.test(doc.year)) return;
    if (!result[emp]) result[emp] = {};
    Object.entries(doc.months || {}).forEach(([month, monthData]) => {
      result[emp][getSupportMonthKey(doc.year, month)] = monthData;
    });
  });
  return result;
}

export function recordToKPIDocs(
  manualKPIs: Record<string, EmployeeSupportData>,
  teamUsers: UserAccount[] = USER_ACCOUNTS
): Record<string, EmployeeYearKPIDoc> {
  const docs: Record<string, EmployeeYearKPIDoc> = {};
  const nowIso = new Date().toISOString();

  Object.entries(manualKPIs || {}).forEach(([rawEmp, empData]) => {
    const picKey = rawEmp.trim().toUpperCase();
    if (!picKey || !empData || typeof empData !== 'object') return;
    const matchedUser = getUserByPicKey(picKey, teamUsers);
    const resolvedSection = matchedUser?.section;

    Object.entries(empData).forEach(([monthKey, monthData]) => {
      const match = monthKey.match(/^(\d{4})-([A-Za-z]+)$/);
      if (!match || !monthData || typeof monthData !== 'object') return;
      const [, year, month] = match;
      const docId = buildKPIDocId(picKey, year);
      if (!docs[docId]) {
        docs[docId] = {
          id: docId,
          picKey,
          year,
          ...(resolvedSection ? { section: resolvedSection } : {}),
          months: {},
          updatedAt: nowIso,
        };
      }
      docs[docId].months[month] = monthData;
    });
  });

  return docs;
}

function computeSingleYearStat(
  year: string,
  allProjects: Project[],
  allKPIs: Record<string, EmployeeSupportData>
): YearStatSummary {
  const yearProjects = filterProjectsByYear(allProjects, year);
  const kpiDocCount = countEmployeeYearKPIDocuments(allKPIs, year);
  const kpiEntryCount = countKPIEntriesForYear(allKPIs, year);
  const { rawBytes, estimatedFirestoreBytes } = estimateYearStorageBytes(
    year,
    yearProjects,
    allKPIs
  );
  return {
    projectCount: yearProjects.length,
    kpiDocCount,
    kpiEntryCount,
    rawBytes,
    estimatedFirestoreBytes,
  };
}

/**
 * Factory for the localStorage-backed DataStore implementing the exact
 * Firebase Firestore-ready granular CRUD & query contract.
 *
 * When `explicitSeedProjects` is omitted, the 216 KB static MTPP seed dataset
 * is dynamically lazy-loaded ONLY on first empty-browser bootstrap or one-time migration.
 */
export function createLocalDataStore(
  storage: StorageBackend = getDefaultStorage(),
  explicitSeedProjects?: Project[]
): DataStoreAdapter {
  // In-memory cache avoids redundant JSON.parse + normalizeProject scans on every call
  let projectsCache: Record<string, Project> | null = null;
  let kpiDocsCache: Record<string, EmployeeYearKPIDoc> | null = null;
  let yearsMetaCache: YearsMetadataDoc | null = null;
  let teamDirectoryCache: UserAccount[] | null = null;

  const isDefaultSeedDataset =
    explicitSeedProjects === undefined ||
    explicitSeedProjects.some((p) => p.kodeProject === 'MTPP26-MTADD-01');

  async function resolveSeedProjects(): Promise<Project[]> {
    if (explicitSeedProjects !== undefined) {
      return explicitSeedProjects;
    }
    return loadDefaultSeedProjects();
  }

  async function readAllProjectsMapAsync(): Promise<Record<string, Project>> {
    if (projectsCache) return projectsCache;
    try {
      const rawV3 = storage.getItem(PROJECTS_V3_KEY);
      if (rawV3) {
        const parsed = JSON.parse(rawV3);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const normalized: Record<string, Project> = {};
          Object.entries(parsed).forEach(([id, proj]) => {
            if (proj && typeof proj === 'object') {
              normalized[id] = normalizeProject(proj as Project);
            }
          });

          // Safe one-time migration: upgrade old 115 MTPP 2026 seed to latest 142 MTPP 2026 dataset
          // while preserving all other sections (NPL/RTL/IMP/LAB/ADM), other years, and KPI quality fields.
          if (isDefaultSeedDataset && !storage.getItem(MTPP_2026_V2_MIGRATED_KEY)) {
            const freshSeed = await resolveSeedProjects();
            const existingList = Object.values(normalized);
            const existingByCode = new Map<string, Project>();
            existingList.forEach((p) => {
              existingByCode.set(p.kodeProject.trim().toUpperCase(), p);
            });

            const preservedOther = existingList.filter((p) => {
              const yr = extractYearFromDate(p.targetPenyelesaian) || p.year || '';
              return !(p.section === 'MTPP' && yr === '2026');
            });

            const upgradedMtpp = normalizeProjects(freshSeed).map((fresh) => {
              const prev = existingByCode.get(fresh.kodeProject.trim().toUpperCase());
              if (!prev) return fresh;
              return normalizeProject({
                ...fresh,
                benefitResult: fresh.benefitResult || prev.benefitResult,
                sensoricResult: fresh.sensoricResult || prev.sensoricResult,
                documentRevisions:
                  fresh.documentRevisions !== undefined
                    ? fresh.documentRevisions
                    : prev.documentRevisions,
              });
            });

            const migratedMap: Record<string, Project> = {};
            [...preservedOther, ...upgradedMtpp].forEach((p) => {
              migratedMap[p.id] = p;
            });
            writeAllProjectsMap(migratedMap);
            try {
              storage.setItem(MTPP_2026_V2_MIGRATED_KEY, '1');
              storage.setItem(MTPP_2026_V3_INIT_DATES_KEY, '1');
            } catch {
              // Ignore storage quota errors
            }
            return migratedMap;
          }

          // Non-destructive one-time hydration: attach pre-extend initialTargetDates to existing MTPP 2026 Extend projects
          if (isDefaultSeedDataset && !storage.getItem(MTPP_2026_V3_INIT_DATES_KEY)) {
            const freshSeed = await resolveSeedProjects();
            const seedInitByCode = new Map<string, Record<number, string>>();
            freshSeed.forEach((p) => {
              if (p.initialTargetDates && Object.keys(p.initialTargetDates).length > 0) {
                seedInitByCode.set(p.kodeProject.trim().toUpperCase(), p.initialTargetDates);
              }
            });
            let hydratedAny = false;
            Object.entries(normalized).forEach(([id, proj]) => {
              const seedInit = seedInitByCode.get(proj.kodeProject.trim().toUpperCase());
              if (
                seedInit &&
                !proj.initialTargetDates &&
                proj.extendHistory &&
                proj.extendHistory.length > 0
              ) {
                normalized[id] = { ...proj, initialTargetDates: { ...seedInit } };
                hydratedAny = true;
              }
            });
            if (hydratedAny) {
              writeAllProjectsMap(normalized);
            }
            try {
              storage.setItem(MTPP_2026_V3_INIT_DATES_KEY, '1');
            } catch {
              // Ignore storage quota errors
            }
          }

          projectsCache = normalized;
          return normalized;
        }
      }

      // One-time migration from legacy v2 array storage
      const rawV2 = storage.getItem(LEGACY_PROJECTS_V2_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const migrated: Record<string, Project> = {};
          normalizeProjects(parsed).forEach((p) => {
            migrated[p.id] = p;
          });
          writeAllProjectsMap(migrated);
          return migrated;
        }
      }
    } catch {
      // Fallback to normalized seed data
    }

    const seedProjects = await resolveSeedProjects();
    const seeded: Record<string, Project> = {};
    normalizeProjects(seedProjects).forEach((p) => {
      seeded[p.id] = p;
    });
    writeAllProjectsMap(seeded);
    if (isDefaultSeedDataset) {
      try {
        storage.setItem(MTPP_2026_V2_MIGRATED_KEY, '1');
        storage.setItem(MTPP_2026_V3_INIT_DATES_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    }
    return seeded;
  }

  function writeAllProjectsMap(map: Record<string, Project>): void {
    projectsCache = map;
    try {
      storage.setItem(PROJECTS_V3_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
  }

  function readAllKPIDocsMap(): Record<string, EmployeeYearKPIDoc> {
    if (kpiDocsCache) return kpiDocsCache;
    try {
      const rawV3 = storage.getItem(KPI_YEARLY_V3_KEY);
      if (rawV3) {
        const parsed = JSON.parse(rawV3);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const teamUsers = loadTeamDirectorySync();
          const hydrated: Record<string, EmployeeYearKPIDoc> = {};
          let addedSection = false;
          Object.entries(parsed as Record<string, EmployeeYearKPIDoc>).forEach(([id, doc]) => {
            if (!doc || typeof doc !== 'object') return;
            if (!doc.section) {
              const user = getUserByPicKey(doc.picKey, teamUsers);
              if (user?.section) {
                hydrated[id] = { ...doc, section: user.section };
                addedSection = true;
                return;
              }
            }
            hydrated[id] = doc;
          });
          if (addedSection) {
            writeAllKPIDocsMap(hydrated);
          } else {
            kpiDocsCache = hydrated;
          }
          return hydrated;
        }
      }

      // One-time migration from legacy v2 flat month-keyed KPI storage
      const rawV2 = storage.getItem(LEGACY_KPIS_V2_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const migrated = recordToKPIDocs(
            parsed as Record<string, EmployeeSupportData>,
            loadTeamDirectorySync()
          );
          writeAllKPIDocsMap(migrated);
          return migrated;
        }
      }
    } catch {
      // Fallback to empty map
    }
    kpiDocsCache = {};
    return kpiDocsCache;
  }

  function writeAllKPIDocsMap(map: Record<string, EmployeeYearKPIDoc>): void {
    kpiDocsCache = map;
    try {
      storage.setItem(KPI_YEARLY_V3_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage errors
    }
  }

  function loadCustomYearsSync(): string[] {
    if (yearsMetaCache) return yearsMetaCache.customYears;
    try {
      const rawMeta = storage.getItem(META_YEARS_V1_KEY);
      if (rawMeta) {
        const parsed = JSON.parse(rawMeta) as Partial<YearsMetadataDoc>;
        if (Array.isArray(parsed.customYears)) {
          return parsed.customYears.filter(
            (y): y is string => typeof y === 'string' && /^\d{4}$/.test(y)
          );
        }
      }
      const raw = storage.getItem(CUSTOM_YEARS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((y): y is string => typeof y === 'string' && /^\d{4}$/.test(y));
        }
      }
    } catch {
      // Fallback to empty array
    }
    return [];
  }

  function persistCustomYearsSync(years: string[]): void {
    try {
      storage.setItem(CUSTOM_YEARS_KEY, JSON.stringify(years));
    } catch {
      // Ignore storage errors
    }
  }

  function persistYearsMetaSync(meta: YearsMetadataDoc): YearsMetadataDoc {
    const cleanYears = Array.from(
      new Set(meta.years.filter((y) => typeof y === 'string' && /^\d{4}$/.test(y)))
    ).sort();
    const cleanCustom = Array.from(
      new Set(meta.customYears.filter((y) => typeof y === 'string' && /^\d{4}$/.test(y)))
    ).sort();
    const finalYears = cleanYears.length > 0 ? cleanYears : [String(new Date().getFullYear())];
    const cleanStats: Record<string, YearStatSummary> = {};
    if (meta.yearStats) {
      finalYears.forEach((yr) => {
        if (meta.yearStats?.[yr]) {
          cleanStats[yr] = meta.yearStats[yr];
        }
      });
    }
    const normalized: YearsMetadataDoc = {
      years: finalYears,
      customYears: cleanCustom,
      ...(Object.keys(cleanStats).length > 0 ? { yearStats: cleanStats } : {}),
      updatedAt: meta.updatedAt || new Date().toISOString(),
    };
    yearsMetaCache = normalized;
    persistCustomYearsSync(normalized.customYears);
    try {
      storage.setItem(META_YEARS_V1_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage errors
    }
    return normalized;
  }

  function buildYearStatsMap(
    years: string[],
    projects: Project[],
    kpis: Record<string, EmployeeSupportData>
  ): Record<string, YearStatSummary> {
    const stats: Record<string, YearStatSummary> = {};
    years.forEach((yr) => {
      stats[yr] = computeSingleYearStat(yr, projects, kpis);
    });
    return stats;
  }

  /**
   * Reads lightweight `meta/years` doc (1 single read).
   * Bootstraps once from existing projects/KPIs ONLY if `meta/years` or `yearStats` does not exist yet.
   */
  async function readYearsMetaAsync(): Promise<YearsMetadataDoc> {
    if (yearsMetaCache && yearsMetaCache.yearStats) return yearsMetaCache;
    try {
      const raw = storage.getItem(META_YEARS_V1_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<YearsMetadataDoc>;
        if (Array.isArray(parsed.years) && parsed.years.length > 0) {
          const years = Array.from(
            new Set(
              parsed.years.filter((y): y is string => typeof y === 'string' && /^\d{4}$/.test(y))
            )
          ).sort();
          const customYears = Array.isArray(parsed.customYears)
            ? Array.from(
                new Set(
                  parsed.customYears.filter(
                    (y): y is string => typeof y === 'string' && /^\d{4}$/.test(y)
                  )
                )
              ).sort()
            : loadCustomYearsSync();

          if (parsed.yearStats && typeof parsed.yearStats === 'object') {
            yearsMetaCache = {
              years,
              customYears,
              yearStats: parsed.yearStats,
              updatedAt:
                typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
            };
            return yearsMetaCache;
          }

          // One-time upgrade of legacy meta/years doc to attach yearStats
          const projects = Object.values(await readAllProjectsMapAsync());
          const kpis = kpiDocsToRecord(Object.values(readAllKPIDocsMap()));
          return persistYearsMetaSync({
            years,
            customYears,
            yearStats: buildYearStatsMap(years, projects, kpis),
            updatedAt: new Date().toISOString(),
          });
        }
      }
    } catch {
      // Fallback to one-time bootstrap below
    }

    const projects = Object.values(await readAllProjectsMapAsync());
    const kpis = kpiDocsToRecord(Object.values(readAllKPIDocsMap()));
    const customYears = loadCustomYearsSync();
    const derivedYears = getAvailableYears(projects, customYears, kpis);
    return persistYearsMetaSync({
      years: derivedYears,
      customYears,
      yearStats: buildYearStatsMap(derivedYears, projects, kpis),
      updatedAt: new Date().toISOString(),
    });
  }

  /**
   * O(1) incremental delta update for `meta/years` — ZERO full collection scans.
   * Mirrors Firestore `FieldValue.increment()` / lightweight summary patch ONLY when counts
   * actually change (create/delete/year-move/new KPI doc), NEVER on normal field edits.
   */
  async function applyYearStatsDelta(
    deltas: Record<
      string,
      { projectDelta?: number; kpiDocDelta?: number; kpiEntryDelta?: number; byteDelta?: number }
    >,
    options: { addAsCustom?: boolean } = {}
  ): Promise<YearsMetadataDoc> {
    const validEntries = Object.entries(deltas).filter(([yr]) => /^\d{4}$/.test(yr));
    const current = await readYearsMetaAsync();
    if (validEntries.length === 0) return current;

    let changed = false;
    const nextYearsSet = new Set(current.years);
    const nextCustomSet = new Set(current.customYears);
    const nextStats: Record<string, YearStatSummary> = { ...(current.yearStats || {}) };

    validEntries.forEach(([yr, delta]) => {
      const hasNumericDelta =
        Boolean(delta.projectDelta) ||
        Boolean(delta.kpiDocDelta) ||
        Boolean(delta.kpiEntryDelta) ||
        Boolean(delta.byteDelta);
      const isNewYear = !nextYearsSet.has(yr);
      const isNewCustom = Boolean(options.addAsCustom && !nextCustomSet.has(yr));

      if (!hasNumericDelta && !isNewYear && !isNewCustom) {
        return;
      }

      changed = true;
      nextYearsSet.add(yr);
      if (options.addAsCustom) nextCustomSet.add(yr);

      const prev: YearStatSummary = nextStats[yr] || {
        projectCount: 0,
        kpiDocCount: 0,
        kpiEntryCount: 0,
        rawBytes: 0,
        estimatedFirestoreBytes: 0,
      };
      const byteDelta = delta.byteDelta || 0;
      const estimatedFirestoreDelta = Math.round(byteDelta * 1.35);
      nextStats[yr] = {
        projectCount: Math.max(0, prev.projectCount + (delta.projectDelta || 0)),
        kpiDocCount: Math.max(0, prev.kpiDocCount + (delta.kpiDocDelta || 0)),
        kpiEntryCount: Math.max(0, prev.kpiEntryCount + (delta.kpiEntryDelta || 0)),
        rawBytes: Math.max(0, prev.rawBytes + byteDelta),
        estimatedFirestoreBytes: Math.max(
          0,
          prev.estimatedFirestoreBytes + estimatedFirestoreDelta
        ),
      };
    });

    if (!changed) return current;

    return persistYearsMetaSync({
      years: Array.from(nextYearsSet).sort(),
      customYears: Array.from(nextCustomSet).sort(),
      yearStats: nextStats,
      updatedAt: new Date().toISOString(),
    });
  }

  async function rebuildYearsMetaFromCurrentData(
    customYearsOverride?: string[]
  ): Promise<YearsMetadataDoc> {
    const projects = Object.values(await readAllProjectsMapAsync());
    const kpis = kpiDocsToRecord(Object.values(readAllKPIDocsMap()));
    const customYears = customYearsOverride ?? loadCustomYearsSync();
    const years = getAvailableYears(projects, customYears, kpis);
    return persistYearsMetaSync({
      years,
      customYears,
      yearStats: buildYearStatsMap(years, projects, kpis),
      updatedAt: new Date().toISOString(),
    });
  }

  /**
   * Targeted single-year recomputation for `meta/years` — avoids scanning untouched years
   * on `deleteYear`, `importProjects`, and single-year `restoreYearlyBackup`.
   * Ready for 1:1 Firestore migration using `where('year', '==', yr)` queries only.
   */
  async function recomputeYearStatsForYears(
    yearsToRecompute: string[],
    options: { removeYears?: string[]; customYearsOverride?: string[] } = {}
  ): Promise<YearsMetadataDoc> {
    const current = await readYearsMetaAsync();
    const nextYearsSet = new Set(current.years);
    const nextCustomSet = new Set(options.customYearsOverride ?? current.customYears);
    const nextStats: Record<string, YearStatSummary> = { ...(current.yearStats || {}) };

    (options.removeYears || []).forEach((rawYr) => {
      const yr = rawYr.trim();
      if (!yr) return;
      nextYearsSet.delete(yr);
      nextCustomSet.delete(yr);
      delete nextStats[yr];
    });

    const validTargets = Array.from(
      new Set(yearsToRecompute.map((y) => y.trim()).filter((y) => /^\d{4}$/.test(y)))
    );

    if (validTargets.length > 0) {
      const allProjects = Object.values(await readAllProjectsMapAsync());
      const allKpiDocs = Object.values(readAllKPIDocsMap());

      for (const yr of validTargets) {
        const yrProjects = filterProjectsByYear(allProjects, yr);
        const yrKpiDocs = allKpiDocs.filter((d) => d.year === yr);
        const yrKpis = kpiDocsToRecord(yrKpiDocs);
        const yrStatMap = buildYearStatsMap([yr], yrProjects, yrKpis);
        nextStats[yr] = yrStatMap[yr];
        nextYearsSet.add(yr);
      }
    }

    if (nextYearsSet.size === 0) {
      const fallbackYear = String(new Date().getFullYear());
      nextYearsSet.add(fallbackYear);
      nextCustomSet.add(fallbackYear);
      if (!nextStats[fallbackYear]) {
        nextStats[fallbackYear] = {
          projectCount: 0,
          kpiDocCount: 0,
          kpiEntryCount: 0,
          rawBytes: 0,
          estimatedFirestoreBytes: 0,
        };
      }
    }

    return persistYearsMetaSync({
      years: Array.from(nextYearsSet).sort(),
      customYears: Array.from(nextCustomSet).sort(),
      yearStats: nextStats,
      updatedAt: new Date().toISOString(),
    });
  }

  function loadTeamDirectorySync(): UserAccount[] {
    if (teamDirectoryCache) return teamDirectoryCache;
    try {
      const raw = storage.getItem(TEAM_DIRECTORY_V1_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          let didMigrate = false;
          const seedById = new Map(USER_ACCOUNTS.map((s) => [s.id, s]));
          const normalized: UserAccount[] = parsed.map((u: UserAccount) => {
            const seed = seedById.get(u.id);
            const base: UserAccount = {
              ...u,
              status: u.status === 'inactive' ? 'inactive' : 'active',
            };
            // Non-destructive backfill of default NIK (and legacy default Yudi title) for cached directories
            if (seed?.nik && !base.nik) {
              didMigrate = true;
              base.nik = seed.nik;
            }
            if (base.id === 'yudi' && base.title === 'PIC · MTPP' && seed?.title) {
              didMigrate = true;
              base.title = seed.title;
            }
            if (base.id === 'yudi' && base.fullName === 'Yudi' && seed?.fullName) {
              didMigrate = true;
              base.fullName = seed.fullName;
            }
            if (base.id === 'melia-trirachma') {
              if (base.fullName === 'Melia Trirachma' && seed?.fullName) {
                didMigrate = true;
                base.fullName = seed.fullName;
              }
              if (
                (base.title === 'MTPP Section Head' || base.title === 'Section Head · MTPP') &&
                seed?.title
              ) {
                didMigrate = true;
                base.title = seed.title;
              }
            }
            if (base.id === 'rubi') {
              if (base.fullName === 'Rubi' && seed?.fullName) {
                didMigrate = true;
                base.fullName = seed.fullName;
              }
              if (
                (base.title === 'PIC 2 · IMP' || base.title === 'PIC · IMP') &&
                seed?.title
              ) {
                didMigrate = true;
                base.title = seed.title;
              }
            }
            // Safe one-time migration: move Radit (Admin R&D) from legacy section 'All' to dedicated Section 'ADM'
            if (base.id === 'radit' && base.role === 'Admin R&D' && base.section === 'All') {
              didMigrate = true;
              return {
                ...base,
                section: 'ADM',
                title: base.title === 'Admin R&D' ? 'Admin R&D · ADM' : base.title,
              };
            }
            return base;
          });
          // Safely merge newly added seed accounts (e.g. LAB & ADM) without touching existing edits/resignations
          const existingIds = new Set(normalized.map((u) => u.id));
          const existingPicKeys = new Set(
            normalized.map((u) => u.picKey.trim().toUpperCase())
          );
          const missingSeeds = USER_ACCOUNTS.filter(
            (seed) =>
              !existingIds.has(seed.id) &&
              !existingPicKeys.has(seed.picKey.trim().toUpperCase())
          ).map((u) => ({ ...u, status: u.status || ('active' as const) }));

          if (missingSeeds.length > 0 || didMigrate) {
            const merged = [...normalized, ...missingSeeds];
            persistTeamDirectorySync(merged);
            return merged;
          }
          teamDirectoryCache = normalized;
          return normalized;
        }
      }
    } catch {
      // Fallback to default seed directory
    }
    teamDirectoryCache = USER_ACCOUNTS.map((u) => ({ ...u, status: u.status || 'active' }));
    return teamDirectoryCache;
  }

  function persistTeamDirectorySync(users: UserAccount[]): void {
    teamDirectoryCache = users;
    try {
      storage.setItem(TEAM_DIRECTORY_V1_KEY, JSON.stringify(users));
    } catch {
      // Ignore storage errors
    }
  }

  return {
    async listProjects(filter: ProjectQueryFilter = {}): Promise<Project[]> {
      let list = Object.values(await readAllProjectsMapAsync());

      if (filter.year && filter.year !== 'All') {
        const targetYear = filter.year.trim();
        list = list.filter(
          (p) => (p.year || extractYearFromDate(p.targetPenyelesaian)) === targetYear
        );
      }

      if (filter.user) {
        list = filterProjectsForUser(list, filter.user);
      }

      return list;
    },

    async listKPIDocs(filter: KPIQueryFilter = {}): Promise<EmployeeYearKPIDoc[]> {
      let docs = Object.values(readAllKPIDocsMap());

      if (filter.year && filter.year !== 'All') {
        const targetYear = filter.year.trim();
        docs = docs.filter((d) => d.year === targetYear);
      }

      if (filter.section && filter.section !== 'All') {
        const teamUsers = loadTeamDirectorySync();
        docs = docs.filter((d) => {
          const docSec = d.section || getUserByPicKey(d.picKey, teamUsers)?.section;
          return docSec === filter.section;
        });
      }

      if (filter.employeeKeys && filter.employeeKeys.length > 0) {
        const allowed = new Set(filter.employeeKeys.map((k) => k.trim().toUpperCase()));
        docs = docs.filter((d) => allowed.has(d.picKey.trim().toUpperCase()));
      }

      return docs;
    },

    async listKPIs(filter: KPIQueryFilter = {}): Promise<Record<string, EmployeeSupportData>> {
      const docs = await this.listKPIDocs(filter);
      return kpiDocsToRecord(docs);
    },

    async getYearsMetadata(): Promise<YearsMetadataDoc> {
      return readYearsMetaAsync();
    },

    async listAvailableYears(_user?: UserAccount): Promise<string[]> {
      const meta = await readYearsMetaAsync();
      return [...meta.years];
    },

    async getAllProjectCountsByPic(): Promise<Record<string, PicProjectCounts>> {
      const allProjects = Object.values(await readAllProjectsMapAsync());
      const counts: Record<string, PicProjectCounts> = {};
      allProjects.forEach((p) => {
        const eff = getEffectiveProjectStatus(p);
        const isClosed = eff === 'Completed' || eff === 'Hold/Cancel';
        const keys = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
        keys.forEach((rawKey) => {
          const pk = rawKey.trim().toUpperCase();
          if (!pk || pk === 'TBD') return;
          if (!counts[pk]) counts[pk] = { active: 0, closed: 0 };
          if (isClosed) counts[pk].closed += 1;
          else counts[pk].active += 1;
        });
      });
      return counts;
    },

    async getPicProjectCounts(picKey: string): Promise<PicProjectCounts> {
      const target = picKey.trim().toUpperCase();
      if (!target || target === 'TBD') return { active: 0, closed: 0 };
      const allProjects = Object.values(await readAllProjectsMapAsync());
      let active = 0;
      let closed = 0;
      allProjects.forEach((p) => {
        const keys = p.picKeys && p.picKeys.length > 0 ? p.picKeys : extractPICs(p.pic);
        if (!keys.includes(target)) return;
        const eff = getEffectiveProjectStatus(p);
        if (eff === 'Completed' || eff === 'Hold/Cancel') closed += 1;
        else active += 1;
      });
      return { active, closed };
    },

    async hasDuplicateProjectCode(
      kodeProject: string,
      section: Section,
      year: string,
      excludeId?: string
    ): Promise<boolean> {
      const cleanCode = kodeProject.trim().toUpperCase();
      const cleanYear = year.trim();
      if (!cleanCode) return false;
      const allProjects = Object.values(await readAllProjectsMapAsync());
      return allProjects.some((p) => {
        if (excludeId && p.id === excludeId) return false;
        if (p.kodeProject.trim().toUpperCase() !== cleanCode) return false;
        if (section !== 'All' && p.section !== section) return false;
        if (cleanYear && cleanYear !== 'All') {
          const projYear = p.year || extractYearFromDate(p.targetPenyelesaian);
          if (projYear && projYear !== cleanYear) return false;
        }
        return true;
      });
    },

    async createProject(project: Project): Promise<Project> {
      const normalized: Project = {
        ...normalizeProject(project),
        updatedAt: new Date().toISOString(),
      };
      const current = await readAllProjectsMapAsync();
      const map = { ...current, [normalized.id]: normalized };
      writeAllProjectsMap(map);
      if (normalized.year) {
        const approxBytes = new Blob([JSON.stringify(normalized)]).size * 2;
        await applyYearStatsDelta({
          [normalized.year]: { projectDelta: 1, byteDelta: approxBytes },
        });
      }
      return normalized;
    },

    async updateProject(
      project: Project,
      _options?: { expectedUpdatedAt?: string; forceOverwrite?: boolean }
    ): Promise<Project> {
      const normalized: Project = {
        ...normalizeProject(project),
        updatedAt: new Date().toISOString(),
      };
      const current = await readAllProjectsMapAsync();
      const prevProject = current[normalized.id];
      const prevYear = prevProject?.year || '';
      const nextYear = normalized.year || '';
      const map = { ...current, [normalized.id]: normalized };
      writeAllProjectsMap(map);

      // Quota optimization: ZERO meta/years reads or writes when project stays in the same year!
      if (prevYear !== nextYear) {
        const approxBytes = new Blob([JSON.stringify(normalized)]).size * 2;
        const deltas: Record<string, { projectDelta?: number; byteDelta?: number }> = {};
        if (prevYear) {
          deltas[prevYear] = { projectDelta: -1, byteDelta: -approxBytes };
        }
        if (nextYear) {
          deltas[nextYear] = { projectDelta: 1, byteDelta: approxBytes };
        }
        await applyYearStatsDelta(deltas);
      }
      return normalized;
    },

    async deleteProject(projectId: string): Promise<void> {
      const current = await readAllProjectsMapAsync();
      if (projectId in current) {
        const prevProject = current[projectId];
        const prevYear = prevProject?.year || '';
        const approxBytes = new Blob([JSON.stringify(prevProject)]).size * 2;
        const map = { ...current };
        delete map[projectId];
        writeAllProjectsMap(map);
        if (prevYear) {
          await applyYearStatsDelta({
            [prevYear]: { projectDelta: -1, byteDelta: -approxBytes },
          });
        }
      }
    },

    async saveEmployeeMonthKPI(
      picKey: string,
      year: string,
      month: string,
      data: MonthData,
      section?: Section
    ): Promise<EmployeeYearKPIDoc> {
      const cleanEmp = picKey.trim().toUpperCase();
      const cleanYear = year.trim();
      const docId = buildKPIDocId(cleanEmp, cleanYear);
      const currentMap = readAllKPIDocsMap();
      const existing = currentMap[docId];
      const isNewDoc = !existing;
      const isNewMonthEntry = !existing?.months?.[month];
      const resolvedSection =
        section ||
        existing?.section ||
        getUserByPicKey(cleanEmp, loadTeamDirectorySync())?.section;
      const nextDoc: EmployeeYearKPIDoc = {
        id: docId,
        picKey: cleanEmp,
        year: cleanYear,
        ...(resolvedSection ? { section: resolvedSection } : {}),
        months: {
          ...(existing?.months || {}),
          [month]: data,
        },
        updatedAt: new Date().toISOString(),
      };
      const map = { ...currentMap, [docId]: nextDoc };
      writeAllKPIDocsMap(map);

      // Quota optimization: only touch meta/years when a NEW employee-year doc or NEW month entry is added
      if (isNewDoc || isNewMonthEntry) {
        const byteDelta = new Blob([JSON.stringify(data)]).size * 2;
        await applyYearStatsDelta({
          [cleanYear]: {
            kpiDocDelta: isNewDoc ? 1 : 0,
            kpiEntryDelta: isNewMonthEntry ? 1 : 0,
            byteDelta,
          },
        });
      }
      return nextDoc;
    },

    async addCustomYear(year: string): Promise<string[]> {
      const trimmed = year.trim();
      const meta = await applyYearStatsDelta({ [trimmed]: {} }, { addAsCustom: true });
      return [...meta.customYears];
    },

    async deleteYear(
      year: string
    ): Promise<{ removedProjects: number; removedKPIEntries: number }> {
      const allProjects = Object.values(await readAllProjectsMapAsync());
      const allKPIs = kpiDocsToRecord(Object.values(readAllKPIDocsMap()));
      const result = deleteYearData(allProjects, allKPIs, year);

      const nextProjectsMap: Record<string, Project> = {};
      result.projects.forEach((p) => {
        nextProjectsMap[p.id] = normalizeProject(p);
      });
      writeAllProjectsMap(nextProjectsMap);

      const nextKPIsMap = recordToKPIDocs(result.manualKPIs, loadTeamDirectorySync());
      writeAllKPIDocsMap(nextKPIsMap);

      const nextCustomYears = loadCustomYearsSync().filter((y) => y !== year.trim());
      await recomputeYearStatsForYears([], {
        removeYears: [year.trim()],
        customYearsOverride: nextCustomYears,
      });

      return {
        removedProjects: result.removedProjects,
        removedKPIEntries: result.removedKPIEntries,
      };
    },

    async restoreYearlyBackup(
      payload: YearlyBackupPayload,
      mode: RestoreMode,
      options?: BackupRestoreOptions
    ): Promise<{ projects: Project[]; manualKPIs: Record<string, EmployeeSupportData> }> {
      const currentProjects = Object.values(await readAllProjectsMapAsync());
      const currentKPIs = kpiDocsToRecord(Object.values(readAllKPIDocsMap()));
      const next = applyYearlyBackup(currentProjects, currentKPIs, payload, mode, options);

      const nextProjectsMap: Record<string, Project> = {};
      next.projects.forEach((p) => {
        const normalized = normalizeProject(p);
        nextProjectsMap[normalized.id] = normalized;
      });
      writeAllProjectsMap(nextProjectsMap);
      writeAllKPIDocsMap(recordToKPIDocs(next.manualKPIs, loadTeamDirectorySync()));

      const currentCustom = loadCustomYearsSync();
      const nextCustom =
        payload.year !== 'All' &&
        /^\d{4}$/.test(payload.year) &&
        !currentCustom.includes(payload.year)
          ? [...currentCustom, payload.year].sort()
          : currentCustom;

      if (payload.year !== 'All' && /^\d{4}$/.test(payload.year)) {
        await recomputeYearStatsForYears([payload.year], {
          customYearsOverride: nextCustom,
        });
      } else {
        await rebuildYearsMetaFromCurrentData(nextCustom);
      }

      return {
        projects: filterProjectsByYear(next.projects, 'All'),
        manualKPIs: next.manualKPIs,
      };
    },

    async importProjects(
      importedProjects: Project[],
      options: {
        mode: ExcelImportMode;
        section: WorkSection;
        year: string;
        linkToExistingMap?: Record<string, string>;
        deleteExistingIds?: string[];
      }
    ): Promise<{
      added: number;
      updated: number;
      total: number;
      removedGhostCount?: number;
      removedCount?: number;
    }> {
      const currentProjects = Object.values(await readAllProjectsMapAsync());
      const result = applyExcelImport(currentProjects, importedProjects, options);

      const nextProjectsMap: Record<string, Project> = {};
      result.projects.forEach((p) => {
        const normalized = normalizeProject(p);
        nextProjectsMap[normalized.id] = normalized;
      });
      writeAllProjectsMap(nextProjectsMap);

      const currentCustom = loadCustomYearsSync();
      const nextCustom =
        options.year && /^\d{4}$/.test(options.year) && !currentCustom.includes(options.year)
          ? [...currentCustom, options.year].sort()
          : currentCustom;

      const affectedYears = Array.from(
        new Set(
          [
            options.year,
            ...importedProjects.map((p) => extractYearFromDate(p.targetPenyelesaian) || p.year || ''),
          ].filter((yr) => /^\d{4}$/.test(yr))
        )
      );
      if (affectedYears.length > 0) {
        await recomputeYearStatsForYears(affectedYears, {
          customYearsOverride: nextCustom,
        });
      } else {
        await rebuildYearsMetaFromCurrentData(nextCustom);
      }

      return {
        added: result.added,
        updated: result.updated,
        total: importedProjects.length,
        removedGhostCount: result.removedGhostIds.length,
        removedCount: result.removedIds.length,
      };
    },

    async importIPPData(payload: IPPImportPayload): Promise<IPPImportResultSummary> {
      const cleanPic = payload.picKey.trim().toUpperCase();
      const cleanYear = payload.year.trim();
      const importScope: IPPImportScope =
        payload.importScope === 'section-head'
          ? 'section-head'
          : payload.importScope === 'imp-staff'
            ? 'imp-staff'
            : payload.importScope === 'rtl-staff'
              ? 'rtl-staff'
              : payload.importScope === 'rtl-section-head'
                ? 'rtl-section-head'
                : payload.importScope === 'npl-staff'
                  ? 'npl-staff'
                  : 'staff';
      const isSectionHeadScope =
        importScope === 'section-head' || importScope === 'rtl-section-head';
      const isImpStaffScope = importScope === 'imp-staff';
      const isNplStaffScope = importScope === 'npl-staff';
      const projectSyncMode: IPPProjectSyncMode =
        payload.projectSyncMode === 'kpi-snapshot'
          ? 'kpi-snapshot'
          : payload.projectSyncMode === 'sync-selected'
            ? 'sync-selected'
            : 'kpi-only';

      let addedCount = 0;
      let updatedCount = 0;
      let excludedLegacyCount = 0;
      let removedStaleCount = 0;

      if (projectSyncMode === 'sync-selected') {
        const currentProjects = Object.values(await readAllProjectsMapAsync());
        const selectedProjects = payload.selectedHubSyncProjects ?? payload.projects;
        const syncResult = applySelectiveHubSync(currentProjects, selectedProjects, {
          picKey: cleanPic,
          section: payload.section,
          year: cleanYear,
          solePicOnly: isSectionHeadScope,
          hubLinkMap: payload.hubLinkMap,
          removeHubProjectIds: payload.removeHubProjectIds,
          excludeHubProjectIds: payload.excludeHubProjectIds,
        });

        const nextProjectsMap: Record<string, Project> = {};
        syncResult.mergedAllProjects.forEach((p) => {
          const normalized = normalizeProject(p);
          nextProjectsMap[normalized.id] = normalized;
        });
        writeAllProjectsMap(nextProjectsMap);
        addedCount = syncResult.addedCount;
        updatedCount = syncResult.updatedCount;
        excludedLegacyCount = syncResult.excludedLegacyCount;
        removedStaleCount = syncResult.removedStaleIds.length;
      }

      const kpiMap = readAllKPIDocsMap();
      const docId = buildKPIDocId(cleanPic, cleanYear);
      const existingDoc = kpiMap[docId];
      const baseMonths: Record<string, MonthData> = {};
      let kaizenCount = 0;
      let slaCount = 0;
      let costTrialTotal = 0;
      let shProjectCostCount = 0;
      let shReportingSkillCount = 0;
      let shAlignmentCount = 0;
      let impSensoryCount = 0;
      let impReportDocCount = 0;
      let nplRecommendationCount = 0;
      let nplLaunchCount = 0;

      Object.entries(payload.months || {}).forEach(([monthName, mData]) => {
        const existingMonth = existingDoc?.months?.[monthName];
        const finalBehavior = payload.preserveExistingBehavior
          ? existingMonth?.behavior || { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 }
          : mData.behavior || { resp: 0, pos: 0, exc: 0, compas: 0, team: 0 };
        baseMonths[monthName] = {
          ...mData,
          behavior: finalBehavior,
        };
        kaizenCount += (mData.kaizenEntries || []).length;
        slaCount += (mData.slaEntries || []).length;
        (mData.costTrials || []).forEach((ct) => {
          (ct.materials || []).forEach((m) => {
            costTrialTotal += Number(m.totalPrice || 0);
          });
        });
        if (mData.sectionHead) {
          shProjectCostCount += (mData.sectionHead.projectCostItems || []).length;
          shReportingSkillCount += (mData.sectionHead.reportingSkillEntries || []).length;
          shAlignmentCount += (mData.sectionHead.alignmentEntries || []).length;
        }
        if (mData.impStaff) {
          impSensoryCount += (mData.impStaff.sensoryEntries || []).length;
          impReportDocCount += (mData.impStaff.reportAccuracyEntries || []).length;
        }
        if (mData.nplStaff) {
          nplRecommendationCount += (mData.nplStaff.recommendations || []).length;
          nplLaunchCount += (mData.nplStaff.launchEntries || []).length;
          (mData.nplStaff.costTrialForms || []).forEach((form) => {
            (form.rows || []).forEach((r) => {
              if (Number.isFinite(Number(r.cost))) {
                costTrialTotal += Number(r.cost || 0);
              }
            });
          });
        }
      });

      const nowIso = new Date().toISOString();
      const nextMonths =
        projectSyncMode === 'kpi-snapshot'
          ? attachKPISnapshotToMonths(baseMonths, payload.projects, {
              sourceFileName: payload.sourceFileName,
              importedAt: nowIso,
              importScope,
            })
          : stripKPISnapshotFromMonths(baseMonths);

      kpiMap[docId] = {
        id: docId,
        picKey: cleanPic,
        year: cleanYear,
        section: payload.section,
        months: nextMonths,
        updatedAt: nowIso,
      };
      writeAllKPIDocsMap(kpiMap);
      await recomputeYearStatsForYears([cleanYear]);

      return {
        picKey: cleanPic,
        year: cleanYear,
        section: payload.section,
        importScope,
        projectSyncMode,
        projectsAdded: addedCount,
        projectsUpdated: updatedCount,
        projectsExcludedLegacy: excludedLegacyCount,
        projectsRemovedStale: removedStaleCount,
        snapshotProjectCount: projectSyncMode === 'kpi-snapshot' ? payload.projects.length : 0,
        totalImportedProjects: payload.projects.length,
        monthsUpdated: Object.keys(nextMonths).length,
        kaizenCount,
        slaCount,
        costTrialTotal: Math.round(costTrialTotal),
        behaviorPreserved: Boolean(payload.preserveExistingBehavior),
        ...(isSectionHeadScope
          ? { shProjectCostCount, shReportingSkillCount, shAlignmentCount }
          : {}),
        ...(isImpStaffScope ? { impSensoryCount, impReportDocCount } : {}),
        ...(isNplStaffScope ? { nplRecommendationCount, nplLaunchCount } : {}),
      };
    },

    loadTeamDirectory: loadTeamDirectorySync,

    async loadTeamDirectoryAsync(): Promise<UserAccount[]> {
      return loadTeamDirectorySync();
    },

    async saveTeamDirectory(users: UserAccount[]): Promise<UserAccount[]> {
      const previous = loadTeamDirectorySync();
      const prevSectionByPic = new Map<string, Section>();
      previous.forEach((u) => {
        prevSectionByPic.set(u.picKey.trim().toUpperCase(), u.section);
      });

      const normalized = users.map((u) => ({
        ...u,
        picKey: u.picKey.trim().toUpperCase(),
        status: u.status === 'inactive' ? ('inactive' as const) : ('active' as const),
      }));
      persistTeamDirectorySync(normalized);

      // Keep `kpi_yearly` docs' indexed `section` synced when a staff member moves section
      const changedSections = new Map<string, Section>();
      normalized.forEach((u) => {
        const prevSec = prevSectionByPic.get(u.picKey);
        if (prevSec && prevSec !== u.section) {
          changedSections.set(u.picKey, u.section);
        }
      });

      if (changedSections.size > 0) {
        const kpiMap = readAllKPIDocsMap();
        let mutated = false;
        const nextKpiMap: Record<string, EmployeeYearKPIDoc> = { ...kpiMap };
        Object.entries(kpiMap).forEach(([docId, doc]) => {
          const nextSec = changedSections.get(doc.picKey.trim().toUpperCase());
          if (nextSec && doc.section !== nextSec) {
            nextKpiMap[docId] = {
              ...doc,
              section: nextSec,
              updatedAt: new Date().toISOString(),
            };
            mutated = true;
          }
        });
        if (mutated) {
          writeAllKPIDocsMap(nextKpiMap);
        }
      }

      return normalized;
    },

    async handoverActiveProjects(
      fromPicKey: string,
      toPicKey: string,
      reason?: string
    ): Promise<HandoverResult> {
      const allProjects = Object.values(await readAllProjectsMapAsync());
      const result = applyProjectHandover(allProjects, fromPicKey, toPicKey, reason);
      if (result.updatedCount > 0) {
        const nextMap: Record<string, Project> = {};
        result.updatedProjects.forEach((p) => {
          const normalized = normalizeProject(p);
          nextMap[normalized.id] = normalized;
        });
        writeAllProjectsMap(nextMap);
      }
      return result;
    },

    loadCustomYears: loadCustomYearsSync,

    loadSelectedYear(defaultYear = '2026'): string {
      try {
        const raw = storage.getItem(SELECTED_YEAR_KEY);
        if (raw && /^\d{4}$/.test(raw)) {
          return raw;
        }
      } catch {
        // Fallback to default year
      }
      return defaultYear;
    },

    persistSelectedYear(year: string): void {
      try {
        storage.setItem(SELECTED_YEAR_KEY, year);
      } catch {
        // Ignore storage errors
      }
    },

    loadBackupHistory(): Record<string, string> {
      try {
        const raw = storage.getItem(BACKUP_HISTORY_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return parsed;
          }
        }
      } catch {
        // Fallback to empty object
      }
      return {};
    },

    persistBackupHistory(history: Record<string, string>): void {
      try {
        storage.setItem(BACKUP_HISTORY_KEY, JSON.stringify(history));
      } catch {
        // Ignore storage errors
      }
    },

    loadCurrentUserId(): string | null {
      try {
        const raw = storage.getItem(ACTIVE_USER_KEY);
        return raw && raw.trim() ? raw.trim() : null;
      } catch {
        return null;
      }
    },

    persistCurrentUserId(userId: string | null): void {
      try {
        if (userId) {
          storage.setItem(ACTIVE_USER_KEY, userId);
        } else {
          storage.removeItem(ACTIVE_USER_KEY);
        }
      } catch {
        // Ignore storage errors
      }
    },

    downloadYearlyBackupJSON(payload: YearlyBackupPayload): string {
      const scopeSuffix =
        payload.sectionScope && payload.sectionScope !== 'All'
          ? `_${payload.sectionScope}`
          : '';
      const filename = `RD_Synergy_${payload.year}${scopeSuffix}_Backup.json`;
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return filename;
    },
  };
}

export const dataStore: DataStoreAdapter = createLocalDataStore();
