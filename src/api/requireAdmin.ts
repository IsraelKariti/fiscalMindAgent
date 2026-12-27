import type { RequestHandler } from 'express';
import * as users from '../db/queries/users.js';
import { auditAdminMutation } from '../audit/adminAudit.js';
import { adminLevelOf } from './adminLevel.js';
import { adminViewerMayRequest } from './adminViewerAccess.js';
import { READ_ONLY_ERROR } from './viewerAccess.js';

/**
 * Gates the admin endpoints on the REAL signed-in user (req.realUserId), so
 * they keep working — notably stop-impersonation — while impersonating.
 * Every admin route passes through here, which makes it the single hook that
 * writes mutating admin calls to the audit trail (auditAdminMutation).
 *
 * Three answers (openspec `admin-viewer-permissions`): a full admin passes; a
 * read-only admin passes when the rule of adminViewerAccess.ts allows the
 * request and is refused as "view only" otherwise; anyone else is refused as
 * "admin access required". The level is read from the database on every
 * request, so a change takes effect on the person's next request.
 */
export const requireAdmin: RequestHandler = async (req, res, next) => {
  try {
    const level = adminLevelOf(await users.getById(req.realUserId!));
    req.adminLevel = level;
    if (level === 'none') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (level === 'viewer') {
      req.adminViewOnly = true;
      if (!adminViewerMayRequest(req.method, req.path)) {
        res.status(403).json(READ_ONLY_ERROR);
        return;
      }
    }
    auditAdminMutation(req, res);
    next();
  } catch (err) {
    next(err);
  }
};
