// AI studio, LiveKit calls, GitHub integration, and content report API client endpoints.

import type {
  ContentReport,
  GitHubBranch,
  GitHubCommit,
  GitHubIssue,
  GitHubPullRequest,
  GitHubRelease,
  GitHubRepo,
  GitHubUserProfile,
  GitHubWorkflowRun,
  HiveAICapabilityType,
  HiveAIContext,
  ProjectHealthMetrics,
} from '@/types';
import { request } from './client';

export const aiApi = {
  translateVoice: (body: {
    pcmBase64: string;
    sourceLanguage: string;
    targetLanguage: string;
  }) =>
    request<{
      ok: boolean;
      translation: string;
      requestId: string | null;
      provider: 'luna';
    }>('/ai/translate-voice', { method: 'POST', body: JSON.stringify(body) }),

  execute: (body: {
    capability: HiveAICapabilityType;
    prompt?: string;
    parameters?: Record<string, any>;
    context?: HiveAIContext;
    imageBase64?: string;
    mimeType?: string;
  }) =>
    request<{
      ok: boolean;
      capability: HiveAICapabilityType;
      output: string;
      provider?: string;
      model?: string;
      timestamp: string;
      metadata?: { tokensEstimated?: number; capability?: string };
    }>('/ai/execute', { method: 'POST', body: JSON.stringify(body) }),

  generateIdeas: (body: { domain: string; skills: string[]; teamSize: number; timelineWeeks: number; constraints?: string }) =>
    request<{ ideas: any }>('/ai/generate-ideas', { method: 'POST', body: JSON.stringify(body) }),

  chat: (message: string, imageBase64?: string, context?: Record<string, unknown>) =>
    request<{ ok: boolean; reply: string; provider?: string; model?: string }>('/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message, imageBase64, context }),
    }),
};

export const callsApi = {
  getToken: (body: {
    scope: 'direct' | 'team' | 'project';
    targetId?: string;
    roomName?: string;
    callType?: 'audio' | 'video';
  }) =>
    request<{
      success: boolean;
      token: string;
      roomName: string;
      livekitUrl: string;
      callType: 'audio' | 'video';
      scope: string;
      caller: { id: string; name: string; avatar?: string };
    }>('/calls/token', { method: 'POST', body: JSON.stringify(body) }),

  end: (roomName: string) =>
    request<{ success: boolean }>('/calls/end', { method: 'POST', body: JSON.stringify({ roomName }) }),

  getHistory: () =>
    request<{ success: boolean; calls: any[] }>('/calls/history'),
};

export const githubApi = {
  getStatus: () =>
    request<{ connected: boolean; username: string | null; profile?: GitHubUserProfile }>('/github/status'),
  connect: (body: { username?: string; token?: string }) =>
    request<{ message: string; connected: boolean; username: string; profile: GitHubUserProfile }>('/github/connect', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  disconnect: () =>
    request<{ message: string; connected: boolean }>('/github/disconnect', { method: 'POST' }),
  getUserProfile: (username: string) =>
    request<GitHubUserProfile>(`/github/user/${encodeURIComponent(username)}`),
  getRepoOverview: (owner: string, repo: string) =>
    request<GitHubRepo>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`),
  getRepoReadme: (owner: string, repo: string) =>
    request<{ name: string; path: string; sha: string; content: string; htmlUrl?: string }>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`),
  getRepoTree: (owner: string, repo: string, branch?: string) =>
    request<{ sha: string; truncated: boolean; tree: Array<{ path: string; mode: string; type: 'blob' | 'tree'; size?: number; sha: string }> }>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tree${branch ? `?branch=${encodeURIComponent(branch)}` : ''}`),
  getRepoFile: (owner: string, repo: string, path: string, branch?: string) =>
    request<{ type: string; name: string; path: string; content: string; size: number; htmlUrl?: string }>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/file?path=${encodeURIComponent(path)}${branch ? `&branch=${encodeURIComponent(branch)}` : ''}`),
  getRepoCommits: (owner: string, repo: string, branch?: string, limit = 30) =>
    request<GitHubCommit[]>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?limit=${limit}${branch ? `&branch=${encodeURIComponent(branch)}` : ''}`),
  getRepoBranches: (owner: string, repo: string) =>
    request<GitHubBranch[]>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches`),
  getRepoIssues: (owner: string, repo: string, state = 'all', limit = 30) =>
    request<GitHubIssue[]>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?state=${state}&limit=${limit}`),
  getRepoPulls: (owner: string, repo: string, state = 'all', limit = 30) =>
    request<GitHubPullRequest[]>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?state=${state}&limit=${limit}`),
  getPullDetail: (owner: string, repo: string, pullNumber: number) =>
    request<GitHubPullRequest & { files: Array<{ filename: string; status: string; additions: number; deletions: number; patch?: string }> }>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${pullNumber}`),
  getRepoActions: (owner: string, repo: string, limit = 15) =>
    request<GitHubWorkflowRun[]>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions?limit=${limit}`),
  getRepoReleases: (owner: string, repo: string, limit = 10) =>
    request<GitHubRelease[]>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?limit=${limit}`),
  getProjectHealth: (owner: string, repo: string) =>
    request<ProjectHealthMetrics>(`/github/repo/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/health`),
  performAiReview: (body: { title: string; description?: string; patch: string; filename?: string }) =>
    request<{ review: string; provider?: string; model?: string; timestamp: string }>('/github/ai-review', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};

export const reportsApi = {
  create: (body: { target_type: string; target_id: string; reason: string; details?: string }) =>
    request<{ success: boolean; report: ContentReport }>('/reports', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
