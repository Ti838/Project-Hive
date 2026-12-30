// Per-account login throttle, so an attacker rotating IP addresses still cannot brute-force one account.

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;
const failures = new Map();

export function isThrottled(email) {
  const entry = failures.get(email);
  if (!entry) return false;
  if (Date.now() - entry.first > WINDOW_MS) {
    failures.delete(email);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

export function recordFailure(email) {
  const entry = failures.get(email);
  if (entry && Date.now() - entry.first <= WINDOW_MS) entry.count += 1;
  else failures.set(email, { count: 1, first: Date.now() });
}

export const clearFailures = (email) => failures.delete(email);

setInterval(() => {
  for (const [key, entry] of failures) if (Date.now() - entry.first > WINDOW_MS) failures.delete(key);
}, WINDOW_MS).unref();
