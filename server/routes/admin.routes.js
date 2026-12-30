import express from 'express';
import { adminAuthMiddleware } from '../middleware/adminAuth.js';
import { permissionsFor, effectiveRole, requirePermission as need } from '../authz/permissions.js';
import {
  getStats, getUsers, banUser, verifyUser, changeRole, deleteUser,
  getTeams, deleteTeam,
  getProjects, deleteProject, restoreProject, featureProject,
  getSystemFlags, updateFlags,
  getAdminPosts, deleteAdminPost,
  getTickets, resolveTicket, deleteTicket,
  getModerationQueue, resolveReport,
  getUserStrikes, issueStrike,
  getAuditLogs, getAdminHealth, getClientTelemetry,
  getDeviceStats, getUserSessionsAdmin, revokeSessionAdmin,
  getSecurityPosture, triggerBreakGlass,
  getBrandingConfig, updateBrandingConfig, purgeCache,
} from '../controllers/admin.controller.js';
import {
  getAiUsage, getNotificationHealth, listAnnouncements, createAnnouncement, updateAnnouncement,
} from '../controllers/admin.platform.controller.js';

const router = express.Router();

// Every route below needs a live staff account, then the specific permission it names.
router.use(adminAuthMiddleware, need('admin.access'));

router.get('/me', (req, res) => {
  const role = effectiveRole(req.user);
  res.json({ id: req.user.id, email: req.user.email, role, permissions: permissionsFor(role) });
});

// System KPIs & telemetry
router.get('/stats', need('analytics.read'), getStats);
router.get('/health', need('system.read'), getAdminHealth);
router.get('/client-telemetry', getClientTelemetry);
router.get('/devices', need('users.sessions'), getDeviceStats);
router.get('/security/posture', need('system.read'), getSecurityPosture);
router.post('/security/break-glass', need('system.security'), triggerBreakGlass);

// Users
router.get('/users', need('users.read'), getUsers);
router.get('/users/:id/sessions', need('users.sessions'), getUserSessionsAdmin);
router.delete('/users/:id/sessions/:sessionId', need('users.sessions'), revokeSessionAdmin);
router.patch('/users/:id/ban', need('users.ban'), banUser);
router.patch('/users/:id/verify', need('users.verify'), verifyUser);
router.patch('/users/:id/role', need('roles.assign'), changeRole);
router.delete('/users/:id', need('users.delete'), deleteUser);
router.get('/users/:id/strikes', need('users.strike'), getUserStrikes);
router.post('/users/:id/strikes', need('users.strike'), issueStrike);

// Content moderation
router.get('/reports', need('content.moderate'), getModerationQueue);
router.patch('/reports/:id/resolve', need('content.moderate'), resolveReport);
router.get('/posts', need('content.moderate'), getAdminPosts);
router.delete('/posts/:id', need('content.moderate'), deleteAdminPost);
router.get('/teams', need('teams.moderate'), getTeams);
router.delete('/teams/:id', need('teams.moderate'), deleteTeam);
router.get('/projects', need('projects.moderate'), getProjects);
router.delete('/projects/:id', need('projects.moderate'), deleteProject);
router.post('/projects/:id/restore', need('projects.moderate'), restoreProject);
router.patch('/projects/:id/feature', need('projects.moderate'), featureProject);

// Support tickets
router.get('/tickets', need('tickets.manage'), getTickets);
router.patch('/tickets/:id/resolve', need('tickets.manage'), resolveTicket);
router.delete('/tickets/:id', need('tickets.manage'), deleteTicket);

// Announcements, AI usage and notification delivery
router.get('/announcements', need('announcements.manage'), listAnnouncements);
router.post('/announcements', need('announcements.manage'), createAnnouncement);
router.patch('/announcements/:id', need('announcements.manage'), updateAnnouncement);
router.get('/ai-usage', need('ai.read'), getAiUsage);
router.get('/notifications/health', need('system.read'), getNotificationHealth);

// Platform configuration
router.get('/flags', need('system.read'), getSystemFlags);
router.patch('/flags', need('system.configure'), updateFlags);
router.get('/branding', need('system.read'), getBrandingConfig);
router.patch('/branding', need('system.configure'), updateBrandingConfig);
router.post('/cache/purge', need('system.configure'), purgeCache);

router.get('/audit-logs', need('audit.read'), getAuditLogs);

export default router;
