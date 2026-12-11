import { CloudflareEnv, PagesFunctionContext } from '../functions/_shared/d1Types';
import { corsPreflightResponse, jsonResponse } from '../functions/_shared/http';
import * as changePasswordHandler from '../functions/api/auth/change-password';
import * as loginHandler from '../functions/api/auth/login';
import * as logoutHandler from '../functions/api/auth/logout';
import * as meHandler from '../functions/api/auth/me';
import * as resetPasswordHandler from '../functions/api/auth/reset-password';
import * as healthHandler from '../functions/api/health';
import * as usersHandler from '../functions/api/users/index';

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
  OPTIONS?: RouteHandler;
}

const API_ROUTES: Record<string, ApiRouteHandlers> = {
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

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const pathname = normalizePathname(url.pathname);

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      const route = API_ROUTES[pathname];
      if (!route) {
        if (request.method === 'OPTIONS') {
          return corsPreflightResponse(request, env);
        }
        return jsonResponse(request, env, { error: 'Endpoint API tidak ditemukan.' }, 404);
      }

      const method = request.method.toUpperCase() as keyof ApiRouteHandlers;
      const handler = route[method];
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

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding (ASSETS) is not configured.', { status: 404 });
  },
};
