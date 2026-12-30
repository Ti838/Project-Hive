import { supabaseAdmin } from '../config/supabase.js';
import { isStaff } from '../authz/permissions.js';
import { resolveTokenAccount } from '../services/account.service.js';
import { verifyAccessToken } from '../utils/jwt.utils.js';

export function hasAdminRole(role) {
  return isStaff(role);
}

/**
 * Administrative Authentication Middleware
 *
 * Verifies JWT signature through the configured KeySigner and validates
 * either the configured root .env admin identity or a live unbanned DB admin record.
 */
export async function adminAuthMiddleware(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    } else if (req.cookies) {
      token = req.cookies.accessToken || req.cookies.access_token || null;
    }

    if (!token) {
      return res.status(401).json({ error: 'Missing administrative authorization token', code: 'TOKEN_MISSING' });
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (jwtErr) {
      if (jwtErr.code === 'TOKEN_EXPIRED' || jwtErr.name === 'TokenExpiredError') {
        return res.status(401).json({ error: 'Admin session expired', code: 'TOKEN_EXPIRED' });
      }
      return res.status(401).json({ error: 'Invalid admin token', code: 'INVALID_TOKEN' });
    }

    const userId = decoded.id;
    const userEmail = (decoded.email || '').toLowerCase().trim();
    const configuredAdminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
    const isRootEnvAdmin = Boolean(
      userId === 'admin' &&
      decoded.type === 'admin_access' &&
      configuredAdminEmail &&
      userEmail === configuredAdminEmail
    );

    if (isRootEnvAdmin) {
      try {
        const { data: syncedAdmin } = await supabaseAdmin
          .from('users')
          .select('id, email, first_name, last_name, role, is_banned, is_verified, avatar, avatar_color')
          .eq('email', configuredAdminEmail)
          .maybeSingle();

        if (syncedAdmin) {
          if (syncedAdmin.is_banned) {
            return res.status(403).json({ error: 'Access Denied: Administrative account is restricted or suspended', code: 'ACCOUNT_SUSPENDED' });
          }
          req.user = {
            ...decoded,
            id: syncedAdmin.id,
            isRoot: true,
            role: syncedAdmin.role,
            email: syncedAdmin.email,
            firstName: syncedAdmin.first_name,
            lastName: syncedAdmin.last_name,
          };
          req.admin = syncedAdmin;
          return next();
        }
      } catch {
        /* fallback to verified root .env admin identity if DB lookup is unavailable */
      }

      req.user = {
        ...decoded,
        id: 'admin',
        isRoot: true,
        role: 'admin',
        email: configuredAdminEmail,
        firstName: 'Super',
        lastName: 'Admin',
      };
      req.admin = {
        id: 'admin',
        email: configuredAdminEmail,
        role: 'admin',
        first_name: 'Super',
        last_name: 'Admin',
        is_banned: false,
      };
      return next();
    }

    if (!userId || userId === 'admin') {
      return res.status(403).json({ error: 'Forbidden: Unresolvable admin identity', code: 'ADMIN_IDENTITY_UNKNOWN' });
    }

    // Revoked sessions and bans apply to staff exactly as they do to students.
    const live = await resolveTokenAccount(decoded);
    if (!live.account) return res.status(live.status).json({ error: live.error, code: live.code });

    // Database lookup for live role and account status verification
    const { data: adminUser, error } = await supabaseAdmin
      .from('users')
      .select('id, email, first_name, last_name, role, is_banned, is_verified, avatar, avatar_color')
      .eq('id', userId)
      .maybeSingle();

    if (error || !adminUser) {
      return res.status(403).json({ error: 'Forbidden: Admin user record not found in system', code: 'ADMIN_NOT_FOUND' });
    }

    if (adminUser.is_banned) {
      return res.status(403).json({ error: 'Access Denied: Administrative account is restricted or suspended', code: 'ACCOUNT_SUSPENDED' });
    }

    if (!hasAdminRole(adminUser.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient administrative role', code: 'ADMIN_CLEARANCE_REQUIRED' });
    }

    req.user = {
      ...decoded,
      id: adminUser.id,
      role: adminUser.role,
      email: adminUser.email,
      firstName: adminUser.first_name,
      lastName: adminUser.last_name,
    };
    req.admin = adminUser;

    next();
  } catch (err) {
    console.error('[Admin Auth Guard] Internal verification failure:', err.message);
    return res.status(500).json({ error: 'Internal security guard failure', code: 'AUTH_GUARD_ERROR' });
  }
}

export default adminAuthMiddleware;
