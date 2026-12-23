import {
  ActivityLogEntry,
  BackupRestoreOptions,
  EmployeeSupportData,
  EmployeeYearKPIDoc,
  HandoverResult,
  IPPImportPayload,
  IPPImportResultSummary,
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
} from '../types';
import { ExcelImportMode } from '../utils';
import { getAuthToken } from './authClient';
import {
  DataStoreAdapter,
  KPIQueryFilter,
  ProjectQueryFilter,
  StorageBackend,
  SyncRevisions,
  WorkspaceBootstrapResult,
  createLocalDataStore,
} from './dataStore';
import { setAuthToken } from './authClient';
import { normalizeYearsMetadata, parseJsonApiPayload } from '../utils/apiResponseGuard';

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '')
  .trim()
  .replace(/\/+$/, '');

async function workspaceApiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
  } = {}
): Promise<T> {
  const { method = 'GET', body } = options;
  const token = getAuthToken();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Tidak dapat terhubung ke server database. Periksa koneksi Anda.');
  }

  return parseJsonApiPayload<T & Record<string, unknown>>(
    response,
    'Gagal memproses permintaan ke database Cloudflare D1.'
  );
}

const LEGACY_TEAM_DIRECTORY_STORAGE_KEY = 'rd_synergy_team_directory_v1';

