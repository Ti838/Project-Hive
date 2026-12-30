// Password reset flow: forgotPassword email dispatch and resetPassword token confirmation.

import bcryptjs from 'bcryptjs';
import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { sendPasswordResetEmail } from '../services/email.service.js';
import { clearFailures } from '../services/loginThrottle.js';
import { notify } from '../services/notification.service.js';
import { hashToken, revokeSessions } from '../services/session.service.js';
import { unwrap } from '../utils/http.js';

export async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== 'string') return res.status(400).json({ error: 'Email is required.' });

    const user = unwrap(await supabaseAdmin.from('users').select('id, email, first_name').eq('email', email.toLowerCase().trim()).maybeSingle());
    if (user) {
      const resetToken = crypto.randomBytes(32).toString('hex');
      unwrap(await supabaseAdmin.from('users').update({
        password_reset_token: hashToken(resetToken),
        password_reset_expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      }).eq('id', user.id));
      try {
        await sendPasswordResetEmail(user.email, user.first_name, resetToken);
      } catch (err) {
        console.error('[Auth] Password reset email failed:', err.message);
      }
    }
    // Identical answer either way, so this endpoint cannot be used to discover accounts.
    return res.json({ message: 'If that email is registered, you will receive a reset link.' });
  } catch (error) {
    return next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || !token || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Token and new password are required.' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    }

    const passwordHash = await bcryptjs.hash(password, 12);
    // Matching on the token while clearing it makes the link single-use even under concurrent requests.
    const [user] = unwrap(await supabaseAdmin.from('users')
      .update({ password_hash: passwordHash, password_reset_token: null, password_reset_expires: null, is_verified: true })
      .eq('password_reset_token', hashToken(token)).gt('password_reset_expires', new Date().toISOString()).select('id, email'));
    if (!user) return res.status(400).json({ error: 'Invalid or expired reset link. Please request a new one.' });

    await revokeSessions(user.id);
    clearFailures(user.email);
    await notify({ userId: user.id, type: 'security', title: 'Password changed', message: 'Your password was reset and all sessions were signed out.', link: '/settings?tab=security' });
    return res.json({ message: 'Password reset successfully. Please sign in with your new password.' });
  } catch (error) {
    return next(error);
  }
}
