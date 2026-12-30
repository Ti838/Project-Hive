// Single source of truth for which browser origins may call the API, open sockets or receive OAuth redirects.

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function clean(url) {
  return (url || '').trim().replace(/\/+$/, '');
}

export function getAllowedOrigins() {
  return [process.env.CLIENT_URL, process.env.FRONTEND_URL, process.env.FRONTEND_URL_PROD].map(clean).filter(Boolean);
}

/**
 * Preview deployments are opt-in through CORS_PREVIEW_PATTERN (a full-match regular expression).
 * A blanket *.vercel.app rule would let anyone's Vercel site make credentialed requests.
 */
export function isAllowedOrigin(origin) {
  const o = clean(origin);
  if (!o) return false;
  if (getAllowedOrigins().includes(o)) return true;
  if (process.env.NODE_ENV !== 'production' && LOCAL_ORIGIN.test(o)) return true;
  if (process.env.CORS_PREVIEW_PATTERN) {
    try {
      return new RegExp(`^(?:${process.env.CORS_PREVIEW_PATTERN})$`).test(o);
    } catch {
      console.warn('[CORS] CORS_PREVIEW_PATTERN is not a valid regular expression; ignoring it.');
    }
  }
  return false;
}

export function getFrontendUrl() {
  const { NODE_ENV, FRONTEND_URL, FRONTEND_URL_PROD } = process.env;
  const production = NODE_ENV === 'production';
  return clean(production ? (FRONTEND_URL_PROD || FRONTEND_URL) : FRONTEND_URL)
    || (production ? 'https://projecthive-bd.vercel.app' : 'http://localhost:3000');
}