function purgeLegacyTeamDirectoryStorage(storage?: StorageBackend): void {
  try {
    const backend = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    backend?.removeItem(LEGACY_TEAM_DIRECTORY_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

/**
 * Cloudflare D1 / SQLite-backed DataStore implementing the full DataStoreAdapter contract.
 * All workspace data (projects, KPI & support, years, imports, backup restores, handovers)
 * is stored persistently in D1 via authenticated Bearer API endpoints.
 * Employee directory (PII: NIK, email, WhatsApp) is kept strictly in memory and NEVER written to localStorage.
 */
export function createApiDataStore(storage?: StorageBackend): DataStoreAdapter {
  const localPrefs = createLocalDataStore(storage, []);
  let sessionTeamDirectory: UserAccount[] = [];
  let latestMutationRevision: string | null = null;
  const inFlightBootstrapRequests = new Map<string, Promise<WorkspaceBootstrapResult>>();
  purgeLegacyTeamDirectoryStorage(storage);

  const recordMutationRevision = (payload: { revision?: unknown } | null | undefined) => {
    if (payload && typeof payload.revision === 'string' && payload.revision.trim()) {
      latestMutationRevision = payload.revision.trim();
    }
  };

  return {
    async listProjects(filter: ProjectQueryFilter = {}): Promise<Project[]> {
      const qs = new URLSearchParams();
      if (filter.year && filter.year !== 'All') {
        qs.set('year', filter.year.trim());
      }
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      const data = await workspaceApiRequest<{ projects: Project[] }>(`/api/projects${suffix}`);
      return data.projects || [];
    },

    async listKPIDocs(filter: KPIQueryFilter = {}): Promise<EmployeeYearKPIDoc[]> {
      const qs = new URLSearchParams();
      if (filter.year && filter.year !== 'All') {
        qs.set('year', filter.year.trim());
      }
      if (filter.section && filter.section !== 'All') {
        qs.set('section', filter.section);
      }
      if (filter.employeeKeys && filter.employeeKeys.length > 0) {
        qs.set('employeeKeys', filter.employeeKeys.join(','));
      }
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      const data = await workspaceApiRequest<{ docs: EmployeeYearKPIDoc[] }>(`/api/kpis${suffix}`);
      return data.docs || [];
    },

    async listKPIs(filter: KPIQueryFilter = {}): Promise<Record<string, EmployeeSupportData>> {
      const qs = new URLSearchParams();
      if (filter.year && filter.year !== 'All') {
        qs.set('year', filter.year.trim());
      }
      if (filter.section && filter.section !== 'All') {
        qs.set('section', filter.section);
      }
      if (filter.employeeKeys && filter.employeeKeys.length > 0) {
        qs.set('employeeKeys', filter.employeeKeys.join(','));
      }
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      const data = await workspaceApiRequest<{ manualKPIs: Record<string, EmployeeSupportData> }>(
        `/api/kpis${suffix}`
      );
      return data.manualKPIs || {};
    },

    async getYearsMetadata(options?: { light?: boolean }): Promise<YearsMetadataDoc> {
      const path = options?.light ? '/api/years?light=1' : '/api/years';
      const data = await workspaceApiRequest<{ metadata?: YearsMetadataDoc }>(path);
      const normalized = normalizeYearsMetadata(data.metadata);
      if (!normalized) {
        throw new Error('Respons metadata tahun dari server tidak valid.');
      }
      return normalized;
    },

    async listAvailableYears(): Promise<string[]> {
      const meta = await this.getYearsMetadata({ light: true });
      return [...meta.years];
    },

    async getAllProjectCountsByPic(): Promise<Record<string, PicProjectCounts>> {
      const data = await workspaceApiRequest<{ counts: Record<string, PicProjectCounts> }>(
        '/api/projects?picCounts=1'
      );
      return data.counts || {};
    },

    async getPicProjectCounts(picKey: string): Promise<PicProjectCounts> {
      const norm = picKey.trim().toUpperCase();
      if (!norm || norm === 'TBD') return { active: 0, closed: 0 };
      const qs = new URLSearchParams({ picCounts: '1', picKey: norm });
      const data = await workspaceApiRequest<{ counts: PicProjectCounts }>(
        `/api/projects?${qs.toString()}`
      );
      return data.counts || { active: 0, closed: 0 };
    },

    async hasDuplicateProjectCode(
      kodeProject: string,
      section: Section,
      year: string,
      excludeId?: string
    ): Promise<boolean> {
      const cleanCode = kodeProject.trim();
      if (!cleanCode) return false;
      const qs = new URLSearchParams({
        checkDuplicate: '1',
        kode: cleanCode,
        section,
        year,
      });
      if (excludeId) {
        qs.set('excludeId', excludeId);
      }
      const data = await workspaceApiRequest<{ duplicate: boolean }>(
        `/api/projects?${qs.toString()}`
      );
      return Boolean(data.duplicate);
    },

    async bootstrapWorkspace(
      options: { year?: string; optional?: boolean } = {}
    ): Promise<WorkspaceBootstrapResult> {
      const qs = new URLSearchParams();
      if (options.year && options.year.trim()) {
        qs.set('year', options.year.trim());
      }
      if (options.optional) {
        qs.set('optional', '1');
      }
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      const inflightKey = `/api/bootstrap${suffix}`;
      const existingInflight = inFlightBootstrapRequests.get(inflightKey);
      if (existingInflight) {
        return existingInflight;
      }

      const promise = (async (): Promise<WorkspaceBootstrapResult> => {
        const data = await workspaceApiRequest<WorkspaceBootstrapResult>(inflightKey);
        if (!data.authenticated || !data.user) {
          setAuthToken(null);
          return { authenticated: false, user: null };
        }
        const normalizedMeta = normalizeYearsMetadata(data.yearsMetadata);
        return {
          authenticated: true,
          user: data.user,
          users: Array.isArray(data.users) ? data.users : [],
          resolvedYear: data.resolvedYear,
          projects: Array.isArray(data.projects) ? data.projects : [],
          manualKPIs: data.manualKPIs || {},
          yearsMetadata: normalizedMeta || undefined,
          syncRevisions: data.syncRevisions,
          defaultPasswordConfigured: data.defaultPasswordConfigured,
        };
      })().finally(() => {
        inFlightBootstrapRequests.delete(inflightKey);
      });

      inFlightBootstrapRequests.set(inflightKey, promise);
      return promise;
    },

    async getSyncRevisions(year?: string): Promise<SyncRevisions> {
      const cleanYear = year && year !== 'All' ? year.trim() : '';
      const suffix = cleanYear ? `?year=${encodeURIComponent(cleanYear)}` : '';
      const data = await workspaceApiRequest<Partial<SyncRevisions>>(`/api/sync${suffix}`);
      const fallbackRev = typeof data.revision === 'string' ? data.revision : '0';
      return {
        revision: fallbackRev,
        projectsRev: typeof data.projectsRev === 'string' ? data.projectsRev : fallbackRev,
        kpisRev: typeof data.kpisRev === 'string' ? data.kpisRev : fallbackRev,
        yearsRev: typeof data.yearsRev === 'string' ? data.yearsRev : fallbackRev,
        usersRev: typeof data.usersRev === 'string' ? data.usersRev : fallbackRev,
      };
    },

    async getSyncRevision(year?: string): Promise<string> {
      const revs = await this.getSyncRevisions!(year);
      return revs.revision;
    },

    consumeLatestMutationRevision(): string | null {
      const rev = latestMutationRevision;
      latestMutationRevision = null;
      return rev;
    },

    async createProject(project: Project): Promise<Project> {
      const data = await workspaceApiRequest<{ project?: Project; revision?: string }>('/api/projects', {
        method: 'POST',
        body: { project },
      });
      if (!data.project || typeof data.project !== 'object') {
        throw new Error('Respons penyimpanan proyek dari server tidak valid.');
      }
      recordMutationRevision(data);
      return data.project;
    },

    async updateProject(
      project: Project,
      options?: { expectedUpdatedAt?: string; forceOverwrite?: boolean }
    ): Promise<Project> {
      const data = await workspaceApiRequest<{ project?: Project; revision?: string }>(
        `/api/projects/${encodeURIComponent(project.id)}`,
        {
          method: 'PUT',
          body: {
            project,
            ...(options?.expectedUpdatedAt ? { expectedUpdatedAt: options.expectedUpdatedAt } : {}),
            ...(options?.forceOverwrite ? { forceOverwrite: true } : {}),
          },
        }
      );
      if (!data.project || typeof data.project !== 'object') {
        throw new Error('Respons pembaruan proyek dari server tidak valid.');
      }
      recordMutationRevision(data);
      return data.project;
    },

    async deleteProject(projectId: string): Promise<void> {
      const data = await workspaceApiRequest<{ ok: true; revision?: string }>(
        `/api/projects/${encodeURIComponent(projectId)}`,
        {
          method: 'DELETE',
        }
      );
      recordMutationRevision(data);
    },

    async listActivityLogs(limit = 50): Promise<ActivityLogEntry[]> {
      const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
      const data = await workspaceApiRequest<{ logs?: ActivityLogEntry[] }>(
        `/api/activity?limit=${safeLimit}`
      );
      return Array.isArray(data.logs) ? data.logs : [];
    },

    async getSystemStatus(): Promise<SystemHealthStatus> {
      const data = await workspaceApiRequest<{ status?: SystemHealthStatus }>('/api/system/status');
      if (!data.status) {
        throw new Error('Respons status sistem dari server tidak valid.');
      }
      return data.status;
    },

    async recordWaReminderAck(weekKey: string, note?: string): Promise<WaReminderAckInfo> {
      const data = await workspaceApiRequest<{ waReminderAck?: WaReminderAckInfo }>(
        '/api/system/wa-reminder/ack',
        {
          method: 'POST',
          body: { weekKey, ...(note ? { note } : {}) },
        }
      );
      if (!data.waReminderAck) {
        throw new Error('Respons pencatatan pengingat WhatsApp tidak valid.');
      }
      return data.waReminderAck;
    },

    async saveEmployeeMonthKPI(
      picKey: string,
      year: string,
      month: string,
      data: MonthData,
      section?: Section
    ): Promise<EmployeeYearKPIDoc> {
      const res = await workspaceApiRequest<{ doc?: EmployeeYearKPIDoc; revision?: string }>('/api/kpis', {
        method: 'PUT',
        body: { picKey, year, month, data, section },
      });
      if (!res.doc || typeof res.doc !== 'object') {
        throw new Error('Respons penyimpanan KPI dari server tidak valid.');
      }
      recordMutationRevision(res);
      return res.doc;
    },

    async addCustomYear(year: string): Promise<string[]> {
      const res = await workspaceApiRequest<{ customYears: string[]; revision?: string }>('/api/years', {
        method: 'POST',
        body: { year },
      });
      recordMutationRevision(res);
      return res.customYears || [];
    },

    async deleteYear(
      year: string
    ): Promise<{ removedProjects: number; removedKPIEntries: number }> {
      const res = await workspaceApiRequest<{
        removedProjects: number;
        removedKPIEntries: number;
        revision?: string;
      }>(`/api/years/${encodeURIComponent(year.trim())}`, { method: 'DELETE' });
      recordMutationRevision(res);
      return {
        removedProjects: res.removedProjects,
        removedKPIEntries: res.removedKPIEntries,
      };
    },

    async restoreYearlyBackup(
      payload: YearlyBackupPayload,
      mode: RestoreMode,
      options?: BackupRestoreOptions
    ): Promise<{ projects: Project[]; manualKPIs: Record<string, EmployeeSupportData> }> {
      const res = await workspaceApiRequest<{
        projects?: Project[];
        manualKPIs?: Record<string, EmployeeSupportData>;
        revision?: string;
      }>('/api/backup/restore', {
        method: 'POST',
        body: { payload, mode, ...(options ? { options } : {}) },
      });
      if (!Array.isArray(res.projects)) {
        throw new Error('Respons pemulihan backup dari server tidak valid.');
      }
      recordMutationRevision(res);
      return {
        projects: res.projects,
        manualKPIs: res.manualKPIs || {},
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
      const res = await workspaceApiRequest<{
        added: number;
        updated: number;
        total: number;
        removedGhostCount?: number;
        removedCount?: number;
        revision?: string;
      }>('/api/projects/import', {
        method: 'POST',
        body: {
          projects: importedProjects,
          mode: options.mode,
          section: options.section,
          year: options.year,
          linkToExistingMap: options.linkToExistingMap,
          deleteExistingIds: options.deleteExistingIds,
        },
      });
      recordMutationRevision(res);
      return {
        added: res.added,
        updated: res.updated,
        total: res.total,
        removedGhostCount: res.removedGhostCount,
        removedCount: res.removedCount,
      };
    },

    async importIPPData(payload: IPPImportPayload): Promise<IPPImportResultSummary> {
      const res = await workspaceApiRequest<{
        summary: IPPImportResultSummary;
        revision?: string;
      }>('/api/kpis/import-ipp', {
        method: 'POST',
        body: payload,
      });
      recordMutationRevision(res);
      return res.summary;
    },

    async handoverActiveProjects(
      fromPicKey: string,
      toPicKey: string,
      reason?: string
    ): Promise<HandoverResult> {
      const res = await workspaceApiRequest<HandoverResult & { revision?: string }>(
        '/api/projects/handover',
        {
          method: 'POST',
          body: { fromPicKey, toPicKey, reason },
        }
      );
      recordMutationRevision(res);
      return res;
    },

    async recordBackupHistory(
      year: string,
      availableYears?: string[]
    ): Promise<Record<string, string>> {
      const res = await workspaceApiRequest<{
        backupHistory: Record<string, string>;
        revision?: string;
      }>('/api/backup/record', {
        method: 'POST',
        body: { year, availableYears },
      });
      recordMutationRevision(res);
      return res.backupHistory || {};
    },

    // Memory-only team directory cache (PII such as NIK, email, WhatsApp is never stored in localStorage)
    loadTeamDirectory(): UserAccount[] {
      return sessionTeamDirectory;
    },

    async loadTeamDirectoryAsync(): Promise<UserAccount[]> {
      return sessionTeamDirectory;
    },

    async saveTeamDirectory(users: UserAccount[]): Promise<UserAccount[]> {
      sessionTeamDirectory = users.map((u) => ({
        ...u,
        picKey: u.picKey.trim().toUpperCase(),
        status: u.status === 'inactive' ? ('inactive' as const) : ('active' as const),
      }));
      purgeLegacyTeamDirectoryStorage(storage);
      return sessionTeamDirectory;
    },

    loadCustomYears(): string[] {
      return localPrefs.loadCustomYears();
    },

    loadSelectedYear(defaultYear = '2026'): string {
      return localPrefs.loadSelectedYear(defaultYear);
    },

    persistSelectedYear(year: string): void {
      localPrefs.persistSelectedYear(year);
    },

    loadBackupHistory(): Record<string, string> {
      return localPrefs.loadBackupHistory();
    },

    persistBackupHistory(history: Record<string, string>): void {
      localPrefs.persistBackupHistory(history);
    },

    loadCurrentUserId(): string | null {
      return localPrefs.loadCurrentUserId();
    },

    persistCurrentUserId(userId: string | null): void {
      localPrefs.persistCurrentUserId(userId);
    },

    downloadYearlyBackupJSON(payload: YearlyBackupPayload): string {
      return localPrefs.downloadYearlyBackupJSON(payload);
    },
  };
}

export const apiDataStore: DataStoreAdapter = createApiDataStore();
