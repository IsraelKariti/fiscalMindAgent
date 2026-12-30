import type { Request, Response } from 'express';
import { recordAudit } from './audit.js';
import { redactForAudit } from './redact.js';
import type { AuditSeverity } from '../db/queries/auditEvents.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Route-pattern → (action name, severity) for the admin audit trail. Keyed on
 * `METHOD <req.route.path>` — the Express pattern with :params, not the
 * concrete URL, so one entry covers every target. Unlisted mutations still get
 * recorded under a derived `admin.<method>:<path>` action; listing a route
 * here only gives it a friendlier name and/or a higher severity.
 */
const KNOWN_ROUTES: Record<string, { action: `admin.${string}`; severity: AuditSeverity }> = {
  'PUT /admin/kill-switch': { action: 'admin.kill_switch_set', severity: 'critical' },
  'POST /admin/llm-outage/probe': { action: 'admin.llm_outage_probed', severity: 'warning' },
  'POST /admin/whitelist': { action: 'admin.whitelist_added', severity: 'critical' },
  // A person's admin permissions (openspec `granular-permissions`). The handler names the person as the target and
  // the rows added and taken away, and sets the severity: critical when the full level or "sees everything" is given (accessChangeAlerts).
  'PUT /admin/users/:userId/permissions': { action: 'admin.permissions_set', severity: 'warning' },
  'POST /admin/people': { action: 'admin.person_added', severity: 'critical' },
  'DELETE /admin/whitelist/:email': { action: 'admin.whitelist_removed', severity: 'warning' },
  'PATCH /admin/whitelist/:email': { action: 'admin.whitelist_hebrew_name_set', severity: 'info' },
  'POST /admin/impersonate': { action: 'admin.impersonation_started', severity: 'warning' },
  'POST /admin/impersonate/stop': { action: 'admin.impersonation_stopped', severity: 'info' },
  'POST /admin/accountants/:userId/agents': { action: 'admin.agent_enabled', severity: 'info' },
  'DELETE /admin/accountants/:userId/agents/:agentType': { action: 'admin.agent_disabled', severity: 'warning' },
  'DELETE /admin/accountants/:userId': { action: 'admin.accountant_deleted', severity: 'critical' },
  'PUT /admin/model': { action: 'admin.model_changed', severity: 'warning' },
  'POST /admin/agent-emails': { action: 'admin.agent_email_set', severity: 'info' },
  'POST /admin/agent-tax-year': { action: 'admin.agent_tax_year_set', severity: 'info' },
  'POST /admin/wa-senders/provision': { action: 'admin.wa_number_provisioned', severity: 'warning' },
  'POST /admin/wa-senders/:agentInstanceId/release': { action: 'admin.wa_number_released', severity: 'warning' },
  'POST /admin/wa-numbers/release': { action: 'admin.wa_number_released', severity: 'warning' },
  'POST /admin/alerts/:id/ack': { action: 'admin.alert_acked', severity: 'info' },
  'POST /admin/review/messages/:messageId/approve': { action: 'admin.review_message_approved', severity: 'info' },
  'POST /admin/review/messages/:messageId/regenerate': { action: 'admin.review_message_regenerated', severity: 'info' },
  'POST /admin/agent-review-mode': { action: 'admin.agent_review_mode_set', severity: 'warning' },
  'POST /admin/agent-admin-pause': { action: 'admin.agent_admin_pause_set', severity: 'warning' },
  'POST /admin/clients/:clientId/admin-pause': { action: 'admin.client_admin_pause_set', severity: 'warning' },
  'POST /admin/tied-rows-repair': { action: 'admin.tied_rows_repair_started', severity: 'warning' },
  // An accountant's dedicated Anthropic keys (openspec `accountant-anthropic-key`). The body's
  // `apiKey` is masked by redactForAudit; the handler adds the slot and the key's last 4 characters.
  'PUT /admin/accountants/:userId/anthropic-keys/:slot': { action: 'admin.anthropic_key_saved', severity: 'warning' },
  'DELETE /admin/accountants/:userId/anthropic-keys/:slot': { action: 'admin.anthropic_key_removed', severity: 'warning' },
  'POST /admin/accountants/:userId/anthropic-keys/:slot/check': { action: 'admin.anthropic_key_checked', severity: 'info' },
  // The dashboards the admins push (openspec `admin-dashboards`). The handlers name the dashboard as the target and add
  // its name and the size of its file; the file itself is never written here (dashboardPush.ts takes it out of the body).
  'POST /dashboard-push': { action: 'admin.dashboard_created', severity: 'info' },
  'PUT /dashboard-push/:id': { action: 'admin.dashboard_replaced', severity: 'info' },
  'DELETE /admin/dashboards/:id': { action: 'admin.dashboard_deleted', severity: 'info' },
  'POST /admin/dashboards/push-ticket': { action: 'admin.dashboard_push_ticket_given', severity: 'info' },
};

