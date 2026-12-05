/**
 * Request ID + slow-request logging middleware.
 *
 * Every incoming request gets a unique `req.requestId` (ULID) echoed back as
 * `X-Request-ID` so client and server can correlate logs across services.
 * Requests slower than `SLOW_REQUEST_MS` (default 1000ms) are logged as
 * structured warnings so slow endpoints are easy to spot in production.
 */
import { ulid } from '../lib/ids.js';
import { logger } from '../lib/logger.js';
import { config } from '../config.js';

const SLOW_REQUEST_MS = Number(envOrDefault(process.env.SLOW_REQUEST_MS, '1000'));

function envOrDefault(v, def) {
  return v === undefined || v === '' ? def : v;
}

/** Middleware: assign request ID, log start, log slow requests on finish. */
export function requestIdMiddleware(req, res, next) {
  req.requestId = ulid();
  res.set('X-Request-ID', req.requestId);
  const startAt = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - startAt;
    const base = {
      msg: 'request',
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: duration,
      ip: req.ip || '',
    };

    if (duration >= SLOW_REQUEST_MS) {
      logger.warn({ ...base, level: 'warn', warning: 'slow_request', thresholdMs: SLOW_REQUEST_MS });
    } else if (config.isProd) {
      logger.info(base);
    }
  });

  next();
}
