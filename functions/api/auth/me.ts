import { getAuthenticatedUser } from '../../_shared/authStore';
import { CloudflareEnv, PagesFunctionContext } from '../../_shared/d1Types';
import {
  buildClearSessionCookieHeader,
  corsPreflightResponse,
  getAuthTokenWithSource,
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

  const url = new URL(ctx.request.url);
  const isOptional = url.searchParams.get('optional') === '1';
  const { token, source } = getAuthTokenWithSource(ctx.request);
  const session = await getAuthenticatedUser(
    ctx.env.DB,
    token,
    ctx.env.DEFAULT_USER_PASSWORD
  );
  if (!session) {
    const clearHeaders =
      source === 'cookie'
        ? { 'Set-Cookie': buildClearSessionCookieHeader(ctx.request) }
        : undefined;
    if (isOptional) {
      return jsonResponse(
        ctx.request,
        ctx.env,
        { authenticated: false, user: null },
        200,
        clearHeaders
      );
    }
    return jsonResponse(
      ctx.request,
      ctx.env,
      { error: 'Sesi tidak valid.' },
      401,
      clearHeaders
    );
  }

  return jsonResponse(ctx.request, ctx.env, { authenticated: true, user: session.user }, 200);
};
