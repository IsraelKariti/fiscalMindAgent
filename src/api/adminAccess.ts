import type { RequestHandler } from 'express';
import { z } from 'zod';
import * as accountantStaff from '../db/queries/accountantStaff.js';
import * as userPermissions from '../db/queries/userPermissions.js';
import * as users from '../db/queries/users.js';
import * as whitelist from '../db/queries/whitelist.js';
import { logger } from '../util/logger.js';
import { ACCESS_REFUSAL_TEXT, refuseAccessChange, refuseNewPerson, type AccessRefusal, type ChosenAccess } from './accessRules.js';
import { activateAccountant } from './accountantActivation.js';
import { PERMISSIONS, PERMISSION_KEYS, PERMISSION_SECTIONS, PRESET_SEES_EVERYTHING, isPermissionKey } from './permissions/catalog.js';

/**
 * The changes of a person's access from the admin permissions screen (openspec
 * `granular-permissions`, capability `user-permissions`): the admin access of a
 * person (the full level, or a set of separate permissions), and adding a
 * person by email. The accountant account of a listed person is activated and
 * deactivated through the whitelist routes of admin.ts, and the agent types and
 * the staff list are changed on their own screens.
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
  'nothing_chosen',
  'full_admin',
  'unknown_permission',
  'missing_requirement',
]);

/** GET /api/admin/permissions/catalog — the list of permissions, for the person page. */
export const adminGetPermissionCatalog: RequestHandler = (_req, res) => {
  res.json({ sections: PERMISSION_SECTIONS, permissions: PERMISSIONS, preset: PRESET_SEES_EVERYTHING });
};

const ChosenAccessShape = {
  fullAdmin: z.boolean(),
  permissions: z.array(z.string().max(80)).max(500),
};
const AccessSchema = z.object(ChosenAccessShape).strict();

/** The chosen rows in the order of the catalog, each once; a full admin stores none. */
function storedRows(to: ChosenAccess): string[] {
  if (to.fullAdmin) return [];
  const chosen = new Set(to.permissions);
  return PERMISSION_KEYS.filter((key) => chosen.has(key));
}

/**
 * PUT /api/admin/users/:userId/permissions { fullAdmin, permissions } — save
 * the whole admin access of a person: the full level, or exactly these
 * permissions (none = no admin access). Never your own, never lowering the
 * last full admin, never a set that misses a permission one of its rows needs,
 * and never into a combination a person cannot hold (accessRules.ts). Takes
 * effect on the person's next request.
 */
export const adminSetPermissions: RequestHandler = async (req, res) => {
  const userId = z.string().uuid().safeParse(req.params.userId);
  const parsed = AccessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Send "fullAdmin" and the list of permissions.' });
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
  const removed = [...held].filter((key) => !rows.includes(key));
  const fullGiven = to.fullAdmin && !target.is_admin;
  const fullTaken = !to.fullAdmin && target.is_admin;
  if (added.length > 0 || removed.length > 0 || fullGiven || fullTaken) {
    await userPermissions.replaceAccess(target.id, { fullAdmin: to.fullAdmin, permissions: rows, grantedBy: req.realUserId ?? null });
  }
  res.locals.auditTarget = { type: 'user', id: target.id };
  res.locals.auditDetail = { person: target.email, added, removed, fullAdminBefore: target.is_admin, fullAdminAfter: to.fullAdmin };
  // Giving a permission or the full level is critical and alerts the full admins; only taking away is a warning.
  res.locals.auditSeverity = added.length > 0 || fullGiven ? 'critical' : 'warning';
  logger.warn('admin permissions set', {
    adminUserId: req.realUserId,
    targetUserId: target.id,
    targetEmail: target.email,
    added,
    removed,
    fullAdmin: to.fullAdmin,
  });
  res.json({ userId: target.id, fullAdmin: to.fullAdmin, permissions: rows });
};

const AddPersonSchema = z
  .object({
    email: z.string().email().max(320),
    name: z.string().min(1).max(200).nullable().optional(),
    hebrewName: z.string().min(1).max(200).nullable().optional(),
    ...ChosenAccessShape,
    accountant: z.boolean(),
  })
  .strict();

/**
 * POST /api/admin/people { email, name?, hebrewName?, fullAdmin, permissions,
 * accountant } — add a person who is not listed yet, with the chosen access.
 * The row is an invited one (no Google identity): the person gets the access
 * at his first Google sign-in with this address, and only the owner of the
 * address can make that sign-in. The accountant part is the activation of the
 * accountants screen (accountantActivation.ts).
 */
export const adminAddPerson: RequestHandler = async (req, res) => {
  const parsed = AddPersonSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address and choose the access.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const { accountant } = parsed.data;
  const to: ChosenAccess = { fullAdmin: parsed.data.fullAdmin, permissions: parsed.data.permissions };
  const name = parsed.data.name ?? null;
  const [existing, staff, activated] = await Promise.all([
    users.getByEmailAnyCase(email),
    accountantStaff.findByEmail(email),
    whitelist.isWhitelisted(email),
  ]);
  const refusal = refuseNewPerson({ exists: existing !== null || activated, staff: staff !== null, to, accountant });
  if (refusal) {
    refuse(res, BAD_INPUT.has(refusal) ? 400 : 409, refusal);
    return;
  }
  let userId: string | null = null;
  if (accountant) {
    const activation = await activateAccountant(email, name, parsed.data.hebrewName ?? null);
    if (!activation.ok) {
      refuse(res, 409, activation.refusal === 'duplicate' ? 'already_listed' : activation.refusal);
      return;
    }
    userId = activation.invitedUserId;
  } else {
    userId = (await users.createInvited(email, name))?.id ?? null;
  }
  // Lost a race with a sign-in or another add: the row exists now, so take it.
  userId ??= (await users.getByEmailAnyCase(email))?.id ?? null;
  const rows = storedRows(to);
  if (userId && (to.fullAdmin || rows.length > 0)) {
    await userPermissions.replaceAccess(userId, { fullAdmin: to.fullAdmin, permissions: rows, grantedBy: req.realUserId ?? null });
  }
  if (userId) res.locals.auditTarget = { type: 'user', id: userId };
  res.locals.auditDetail = { person: email, added: rows, removed: [], fullAdminBefore: false, fullAdminAfter: to.fullAdmin, accountant };
  res.locals.auditSeverity = 'critical';
  logger.warn('person added with access', { adminUserId: req.realUserId, email, fullAdmin: to.fullAdmin, permissions: rows, accountant, userId });
  res.status(201).json({ userId, email, fullAdmin: to.fullAdmin, permissions: rows, accountant });
};
