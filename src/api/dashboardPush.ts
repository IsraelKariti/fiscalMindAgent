import express, { Router, type ErrorRequestHandler, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { auditAdminMutation } from '../audit/adminAudit.js';
import * as dashboards from '../db/queries/dashboards.js';
import type { DashboardCardRow, DashboardFile } from '../db/queries/dashboards.js';
import * as users from '../db/queries/users.js';
import { readPushTicket, ticketOfHeader } from '../dashboards/pushTicket.js';
import { mayChangeDashboard } from '../dashboards/mayChangeDashboard.js';
import { readDashboardHead } from '../dashboards/readHead.js';
import { env } from '../config/env.js';
import { logger } from '../util/logger.js';
import { dashboardScreenPath, NOT_CREATOR_ERROR } from './dashboardsAdmin.js';
import { loadAdminAccess, NO_PERMISSION_ERROR } from './permissions/access.js';

/**
 * The push routes of the dashboards (openspec `admin-dashboards`, "A dashboard
 * is pushed through a dedicated API with a short ticket"): the one part of the
 * API a command on an admin's machine calls, with no browser and no cookie.
 * Mounted at /api/dashboard-push BEFORE requireAuth (router.ts).
 *
 * Every route starts with `requirePushTicket('<key>')`
 * (tests/dashboardPushGuarded.test.ts fails for one that does not). The ticket
 * only says who the person is. What he may do is read from the database on
 * every request, as the guards of the admin routes do, so a permission that
 * was taken away stops the next push.
 *
 * The one key is `dashboards.create`. With it a person pushes a new dashboard,
 * fetches the stored file of every dashboard (he sees every dashboard anyway),
 * and replaces the file of a dashboard HE created. The replace asks
 * mayChangeDashboard: only a full admin replaces the dashboard of another
 * person (openspec `dashboards-own-only`).
 */

export const MAX_DASHBOARD_BYTES = 2 * 1024 * 1024;

/** The refusals of the push routes. The skill names the same codes (tests/dashboardsSkill.test.ts). */
export const PUSH_REFUSALS = {
  bad_ticket: { status: 401, error: 'The push ticket is missing, not valid or too old. Ask for a new one.' },
  not_html: { status: 400, error: 'Send the file as the body of the request, with Content-Type: text/html.' },
  no_title: { status: 400, error: 'The file needs a <title> of 1 to 120 characters: it is the name of the dashboard.' },
  too_large: { status: 413, error: 'The file is larger than 2 MB.' },
  not_found: { status: 404, error: 'No such dashboard.' },
  not_creator: { status: 403, error: NOT_CREATOR_ERROR.error },
} as const;
export type PushRefusal = keyof typeof PUSH_REFUSALS;

function refuse(res: Response, code: PushRefusal): void {
  res.status(PUSH_REFUSALS[code].status).json({ error: PUSH_REFUSALS[code].error, code });
}

/**
 * The guard of a push route: a valid ticket, then the permission of its owner
 * at this moment. A full admin passes; a limited admin passes with the key;
 * anyone else is refused. The person is known before the permission is
 * checked, so a refused push is in the audit trail too.
 */
export function requirePushTicket(key: 'dashboards.create'): RequestHandler {
  return async (req, res, next) => {
    try {
      const userId = readPushTicket(ticketOfHeader(req.headers.authorization));
      if (!userId) {
        refuse(res, 'bad_ticket');
        return;
      }
      const access = await loadAdminAccess(userId);
      req.realUserId = userId;
      req.userId = userId;
      req.adminLevel = access.level;
      req.adminPermissions = access.permissions;
      auditAdminMutation(req, res);
      if (access.level === 'none' || (access.level === 'limited' && !access.permissions.has(key))) {
        res.status(403).json(NO_PERMISSION_ERROR);
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Reads the body of a push as text, up to the size limit. Runs after the guard, so a request with no ticket is never read. */
const htmlBody = express.text({ type: 'text/html', limit: MAX_DASHBOARD_BYTES });

function wrap(handler: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

/**
 * The file of a push, checked. The audit trail writes the body of every
 * changing request, and here the body is the whole file: so the file is taken
 * out of the request before anything answers (design decision 9).
 */
function takeFile(req: Request, res: Response): DashboardFile | null {
  const html: unknown = req.body;
  req.body = {};
  if (typeof html !== 'string' || html.trim() === '') {
    refuse(res, 'not_html');
    return null;
  }
  const sizeBytes = Buffer.byteLength(html, 'utf8');
  if (sizeBytes > MAX_DASHBOARD_BYTES) {
    refuse(res, 'too_large');
    return null;
  }
  const head = readDashboardHead(html);
  if (!head.ok) {
    refuse(res, head.code);
    return null;
  }
  return { name: head.name, description: head.description, html, sizeBytes };
}

function replyOf(row: DashboardCardRow): Record<string, unknown> {
  return { id: row.id, name: row.name, address: `${env.APP_BASE_URL}${dashboardScreenPath(row.id)}` };
}

function noteForAudit(res: Response, row: DashboardCardRow): void {
  res.locals.auditTarget = { type: 'dashboard', id: row.id };
  res.locals.auditDetail = { name: row.name, sizeBytes: row.size_bytes };
}

/** The person of this request, as mayChangeDashboard reads him (the guard put him on the request). */
function viewerOf(req: Request): { userId: string | undefined; level: Request['adminLevel']; permissions: Request['adminPermissions'] } {
  return { userId: req.realUserId, level: req.adminLevel, permissions: req.adminPermissions };
}

const idParam = z.string().uuid();

/** POST /api/dashboard-push — stores the body as a new dashboard of the owner of the ticket. */
const pushNewDashboard: RequestHandler = async (req, res) => {
  const file = takeFile(req, res);
  if (!file) return;
  const user = await users.getById(req.realUserId!);
  if (!user) {
    refuse(res, 'bad_ticket');
    return;
  }
  const row = await dashboards.createDashboard(file, { userId: user.id, label: user.hebrew_name ?? user.name ?? user.email });
  noteForAudit(res, row);
  res.status(201).json(replyOf(row));
};

/**
 * PUT /api/dashboard-push/:id — replaces the file of a dashboard. Its creator
 * and its creation date stay, also when a full admin replaces it. A person who
 * did not create the dashboard is refused. The audit trail gives a refused
 * request its route as the target, so the dashboard is named in the detail.
 */
const pushDashboardFile: RequestHandler = async (req, res) => {
  const file = takeFile(req, res);
  if (!file) return;
  const id = idParam.safeParse(req.params.id);
  const stored = id.success ? await dashboards.getDashboard(id.data) : null;
  if (!stored) {
    refuse(res, 'not_found');
    return;
  }
  if (!mayChangeDashboard(viewerOf(req), stored)) {
    res.locals.auditDetail = { dashboardId: stored.id, name: stored.name, refused: 'not_creator' };
    refuse(res, 'not_creator');
    return;
  }
  const row = await dashboards.replaceDashboard(stored.id, file, req.realUserId!);
  if (!row) {
    refuse(res, 'not_found');
    return;
  }
  noteForAudit(res, row);
  res.json(replyOf(row));
};

/** GET /api/dashboard-push/:id — the stored file, exactly as it was pushed, as a download. Of every dashboard: a copy is no change. */
const fetchDashboardFile: RequestHandler = async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const html = id.success ? await dashboards.getDashboardHtml(id.data) : null;
  if (html === null) {
    refuse(res, 'not_found');
    return;
  }
  res
    .status(200)
    .set({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': 'attachment; filename="dashboard.html"',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    })
    .send(html);
};

export const dashboardPushRouter = Router();

dashboardPushRouter.post('/', requirePushTicket('dashboards.create'), htmlBody, wrap(pushNewDashboard));
dashboardPushRouter.put('/:id', requirePushTicket('dashboards.create'), htmlBody, wrap(pushDashboardFile));
dashboardPushRouter.get('/:id', requirePushTicket('dashboards.create'), wrap(fetchDashboardFile));

// A body past the limit is stopped by the body reader; everything else is a fault of the server.
dashboardPushRouter.use(((err: unknown, req, res, _next) => {
  req.body = {};
  if ((err as { type?: string } | null)?.type === 'entity.too.large') {
    refuse(res, 'too_large');
    return;
  }
  logger.error('dashboard push error', err);
  res.status(500).json({ error: 'Internal server error.' });
}) as ErrorRequestHandler);
