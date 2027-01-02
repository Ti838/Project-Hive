// Platform completion API client: universities, workspace, invitations, search, portfolio,
// AI history/planning, notification preferences, and new admin endpoints.

import { request } from './client';

export const universitiesApi = {
  list: (params: Record<string, string | number | undefined> = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') q.set(k, String(v));
    });
    return request<{ universities: any[]; pagination: any }>(`/universities?${q.toString()}`);
  },
  countries: () => request<{ countries: Array<{ country_code: string; country: string; total: number }>; total: number }>('/universities/countries'),
  getById: (id: string) => request<{ university: any; departments: any[]; students: any[]; studentCount: number; projects: any[]; projectCount: number }>(`/universities/${id}`),
  submit: (body: { name: string; country: string; city?: string; website?: string }) =>
    request<{ message: string; university: any }>('/universities', { method: 'POST', body: JSON.stringify(body) }),
  getMe: () => request<{ university: any; department: any; university_verified_at: string | null; pendingVerification: any; emailAvailable: boolean; manages: any[] }>('/universities/me'),
  setMe: (body: { universityId: string; departmentId?: string | null }) =>
    request<{ message: string; university: any; department: any }>('/universities/me', { method: 'PUT', body: JSON.stringify(body) }),
  requestVerification: (body: { method: 'email' | 'manual'; email?: string; note?: string }) =>
    request<{ message: string }>('/universities/me/verification', { method: 'POST', body: JSON.stringify(body) }),
  confirmVerification: (token: string) =>
    request<{ message: string }>('/universities/me/verification/confirm', { method: 'POST', body: JSON.stringify({ token }) }),
  getInstitutionDashboard: (id: string) =>
    request<{ university: any; stats: any; pendingVerifications: any[]; members: any[] }>(`/universities/${id}/dashboard`),
  reviewVerification: (universityId: string, verificationId: string, decision: 'approve' | 'reject') =>
    request<{ message: string }>(`/universities/${universityId}/verifications/${verificationId}/${decision}`, { method: 'POST' }),
  adminList: (params: Record<string, string | number | undefined> = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') q.set(k, String(v));
    });
    return request<{ universities: any[]; pagination: any }>(`/universities/admin/list?${q.toString()}`);
  },
  adminSetStatus: (id: string, body: { action: string; evidence?: string; reason?: string }) =>
    request<{ university: any }>(`/universities/admin/${id}/status`, { method: 'POST', body: JSON.stringify(body) }),
  adminImports: () => request<{ imports: any[] }>('/universities/admin/imports'),
  adminImport: (body: { format: 'csv' | 'json'; content: string; source: { name: string; url?: string; license: string } }) =>
    request<{ import: any }>('/universities/admin/imports', { method: 'POST', body: JSON.stringify(body) }),
  adminRollbackImport: (importId: string) =>
    request<{ message: string; removed: number; kept: number }>(`/universities/admin/imports/${importId}/rollback`, { method: 'POST' }),
};

