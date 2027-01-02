// Google and GitHub sign-in through Supabase Auth.
// Identity always comes from a token Supabase has verified; nothing the browser claims is trusted.

import { supabase, supabaseAdmin } from '../config/supabase.js';
import { getFrontendUrl, isAllowedOrigin } from '../config/origins.js';
import { HttpError, h } from '../utils/http.js';
import { completeOAuthLogin, upsertOAuthUser } from './auth.shared.js';

const PROVIDERS = { google: 'email profile', github: 'read:user user:email' };
let providerCache = { at: 0, value: null };

/** Which providers are actually enabled in Supabase, so the UI never offers a button that cannot work. */
async function enabledProviders() {
  if (providerCache.value && Date.now() - providerCache.at < 5 * 60_000) return providerCache.value;
  const value = { google: false, github: false };
  try {
    const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/settings`, {
      headers: {
        apikey: process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return providerCache.value || value;
    const { external = {} } = await res.json();
    for (const name of Object.keys(value)) value[name] = Boolean(external[name]);
    providerCache = { at: Date.now(), value };
  } catch (err) {
    console.warn('[OAuth] Could not read provider settings:', err.message);
  }
  return value;
}

export const listProviders = h(async (req, res) => res.json({ providers: await enabledProviders() }));

export const oauthInitiate = h(async (req, res) => {
  const provider = req.params.provider || 'google';
  if (!Object.hasOwn(PROVIDERS, provider)) throw new HttpError(404, 'Unknown sign-in provider.');
  const origin = isAllowedOrigin(req.headers.origin) ? req.headers.origin.replace(/\/+$/, '') : getFrontendUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${origin}/auth/callback`,
      scopes: PROVIDERS[provider],
      skipBrowserRedirect: true,
      ...(provider === 'google' ? { queryParams: { access_type: 'offline', prompt: 'consent' } } : {}),
    },
  });
  if (error || !data?.url) {
    console.error('[OAuth] Initiate error:', error?.message);
    throw new HttpError(400, 'This sign-in method is not available right now.');
  }
  res.json({ url: data.url });
});

async function signInVerifiedUser(req, res, sbUser) {
  const provider = sbUser.app_metadata?.provider;
  if (!Object.hasOwn(PROVIDERS, provider)) throw new HttpError(401, 'Unsupported sign-in provider.');
  const confirmed = sbUser.email_confirmed_at || sbUser.confirmed_at;
  if (!sbUser.email || !confirmed) throw new HttpError(401, 'Your provider account has no verified email address.');
  const meta = sbUser.user_metadata || {};
  const [first, ...rest] = (meta.full_name || meta.name || meta.user_name || '').trim().split(/\s+/);
  const user = await upsertOAuthUser({
    provider,
    providerId: sbUser.id,
    email: sbUser.email,
    firstName: meta.given_name || first,
    lastName: meta.family_name || rest.join(' '),
    avatar: meta.avatar_url || meta.picture || null,
  });
  return completeOAuthLogin(req, res, user);
}

/** Exchanges a Supabase access token (from the callback URL fragment) for a ProjectHive session. */
export const oauthCallback = h(async (req, res) => {
  const token = req.body?.supabaseAccessToken;
  if (typeof token !== 'string' || !token) throw new HttpError(400, 'Missing provider access token.');
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) throw new HttpError(401, 'The provider session is invalid or has expired. Please try again.');
  return signInVerifiedUser(req, res, data.user);
});

export const oauthCodeExchange = h(async (req, res) => {
  const { code } = req.body || {};
  if (typeof code !== 'string' || !code) throw new HttpError(400, 'Missing authorization code.');
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data?.user) throw new HttpError(401, 'Could not complete sign-in. Please try again.');
  return signInVerifiedUser(req, res, data.user);
});

// Names used by the original Google-only routes.
export const googleInitiate = oauthInitiate;
export const googleCallback = oauthCallback;
export const googleCodeExchange = oauthCodeExchange;
