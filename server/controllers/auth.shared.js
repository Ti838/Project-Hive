// Shared auth helpers: user sanitizer, configured admin promotion, and Google OAuth upsert/session finalizer.

import bcryptjs from 'bcryptjs';
import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { generateTokenPair, setAuthCookies } from '../utils/jwt.utils.js';
import { invalidatePublicStats } from '../services/stats.service.js';

const SENSITIVE_AUTH_FIELDS = [
  'password_hash',
  'refresh_tokens',
  'email_verification_token',
  'email_verification_expires',
  'password_reset_token',
  'password_reset_expires',
];

export function sanitizeUser(user) {
  if (!user) return null;
  const safe = { ...user };
  for (const field of SENSITIVE_AUTH_FIELDS) {
    delete safe[field];
  }
  return safe;
}

export async function promoteConfiguredAdminIfNeeded(user) {
  const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
  if (adminEmail && user.email?.toLowerCase() === adminEmail && user.role !== 'admin') {
    await supabaseAdmin.from('users').update({ role: 'admin' }).eq('id', user.id);
    user.role = 'admin';
  }
  return user;
}

export function isRestrictedAdminAccount(user) {
  if (!user) return false;
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const userEmail = (user.email || '').toLowerCase().trim();
  const role = (user.role || '').toLowerCase();
  return (
    role === 'admin' ||
    role === 'super_admin' ||
    role === 'moderator' ||
    Boolean(adminEmail && userEmail && userEmail === adminEmail)
  );
}

export async function upsertGoogleUser({ email, googleId, firstName, lastName, avatar }) {
  const normalizedEmail = email.toLowerCase();
  const { data: existingUser, error: lookupError } = await supabaseAdmin
    .from('users')
    .select('*')
    .or(`email.eq.${normalizedEmail},google_id.eq.${googleId}`)
    .single();

  if (lookupError && lookupError.code !== 'PGRST116') {
    console.error('[ProjectHive] User lookup error:', lookupError);
  }

  if (existingUser) {
    const updates = { google_id: googleId, is_verified: true, auth_provider: 'google' };
    if (avatar && !existingUser.avatar) updates.avatar = avatar;

    const { data: updated, error: updateError } = await supabaseAdmin
      .from('users')
      .update(updates)
      .eq('id', existingUser.id)
      .select()
      .single();

    if (updateError) {
      console.error('[ProjectHive] User update error:', updateError);
    }

    return { user: updated || existingUser, isNew: false };
  }

  const dummyPassword = crypto.randomBytes(32).toString('hex');
  const salt = await bcryptjs.genSalt(12);
  const passwordHash = await bcryptjs.hash(dummyPassword, salt);

  const { data: newUser, error: createError } = await supabaseAdmin
    .from('users')
    .insert({
      first_name: (firstName || 'User').trim(),
      last_name: (lastName || '').trim(),
      email: normalizedEmail,
      password_hash: passwordHash,
      google_id: googleId,
      avatar: avatar || null,
      is_verified: true,
      auth_provider: 'google',
    })
    .select()
    .single();

  if (createError) {
    const err = new Error('Failed to create account: ' + (createError.message || createError.code));
    err.status = 500;
    throw err;
  }

  await invalidatePublicStats({ section: 'users', notifyAdmin: true });

  return { user: newUser, isNew: true };
}

export async function completeGoogleOAuthLogin(res, platformUser) {
  if (platformUser.is_banned) {
    return res.status(403).json({ error: 'Your account has been suspended.' });
  }

  if (isRestrictedAdminAccount(platformUser)) {
    return res.status(403).json({
      error: 'Administrator accounts cannot sign in through the student portal. Please use your dedicated Admin URL.',
      code: 'ADMIN_PORTAL_REQUIRED',
    });
  }

  const { accessToken, refreshToken: platformRefresh } = generateTokenPair(
    platformUser.id,
    platformUser.email,
    platformUser.role
  );

  const tokens = [...(platformUser.refresh_tokens || []), platformRefresh].slice(-5);
  await supabaseAdmin
    .from('users')
    .update({ refresh_tokens: tokens, last_seen: new Date().toISOString(), online_status: 'online' })
    .eq('id', platformUser.id);

  setAuthCookies(res, accessToken, platformRefresh);

  return res.json({
    message: 'Google sign-in successful',
    accessToken,
    refreshToken: platformRefresh,
    user: {
      id: platformUser.id,
      firstName: platformUser.first_name,
      lastName: platformUser.last_name,
      email: platformUser.email,
      university: platformUser.university || '',
      avatar: platformUser.avatar,
      avatarColor: platformUser.avatar_color,
      role: platformUser.role || 'user',
      isVerified: true,
    },
  });
}
