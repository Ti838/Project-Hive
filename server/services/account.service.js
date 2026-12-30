// Live account state behind every authenticated request, so bans, role changes and
// session revocation take effect within seconds instead of when a JWT expires.

import { supabaseAdmin } from '../config/supabase.js';

const TTL_MS = 10_000;
const MAX_ENTRIES = 5000;
const cache = new Map();

async function cached(key, load) {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  const value = await load();
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(key, { value, expires: Date.now() + TTL_MS });
  return value;
}

export function getAccount(userId) {
  return cached(`u:${userId}`, async () => {
    const { data, error } = await supabaseAdmin
      .from('users')
      .select('id, email, first_name, last_name, role, is_banned, is_verified, university_id, sessions_valid_after')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw error;
    return data;
  });
}

function isSessionActive(sessionId) {
  return cached(`s:${sessionId}`, async () => {
    const { data, error } = await supabaseAdmin.from('user_sessions').select('revoked_at').eq('id', sessionId).maybeSingle();
    if (error) throw error;
    return Boolean(data && !data.revoked_at);
  });
}

export function forgetAccount(userId) { cache.delete(`u:${userId}`); }
export function forgetSession(sessionId) { cache.delete(`s:${sessionId}`); }
export function forgetAllAccounts() { cache.clear(); }

/** Resolves a verified token to a live account, or explains why it may not be used. */
export async function resolveTokenAccount(decoded) {
  const account = await getAccount(decoded.id);
  if (!account) return { status: 401, error: 'Account no longer exists', code: 'INVALID_TOKEN' };
  if (account.is_banned) return { status: 403, error: 'Your account has been suspended.', code: 'ACCOUNT_SUSPENDED' };
  // JWT iat has one-second precision, so compare whole seconds: a token minted in the
  // same second as the cut-off is still accepted.
  const cutOff = account.sessions_valid_after ? Math.floor(new Date(account.sessions_valid_after).getTime() / 1000) : 0;
  if ((decoded.iat || 0) < cutOff) return { status: 401, error: 'Session has been signed out', code: 'SESSION_REVOKED' };
  if (decoded.sid && !(await isSessionActive(decoded.sid))) {
    return { status: 401, error: 'Session has been signed out', code: 'SESSION_REVOKED' };
  }
  return { account };
}
