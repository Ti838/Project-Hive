// Admin user management: directory, bans, role updates, verification, strikes, and session revocation.
// Routes check the permission; these handlers also check that the actor outranks the target.

import { supabaseAdmin } from '../config/supabase.js';
import { can, canAssignRole, outranks, ROLES } from '../authz/permissions.js';
import { forgetAccount } from '../services/account.service.js';
import { notify } from '../services/notification.service.js';
import { revokeSessions } from '../services/session.service.js';
import { emitToAdmins } from '../services/socket.service.js';
import { invalidatePublicStats } from '../services/stats.service.js';
import { HttpError, h, isUuid, unwrap } from '../utils/http.js';
import { broadcastAdminUpdate, logAdminAction, normUser, sanitizeSearch } from './admin.shared.js';

const LIST_FIELDS = 'id,first_name,last_name,email,university,major,role,is_verified,is_banned,avatar,avatar_color,last_login_ip,last_login_country,last_login_city,last_login_device_model,last_login_os,last_login_browser,last_login_at,created_at';
const dbId = (actor) => (isUuid(actor.id) ? actor.id : null);

async function record(req, action, targetId, details, summary) {
  broadcastAdminUpdate(action, summary, { admin: req.user.email });
  await logAdminAction({ adminId: req.user.id, email: req.user.email, action, targetType: 'user', targetId, details, req });
  emitToAdmins('admin:reload', { section: 'users' });
}

/** Loads the target and refuses self-service or sideways/upwards actions. */
async function loadTarget(req) {
  const { id } = req.params;
  if (!isUuid(id)) throw new HttpError(404, 'User not found');
  if (id === req.user.id) throw new HttpError(400, 'You cannot do this to your own account.');
  const user = unwrap(await supabaseAdmin.from('users').select('id, email, role, is_banned, is_verified').eq('id', id).maybeSingle());
  if (!user) throw new HttpError(404, 'User not found');
  if (!outranks(req.user, user.role)) throw new HttpError(403, 'You cannot act on an account with an equal or higher role.', 'RANK_TOO_LOW');
  return user;
}

