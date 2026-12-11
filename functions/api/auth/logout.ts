import { revokeSession } from '../../_shared/authStore';
import { CloudflareEnv, PagesFunctionContext } from '../../_shared/d1Types';
import {
  corsPreflightResponse,
  getBearerToken,
  jsonResponse,
} from '../../_shared/http';

export const onRequestOptions = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  return corsPreflightResponse(ctx.request, ctx.env);
};

export const onRequestPost = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  if (ctx.env.DB) {
    await revokeSession(ctx.env.DB, getBearerToken(ctx.request));
  }
  return jsonResponse(ctx.request, ctx.env, { ok: true }, 200);
};
