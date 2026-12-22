// Lightweight in-memory rate limiter (no external dependency required).
// For multi-instance production deployments, replace with Redis-backed store.

const buckets = new Map();

export function createRateLimiter({ windowMs = 60_000, max = 120, message = 'Too many requests. Please slow down.' } = {}) {
  return (req, res, next) => {
    const key = `${req.ip || req.socket?.remoteAddress || 'unknown'}:${req.baseUrl || ''}`;
    const now = Date.now();
    let entry = buckets.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }
    entry.count += 1;

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - entry.count)));

    if (entry.count > max) {
      return res.status(429).json({ error: 'RATE_LIMITED', message });
    }
    return next();
  };
}

// Periodically prune expired buckets
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of buckets.entries()) {
    if (now > v.resetAt) buckets.delete(k);
  }
}, 5 * 60_000).unref?.();
