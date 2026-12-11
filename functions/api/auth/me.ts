import { getAuthenticatedUser } from '../../_shared/authStore';
import { CloudflareEnv, PagesFunctionContext } from '../../_shared/d1Types';
import {
  corsPreflightResponse,
  getBearerToken,
  jsonResponse,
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

  const token = getBearerToken(ctx.request);
  const session = await getAuthenticatedUser(
    ctx.env.DB,
    token,
    ctx.env.DEFAULT_USER_PASSWORD
  );
  if (!session) {
    return jsonResponse(ctx.request, ctx.env, { error: 'Sesi tidak valid.' }, 401);
  }

  return jsonResponse(ctx.request, ctx.env, { user: session.user }, 200);
};
