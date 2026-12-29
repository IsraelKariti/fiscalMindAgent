/**
 * The admin level of a person (openspec `granular-permissions`,
 * `explicit-admin-mark`): `full` = users.is_admin (sees and changes
 * everything), `limited` = a person a full admin made an admin
 * (users.is_limited_admin), whether he holds permissions or none yet
 * (user_permissions; the list is permissions/catalog.ts), `none` = neither.
 * The rows a person holds never decide the level. Pure.
 */
export const ADMIN_LEVELS = ['none', 'limited', 'full'] as const;
export type AdminLevel = (typeof ADMIN_LEVELS)[number];

export function adminLevelOf(access: { isAdmin: boolean; isLimitedAdmin: boolean } | null | undefined): AdminLevel {
  if (!access) return 'none';
  if (access.isAdmin) return 'full';
  return access.isLimitedAdmin ? 'limited' : 'none';
}
