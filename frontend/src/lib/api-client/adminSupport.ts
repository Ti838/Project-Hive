// Admin moderation/telemetry and student support ticket API client endpoints.

import type {
  AdminAuditLog,
  AdminHealth,
  AdminStats,
  ContentReport,
  Post,
  Project,
  SystemFlags,
  Team,
  User,
  UserStrike,
} from '@/types';
import { request } from './client';
import type { RemoteBrandingPayload } from '@/lib/brandConfig';

export const adminApi = {
  getMe: () => request<{ id: string; email: string; role: string; permissions: string[] }>('/admin/me'),
  getStats: () => request<AdminStats>('/admin/stats'),
  getHealth: () => request<AdminHealth>('/admin/health'),
  getSecurityPosture: () =>
    request<{
      score: number;
      postureStatus: string;
      kpis: {
        totalUsers: number;
        verifiedUsers: number;
        unverifiedUsers: number;
        bannedUsers: number;
        adminCount: number;
        activeSessionsCount: number;
        pendingReportsCount: number;
      };
      flags: Record<string, boolean>;
      admins: Array<{
        id: string;
        email: string;
        name: string;
        role: string;
        isVerified: boolean;
        isBanned: boolean;
        createdAt: string;
        avatar?: string;
        avatarColor?: string;
      }>;
      recentAuditLogs: any[];
      timestamp: string;
    }>('/admin/security/posture'),
  triggerBreakGlass: (reason: string) =>
    request<{ ok: boolean; message: string; timestamp: string }>('/admin/security/break-glass', {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  getUserSessionsAdmin: (userId: string) =>
    request<{ sessions: any[] }>(`/admin/users/${userId}/sessions`),
  revokeSessionAdmin: (userId: string, sessionId: string) =>
    request<{ message: string }>(`/admin/users/${userId}/sessions/${sessionId}`, { method: 'DELETE' }),
  getClientTelemetry: () =>
    request<{
      ip: string;
      isPrivate: boolean;
      deviceModel: string | null;
      gpu: string | null;
      userAgent: string;
      timestamp: string;
    }>('/admin/client-telemetry'),
  getUsers: (params?: { search?: string; role?: string; status?: string; page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.role) q.set('role', params.role);
    if (params?.status) q.set('status', params.status);
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return request<{ users: User[]; total: number; page: number; limit: number }>(`/admin/users${qs ? `?${qs}` : ''}`);
  },
  banUser: (id: string, is_banned: boolean, reason?: string) =>
    request<{ message: string; user: User }>(`/admin/users/${id}/ban`, {
      method: 'PATCH',
      body: JSON.stringify({ is_banned, reason }),
    }),
  changeRole: (id: string, role: string) =>
    request<{ message: string; user: User }>(`/admin/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  deleteUser: (id: string) =>
    request<{ message: string }>(`/admin/users/${id}`, { method: 'DELETE' }),
  getUserStrikes: (id: string) =>
    request<{ strikes: UserStrike[]; strikeCount: number }>(`/admin/users/${id}/strikes`),
  issueStrike: (id: string, body: { reason: string; severity?: string }) =>
    request<{ message: string; strike: UserStrike; totalStrikes: number; isBanned: boolean }>(`/admin/users/${id}/strikes`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getReports: (params?: { status?: string; target_type?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.target_type) q.set('target_type', params.target_type);
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.offset) q.set('offset', String(params.offset));
    const qs = q.toString();
    return request<{ reports: ContentReport[]; total: number }>(`/admin/reports${qs ? `?${qs}` : ''}`);
  },
  resolveReport: (id: string, body: { status: 'resolved' | 'dismissed'; resolution_notes?: string; action_taken?: string }) =>
    request<{ message: string; report: ContentReport }>(`/admin/reports/${id}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  getPosts: (params?: { search?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.offset) q.set('offset', String(params.offset));
    const qs = q.toString();
    return request<{ posts: Post[]; total: number }>(`/admin/posts${qs ? `?${qs}` : ''}`);
  },
  deletePost: (id: string) =>
    request<{ message: string }>(`/admin/posts/${id}`, { method: 'DELETE' }),
  getTeams: (params?: { search?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.offset) q.set('offset', String(params.offset));
    const qs = q.toString();
    return request<{ teams: Team[]; total: number }>(`/admin/teams${qs ? `?${qs}` : ''}`);
  },
  deleteTeam: (id: string) =>
    request<{ message: string }>(`/admin/teams/${id}`, { method: 'DELETE' }),
  getProjects: (params?: { search?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.offset) q.set('offset', String(params.offset));
    const qs = q.toString();
    return request<{ projects: Project[]; total: number }>(`/admin/projects${qs ? `?${qs}` : ''}`);
  },
  deleteProject: (id: string) =>
    request<{ message: string }>(`/admin/projects/${id}`, { method: 'DELETE' }),
  featureProject: (id: string, is_featured: boolean) =>
    request<{ message: string; project: Project }>(`/admin/projects/${id}/feature`, {
      method: 'PATCH',
      body: JSON.stringify({ is_featured }),
    }),
  getSystemFlags: () => request<{ flags: SystemFlags }>('/admin/flags'),
  updateFlags: (flags: Partial<SystemFlags>) =>
    request<{ message: string; flags: SystemFlags }>('/admin/flags', {
      method: 'PATCH',
      body: JSON.stringify({ flags }),
    }),
  getBranding: () => request<{ ok: boolean; branding: RemoteBrandingPayload }>('/admin/branding'),
  updateBranding: (branding: RemoteBrandingPayload) =>
    request<{ ok: boolean; message: string; branding: RemoteBrandingPayload }>('/admin/branding', {
      method: 'PATCH',
      body: JSON.stringify({ branding }),
    }),
  purgeCache: () =>
    request<{ ok: boolean; message: string }>('/admin/cache/purge', {
      method: 'POST',
    }),
  getAuditLogs: (params?: { page?: number; limit?: number; action?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.action) q.set('action', params.action);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString();
    return request<{ logs: AdminAuditLog[]; total: number; page: number; limit: number }>(`/admin/audit-logs${qs ? `?${qs}` : ''}`);
  },
  getFlags: () => request<{ flags: SystemFlags }>('/admin/flags'),
  getTickets: (skip = 0, limit = 100) =>
    request<{ tickets: any[]; total: number }>(`/admin/tickets?skip=${skip}&limit=${limit}`),
  resolveTicket: (id: string, status = 'resolved') =>
    request<{ message: string; ticket: any }>(`/admin/tickets/${id}/resolve`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteTicket: (id: string) =>
    request<{ message: string }>(`/admin/tickets/${id}`, { method: 'DELETE' }),
  superAdminLogin: (email: string, password: string) =>
    request<{ ok?: boolean; success?: boolean; token?: string; accessToken?: string; user?: any; admin?: any; message?: string; error?: string }>('/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  promoteMe: () =>
    request<{ message: string; role: string }>('/admin/promote-me', { method: 'POST' }),
  getDevices: () =>
    request<{
      totalActiveSessions: number;
      deviceCategoryCount: Record<string, number>;
      browserCount: Record<string, number>;
      osCount: Record<string, number>;
      recentSessions: any[];
    }>('/admin/devices'),
  getUserSessions: (userId: string) =>
    request<{ sessions: any[] }>(`/admin/users/${userId}/sessions`),
  revokeUserSession: (userId: string, sessionId: string) =>
    request<{ message: string }>(`/admin/users/${userId}/sessions/${sessionId}`, { method: 'DELETE' }),
};

export const supportApi = {
  getMyTickets: () => request<{ tickets: any[] }>('/support/my-tickets'),
  createTicket: (body: { subject: string; category: string; description: string; priority?: string; relatedTeamId?: string; relatedProjectId?: string }) =>
    request<{ ticket: any }>('/support/tickets', { method: 'POST', body: JSON.stringify(body) }),
  getTicket: (id: string) => request<{ ticket: any }>(`/support/tickets/${id}`),
  replyTicket: (id: string, content: string, attachments?: any[]) =>
    request<{ ticket: any; message: any }>(`/support/tickets/${id}/reply`, { method: 'POST', body: JSON.stringify({ content, attachments }) }),
  closeTicket: (id: string) =>
    request<{ message: string; ticket: any }>(`/support/tickets/${id}/close`, { method: 'PATCH' }),
  getAdminTickets: (params?: { status?: string; category?: string; priority?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (params?.status && params.status !== 'All') q.set('status', params.status);
    if (params?.category && params.category !== 'All') q.set('category', params.category);
    if (params?.priority && params.priority !== 'All') q.set('priority', params.priority);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString();
    return request<{ tickets: any[] }>(`/support/admin/tickets${qs ? `?${qs}` : ''}`);
  },
  getAdminStats: () =>
    request<{ total: number; open: number; waitingAdmin: number; resolved: number; avgResponseHours: number }>('/support/admin/stats'),
  adminReply: (id: string, body: { content: string; isInternal?: boolean; newStatus?: string }) =>
    request<{ ticket: any; message: any }>(`/support/admin/tickets/${id}/reply`, { method: 'POST', body: JSON.stringify(body) }),
  updateAdminStatus: (id: string, body: { status?: string; priority?: string; category?: string }) =>
    request<{ message: string; ticket: any }>(`/support/admin/tickets/${id}/status`, { method: 'PATCH', body: JSON.stringify(body) }),
};
