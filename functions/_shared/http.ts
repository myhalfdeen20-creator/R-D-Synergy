import { CloudflareEnv } from './d1Types';

function getAllowedOrigins(env: CloudflareEnv): string[] {
  const raw = env.ALLOWED_ORIGIN || '';
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function buildCorsHeaders(request: Request, env: CloudflareEnv): Record<string, string> {
  const origin = request.headers.get('Origin');
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  if (origin) {
    const allowed = getAllowedOrigins(env);
    if (allowed.includes(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Requested-With';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, OPTIONS';
    }
  }
  return headers;
}

export function jsonResponse(
  request: Request,
  env: CloudflareEnv,
  payload: unknown,
  status = 200
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...buildCorsHeaders(request, env),
    },
  });
}

export function corsPreflightResponse(request: Request, env: CloudflareEnv): Response {
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(request, env),
  });
}

export function getBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization') || '';
  const match = header.match(/^Bearer\s+([A-Za-z0-9._~+/-]+=*)$/i);
  return match ? match[1] : null;
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp) return cfIp.trim().slice(0, 64);
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded) return forwarded.split(',')[0].trim().slice(0, 64);
  return 'local';
}

export async function readJsonBody<T = Record<string, unknown>>(
  request: Request
): Promise<T | null> {
  try {
    const data = await request.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return null;
    }
    return data as T;
  } catch {
    return null;
  }
}
