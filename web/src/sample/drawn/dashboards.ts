// The drawn permissions of one group of screens (openspec `visual-permissions`). See ../drawnPermissions.ts.
// The dashboards tab and the screen of one dashboard (openspec `admin-dashboards`).
import type { DrawnPermission } from './types.js';

/** The fictional dashboard the sample opens (the first card of ../fixtures/dashboards.ts; the id is repeated here so this file holds no fictional data). */
const DASHBOARD = '#/dashboards/00000000-0000-4000-8000-00000000d001';

export const DASHBOARDS_DRAWN: Record<string, DrawnPermission> = {
  'screen.dashboards': { hash: '#/dashboards' },
  // The control that copies the request for a new dashboard, above the cards.
  'dashboards.create': { hash: '#/dashboards' },
  // The control that copies the request for a change, and the delete button, above the page of a dashboard.
  'dashboards.edit': { hash: DASHBOARD },
  'dashboards.delete': { hash: DASHBOARD },
};