export const workspaceApi = {
  getOverview: (projectId: string) => request<any>(`/projects/${projectId}/workspace`),
  getActivity: (projectId: string) => request<{ activity: any[] }>(`/projects/${projectId}/workspace/activity`),
  getAnalytics: (projectId: string) => request<any>(`/projects/${projectId}/workspace/analytics`),
  listTasks: (projectId: string, params = '') => request<{ tasks: any[] }>(`/projects/${projectId}/workspace/tasks${params ? `?${params}` : ''}`),
  getTaskDetail: (projectId: string, taskId: string) => request<{ task: any; comments: any[]; history: any[]; files: any[] }>(`/projects/${projectId}/workspace/tasks/${taskId}`),
  createTask: (projectId: string, body: any) => request<{ task: any }>(`/projects/${projectId}/workspace/tasks`, { method: 'POST', body: JSON.stringify(body) }),
  updateTask: (projectId: string, taskId: string, body: any) => request<{ task: any }>(`/projects/${projectId}/workspace/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteTask: (projectId: string, taskId: string) => request<{ message: string }>(`/projects/${projectId}/workspace/tasks/${taskId}`, { method: 'DELETE' }),
  restoreTask: (projectId: string, taskId: string) => request<{ task: any }>(`/projects/${projectId}/workspace/tasks/${taskId}/restore`, { method: 'POST' }),
  addComment: (projectId: string, taskId: string, content: string) =>
    request<{ comment: any }>(`/projects/${projectId}/workspace/tasks/${taskId}/comments`, { method: 'POST', body: JSON.stringify({ content }) }),
  deleteComment: (projectId: string, taskId: string, commentId: string) =>
    request<{ message: string }>(`/projects/${projectId}/workspace/tasks/${taskId}/comments/${commentId}`, { method: 'DELETE' }),
  listMilestones: (projectId: string) => request<{ milestones: any[] }>(`/projects/${projectId}/workspace/milestones`),
  createMilestone: (projectId: string, body: any) => request<{ milestone: any }>(`/projects/${projectId}/workspace/milestones`, { method: 'POST', body: JSON.stringify(body) }),
  applyPlan: (projectId: string, milestones: any[]) => request<{ message: string; milestones: any[] }>(`/projects/${projectId}/workspace/plan`, { method: 'POST', body: JSON.stringify({ milestones }) }),
  getCalendar: (projectId: string) => request<{ events: any[]; milestones: any[]; tasks: any[] }>(`/projects/${projectId}/workspace/calendar`),
  createEvent: (projectId: string, body: any) => request<{ event: any }>(`/projects/${projectId}/workspace/events`, { method: 'POST', body: JSON.stringify(body) }),
  listFiles: (projectId: string) => request<{ files: any[] }>(`/projects/${projectId}/workspace/files`),
  uploadFile: (projectId: string, body: { fileName: string; mimeType: string; dataBase64: string }) =>
    request<{ file: any }>(`/projects/${projectId}/workspace/files`, { method: 'POST', body: JSON.stringify(body) }),
  getFileLink: (projectId: string, fileId: string) => request<{ url: string }>(`/projects/${projectId}/workspace/files/${fileId}/link`),
  deleteFile: (projectId: string, fileId: string) => request<{ message: string }>(`/projects/${projectId}/workspace/files/${fileId}`, { method: 'DELETE' }),
  listDocs: (projectId: string) => request<{ docs: any[] }>(`/projects/${projectId}/workspace/docs`),
  createDoc: (projectId: string, body: { title: string; content: string }) => request<{ doc: any }>(`/projects/${projectId}/workspace/docs`, { method: 'POST', body: JSON.stringify(body) }),
  listFeedback: (projectId: string) => request<{ feedback: any[] }>(`/projects/${projectId}/workspace/feedback`),
  createFeedback: (projectId: string, body: { content: string; category?: string }) =>
    request<{ feedback: any }>(`/projects/${projectId}/workspace/feedback`, { method: 'POST', body: JSON.stringify(body) }),
  listApplications: (projectId: string) => request<{ applications: any[] }>(`/projects/${projectId}/applications`),
  reviewApplication: (projectId: string, applicationId: string, decision: 'accept' | 'reject') =>
    request<{ message: string }>(`/projects/${projectId}/applications/${applicationId}/${decision}`, { method: 'POST' }),
  listInvitations: (projectId: string) => request<{ invitations: any[] }>(`/projects/${projectId}/invitations`),
  inviteMember: (projectId: string, body: { userId: string; role?: 'member' | 'co_leader' | 'mentor'; message?: string }) =>
    request<{ invitation: any }>(`/projects/${projectId}/invitations`, { method: 'POST', body: JSON.stringify(body) }),
  cancelInvitation: (projectId: string, invitationId: string) =>
    request<{ message: string }>(`/projects/${projectId}/invitations/${invitationId}`, { method: 'DELETE' }),
  removeMember: (projectId: string, userId: string) =>
    request<{ message: string }>(`/projects/${projectId}/members/${userId}`, { method: 'DELETE' }),
  changeStatus: (projectId: string, status: string) =>
    request<{ project: any }>(`/projects/${projectId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteProject: (projectId: string) =>
    request<{ message: string }>(`/projects/${projectId}`, { method: 'DELETE' }),
  restoreProject: (projectId: string) =>
    request<{ project: any }>(`/projects/${projectId}/restore`, { method: 'POST' }),
};

export const platformApi = {
  myInvitations: () => request<{ invitations: any[]; applications: any[] }>('/invitations'),
  respondInvitation: (id: string, decision: 'accept' | 'reject') =>
    request<{ message: string }>(`/invitations/${id}/${decision}`, { method: 'POST' }),
  myWork: () => request<any>('/me/work'),
  portfolio: (id: string) => request<any>(`/portfolio/${id}`),
  search: (q: string, type = 'all') => request<any>(`/search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}`),
  getNotificationPrefs: () => request<{ emailAvailable: boolean; categories: Array<{ id: string; label: string; inApp: boolean; email: boolean }> }>('/notifications/preferences'),
  updateNotificationPrefs: (body: { muted: string[]; email: string[] }) =>
    request<{ message: string }>('/notifications/preferences', { method: 'PUT', body: JSON.stringify(body) }),
  aiStatus: () => request<{ available: boolean; quota: { limit: number; used: number; remaining: number } }>('/ai/status'),
  aiConversations: () => request<{ conversations: any[]; pagination: any }>('/ai/conversations'),
  aiConversation: (id: string) => request<{ conversation: any; messages: any[] }>(`/ai/conversations/${id}`),
  deleteAiConversation: (id: string) => request<{ message: string }>(`/ai/conversations/${id}`, { method: 'DELETE' }),
  aiTranslate: (body: { text: string; targetLanguage: string; sourceLanguage?: string }) =>
    request<{ translatedText: string; sourceLanguage: string; targetLanguage: string; provider: string; model: string }>('/ai/translate', { method: 'POST', body: JSON.stringify(body) }),
  aiDraftPlan: (projectId: string, guidance?: string) =>
    request<{ draft: true; milestones: any[]; summary: string; risks: string[] }>(`/ai/projects/${projectId}/plan`, { method: 'POST', body: JSON.stringify({ guidance }) }),
  adminAnnouncements: () => request<{ announcements: any[] }>('/admin/announcements'),
  createAnnouncement: (body: any) => request<{ announcement: any }>('/admin/announcements', { method: 'POST', body: JSON.stringify(body) }),
  updateAnnouncement: (id: string, body: any) => request<{ announcement: any }>(`/admin/announcements/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  adminAiUsage: () => request<any>('/admin/ai-usage'),
  adminNotificationHealth: () => request<any>('/admin/notifications/health'),
};
