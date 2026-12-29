// The drawn permissions of the accountants tab, the page of an accountant and
// the page of an agent, and of the red bar of a held model provider (openspec
// `visual-permissions`, task 4.1). See ../drawnPermissions.ts.
import type { DrawnPermission } from './types.js';

const DANA = '#/accountants/dana.levi%40example.com';
const YOSSI = '#/accountants/yossi.cohen%40example.com';
const DANA_CAPITAL = `${DANA}/agents/declaration_of_capital`;
const DANA_ANNUAL = `${DANA}/agents/annual_report_assistant`;

export const ACCOUNTANTS_DRAWN: Record<string, DrawnPermission> = {
  'screen.accountants': { hash: '#/accountants' },
  'accountants.add': { hash: '#/accountants' },
  'view_as.start': { hash: DANA },
  'accountants.rename': { hash: DANA },
  'accountants.deactivate': { hash: DANA },
  'accountants.delete': { hash: DANA },
  'anthropic_keys.edit': { hash: DANA },
  'anthropic_keys.check': { hash: DANA },
  'agents.enable': { hash: YOSSI },
  'agents.disable': { hash: DANA_CAPITAL },
  'agents.email': { hash: DANA_CAPITAL },
  'agents.tax_year': { hash: DANA_CAPITAL },
  'agents.collection_window': { hash: DANA_CAPITAL },
  'agents.first_message_approval': { hash: DANA_CAPITAL },
  'agents.review_mode': { hash: DANA_CAPITAL },
  'agents.pause': { hash: DANA_CAPITAL },
  'agents.logo': { hash: DANA_CAPITAL },
  'wa.detach': { hash: DANA_CAPITAL },
  'wa.release': { hash: DANA_CAPITAL },
  'wa.assign': { hash: DANA_ANNUAL },
  'wa.buy': { hash: DANA_ANNUAL },
  // The red bar of a held model provider, on every screen of the admin dashboard.
  'outage.probe': { hash: '#/accountants' },
};
