// ── Admin Authentication Controller ─────────────────────────────────────────
// Industrial-level: Admin credentials live ONLY in .env, not in the DB.
// Regular users can NEVER log in through this endpoint.
// Admin does NOT need a user account — fully independent auth system.
import crypto from 'crypto';
import bcryptjs from 'bcryptjs';
import { keySigner } from '../services/crypto/keySigner.service.js';
import { supabaseAdmin } from '../config/supabase.js';

// ── Brute-force rate limiter for admin login ─────────────────────────────────
const loginAttempts = new Map();
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

function checkAdminLoginRate(ip) {
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (!record || (now - record.firstAttempt) > LOCKOUT_MS) {
    loginAttempts.set(ip, { count: 1, firstAttempt: now });
    return true;
  }
  if (record.count >= MAX_ATTEMPTS) return false;
  record.count++;
  return true;
}

// Cleanup stale entries every 30 minutes
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [k, v] of loginAttempts) {
    if (now - v.firstAttempt > LOCKOUT_MS) loginAttempts.delete(k);
  }
}, 30 * 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

export async function adminLogin(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    // Brute-force protection
    const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    if (!checkAdminLoginRate(ip)) {
      console.warn('[Admin] ⚠️ Rate limited admin login from IP:', ip);
      return res.status(429).json({ error: 'Too many login attempts. Try again in 15 minutes.' });
    }

    const ADMIN_EMAIL    = (process.env.ADMIN_EMAIL    || '').toLowerCase().trim();
    const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || '').trim();

    if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
      console.error('[Admin] ADMIN_EMAIL or ADMIN_PASSWORD not set in .env');
      return res.status(503).json({ error: 'Admin credentials not configured on server.' });
    }

    // Timing-safe credential check against root .env admin credentials
    const emailInput = email.toLowerCase().trim();
    const envMatches = Boolean(
      ADMIN_EMAIL &&
      ADMIN_PASSWORD &&
      emailInput.length === ADMIN_EMAIL.length &&
      crypto.timingSafeEqual(Buffer.from(emailInput), Buffer.from(ADMIN_EMAIL)) &&
      keySigner.verifyAdminSecret(password)
    );

    if (envMatches) {
      loginAttempts.delete(ip);
      const token = keySigner.signAccessToken(
        { id: 'admin', email: ADMIN_EMAIL, role: 'admin', type: 'admin_access' },
        { expiresIn: '4h' }
      );

      console.log('[Admin] 👑 Root Admin logged in:', ADMIN_EMAIL);

      const isProd = process.env.NODE_ENV === 'production';
      res.cookie('accessToken', token, {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? 'none' : 'lax',
        path: '/',
        maxAge: 4 * 60 * 60 * 1000,
      });

      const adminUser = {
        id: 'admin',
        email: ADMIN_EMAIL,
        first_name: 'Super',
        last_name: 'Admin',
        firstName: 'Super',
        lastName: 'Admin',
        role: 'admin',
        is_verified: true,
        isVerified: true,
      };

      return res.json({
        ok: true,
        success: true,
        message: 'Admin login successful.',
        token,
        accessToken: token,
        refreshToken: token,
        user: adminUser,
        admin: adminUser,
      });
    }

    // Fallback: DB-backed admin / super_admin / moderator account (strictly isolated from student login)
    const { data: dbUser } = await supabaseAdmin
      .from('users')
      .select('id, email, first_name, last_name, role, password_hash, is_banned, is_verified')
      .eq('email', emailInput)
      .maybeSingle();

    const allowedRoles = new Set(['admin', 'super_admin', 'moderator']);
    const hasAdminRole = Boolean(dbUser && allowedRoles.has(String(dbUser.role || '').toLowerCase()));
    const dbPasswordOk = Boolean(
      hasAdminRole &&
      !dbUser.is_banned &&
      dbUser.password_hash &&
      (await bcryptjs.compare(password, dbUser.password_hash))
    );

    if (!dbPasswordOk) {
      console.warn('[Admin] ❌ Failed admin login attempt for:', email);
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    loginAttempts.delete(ip);

    const token = keySigner.signAccessToken(
      { id: dbUser.id, email: dbUser.email, role: dbUser.role, type: 'admin_access' },
      { expiresIn: '4h' }
    );

    console.log('[Admin] 👑 DB Admin logged in:', dbUser.email);

    const isProd = process.env.NODE_ENV === 'production';
    res.cookie('accessToken', token, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      path: '/',
      maxAge: 4 * 60 * 60 * 1000,
    });

    const adminUser = {
      id: dbUser.id,
      email: dbUser.email,
      first_name: dbUser.first_name,
      last_name: dbUser.last_name,
      firstName: dbUser.first_name,
      lastName: dbUser.last_name,
      role: dbUser.role,
      is_verified: Boolean(dbUser.is_verified),
      isVerified: Boolean(dbUser.is_verified),
    };

    return res.json({
      ok: true,
      success: true,
      message: 'Admin login successful.',
      token,
      accessToken: token,
      refreshToken: token,
      user: adminUser,
      admin: adminUser,
    });
  } catch (err) {
    console.error('[Admin] Login error:', err.message);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

// Middleware: verify admin token for protected routes
export function requireAdminToken(req, res, next) {
  let token = null;
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    token = auth.slice(7);
  } else if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }
  if (!token) return res.status(401).json({ error: 'Admin token required.' });
  try {
    const decoded = keySigner.verifyToken(token);
    if (decoded.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required.' });
    }
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired admin token.' });
  }
}
