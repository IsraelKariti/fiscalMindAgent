import type { AdminLevel } from '../api/adminLevel.js';

/**
 * Whether a person may replace the file of a dashboard or delete it (openspec
 * `admin-dashboards`, "A dashboard is deleted from its screen" and the push
 * API). The one place that holds the rule: the replace route, the delete route
 * and the card reply of the screens all ask here.
 *
 *   - a full admin: every dashboard;
 *   - a limited admin: a dashboard he created, while he holds
 *     `dashboards.create`;
 *   - anyone else: none.
 *
 * A dashboard whose creator's account was removed has no creator
 * (`created_by` NULL), so only a full admin changes it.
 */
export interface DashboardViewer {
  userId: string | undefined;
  level: AdminLevel | undefined;
  permissions: ReadonlySet<string> | undefined;
}

export function mayChangeDashboard(viewer: DashboardViewer, dashboard: { created_by: string | null }): boolean {
  if (viewer.level === 'full') return true;
  if (viewer.level !== 'limited') return false;
  if (viewer.permissions?.has('dashboards.create') !== true) return false;
  return viewer.userId !== undefined && dashboard.created_by !== null && dashboard.created_by === viewer.userId;
}
