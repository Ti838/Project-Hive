// Shared admin controller utilities: runtime flags, search sanitizer, and audit logger.

import { supabaseAdmin } from '../config/supabase.js';
import { ADMIN_ROOM, getIo } from '../services/socket.service.js';
import { getRealClientIp } from '../utils/ipUtils.js';

export const FLAGS = {
  maintenanceMode: false,
  registrationEnabled: true,
  emailVerification: false,
  rateLimitStrict: false,
  allowPublicProjects: true,
  aiReviewEnabled: true,
};

export const DEFAULT_BRANDING = {
  name: 'ProjectHive',
  nameHighlight: 'Hive',
  shortName: 'Hive',
  tagline: 'The University Collaboration Mesh',
  dashboardBadge: 'Engineering Grid',
  description:
    'The all-in-one university incubation platform connecting student developers, designers, and researchers with Discord-grade squads, LiveKit SFU calling, and cascading AI assistance.',
  logo: '/logo.png',
  favicon: '/favicon.png',
  orgName: 'BITA',
  orgTagline: 'Building Ideas. Engineering the Future.',
  orgUrl: 'https://bita-studio.vercel.app/',
  orgLogo: '/bita-logo.png',
};

let BRANDING = { ...DEFAULT_BRANDING };

export function sanitizeBrandAssetUrl(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/')) return trimmed.slice(0, 500);
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, 1000);
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(trimmed) && trimmed.length <= 2_500_000) {
    return trimmed;
  }
  return fallback;
}

function cleanText(raw, fallback, maxLen = 160) {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[<>]/g, '').trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

export function normalizeBranding(input = {}, base = DEFAULT_BRANDING) {
  const src = input && typeof input === 'object' ? input : {};
  const name = cleanText(src.name, base.name, 60);
  const shortName = cleanText(src.shortName, name.slice(0, 24), 30);
  const nameHighlight =
    typeof src.nameHighlight === 'string'
      ? src.nameHighlight.replace(/[<>]/g, '').trim().slice(0, 40)
      : base.nameHighlight;
  const orgUrlRaw = typeof src.orgUrl === 'string' ? src.orgUrl.trim() : '';
  const orgUrl = /^https?:\/\//i.test(orgUrlRaw) ? orgUrlRaw.slice(0, 300) : base.orgUrl;

  return {
    name,
    nameHighlight,
    shortName,
    tagline: cleanText(src.tagline, base.tagline, 140),
    dashboardBadge:
      typeof src.dashboardBadge === 'string'
        ? src.dashboardBadge.replace(/[<>]/g, '').trim().slice(0, 80)
        : base.dashboardBadge,
    description: cleanText(src.description, base.description, 400),
    logo: sanitizeBrandAssetUrl(src.logo, base.logo),
    favicon: sanitizeBrandAssetUrl(src.favicon, base.favicon),
    orgName: cleanText(src.orgName, base.orgName, 60),
    orgTagline: cleanText(src.orgTagline, base.orgTagline, 140),
    orgUrl,
    orgLogo: sanitizeBrandAssetUrl(src.orgLogo, base.orgLogo),
  };
}

export function getBranding() {
  return { ...BRANDING };
}

export function setBranding(next) {
  BRANDING = normalizeBranding(next, DEFAULT_BRANDING);
  return getBranding();
}

export function sanitizeSearch(input) {
  if (!input || typeof input !== 'string') return '';
  // Strip SQL/filter-dangerous chars AND patterns that trigger Cloudflare WAF
  return input.replace(/[%_(),.;'"\\=<>!#|&\-[\]{}^~`]/g, '').replace(/\s+/g, ' ').trim().substring(0, 100);
}
export async function loadFlagsFromDB() {
  try {
    const { data } = await supabaseAdmin.from('system_flags').select('key, value');
    if (data) {
      data.forEach(row => {
        if (row.key in FLAGS) FLAGS[row.key] = row.value;
        if (row.key === 'branding' && row.value && typeof row.value === 'object') {
          setBranding(row.value);
        }
      });
    }
  } catch (e) {
    console.warn('[Admin] Could not load system flags from DB (using defaults):', e.message);
  }
}
export function getFlags() { return FLAGS; }
export function computeSecurityPostureScore({ flags = FLAGS, bannedUsers = 0, pendingReportsCount = 0 } = {}) {
  let score = 85;
  if (flags.emailVerification) score += 5;
  if (flags.rateLimitStrict) score += 5;
  if (bannedUsers > 0) score -= Math.min(10, bannedUsers * 2);
  if (pendingReportsCount > 5) score -= 5;
  score = Math.max(50, Math.min(100, score));
  return {
    score,
    postureStatus: score >= 90 ? 'OPTIMAL' : score >= 75 ? 'GUARDED' : 'ELEVATED RISK',
  };
}
export function broadcastAdminUpdate(action, details, extra = {}) {
  try {
    const io = getIo();
    if (io) {
      io.to(ADMIN_ROOM).emit('admin:activity', {
        time: new Date().toISOString(),
        action,
        details,
        admin: extra.admin || 'System',
      });
    }
  } catch (e) {
    console.warn('[Admin Socket] Broadcast failed:', e.message);
  }
}
export async function logAdminAction({ adminId, email, action, targetType = null, targetId = null, details = '', req = null, deviceModel = null }) {
  try {
    const ip = req ? getRealClientIp(req) : null;
    const model = deviceModel || req?.headers['x-device-model'] || req?.body?.deviceMeta?.deviceModel || (req?.headers['user-agent'] ? 'Browser Client' : null);
    const gpu = req?.headers['x-device-gpu'] || null;

    let mergedDetails = {};
    if (typeof details === 'object' && details !== null) {
      mergedDetails = { ...details };
    } else if (typeof details === 'string') {
      try {
        mergedDetails = JSON.parse(details);
      } catch {
        mergedDetails = { note: details };
      }
    }

    if (gpu || model) {
      mergedDetails.hardware = {
        gpu: gpu || undefined,
        model: model || undefined,
      };
    }

    await supabaseAdmin.from('admin_audit_logs').insert([{
      admin_id: adminId && adminId !== 'admin' ? adminId : null,
      admin_email: email || 'system@projecthive.com',
      action,
      target_type: targetType,
      target_id: targetId ? String(targetId) : null,
      details: mergedDetails,
      ip_address: ip,
      device_model: model,
      created_at: new Date().toISOString(),
    }]);
  } catch (err) {
    console.warn('[Admin Audit] Failed to write audit log:', err.message);
  }
}
export function normUser(u) {
  return {
    _id: u.id,
    id: u.id,
    first_name: u.first_name,
    last_name: u.last_name,
    firstName: u.first_name,
    lastName: u.last_name,
    email: u.email,
    university: u.university || '',
    major: u.major || '',
    role: u.role,
    avatar: u.avatar || null,
    avatar_color: u.avatar_color || null,
    avatarColor: u.avatar_color || null,
    is_verified: Boolean(u.is_verified),
    isVerified: Boolean(u.is_verified),
    is_banned: Boolean(u.is_banned),
    isBanned: Boolean(u.is_banned),
    lastLoginIp: u.last_login_ip || null,
    lastLoginCountry: u.last_login_country || null,
    lastLoginCity: u.last_login_city || null,
    lastLoginDeviceModel: u.last_login_device_model || null,
    lastLoginOs: u.last_login_os || null,
    lastLoginBrowser: u.last_login_browser || null,
    lastLoginAt: u.last_login_at || null,
    created_at: u.created_at,
    createdAt: u.created_at,
  };
}
