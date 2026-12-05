/**
 * Bot / click-fraud detection for public tracking endpoints.
 *
 * Scores every request 0-100 and attaches req.botScore / req.isBot so click
 * records can be flagged. Requests are never blocked (no false-positive revenue
 * loss) — the score is stored on the click and can be filtered out of reports.
 *
 * Signals:
 *   - missing or known-bot user agent (weighted heavily)
 *   - per-IP click velocity exceeding BOT_CLICK_VELOCITY_PER_MIN
 *
 * Configuration (env):
 *   BOT_CLICK_VELOCITY_PER_MIN  max clicks per IP per minute before scoring up   (default 30)
 *   BOT_CLICK_SCORE_THRESHOLD   score at or above which a request is "likely bot" (default 70)
 */
import { RateLimiter } from '../lib/ratelimit.js';
import { config } from '../config.js';

const BOT_RE = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python-requests|guzzle|java\/|http\.go|okhttp|axios|facebookexternalhit/i;

const clickVelocity = new RateLimiter({
  limit: config.botClickVelocityPerMin,
  windowMs: 60000,
});

/** Score a request 0-100 based on bot-likeness. Higher = more likely automated. */
export function computeBotScore(req) {
  let score = 0;
  const ua = req.get('user-agent') || '';
  if (!ua) {
    score += 45; // no UA at all is unusual for a real browser
  } else if (BOT_RE.test(ua)) {
    score += 55; // known bot/crawler/tool signature
  }

  const ip = req.ip || '';
  if (!clickVelocity.allow(ip)) {
    score += 30; // IP is sending clicks faster than a human normally would
  }

  return Math.min(score, 100);
}

/** True when the request is likely a bot / automated click source. */
export function isLikelyBot(req) {
  return computeBotScore(req) >= config.botClickScoreThreshold;
}

/** Middleware: attaches req.botScore (0-100) and req.isBot (boolean). */
export function botMiddleware(req, res, next) {
  req.botScore = computeBotScore(req);
  req.isBot = isLikelyBot(req);
  next();
}
