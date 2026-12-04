import {
  EmployeeSupportData,
  EmployeeYearKPIDoc,
  HandoverResult,
  MonthData,
  Project,
  RestoreMode,
  Section,
  UserAccount,
  WorkSection,
  YearlyBackupPayload,
  YearsMetadataDoc,
} from '../types';
import { mockProjects } from '../data';
import {
  applyExcelImport,
  applyYearlyBackup,
  deleteYearData,
  ExcelImportMode,
  extractYearFromDate,
  filterProjectsByYear,
  getAvailableYears,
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
// - meta/years                  -> single lightweight doc for year selector (1 read total, zero collection scans)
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

export interface DataStoreAdapter {
  // Query methods (mirrors Firestore where() queries — scoped by year & user)
  listProjects(filter?: ProjectQueryFilter): Promise<Project[]>;
  listKPIs(filter?: KPIQueryFilter): Promise<Record<string, EmployeeSupportData>>;
  listKPIDocs(filter?: KPIQueryFilter): Promise<EmployeeYearKPIDoc[]>;
  /** Reads lightweight `meta/years` doc (1 read total — NEVER scans projects/KPIs collections) */
  listAvailableYears(user?: UserAccount): Promise<string[]>;
  getYearsMetadata(): Promise<YearsMetadataDoc>;

  // Granular 1-write CRUD (NEVER overwrites whole collection in Firestore)
  createProject(project: Project): Promise<Project>;
  updateProject(project: Project): Promise<Project>;
  deleteProject(projectId: string): Promise<void>;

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
    mode: RestoreMode
  ): Promise<{ projects: Project[]; manualKPIs: Record<string, EmployeeSupportData> }>;
  importProjects(
    importedProjects: Project[],
    options: { mode: ExcelImportMode; section: WorkSection; year: string }
  ): Promise<{ added: number; updated: number; total: number }>;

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

/**
 * Factory for the localStorage-backed DataStore implementing the exact
 * Firebase Firestore-ready granular CRUD & query contract.
 *
 * When connecting Firebase Firestore later (with `persistentLocalCache`),
 * only this adapter needs to be swapped — UI components stay untouched.
 */
export function createLocalDataStore(
  storage: StorageBackend = getDefaultStorage(),
  seedProjects: Project[] = mockProjects
): DataStoreAdapter {
  // In-memory cache avoids redundant JSON.parse + normalizeProject scans on every call
  let projectsCache: Record<string, Project> | null = null;
  let kpiDocsCache: Record<string, EmployeeYearKPIDoc> | null = null;
  let yearsMetaCache: YearsMetadataDoc | null = null;
  let teamDirectoryCache: UserAccount[] | null = null;

  function readAllProjectsMap(): Record<string, Project> {
    if (projectsCache) return projectsCache;
    const isDefaultAppSeed = seedProjects === mockProjects;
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
          if (isDefaultAppSeed && !storage.getItem(MTPP_2026_V2_MIGRATED_KEY)) {
            const existingList = Object.values(normalized);
            const existingByCode = new Map<string, Project>();
            existingList.forEach((p) => {
              existingByCode.set(p.kodeProject.trim().toUpperCase(), p);
            });

            const preservedOther = existingList.filter((p) => {
              const yr = extractYearFromDate(p.targetPenyelesaian) || p.year || '';
              return !(p.section === 'MTPP' && yr === '2026');
            });

            const upgradedMtpp = normalizeProjects(mockProjects).map((fresh) => {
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
          if (isDefaultAppSeed && !storage.getItem(MTPP_2026_V3_INIT_DATES_KEY)) {
            const seedInitByCode = new Map<string, Record<number, string>>();
            mockProjects.forEach((p) => {
              if (p.initialTargetDates && Object.keys(p.initialTargetDates).length > 0) {
                seedInitByCode.set(p.kodeProject.trim().toUpperCase(), p.initialTargetDates);
              }
            });
            let hydratedAny = false;
            Object.entries(normalized).forEach(([id, proj]) => {
              const seedInit = seedInitByCode.get(proj.kodeProject.trim().toUpperCase());
              if (seedInit && !proj.initialTargetDates && proj.extendHistory && proj.extendHistory.length > 0) {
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

    const seeded: Record<string, Project> = {};
    normalizeProjects(seedProjects).forEach((p) => {
      seeded[p.id] = p;
    });
    writeAllProjectsMap(seeded);
    if (isDefaultAppSeed) {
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
          return parsed.customYears.filter((y): y is string => typeof y === 'string' && /^\d{4}$/.test(y));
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
    const normalized: YearsMetadataDoc = {
      years: cleanYears.length > 0 ? cleanYears : [String(new Date().getFullYear())],
      customYears: cleanCustom,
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

  /**
   * Reads lightweight `meta/years` doc (1 single read).
   * Bootstraps once from existing projects/KPIs ONLY if `meta/years` does not exist yet.
   */
  function readYearsMetaSync(): YearsMetadataDoc {
    if (yearsMetaCache) return yearsMetaCache;
    try {
      const raw = storage.getItem(META_YEARS_V1_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<YearsMetadataDoc>;
        if (Array.isArray(parsed.years) && parsed.years.length > 0) {
          yearsMetaCache = {
            years: Array.from(
              new Set(parsed.years.filter((y): y is string => typeof y === 'string' && /^\d{4}$/.test(y)))
            ).sort(),
            customYears: Array.isArray(parsed.customYears)
              ? Array.from(
                  new Set(
                    parsed.customYears.filter((y): y is string => typeof y === 'string' && /^\d{4}$/.test(y))
                  )
                ).sort()
              : loadCustomYearsSync(),
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
          };
          return yearsMetaCache;
        }
      }
    } catch {
      // Fallback to one-time bootstrap below
    }

    const projects = Object.values(readAllProjectsMap());
    const kpis = kpiDocsToRecord(Object.values(readAllKPIDocsMap()));
    const customYears = loadCustomYearsSync();
    const derivedYears = getAvailableYears(projects, customYears, kpis);
    return persistYearsMetaSync({
      years: derivedYears,
      customYears,
      updatedAt: new Date().toISOString(),
    });
  }

  function ensureYearInMeta(year?: string, asCustom = false): YearsMetadataDoc {
    const clean = (year || '').trim();
    const current = readYearsMetaSync();
    if (!/^\d{4}$/.test(clean)) return current;
    const hasYear = current.years.includes(clean);
    const hasCustom = !asCustom || current.customYears.includes(clean);
    if (hasYear && hasCustom) return current;
    return persistYearsMetaSync({
      years: Array.from(new Set([...current.years, clean])).sort(),
      customYears: asCustom
        ? Array.from(new Set([...current.customYears, clean])).sort()
        : current.customYears,
      updatedAt: new Date().toISOString(),
    });
  }

  function rebuildYearsMetaFromCurrentData(customYearsOverride?: string[]): YearsMetadataDoc {
    const projects = Object.values(readAllProjectsMap());
    const kpis = kpiDocsToRecord(Object.values(readAllKPIDocsMap()));
    const customYears = customYearsOverride ?? loadCustomYearsSync();
    return persistYearsMetaSync({
      years: getAvailableYears(projects, customYears, kpis),
      customYears,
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
          const normalized: UserAccount[] = parsed.map((u: UserAccount) => {
            const base: UserAccount = {
              ...u,
              status: u.status === 'inactive' ? 'inactive' : 'active',
            };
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
      let list = Object.values(readAllProjectsMap());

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
      return readYearsMetaSync();
    },

    async listAvailableYears(_user?: UserAccount): Promise<string[]> {
      // Single lightweight `meta/years` read (1 Firestore read — zero project/KPI collection scans)
      return [...readYearsMetaSync().years];
    },

    async createProject(project: Project): Promise<Project> {
      const normalized: Project = {
        ...normalizeProject(project),
        updatedAt: new Date().toISOString(),
      };
      const map = { ...readAllProjectsMap(), [normalized.id]: normalized };
      writeAllProjectsMap(map);
      if (normalized.year) {
        ensureYearInMeta(normalized.year);
      }
      return normalized;
    },

    async updateProject(project: Project): Promise<Project> {
      const normalized: Project = {
        ...normalizeProject(project),
        updatedAt: new Date().toISOString(),
      };
      const map = { ...readAllProjectsMap(), [normalized.id]: normalized };
      writeAllProjectsMap(map);
      if (normalized.year) {
        ensureYearInMeta(normalized.year);
      }
      return normalized;
    },

    async deleteProject(projectId: string): Promise<void> {
      const current = readAllProjectsMap();
      if (projectId in current) {
        const map = { ...current };
        delete map[projectId];
        writeAllProjectsMap(map);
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
      ensureYearInMeta(cleanYear);
      return nextDoc;
    },

    async addCustomYear(year: string): Promise<string[]> {
      const trimmed = year.trim();
      const meta = ensureYearInMeta(trimmed, true);
      return [...meta.customYears];
    },

    async deleteYear(
      year: string
    ): Promise<{ removedProjects: number; removedKPIEntries: number }> {
      const allProjects = Object.values(readAllProjectsMap());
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
      rebuildYearsMetaFromCurrentData(nextCustomYears);

      return {
        removedProjects: result.removedProjects,
        removedKPIEntries: result.removedKPIEntries,
      };
    },

    async restoreYearlyBackup(
      payload: YearlyBackupPayload,
      mode: RestoreMode
    ): Promise<{ projects: Project[]; manualKPIs: Record<string, EmployeeSupportData> }> {
      const currentProjects = Object.values(readAllProjectsMap());
      const currentKPIs = kpiDocsToRecord(Object.values(readAllKPIDocsMap()));
      const next = applyYearlyBackup(currentProjects, currentKPIs, payload, mode);

      const nextProjectsMap: Record<string, Project> = {};
      next.projects.forEach((p) => {
        const normalized = normalizeProject(p);
        nextProjectsMap[normalized.id] = normalized;
      });
      writeAllProjectsMap(nextProjectsMap);
      writeAllKPIDocsMap(recordToKPIDocs(next.manualKPIs, loadTeamDirectorySync()));

      const currentCustom = loadCustomYearsSync();
      const nextCustom =
        payload.year !== 'All' && /^\d{4}$/.test(payload.year) && !currentCustom.includes(payload.year)
          ? [...currentCustom, payload.year].sort()
          : currentCustom;
      rebuildYearsMetaFromCurrentData(nextCustom);

      return {
        projects: filterProjectsByYear(next.projects, 'All'),
        manualKPIs: next.manualKPIs,
      };
    },

    async importProjects(
      importedProjects: Project[],
      options: { mode: ExcelImportMode; section: WorkSection; year: string }
    ): Promise<{ added: number; updated: number; total: number }> {
      const currentProjects = Object.values(readAllProjectsMap());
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
      rebuildYearsMetaFromCurrentData(nextCustom);

      return {
        added: result.added,
        updated: result.updated,
        total: importedProjects.length,
      };
    },

    loadTeamDirectory: loadTeamDirectorySync,

    async loadTeamDirectoryAsync(): Promise<UserAccount[]> {
      return loadTeamDirectorySync();
    },

    async saveTeamDirectory(users: UserAccount[]): Promise<UserAccount[]> {
      const normalized = users.map((u) => ({
        ...u,
        picKey: u.picKey.trim().toUpperCase(),
        status: u.status === 'inactive' ? ('inactive' as const) : ('active' as const),
      }));
      persistTeamDirectorySync(normalized);
      return normalized;
    },

    async handoverActiveProjects(
      fromPicKey: string,
      toPicKey: string,
      reason?: string
    ): Promise<HandoverResult> {
      const allProjects = Object.values(readAllProjectsMap());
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
