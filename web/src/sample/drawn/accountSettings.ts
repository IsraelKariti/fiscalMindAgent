// The drawn permissions of one group of screens (openspec `visual-permissions`). See ../drawnPermissions.ts.
// The settings tabs of the account (task 5.4).
//
// A tab is a place: its own permission is drawn by opening it, and a part on it
// names the tab in `open`. The dashboard tab is drawn by ./workspace.ts.
//
// "Import now" (`ws.client_sources.import`) is not listed: both agent types
// take a client when its row is started on the board, so the app shows them no
// import button.
import type { DrawnPermission } from './types.js';
import { CAPITAL_SETTINGS } from './workspace.js';

const CONNECTIONS = { hash: CAPITAL_SETTINGS, open: ['see.settings_client_sources'] } as const;
const STAFF = { hash: CAPITAL_SETTINGS, open: ['see.settings_staff'] } as const;
/** The admin-only test tab: the sample names it by the test client form. */
const TEST = { hash: CAPITAL_SETTINGS, open: ['ws.test_client.add'] } as const;

export const ACCOUNT_SETTINGS_DRAWN: Record<string, DrawnPermission> = {
  // The general tab is the first one: open when the screen loads.
  'see.settings_connections': { hash: CAPITAL_SETTINGS },
  // The connections tab: the monday account, the boards of the agent, its kickoff link, the WhatsApp Business account.
  'see.settings_client_sources': CONNECTIONS,
  'ws.integrations.edit': CONNECTIONS,
  'ws.client_sources.edit': CONNECTIONS,
  'ws.kickoff_link.see': CONNECTIONS,
  'ws.whatsapp_business.edit': CONNECTIONS,
  // The staff tab.
  'see.settings_staff': STAFF,
  'ws.staff.edit': STAFF,
  // The test tab: the test client form, and the re-read of the tax advisors under it.
  'ws.test_client.add': TEST,
  'ws.tax_advisor.reread': TEST,
  // The two admin-only tabs of figures.
  'see.message_analytics': { hash: CAPITAL_SETTINGS, open: ['see.message_analytics'] },
  'see.document_cost': { hash: CAPITAL_SETTINGS, open: ['see.document_cost'] },
};
