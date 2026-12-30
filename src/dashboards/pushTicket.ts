import { sign, timingSafeEqual } from '../api/sessionSignature.js';

/**
 * The push ticket of the dashboards (openspec `admin-dashboards`, "A dashboard
 * is pushed through a dedicated API with a short ticket"; design decision 4).
 *
 * A dashboard file is sent by a command on the admin's machine, which has no
 * sign-in cookie. The ticket carries his identity from his signed-in browser
 * to that command: the server gives it to the signed-in person, and the
 * command sends it back with the file.
 *
 * A ticket is `dp1.<userId>.<expiresAtMs>.<signature>`. The signature is made
 * with the session secret over a text that starts with a word of its own, so a
 * ticket is never a valid session cookie and a session cookie is never a valid
 * ticket. Nothing is stored for a ticket, and it holds no permission: the
 * guard of the push routes loads the person's permissions on every request.
 */

export const PUSH_TICKET_TTL_MS = 10 * 60 * 1000;

const PREFIX = 'dp1';
const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function signatureOf(userId: string, expiresAt: string): string {
  return sign(`dashboard-push|${userId}|${expiresAt}`);
}

/** A ticket for this person, good for 10 minutes from `now`. */
export function makePushTicket(userId: string, now: number = Date.now()): { ticket: string; expiresAt: number } {
  const expiresAt = now + PUSH_TICKET_TTL_MS;
  return { ticket: `${PREFIX}.${userId}.${expiresAt}.${signatureOf(userId, String(expiresAt))}`, expiresAt };
}

/** The person a ticket belongs to, or null when it is missing, broken, forged or too old. */
export function readPushTicket(ticket: string | null | undefined, now: number = Date.now()): string | null {
  if (typeof ticket !== 'string') return null;
  const parts = ticket.split('.');
  if (parts.length !== 4) return null;
  const [prefix, userId, expiresAt, signature] = parts as [string, string, string, string];
  if (prefix !== PREFIX || !USER_ID.test(userId) || !/^\d{1,16}$/.test(expiresAt)) return null;
  if (!timingSafeEqual(signature, signatureOf(userId, expiresAt))) return null;
  // A ticket that claims more than its 10 minutes was not made by makePushTicket.
  const expires = Number(expiresAt);
  if (expires < now || expires > now + PUSH_TICKET_TTL_MS) return null;
  return userId;
}

/** The ticket of a request: the value of `Authorization: Bearer <ticket>`. */
export function ticketOfHeader(header: string | undefined): string | null {
  const found = /^Bearer\s+(\S+)$/i.exec(header?.trim() ?? '');
  return found ? found[1]! : null;
}
