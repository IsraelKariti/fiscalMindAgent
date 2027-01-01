/**
 * The client link: every client has its own address,
 * `<origin>/#/clients/<clients row id>`, which holds the id of the client and
 * nothing else (openspec `client-links`). A place that knows a client by id
 * alone (a dashboard, a data page for analysis, a log line) can lead an admin
 * to the conversation with it. Pure (no React, no window) so it is unit-tested
 * from the root test suite; callers pass `window.location.origin`. Mirrors
 * stepLink.ts.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for a text that is the id of a client: a UUID and nothing around it. */
export function isClientId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

export function clientLinkOf(clientId: string, origin: string): string {
  return `${origin}/#/clients/${encodeURIComponent(clientId)}`;
}

/** True when the hash is in the client-link namespace, whatever follows it. */
export function isClientHash(hash: string): boolean {
  return /^#\/clients(\/|$)/.test(hash);
}

/** The client id of a `#/clients/<uuid>` hash (trailing slash tolerated), or null for any other or malformed hash. */
export function parseClientHash(hash: string): string | null {
  const match = /^#\/clients\/([^/]+)\/?$/.exec(hash);
  if (!match) return null;
  let id: string;
  try {
    id = decodeURIComponent(match[1]!);
  } catch {
    // A stray "%" makes decodeURIComponent throw.
    return null;
  }
  return UUID.test(id) ? id : null;
}

/**
 * The address of the conversation of a client inside the account of its
 * accountant, as the workspace writes it under "view as" (workspaceRoute.ts):
 * `#/as/<email>/agents/<instanceId>/clients/<clientId>`.
 */
export function clientWorkspaceHash(accountantEmail: string, agentInstanceId: string, clientId: string): string {
  return `#/${['as', accountantEmail, 'agents', agentInstanceId, 'clients', clientId].map(encodeURIComponent).join('/')}`;
}
