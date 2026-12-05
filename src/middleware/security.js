import { config } from '../config.js';
import { RateLimiter } from '../lib/ratelimit.js';

/**
 * Login attempts per IP per minute. Blunts brute-force / credential-stuffing
 * against /login without touching the fast public tracking endpoints.
 */
export const loginLimiter = new RateLimiter({ limit: 10, windowMs: 60000 });

/** Applies a baseline set of security headers to every response. */
export function securityHeaders(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('X-XSS-Protection', '1; mode=block');
  res.set('Referrer-Policy', 'no-referrer');
  res.set(
    'Permissions-Policy',
    'geolocation=(), microphone=(), camera=()',
  );
  res.set(
    'Content-Security-Policy',
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline'; " +
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data:; " +
    "connect-src 'self'; " +
    "frame-src 'none'; " +
    "frame-ancestors 'none'; " +
    "base-uri 'self'; " +
    "form-action 'self'",
  );
  // HSTS only when the session cookie is marked secure (HTTPS in use).
  if (config.isProd || req.secure || config.cookieSecure) {
    res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

/** Rate-limit login POST requests by client IP. */
export function loginRateLimit(req, res, next) {
  const key = (config.trustProxy > 0 ? req.ip : req.socket?.remoteAddress) || 'unknown';
  if (!loginLimiter.allow(key)) {
    res.set('Retry-After', '60');
    return res.status(429).type('text').send('Too many login attempts. Try again in a minute.');
  }
  next();
}
