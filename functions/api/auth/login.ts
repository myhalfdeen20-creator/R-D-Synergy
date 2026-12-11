import { loginWithPassword } from '../../_shared/authStore';
import { CloudflareEnv, PagesFunctionContext } from '../../_shared/d1Types';
import {
  buildSessionCookieHeader,
  corsPreflightResponse,
  getClientIp,
  jsonResponse,
  readJsonBody,
} from '../../_shared/http';

export const onRequestOptions = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  return corsPreflightResponse(ctx.request, ctx.env);
};

export const onRequestPost = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  if (!ctx.env.DB) {
    return jsonResponse(
      ctx.request,
      ctx.env,
      { error: 'Binding database Cloudflare D1 (DB) belum dikonfigurasi.' },
      503
    );
  }

  const body = await readJsonBody<{ username?: unknown; password?: unknown }>(ctx.request);
  if (!body) {
    return jsonResponse(ctx.request, ctx.env, { error: 'Format permintaan tidak valid.' }, 400);
  }

  const result = await loginWithPassword(ctx.env.DB, {
    username: body.username,
    password: body.password,
    clientIp: getClientIp(ctx.request),
    envDefaultPassword: ctx.env.DEFAULT_USER_PASSWORD,
  });

  if (!result.ok || !result.data) {
    return jsonResponse(
      ctx.request,
      ctx.env,
      { error: result.error || 'Username atau kata sandi salah.' },
      result.status
    );
  }

  const maxAgeSeconds = Math.max(
    60,
    Math.floor((result.data.expiresAt - Date.now()) / 1000)
  );
  return jsonResponse(ctx.request, ctx.env, result.data, 200, {
    'Set-Cookie': buildSessionCookieHeader(ctx.request, result.data.token, maxAgeSeconds),
  });
};
