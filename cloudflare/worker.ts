import { handleApiRequest, normalizeApiPathname } from '../functions/_shared/apiRouter';
import { CloudflareEnv } from '../functions/_shared/d1Types';

export interface AssetsFetcher {
  fetch(input: Request | string | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv extends CloudflareEnv {
  ASSETS?: AssetsFetcher;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const pathname = normalizeApiPathname(url.pathname);

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }

    if (env.ASSETS) {
      const response = await env.ASSETS.fetch(request);
      if (pathname.startsWith('/assets/')) {
        const contentType = response.headers.get('content-type') || '';
        if (contentType.toLowerCase().includes('text/html')) {
          return new Response('Asset not found', {
            status: 404,
            headers: {
              'content-type': 'text/plain; charset=utf-8',
              'cache-control': 'no-store',
            },
          });
        }
      }
      return response;
    }

    return new Response('Static assets binding (ASSETS) is not configured.', { status: 404 });
  },
};
