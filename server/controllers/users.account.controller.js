// Account security & lifecycle: settings, password change, sessions, data export, deletion.

import bcryptjs from 'bcryptjs';
import { supabaseAdmin } from '../config/supabase.js';
import { invalidatePublicStats } from '../services/stats.service.js';
import { forgetAccount } from '../services/account.service.js';
import { notify } from '../services/notification.service.js';
import { revokeSessions } from '../services/session.service.js';
import { disconnectUser } from '../services/socket.service.js';
import { clearAuthCookies } from '../utils/jwt.utils.js';
import { HttpError, h, isUuid, unwrap } from '../utils/http.js';
import { createTicket } from './support.controller.js';
import { DEFAULT_USER_SETTINGS, maskIp, toClient } from './users.shared.js';

export const updateSettings = h(async (req, res) => {
  const userId = req.user.id;
  const incoming = req.body?.settings !== undefined ? req.body.settings : req.body;
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw new HttpError(400, 'Invalid settings.');
  if (JSON.stringify(incoming).length > 20_000) throw new HttpError(413, 'Settings are too large.');

  const existing = unwrap(await supabaseAdmin.from('users').select('settings').eq('id', userId).single());
  const settings = { ...DEFAULT_USER_SETTINGS, ...(existing.settings || {}), ...incoming };
  const user = unwrap(await supabaseAdmin.from('users')
    .update({ settings, updated_at: new Date().toISOString() }).eq('id', userId).select('*').single());
  res.json({ message: 'Settings updated successfully', settings, user: toClient(user) });
});

export const changePassword = h(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Both passwords required' });
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ error: 'New password must be between 8 and 128 characters' });
  }
  const user = unwrap(await supabaseAdmin.from('users').select('password_hash').eq('id', req.user.id).single());
  // 400, not 401: a wrong current password must not look like an expired session to the client.
  if (!(await bcryptjs.compare(String(currentPassword), user.password_hash))) {
    return res.status(400).json({ error: 'Current password is incorrect' });
  }
  unwrap(await supabaseAdmin.from('users').update({ password_hash: await bcryptjs.hash(newPassword, 12) }).eq('id', req.user.id));
  await revokeSessions(req.user.id, { except: req.user.sid });
  await notify({ userId: req.user.id, type: 'security', title: 'Password changed', message: 'Your other sessions were signed out.', link: '/settings?tab=security' });
  return res.json({ message: 'Password updated. Your other sessions were signed out.' });
});

export const deleteOwnAccount = h(async (req, res) => {
  const { id } = req.params;
  if (req.user.id !== id) return res.status(403).json({ error: 'You can only delete your own account' });

  const user = unwrap(await supabaseAdmin.from('users').select('password_hash, auth_provider').eq('id', id).single());
  if ((user.auth_provider || 'local') === 'local') {
    const ok = typeof req.body?.password === 'string' && await bcryptjs.compare(req.body.password, user.password_hash);
    if (!ok) return res.status(400).json({ error: 'Enter your current password to delete your account.', code: 'PASSWORD_REQUIRED' });
  }
  unwrap(await supabaseAdmin.rpc('ph_delete_account', { p_user: id }));
  forgetAccount(id);
  disconnectUser(id);
  clearAuthCookies(res);
  await invalidatePublicStats({ section: 'users', notifyAdmin: true });
  return res.json({ ok: true, message: 'Account deleted successfully' });
});

/** Everything we hold about the caller, in one JSON document. */
export const exportOwnData = h(async (req, res) => {
  const id = req.user.id;
  const own = async (table, column, columns = '*') => unwrap(await supabaseAdmin.from(table).select(columns).eq(column, id).limit(10_000));
  const [profile, sessions, posts, comments, messages, teams, projects, tasks, applications, notifications, tickets, aiChats] = await Promise.all([
    supabaseAdmin.from('users').select('*').eq('id', id).single().then(unwrap),
    own('user_sessions', 'user_id', 'device_category, device_model, os_name, browser_name, ip_address, country, city, created_at, last_active_at, revoked_at'),
    own('posts', 'author_id'),
    own('post_comments', 'author_id'),
    own('messages', 'sender_id', 'room_id, content, type, created_at'),
    own('team_members', 'user_id', 'role, joined_at, team:team_id(id, name)'),
    own('project_members', 'user_id', 'role, joined_at, project:project_id(id, title, status)'),
    own('tasks', 'assigned_to', 'id, project_id, title, status, due_date'),
    own('project_applications', 'user_id'),
    own('notifications', 'user_id'),
    own('support_tickets', 'user_id'),
    own('ai_conversations', 'user_id', 'title, capability, created_at, messages:ai_messages(role, content, created_at)'),
  ]);
  res.setHeader('Content-Disposition', 'attachment; filename="projecthive-export.json"');
  res.json({
    exportedAt: new Date().toISOString(),
    profile: toClient(profile),
    sessions, posts, comments, messages, teams, projects, tasks, applications, notifications, tickets, aiChats,
  });
});

/** Legacy ticket endpoint; same storage and rules as POST /support/tickets. */
export const createSupportTicket = (req, res, next) => {
  req.body = { ...req.body, description: req.body?.description || req.body?.message };
  return createTicket(req, res, next);
};

export const getUserSessions = h(async (req, res) => {
  const sessions = unwrap(await supabaseAdmin.from('user_sessions')
    .select('id, device_category, device_model, os_name, os_version, browser_name, browser_version, ip_address, country, city, last_active_at, created_at')
    .eq('user_id', req.user.id).is('revoked_at', null).order('last_active_at', { ascending: false }).limit(50));
  res.json({ sessions: sessions.map((s) => ({ ...s, ip_address: maskIp(s.ip_address), is_current: s.id === req.user.sid })) });
});

export const revokeUserSession = h(async (req, res) => {
  if (!isUuid(req.params.id) || !(await revokeSessions(req.user.id, { only: req.params.id }))) {
    throw new HttpError(404, 'Session not found or already signed out.');
  }
  res.json({ message: 'Session signed out' });
});

export const revokeOtherSessions = h(async (req, res) => {
  const revoked = await revokeSessions(req.user.id, { except: req.user.sid });
  res.json({ message: 'All other sessions were signed out', revoked });
});
