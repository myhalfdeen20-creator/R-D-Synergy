import { revokeSession } from '../../_shared/authStore';
import { CloudflareEnv, PagesFunctionContext } from '../../_shared/d1Types';
import {
  buildClearSessionCookieHeader,
  corsPreflightResponse,
  getBearerToken,
  jsonResponse,
  verifyCookieCsrf,
} from '../../_shared/http';

export const onRequestOptions = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  return corsPreflightResponse(ctx.request, ctx.env);
};

export const onRequestPost = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  if (!verifyCookieCsrf(ctx.request, ctx.env)) {
    return jsonResponse(
      ctx.request,
      ctx.env,
      { error: 'Permintaan ditolak demi keamanan sesi.' },
      403
    );
  }
  if (ctx.env.DB) {
    await revokeSession(ctx.env.DB, getBearerToken(ctx.request));
  }
  return jsonResponse(ctx.request, ctx.env, { ok: true }, 200, {
    'Set-Cookie': buildClearSessionCookieHeader(ctx.request),
  });
};
