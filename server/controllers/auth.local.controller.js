// Local email/password auth: register, email verification, login, token refresh, and logout.

import bcryptjs from 'bcryptjs';
import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { clearAuthCookies, verifyRefreshToken } from '../utils/jwt.utils.js';
import { HttpError, isUuid, unwrap } from '../utils/http.js';
import { sendVerificationEmail, sendWelcomeEmail } from '../services/email.service.js';
import { clearFailures, isThrottled, recordFailure } from '../services/loginThrottle.js';
import { hashToken, revokeSessions, rotateSession, startSession } from '../services/session.service.js';
import { invalidatePublicStats } from '../services/stats.service.js';
import { notify } from '../services/notification.service.js';
import { getFlags } from './admin.shared.js';
import { isRestrictedAdminAccount, publicSessionUser, sanitizeUser } from './auth.shared.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MIN_PASSWORD_LENGTH = 8;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
// Compared against when no account exists, so response time does not reveal registered emails.
const DUMMY_HASH = bcryptjs.hashSync(crypto.randomBytes(16).toString('hex'), 12);

const text = (value, max = 255) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

async function issueVerification(user) {
  const token = crypto.randomBytes(32).toString('hex');
  unwrap(await supabaseAdmin.from('users').update({
    email_verification_token: hashToken(token),
    email_verification_expires: new Date(Date.now() + VERIFY_TTL_MS).toISOString(),
  }).eq('id', user.id));
  try {
    await sendVerificationEmail(user.email, user.first_name, token);
    return true;
  } catch (err) {
    console.error('[Auth] Verification email failed:', err.message);
    return false;
  }
}

export async function register(req, res, next) {
  try {
    if (!getFlags().registrationEnabled) {
      return res.status(403).json({ error: 'New user registration is currently disabled by administrators.' });
    }
    const body = req.body || {};
    const firstName = text(body.firstName || body.first_name, 100);
    const lastName = text(body.lastName || body.last_name, 100);
    const email = text(body.email).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';

    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({ error: 'All required fields (first name, last name, email, password) must be filled.' });
    }
    if (!EMAIL.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (password.length < MIN_PASSWORD_LENGTH || password.length > 128) {
      return res.status(400).json({ error: `Password must be between ${MIN_PASSWORD_LENGTH} and 128 characters.` });
    }
    if (body.termsAccepted !== true) {
      return res.status(400).json({ error: 'You must accept the terms of service and privacy policy.' });
    }

    const existing = unwrap(await supabaseAdmin.from('users').select('id, first_name, email, is_verified').eq('email', email).maybeSingle());
    if (existing?.is_verified) return res.status(400).json({ error: 'Email already registered. Please sign in.' });
    if (existing) {
      const emailSent = await issueVerification(existing);
      return res.status(201).json({
        message: 'This email is already waiting for verification. We sent a new link; if you forgot the password, use password reset.',
        emailSent, requiresVerification: true, user: { email },
      });
    }

    // Typed university names are kept as text; a directory id must point at a real, active record.
    let university = text(body.university);
    let country = text(body.country, 100);
    let universityId = null;
    if (isUuid(body.universityId)) {
      const match = unwrap(await supabaseAdmin.from('universities').select('id, name, country').eq('id', body.universityId).eq('status', 'active').maybeSingle());
      if (!match) return res.status(400).json({ error: 'The selected university is not available.' });
      universityId = match.id;
      university = match.name;
      country = country || match.country;
    }

    const user = unwrap(await supabaseAdmin.from('users').insert({
      first_name: firstName,
      last_name: lastName,
      email,
      password_hash: await bcryptjs.hash(password, 12),
      country: country || null,
      university,
      university_id: universityId,
      major: text(body.major || body.department),
      academic_level: text(body.academicLevel || body.academic_level, 50) || null,
      year_of_study: body.yearOfStudy || body.year_of_study || null,
      terms_accepted_at: new Date().toISOString(),
      is_verified: false,
    }).select('id, first_name, last_name, email, university').single());

    const emailSent = await issueVerification(user);
    await invalidatePublicStats({ section: 'users', notifyAdmin: true });
    await notify({
      userId: user.id, type: 'system', title: 'Welcome to ProjectHive',
      message: 'Complete your profile so teammates can find you.', link: '/profile', eventKey: 'account:welcome',
    });

    return res.status(201).json({
      message: emailSent
        ? 'Account created! Please check your email and click the verification link.'
        : 'Account created, but the verification email could not be sent. Please request it again later.',
      emailSent,
      requiresVerification: true,
      user: { id: user.id, firstName: user.first_name, lastName: user.last_name, email: user.email, university: user.university, isVerified: false },
    });
  } catch (error) {
    return next(error);
  }
}

