import { CloudflareEnv, PagesFunctionContext } from '../functions/_shared/d1Types';
import {
  buildClearSessionCookieHeader,
  corsPreflightResponse,
  getAuthTokenWithSource,
  getBearerToken,
  jsonResponse,
  readJsonBody,
  verifyCookieCsrf,
} from '../functions/_shared/http';
import {
  addWorkspaceCustomYear,
  checkDuplicateWorkspaceProjectCode,
  createWorkspaceProject,
  deleteWorkspaceProject,
  deleteWorkspaceYear,
  getAdminSystemStatus,
  getWorkspaceBootstrap,
  getWorkspacePicProjectCounts,
  getWorkspaceSyncRevision,
  getWorkspaceYearsMetadata,
  handoverWorkspaceActiveProjects,
  importWorkspaceIPP,
  importWorkspaceProjects,
  listWorkspaceActivityLogs,
  listWorkspaceKPIs,
  listWorkspaceProjects,
  recordWaReminderAck,
  recordWorkspaceBackupHistory,
  restoreWorkspaceYearlyBackup,
  saveWorkspaceEmployeeMonthKPI,
  updateWorkspaceProject,
} from '../functions/_shared/workspaceStore';
import * as changePasswordHandler from '../functions/api/auth/change-password';
import * as loginHandler from '../functions/api/auth/login';
import * as logoutHandler from '../functions/api/auth/logout';
import * as meHandler from '../functions/api/auth/me';
import * as resetPasswordHandler from '../functions/api/auth/reset-password';
import * as healthHandler from '../functions/api/health';
import * as usersHandler from '../functions/api/users/index';
import { Section } from '../src/types';

export interface AssetsFetcher {
  fetch(input: Request | string | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv extends CloudflareEnv {
  ASSETS?: AssetsFetcher;
}

type RouteHandler = (ctx: PagesFunctionContext<CloudflareEnv>) => Promise<Response>;

interface ApiRouteHandlers {
  GET?: RouteHandler;
  POST?: RouteHandler;
  PUT?: RouteHandler;
  DELETE?: RouteHandler;
  OPTIONS?: RouteHandler;
}

function dbMissingResponse(request: Request, env: CloudflareEnv): Response {
  return jsonResponse(
    request,
    env,
    { error: 'Binding database Cloudflare D1 (DB) belum dikonfigurasi.' },
    503
  );
}

const STATIC_API_ROUTES: Record<string, ApiRouteHandlers> = {
  '/api/health': {
    GET: healthHandler.onRequestGet,
    OPTIONS: healthHandler.onRequestOptions,
  },
  '/api/auth/login': {
    POST: loginHandler.onRequestPost,
    OPTIONS: loginHandler.onRequestOptions,
  },
  '/api/auth/me': {
    GET: meHandler.onRequestGet,
    OPTIONS: meHandler.onRequestOptions,
  },
  '/api/auth/logout': {
    POST: logoutHandler.onRequestPost,
    OPTIONS: logoutHandler.onRequestOptions,
  },
  '/api/auth/change-password': {
    POST: changePasswordHandler.onRequestPost,
    OPTIONS: changePasswordHandler.onRequestOptions,
  },
  '/api/auth/reset-password': {
    POST: resetPasswordHandler.onRequestPost,
    OPTIONS: resetPasswordHandler.onRequestOptions,
  },
  '/api/users': {
    GET: usersHandler.onRequestGet,
    PUT: usersHandler.onRequestPut,
    OPTIONS: usersHandler.onRequestOptions,
  },
};

function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.replace(/\/+$/, '');
  }
  return pathname;
}

