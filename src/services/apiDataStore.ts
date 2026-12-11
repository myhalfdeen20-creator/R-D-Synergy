import {
  EmployeeSupportData,
  EmployeeYearKPIDoc,
  HandoverResult,
  MonthData,
  PicProjectCounts,
  Project,
  RestoreMode,
  Section,
  UserAccount,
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
  createLocalDataStore,
} from './dataStore';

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

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const message =
      typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : 'Gagal memproses permintaan ke database Cloudflare D1.';
    throw new Error(message);
  }

  return payload as T;
}

/**
 * Cloudflare D1 / SQLite-backed DataStore implementing the full DataStoreAdapter contract.
 * All workspace data (projects, KPI & support, years, imports, backup restores, handovers)
 * is stored persistently in D1 via authenticated Bearer API endpoints.
 * Only lightweight UI preferences (selectedYear, backupHistory, local directory cache) remain in browser storage.
 */
export function createApiDataStore(storage?: StorageBackend): DataStoreAdapter {
  const localPrefs = createLocalDataStore(storage, []);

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

    async getYearsMetadata(): Promise<YearsMetadataDoc> {
      const data = await workspaceApiRequest<{ metadata: YearsMetadataDoc }>('/api/years');
      return data.metadata;
    },

    async listAvailableYears(): Promise<string[]> {
      const meta = await this.getYearsMetadata();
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

    async getSyncRevision(): Promise<string> {
      const data = await workspaceApiRequest<{ revision?: string }>('/api/sync');
      return typeof data.revision === 'string' ? data.revision : '0';
    },

    async createProject(project: Project): Promise<Project> {
      const data = await workspaceApiRequest<{ project: Project }>('/api/projects', {
        method: 'POST',
        body: { project },
      });
      return data.project;
    },

    async updateProject(project: Project): Promise<Project> {
      const data = await workspaceApiRequest<{ project: Project }>(
        `/api/projects/${encodeURIComponent(project.id)}`,
        {
          method: 'PUT',
          body: { project },
        }
      );
      return data.project;
    },

    async deleteProject(projectId: string): Promise<void> {
      await workspaceApiRequest<{ ok: true }>(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: 'DELETE',
      });
    },

    async saveEmployeeMonthKPI(
      picKey: string,
      year: string,
      month: string,
      data: MonthData,
      section?: Section
    ): Promise<EmployeeYearKPIDoc> {
      const res = await workspaceApiRequest<{ doc: EmployeeYearKPIDoc }>('/api/kpis', {
        method: 'PUT',
        body: { picKey, year, month, data, section },
      });
      return res.doc;
    },

    async addCustomYear(year: string): Promise<string[]> {
      const res = await workspaceApiRequest<{ customYears: string[] }>('/api/years', {
        method: 'POST',
        body: { year },
      });
      return res.customYears || [];
    },

    async deleteYear(
      year: string
    ): Promise<{ removedProjects: number; removedKPIEntries: number }> {
      return workspaceApiRequest<{ removedProjects: number; removedKPIEntries: number }>(
        `/api/years/${encodeURIComponent(year.trim())}`,
        { method: 'DELETE' }
      );
    },

    async restoreYearlyBackup(
      payload: YearlyBackupPayload,
      mode: RestoreMode
    ): Promise<{ projects: Project[]; manualKPIs: Record<string, EmployeeSupportData> }> {
      return workspaceApiRequest<{
        projects: Project[];
        manualKPIs: Record<string, EmployeeSupportData>;
      }>('/api/backup/restore', {
        method: 'POST',
        body: { payload, mode },
      });
    },

    async importProjects(
      importedProjects: Project[],
      options: { mode: ExcelImportMode; section: WorkSection; year: string }
    ): Promise<{ added: number; updated: number; total: number }> {
      return workspaceApiRequest<{ added: number; updated: number; total: number }>(
        '/api/projects/import',
        {
          method: 'POST',
          body: {
            projects: importedProjects,
            mode: options.mode,
            section: options.section,
            year: options.year,
          },
        }
      );
    },

    async handoverActiveProjects(
      fromPicKey: string,
      toPicKey: string,
      reason?: string
    ): Promise<HandoverResult> {
      return workspaceApiRequest<HandoverResult>('/api/projects/handover', {
        method: 'POST',
        body: { fromPicKey, toPicKey, reason },
      });
    },

    // Local directory cache & lightweight UI preferences (team mutations persist via authClient.syncDatabaseUsers)
    loadTeamDirectory(): UserAccount[] {
      return localPrefs.loadTeamDirectory();
    },

    async loadTeamDirectoryAsync(): Promise<UserAccount[]> {
      return localPrefs.loadTeamDirectoryAsync();
    },

    async saveTeamDirectory(users: UserAccount[]): Promise<UserAccount[]> {
      return localPrefs.saveTeamDirectory(users);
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
