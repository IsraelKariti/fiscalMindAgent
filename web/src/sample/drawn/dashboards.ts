// The drawn permissions of one group of screens (openspec `visual-permissions`). See ../drawnPermissions.ts.
// The dashboards tab and the screen of one dashboard (openspec `admin-dashboards`).
import type { DrawnPermission } from './types.js';

export const DASHBOARDS_DRAWN: Record<string, DrawnPermission> = {
  'screen.dashboards': { hash: '#/dashboards' },
  // The control that copies the request for a new dashboard, above the cards. The same permission also marks the two
  // controls above the page of a dashboard the person created (the change request and the delete button): a press on a
  // card of the sample opens them.
  'dashboards.create': { hash: '#/dashboards' },
};
