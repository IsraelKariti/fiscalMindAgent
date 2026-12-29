import type { Request, RequestHandler, Response } from 'express';
import { auditAdminMutation } from '../audit/adminAudit.js';
import { loadAdminAccess, NO_PERMISSION_ERROR } from './permissions/access.js';

/**
 * The guards of the admin endpoints (openspec `granular-permissions`). Every
 * `/admin` route starts with one of them (tests/adminRoutesGuarded.test.ts),
 * which also makes them the single hook that writes mutating admin calls to
 * the audit trail (auditAdminMutation).
 *
 * They go by the REAL signed-in user (req.realUserId), so the admin routes
 * keep working while he views as an accountant. The access is read from the
 * database on every request, so a change takes effect on the person's next
 * request.
 *
 * - requirePermission(...keys): a full admin passes; a limited admin passes
 *   when he holds ANY ONE of the keys (a read that several screens share names
 *   each of them); everyone else is refused.
 * - requireAnyAdmin: a full admin or a limited admin, whatever he holds, also
 *   a limited admin with no permission yet (openspec `explicit-admin-mark`).
 *   So a route behind it shows nothing that needs a permission.
 * - requireFullAdmin: a full admin only (changing a person's access).
 */
async function admit(req: Request, res: Response): Promise<'full' | 'limited' | null> {
  const access = await loadAdminAccess(req.realUserId);
  req.adminLevel = access.level;
  req.adminPermissions = access.permissions;
  if (access.level === 'none') {
    res.status(403).json({ error: 'Admin access required.' });
    return null;
  }
  return access.level;
}

export function requirePermission(...keys: string[]): RequestHandler {
  return async (req, res, next) => {
    try {
      const level = await admit(req, res);
      if (!level) return;
      if (level === 'limited') {
        const held = keys.find((key) => req.adminPermissions!.has(key));
        if (!held) {
          res.status(403).json(NO_PERMISSION_ERROR);
          return;
        }
        req.passedBy = held;
      }
      auditAdminMutation(req, res);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export const requireAnyAdmin: RequestHandler = async (req, res, next) => {
  try {
    if (!(await admit(req, res))) return;
    auditAdminMutation(req, res);
    next();
  } catch (err) {
    next(err);
  }
};

export const requireFullAdmin: RequestHandler = async (req, res, next) => {
  try {
    const level = await admit(req, res);
    if (!level) return;
    if (level !== 'full') {
      res.status(403).json(NO_PERMISSION_ERROR);
      return;
    }
    auditAdminMutation(req, res);
    next();
  } catch (err) {
    next(err);
  }
};

/**
 * After a guard, on a route that streams a client's file: a limited admin who
 * passed by a reading permission of a workspace (`see.*`) and not by an admin
 * screen opens a file only with `see.files`, from every place that shows one.
 */
export const filesRowWhenBySee: RequestHandler = (req, res, next) => {
  if (req.passedBy?.startsWith('see.') && !req.adminPermissions?.has('see.files')) {
    res.status(403).json(NO_PERMISSION_ERROR);
    return;
  }
  next();
};

/**
 * After a guard, on a list over every client: a limited admin who passed by a
 * reading permission of a workspace reads one client at a time, as the
 * workspace asks for it (`?clientId=`). The list over all clients is a screen.
 */
export const oneClientWhenBySee: RequestHandler = (req, res, next) => {
  if (req.passedBy?.startsWith('see.') && typeof req.query['clientId'] !== 'string') {
    res.status(403).json(NO_PERMISSION_ERROR);
    return;
  }
  next();
};
