import { listUsersDirectory, syncUsersDirectory } from '../../_shared/authStore';
import { CloudflareEnv, PagesFunctionContext } from '../../_shared/d1Types';
import {
  corsPreflightResponse,
  getBearerToken,
  jsonResponse,
  readJsonBody,
  verifyCookieCsrf,
} from '../../_shared/http';

export const onRequestOptions = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  return corsPreflightResponse(ctx.request, ctx.env);
};

export const onRequestGet = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  if (!ctx.env.DB) {
    return jsonResponse(
      ctx.request,
      ctx.env,
      { error: 'Binding database Cloudflare D1 (DB) belum dikonfigurasi.' },
      503
    );
  }

  const result = await listUsersDirectory(
    ctx.env.DB,
    getBearerToken(ctx.request),
    ctx.env.DEFAULT_USER_PASSWORD
  );
  if (!result.ok || !result.data) {
    return jsonResponse(
      ctx.request,
      ctx.env,
      { error: result.error || 'Gagal membaca daftar akun.' },
      result.status
    );
  }
  return jsonResponse(ctx.request, ctx.env, result.data, 200);
};

export const onRequestPut = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  if (!verifyCookieCsrf(ctx.request, ctx.env)) {
    return jsonResponse(
      ctx.request,
      ctx.env,
      { error: 'Permintaan ditolak demi keamanan sesi.' },
      403
    );
  }
  if (!ctx.env.DB) {
    return jsonResponse(
      ctx.request,
      ctx.env,
      { error: 'Binding database Cloudflare D1 (DB) belum dikonfigurasi.' },
      503
    );
  }

  const body = await readJsonBody<{ users?: unknown }>(ctx.request);
  if (!body) {
    return jsonResponse(ctx.request, ctx.env, { error: 'Format permintaan tidak valid.' }, 400);
  }

  const result = await syncUsersDirectory(ctx.env.DB, {
    bearerToken: getBearerToken(ctx.request),
    users: body.users,
    envDefaultPassword: ctx.env.DEFAULT_USER_PASSWORD,
  });

  if (!result.ok || !result.data) {
    return jsonResponse(
      ctx.request,
      ctx.env,
      { error: result.error || 'Gagal menyimpan direktori akun.' },
      result.status
    );
  }

  return jsonResponse(ctx.request, ctx.env, result.data, 200);
};
