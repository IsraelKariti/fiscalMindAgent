// The permissions the sample of the app draws (openspec `visual-permissions`,
// design decision 8), each with the address of the sample where its place or
// its part is shown. No browser or React import and no fictional data, so the
// normal app and the unit tests can load it.
//
// The page of a person shows a permission of this list in the sample, and every
// other permission of the server's list as a row of the box "permissions with
// no picture". So a new permission is a row of the box until its screen is
// drawn here, and the four analysis data permissions (`data.*`) are never
// listed: they open no screen.
//
// Two checks keep the list true: tests/drawnPermissions.test.ts (each key is a
// permission of the list and is named by a `Gate` or a tab table of the web
// sources) and `npm run check:permission-sample` (the sample shows an element
// with the key at its address).

export interface DrawnPermission {
  /** The address of the sample (the hash) on which the place or the part is shown. */
  hash: string;
  /**
   * Places of the account to open first, in order, when the address alone does
   * not show the part: each is the permission of a tab of a client or of the
   * account settings.
   */
  open?: readonly string[];
}

const DANA = '#/accountants/dana.levi%40example.com';
const YOSSI = '#/accountants/yossi.cohen%40example.com';
const NOA = '#/accountants/noa.peretz%40example.com';
const DANA_CAPITAL = `${DANA}/agents/declaration_of_capital`;
const DANA_ANNUAL = `${DANA}/agents/annual_report_assistant`;
const YOSSI_CAPITAL = `${YOSSI}/agents/declaration_of_capital`;

export const DRAWN_PERMISSIONS: Readonly<Record<string, DrawnPermission>> = {
  // The accountants tab, the page of an accountant, the page of an agent.
  'screen.accountants': { hash: '#/accountants' },
  'accountants.add': { hash: '#/accountants' },
  'view_as.start': { hash: DANA },
  'accountants.rename': { hash: DANA },
  'accountants.deactivate': { hash: DANA },
  'accountants.delete': { hash: NOA },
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

/** Whether the sample draws a permission. */
export function isDrawn(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(DRAWN_PERMISSIONS, key);
}

/** The rows of the box "permissions with no picture": every permission of the list that the sample does not draw, in the order of the list. */
export function undrawnRows<Row extends { key: string }>(rows: readonly Row[]): Row[] {
  return rows.filter((row) => !isDrawn(row.key));
}
