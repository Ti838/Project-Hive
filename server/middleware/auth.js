// Request authentication: verifies the JWT, then confirms the account and session are still valid.

import { verifyAccessToken } from '../utils/jwt.utils.js';
import { supabaseAdmin } from '../config/supabase.js';
import { resolveTokenAccount } from '../services/account.service.js';

export function readToken(req) {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return req.cookies?.accessToken || req.cookies?.access_token || null;
}

/** The environment-configured root admin has no session row; map it to its database user when one exists. */
async function resolveRootAdmin(decoded) {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  if (decoded.type !== 'admin_access' || !email || decoded.email?.toLowerCase() !== email) return null;
  const { data } = await supabaseAdmin.from('users').select('id').eq('email', email).maybeSingle();
  return { ...decoded, id: data?.id || 'admin', isRoot: true };
}

/** @returns {Promise<{user?: object, status?: number, error?: string, code?: string}>} */
export async function authenticateToken(token) {
  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (err) {
    const expired = err.code === 'TOKEN_EXPIRED' || err.name === 'TokenExpiredError';
    return expired
      ? { status: 401, error: 'Token expired', code: 'TOKEN_EXPIRED' }
      : { status: 401, error: 'Invalid token', code: 'INVALID_TOKEN' };
  }
  if (decoded.id === 'admin') {
    const user = await resolveRootAdmin(decoded);
    return user ? { user } : { status: 401, error: 'Invalid token', code: 'INVALID_TOKEN' };
  }
  const { account, ...failure } = await resolveTokenAccount(decoded);
  if (!account) return failure;
  // Role and email always come from the database, never from the token.
  return { user: { ...decoded, email: account.email, role: account.role, universityId: account.university_id } };
}

export async function authMiddleware(req, res, next) {
  try {
    const token = readToken(req);
    if (!token) return res.status(401).json({ error: 'Missing authorization token', code: 'TOKEN_MISSING' });
    const { user, status, error, code } = await authenticateToken(token);
    if (!user) return res.status(status).json({ error, code });
    req.user = user;
    return next();
  } catch (error) {
    console.error('[Auth Middleware] Authentication error:', error.message);
    return res.status(503).json({ error: 'Authentication is temporarily unavailable', code: 'AUTH_ERROR' });
  }
}

export async function optionalAuthMiddleware(req, res, next) {
  req.user = null;
  try {
    const token = readToken(req);
    if (token) req.user = (await authenticateToken(token)).user || null;
  } catch (error) {
    console.error('[Auth Middleware] Optional auth error:', error.message);
  }
  next();
}
