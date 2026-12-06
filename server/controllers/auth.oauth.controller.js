// Google OAuth / Supabase PKCE login and token exchange callbacks.

import { supabase, supabaseAdmin } from '../config/supabase.js';
import { completeGoogleOAuthLogin, upsertGoogleUser } from './auth.shared.js';

export async function googleInitiate(req, res) {
  try {
    let origin = req.headers.origin;
    if (!origin && req.headers.referer) {
      try { origin = new URL(req.headers.referer).origin; } catch { /* ignore invalid referer */ }
    }
    const frontendBase = (origin || process.env.FRONTEND_URL_PROD || process.env.FRONTEND_URL || 'https://projecthive-bd.vercel.app').replace(/\/+$/, '');
    const redirectTo = `${frontendBase}/auth/callback`;

    if (!supabase) {
      console.error('[ProjectHive] Supabase public client not initialized');
      return res.status(500).json({ error: 'Authentication service not configured.' });
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        scopes: 'email profile',
        skipBrowserRedirect: true,
        queryParams: {
          access_type: 'offline',
          prompt: 'consent',
        },
      },
    });

    if (error || !data?.url) {
      console.error('[ProjectHive] Google OAuth initiate error:', error?.message || error);
      return res.status(500).json({ error: 'Failed to generate Google OAuth URL. ' + (error?.message || '') });
    }

    res.json({ url: data.url });
  } catch (error) {
    console.error('[ProjectHive] Google OAuth initiate catch error:', error?.message || error);
    res.status(500).json({ error: 'Internal server error during Google sign-in.' });
  }
}

export async function googleCallback(req, res) {
  try {
    let { email, googleId, firstName, lastName, avatar, supabaseAccessToken } = req.body || {};

    if ((!email || !googleId) && supabaseAccessToken) {
      try {
        const { data: authData } = await supabaseAdmin.auth.getUser(supabaseAccessToken);
        if (authData?.user) {
          const u = authData.user;
          email = email || u.email;
          googleId = googleId || u.id;
          const meta = u.user_metadata || {};
          const full = meta.full_name || meta.name || '';
          firstName = firstName || meta.first_name || meta.given_name || full.split(' ')[0] || 'User';
          lastName = lastName || meta.last_name || meta.family_name || full.split(' ').slice(1).join(' ') || '';
          avatar = avatar || meta.avatar_url || meta.picture || null;
        }
      } catch (adminErr) {
        console.warn('[ProjectHive] Could not verify token with supabaseAdmin:', adminErr.message);
      }
    }

    if (!email || !googleId) {
      return res.status(400).json({ error: 'Missing required user data.' });
    }

    const { user: platformUser } = await upsertGoogleUser({ email, googleId, firstName, lastName, avatar });
    return await completeGoogleOAuthLogin(res, platformUser);
  } catch (error) {
    console.error('[ProjectHive] Google OAuth callback UNHANDLED error:', error.message, error.stack);
    res.status(error.status || 500).json({ error: 'Google sign-in failed: ' + (error.message || 'Internal server error') });
  }
}

export async function googleCodeExchange(req, res) {
  try {
    const { code } = req.body || {};

    if (!code) {
      return res.status(400).json({ error: 'Missing authorization code.' });
    }

    const { data: sessionData, error: exchErr } = await supabase.auth.exchangeCodeForSession(code);

    if (exchErr || !sessionData?.session) {
      console.error('[ProjectHive] PKCE exchange error:', exchErr?.message || 'No session returned');

      try {
        const tokenRes = await fetch(`${process.env.SUPABASE_URL}/auth/v1/token?grant_type=pkce`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
          },
          body: JSON.stringify({
            auth_code: code,
            code_verifier: '',
          }),
        });

        if (!tokenRes.ok) {
          const errText = await tokenRes.text();
          console.error('[ProjectHive] PKCE REST fallback failed:', tokenRes.status, errText);
          return res.status(401).json({ error: 'Could not exchange authorization code. Please try again.' });
        }

        const tokenData = await tokenRes.json();
        if (tokenData.access_token) {
          req.body = { supabaseAccessToken: tokenData.access_token };
          return googleCallback(req, res);
        }
      } catch (restErr) {
        console.error('[ProjectHive] PKCE REST error:', restErr.message);
      }

      return res.status(401).json({ error: 'Failed to exchange code: ' + (exchErr?.message || 'Unknown error') });
    }

    const sbUser = sessionData.user || sessionData.session?.user;
    if (!sbUser) {
      return res.status(401).json({ error: 'No user data in session.' });
    }

    const email = sbUser.email?.toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Could not retrieve email from Google account.' });
    }

    const fullName = sbUser.user_metadata?.full_name || '';
    const { user: platformUser } = await upsertGoogleUser({
      email,
      googleId: sbUser.id,
      firstName: sbUser.user_metadata?.given_name || fullName.split(' ')[0] || 'User',
      lastName: sbUser.user_metadata?.family_name || fullName.split(' ').slice(1).join(' ') || '',
      avatar: sbUser.user_metadata?.avatar_url || null,
    });

    return await completeGoogleOAuthLogin(res, platformUser);
  } catch (error) {
    console.error('[ProjectHive] Google OAuth code exchange error:', error.message, error.stack);
    res.status(error.status || 500).json({ error: error.message || 'Internal server error' });
  }
}
