// Small HTTP helpers shared by the route modules.

export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    if (code) this.publicCode = code;
  }
}

/** Wraps an async handler so rejections reach the central error handler. */
export const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Unwraps a Supabase result, throwing the original database error so its code is preserved. */
export function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v) => typeof v === 'string' && UUID.test(v);

/** Express param guard: malformed ids are a 404, not a database error. */
export function uuidParam(req, res, next, value) {
  return isUuid(value) ? next() : next(new HttpError(404, 'Not found'));
}

export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      const first = details[0];
      return res.status(400).json({ error: first.field ? `${first.field}: ${first.message}` : first.message, details });
    }
    req.valid = { ...req.valid, [source]: result.data };
    return next();
  };
}

export function paging(query, { max = 100, fallback = 20 } = {}) {
  const limit = Math.min(max, Math.max(1, parseInt(query.limit, 10) || fallback));
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const skip = query.skip !== undefined ? Math.max(0, parseInt(query.skip, 10) || 0) : (page - 1) * limit;
  const meta = (total) => ({
    total: total || 0,
    skip,
    limit,
    page: Math.floor(skip / limit) + 1,
    pages: Math.ceil((total || 0) / limit),
    hasMore: skip + limit < (total || 0),
  });
  return { limit, skip, to: skip + limit - 1, meta };
}

/** Removes characters that carry meaning in PostgREST filter strings. */
export function searchTerm(input) {
  if (typeof input !== 'string') return '';
  return input.replace(/[%_(),.;'"\\=<>!#|&\-[\]{}^~`:*]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
}
