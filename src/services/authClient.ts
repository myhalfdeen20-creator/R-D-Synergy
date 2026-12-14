import { UserAccount } from '../types';
import { parseJsonApiPayload } from '../utils/apiResponseGuard';

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '')
  .trim()
  .replace(/\/+$/, '');

// Session Bearer token lives strictly in JS memory (never persisted to localStorage/sessionStorage)
let memoryAuthToken: string | null = null;
let latestAuthSyncRevision: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export function consumeLatestAuthSyncRevision(): string | null {
  const rev = latestAuthSyncRevision;
  latestAuthSyncRevision = null;
  return rev;
}

export interface LoginResponse {
  token: string;
  expiresAt: number;
  user: UserAccount;
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT';
    body?: unknown;
  } = {}
): Promise<T> {
  const { method = 'GET', body } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (memoryAuthToken) {
    headers['Authorization'] = `Bearer ${memoryAuthToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Tidak dapat terhubung ke server autentikasi. Periksa koneksi Anda.');
  }

  return parseJsonApiPayload<T & Record<string, unknown>>(
    response,
    'Permintaan autentikasi gagal. Silakan coba lagi.'
  );
}

export async function loginWithCredentials(
  username: string,
  password: string
): Promise<LoginResponse> {
  const result = await apiRequest<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: { username, password },
  });
  setAuthToken(result.token);
  return result;
}

export async function logoutSession(): Promise<void> {
  const token = getAuthToken();
  setAuthToken(null);
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  try {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers,
    });
  } catch {
    // Best-effort server session revocation
  }
}

export async function fetchAuthenticatedUser(): Promise<UserAccount | null> {
  try {
    const data = await apiRequest<{ authenticated?: boolean; user: UserAccount | null }>(
      '/api/auth/me?optional=1',
      {
        method: 'GET',
      }
    );
    if (!data.user) {
      setAuthToken(null);
      return null;
    }
    return data.user;
  } catch {
    setAuthToken(null);
    return null;
  }
}

export async function changeCurrentUserPassword(
  currentPassword: string,
  newPassword: string
): Promise<UserAccount> {
  const data = await apiRequest<{ user: UserAccount }>('/api/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
  return data.user;
}

export async function resetMemberPassword(
  userId: string
): Promise<{ userId: string; username: string }> {
  return apiRequest<{ userId: string; username: string }>('/api/auth/reset-password', {
    method: 'POST',
    body: { userId },
  });
}

export async function fetchDatabaseUsers(): Promise<UserAccount[]> {
  const data = await apiRequest<{ users?: UserAccount[] }>('/api/users', {
    method: 'GET',
  });
  if (!Array.isArray(data.users)) {
    throw new Error('Respons daftar tim dari server tidak valid.');
  }
  return data.users;
}

export async function syncDatabaseUsers(users: UserAccount[]): Promise<UserAccount[]> {
  const data = await apiRequest<{ users?: UserAccount[]; revision?: string }>('/api/users', {
    method: 'PUT',
    body: { users },
  });
  if (!Array.isArray(data.users)) {
    throw new Error('Respons sinkronisasi tim dari server tidak valid.');
  }
  if (typeof data.revision === 'string' && data.revision.trim()) {
    latestAuthSyncRevision = data.revision.trim();
  }
  return data.users;
}
