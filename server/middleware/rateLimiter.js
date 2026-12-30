// Tiered rate limits. Signed-in requests are counted per account so students behind one campus
// NAT do not exhaust each other's quota; anonymous requests are counted per client IP.

import rateLimit, * as erl from 'express-rate-limit';
const { ipKeyGenerator } = erl;
import { getClientIp } from '../utils/ipResolver.js';
import { verifyAccessToken } from '../utils/jwt.utils.js';
import { readToken } from './auth.js';

const ipKey = (req) => `ip:${typeof ipKeyGenerator === 'function' ? ipKeyGenerator(getClientIp(req)) : getClientIp(req)}`;

function accountOrIpKey(req) {
  const token = readToken(req);
  if (token) {
    try {
      return `user:${verifyAccessToken(token).id}`;
    } catch { /* invalid tokens are limited by IP */ }
  }
  return ipKey(req);
}

function limiter({ windowMs, max, key, message, ...rest }) {
  return rateLimit({
    windowMs,
    max,
    keyGenerator: key,
    standardHeaders: true,
    legacyHeaders: false,
    validate: false,
    handler: (req, res) => {
      const retryAfterSeconds = Math.max(1, Math.ceil(((req.rateLimit?.resetTime?.getTime() || Date.now() + windowMs) - Date.now()) / 1000));
      res.setHeader('Retry-After', retryAfterSeconds);
      res.status(429).json({ error: message, code: 'RATE_LIMIT_EXCEEDED', retryAfterSeconds });
    },
    ...rest,
  });
}

const QUARTER_HOUR = 15 * 60 * 1000;

export const globalLimiter = limiter({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || String(QUARTER_HOUR), 10),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '1500', 10),
  key: accountOrIpKey,
  message: 'Too many requests. Please try again shortly.',
});

// Failed attempts only, per IP. login also throttles per account: see services/loginThrottle.js.
export const authLimiter = limiter({
  windowMs: QUARTER_HOUR,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '20', 10),
  key: ipKey,
  skipSuccessfulRequests: true,
  message: 'Too many failed attempts. Please try again in 15 minutes.',
});

// These endpoints send email and always answer 200, so successful calls must count too.
export const emailLimiter = limiter({
  windowMs: QUARTER_HOUR,
  max: parseInt(process.env.EMAIL_RATE_LIMIT_MAX || '8', 10),
  key: ipKey,
  message: 'Too many email requests. Please try again in 15 minutes.',
});

export const aiLimiter = limiter({ windowMs: 60 * 1000, max: 30, key: accountOrIpKey, message: 'You are sending AI requests too quickly. Please wait a moment.' });
export const uploadLimiter = limiter({ windowMs: QUARTER_HOUR, max: 40, key: accountOrIpKey, message: 'Upload limit reached. Please wait a few minutes.' });
