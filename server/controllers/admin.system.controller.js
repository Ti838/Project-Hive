// Admin system telemetry: stats, flags, health checks, security posture, and break-glass controls.

import { supabaseAdmin } from '../config/supabase.js';
import { forgetAllAccounts } from '../services/account.service.js';
import { isUuid } from '../utils/http.js';
import { cacheService } from '../services/cache.service.js';
import { invalidatePublicStats } from '../services/stats.service.js';
import { ADMIN_ROOM, getActiveUsers, getIo } from '../services/socket.service.js';
import {
  broadcastAdminUpdate,
  computeSecurityPostureScore,
  logAdminAction,
  sanitizeSearch,
  FLAGS,
  getFlags,
  loadFlagsFromDB,
  getBranding,
  setBranding,
  sanitizeBrandAssetUrl,
} from './admin.shared.js';
import { uploadBase64ToStorage } from './users.shared.js';
import { getRealClientIp, isPrivateIp } from '../utils/ipUtils.js';

export async function getStats(req, res, next) {
  try {
    const safeCount = async (table, applyFilters) => {
      try {
        let q = supabaseAdmin.from(table).select('*', { count: 'exact', head: true });
        if (typeof applyFilters === 'function') {
          q = applyFilters(q);
        }
        const { count } = await q;
        return count || 0;
      } catch {
        return 0;
      }
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayIso = today.toISOString();

    const [
      totalUsers,
      verifiedUsers,
      bannedUsers,
      adminUsers,
      onlineUsers,
      newUsersToday,
      totalTeams,
      totalProjects,
      totalPosts,
      postsToday,
      messages,
      pendingReports,
      totalReports,
    ] = await Promise.all([
      safeCount('users'),
      safeCount('users', (q) => q.eq('is_verified', true)),
      safeCount('users', (q) => q.eq('is_banned', true)),
      safeCount('users', (q) => q.in('role', ['admin', 'super_admin', 'moderator'])),
      safeCount('users', (q) => q.eq('online_status', 'online')),
      safeCount('users', (q) => q.gte('created_at', todayIso)),
      safeCount('teams'),
      safeCount('projects'),
      safeCount('posts'),
      safeCount('posts', (q) => q.gte('created_at', todayIso)),
      safeCount('messages'),
      safeCount('content_reports', (q) => q.eq('status', 'pending')),
      safeCount('content_reports'),
    ]);

    const activeSockets = getActiveUsers().length;
    const unverifiedUsers = Math.max(0, totalUsers - verifiedUsers);
    const securityPosture = computeSecurityPostureScore({
      flags: FLAGS,
      bannedUsers,
      pendingReportsCount: pendingReports,
    });

    res.json({
      users: {
        total: totalUsers,
        students: Math.max(0, totalUsers - adminUsers),
        verified: verifiedUsers,
        unverified: unverifiedUsers,
        banned: bannedUsers,
        activeToday: onlineUsers,
      },
      teams: { total: totalTeams },
      projects: { total: totalProjects },
      posts: { total: totalPosts, today: postsToday },
      reports: { pending: pendingReports, total: totalReports },
      totalUsers,
      verifiedUsers,
      unverifiedUsers,
      bannedUsers,
      totalTeams,
      totalProjects,
      messages,
      onlineUsers,
      newUsersToday,
      activeSockets,
      securityPosture,
      flags: FLAGS,
    });
  } catch (err) {
    next(err);
  }
}

export async function getSystemFlags(req, res) {
  res.json(FLAGS);
}

export async function updateFlags(req, res) {
  const input =
    req.body?.flags && typeof req.body.flags === 'object' ? req.body.flags : req.body || {};
  const allowed = [
    'maintenanceMode',
    'registrationEnabled',
    'emailVerification',
    'rateLimitStrict',
    'allowPublicProjects',
    'aiReviewEnabled'
  ];
  const updates = [];
  for (const key of allowed) {
    if (input[key] !== undefined) {
      FLAGS[key] = Boolean(input[key]);
      updates.push({ key, value: FLAGS[key], updated_at: new Date().toISOString() });
    }
  }
  // Persist to DB (upsert)
  if (updates.length > 0) {
    const { error } = await supabaseAdmin.from('system_flags').upsert(updates, { onConflict: 'key' });
    if (error) {
      console.error('[Admin] Failed to persist flags to DB:', error.message);
      await loadFlagsFromDB();
      return res.status(503).json({ error: 'The settings could not be saved. Nothing was changed.' });
    }
  }

  const details = updates.map(u => `${u.key}: ${u.value}`).join(', ');
  broadcastAdminUpdate('UPDATE_FLAGS', details, { admin: req.user.email });
  await logAdminAction({
    adminId: req.user.id,
    email: req.user.email,
    action: 'UPDATE_FLAGS',
    targetType: 'system_flags',
    details,
    req,
  });
  const io = getIo();
  if (io) {
    io.to(ADMIN_ROOM).emit('admin:reload', { section: 'flags' });
    io.to(ADMIN_ROOM).emit('flags:update', FLAGS);
  }

  console.log('[Admin] System flags updated:', FLAGS);
  res.json({ message: 'System flags updated', flags: FLAGS });
}

export async function getAuditLogs(req, res, next) {
  try {
    const limitNum = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
    const offset = req.query.skip !== undefined ? Math.max(0, parseInt(req.query.skip, 10) || 0) : (pageNum - 1) * limitNum;
    const actionFilter = sanitizeSearch(req.query.action || '');
    const s = sanitizeSearch(req.query.search || '');

    let q = supabaseAdmin
      .from('admin_audit_logs')
      .select('*, admin:users!admin_id(id, first_name, last_name, email)', { count: 'exact' });

    if (actionFilter) {
      q = q.ilike('action', `%${actionFilter}%`);
    }
    if (s) {
      q = q.or(`admin_email.ilike.%${s}%,action.ilike.%${s}%,target_type.ilike.%${s}%,target_id.ilike.%${s}%`);
    }

    let { data: logs, error, count } = await q
      .range(offset, offset + limitNum - 1)
      .order('created_at', { ascending: false });

    if (error && error.message?.includes('relationship')) {
      let fallbackQ = supabaseAdmin.from('admin_audit_logs').select('*', { count: 'exact' });
      if (actionFilter) fallbackQ = fallbackQ.ilike('action', `%${actionFilter}%`);
      if (s) fallbackQ = fallbackQ.or(`admin_email.ilike.%${s}%,action.ilike.%${s}%,target_type.ilike.%${s}%,target_id.ilike.%${s}%`);
      const fallbackRes = await fallbackQ.range(offset, offset + limitNum - 1).order('created_at', { ascending: false });
      logs = fallbackRes.data;
      error = fallbackRes.error;
      count = fallbackRes.count;
    }

    if (error) {
      if (error.message?.includes('does not exist')) {
        return res.json({ logs: [], total: 0 });
      }
      throw error;
    }

    const hydratedLogs = (logs || []).map((l) => {
      if (l.admin && l.admin.first_name) return l;
      const email = l.admin_email || 'system@projecthive.com';
      return {
        ...l,
        admin: {
          id: l.admin_id || 'admin',
          email,
          first_name: l.admin_id ? email.split('@')[0] : 'Super',
          last_name: l.admin_id ? '' : 'Admin',
        },
      };
    });

    res.json({ logs: hydratedLogs, total: count || 0, page: pageNum, limit: limitNum });
  } catch (err) {
    next(err);
  }
}

export async function getAdminHealth(req, res, next) {
  try {
    // 1. Check Supabase DB Ping
    const dbStart = Date.now();
    let dbStatus = 'healthy';
    let dbPing = 0;
    try {
      await supabaseAdmin.from('users').select('id', { head: true, count: 'exact' }).limit(1);
      dbPing = Date.now() - dbStart;
    } catch {
      dbStatus = 'degraded';
      dbPing = Date.now() - dbStart;
    }

    // 2. LiveKit configuration & active calls
    const livekitUrl = process.env.LIVEKIT_URL || process.env.NEXT_PUBLIC_LIVEKIT_URL || process.env.LIVEKIT_WS_URL || '';
    const livekitConfigured = Boolean(livekitUrl && (process.env.LIVEKIT_API_KEY || process.env.LIVEKIT_API_SECRET));

    let activeCalls = 0;
    try {
      const { count } = await supabaseAdmin
        .from('call_sessions')
        .select('*', { count: 'exact', head: true })
        .in('status', ['initiated', 'ringing', 'connected']);
      activeCalls = count || 0;
    } catch {
      /* ignore optional active calls count */
    }

    // 3. Socket connections, AI keys & Mail relay configuration
    const activeConnections = getActiveUsers().length;
    const groqConfigured = Boolean(process.env.GROQ_API_KEY);
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
    const aiOk = groqConfigured || geminiConfigured;
    const aiLabel = groqConfigured && geminiConfigured
      ? 'Groq + Gemini Ready'
      : groqConfigured
      ? 'Groq Primary Active'
      : geminiConfigured
      ? 'Gemini Fallback Active'
      : 'API Keys Missing';

    const gmailConfigured = Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
    const brevoConfigured = Boolean(process.env.BREVO_API_KEY || (process.env.BREVO_SMTP_KEY && process.env.BREVO_SMTP_LOGIN));
    const mailOk = gmailConfigured || brevoConfigured;
    const mailStatus = brevoConfigured && gmailConfigured
      ? 'Gmail + Brevo Relay'
      : brevoConfigured
      ? 'Brevo Relay Active'
      : gmailConfigured
      ? 'Gmail SMTP Active'
      : 'Console Fallback';

    const uptimeSec = Math.floor(process.uptime());
    const memUsage = process.memoryUsage();

    res.json({
      status: dbStatus === 'healthy' ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSeconds: uptimeSec,
      database: { status: dbStatus, latencyMs: dbPing },
      sockets: { activeConnections },
      server: { uptime: uptimeSec, memoryUsage: memUsage },
      memory: {
        rssMb: Math.round(memUsage.rss / 1024 / 1024),
        heapUsedMb: Math.round(memUsage.heapUsed / 1024 / 1024),
      },
      services: [
        {
          name: 'Supabase PostgreSQL Cluster',
          status: dbStatus === 'healthy' ? `Latency: ${dbPing}ms` : `Degraded (${dbPing}ms)`,
          ping: `${dbPing}ms`,
          ok: dbStatus === 'healthy',
          badge: dbStatus === 'healthy' ? 'HEALTHY' : 'DEGRADED',
        },
        {
          name: 'Socket.IO Real-time WebSocket',
          status: `${activeConnections} Active Connection${activeConnections === 1 ? '' : 's'}`,
          ping: 'Live',
          ok: true,
          badge: 'CONNECTED',
        },
        {
          name: 'Self-Hosted LiveKit SFU Engine',
          status: livekitConfigured
            ? `${activeCalls} Live Call${activeCalls === 1 ? '' : 's'}`
            : 'SFU URL / Keys Unset',
          ping: livekitConfigured ? `${activeCalls} active` : 'Standby',
          ok: livekitConfigured,
          badge: livekitConfigured ? 'ACTIVE' : 'STANDBY',
          activeCalls,
          url: livekitUrl || null,
        },
        {
          name: 'Groq / Gemini AI Cascade',
          status: aiLabel,
          ping: aiOk ? 'Ready' : 'Offline',
          ok: aiOk,
          badge: aiOk ? 'ONLINE' : 'OFFLINE',
        },
        {
          name: 'Brevo / SMTP Mail Relay',
          status: mailStatus,
          ping: mailOk ? 'Verified' : 'Fallback',
          ok: mailOk,
          badge: mailOk ? 'SECURE' : 'FALLBACK',
        },
      ],
    });
  } catch (err) {
    next(err);
  }
}

export async function getClientTelemetry(req, res, next) {
  try {
    const ip = getRealClientIp(req);
    const isPrivate = isPrivateIp(ip);
    const deviceModel = req.headers['x-device-model'] || null;
    const gpu = req.headers['x-device-gpu'] || null;
    const userAgent = req.headers['user-agent'] || '';

    res.json({
      ip,
      isPrivate,
      deviceModel,
      gpu,
      userAgent,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

export async function getDeviceStats(req, res, next) {
  try {
    let { data: sessions } = await supabaseAdmin
      .from('user_sessions')
      .select('id, user_id, device_category, device_model, os_name, browser_name, ip_address, country, city, last_active_at, created_at, revoked_at')
      .is('revoked_at', null)
      .order('last_active_at', { ascending: false })
      .limit(200);

    // Fallback if user_sessions has few records
    if (!sessions || sessions.length === 0) {
      const { data: users } = await supabaseAdmin
        .from('users')
        .select('id, first_name, last_name, email, last_login_device_model, last_login_os, last_login_browser, last_login_ip, last_login_country, last_login_city, last_login_at')
        .not('last_login_at', 'is', null)
        .order('last_login_at', { ascending: false })
        .limit(100);

      sessions = (users || []).map(u => ({
        id: `synth_${u.id}`,
        user_id: u.id,
        user_email: u.email,
        user_name: `${u.first_name} ${u.last_name}`,
        device_category: /mobile|phone/i.test(u.last_login_device_model || '') ? 'mobile' : 'desktop',
        device_model: u.last_login_device_model || 'Desktop Workstation',
        os_name: u.last_login_os || 'Windows',
        browser_name: u.last_login_browser || 'Chrome',
        ip_address: u.last_login_ip || '127.0.0.1',
        country: u.last_login_country || 'Campus',
        city: u.last_login_city || 'Main Hub',
        last_active_at: u.last_login_at || new Date().toISOString(),
      }));
    }

    const deviceCategoryCount = { desktop: 0, mobile: 0, tablet: 0 };
    const browserCount = {};
    const osCount = {};

    sessions.forEach(s => {
      const cat = s.device_category || 'desktop';
      deviceCategoryCount[cat] = (deviceCategoryCount[cat] || 0) + 1;

      const br = s.browser_name || 'Chrome';
      browserCount[br] = (browserCount[br] || 0) + 1;

      const os = s.os_name || 'Windows';
      osCount[os] = (osCount[os] || 0) + 1;
    });

    res.json({
      totalActiveSessions: sessions.length,
      deviceCategoryCount,
      browserCount,
      osCount,
      recentSessions: sessions.slice(0, 30),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

export async function getSecurityPosture(req, res, next) {
  try {
    const [
      { count: totalUsers },
      { count: verifiedUsers },
      { count: bannedUsers },
      { data: admins },
      { count: activeSessionsCount },
      { count: pendingReportsCount },
      { data: recentAuditLogs },
    ] = await Promise.all([
      supabaseAdmin.from('users').select('*', { count: 'exact', head: true }),
      supabaseAdmin.from('users').select('*', { count: 'exact', head: true }).eq('is_verified', true),
      supabaseAdmin.from('users').select('*', { count: 'exact', head: true }).eq('is_banned', true),
      supabaseAdmin.from('users').select('id, email, first_name, last_name, role, is_banned, is_verified, created_at, avatar, avatar_color').in('role', ['admin', 'super_admin', 'moderator']),
      supabaseAdmin.from('user_sessions').select('*', { count: 'exact', head: true }).is('revoked_at', null).then(r => r, () => ({ count: 1 })),
      supabaseAdmin.from('content_reports').select('*', { count: 'exact', head: true }).eq('status', 'pending').then(r => r, () => ({ count: 0 })),
      supabaseAdmin.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(10).then(r => r, () => ({ data: [] })),
    ]);

    const flags = getFlags();

    // Compute zero-trust security posture score (0 - 100)
    const { score, postureStatus } = computeSecurityPostureScore({
      flags,
      bannedUsers: bannedUsers || 0,
      pendingReportsCount: pendingReportsCount || 0,
    });

    const rootAdminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
    const mappedAdmins = (admins || []).map(a => ({
      id: a.id,
      email: a.email,
      name: `${a.first_name || ''} ${a.last_name || ''}`.trim() || a.email,
      role: a.role,
      isVerified: a.is_verified,
      isBanned: a.is_banned,
      createdAt: a.created_at,
      avatar: a.avatar,
      avatarColor: a.avatar_color,
    }));

    if (rootAdminEmail && !mappedAdmins.some((a) => a.email?.toLowerCase() === rootAdminEmail)) {
      mappedAdmins.unshift({
        id: 'root-admin',
        email: rootAdminEmail,
        name: 'Super Administrator',
        role: 'super_admin',
        isVerified: true,
        isBanned: false,
        createdAt: null,
        avatar: null,
        avatarColor: 'amber',
      });
    }

    res.json({
      score,
      postureStatus,
      kpis: {
        totalUsers: totalUsers || 0,
        verifiedUsers: verifiedUsers || 0,
        unverifiedUsers: Math.max(0, (totalUsers || 0) - (verifiedUsers || 0)),
        bannedUsers: bannedUsers || 0,
        adminCount: mappedAdmins.length,
        activeSessionsCount: activeSessionsCount || 0,
        pendingReportsCount: pendingReportsCount || 0,
      },
      flags,
      admins: mappedAdmins,
      recentAuditLogs: recentAuditLogs || [],
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

export async function triggerBreakGlass(req, res, next) {
  try {
    const { reason } = req.body;
    if (!reason || reason.trim().length < 8) {
      return res.status(400).json({ error: 'A justified operational reason (minimum 8 characters) is required for break-glass protocol' });
    }

    const adminId = req.user.id;
    const currentSession = req.user.sid;
    const adminEmail = req.user.email;

    // Revoke every session except the one responding to the incident
    let revoke = supabaseAdmin.from('user_sessions').update({ revoked_at: new Date().toISOString() }).is('revoked_at', null);
    if (currentSession) revoke = revoke.neq('id', currentSession);
    const { error: revokeError } = await revoke;
    if (revokeError) throw revokeError;
    // Tokens without a tracked session are cut off by timestamp. The caller stays signed in to handle the incident.
    const { error: cutOffError } = await supabaseAdmin.from('users')
      .update({ sessions_valid_after: new Date().toISOString(), refresh_tokens: [] })
      .neq('id', isUuid(adminId) ? adminId : '00000000-0000-0000-0000-000000000000');
    if (cutOffError) throw cutOffError;
    forgetAllAccounts();

    // Record immutable audit entry
    await logAdminAction({
      adminId,
      email: adminEmail,
      action: 'SECURITY_BREAK_GLASS_ACTIVATED',
      targetType: 'system_sessions',
      targetId: 'all_sessions',
      details: {
        reason: reason.trim(),
        invokedBy: adminEmail,
        timestamp: new Date().toISOString(),
        severity: 'CRITICAL',
      },
      req,
    });

    // Broadcast emergency notification to socket clients
    const io = getIo();
    if (io) {
      io.emit('system:emergency_alert', {
        type: 'BREAK_GLASS_REVOCATION',
        message: 'A security break-glass protocol was executed. Please re-authenticate your session.',
        timestamp: new Date().toISOString(),
      });
      const sockets = await io.fetchSockets();
      sockets.filter((s) => !s.rooms.has(`user_${adminId}`)).forEach((s) => s.disconnect(true));
    }

    res.json({
      ok: true,
      message: 'Break-glass protocol executed successfully. All active sessions have been terminated.',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

export function getBrandingConfig(req, res) {
  res.json({ ok: true, branding: getBranding() });
}

export async function updateBrandingConfig(req, res, next) {
  try {
    const payload = req.body?.branding && typeof req.body.branding === 'object' ? req.body.branding : req.body || {};
    const nextInput = { ...getBranding(), ...payload };

    const safeLogo = sanitizeBrandAssetUrl(nextInput.logo, getBranding().logo);
    const safeOrgLogo = sanitizeBrandAssetUrl(nextInput.orgLogo, getBranding().orgLogo);

    if (typeof safeLogo === 'string' && safeLogo.startsWith('data:image/')) {
      nextInput.logo = await uploadBase64ToStorage(safeLogo, 'avatars', 'branding', 'platform_logo');
    } else {
      nextInput.logo = safeLogo;
    }

    if (typeof safeOrgLogo === 'string' && safeOrgLogo.startsWith('data:image/')) {
      nextInput.orgLogo = await uploadBase64ToStorage(safeOrgLogo, 'avatars', 'branding', 'org_logo');
    } else {
      nextInput.orgLogo = safeOrgLogo;
    }

    const updatedBranding = setBranding(nextInput);

    await supabaseAdmin.from('system_flags').upsert(
      {
        key: 'branding',
        value: updatedBranding,
        description: 'Customizable platform and organization branding',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );

    broadcastAdminUpdate('UPDATE_BRANDING', `Updated branding (${updatedBranding.name})`, {
      admin: req.user?.email,
    });
    await logAdminAction({
      adminId: req.user?.id,
      email: req.user?.email,
      action: 'UPDATE_BRANDING',
      targetType: 'system_flags',
      targetId: 'branding',
      details: { name: updatedBranding.name, dashboardBadge: updatedBranding.dashboardBadge },
      req,
    });

    const io = getIo();
    if (io) {
      io.emit('branding:update', updatedBranding);
    }

    res.json({ ok: true, message: 'Platform branding updated', branding: updatedBranding });
  } catch (err) {
    next(err);
  }
}

export async function purgeCache(req, res, next) {
  try {
    await cacheService.delPattern('*');
    await invalidatePublicStats({ section: 'all', notifyAdmin: true });

    broadcastAdminUpdate('PURGE_CACHE', 'All application & stats caches flushed', {
      admin: req.user?.email,
    });
    await logAdminAction({
      adminId: req.user?.id,
      email: req.user?.email,
      action: 'PURGE_CACHE',
      targetType: 'system_cache',
      targetId: 'all',
      details: { reason: 'Manual administrative cache flush' },
      req,
    });

    res.json({ ok: true, message: 'All application caches flushed and live stats refreshed.' });
  } catch (err) {
    next(err);
  }
}
