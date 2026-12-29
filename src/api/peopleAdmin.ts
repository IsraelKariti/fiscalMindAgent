import type { RequestHandler } from 'express';
import { z } from 'zod';
import * as accountantStaff from '../db/queries/accountantStaff.js';
import * as agentInstances from '../db/queries/agentInstances.js';
import * as userPermissions from '../db/queries/userPermissions.js';
import * as users from '../db/queries/users.js';
import { listAgentTypes } from '../agents/registry.js';
import { ADMIN_KINDS, buildPeople, filterPeople } from './peopleList.js';

/**
 * The list of the admin permissions screen (openspec `granular-permissions`
 * and `explicit-admin-mark`, capability `user-permissions`): the admins, and
 * which access each holds. The changes of a person's access are in
 * adminAccess.ts; this file reads the agent registry, so it stays apart from
 * them.
 */

const PeopleQuerySchema = z.object({
  q: z.string().max(200).optional(),
  kind: z.enum(ADMIN_KINDS).optional(),
  userId: z.string().uuid().optional(),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/** GET /api/admin/people?q=&kind=&offset=&limit=&userId= — one entry per admin (full or limited), with every kind of access he holds. `userId` asks for one person, an admin or not (his page). */
export const adminListPeople: RequestHandler = async (req, res) => {
  const parsed = PeopleQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid filters.' });
    return;
  }
  const [userRows, staffRows, instanceRows, permissionsByUser] = await Promise.all([
    users.listAll(),
    accountantStaff.listAllWithNames(),
    agentInstances.listAllWithClientCounts(),
    userPermissions.listAllByUser(),
  ]);
  const known = new Set(listAgentTypes().map((d) => d.id));
  const everyone = buildPeople(userRows, staffRows, instanceRows, known, permissionsByUser);
  const matching = parsed.data.userId
    ? everyone.filter((p) => p.userId === parsed.data.userId)
    : filterPeople(everyone, { ...parsed.data, adminsOnly: true });
  res.json({
    people: matching.slice(parsed.data.offset, parsed.data.offset + parsed.data.limit),
    total: matching.length,
  });
};
