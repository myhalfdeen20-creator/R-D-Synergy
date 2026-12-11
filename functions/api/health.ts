import { ensureSeeded } from '../_shared/authStore';
import { CloudflareEnv, PagesFunctionContext } from '../_shared/d1Types';
import { corsPreflightResponse, jsonResponse } from '../_shared/http';
import { ensureWorkspaceSchema, ensureWorkspaceSeeded } from '../_shared/workspaceStore';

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
    // Check whether users table already existed before seeding so a cold staging DB
    // never runs 18x PBKDF2 auth seed AND 142-row workspace seed in the same Worker invocation.
    const existingUsersTable = await ctx.env.DB.prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users' LIMIT 1`
    ).first<{ name: string }>();

    await ensureSeeded(ctx.env.DB, ctx.env.DEFAULT_USER_PASSWORD);
    await ensureWorkspaceSchema(ctx.env.DB);

    const url = new URL(ctx.request.url);
    const forceWorkspaceSeed = url.searchParams.get('seed') === 'workspace';
    let workspaceSeeded = false;

    if (existingUsersTable || forceWorkspaceSeed) {
      await ensureWorkspaceSeeded(ctx.env.DB);
      workspaceSeeded = true;
    }

    return jsonResponse(
      ctx.request,
      ctx.env,
      {
        ok: true,
        engine: 'cloudflare-d1',
        authReady: true,
        workspaceSeeded,
      },
      200
    );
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
