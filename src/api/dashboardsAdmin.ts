import type { Request, RequestHandler } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import * as dashboards from '../db/queries/dashboards.js';
import type { DashboardCardRow } from '../db/queries/dashboards.js';
import { mayChangeDashboard } from '../dashboards/mayChangeDashboard.js';
import { makePushTicket } from '../dashboards/pushTicket.js';

/**
 * The dashboards of the admin panel behind the session cookie (openspec
 * `admin-dashboards`): the cards, one dashboard, its page, the delete and the
 * push ticket. The file itself arrives through the push routes
 * (dashboardPush.ts), which a ticket guards.
 *
 * A dashboard is written by one admin and opened by another, so its page never
 * runs on the origin of the app (design decision 3):
 *   1. the stored page is served with a sandbox policy: an origin of its own,
 *      no cookie, no request to any address;
 *   2. the page route answers a frame only, never a tab opened on its address;
 *   3. the screen shows the page through a wrapper frame whose `frame-src`
 *      stops the dashboard from moving its own frame to another site.
 */

/** What the push routes answer under, on this site. */
export const DASHBOARD_PUSH_PATH = '/api/dashboard-push';

/** The address of the screen of a dashboard (the hash of the admin panel). */
export function dashboardScreenPath(id: string): string {
  return `/#/dashboards/${id}`;
}

/** The policy of the stored page of a dashboard. `sandbox` without `allow-same-origin` gives the page an origin of its own. */
export const DASHBOARD_PAGE_CSP = [
  'sandbox allow-scripts',
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data:',
  'media-src data: blob:',
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
].join('; ');

/** The policy of the wrapper page: no script, and a frame of this site only. */
export const DASHBOARD_FRAME_CSP = ["default-src 'none'", "frame-src 'self'", "style-src 'unsafe-inline'", "frame-ancestors 'self'"].join('; ');

/**
 * The wrapper page (design decision 3, layer 3). It is fixed: it holds nothing
 * of the dashboard, only a sandboxed frame on the page route next to it
 * (`page` is relative to `.../<id>/frame`).
 */
export const DASHBOARD_FRAME_HTML =
  '<!DOCTYPE html><html><head><meta charset="utf-8"><title>dashboard</title>' +
  '<style>html,body{margin:0;height:100%;overflow:hidden;background:#fff}iframe{display:block;border:0;width:100%;height:100%}</style>' +
  '</head><body><iframe sandbox="allow-scripts" src="page" title="dashboard"></iframe></body></html>';

const idParam = z.string().uuid();

/** What mayChangeDashboard says for the person of this request (the real one, also while he views as an accountant). */
function mayChange(req: Request, row: DashboardCardRow): boolean {
  return mayChangeDashboard({ userId: req.realUserId, level: req.adminLevel, permissions: req.adminPermissions }, row);
}

/** The refusal of a change of a dashboard another person created. The same code and text as the push routes (PUSH_REFUSALS.not_creator). */
export const NOT_CREATOR_ERROR = {
  error: 'Another person created this dashboard. Only its creator and the owner of the platform can change or delete it.',
  code: 'not_creator',
} as const;

/**
 * What the screens get of a dashboard: everything but its file. `canChange`
 * says whether this person may replace and delete it, so the screen shows the
 * two controls without knowing the rule.
 */
export function cardOf(row: DashboardCardRow, canChange: boolean): Record<string, unknown> {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    sizeBytes: row.size_bytes,
    createdBy: row.created_by_label,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    canChange,
  };
}

/** GET /api/admin/dashboards — the cards, the dashboard that changed last first. No file in the reply. */
export const adminListDashboards: RequestHandler = async (req, res) => {
  res.json({ dashboards: (await dashboards.listDashboards()).map((row) => cardOf(row, mayChange(req, row))) });
};

/** GET /api/admin/dashboards/:id — the card of one dashboard. */
export const adminGetDashboard: RequestHandler = async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const row = id.success ? await dashboards.getDashboard(id.data) : null;
  if (!row) {
    res.status(404).json({ error: 'No such dashboard.', code: 'not_found' });
    return;
  }
  res.json({ dashboard: cardOf(row, mayChange(req, row)) });
};

/** GET /api/admin/dashboards/:id/frame — the wrapper page the screen puts in its frame. */
export const adminServeDashboardFrame: RequestHandler = (req, res) => {
  if (!idParam.safeParse(req.params.id).success) {
    res.status(404).json({ error: 'No such dashboard.', code: 'not_found' });
    return;
  }
  res
    .status(200)
    .set({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': DASHBOARD_FRAME_CSP,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'private, no-store',
    })
    .send(DASHBOARD_FRAME_HTML);
};

/**
 * GET /api/admin/dashboards/:id/page — the stored file, for a frame only.
 * A browser names what a request is for in `Sec-Fetch-Dest`, and a script
 * cannot set it. Anything that is not a frame (a tab opened on the address) is
 * sent to the screen of the dashboard, so the file never runs as a top page.
 */
export const adminServeDashboardPage: RequestHandler = async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: 'No such dashboard.', code: 'not_found' });
    return;
  }
  if (req.headers['sec-fetch-dest'] !== 'iframe') {
    res.redirect(302, dashboardScreenPath(id.data));
    return;
  }
  const html = await dashboards.getDashboardHtml(id.data);
  if (html === null) {
    res.status(404).json({ error: 'No such dashboard.', code: 'not_found' });
    return;
  }
  res
    .status(200)
    .set({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': DASHBOARD_PAGE_CSP,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'private, no-store',
    })
    .send(html);
};

/**
 * DELETE /api/admin/dashboards/:id — removes the dashboard for everyone. Only
 * its creator and a full admin may: a person who did not create it is refused.
 * The audit trail gives a refused request its route as the target, so the
 * dashboard is named in the detail.
 */
export const adminDeleteDashboard: RequestHandler = async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const stored = id.success ? await dashboards.getDashboard(id.data) : null;
  if (!stored) {
    res.status(404).json({ error: 'No such dashboard.', code: 'not_found' });
    return;
  }
  if (!mayChange(req, stored)) {
    res.locals.auditDetail = { dashboardId: stored.id, name: stored.name, refused: NOT_CREATOR_ERROR.code };
    res.status(403).json(NOT_CREATOR_ERROR);
    return;
  }
  const removed = await dashboards.deleteDashboard(stored.id);
  if (!removed) {
    res.status(404).json({ error: 'No such dashboard.', code: 'not_found' });
    return;
  }
  res.locals.auditTarget = { type: 'dashboard', id: removed.id };
  res.locals.auditDetail = { name: removed.name, sizeBytes: removed.size_bytes };
  res.json({ ok: true });
};

/**
 * POST /api/admin/dashboards/push-ticket — a push ticket for the signed-in
 * person (the real one, also while he views as an accountant). The reply is
 * the only place the ticket is ever written: nothing is stored for it and the
 * audit row of this request does not hold it.
 */
export const adminGiveDashboardPushTicket: RequestHandler = (req, res) => {
  const { ticket, expiresAt } = makePushTicket(req.realUserId!);
  res.json({ ticket, expiresAt: new Date(expiresAt).toISOString(), pushAddress: `${env.APP_BASE_URL}${DASHBOARD_PUSH_PATH}` });
};
