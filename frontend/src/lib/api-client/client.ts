// Core HTTP fetch client: bearer/refresh token handling, device headers, and automatic retry.

import type { User } from '@/types';
import { getCachedDeviceTelemetry } from '@/lib/deviceTelemetry';

const DEFAULT_API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://projecthive-backend.onrender.com/api';

export function getBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const { hostname } = window.location;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:5000/api';
    }
  }
  return DEFAULT_API_URL.replace(/\/+$/, '');
}

// ─── Token helpers ─────────────────────────────────────────────────────────────

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('access_token');
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('refresh_token');
}

export function setTokens(access: string, refresh: string): void {
  localStorage.setItem('access_token', access);
  localStorage.setItem('refresh_token', refresh);
}

export function clearTokens(): void {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('user_data');
}

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem('user_data');
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: User): void {
  localStorage.setItem('user_data', JSON.stringify(user));
}

// ─── Token refresh with Mutex / Lock ──────────────────────────────────────────

let activeRefreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const refresh = getRefreshToken();
      if (!refresh || refresh === getAccessToken()) {
        throw new Error('No refresh token');
      }

      const res = await fetch(`${getBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: refresh }),
        credentials: 'include',
      });

      if (!res.ok) {
        clearTokens();
        try {
          const { useAuthStore } = await import('@/lib/store');
          useAuthStore.getState().logout();
        } catch { /* non-fatal store sync */ }
        throw new Error('Refresh failed');
      }

      const data = await res.json();
      const newAccess = data.accessToken;
      const newRefresh = data.refreshToken || refresh;

      if (!newAccess) {
        clearTokens();
        try {
          const { useAuthStore } = await import('@/lib/store');
          useAuthStore.getState().logout();
        } catch { /* non-fatal store sync */ }
        throw new Error('No access token received');
      }

      setTokens(newAccess, newRefresh);

      try {
        const { useAuthStore } = await import('@/lib/store');
        useAuthStore.getState().setSessionTokens(newAccess, newRefresh);
      } catch { /* non-fatal store sync */ }

      return newAccess;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

// ─── Core fetch wrapper ────────────────────────────────────────────────────────

export type ApiResult<T> = T & { ok: boolean; status: number; error?: string };

export async function request<T = unknown>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResult<T>> {
  const BASE_URL = getBaseUrl();
  let token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  if (endpoint.includes('/admin')) {
    try {
      const telemetry = getCachedDeviceTelemetry();
      if (telemetry) {
        const cleanHeader = (val: string) => val.replace(/[^\x20-\x7E]/g, '').slice(0, 200);
        if (telemetry.deviceModel) headers['x-device-model'] = cleanHeader(telemetry.deviceModel);
        if (telemetry.gpuRenderer) headers['x-device-gpu'] = cleanHeader(telemetry.gpuRenderer);
      }
    } catch { /* non-fatal telemetry lookup */ }
  }

  const isAiEndpoint = endpoint.startsWith('/ai') || endpoint.includes('ai-review');
  const timeoutDuration = isAiEndpoint ? 90000 : 35000;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutDuration);

  try {
    let res = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      signal: options.signal || controller.signal,
      headers,
      credentials: 'include',
    });

    const isAuthEndpoint =
      endpoint.includes('/auth/login') ||
      endpoint.includes('/auth/refresh') ||
      endpoint.includes('/auth/register');
    if (res.status === 401 && !isAuthEndpoint) {
      try {
        token = await refreshAccessToken();
        headers['Authorization'] = `Bearer ${token}`;
        res = await fetch(`${BASE_URL}${endpoint}`, {
          ...options,
          signal: options.signal || controller.signal,
          headers,
          credentials: 'include',
        });
      } catch {
        clearTokens();
        if (typeof window !== 'undefined') {
          const path = window.location.pathname;
          if (path.startsWith('/admin') && !path.startsWith('/admin/login')) {
            window.location.href = '/admin/login';
          } else if (!path.startsWith('/login') && !path.startsWith('/admin/login')) {
            window.location.href = '/login';
          }
        }
        return { ok: false, status: 401, error: 'Session expired' } as ApiResult<T>;
      }
    }

    const contentType = res.headers.get('content-type');
    if (!contentType?.includes('application/json')) {
      return { ok: res.ok, status: res.status } as ApiResult<T>;
    }

    const data = await res.json().catch(() => ({}));
    return { ...data, ok: res.ok, status: res.status };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return {
        ok: false,
        status: 504,
        error: 'The request timed out. Please try again.',
      } as ApiResult<T>;
    }
    return {
      ok: false,
      status: 0,
      error: err?.message || 'Network request failed. Please check your connection.',
    } as ApiResult<T>;
  } finally {
    clearTimeout(timeoutId);
  }
}
