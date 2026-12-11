import { ensureSeeded } from '../_shared/authStore';
import { CloudflareEnv, PagesFunctionContext } from '../_shared/d1Types';
import { corsPreflightResponse, jsonResponse } from '../_shared/http';

export const onRequestOptions = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  return corsPreflightResponse(ctx.request, ctx.env);
};

export const onRequestGet = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  if (!ctx.env.DB) {
    return jsonResponse(
      ctx.request,
      ctx.env,
      { ok: false, engine: 'cloudflare-d1', error: 'Binding D1 (DB) belum dikonfigurasi.' },
      503
    );
  }
  try {
    await ensureSeeded(ctx.env.DB, ctx.env.DEFAULT_USER_PASSWORD);
    return jsonResponse(ctx.request, ctx.env, { ok: true, engine: 'cloudflare-d1' }, 200);
  } catch (err) {
    console.error('Health check failed:', err);
    const detail =
      err instanceof Error
        ? `${err.name}: ${err.message}`
        : typeof err === 'string'
          ? err
          : 'Unknown error';
    return jsonResponse(
      ctx.request,
      ctx.env,
      {
        ok: false,
        engine: 'cloudflare-d1',
        error: 'Gagal menginisialisasi database D1.',
        detail: detail.slice(0, 300),
      },
      500
    );
  }
};