async function handleWorkspaceRoute(
  pathname: string,
  method: string,
  request: Request,
  env: CloudflareEnv
): Promise<Response | null> {
  if (method === 'OPTIONS') {
    return corsPreflightResponse(request, env);
  }

  const url = new URL(request.url);
  const bearerToken = getBearerToken(request);
  const envDefaultPassword = env.DEFAULT_USER_PASSWORD;

  // /api/projects
  if (pathname === '/api/projects') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method === 'GET') {
      if (url.searchParams.get('checkDuplicate') === '1') {
        const result = await checkDuplicateWorkspaceProjectCode(env.DB, {
          bearerToken,
          kodeProject: url.searchParams.get('kode') || '',
          section: (url.searchParams.get('section') || 'All') as Section,
          year: url.searchParams.get('year') || '',
          excludeId: url.searchParams.get('excludeId') || undefined,
          envDefaultPassword,
        });
        return result.ok && result.data
          ? jsonResponse(request, env, result.data, 200)
          : jsonResponse(request, env, { error: result.error }, result.status);
      }

      if (url.searchParams.get('picCounts') === '1') {
        const result = await getWorkspacePicProjectCounts(env.DB, {
          bearerToken,
          picKey: url.searchParams.get('picKey') || undefined,
          envDefaultPassword,
        });
        return result.ok && result.data
          ? jsonResponse(request, env, result.data, 200)
          : jsonResponse(request, env, { error: result.error }, result.status);
      }

      const result = await listWorkspaceProjects(env.DB, {
        bearerToken,
        year: url.searchParams.get('year') || undefined,
        envDefaultPassword,
      });
      return result.ok && result.data
        ? jsonResponse(request, env, result.data, 200)
        : jsonResponse(request, env, { error: result.error }, result.status);
    }

    if (method === 'POST') {
      const body = await readJsonBody<{ project?: unknown }>(request);
      if (!body) {
        return jsonResponse(request, env, { error: 'Format permintaan tidak valid.' }, 400);
      }
      const result = await createWorkspaceProject(env.DB, {
        bearerToken,
        project: body.project ?? body,
        envDefaultPassword,
      });
      return result.ok && result.data
        ? jsonResponse(request, env, result.data, result.status)
        : jsonResponse(request, env, { error: result.error }, result.status);
    }

    return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
  }

  // /api/projects/import
  if (pathname === '/api/projects/import') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method !== 'POST') {
      return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
    }
    const body = await readJsonBody<{
      projects?: unknown;
      mode?: unknown;
      section?: unknown;
      year?: unknown;
      linkToExistingMap?: unknown;
      deleteExistingIds?: unknown;
    }>(request);
    if (!body) {
      return jsonResponse(request, env, { error: 'Format permintaan import tidak valid.' }, 400);
    }
    const result = await importWorkspaceProjects(env.DB, {
      bearerToken,
      projects: body.projects,
      mode: body.mode,
      section: body.section,
      year: body.year,
      linkToExistingMap: body.linkToExistingMap,
      deleteExistingIds: body.deleteExistingIds,
      envDefaultPassword,
    });
    return result.ok && result.data
      ? jsonResponse(request, env, result.data, 200)
      : jsonResponse(request, env, { error: result.error }, result.status);
  }

  // /api/projects/handover
  if (pathname === '/api/projects/handover') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method !== 'POST') {
      return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
    }
    const body = await readJsonBody<{
      fromPicKey?: unknown;
      toPicKey?: unknown;
      reason?: unknown;
    }>(request);
    if (!body) {
      return jsonResponse(request, env, { error: 'Format permintaan handover tidak valid.' }, 400);
    }
    const result = await handoverWorkspaceActiveProjects(env.DB, {
      bearerToken,
      fromPicKey: body.fromPicKey,
      toPicKey: body.toPicKey,
      reason: body.reason,
      envDefaultPassword,
    });
    return result.ok && result.data
      ? jsonResponse(request, env, result.data, 200)
      : jsonResponse(request, env, { error: result.error }, result.status);
  }

  // /api/projects/:id
  if (pathname.startsWith('/api/projects/')) {
    if (!env.DB) return dbMissingResponse(request, env);
    const projectId = decodeURIComponent(pathname.slice('/api/projects/'.length));
    if (!projectId || projectId.includes('/')) {
      return jsonResponse(request, env, { error: 'ID proyek tidak valid.' }, 400);
    }

    if (method === 'PUT') {
      const body = await readJsonBody<{
        project?: unknown;
        expectedUpdatedAt?: unknown;
        forceOverwrite?: unknown;
      }>(request);
      if (!body) {
        return jsonResponse(request, env, { error: 'Format permintaan tidak valid.' }, 400);
      }
      const result = await updateWorkspaceProject(env.DB, {
        bearerToken,
        projectId,
        project: body.project ?? body,
        expectedUpdatedAt:
          typeof body.expectedUpdatedAt === 'string' ? body.expectedUpdatedAt : undefined,
        forceOverwrite: Boolean(body.forceOverwrite),
        envDefaultPassword,
      });
      return result.ok && result.data
        ? jsonResponse(request, env, result.data, 200)
        : jsonResponse(
            request,
            env,
            {
              error: result.error,
              ...(result.conflictCode ? { code: result.conflictCode } : {}),
              ...(result.serverProject ? { serverProject: result.serverProject } : {}),
            },
            result.status
          );
    }

    if (method === 'DELETE') {
      const result = await deleteWorkspaceProject(env.DB, {
        bearerToken,
        projectId,
        envDefaultPassword,
      });
      return result.ok && result.data
        ? jsonResponse(request, env, result.data, 200)
        : jsonResponse(request, env, { error: result.error }, result.status);
    }

    return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
  }

  // /api/kpis
  if (pathname === '/api/kpis') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method === 'GET') {
      const rawEmpKeys = url.searchParams.get('employeeKeys');
      const employeeKeys = rawEmpKeys
        ? rawEmpKeys
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean)
        : undefined;
      const result = await listWorkspaceKPIs(env.DB, {
        bearerToken,
        year: url.searchParams.get('year') || undefined,
        section: (url.searchParams.get('section') || undefined) as Section | undefined,
        employeeKeys,
        envDefaultPassword,
      });
      return result.ok && result.data
        ? jsonResponse(request, env, result.data, 200)
        : jsonResponse(request, env, { error: result.error }, result.status);
    }

    if (method === 'PUT') {
      const body = await readJsonBody<{
        picKey?: unknown;
        year?: unknown;
        month?: unknown;
        data?: unknown;
        section?: unknown;
      }>(request);
      if (!body) {
        return jsonResponse(request, env, { error: 'Format permintaan KPI tidak valid.' }, 400);
      }
      const result = await saveWorkspaceEmployeeMonthKPI(env.DB, {
        bearerToken,
        picKey: body.picKey,
        year: body.year,
        month: body.month,
        data: body.data,
        section: body.section,
        envDefaultPassword,
      });
      return result.ok && result.data
        ? jsonResponse(request, env, result.data, 200)
        : jsonResponse(request, env, { error: result.error }, result.status);
    }

    return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
  }

  // /api/kpis/import-ipp
  if (pathname === '/api/kpis/import-ipp') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method !== 'POST') {
      return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
    }
    const body = await readJsonBody<{
      picKey?: unknown;
      year?: unknown;
      section?: unknown;
      projects?: unknown;
      months?: unknown;
      preserveExistingBehavior?: unknown;
      sourceFileName?: unknown;
      importScope?: unknown;
      projectSyncMode?: unknown;
      selectedHubSyncProjects?: unknown;
      hubLinkMap?: unknown;
      removeHubProjectIds?: unknown;
      excludeHubProjectIds?: unknown;
    }>(request);
    if (!body) {
      return jsonResponse(request, env, { error: 'Format payload import IPP tidak valid.' }, 400);
    }
    const result = await importWorkspaceIPP(env.DB, {
      bearerToken,
      picKey: body.picKey,
      year: body.year,
      section: body.section,
      projects: body.projects,
      months: body.months,
      preserveExistingBehavior: body.preserveExistingBehavior,
      sourceFileName: body.sourceFileName,
      importScope: body.importScope,
      projectSyncMode: body.projectSyncMode,
      selectedHubSyncProjects: body.selectedHubSyncProjects,
      hubLinkMap: body.hubLinkMap,
      removeHubProjectIds: body.removeHubProjectIds,
      excludeHubProjectIds: body.excludeHubProjectIds,
      envDefaultPassword,
    });
    return result.ok && result.data
      ? jsonResponse(request, env, result.data, 200)
      : jsonResponse(request, env, { error: result.error }, result.status);
  }

  // /api/years
  if (pathname === '/api/years') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method === 'GET') {
      const result = await getWorkspaceYearsMetadata(env.DB, {
        bearerToken,
        light: url.searchParams.get('light') === '1',
        envDefaultPassword,
      });
      return result.ok && result.data
        ? jsonResponse(request, env, result.data, 200)
        : jsonResponse(request, env, { error: result.error }, result.status);
    }

    if (method === 'POST') {
      const body = await readJsonBody<{ year?: unknown }>(request);
      if (!body) {
        return jsonResponse(request, env, { error: 'Format tahun tidak valid.' }, 400);
      }
      const result = await addWorkspaceCustomYear(env.DB, {
        bearerToken,
        year: body.year,
        envDefaultPassword,
      });
      return result.ok && result.data
        ? jsonResponse(request, env, result.data, 200)
        : jsonResponse(request, env, { error: result.error }, result.status);
    }

    return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
  }

  // /api/years/:year
  if (pathname.startsWith('/api/years/')) {
    if (!env.DB) return dbMissingResponse(request, env);
    const year = decodeURIComponent(pathname.slice('/api/years/'.length));
    if (method !== 'DELETE') {
      return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
    }
    const result = await deleteWorkspaceYear(env.DB, {
      bearerToken,
      year,
      envDefaultPassword,
    });
    return result.ok && result.data
      ? jsonResponse(request, env, result.data, 200)
      : jsonResponse(request, env, { error: result.error }, result.status);
  }

  // /api/backup/restore
  if (pathname === '/api/backup/restore') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method !== 'POST') {
      return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
    }
    const body = await readJsonBody<{ payload?: unknown; mode?: unknown; options?: unknown }>(request);
    if (!body) {
      return jsonResponse(request, env, { error: 'Format backup JSON tidak valid.' }, 400);
    }
    const result = await restoreWorkspaceYearlyBackup(env.DB, {
      bearerToken,
      payload: body.payload,
      mode: body.mode,
      options: body.options,
      envDefaultPassword,
    });
    return result.ok && result.data
      ? jsonResponse(request, env, result.data, 200)
      : jsonResponse(request, env, { error: result.error }, result.status);
  }

  // /api/backup/record (sync per-year backup timestamps across devices via D1 app_meta)
  if (pathname === '/api/backup/record') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method !== 'POST') {
      return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
    }
    const body = await readJsonBody<{ year?: unknown; availableYears?: unknown }>(request);
    if (!body) {
      return jsonResponse(request, env, { error: 'Format pencatatan backup tidak valid.' }, 400);
    }
    const result = await recordWorkspaceBackupHistory(env.DB, {
      bearerToken,
      year: body.year,
      availableYears: body.availableYears,
      envDefaultPassword,
    });
    return result.ok && result.data
      ? jsonResponse(request, env, result.data, 200)
      : jsonResponse(request, env, { error: result.error }, result.status);
  }

  // /api/bootstrap (unified 1-request startup replacing 6-request waterfall)
  if (pathname === '/api/bootstrap') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method !== 'GET') {
      return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
    }
    const isOptional = url.searchParams.get('optional') === '1';
    const { token, source } = getAuthTokenWithSource(request);
    const result = await getWorkspaceBootstrap(env.DB, {
      bearerToken: token,
      year: url.searchParams.get('year') || undefined,
      optional: isOptional,
      envDefaultPassword,
    });
    if (!result.ok || !result.data) {
      const extraHeaders =
        result.status === 401 && source === 'cookie'
          ? { 'Set-Cookie': buildClearSessionCookieHeader(request) }
          : undefined;
      return jsonResponse(request, env, { error: result.error }, result.status, extraHeaders);
    }
    const extraHeaders =
      !result.data.authenticated && source === 'cookie'
        ? { 'Set-Cookie': buildClearSessionCookieHeader(request) }
        : undefined;
    return jsonResponse(request, env, result.data, 200, extraHeaders);
  }

  // /api/sync (1-row D1 revision watermark check for quota-efficient auto-sync)
  if (pathname === '/api/sync') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method !== 'GET') {
      return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
    }
    const result = await getWorkspaceSyncRevision(env.DB, {
      bearerToken,
      year: url.searchParams.get('year') || undefined,
      envDefaultPassword,
    });
    return result.ok && result.data
      ? jsonResponse(request, env, result.data, 200)
      : jsonResponse(request, env, { error: result.error }, result.status);
  }

  // /api/activity
  if (pathname === '/api/activity') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method !== 'GET') {
      return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
    }
    const limitParam = Number(url.searchParams.get('limit') || '30');
    const result = await listWorkspaceActivityLogs(env.DB, {
      bearerToken,
      limit: Number.isFinite(limitParam) ? limitParam : 30,
      envDefaultPassword,
    });
    return result.ok && result.data
      ? jsonResponse(request, env, result.data, 200)
      : jsonResponse(request, env, { error: result.error }, result.status);
  }

  // /api/system/status (Admin R&D only)
  if (pathname === '/api/system/status') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method !== 'GET') {
      return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
    }
    const result = await getAdminSystemStatus(env.DB, {
      bearerToken,
      envDefaultPassword,
    });
    return result.ok && result.data
      ? jsonResponse(request, env, result.data, 200)
      : jsonResponse(request, env, { error: result.error }, result.status);
  }

  // /api/system/wa-reminder/ack (Admin R&D only)
  if (pathname === '/api/system/wa-reminder/ack') {
    if (!env.DB) return dbMissingResponse(request, env);
    if (method !== 'POST') {
      return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
    }
    const body = await readJsonBody<{ weekKey?: unknown; note?: unknown }>(request);
    if (!body) {
      return jsonResponse(request, env, { error: 'Format pencatatan tidak valid.' }, 400);
    }
    const result = await recordWaReminderAck(env.DB, {
      bearerToken,
      weekKey: body.weekKey,
      note: body.note,
      envDefaultPassword,
    });
    return result.ok && result.data
      ? jsonResponse(request, env, result.data, 200)
      : jsonResponse(request, env, { error: result.error }, result.status);
  }

  return null;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const pathname = normalizePathname(url.pathname);

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      const method = request.method.toUpperCase();
      if (method !== 'OPTIONS' && pathname !== '/api/auth/login' && !verifyCookieCsrf(request, env)) {
        return jsonResponse(
          request,
          env,
          { error: 'Permintaan ditolak demi keamanan sesi.' },
          403
        );
      }
      const staticRoute = STATIC_API_ROUTES[pathname];

      if (staticRoute) {
        const handler = staticRoute[method as keyof ApiRouteHandlers];
        if (!handler) {
          return jsonResponse(request, env, { error: 'Metode HTTP tidak didukung.' }, 405);
        }
        try {
          return await handler({
            request,
            env,
            params: {},
          });
        } catch (err) {
          console.error('Worker API error:', pathname, err);
          return jsonResponse(
            request,
            env,
            { error: 'Terjadi kesalahan pada server autentikasi. Silakan coba lagi.' },
            500
          );
        }
      }

      try {
        const workspaceResponse = await handleWorkspaceRoute(pathname, method, request, env);
        if (workspaceResponse) {
          return workspaceResponse;
        }
      } catch (err) {
        console.error('Worker workspace API error:', pathname, err);
        return jsonResponse(
          request,
          env,
          { error: 'Terjadi kesalahan pada server database. Silakan coba lagi.' },
          500
        );
      }

      if (method === 'OPTIONS') {
        return corsPreflightResponse(request, env);
      }
      return jsonResponse(request, env, { error: 'Endpoint API tidak ditemukan.' }, 404);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding (ASSETS) is not configured.', { status: 404 });
  },
};
