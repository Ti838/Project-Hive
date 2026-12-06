// Teams and Projects API client endpoints (CRUD, join requests, tasks, upvotes).

import type { Project, Team, TeamMember, User } from '@/types';
import { request } from './client';

export const teamsApi = {
  getAll: (params?: { type?: 'team' | 'community'; search?: string; category?: string; page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.type) q.set('type', params.type);
    if (params?.search) q.set('search', params.search);
    if (params?.category) q.set('category', params.category);
    if (params?.page !== undefined) q.set('page', String(params.page));
    if (params?.limit !== undefined) q.set('limit', String(params.limit));
    const qs = q.toString();
    return request<Team[]>(`/teams${qs ? `?${qs}` : ''}`);
  },
  list: (filters?: Record<string, string>) => {
    const params = new URLSearchParams(filters);
    return request<{ teams: Team[]; total: number }>(`/teams?${params}`);
  },
  myTeams: () => request<{ teams: Team[] }>('/teams/my-teams'),
  getById: (id: string) => request<Team>(`/teams/${id}`),
  create: (data: Partial<Team>) =>
    request<{ team: Team }>('/teams', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<Team>) =>
    request<{ team: Team }>(`/teams/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) =>
    request<{ message: string }>(`/teams/${id}`, { method: 'DELETE' }),
  join: (id: string, data?: { message?: string } | string) => {
    const message = typeof data === 'string' ? data : data?.message || '';
    return request<{ message: string; joined?: boolean; joinRequest?: any }>(`/teams/${id}/join`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  },
  leave: (id: string) =>
    request<{ message: string }>(`/teams/${id}/leave`, { method: 'POST' }),
  getMembers: (id: string) => request<{ members: TeamMember[] }>(`/teams/${id}/members`),
  getRequests: (id: string) =>
    request<{ requests?: any[] } | any[]>(`/teams/${id}/requests`),
  getJoinRequests: (id: string) =>
    request<{ requests: Array<{ id: string; user: User; created_at: string }> }>(`/teams/${id}/requests`),
  respondToRequest: (teamId: string, requestId: string, action: 'accept' | 'reject') =>
    request<{ message: string }>(`/teams/${teamId}/requests/${requestId}/${action}`, { method: 'POST' }),
  kickMember: (teamId: string, memberId: string) =>
    request<{ message: string; ok: boolean }>(`/teams/${teamId}/members/${memberId}`, { method: 'DELETE' }),
  transferLeadership: (teamId: string, newLeaderId: string) =>
    request<{ message: string; ok: boolean }>(`/teams/${teamId}/transfer-leadership`, {
      method: 'POST',
      body: JSON.stringify({ newLeaderId }),
    }),
};

export const projectsApi = {
  list: (filters?: Record<string, string>) => {
    const params = new URLSearchParams(filters);
    return request<{ projects: Project[]; total: number }>(`/projects?${params}`);
  },
  getById: (id: string) => request<Project>(`/projects/${id}`),
  create: (data: Partial<Project>) =>
    request<{ project: Project }>('/projects', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<Project>) =>
    request<{ project: Project }>(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) =>
    request<{ message: string }>(`/projects/${id}`, { method: 'DELETE' }),
  like: (id: string) =>
    request<{ liked: boolean; isLiked?: boolean; isUpvoted?: boolean; upvotes?: number; upvote_count?: number }>(`/projects/${id}/like`, { method: 'POST' }),
  upvote: (id: string) =>
    request<{ liked: boolean; isLiked?: boolean; isUpvoted?: boolean; upvotes?: number; upvote_count?: number }>(`/projects/${id}/upvote`, { method: 'POST' }),
  save: (id: string) =>
    request<{ saved: boolean; message: string }>(`/projects/${id}/save`, { method: 'POST' }),
  getSaved: (skip = 0, limit = 20) =>
    request<{ projects: Project[]; pagination?: any }>(`/projects/saved?skip=${skip}&limit=${limit}`),
};
