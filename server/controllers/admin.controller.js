// Domain controllers are kept separate; this module preserves existing imports.
export { loadFlagsFromDB, getFlags, getBranding, setBranding, sanitizeBrandAssetUrl, normalizeBranding, logAdminAction } from './admin.shared.js';
export { getUsers, banUser, verifyUser, changeRole, deleteUser, getUserStrikes, issueStrike, getUserSessionsAdmin, revokeSessionAdmin } from './admin.users.controller.js';
export { getTeams, deleteTeam, getProjects, deleteProject, restoreProject, featureProject } from './admin.teams-projects.controller.js';
export { getAdminPosts, deleteAdminPost, getModerationQueue, resolveReport, createReport } from './admin.content.controller.js';
export { getTickets, resolveTicket, deleteTicket } from './admin.support.controller.js';
export { getStats, getSystemFlags, updateFlags, purgeCache, getAuditLogs, getAdminHealth, getClientTelemetry, getDeviceStats, getSecurityPosture, triggerBreakGlass, getBrandingConfig, updateBrandingConfig } from './admin.system.controller.js';
