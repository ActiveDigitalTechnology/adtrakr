import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import * as users from './users.js';

/** Seed statuses returned by seedAdmin. */
export const SEED_EXISTS = 'exists';
export const SEED_SEEDED = 'seeded';
export const SEED_NEEDED = 'needed';

/**
 * Create the first admin from CLI flags or env if the users collection is empty.
 * Returns 'exists' if users already exist, 'seeded' if an admin was created,
 * or 'needed' if no users exist and no credentials were provided (setup required).
 */
export async function seedAdmin(email, password) {
  if ((await users.count()) > 0) return SEED_EXISTS;

  const adminEmail = (email || config.adminEmail || '').trim().toLowerCase();
  const adminPassword = password || config.adminPassword;

  if (!adminEmail || !adminPassword) {
    logger.warn({ msg: 'No users exist and no admin credentials provided; one-time setup required at /setup' });
    return SEED_NEEDED;
  }

  await users.create({ email: adminEmail, name: 'Admin', role: 'admin', password: adminPassword });
  logger.info({ msg: 'seeded admin user', email: adminEmail });
  return SEED_SEEDED;
}
