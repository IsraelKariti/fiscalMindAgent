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
// The list is kept in one file per group of screens (./drawn/), next to the
// fictional data of the same group (./fixtures/). Two checks keep it true:
// tests/drawnPermissions.test.ts (each key is a permission of the list and is
// named by a `Gate` or a tab table of the web sources) and `npm run
// check:permission-sample` (the sample shows an element with the key at its
// address).
import { ACCOUNTANTS_DRAWN } from './drawn/accountants.js';
import { OVERVIEW_DRAWN } from './drawn/overview.js';
import { DASHBOARDS_DRAWN } from './drawn/dashboards.js';
import { AGENT_TYPES_DRAWN } from './drawn/agentTypes.js';
import { MONITORING_DRAWN } from './drawn/monitoring.js';
import { LLM_DRAWN } from './drawn/llm.js';
import { SETTINGS_DRAWN } from './drawn/settings.js';
import { WORKSPACE_DRAWN } from './drawn/workspace.js';
import { CLIENT_DRAWN } from './drawn/client.js';
import { ACCOUNT_SETTINGS_DRAWN } from './drawn/accountSettings.js';
import type { DrawnPermission } from './drawn/types.js';

export type { DrawnPermission } from './drawn/types.js';

/** The drawn permissions per group of screens; the walk of the sample can open one group alone. */
export const DRAWN_GROUPS: Readonly<Record<string, Readonly<Record<string, DrawnPermission>>>> = {
  accountants: ACCOUNTANTS_DRAWN,
  overview: OVERVIEW_DRAWN,
  dashboards: DASHBOARDS_DRAWN,
  agentTypes: AGENT_TYPES_DRAWN,
  monitoring: MONITORING_DRAWN,
  llm: LLM_DRAWN,
  settings: SETTINGS_DRAWN,
  workspace: WORKSPACE_DRAWN,
  client: CLIENT_DRAWN,
  accountSettings: ACCOUNT_SETTINGS_DRAWN,
};

export const DRAWN_PERMISSIONS: Readonly<Record<string, DrawnPermission>> = Object.assign({}, ...Object.values(DRAWN_GROUPS));

/** Whether the sample draws a permission. */
export function isDrawn(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(DRAWN_PERMISSIONS, key);
}

/** The rows of the box "permissions with no picture": every permission of the list that the sample does not draw, in the order of the list. */
export function undrawnRows<Row extends { key: string }>(rows: readonly Row[]): Row[] {
  return rows.filter((row) => !isDrawn(row.key));
}