export const getUsers = h(async (req, res) => {
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 200));
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const offset = req.query.skip !== undefined ? Math.max(0, parseInt(req.query.skip, 10) || 0) : (page - 1) * limit;
  const s = sanitizeSearch(req.query.search || '');
  const role = String(req.query.role || '').toLowerCase().trim();
  const status = String(req.query.status || '').toLowerCase().trim();

  let q = supabaseAdmin.from('users').select(LIST_FIELDS, { count: 'exact' });
  if (s) q = q.or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,email.ilike.%${s}%,university.ilike.%${s}%,major.ilike.%${s}%`);
  if (role === 'student') q = q.eq('role', 'user');
  else if (role === 'admin') q = q.in('role', ['admin', 'super_admin', 'moderator']);
  else if (ROLES.includes(role)) q = q.eq('role', role);
  if (status === 'active') q = q.eq('is_banned', false);
  else if (status === 'banned') q = q.eq('is_banned', true);

  const { data, error, count } = await q.order('created_at', { ascending: false }).range(offset, offset + limit - 1);
  if (error) throw error;
  res.json({ users: data.map(normUser), total: count || 0, page, limit });
});

export const banUser = h(async (req, res) => {
  const user = await loadTarget(req);
  const ban = req.body?.ban !== undefined ? req.body.ban === true : !user.is_banned;
  unwrap(await supabaseAdmin.from('users').update({ is_banned: ban }).eq('id', user.id));
  if (ban) await revokeSessions(user.id);
  forgetAccount(user.id);
  await record(req, ban ? 'BAN_USER' : 'UNBAN_USER', user.id, { targetEmail: user.email, reason: String(req.body?.reason || '').slice(0, 500) }, user.email);
  if (!ban) await notify({ userId: user.id, type: 'moderation', title: 'Account restored', message: 'Your account suspension has been lifted.' });
  res.json({ message: ban ? 'User banned' : 'User unbanned', isBanned: ban });
});

export const verifyUser = h(async (req, res) => {
  const user = await loadTarget(req);
  unwrap(await supabaseAdmin.from('users').update({ is_verified: true, email_verification_token: null, email_verification_expires: null }).eq('id', user.id));
  forgetAccount(user.id);
  await record(req, 'VERIFY_USER', user.id, { targetEmail: user.email }, user.email);
  res.json({ message: 'User verified' });
});

export const changeRole = h(async (req, res) => {
  const requested = String(req.body?.role || '').toLowerCase().trim();
  const role = requested === 'student' ? 'user' : requested;
  if (!ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role' });
  const user = await loadTarget(req);
  if (!canAssignRole(req.user, user.role, role)) {
    throw new HttpError(403, 'Only a super administrator can grant or remove staff roles.', 'PERMISSION_DENIED');
  }
  const updated = unwrap(await supabaseAdmin.from('users').update({ role }).eq('id', user.id).select('id,first_name,last_name,email,role').single());
  // Sign the account out so tokens and admin sockets held under the old role die immediately.
  await revokeSessions(user.id);
  await record(req, 'CHANGE_ROLE', user.id, { targetEmail: user.email, previousRole: user.role, newRole: role }, `${user.email}: ${user.role} -> ${role}`);
  return res.json({ message: `Role changed to ${role}`, user: updated });
});

export const deleteUser = h(async (req, res) => {
  const user = await loadTarget(req);
  await revokeSessions(user.id);
  unwrap(await supabaseAdmin.rpc('ph_delete_account', { p_user: user.id }));
  forgetAccount(user.id);
  await invalidatePublicStats({ section: 'users' });
  await record(req, 'DELETE_USER', user.id, { deletedEmail: user.email }, user.email);
  res.json({ message: 'User deleted' });
});

export const getUserStrikes = h(async (req, res) => {
  const strikes = unwrap(await supabaseAdmin.from('user_strikes')
    .select('id, reason, severity, created_at, issuer:users!user_strikes_issued_by_fkey(id, first_name, last_name, email)')
    .eq('user_id', req.params.id).order('created_at', { ascending: false }));
  res.json({ strikes, total: strikes.length });
});

export const issueStrike = h(async (req, res) => {
  const { reason, severity = 'warning', autoBan = true } = req.body || {};
  if (typeof reason !== 'string' || !reason.trim()) return res.status(400).json({ error: 'Strike reason is required' });
  const user = await loadTarget(req);
  const strike = unwrap(await supabaseAdmin.from('user_strikes')
    .insert({ user_id: user.id, issued_by: dbId(req.user), reason: reason.trim().slice(0, 1000), severity: String(severity).slice(0, 20) }).select('*').single());
  const { count, error } = await supabaseAdmin.from('user_strikes').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
  if (error) throw error;
  const banned = autoBan && count >= 3 && can(req.user, 'users.ban');
  unwrap(await supabaseAdmin.from('users').update({ strikes: count, ...(banned ? { is_banned: true } : {}) }).eq('id', user.id));
  if (banned) await revokeSessions(user.id);
  await notify({ userId: user.id, type: 'moderation', title: 'You received a strike', message: reason.trim(), link: '/help', eventKey: `strike:${strike.id}` });
  await record(req, 'ISSUE_STRIKE', user.id, { reason, severity, totalStrikes: count, autoBanned: banned }, `${user.email} (total: ${count})`);
  return res.status(201).json({
    message: banned ? 'Strike issued and account banned (3 or more strikes)' : 'Strike issued successfully', strike, totalStrikes: count, isBanned: banned,
  });
});

export const getUserSessionsAdmin = h(async (req, res) => {
  const sessions = unwrap(await supabaseAdmin.from('user_sessions')
    .select('id, user_id, device_category, device_model, os_name, os_version, browser_name, browser_version, ip_address, country, city, last_active_at, created_at, revoked_at')
    .eq('user_id', req.params.id).order('last_active_at', { ascending: false }).limit(100));
  res.json({ sessions });
});

export const revokeSessionAdmin = h(async (req, res) => {
  const user = await loadTarget(req);
  if (!isUuid(req.params.sessionId) || !(await revokeSessions(user.id, { only: req.params.sessionId }))) throw new HttpError(404, 'Session not found');
  await record(req, 'ADMIN_REVOKE_SESSION', user.id, { sessionId: req.params.sessionId }, user.email);
  res.json({ message: 'Session revoked' });
});
