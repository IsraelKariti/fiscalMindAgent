/**
 * The admin level of a person (openspec `granular-permissions`), derived:
 * `full` = users.is_admin (sees and changes everything), `limited` = not a
 * full admin and holds at least one permission (user_permissions; the list is
 * permissions/catalog.ts), `none` = neither. Pure.
 */
export const ADMIN_LEVELS = ['none', 'limited', 'full'] as const;
export type AdminLevel = (typeof ADMIN_LEVELS)[number];

export function adminLevelOf(access: { isAdmin: boolean; permissions: readonly string[] } | null | undefined): AdminLevel {
  if (!access) return 'none';
  if (access.isAdmin) return 'full';
  return access.permissions.length > 0 ? 'limited' : 'none';
}
