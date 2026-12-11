import { ensureSeeded } from '../_shared/authStore';
import { CloudflareEnv, PagesFunctionContext } from '../_shared/d1Types';
import { corsPreflightResponse, jsonResponse } from '../_shared/http';

export const onRequestOptions = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  return corsPreflightResponse(ctx.request, ctx.env);
};

export const onRequestGet = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  if (!ctx.env.DB) {
    return jsonResponse(ctx.request, ctx.env, { ok: false, engine: 'cloudflare-d1' }, 503);
  }
  await ensureSeeded(ctx.env.DB, ctx.env.DEFAULT_USER_PASSWORD);
  return jsonResponse(ctx.request, ctx.env, { ok: true, engine: 'cloudflare-d1' }, 200);
};
