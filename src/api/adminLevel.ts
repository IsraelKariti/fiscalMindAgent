/**
 * The admin level of a person (openspec `admin-viewer-permissions`), derived
 * from the two flags of the users row: `full` = users.is_admin (sees and
 * changes everything), `viewer` = users.is_admin_viewer (the read-only admin:
 * sees everything, changes nothing), `none` = neither. Pure.
 */
export const ADMIN_LEVELS = ['none', 'viewer', 'full'] as const;
export type AdminLevel = (typeof ADMIN_LEVELS)[number];

export function adminLevelOf(user: { is_admin: boolean; is_admin_viewer?: boolean } | null | undefined): AdminLevel {
  if (!user) return 'none';
  if (user.is_admin) return 'full';
  return user.is_admin_viewer ? 'viewer' : 'none';
}

/** Whether a change of level gives a person more than he had (none < viewer < full). */
export function isRaise(from: AdminLevel, to: AdminLevel): boolean {
  return ADMIN_LEVELS.indexOf(to) > ADMIN_LEVELS.indexOf(from);
}
