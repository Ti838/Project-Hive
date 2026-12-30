// Client IP and geography. Only headers set by our own edge are trusted: Render sits behind Cloudflare,
// which overwrites cf-connecting-ip. x-real-ip / x-client-ip / raw x-forwarded-for can be forged by
// the caller; req.ip already honours the configured number of trusted proxy hops.

export function getClientIp(req) {
  const ip = req.headers?.['cf-connecting-ip'] || req.ip || req.socket?.remoteAddress || '127.0.0.1';
  if (ip === '::1') return '127.0.0.1';
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

export function getClientGeo(req) {
  return { country: req.headers?.['cf-ipcountry'] || null, city: req.headers?.['cf-ipcity'] || null };
}
