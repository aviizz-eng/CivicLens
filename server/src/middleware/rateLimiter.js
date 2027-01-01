import { env } from '../config/env.js';

/**
 * Lightweight in-memory fixed-window rate limiter to protect free-tier resources
 * (Express server, Supabase DB/Storage, and local Ollama inference) from bursts.
 */
export function createRateLimiter({
  windowMs = 60_000,
  max = 100,
  message = 'Too many requests. Please wait a moment and try again.',
  skipInTest = true,
} = {}) {
  const buckets = new Map();
  let nextSweep = Date.now() + windowMs;

  return function rateLimiter(req, res, next) {
    if (skipInTest && env.nodeEnv === 'test') {
      return next();
    }

    const key = req.user?.id || req.ip || 'anonymous';
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [id, entry] of buckets) if (entry.resetAt <= now) buckets.delete(id);
      nextSweep = now + windowMs;
    }
    const record = buckets.get(key);

    if (!record || now >= record.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (record.count >= max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message,
          retryAfterSeconds,
        },
      });
    }

    record.count += 1;
    return next();
  };
}
