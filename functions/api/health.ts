import { ensureSeeded, getAuthenticatedUser } from '../_shared/authStore';
import { CloudflareEnv, PagesFunctionContext } from '../_shared/d1Types';
import { corsPreflightResponse, getBearerToken, jsonResponse } from '../_shared/http';
import { ensureWorkspaceSchema, ensureWorkspaceSeeded } from '../_shared/workspaceStore';

export const onRequestOptions = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  return corsPreflightResponse(ctx.request, ctx.env);
};

export const onRequestGet = async (ctx: PagesFunctionContext<CloudflareEnv>) => {
  if (!ctx.env.DB) {
    return jsonResponse(
      ctx.request,
      ctx.env,
      { ok: false, engine: 'cloudflare-d1', error: 'Database belum dikonfigurasi.' },
      503
    );
  }
  try {
    const probe = await ctx.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    if (!probe || probe.ok !== 1) {
      return jsonResponse(
        ctx.request,
        ctx.env,
        { ok: false, engine: 'cloudflare-d1', error: 'Database tidak merespons.' },
        503
      );
    }

    const existingUsersTable = await ctx.env.DB.prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users' LIMIT 1`
    ).first<{ name: string }>();

    const existingProjectsTable = await ctx.env.DB.prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'projects' LIMIT 1`
    ).first<{ name: string }>();

    const url = new URL(ctx.request.url);
    const forceWorkspaceSeed = url.searchParams.get('seed') === 'workspace';
    let workspaceSeeded = Boolean(existingProjectsTable);

    if (forceWorkspaceSeed) {
      const session = await getAuthenticatedUser(
        ctx.env.DB,
        getBearerToken(ctx.request),
        ctx.env.DEFAULT_USER_PASSWORD
      );
      if (
        !session ||
        (session.user.role !== 'Manager R&D' && session.user.role !== 'Admin R&D')
      ) {
        return jsonResponse(
          ctx.request,
          ctx.env,
          { ok: false, error: 'Inisialisasi manual hanya diizinkan untuk Manager R&D atau Admin R&D.' },
          403
        );
      }
      await ensureSeeded(ctx.env.DB, ctx.env.DEFAULT_USER_PASSWORD);
      await ensureWorkspaceSchema(ctx.env.DB);
      await ensureWorkspaceSeeded(ctx.env.DB);
      workspaceSeeded = true;
    }

    return jsonResponse(
      ctx.request,
      ctx.env,
      {
        ok: true,
        engine: 'cloudflare-d1',
        authReady: Boolean(existingUsersTable),
        workspaceSeeded,
      },
      200
    );
  } catch (err) {
    console.error('Health check failed:', err);
    return jsonResponse(
      ctx.request,
      ctx.env,
      {
        ok: false,
        engine: 'cloudflare-d1',
        error: 'Pemeriksaan kesehatan database gagal.',
      },
      500
    );
  }
};
