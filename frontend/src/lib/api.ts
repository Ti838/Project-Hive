import type { Stats } from '@/types';
import { request } from './api-client/client';
import { authApi, usersApi } from './api-client/authUsers';
import { projectsApi, teamsApi } from './api-client/teamsProjects';
import { friendsApi, messagesApi, notificationsApi, postsApi, storiesApi } from './api-client/social';
import { aiApi, callsApi, githubApi, reportsApi } from './api-client/aiCallsGithub';
import { adminApi, supportApi } from './api-client/adminSupport';
import { platformApi, universitiesApi, workspaceApi } from './api-client/platform';

export {
  getBaseUrl,
  getAccessToken,
  getRefreshToken,
  setTokens,
  clearTokens,
  getStoredUser,
  setStoredUser,
} from './api-client/client';

export const api = {
  auth: authApi,
  users: usersApi,
  teams: teamsApi,
  projects: projectsApi,
  messages: messagesApi,
  notifications: notificationsApi,
  posts: postsApi,
  stories: storiesApi,
  friends: friendsApi,
  ai: aiApi,
  stats: () => request<Stats>('/stats'),
  turnCredentials: () => request<{ iceServers: RTCIceServer[] }>('/turn-credentials'),
  calls: callsApi,
  github: githubApi,
  reports: reportsApi,
  admin: adminApi,
  support: supportApi,
  universities: universitiesApi,
  workspace: workspaceApi,
  platform: platformApi,
};