export async function verifyEmail(req, res, next) {
  try {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    if (!token) return res.status(400).json({ error: 'Verification token is required.' });

    // Links sent before tokens were hashed still hold the raw value; they expire within a day.
    const [user] = unwrap(await supabaseAdmin.from('users')
      .select('id, email, first_name, email_verification_expires, is_verified')
      .in('email_verification_token', [hashToken(token), token]).limit(1));
    if (!user) return res.status(400).json({ error: 'Invalid or expired verification link.' });
    if (user.is_verified) return res.json({ message: 'Email already verified. You can sign in now.' });
    if (new Date(user.email_verification_expires) < new Date()) {
      return res.status(400).json({ error: 'Verification link has expired. Please request a new one.' });
    }

    unwrap(await supabaseAdmin.from('users')
      .update({ is_verified: true, email_verification_token: null, email_verification_expires: null }).eq('id', user.id));
    try {
      await sendWelcomeEmail(user.email, user.first_name);
    } catch { /* non-fatal welcome email */ }
    await invalidatePublicStats({ section: 'users', notifyAdmin: true });
    return res.json({ message: 'Email verified successfully! Welcome to ProjectHive' });
  } catch (error) {
    return next(error);
  }
}

export async function resendVerification(req, res, next) {
  try {
    const email = text(req.body?.email).toLowerCase();
    if (!email) return res.status(400).json({ error: 'Email is required.' });
    const user = unwrap(await supabaseAdmin.from('users').select('id, email, first_name, is_verified').eq('email', email).maybeSingle());
    if (user && !user.is_verified) await issueVerification(user);
    return res.json({ message: 'If that email exists and is unverified, we sent a new link.' });
  } catch (error) {
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { password, remember = true } = req.body || {};
    const email = text(req.body?.email).toLowerCase();
    if (!email || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    if (isThrottled(email)) {
      return res.status(429).json({ error: 'Too many failed attempts for this account. Try again in 15 minutes or reset your password.', code: 'ACCOUNT_THROTTLED' });
    }

    const user = unwrap(await supabaseAdmin.from('users').select('*').eq('email', email).maybeSingle());
    const passwordOk = await bcryptjs.compare(password, user?.password_hash || DUMMY_HASH);
    if (!user || !passwordOk) {
      recordFailure(email);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    // Account state is only revealed to someone who knows the password.
    if (user.is_banned) return res.status(403).json({ error: 'Your account has been suspended.', code: 'ACCOUNT_SUSPENDED' });
    if (getFlags().emailVerification && !user.is_verified) {
      return res.status(403).json({
        error: 'Please verify your email before logging in. Check your inbox for the verification link.',
        requiresVerification: true, email: user.email,
      });
    }
    if (isRestrictedAdminAccount(user)) {
      return res.status(403).json({
        error: 'Administrator accounts cannot sign in through the student portal. Please use your dedicated Admin URL.',
        code: 'ADMIN_PORTAL_REQUIRED',
      });
    }

    clearFailures(email);
    const { accessToken, refreshToken, sessionId, device, isNewDevice } = await startSession(req, res, user, { remember: remember !== false });
    if (isNewDevice) {
      await notify({
        userId: user.id, type: 'security', title: 'New sign-in to your account',
        message: `${device.browser_name} on ${device.os_name}. If this was not you, sign out that session and change your password.`,
        link: '/settings?tab=security', eventKey: `login:${sessionId}`,
      });
    }
    return res.json({ message: 'Login successful', user: publicSessionUser(user), accessToken, refreshToken, emailVerified: user.is_verified });
  } catch (error) {
    return next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const refreshToken = req.body?.refreshToken || req.cookies?.refreshToken || req.cookies?.refresh_token;
    if (!refreshToken) return res.status(401).json({ error: 'Missing refresh token.', code: 'TOKEN_MISSING' });
    const { accessToken, refreshToken: rotated } = await rotateSession(req, res, refreshToken);
    return res.json({ accessToken, ...(rotated ? { refreshToken: rotated } : {}) });
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) clearAuthCookies(res);
    return next(error);
  }
}

export async function logout(req, res, next) {
  try {
    let sessionId = req.user.sid;
    if (!sessionId && req.body?.refreshToken) {
      try {
        const decoded = verifyRefreshToken(req.body.refreshToken);
        if (decoded.id === req.user.id) sessionId = decoded.sid;
      } catch { /* an invalid refresh token has nothing left to revoke */ }
    }
    if (sessionId) await revokeSessions(req.user.id, { only: sessionId });
    clearAuthCookies(res);
    return res.json({ message: 'Logged out successfully.' });
  } catch (error) {
    return next(error);
  }
}

export async function getMe(req, res, next) {
  try {
    const user = unwrap(await supabaseAdmin.from('users').select('*').eq('id', req.user.id).maybeSingle());
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json({ user: sanitizeUser(user) });
  } catch (error) {
    return next(error);
  }
}
