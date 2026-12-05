/**
 * Shared rate limiter backed by the database (collection `rate_limits`),
 * so counters survive across processes/instances. Falls back to an
 * in-memory fixed-window limiter when the database is unavailable.
 *
 * Entries expire automatically (TTL) and are swept periodically.
 */
import { getDb } from '../db/index.js';
import { logger } from './logger.js';
import { RateLimiter } from './ratelimit.js';

const COLLECTION = 'rate_limits';
const SWEEP_MS = 60 * 1000;

/** In-memory fallback (per-process). */
const fallback = new Map();

export class SharedRateLimiter {
  constructor({ limit = 120, windowMs = 60000 } = {}) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.col = () => getDb().collection(COLLECTION);
    this.fallback = new RateLimiter({ limit, windowMs });
    this.timer = setInterval(() => this.sweep().catch((e) => logger.warn({ msg: 'rate limit sweep failed', err: String(e) })), SWEEP_MS);
    this.timer.unref?.();
  }

  /** Returns true when the request is allowed. Async (database-backed). */
  async allow(key, now = Date.now()) {
    try {
      const doc = this.col().doc(key);
      const snap = await doc.get();
      const entry = snap.exists ? snap.data() : null;

      if (!entry || entry.reset <= now) {
        await doc.set({ count: 1, reset: now + this.windowMs });
        return true;
      }

      if (entry.count >= this.limit) return false;

      await doc.update({ count: entry.count + 1 });
      return true;
    } catch (err) {
      // Database unavailable: fall back to in-memory limiter.
      logger.warn({ msg: 'rate limit DB unavailable, using in-memory fallback', err: String(err).slice(0, 200) });
      return this.fallback.allow(key, now);
    }
  }

  async sweep() {
    try {
      const qs = await this.col().where('reset', '<', Date.now()).limit(500).get();
      if (qs.empty) return;
      const b = getDb().batch();
      qs.forEach((d) => b.delete(this.col().doc(d.id)));
      await b.commit();
    } catch {
      // DB unavailable: fallback doesn't need sweeping (it has its own timer).
    }
  }

  close() {
    clearInterval(this.timer);
  }
}
