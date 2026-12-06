// Shared admin controller utilities: runtime flags, search sanitizer, and audit logger.

import { supabaseAdmin } from '../config/supabase.js';
import { getIo } from '../services/socket.service.js';
import { getRealClientIp } from '../utils/ipUtils.js';

export const FLAGS = {
  maintenanceMode: false,
  registrationEnabled: true,
  emailVerification: false,
  rateLimitStrict: false,
  allowPublicProjects: true,
  aiReviewEnabled: true,
};

export function sanitizeSearch(input) {
  if (!input || typeof input !== 'string') return '';
  // Strip SQL/filter-dangerous chars AND patterns that trigger Cloudflare WAF
  return input.replace(/[%_(),.;'"\\=<>!#|&\-\[\]{}^~`]/g, '').replace(/\s+/g, ' ').trim().substring(0, 100);
}
export async function loadFlagsFromDB() {
  try {
    const { data } = await supabaseAdmin.from('system_flags').select('key, value');
    if (data) {
      data.forEach(row => {
        if (row.key in FLAGS) FLAGS[row.key] = row.value;
      });
    }
  } catch (e) {
    console.warn('[Admin] Could not load system flags from DB (using defaults):', e.message);
  }
}
export function getFlags() { return FLAGS; }
export function broadcastAdminUpdate(action, details, extra = {}) {
  try {
    const io = getIo();
    if (io) {
      io.emit('admin:activity', {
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
    _id: u.id, id: u.id,
    firstName: u.first_name, lastName: u.last_name,
    email: u.email, university: u.university, role: u.role,
    avatar: u.avatar || null, avatarColor: u.avatar_color || null,
    isVerified: u.is_verified, isBanned: u.is_banned,
    lastLoginIp: u.last_login_ip || null,
    lastLoginCountry: u.last_login_country || null,
    lastLoginCity: u.last_login_city || null,
    lastLoginDeviceModel: u.last_login_device_model || null,
    lastLoginOs: u.last_login_os || null,
    lastLoginBrowser: u.last_login_browser || null,
    lastLoginAt: u.last_login_at || null,
    createdAt: u.created_at,
  };
}
