/**
 * Admin-controlled brand / appearance settings.
 * Stored in the `settings` collection as key-value documents, TTL-cached in
 * memory so reads don't hit the database on every request.
 *
 * Settings take precedence in this order:
 *   1. Database setting (set via the Settings page)
 *   2. Environment variable (BRAND_NAME, BRAND_LOGO_URL, BRAND_PRIMARY_COLOR)
 *   3. Hardcoded default
 */
import { getDb } from '../db/index.js';
import { toObj } from '../db/adapter.js';
import { TtlCache } from '../lib/cache.js';

const COLLECTION = 'settings';
const col = () => getDb().collection(COLLECTION);
const cache = new TtlCache(60000); // 1 minute TTL

const DEFAULTS = {
  brandName: 'Adtrakr',
  brandLogoUrl: '',
  brandPrimaryColor: '#38bdf8',
};

export const SETTING_KEYS = ['brandName', 'brandLogoUrl', 'brandPrimaryColor'];

export async function get(key) {
  if (!SETTING_KEYS.includes(key)) return DEFAULTS[key];
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const snap = await col().doc(key).get();
  const value = snap.exists ? snap.data().value : undefined;
  const resolved = value !== undefined ? value : process.env[settingKeyToEnv(key)] || DEFAULTS[key];
  return cache.set(key, resolved);
}

export async function getAll() {
  const out = {};
  for (const key of SETTING_KEYS) out[key] = await get(key);
  return out;
}

export async function set(key, value) {
  if (!SETTING_KEYS.includes(key)) throw new Error(`Unknown setting key: ${key}`);
  await col().doc(key).set({ value, updatedAt: Date.now() });
  cache.set(key, value);
  return value;
}

function settingKeyToEnv(key) {
  const map = {
    brandName: 'BRAND_NAME',
    brandLogoUrl: 'BRAND_LOGO_URL',
    brandPrimaryColor: 'BRAND_PRIMARY_COLOR',
  };
  return map[key];
}
