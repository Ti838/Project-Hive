// Password reset flow: forgotPassword email dispatch and resetPassword token confirmation.

import bcryptjs from 'bcryptjs';
import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';

export async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Email is required.' });
    }

    const { data: user } = await supabaseAdmin
      .from('users')
      .select('id, first_name')
      .eq('email', email.toLowerCase())
      .single();

    if (!user) {
      return res.json({ message: 'If that email is registered, you will receive a reset link.' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000);

    await supabaseAdmin
      .from('users')
      .update({
        password_reset_token: resetToken,
        password_reset_expires: resetExpires.toISOString(),
      })
      .eq('id', user.id);

    const { sendPasswordResetEmail } = await import('../services/email.service.js');
    await sendPasswordResetEmail(email, user.first_name, resetToken);

    res.json({ message: 'Password reset link sent to your email.' });
  } catch (error) {
    console.error('[ProjectHive] Forgot password error:', error);
    next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, password } = req.body || {};

    if (!token || !password) {
      return res.status(400).json({ error: 'Token and new password are required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const { data: user } = await supabaseAdmin
      .from('users')
      .select('id, password_reset_expires')
      .eq('password_reset_token', token)
      .single();

    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired reset link.' });
    }
    if (new Date(user.password_reset_expires) < new Date()) {
      return res.status(400).json({ error: 'Reset link has expired. Please request a new one.' });
    }

    const salt = await bcryptjs.genSalt(12);
    const passwordHash = await bcryptjs.hash(password, salt);

    await supabaseAdmin
      .from('users')
      .update({
        password_hash: passwordHash,
        password_reset_token: null,
        password_reset_expires: null,
        refresh_tokens: [],
      })
      .eq('id', user.id);

    res.json({ message: 'Password reset successfully. Please sign in with your new password.' });
  } catch (error) {
    next(error);
  }
}
