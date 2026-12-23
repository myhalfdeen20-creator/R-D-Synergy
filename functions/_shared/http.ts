import { CloudflareEnv } from './d1Types';

export const SESSION_COOKIE_NAME = 'rd_synergy_session';
const TOKEN_PATTERN = /^[A-Za-z0-9._~+/-]+=*$/;
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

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
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    Vary: 'Origin',
  };
  if (origin) {
    const allowed = getAllowedOrigins(env);
    if (allowed.includes(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Credentials'] = 'true';
      headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Requested-With';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    }
  }
  return headers;
}

export function jsonResponse(
  request: Request,
  env: CloudflareEnv,
  payload: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...buildCorsHeaders(request, env),
      ...(extraHeaders || {}),
    },
  });
}

export function corsPreflightResponse(request: Request, env: CloudflareEnv): Response {
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(request, env),
  });
}

export function parseCookieHeader(cookieHeader: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(rawVal);
    } catch {
      cookies[name] = rawVal;
    }
  }
  return cookies;
}

export function getAuthTokenWithSource(request: Request): {
  token: string | null;
  source: 'bearer' | 'cookie' | 'none';
} {
  const header = request.headers.get('Authorization') || '';
  const match = header.match(/^Bearer\s+([A-Za-z0-9._~+/-]+=*)$/i);
  if (match) {
    return { token: match[1], source: 'bearer' };
  }

  const cookies = parseCookieHeader(request.headers.get('Cookie'));
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && TOKEN_PATTERN.test(cookieToken)) {
    return { token: cookieToken, source: 'cookie' };
  }

  return { token: null, source: 'none' };
}

export function getBearerToken(request: Request): string | null {
  return getAuthTokenWithSource(request).token;
}

export function isSecureRequest(request: Request): boolean {
  const forwardedProto = (request.headers.get('X-Forwarded-Proto') || '').toLowerCase();
  if (forwardedProto.split(',').some((p) => p.trim() === 'https')) {
    return true;
  }
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildSessionCookieHeader(
  request: Request,
  token: string,
  maxAgeSeconds = 12 * 60 * 60
): string {
  const safeMaxAge = Math.max(0, Math.floor(maxAgeSeconds));
  if (isSecureRequest(request)) {
    return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${safeMaxAge}; SameSite=None; Secure; Partitioned`;
  }
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${safeMaxAge}; SameSite=Lax`;
}

export function buildClearSessionCookieHeader(request: Request): string {
  if (isSecureRequest(request)) {
    return `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=None; Secure; Partitioned`;
  }
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`;
}

/**
 * Enforces CSRF protection for cookie-authenticated mutating requests (POST/PUT/PATCH/DELETE).
 * Accepts requests that carry either the custom `X-Requested-With: XMLHttpRequest` header
 * or a same-origin / explicitly allowlisted `Origin` header.
 */
export function verifyCookieCsrf(request: Request, env: CloudflareEnv): boolean {
  const method = request.method.toUpperCase();
  if (!MUTATING_METHODS.has(method)) return true;

  const { source } = getAuthTokenWithSource(request);
  if (source !== 'cookie') return true;

  const requestedWith = (request.headers.get('X-Requested-With') || '').trim();
  if (requestedWith === 'XMLHttpRequest') {
    return true;
  }

  const origin = (request.headers.get('Origin') || '').trim();
  if (!origin) {
    return false;
  }

  const allowed = getAllowedOrigins(env);
  if (allowed.includes(origin)) {
    return true;
  }

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = (
      request.headers.get('X-Forwarded-Host') ||
      request.headers.get('Host') ||
      new URL(request.url).host
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(originHost && expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp) return cfIp.trim().slice(0, 64);
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded) return forwarded.split(',')[0].trim().slice(0, 64);
  return 'local';
}

const DEFAULT_MAX_JSON_BODY_BYTES = 4 * 1024 * 1024;

export async function readJsonBody<T = Record<string, unknown>>(
  request: Request,
  maxBytes = DEFAULT_MAX_JSON_BODY_BYTES
): Promise<T | null> {
  try {
    const contentLengthHeader = request.headers.get('Content-Length');
    if (contentLengthHeader) {
      const declaredBytes = Number(contentLengthHeader);
      if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
        return null;
      }
    }
    const rawText = await request.text();
    if (new TextEncoder().encode(rawText).byteLength > maxBytes) {
      return null;
    }
    const data = JSON.parse(rawText);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return null;
    }
    return data as T;
  } catch {
    return null;
  }
}
