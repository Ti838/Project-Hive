// Shared auth helpers: user sanitizers, admin portal isolation, and OAuth account linking.

import bcryptjs from 'bcryptjs';
import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { isStaff } from '../authz/permissions.js';
import { revokeSessions, startSession } from '../services/session.service.js';
import { invalidatePublicStats } from '../services/stats.service.js';
import { unwrap } from '../utils/http.js';

const SENSITIVE_AUTH_FIELDS = [
  'password_hash',
  'refresh_tokens',
  'email_verification_token',
  'email_verification_expires',
  'password_reset_token',
  'password_reset_expires',
  'sessions_valid_after',
];

export function sanitizeUser(user) {
  if (!user) return null;
  const safe = { ...user };
  for (const field of SENSITIVE_AUTH_FIELDS) delete safe[field];
  return safe;
}

/** The identity returned with a fresh session, in the dual snake/camel shape clients expect. */
export function publicSessionUser(user) {
  return {
    id: user.id,
    first_name: user.first_name,
    last_name: user.last_name,
    firstName: user.first_name,
    lastName: user.last_name,
    email: user.email,
    university: user.university || '',
    avatar: user.avatar,
    avatar_color: user.avatar_color,
    avatarColor: user.avatar_color,
    role: user.role || 'user',
    is_verified: Boolean(user.is_verified),
    isVerified: Boolean(user.is_verified),
  };
}

export function isRestrictedAdminAccount(user) {
  if (!user) return false;
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const userEmail = (user.email || '').toLowerCase().trim();
  return isStaff((user.role || '').toLowerCase()) || Boolean(adminEmail && userEmail === adminEmail);
}

/** Creates or links a local account for an identity the OAuth provider has already verified. */
export async function upsertOAuthUser({ provider, providerId, email, firstName, lastName, avatar }) {
  const normalizedEmail = email.toLowerCase();
  const existing = unwrap(await supabaseAdmin.from('users').select('*').eq('email', normalizedEmail).maybeSingle());

  if (existing) {
    const updates = { is_verified: true, auth_provider: provider };
    if (provider === 'google') updates.google_id = providerId;
    if (avatar && !existing.avatar) updates.avatar = avatar;
    if (!existing.is_verified) {
      // Someone may have pre-registered this address without owning it. The provider has now proven
      // ownership, so the unverified password and every session created with it stop working.
      updates.password_hash = await bcryptjs.hash(crypto.randomBytes(32).toString('hex'), 12);
      await revokeSessions(existing.id);
    }
    return unwrap(await supabaseAdmin.from('users').update(updates).eq('id', existing.id).select('*').single());
  }

  const created = unwrap(await supabaseAdmin.from('users').insert({
    first_name: (firstName || 'User').trim().slice(0, 100),
    last_name: (lastName || '').trim().slice(0, 100),
    email: normalizedEmail,
    password_hash: await bcryptjs.hash(crypto.randomBytes(32).toString('hex'), 12),
    google_id: provider === 'google' ? providerId : null,
    avatar: avatar || null,
    is_verified: true,
    auth_provider: provider,
  }).select('*').single());
  await invalidatePublicStats({ section: 'users', notifyAdmin: true });
  return created;
}

export async function completeOAuthLogin(req, res, user) {
  if (user.is_banned) return res.status(403).json({ error: 'Your account has been suspended.', code: 'ACCOUNT_SUSPENDED' });
  if (isRestrictedAdminAccount(user)) {
    return res.status(403).json({
      error: 'Administrator accounts cannot sign in through the student portal. Please use your dedicated Admin URL.',
      code: 'ADMIN_PORTAL_REQUIRED',
    });
  }
  const { accessToken, refreshToken } = await startSession(req, res, user);
  return res.json({ message: 'Sign-in successful', accessToken, refreshToken, user: publicSessionUser(user) });
}
