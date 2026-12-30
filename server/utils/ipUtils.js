// ─── ProjectHive IP Telemetry & Reverse Proxy Utilities ────────────────────────

import { getClientIp } from './ipResolver.js';

/**
 * Strips IPv4-mapped IPv6 prefixes and ports if present.
 * e.g., '::ffff:127.0.0.1' -> '127.0.0.1', '192.168.1.1:5432' -> '192.168.1.1'
 */
function normalizeIp(rawIp) {
  if (!rawIp || typeof rawIp !== 'string') return '';
  let ip = rawIp.trim();

  // Strip IPv4-mapped IPv6 prefix
  if (ip.startsWith('::ffff:')) {
    ip = ip.replace(/^::ffff:/, '');
  }

  // If format is IPv4 with port (e.g., 1.2.3.4:5678)
  if (/^(\d{1,3}\.){3}\d{1,3}:\d+$/.test(ip)) {
    ip = ip.split(':')[0];
  }

  return ip;
}

/**
 * Determines whether a given IP address belongs to a private, loopback, or internal subnet.
 * Checks RFC 1918, RFC 6598 (CGNAT), RFC 3927 (link-local), and IPv6 loopback / ULA.
 *
 * @param {string} rawIp
 * @returns {boolean}
 */
export function isPrivateIp(rawIp) {
  const ip = normalizeIp(rawIp);
  if (!ip) return false;

  // Loopback
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;

  // IPv4 checks
  const ipv4Match = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octet1 = parseInt(ipv4Match[1], 10);
    const octet2 = parseInt(ipv4Match[2], 10);

    // 10.0.0.0/8
    if (octet1 === 10) return true;

    // 172.16.0.0/12 (172.16.x.x to 172.31.x.x)
    if (octet1 === 172 && octet2 >= 16 && octet2 <= 31) return true;

    // 192.168.0.0/16
    if (octet1 === 192 && octet2 === 168) return true;

    // 100.64.0.0/10 (CGNAT: 100.64.0.0 - 100.127.255.255)
    if (octet1 === 100 && octet2 >= 64 && octet2 <= 127) return true;

    // 169.254.0.0/16 (Link-local)
    if (octet1 === 169 && octet2 === 254) return true;

    // 127.0.0.0/8 (All loopback)
    if (octet1 === 127) return true;

    // 0.0.0.0/8
    if (octet1 === 0) return true;

    return false;
  }

  // IPv6 checks
  const lower = ip.toLowerCase();
  // Unique local addresses (fc00::/7 -> fc.. or fd..)
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
  // Link-local unicast (fe80::/10)
  if (lower.startsWith('fe80') || lower.startsWith('fe90') || lower.startsWith('fea0') || lower.startsWith('feb0')) return true;

  return false;
}

/** Client IP as seen by our trusted edge. See utils/ipResolver.js for the trust rules. */
export function getRealClientIp(req) {
  return req ? normalizeIp(getClientIp(req)) || '127.0.0.1' : '127.0.0.1';
}
