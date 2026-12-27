/**
 * What a limited admin may send while he views as an accountant (openspec
 * `granular-permissions`): each request of a workspace or of the account
 * routes needs one permission of the catalog. Pure: adminViewerGate (auth.ts)
 * asks it for every request under a "view as" session of a limited admin. It
 * never applies to his own workspace, to a full admin, to an accountant or to
 * a staff viewer. Paths are as seen by the /api router (no "/api" prefix).
 *
 * A REQUEST THAT IS NOT IN THE MAP IS REFUSED, a GET too: a new route of a
 * workspace is closed to a limited admin until it has a row here
 * (tests/viewAsPermissions.test.ts fails for a route of the four route files
 * with no row). The admin routes (`/admin/...`) are not in the map: each has
 * its own guard (requireAdmin.ts).
 *
 * A reply that carries more than one item (GET clients, GET clients/:id) is
 * decided here by its first item only; the handler leaves each other part out
 * without its key (`can(req, key)`).
 */
const ID = '[^/]+';
const AGENT = `^/agents/${ID}`;

type Row = readonly [methods: string, path: RegExp, key: string];

const ROWS: readonly Row[] = [
  // ── What the person reads ──
  ['GET', /^\/agents$/, 'view_as.start'],
  // Ticks that carry no data ("something changed, read again").
  ['GET', new RegExp(`${AGENT}/events$`), 'view_as.start'],
  ['GET', new RegExp(`${AGENT}/clients/${ID}/events$`), 'see.clients'],
  ['GET', new RegExp(`${AGENT}/dashboard$`), 'see.agent_dashboard'],
  ['GET', new RegExp(`${AGENT}/clients$`), 'see.clients'],
  ['GET', new RegExp(`${AGENT}/clients/${ID}$`), 'see.clients'],
  ['GET', new RegExp(`${AGENT}/clients/${ID}/messages$`), 'see.conversation'],
  ['GET', new RegExp(`${AGENT}/clients/${ID}/files(\\.zip)?$`), 'see.files'],
  ['GET', new RegExp(`${AGENT}/clients/${ID}/files/${ID}/(download|view)$`), 'see.files'],
  ['GET', new RegExp(`${AGENT}/clients/${ID}/documents$`), 'see.documents'],
  ['GET', new RegExp(`${AGENT}/clients/${ID}/answers(\\.pdf)?$`), 'see.answers'],
  ['GET', /^\/(mailbox|monday-connection|google-connection|wa-business)$/, 'see.settings_connections'],
  ['GET', new RegExp(`${AGENT}/(email-sender|wa-sender)$`), 'see.settings_connections'],
  ['GET', /^\/staff$/, 'see.settings_staff'],
  ['GET', new RegExp(`${AGENT}/client-sources/settings$`), 'see.settings_client_sources'],
  // ── Credentials: a connect link, a live token, a read that may renew a token ──
  ['GET', /^\/(google-connection|monday-connection)\/url$/, 'ws.integrations.edit'],
  ['GET', /^\/google-connection\/picker$/, 'ws.client_sources.edit'],
  ['GET', new RegExp(`${AGENT}/client-sources/monday/boards$`), 'ws.client_sources.edit'],
  ['GET', new RegExp(`${AGENT}/client-sources/google/spreadsheets/${ID}/meta$`), 'ws.client_sources.edit'],
  // ── What the person changes ──
  ['DELETE', /^\/(monday-connection|google-connection)$/, 'ws.integrations.edit'],
  ['PUT', new RegExp(`${AGENT}/client-sources/settings$`), 'ws.client_sources.edit'],
  ['POST', new RegExp(`${AGENT}/client-sources/scan$`), 'ws.client_sources.import'],
  ['POST DELETE', /^\/wa-business$/, 'ws.whatsapp_business.edit'],
  ['POST', /^\/staff$/, 'ws.staff.edit'],
  ['DELETE', new RegExp(`^/staff/${ID}$`), 'ws.staff.edit'],
  // Before the by-id client rows: "test" and "tax-advisor-backfill" are not client ids.
  ['POST', new RegExp(`${AGENT}/clients/test$`), 'ws.test_client.add'],
  ['POST', new RegExp(`${AGENT}/clients/tax-advisor-backfill$`), 'ws.tax_advisor.reread'],
  ['POST', new RegExp(`${AGENT}/clients$`), 'ws.client.add'],
  ['PATCH', new RegExp(`${AGENT}/clients/${ID}$`), 'ws.client.edit'],
  ['PUT', new RegExp(`${AGENT}/clients/${ID}/due-date$`), 'ws.client.edit'],
  ['PUT', new RegExp(`${AGENT}/clients/${ID}/whatsapp$`), 'ws.client.whatsapp'],
  ['DELETE', new RegExp(`${AGENT}/clients/${ID}$`), 'ws.client.delete'],
  ['PUT', new RegExp(`${AGENT}/clients/${ID}/pause$`), 'ws.conversation.pause'],
  ['POST', new RegExp(`${AGENT}/clients/${ID}/(send-now|retry-send)$`), 'ws.conversation.send'],
  ['POST', new RegExp(`${AGENT}/clients/${ID}/redraft$`), 'ws.conversation.redraft'],
  ['POST', new RegExp(`${AGENT}/clients/${ID}/team-questions/${ID}/close$`), 'ws.team_question.answer'],
  ['PATCH DELETE', new RegExp(`${AGENT}/clients/${ID}/documents/${ID}$`), 'ws.documents.edit'],
];

/**
 * The permission the request needs, or null when no limited admin may send it.
 * `query.deleted === '1'` on the client list asks for the deleted clients,
 * which is a row of its own.
 */
export function viewAsPermissionFor(method: string, path: string, query: { deleted?: unknown } = {}): string | null {
  const verb = method.toUpperCase() === 'HEAD' ? 'GET' : method.toUpperCase();
  const found = ROWS.find(([methods, pattern]) => methods.split(' ').includes(verb) && pattern.test(path));
  if (!found) return null;
  if (found[2] === 'see.clients' && verb === 'GET' && /\/clients$/.test(path) && query.deleted === '1') return 'see.deleted_clients';
  return found[2];
}

/** Every key the map names (the tests check each is in the catalog). */
export const VIEW_AS_KEYS: readonly string[] = [...new Set(ROWS.map((r) => r[2])), 'see.deleted_clients'];
