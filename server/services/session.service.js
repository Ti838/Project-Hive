// Login sessions. user_sessions is the source of truth: refresh tokens are stored only as hashes,
// rotate on every use, and are bound to the access token through the `sid` claim.

import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { generateAccessToken, generateRefreshToken, setAuthCookies, verifyRefreshToken } from '../utils/jwt.utils.js';
import { getClientGeo, getClientIp } from '../utils/ipResolver.js';
import { HttpError, unwrap } from '../utils/http.js';
import { forgetAccount, forgetSession } from './account.service.js';
import { disconnectUser } from './socket.service.js';

const ROTATION_GRACE_MS = 30_000;
export const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

function describeDevice(req) {
  const ua = req.headers?.['user-agent'] || '';
  const meta = req.body?.deviceMeta || {};
  const pick = (value, max = 100) => (typeof value === 'string' && value ? value.slice(0, max) : null);
  const match = (pairs, fallback) => pairs.find(([re]) => re.test(ua))?.[1] || fallback;
  const tablet = /tablet|ipad/i.test(ua);
  const mobile = /mobile|iphone|android/i.test(ua) || Boolean(meta.isMobile);
  return {
    device_category: tablet ? 'tablet' : (mobile ? 'mobile' : 'desktop'),
    device_model: pick(meta.deviceModel, 200) || (mobile ? 'Mobile device' : 'Computer'),
    os_name: pick(meta.os) || match([[/windows/i, 'Windows'], [/android/i, 'Android'], [/iphone|ipad/i, 'iOS'], [/mac/i, 'macOS'], [/linux/i, 'Linux']], 'Unknown OS'),
    os_version: pick(meta.osVersion),
    browser_name: pick(meta.browser) || match([[/edg/i, 'Edge'], [/firefox/i, 'Firefox'], [/chrome|crios/i, 'Chrome'], [/safari/i, 'Safari']], 'Web Browser'),
    browser_version: pick(meta.browserVersion),
  };
}

export async function startSession(req, res, user, { remember = true } = {}) {
  const device = describeDevice(req);
  const ip = getClientIp(req);
  const { country, city } = getClientGeo(req);
  const now = new Date().toISOString();

  const known = unwrap(await supabaseAdmin.from('user_sessions').select('os_name, browser_name')
    .eq('user_id', user.id).order('created_at', { ascending: false }).limit(50));
  const isNewDevice = known.length > 0 && !known.some((s) => s.os_name === device.os_name && s.browser_name === device.browser_name);

  const session = unwrap(await supabaseAdmin.from('user_sessions')
    .insert({ user_id: user.id, ...device, ip_address: ip, country, city, is_current: true, last_active_at: now })
    .select('id').single());
  const refreshToken = generateRefreshToken(user.id, user.email, session.id, remember);
  unwrap(await supabaseAdmin.from('user_sessions').update({ session_token_hash: hashToken(refreshToken) }).eq('id', session.id));
  const accessToken = generateAccessToken(user.id, user.email, user.role, session.id);

  const { error } = await supabaseAdmin.from('users').update({
    last_seen: now,
    last_login_at: now,
    last_login_ip: ip,
    last_login_country: country,
    last_login_city: city,
    last_login_device_model: device.device_model,
    last_login_os: device.os_name,
    last_login_browser: device.browser_name,
  }).eq('id', user.id);
  if (error) console.warn('[Sessions] Could not record last login:', error.message);

  setAuthCookies(res, accessToken, refreshToken, { remember });
  return { accessToken, refreshToken, sessionId: session.id, device, isNewDevice };
}

export async function rotateSession(req, res, refreshToken) {
  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (err) {
    if (err.code === 'TOKEN_EXPIRED') throw new HttpError(401, 'Refresh token expired. Please sign in again.', 'TOKEN_EXPIRED');
    throw new HttpError(401, 'Invalid refresh token.', 'INVALID_TOKEN');
  }
  const user = unwrap(await supabaseAdmin.from('users')
    .select('id, email, role, is_banned, refresh_tokens').eq('id', decoded.id).maybeSingle());
  if (!user) throw new HttpError(401, 'Invalid refresh token.', 'INVALID_TOKEN');
  if (user.is_banned) throw new HttpError(403, 'Your account has been suspended.', 'ACCOUNT_SUSPENDED');

  // Sessions created before hashed storage kept raw tokens on the user row: upgrade them once.
  if (!decoded.sid) {
    if (!(user.refresh_tokens || []).includes(refreshToken)) throw new HttpError(401, 'Invalid or revoked refresh token.', 'INVALID_TOKEN');
    unwrap(await supabaseAdmin.from('users').update({ refresh_tokens: user.refresh_tokens.filter((t) => t !== refreshToken) }).eq('id', user.id));
    return startSession(req, res, user);
  }

  const presented = hashToken(refreshToken);
  const remember = decoded.remember !== false;
  const nextRefresh = generateRefreshToken(user.id, user.email, decoded.sid, remember);
  const accessToken = generateAccessToken(user.id, user.email, user.role, decoded.sid);
  // Compare-and-swap: only one caller can rotate a given token.
  const swapped = unwrap(await supabaseAdmin.from('user_sessions')
    .update({ session_token_hash: hashToken(nextRefresh), previous_token_hash: presented, last_active_at: new Date().toISOString() })
    .eq('id', decoded.sid).eq('user_id', user.id).eq('session_token_hash', presented).is('revoked_at', null).select('id'));
  if (swapped.length) {
    setAuthCookies(res, accessToken, nextRefresh, { remember });
    return { accessToken, refreshToken: nextRefresh };
  }

  const session = unwrap(await supabaseAdmin.from('user_sessions')
    .select('id, previous_token_hash, last_active_at, revoked_at').eq('id', decoded.sid).eq('user_id', user.id).maybeSingle());
  if (session && !session.revoked_at && session.previous_token_hash === presented) {
    if (Date.now() - new Date(session.last_active_at).getTime() < ROTATION_GRACE_MS) {
      // A second tab raced the rotation. It shares storage with the winner, so an access token is enough.
      setAuthCookies(res, accessToken, null, { remember });
      return { accessToken };
    }
    // An old token replayed later means it leaked: end the session.
    await revokeSessions(user.id, { only: session.id });
  }
  throw new HttpError(401, 'Invalid or revoked refresh token.', 'INVALID_TOKEN');
}

/** Revokes one session (`only`), every session except one (`except`), or every session. */
export async function revokeSessions(userId, { only, except } = {}) {
  let q = supabaseAdmin.from('user_sessions').update({ revoked_at: new Date().toISOString() }).eq('user_id', userId).is('revoked_at', null);
  if (only) q = q.eq('id', only);
  if (except) q = q.neq('id', except);
  const rows = unwrap(await q.select('id'));
  rows.forEach((r) => forgetSession(r.id));
  if (!only) {
    // Also drop refresh tokens issued before sessions were tracked, and access tokens that carry no sid.
    const patch = { refresh_tokens: [] };
    if (!except) patch.sessions_valid_after = new Date().toISOString();
    unwrap(await supabaseAdmin.from('users').update(patch).eq('id', userId));
    forgetAccount(userId);
  }
  disconnectUser(userId, { only, except });
  return rows.length;
}
