import { UserAccount } from '../types';

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '')
  .trim()
  .replace(/\/+$/, '');

// Session Bearer token lives strictly in JS memory (never persisted to localStorage/sessionStorage)
let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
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
    requireAuth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, requireAuth = false } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (memoryAuthToken) {
    headers['Authorization'] = `Bearer ${memoryAuthToken}`;
  } else if (requireAuth) {
    throw new Error('Sesi login belum aktif. Silakan masuk terlebih dahulu.');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Tidak dapat terhubung ke server autentikasi. Periksa koneksi Anda.');
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const message =
      typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : 'Permintaan autentikasi gagal. Silakan coba lagi.';
    throw new Error(message);
  }

  return payload as T;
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
  if (!token) return;
  try {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
  } catch {
    // Best-effort server session revocation
  }
}

export async function fetchAuthenticatedUser(): Promise<UserAccount | null> {
  if (!getAuthToken()) return null;
  try {
    const data = await apiRequest<{ user: UserAccount }>('/api/auth/me', {
      method: 'GET',
      requireAuth: true,
    });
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
    requireAuth: true,
  });
  return data.user;
}

export async function resetMemberPassword(
  userId: string
): Promise<{ userId: string; username: string }> {
  return apiRequest<{ userId: string; username: string }>('/api/auth/reset-password', {
    method: 'POST',
    body: { userId },
    requireAuth: true,
  });
}

export async function fetchDatabaseUsers(): Promise<UserAccount[]> {
  const data = await apiRequest<{ users: UserAccount[] }>('/api/users', {
    method: 'GET',
    requireAuth: true,
  });
  return data.users;
}

export async function syncDatabaseUsers(users: UserAccount[]): Promise<UserAccount[]> {
  const data = await apiRequest<{ users: UserAccount[] }>('/api/users', {
    method: 'PUT',
    body: { users },
    requireAuth: true,
  });
  return data.users;
}
