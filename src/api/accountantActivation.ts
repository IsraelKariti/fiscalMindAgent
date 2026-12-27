import * as accountantStaff from '../db/queries/accountantStaff.js';
import * as users from '../db/queries/users.js';
import * as whitelist from '../db/queries/whitelist.js';
import { refuseActivation, type AccessRefusal } from './accessRules.js';
import { adminLevelOf } from './adminLevel.js';

export type ActivationResult =
  | { ok: true; entry: whitelist.WhitelistRow; invitedUserId: string | null }
  | { ok: false; refusal: AccessRefusal | 'duplicate' };

/**
 * Activates the accountant account of an address: the one behavior behind the
 * accountants screen (POST /api/admin/whitelist) and the permissions screen
 * (POST /api/admin/people), so the two can never differ (openspec
 * `admin-viewer-permissions`).
 *
 * Activation creates the account right away (an invited row — no Google
 * identity until the first sign-in claims it), so the admin can configure the
 * accountant's agents, addresses and WhatsApp numbers before they ever log in.
 * Refused for a full admin and for an address on an accountant's staff list; a
 * read-only admin can be activated.
 */
export async function activateAccountant(emailRaw: string, name: string | null, hebrewName: string | null): Promise<ActivationResult> {
  const email = emailRaw.toLowerCase();
  const [existing, staff] = await Promise.all([users.getByEmailAnyCase(email), accountantStaff.findByEmail(email)]);
  const refusal = refuseActivation({ level: adminLevelOf(existing), staff: staff !== null });
  if (refusal) return { ok: false, refusal };
  const entry = await whitelist.add(email, name, hebrewName);
  if (!entry) return { ok: false, refusal: 'duplicate' };
  const invited = await users.createInvited(email, name);
  return { ok: true, entry, invitedUserId: invited?.id ?? null };
}
