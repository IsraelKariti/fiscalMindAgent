// The drawn permissions of one group of screens (openspec `visual-permissions`). See ../drawnPermissions.ts.
// The account of an accountant: its agents, its client list and the agent dashboard (task 5.1).
//
// "Add a client" (`ws.client.add`) is not listed: both agent types take their
// clients from an import only, so the app shows no add button for them.
import type { DrawnPermission } from './types.js';

/** The account of the fictional accountant, as an admin sees it under "view as". */
export const ACCOUNT = '#/as/dana.levi%40example.com';
/** Her capital declaration agent, and the page of its first client. */
export const CAPITAL_AGENT = `${ACCOUNT}/agents/00000000-0000-4000-8000-000000000101`;
export const CAPITAL_CLIENT = `${CAPITAL_AGENT}/clients/00000000-0000-4000-8000-000000001001`;
export const CAPITAL_SETTINGS = `${CAPITAL_AGENT}/settings`;

export const WORKSPACE_DRAWN: Record<string, DrawnPermission> = {
  // The client list at the side of every screen of the account.
  'see.clients': { hash: CAPITAL_CLIENT },
  'see.test_clients': { hash: CAPITAL_CLIENT },
  'see.deleted_clients': { hash: CAPITAL_CLIENT },
  'ws.client.delete': { hash: CAPITAL_CLIENT },
  'see.agent_dashboard': { hash: CAPITAL_SETTINGS, open: ['see.agent_dashboard'] },
};
