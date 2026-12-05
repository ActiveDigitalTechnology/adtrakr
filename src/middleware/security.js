import { config } from '../config.js';
import { SharedRateLimiter } from '../lib/sharedRateLimit.js';
import crypto from 'node:crypto';

/**
 * Login attempts per IP per minute. Blunts brute-force / credential-stuffing
 * against /login without touching the fast public tracking endpoints.
 * Shared across processes/instances via the database.
 */
export const loginLimiter = new SharedRateLimiter({ limit: 10, windowMs: 60000 });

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

  // Per-request CSP nonce. Inline <script> blocks carry nonce="<value>" so only
  // server-rendered scripts execute; 'unsafe-inline' is dropped from script-src.
  const nonce = crypto.randomBytes(16).toString('base64url');
  res.locals.cspNonce = nonce;

  // style-src keeps 'unsafe-inline': EJS templates use inline style= attributes
  // (often with dynamic values) across ~30 templates. Hashing them is impractical
  // because the values are rendered per-request; moving them all to classes is a
  // larger refactor. script-src uses a nonce instead — only one inline <script>
  // block exists (views/qa/index.ejs) and it now carries the nonce.
  res.set(
    'Content-Security-Policy',
    "default-src 'self'; " +
    `script-src 'self' 'nonce-${nonce}'; ` +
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

/** Rate-limit login POST requests by client IP (shared across processes). */
export async function loginRateLimit(req, res, next) {
  const key = (config.trustProxy > 0 ? req.ip : req.socket?.remoteAddress) || 'unknown';
  if (!(await loginLimiter.allow(key))) {
    res.set('Retry-After', '60');
    return res.status(429).type('text').send('Too many login attempts. Try again in a minute.');
  }
  next();
}
