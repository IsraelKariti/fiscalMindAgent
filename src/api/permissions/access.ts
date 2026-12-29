import type { Request } from 'express';
import * as userPermissions from '../../db/queries/userPermissions.js';
import { adminLevelOf, type AdminLevel } from '../adminLevel.js';
import { isPermissionKey } from './catalog.js';

/**
 * The admin access of the REAL signed-in person, read from the database on
 * every request that needs it (openspec `granular-permissions`): so a change of
 * a person's permissions takes effect on his next request, with no new
 * sign-in. A key the catalog does not know is ignored. The level comes from
 * the two flags of the person, never from his rows (openspec
 * `explicit-admin-mark`): a limited admin can hold no permission, and a person
 * who is not an admin holds none, whatever rows are stored.
 */
export interface AdminAccess {
  level: AdminLevel;
  permissions: ReadonlySet<string>;
}

const NO_ACCESS: AdminAccess = { level: 'none', permissions: new Set() };

export async function loadAdminAccess(userId: string | undefined): Promise<AdminAccess> {
  const stored = userId ? await userPermissions.accessOfUser(userId) : null;
  if (!stored) return NO_ACCESS;
  const level = adminLevelOf(stored);
  if (level === 'none') return NO_ACCESS;
  return { level, permissions: new Set(stored.permissions.filter(isPermissionKey)) };
}

/** The admin level of a person by his user id (none for an unknown id). */
export async function adminLevelOfUser(userId: string | undefined): Promise<AdminLevel> {
  return (await loadAdminAccess(userId)).level;
}

/** What a request without its permission gets (the SPA shows its own Hebrew text by the code). */
export const NO_PERMISSION_ERROR = { error: 'You have no permission for this action.', code: 'no_permission' } as const;

/**
 * Whether this request may use the permission. A limited admin: only when he
 * holds the key. Everyone else: yes — a full admin holds every key, and an
 * accountant or a staff viewer is not limited by this list (their own rules
 * are elsewhere). `req.adminLevel` is set by requireAuth while a "view as"
 * session is active and by the guards of the admin routes, and by nothing
 * else: so in his own workspace a limited admin is an accountant like any
 * other.
 */
export function can(req: Request, key: string): boolean {
  return req.adminLevel !== 'limited' || req.adminPermissions?.has(key) === true;
}

/** What a person without the permission sees in place of the last characters of an API key. */
export const MASKED_KEY_HINT = '••••';

/** The hint of a saved Anthropic key as this request may see it: the real one with `anthropic_keys.edit`, a mask without. */
export function keyHintFor(req: Request, hint: string | null): string | null {
  return hint === null || can(req, 'anthropic_keys.edit') ? hint : MASKED_KEY_HINT;
}
