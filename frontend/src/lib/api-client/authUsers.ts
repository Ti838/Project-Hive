// Auth and Users API client endpoints (login, register, sessions, profile, discovery, skills).

import type { User, UserSession, UserSettings } from '@/types';
import { clearTokens, getRefreshToken, request } from './client';

export const authApi = {
  register: (body: {
    first_name: string;
    last_name: string;
    email: string;
    password: string;
    termsAccepted: true;
    country?: string;
    university?: string;
    universityId?: string;
    department?: string;
    major?: string;
    academicLevel?: string;
    turnstileToken?: string;
  }) => request<{ message: string; emailSent?: boolean; requiresVerification?: boolean }>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  login: (email: string, password: string, deviceMeta?: any, remember = true) =>
    request<{ accessToken: string; refreshToken: string; user: User; requiresVerification?: boolean; email?: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, deviceMeta, remember }),
    }),

  resendVerification: (email: string) =>
    request<{ message: string }>('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email }) }),

  logout: async () => {
    const refresh = getRefreshToken();
    try {
      await request('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: refresh }) });
    } finally {
      clearTokens();
    }
  },

  forgotPassword: (email: string) =>
    request<{ message: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),

  resetPassword: (token: string, password: string) =>
    request<{ message: string }>('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) }),

  verifyEmail: (token: string) =>
    request<{ message: string }>(`/auth/verify-email?token=${encodeURIComponent(token)}`),

  providers: () =>
    request<{ providers: { google: boolean; github: boolean } }>('/auth/providers'),

  oauthInitiate: (provider: 'google' | 'github') =>
    request<{ url: string }>(`/auth/oauth/${provider}`),

  oauthCallback: (supabaseAccessToken: string) =>
    request<{ message: string; accessToken: string; refreshToken: string; user: User }>('/auth/oauth/callback', {
      method: 'POST',
      body: JSON.stringify({ supabaseAccessToken }),
    }),

  oauthCodeExchange: (code: string) =>
    request<{ message: string; accessToken: string; refreshToken: string; user: User }>('/auth/oauth/code', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  googleInitiate: () =>
    request<{ url: string }>('/auth/oauth/google'),

  googleCodeExchange: (code: string) =>
    request<{ message: string; accessToken: string; refreshToken: string; user: User }>('/auth/oauth/code', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  googleCallback: (userData: { supabaseAccessToken: string }) =>
    request<{ message: string; accessToken: string; refreshToken: string; user: User }>('/auth/oauth/callback', {
      method: 'POST',
      body: JSON.stringify({ supabaseAccessToken: userData.supabaseAccessToken }),
    }),
};

export const usersApi = {
  me: () => request<User>('/users/me'),
  getById: (id: string) => request<User>(`/users/${id}`),
  update: (data: Partial<User>) =>
    request<{ user: User }>('/users/me', { method: 'PUT', body: JSON.stringify(data) }),
  search: (q: string, filters?: Record<string, string>) => {
    const params = new URLSearchParams({ q, ...filters });
    return request<{ users: User[] }>(`/users/search?${params}`);
  },
  getPeople: (
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      university?: string;
      major?: string;
      skill?: string;
      status?: string;
    } | number,
    limitArg?: number
  ) => {
    let page = 1;
    let limit = 20;
    let search: string | undefined;
    let university: string | undefined;
    let major: string | undefined;
    let skill: string | undefined;
    let status: string | undefined;

    if (typeof params === 'number') {
      page = params;
      if (typeof limitArg === 'number') limit = limitArg;
    } else if (params && typeof params === 'object') {
      if (params.page !== undefined) page = params.page;
      if (params.limit !== undefined) limit = params.limit;
      search = params.search;
      university = params.university;
      major = params.major;
      skill = params.skill;
      status = params.status;
    }

    const q = new URLSearchParams();
    q.set('page', String(page));
    q.set('limit', String(limit));
    if (search) q.set('search', search);
    if (university) q.set('university', university);
    if (major) q.set('major', major);
    if (skill) q.set('skill', skill);
    if (status) q.set('status', status);

    return request<{ users: User[]; total: number; page: number; pages: number }>(`/users?${q.toString()}`);
  },
  getRecommended: () =>
    request<{ users: Array<User & { reason?: string }> }>('/users/recommended'),
  endorseSkill: (userId: string, skillId: string) =>
    request<{ endorsed: boolean; endorsements: number }>(`/users/${userId}/skills/${skillId}/endorse`, { method: 'POST' }),
  changePassword: (arg1: string | { currentPassword?: string; newPassword?: string }, arg2?: string) => {
    const body = typeof arg1 === 'string' ? { currentPassword: arg1, newPassword: arg2 } : arg1;
    return request<{ message: string }>('/users/me/password', { method: 'PATCH', body: JSON.stringify(body) });
  },
  deleteOwnAccount: (id: string, password?: string) =>
    request<{ ok: boolean; message: string }>(`/users/${id}`, {
      method: 'DELETE',
      ...(password !== undefined ? { body: JSON.stringify({ password }) } : {}),
    }),
  exportData: () => request<Record<string, any>>('/users/me/export'),
  updateSettings: (settings: Partial<UserSettings>) =>
    request<{ message: string; settings: UserSettings; user: User }>('/users/me/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    }),
  getUserFriends: (id: string) =>
    request<{ friends: User[] }>(`/users/${id}/friends`),
  getSessions: () =>
    request<{ sessions: UserSession[] }>('/users/me/sessions'),
  revokeSession: (id: string) =>
    request<{ message: string }>(`/users/me/sessions/${id}`, { method: 'DELETE' }),
  revokeOtherSessions: () =>
    request<{ message: string }>('/users/me/sessions/revoke-others', { method: 'POST' }),
};
