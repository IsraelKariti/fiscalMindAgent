import type { RequestHandler } from 'express';
import { z } from 'zod';
import * as accountantStaff from '../db/queries/accountantStaff.js';
import * as users from '../db/queries/users.js';
import * as whitelist from '../db/queries/whitelist.js';
import { logger } from '../util/logger.js';
import { ACCESS_REFUSAL_TEXT, refuseLevelChange, refuseNewPerson, type AccessRefusal } from './accessRules.js';
import { activateAccountant } from './accountantActivation.js';
import { ADMIN_LEVELS, adminLevelOf, isRaise } from './adminLevel.js';

/**
 * The changes of a person's access from the admin permissions screen (openspec
 * `admin-viewer-permissions`, capability `user-permissions`): the admin level of
 * a person, and adding a person by email. The accountant account of a listed
 * person is activated and deactivated through the whitelist routes of
 * admin.ts, and the agent types and the staff list are changed on their own
 * screens.
 *
 * Every route here passes requireAdmin, so a read-only admin is refused every
 * change, and every change lands in the audit trail (adminAudit.ts reads
 * res.locals.auditDetail / auditSeverity / auditTarget). Light imports on
 * purpose (no agent code), so the database tests can call the handlers.
 */

function refuse(res: Parameters<RequestHandler>[1], status: number, code: AccessRefusal): void {
  res.status(status).json({ error: ACCESS_REFUSAL_TEXT[code], code });
}

const AdminAccessSchema = z.object({ level: z.enum(ADMIN_LEVELS) }).strict();

/**
 * PUT /api/admin/users/:userId/admin-access { level } — set a person's admin
 * level: none, viewer (the read-only admin) or full. Never your own, never the
 * last full admin's, and never into a combination a person cannot hold
 * (accessRules.ts). Takes effect on the person's next request.
 */
export const adminSetAdminAccess: RequestHandler = async (req, res) => {
  const userId = z.string().uuid().safeParse(req.params.userId);
  const parsed = AdminAccessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'The level must be "none", "viewer" or "full".' });
    return;
  }
  const target = userId.success ? await users.getById(userId.data) : null;
  if (!target) {
    res.status(404).json({ error: 'Person not found.' });
    return;
  }
  const from = adminLevelOf(target);
  const to = parsed.data.level;
  const [accountant, staff, fullAdminCount] = await Promise.all([
    whitelist.isWhitelisted(target.email),
    accountantStaff.findByEmail(target.email),
    users.countAdmins(),
  ]);
  const refusal = refuseLevelChange({
    actorUserId: req.realUserId!,
    targetUserId: target.id,
    target: { level: from, accountant, staff: staff !== null },
    to,
    fullAdminCount,
  });
  if (refusal) {
    refuse(res, refusal === 'own_level' ? 400 : 409, refusal);
    return;
  }
  if (from !== to) await users.setAdminLevel(target.id, to);
  res.locals.auditTarget = { type: 'user', id: target.id };
  res.locals.auditDetail = { person: target.email, from, to };
  // Giving or raising an admin level is critical and alerts the full admins; lowering one is a warning.
  res.locals.auditSeverity = isRaise(from, to) ? 'critical' : 'warning';
  logger.warn('admin access level set', { adminUserId: req.realUserId, targetUserId: target.id, targetEmail: target.email, from, to });
  res.json({ userId: target.id, level: to });
};

const AddPersonSchema = z
  .object({
    email: z.string().email().max(320),
    name: z.string().min(1).max(200).nullable().optional(),
    hebrewName: z.string().min(1).max(200).nullable().optional(),
    level: z.enum(ADMIN_LEVELS),
    accountant: z.boolean(),
  })
  .strict();

/**
 * POST /api/admin/people { email, name?, hebrewName?, level, accountant } —
 * add a person who is not listed yet, with the chosen access. The row is an
 * invited one (no Google identity): the person gets the access at his first
 * Google sign-in with this address, and only the owner of the address can make
 * that sign-in. The accountant part is the activation of the accountants
 * screen (accountantActivation.ts).
 */
export const adminAddPerson: RequestHandler = async (req, res) => {
  const parsed = AddPersonSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address and choose the access.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const { level, accountant } = parsed.data;
  const name = parsed.data.name ?? null;
  const [existing, staff, activated] = await Promise.all([
    users.getByEmailAnyCase(email),
    accountantStaff.findByEmail(email),
    whitelist.isWhitelisted(email),
  ]);
  const refusal = refuseNewPerson({ exists: existing !== null || activated, staff: staff !== null, level, accountant });
  if (refusal) {
    refuse(res, refusal === 'nothing_chosen' || refusal === 'full_admin' ? 400 : 409, refusal);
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
  if (userId && level !== 'none') await users.setAdminLevel(userId, level);
  if (userId) res.locals.auditTarget = { type: 'user', id: userId };
  res.locals.auditDetail = { person: email, from: 'none', to: level, accountant };
  res.locals.auditSeverity = 'critical';
  logger.warn('person added with access', { adminUserId: req.realUserId, email, level, accountant, userId });
  res.status(201).json({ userId, email, level, accountant });
};