const AUDIT_SEVERITIES: ReadonlySet<unknown> = new Set<AuditSeverity>(['info', 'warning', 'critical']);

function auditTargetOf(value: unknown): { type: string; id: string } | null {
  if (typeof value !== 'object' || value === null) return null;
  const { type, id } = value as { type?: unknown; id?: unknown };
  return typeof type === 'string' && typeof id === 'string' ? { type, id } : null;
}

/**
 * The route of a request as the list above names it: the Express pattern, with
 * the path a router of its own is mounted at before it (`/dashboard-push`).
 * The admin routes sit on the API router itself, so theirs is the pattern alone.
 */
function routePathOf(req: Request): string {
  const pattern: string | undefined = req.route?.path;
  if (pattern === undefined) return req.path;
  const mount = (req.baseUrl ?? '').replace(/^\/api(?=\/|$)/, '');
  return mount === '' ? pattern : `${mount}${pattern === '/' ? '' : pattern}`;
}

/**
 * Called from the guards of requireAdmin.ts, so every admin route — present and future — is
 * audited from one place. Records mutating requests (POST/PUT/PATCH/DELETE)
 * once the response finishes, attributed to the REAL signed-in admin
 * (req.realUserId), which stays correct during impersonation. Rejected
 * requests (4xx/5xx) are recorded at 'info' so a denied kill-switch flip
 * doesn't fire the critical-event alert, but a probing pattern still shows in
 * the trail.
 */
export function auditAdminMutation(req: Request, res: Response): void {
  if (!MUTATING_METHODS.has(req.method)) return;
  res.on('finish', () => {
    const routePath = routePathOf(req);
    const key = `${req.method} ${routePath}`;
    const known = KNOWN_ROUTES[key];
    const succeeded = res.statusCode < 400;
    // What the handler chose to say about its own action: a severity that depends on the change
    // (a raised admin level is critical, a lowered one is not) and the thing the action was about.
    const severity = AUDIT_SEVERITIES.has(res.locals.auditSeverity) ? (res.locals.auditSeverity as AuditSeverity) : (known?.severity ?? 'info');
    const target = succeeded ? auditTargetOf(res.locals.auditTarget) : null;
    recordAudit({
      actorType: 'admin',
      action: known?.action ?? `admin.${req.method.toLowerCase()}:${routePath}`,
      actorUserId: req.realUserId ?? null,
      severity: succeeded ? severity : 'info',
      targetType: target?.type ?? 'api_route',
      targetId: target?.id ?? key,
      detail: {
        ...(target ? { route: key } : {}),
        statusCode: res.statusCode,
        params: redactForAudit(req.params),
        body: redactForAudit(req.body),
        // What the handler chose to name about its own action (never a secret), e.g. a key's slot and last 4 characters.
        ...(res.locals.auditDetail && typeof res.locals.auditDetail === 'object' ? (redactForAudit(res.locals.auditDetail) as Record<string, unknown>) : {}),
      },
    });
  });
}
