// Central error handler. Database and unexpected errors are logged but never echoed to clients.

const DB_ERRORS = {
  23505: [409, 'This already exists.'],
  23503: [400, 'A referenced item does not exist.'],
  23514: [400, 'One of the values is not allowed.'],
  '22P02': [400, 'One of the values has an invalid format.'],
  22001: [400, 'One of the values is too long.'],
  PGRST116: [404, 'Not found'],
};

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  // Raised on purpose by our SQL functions (SQLSTATE PTxxx carries the HTTP status).
  const raised = /^PT([45]\d\d)$/.exec(err.code || '');
  if (raised) return res.status(Number(raised[1])).json({ error: err.message });

  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request body is not valid JSON.' });

  const known = DB_ERRORS[err.code];
  if (known) {
    console.warn(`[ProjectHive] ${req.method} ${req.path} -> ${known[0]}:`, err.message);
    return res.status(known[0]).json({ error: known[1] });
  }
  if (err.status >= 400 && (err.status < 500 || err.publicCode)) {
    return res.status(err.status).json({ error: err.message, ...(err.publicCode ? { code: err.publicCode } : {}) });
  }

  console.error(`[ProjectHive] ${req.method} ${req.path} failed:`, err.code || '', err.stack || err.message || err);
  return res.status(err.status >= 500 ? err.status : 500).json({ error: err.publicMessage || 'Something went wrong on our side. Please try again.' });
}
