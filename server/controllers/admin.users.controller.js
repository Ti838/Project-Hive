// Admin user management: list directory, ban/unban, role updates, strikes, and session revocation.

import { supabaseAdmin } from '../config/supabase.js';
import { getIo } from '../services/socket.service.js';
import { invalidatePublicStats } from '../services/stats.service.js';
import { sanitizeSearch, normUser, broadcastAdminUpdate, logAdminAction } from './admin.shared.js';

export async function getUsers(req, res, next) {
  try {
    const limitNum = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 200));
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
    const offset = req.query.skip !== undefined ? Math.max(0, parseInt(req.query.skip, 10) || 0) : (pageNum - 1) * limitNum;
    const s = sanitizeSearch(req.query.search || '');
    const roleFilter = String(req.query.role || '').toLowerCase().trim();
    const statusFilter = String(req.query.status || '').toLowerCase().trim();

    const applyFilters = (q) => {
      if (s) {
        q = q.or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,email.ilike.%${s}%,university.ilike.%${s}%,major.ilike.%${s}%`);
      }
      if (roleFilter === 'student' || roleFilter === 'user') {
        q = q.eq('role', 'user');
      } else if (roleFilter === 'admin') {
        q = q.in('role', ['admin', 'super_admin', 'moderator']);
      } else if (roleFilter && ['moderator', 'super_admin'].includes(roleFilter)) {
        q = q.eq('role', roleFilter);
      }
      if (statusFilter === 'active') {
        q = q.eq('is_banned', false);
      } else if (statusFilter === 'banned') {
        q = q.eq('is_banned', true);
      }
      return q;
    };

    let q = applyFilters(
      supabaseAdmin
        .from('users')
        .select('id,first_name,last_name,email,university,major,role,is_verified,is_banned,avatar,avatar_color,last_login_ip,last_login_country,last_login_city,last_login_device_model,last_login_os,last_login_browser,last_login_at,created_at', { count: 'exact' })
    );
    let { data: users, error, count } = await q.range(offset, offset + limitNum - 1).order('created_at', { ascending: false });

    // Fallback if optional telemetry columns not yet migrated
    if (error && error.message?.includes('column')) {
      const fallbackQ = applyFilters(
        supabaseAdmin
          .from('users')
          .select('id,first_name,last_name,email,university,major,role,is_verified,is_banned,avatar,avatar_color,created_at', { count: 'exact' })
      );
      const fallbackRes = await fallbackQ.range(offset, offset + limitNum - 1).order('created_at', { ascending: false });
      if (fallbackRes.error) throw fallbackRes.error;
      users = fallbackRes.data;
      count = fallbackRes.count;
    } else if (error) {
      throw error;
    }

    res.json({
      users: (users || []).map(normUser),
      total: count || 0,
      page: pageNum,
      limit: limitNum,
    });
  } catch (err) {
    next(err);
  }
}

export async function banUser(req, res, next) {
  try {
    const { id } = req.params;
    if (id === req.user.id) return res.status(400).json({ error: 'Cannot ban yourself' });
    const { data: user } = await supabaseAdmin.from('users').select('is_banned').eq('id', id).single();
    if (!user) return res.status(404).json({ error: 'User not found' });
    const newBan = req.body.ban !== undefined ? req.body.ban : !user.is_banned;
    await supabaseAdmin.from('users').update({ is_banned: newBan, is_public: !newBan }).eq('id', id);

    const action = newBan ? 'BAN_USER' : 'UNBAN_USER';
    broadcastAdminUpdate(action, 'User ID: ' + id, { admin: req.user.email });
    await logAdminAction({
      adminId: req.user.id,
      email: req.user.email,
      action,
      targetType: 'user',
      targetId: id,
      details: { isBanned: newBan },
      req,
    });
    const io = getIo();
    if (io) {
      io.emit('admin:reload', { section: 'users' });
      io.emit('user:banned', { userId: id });
    }

    res.json({ message: newBan ? 'User banned' : 'User unbanned', isBanned: newBan });
  } catch (err) { next(err); }
}

export async function changeRole(req, res, next) {
  try {
    const requestedRole = String(req.body.role || '').toLowerCase().trim();
    const role = requestedRole === 'student' ? 'user' : requestedRole;
    if (!['user', 'moderator', 'admin', 'super_admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }
    const { data: user, error } = await supabaseAdmin
      .from('users').update({ role }).eq('id', req.params.id)
      .select('id,first_name,last_name,email,role').single();
    if (error || !user) return res.status(404).json({ error: 'User not found' });

    broadcastAdminUpdate('CHANGE_ROLE', `User: ${user.email} -> ${role}`, { admin: req.user.email });
    await logAdminAction({
      adminId: req.user.id,
      email: req.user.email,
      action: 'CHANGE_ROLE',
      targetType: 'user',
      targetId: req.params.id,
      details: { targetEmail: user.email, newRole: role },
      req,
    });
    const io = getIo();
    if (io) io.emit('admin:reload', { section: 'users' });

    res.json({ message: `Role changed to ${role}`, user });
  } catch (err) { next(err); }
}

export async function deleteUser(req, res, next) {
  try {
    if (req.params.id === req.user.id) return res.status(400).json({ error: 'Cannot delete yourself' });
    const { data: user } = await supabaseAdmin.from('users').select('email').eq('id', req.params.id).single();
    const email = user ? user.email : req.params.id;

    await supabaseAdmin.from('users').delete().eq('id', req.params.id);
    await invalidatePublicStats({ section: 'users' });

    broadcastAdminUpdate('DELETE_USER', email, { admin: req.user.email });
    await logAdminAction({
      adminId: req.user.id,
      email: req.user.email,
      action: 'DELETE_USER',
      targetType: 'user',
      targetId: req.params.id,
      details: { deletedEmail: email },
      req,
    });
    const io = getIo();
    if (io) {
      io.emit('admin:reload', { section: 'users' });
      io.emit('user:deleted', { userId: req.params.id });
    }

    res.json({ message: 'User deleted' });
  } catch (err) { next(err); }
}

export async function getUserStrikes(req, res, next) {
  try {
    const { id: userId } = req.params;
    const { data: strikes, error } = await supabaseAdmin
      .from('user_strikes')
      .select('id, reason, severity, created_at, issuer:issued_by(id, first_name, last_name, email)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      if (error.message?.includes('does not exist')) return res.json({ strikes: [], total: 0 });
      throw error;
    }

    res.json({ strikes: strikes || [], total: strikes?.length || 0 });
  } catch (err) {
    next(err);
  }
}

export async function issueStrike(req, res, next) {
  try {
    const { id: userId } = req.params;
    const { reason, severity = 'warning', autoBan = true } = req.body;

    if (!reason) return res.status(400).json({ error: 'Strike reason is required' });

    const { data: strike, error } = await supabaseAdmin
      .from('user_strikes')
      .insert({
        user_id: userId,
        issued_by: req.user.id && req.user.id !== 'admin' ? req.user.id : null,
        reason,
        severity,
      })
      .select()
      .single();

    if (error) throw error;

    // Count total strikes
    const { count } = await supabaseAdmin
      .from('user_strikes')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    const totalStrikes = count || 1;
    let banned = false;

    if (autoBan && totalStrikes >= 3) {
      await supabaseAdmin.from('users').update({ is_banned: true }).eq('id', userId);
      banned = true;
    }

    broadcastAdminUpdate('ISSUE_STRIKE', `Strike issued to user ${userId} (Total: ${totalStrikes})`, { admin: req.user.email });
    await logAdminAction({
      adminId: req.user.id,
      email: req.user.email,
      action: 'ISSUE_STRIKE',
      targetType: 'user',
      targetId: userId,
      details: { reason, severity, totalStrikes, autoBanned: banned },
      req,
    });

    const io = getIo();
    if (io) {
      io.emit('admin:reload', { section: 'users' });
      if (banned) io.emit('user:banned', { userId });
    }

    res.status(201).json({
      message: banned ? 'Strike issued — Account automatically banned (3+ strikes)' : 'Strike issued successfully',
      strike,
      totalStrikes,
      isBanned: banned,
    });
  } catch (err) {
    next(err);
  }
}

export async function getUserSessionsAdmin(req, res, next) {
  try {
    const { id } = req.params;

    const { data: sessions, error } = await supabaseAdmin
      .from('user_sessions')
      .select('*')
      .eq('user_id', id)
      .order('last_active_at', { ascending: false });

    if (error) throw error;
    res.json({ sessions: sessions || [] });
  } catch (err) {
    next(err);
  }
}

export async function revokeSessionAdmin(req, res, next) {
  try {
    const { id: userId, sessionId } = req.params;

    await supabaseAdmin
      .from('user_sessions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', sessionId)
      .eq('user_id', userId);

    await logAdminAction({
      adminId: req.user.id,
      email: req.user.email,
      action: 'ADMIN_REVOKE_SESSION',
      targetType: 'user_session',
      targetId: sessionId,
      details: { userId, reason: 'Administrative session revocation' },
      req,
    });

    res.json({ message: 'Session revoked administratively' });
  } catch (err) {
    next(err);
  }
}
