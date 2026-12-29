import type { RequestHandler } from 'express';
import { z } from 'zod';
import * as accountantStaff from '../db/queries/accountantStaff.js';
import * as userPermissions from '../db/queries/userPermissions.js';
import * as users from '../db/queries/users.js';
import * as whitelist from '../db/queries/whitelist.js';
import { logger } from '../util/logger.js';
import { ACCESS_REFUSAL_TEXT, accessChangeAlerts, refuseAccessChange, refuseNewPerson, type AccessRefusal, type ChosenAccess } from './accessRules.js';
import { PERMISSIONS, PERMISSION_KEYS, PERMISSION_SECTIONS, PRESET_SEES_EVERYTHING, isPermissionKey } from './permissions/catalog.js';

/**
 * The changes of a person's access from the admin permissions screen (openspec
 * `granular-permissions` and `explicit-admin-mark`, capability
 * `user-permissions`): the admin access of a person (not an admin, an admin
 * with a set of separate permissions that can be empty, or the full level),
 * and making an admin of an email address. The accountant account of a person
 * is activated and deactivated through the whitelist routes of admin.ts, and
 * the agent types and the staff list are changed on their own screens.
 *
 * The two routes that change access pass requireFullAdmin: only a full admin
 * changes a person's access, whatever permissions another person holds. Every
 * change lands in the audit trail (adminAudit.ts reads res.locals.auditDetail /
 * auditSeverity / auditTarget). Light imports on purpose (no agent code), so
 * the database tests can call the handlers.
 */

function refuse(res: Parameters<RequestHandler>[1], status: number, code: AccessRefusal): void {
  res.status(status).json({ error: ACCESS_REFUSAL_TEXT[code], code });
}

/** Bad input (the caller sent it wrong) is 400; a conflict with the stored state is 409. */
const BAD_INPUT: ReadonlySet<AccessRefusal> = new Set<AccessRefusal>([
  'own_level',
  'full_admin',
  'unknown_permission',
  'missing_requirement',
  'not_admin',
]);

/** GET /api/admin/permissions/catalog — the list of permissions, for the person page. */
export const adminGetPermissionCatalog: RequestHandler = (_req, res) => {
  res.json({ sections: PERMISSION_SECTIONS, permissions: PERMISSIONS, preset: PRESET_SEES_EVERYTHING });
};

const ChosenAccessShape = {
  fullAdmin: z.boolean(),
  permissions: z.array(z.string().max(80)).max(500),
};
const AccessSchema = z.object({ admin: z.boolean(), ...ChosenAccessShape }).strict();

/** The chosen rows in the order of the catalog, each once; a full admin and a person who is not an admin store none. */
function storedRows(to: ChosenAccess): string[] {
  if (!to.admin || to.fullAdmin) return [];
  const chosen = new Set(to.permissions);
  return PERMISSION_KEYS.filter((key) => chosen.has(key));
}

/**
 * PUT /api/admin/users/:userId/permissions { admin, fullAdmin, permissions } —
 * save the whole admin access of a person: not an admin (`admin: false`, then
 * no full level and no permission), an admin with exactly these permissions
 * (none is allowed: he is an admin who sees nothing yet), or the full level.
 * Never your own, never lowering the last full admin, never a set that misses
 * a permission one of its rows needs, never a permission for a person who is
 * not an admin, and never into a combination a person cannot hold
 * (accessRules.ts). Takes effect on the person's next request.
 */
