// Local email/password auth: register, email verification, login, token refresh, and logout.

import bcryptjs from 'bcryptjs';
import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { generateTokenPair, verifyRefreshToken, setAuthCookies, clearAuthCookies } from '../utils/jwt.utils.js';
import { sendVerificationEmail, sendWelcomeEmail } from '../services/email.service.js';
import { getFlags } from './admin.controller.js';
import { getClientIp, getClientGeo } from '../utils/ipResolver.js';
import { invalidatePublicStats } from '../services/stats.service.js';
import { isRestrictedAdminAccount, sanitizeUser } from './auth.shared.js';

export async function register(req, res, next) {
  try {
    const FLAGS = getFlags();
    if (!FLAGS.registrationEnabled) {
      return res.status(403).json({ error: 'New user registration is currently disabled by administrators.' });
    }

    const firstName = (req.body.firstName || req.body.first_name || '').trim();
    const lastName = (req.body.lastName || req.body.last_name || '').trim();
    const email = (req.body.email || '').toLowerCase().trim();
    const password = req.body.password || '';
    const university = (req.body.university || '').trim();
    const major = (req.body.major || req.body.department || '').trim();
    const yearOfStudy = req.body.yearOfStudy || req.body.year_of_study || null;

    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({ error: 'All required fields (first name, last name, email, password) must be filled.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const { data: existing } = await supabaseAdmin
      .from('users')
      .select('id, first_name, email, is_verified')
      .eq('email', email.toLowerCase())
      .maybeSingle();

    if (existing) {
      if (existing.is_verified) {
        return res.status(400).json({ error: 'Email already registered. Please sign in.' });
      }

      const verificationToken = crypto.randomBytes(32).toString('hex');
      const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

      await supabaseAdmin
        .from('users')
        .update({
          email_verification_token: verificationToken,
          email_verification_expires: verificationExpires.toISOString(),
        })
        .eq('id', existing.id);

      try {
        await sendVerificationEmail(existing.email, existing.first_name, verificationToken);
      } catch (emailErr) {
        console.error('[ProjectHive] Resend failed:', emailErr.message);
      }

      return res.status(201).json({
        message: 'We sent a new verification link to your email. Please check your inbox.',
        emailSent: true,
        requiresVerification: true,
        user: { email: existing.email },
      });
    }

    const salt = await bcryptjs.genSalt(12);
    const passwordHash = await bcryptjs.hash(password, salt);
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const { data: user, error: createError } = await supabaseAdmin
      .from('users')
      .insert({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.toLowerCase().trim(),
        password_hash: passwordHash,
        university: university || '',
        major: major || '',
        year_of_study: yearOfStudy || null,
        email_verification_token: verificationToken,
        email_verification_expires: verificationExpires.toISOString(),
        is_verified: false,
      })
      .select()
      .single();

    if (createError) {
      console.error('[ProjectHive] Register error:', createError);
      return res.status(500).json({ error: 'Failed to create account. Please try again.' });
    }

    try {
      await sendVerificationEmail(user.email, user.first_name, verificationToken);
    } catch (emailErr) {
      console.error('[ProjectHive] Verification email failed:', emailErr.message);
    }

    await invalidatePublicStats({ section: 'users', notifyAdmin: true });

    res.status(201).json({
      message: 'Account created! Please check your email and click the verification link.',
      emailSent: true,
      requiresVerification: true,
      user: {
        id: user.id,
        firstName: user.first_name,
        lastName: user.last_name,
        email: user.email,
        university: user.university,
        isVerified: false,
      },
    });
  } catch (error) {
    console.error('[ProjectHive] Register error:', error);
    next(error);
  }
}

export async function verifyEmail(req, res, next) {
  try {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({ error: 'Verification token is required.' });
    }

    const { data: user, error } = await supabaseAdmin
      .from('users')
      .select('id, email, first_name, email_verification_expires, is_verified')
      .eq('email_verification_token', token)
      .maybeSingle();

    if (error || !user) {
      return res.status(400).json({ error: 'Invalid or expired verification link.' });
    }

    if (user.is_verified) {
      return res.json({ message: 'Email already verified. You can sign in now.' });
    }

    if (new Date(user.email_verification_expires) < new Date()) {
      return res.status(400).json({ error: 'Verification link has expired. Please request a new one.' });
    }

    await supabaseAdmin
      .from('users')
      .update({
        is_verified: true,
        email_verification_token: null,
        email_verification_expires: null,
      })
      .eq('id', user.id);

    try {
      await sendWelcomeEmail(user.email, user.first_name);
    } catch { /* non-fatal welcome email */ }

    await invalidatePublicStats({ section: 'users', notifyAdmin: true });

    res.json({ message: 'Email verified successfully! Welcome to ProjectHive' });
  } catch (error) {
    console.error('[ProjectHive] Email verify error:', error);
    next(error);
  }
}

export async function resendVerification(req, res, next) {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Email is required.' });
    }

    const { data: user } = await supabaseAdmin
      .from('users')
      .select('id, first_name, is_verified')
      .eq('email', email.toLowerCase())
      .maybeSingle();

    if (!user || user.is_verified) {
      return res.json({ message: 'If that email exists and is unverified, we sent a new link.' });
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await supabaseAdmin
      .from('users')
      .update({
        email_verification_token: verificationToken,
        email_verification_expires: verificationExpires.toISOString(),
      })
      .eq('id', user.id);

    await sendVerificationEmail(email, user.first_name, verificationToken);

    res.json({ message: 'Verification email resent. Please check your inbox.' });
  } catch (error) {
    console.error('[ProjectHive] Resend verify error:', error);
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const { data: user, error } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('email', email.toLowerCase())
      .maybeSingle();

    if (error || !user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.is_banned) {
      return res.status(403).json({ error: 'Your account has been suspended.' });
    }

    const FLAGS = getFlags();
    if (FLAGS.emailVerification && !user.is_verified) {
      return res.status(403).json({
        error: 'Please verify your email before logging in. Check your inbox for the verification link.',
        requiresVerification: true,
        email: user.email,
      });
    }

    const isValid = await bcryptjs.compare(password, user.password_hash);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (isRestrictedAdminAccount(user)) {
      return res.status(403).json({
        error: 'Administrator accounts cannot sign in through the student portal. Please use your dedicated Admin URL.',
        code: 'ADMIN_PORTAL_REQUIRED',
      });
    }

    const { accessToken, refreshToken } = generateTokenPair(user.id, user.email, user.role);
    const tokens = [...(user.refresh_tokens || []), refreshToken].slice(-5);

    const clientIp = getClientIp(req);
    const { country, city } = getClientGeo(req);
    const deviceMeta = req.body.deviceMeta || {};

    try {
      await supabaseAdmin
        .from('users')
        .update({
          refresh_tokens: tokens,
          last_seen: new Date().toISOString(),
          online_status: 'online',
          last_login_ip: clientIp,
          last_login_country: country,
          last_login_city: city,
          last_login_device_model: deviceMeta.deviceModel || null,
          last_login_os: deviceMeta.os || null,
          last_login_browser: deviceMeta.browser || null,
          last_login_at: new Date().toISOString(),
        })
        .eq('id', user.id);
    } catch (dbErr) {
      console.warn('[ProjectHive] Non-fatal: Could not update hardware tracking fields:', dbErr.message);
      await supabaseAdmin
        .from('users')
        .update({ refresh_tokens: tokens, last_seen: new Date().toISOString(), online_status: 'online' })
        .eq('id', user.id);
    }

    try {
      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      const userAgent = req.headers['user-agent'] || '';
      const isMobile = /mobile|iphone|android|ipad/i.test(userAgent) || Boolean(deviceMeta.isMobile);
      const isTablet = /tablet|ipad/i.test(userAgent);
      const category = isTablet ? 'tablet' : (isMobile ? 'mobile' : 'desktop');

      await supabaseAdmin
        .from('user_sessions')
        .insert([{
          user_id: user.id,
          session_token_hash: tokenHash,
          device_category: category,
          device_model: deviceMeta.deviceModel || (isMobile ? 'Mobile Client' : 'Workstation PC'),
          os_name: deviceMeta.os || (userAgent.includes('Windows') ? 'Windows' : userAgent.includes('Mac') ? 'macOS' : userAgent.includes('Linux') ? 'Linux' : 'Unknown OS'),
          os_version: deviceMeta.osVersion || '',
          browser_name: deviceMeta.browser || (userAgent.includes('Chrome') ? 'Chrome' : userAgent.includes('Firefox') ? 'Firefox' : userAgent.includes('Safari') ? 'Safari' : 'Web Browser'),
          browser_version: deviceMeta.browserVersion || '',
          ip_address: clientIp,
          country: country || null,
          city: city || null,
          is_current: true,
          last_active_at: new Date().toISOString(),
        }]);
    } catch (sessionErr) {
      console.warn('[ProjectHive] Non-fatal: Could not record session in user_sessions:', sessionErr.message);
    }

    setAuthCookies(res, accessToken, refreshToken);

    res.json({
      message: 'Login successful',
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        firstName: user.first_name,
        lastName: user.last_name,
        email: user.email,
        university: user.university,
        avatar: user.avatar,
        avatar_color: user.avatar_color,
        avatarColor: user.avatar_color,
        role: user.role,
        is_verified: user.is_verified,
        isVerified: user.is_verified,
      },
      accessToken,
      refreshToken,
      emailVerified: user.is_verified,
    });
  } catch (error) {
    console.error('[ProjectHive] Login error:', error);
    next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const refreshToken = req.body?.refreshToken || req.cookies?.refreshToken || req.cookies?.refresh_token;
    if (!refreshToken) {
      return res.status(401).json({ error: 'Missing refresh token.', code: 'TOKEN_MISSING' });
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch (verErr) {
      if (verErr.code === 'TOKEN_EXPIRED' || verErr.name === 'TokenExpiredError') {
        return res.status(401).json({ error: 'Refresh token expired. Please sign in again.', code: 'TOKEN_EXPIRED' });
      }
      return res.status(401).json({ error: 'Invalid refresh token.', code: 'INVALID_TOKEN' });
    }

    const { data: user, error: userErr } = await supabaseAdmin
      .from('users')
      .select('id, email, refresh_tokens')
      .eq('id', decoded.id)
      .single();

    if (userErr || !user || !(user.refresh_tokens || []).includes(refreshToken)) {
      return res.status(401).json({ error: 'Invalid or revoked refresh token.', code: 'INVALID_TOKEN' });
    }

    const tokens = generateTokenPair(user.id, user.email);

    const updatedTokens = (user.refresh_tokens || [])
      .filter(t => t !== refreshToken)
      .concat(tokens.refreshToken)
      .slice(-5);

    await supabaseAdmin
      .from('users')
      .update({ refresh_tokens: updatedTokens })
      .eq('id', user.id);

    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    res.json({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
  } catch (error) {
    if (error.code === 'TOKEN_EXPIRED' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Refresh token expired. Please sign in again.', code: 'TOKEN_EXPIRED' });
    }
    next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const { refreshToken } = req.body || {};
    const userId = req.user.id;

    if (refreshToken) {
      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      try {
        await supabaseAdmin
          .from('user_sessions')
          .update({ revoked_at: new Date().toISOString() })
          .eq('session_token_hash', tokenHash);
      } catch { /* non-fatal session revoke */ }

      const { data: user } = await supabaseAdmin
        .from('users')
        .select('refresh_tokens')
        .eq('id', userId)
        .single();

      if (user) {
        const updatedTokens = (user.refresh_tokens || []).filter(t => t !== refreshToken);
        await supabaseAdmin
          .from('users')
          .update({ refresh_tokens: updatedTokens, online_status: 'offline' })
          .eq('id', userId);
      }
    }

    clearAuthCookies(res);
    res.json({ message: 'Logged out successfully.' });
  } catch (error) {
    next(error);
  }
}

export async function getMe(req, res, next) {
  try {
    const { data: user, error } = await supabaseAdmin
      .from('users')
      .select('*, skills(*)')
      .eq('id', req.user.id)
      .single();

    if (error || !user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    res.json({ user: sanitizeUser(user) });
  } catch (error) {
    next(error);
  }
}
