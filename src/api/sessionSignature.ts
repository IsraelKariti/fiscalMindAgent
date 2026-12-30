import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { logger } from '../util/logger.js';

/**
 * The one secret that signs what proves who a person is: every auth cookie
 * (auth.ts) and the push ticket of the dashboards (src/dashboards/pushTicket.ts).
 * It lives here, apart from auth.ts, so the ticket can use it without loading
 * the sign-in code. Each signed text names what it is for, so a value signed
 * for one use is never valid for another.
 */

// Production must set it explicitly: a random per-process fallback would
// silently log everyone out on each restart and break the moment a second
// replica runs. So fail startup instead.
const sessionSecret = ((): string => {
  if (env.DASHBOARD_SESSION_SECRET) return env.DASHBOARD_SESSION_SECRET;
  if (env.NODE_ENV === 'production') {
    throw new Error('DASHBOARD_SESSION_SECRET must be set in production (random string, min 16 chars).');
  }
  logger.warn('DASHBOARD_SESSION_SECRET is not set — using a random per-process secret; sessions reset on every restart');
  return crypto.randomBytes(32).toString('hex');
})();

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function sign(payload: string): string {
  return crypto.createHmac('sha256', sessionSecret).update(payload).digest('hex');
}

export function timingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** The signed value of a session cookie for a user: `<userId>.<expiresAtMs>.<hmac of "userId.expiresAtMs">`. */
export function sessionCookieValue(userId: string): string {
  const expiresAt = String(Date.now() + SESSION_TTL_MS);
  return `${userId}.${expiresAt}.${sign(`${userId}.${expiresAt}`)}`;
}

/** The user a session cookie value names, or null when it is broken, forged or too old. */
export function readSessionCookieValue(cookie: string): string | null {
  const [userId, expiresAt, signature] = cookie.split('.');
  if (!userId || !expiresAt || !signature) return null;
  if (!/^\d+$/.test(expiresAt) || Number(expiresAt) < Date.now()) return null;
  if (!timingSafeEqual(signature, sign(`${userId}.${expiresAt}`))) return null;
  return userId;
}