export const adminSetPermissions: RequestHandler = async (req, res) => {
  const userId = z.string().uuid().safeParse(req.params.userId);
  const parsed = AccessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Send "admin", "fullAdmin" and the list of permissions.' });
    return;
  }
  const target = userId.success ? await users.getById(userId.data) : null;
  if (!target) {
    res.status(404).json({ error: 'Person not found.' });
    return;
  }
  const to: ChosenAccess = parsed.data;
  const [before, accountant, staff, fullAdminCount] = await Promise.all([
    userPermissions.accessOfUser(target.id),
    whitelist.isWhitelisted(target.email),
    accountantStaff.findByEmail(target.email),
    users.countAdmins(),
  ]);
  const refusal = refuseAccessChange({
    actorUserId: req.realUserId!,
    targetUserId: target.id,
    target: { fullAdmin: target.is_admin, accountant, staff: staff !== null },
    to,
    fullAdminCount,
  });
  if (refusal) {
    refuse(res, BAD_INPUT.has(refusal) ? 400 : 409, refusal);
    return;
  }
  const held = new Set((before?.permissions ?? []).filter(isPermissionKey));
  const rows = storedRows(to);
  const added = rows.filter((key) => !held.has(key));
  // In the order of the catalog, as `added` is: the audit entry of the same change always reads the same.
  const removed = PERMISSION_KEYS.filter((key) => held.has(key) && !rows.includes(key));
  const fullGiven = to.fullAdmin && !target.is_admin;
  const fullTaken = !to.fullAdmin && target.is_admin;
  const adminBefore = target.is_admin || target.is_limited_admin;
  if (added.length > 0 || removed.length > 0 || fullGiven || fullTaken || adminBefore !== to.admin) {
    await userPermissions.replaceAccess(target.id, { admin: to.admin, fullAdmin: to.fullAdmin, permissions: rows, grantedBy: req.realUserId ?? null });
  }
  res.locals.auditTarget = { type: 'user', id: target.id };
  res.locals.auditDetail = {
    person: target.email,
    added,
    removed,
    adminBefore,
    adminAfter: to.admin,
    fullAdminBefore: target.is_admin,
    fullAdminAfter: to.fullAdmin,
  };
  // The full level and "sees everything" are critical and alert the full admins; any other change is a warning (accessChangeAlerts).
  res.locals.auditSeverity = accessChangeAlerts({ fullGiven, before: held, after: to.fullAdmin ? [] : rows }) ? 'critical' : 'warning';
  logger.warn('admin permissions set', {
    adminUserId: req.realUserId,
    targetUserId: target.id,
    targetEmail: target.email,
    added,
    removed,
    admin: to.admin,
    fullAdmin: to.fullAdmin,
  });
  res.json({ userId: target.id, admin: to.admin, fullAdmin: to.fullAdmin, permissions: rows });
};

const AddPersonSchema = z
  .object({
    email: z.string().email().max(320),
    name: z.string().min(1).max(200).nullable().optional(),
    ...ChosenAccessShape,
  })
  .strict();

/**
 * POST /api/admin/people { email, name?, fullAdmin, permissions } — make an
 * admin of an address, with the chosen access, which may be no permission (the
 * rows are then chosen on his page). The address may be new or belong to a
 * person who already has an account, also an activated accountant: his
 * accountant account stays as it is. A new address gets an invited row (no
 * Google identity): the person gets the access at his first Google sign-in
 * with this address, and only the owner of the address can make that sign-in.
 * Refused: a person who is already an admin, a staff address, and the full
 * level for an activated accountant. Adding never creates an accountant
 * account: that is the activation, a step of its own on the accountants
 * screen. 201 for a new row, 200 for a person who was already known.
 */
export const adminAddPerson: RequestHandler = async (req, res) => {
  const parsed = AddPersonSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address and choose the access.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const to: ChosenAccess = { admin: true, fullAdmin: parsed.data.fullAdmin, permissions: parsed.data.permissions };
  const name = parsed.data.name ?? null;
  const [existing, staff, activated] = await Promise.all([
    users.getByEmailAnyCase(email),
    accountantStaff.findByEmail(email),
    whitelist.isWhitelisted(email),
  ]);
  const refusal = refuseNewPerson({
    admin: existing !== null && (existing.is_admin || existing.is_limited_admin),
    staff: staff !== null,
    accountant: activated,
    to,
  });
  if (refusal) {
    refuse(res, BAD_INPUT.has(refusal) ? 400 : 409, refusal);
    return;
  }
  // A person who is already known keeps his row (and his name); a new address gets an invited one.
  let userId: string | null = existing?.id ?? (await users.createInvited(email, name))?.id ?? null;
  // Lost a race with a sign-in or another add: the row exists now, so take it.
  userId ??= (await users.getByEmailAnyCase(email))?.id ?? null;
  if (!userId) {
    res.status(500).json({ error: 'The person could not be added. Try again.' });
    return;
  }
  const rows = storedRows(to);
  await userPermissions.replaceAccess(userId, { admin: true, fullAdmin: to.fullAdmin, permissions: rows, grantedBy: req.realUserId ?? null });
  res.locals.auditTarget = { type: 'user', id: userId };
  res.locals.auditDetail = {
    person: email,
    added: rows,
    removed: [],
    adminBefore: false,
    adminAfter: true,
    fullAdminBefore: false,
    fullAdminAfter: to.fullAdmin,
  };
  // As a save: the full level and "sees everything" are critical and alert the full admins; a person added with less is not.
  res.locals.auditSeverity = accessChangeAlerts({ fullGiven: to.fullAdmin, before: [], after: rows }) ? 'critical' : 'warning';
  logger.warn('person added', { adminUserId: req.realUserId, email, fullAdmin: to.fullAdmin, permissions: rows, userId });
  res.status(existing ? 200 : 201).json({ userId, email, admin: true, fullAdmin: to.fullAdmin, permissions: rows });
};
