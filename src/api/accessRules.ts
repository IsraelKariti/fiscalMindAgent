import { PRESET_SEES_EVERYTHING, brokenRequires, isPermissionKey } from './permissions/catalog.js';

/**
 * Which changes of a person's access are refused (openspec
 * `granular-permissions`, capability `user-permissions`). Pure: the handlers of
 * adminAccess.ts and admin.ts read the facts and ask here.
 *
 * The kinds of access a person can hold: admin access (none, a limited admin
 * with a set of permissions, or a full admin), an accountant account
 * (activated or not), staff of one accountant. Allowed together: a limited
 * admin with an accountant account. Not allowed: a full admin with an
 * accountant account, and a staff member with any admin access or with an
 * accountant account.
 *
 * A person is an admin only when a full admin made him one (openspec
 * `explicit-admin-mark`): a limited admin can hold no permission yet, and a
 * person who is not an admin holds none.
 */
export type AccessRefusal =
  | 'own_level'
  | 'last_full_admin'
  | 'accountant_account'
  | 'full_admin'
  | 'staff_address'
  | 'already_listed'
  | 'unknown_permission'
  | 'missing_requirement'
  | 'not_admin';

/** The wording of each refusal (the SPA shows its own Hebrew text by the code). */
export const ACCESS_REFUSAL_TEXT: Record<AccessRefusal, string> = {
  own_level: 'You cannot change your own admin access.',
  last_full_admin: 'Cannot lower the last full admin.',
  accountant_account: 'This person is an activated accountant: deactivate the accountant account first.',
  full_admin: 'A full admin cannot be an accountant.',
  staff_address: "This address is on an accountant's staff list.",
  already_listed: 'This person is already an admin: change the access on his page.',
  unknown_permission: 'The list holds a permission the platform does not know.',
  missing_requirement: 'A permission is chosen without the permission it needs.',
  not_admin: 'A person who is not an admin holds no permission: make him an admin first.',
};

export interface PersonAccess {
  fullAdmin: boolean;
  /** Activated accountant (a row in whitelisted_emails). */
  accountant: boolean;
  /** The address is on an accountant's staff list. */
  staff: boolean;
}

/**
 * The admin access a full admin chose for a person: not an admin (then no
 * full level and no permission), a limited admin with a set of permissions
 * that can be empty, or the full level (the permissions are then ignored).
 */
export interface ChosenAccess {
  admin: boolean;
  fullAdmin: boolean;
  permissions: readonly string[];
}

function refuseChosen(to: ChosenAccess): AccessRefusal | null {
  if (!to.admin) return to.fullAdmin || to.permissions.length > 0 ? 'not_admin' : null;
  if (to.fullAdmin) return null;
  if (!to.permissions.every(isPermissionKey)) return 'unknown_permission';
  if (brokenRequires(to.permissions).length > 0) return 'missing_requirement';
  return null;
}

/** Saving the admin access of an existing person. Null = allowed. */
export function refuseAccessChange(args: {
  actorUserId: string;
  targetUserId: string;
  target: PersonAccess;
  to: ChosenAccess;
  fullAdminCount: number;
}): AccessRefusal | null {
  const { target, to } = args;
  if (args.targetUserId === args.actorUserId) return 'own_level';
  const chosen = refuseChosen(to);
  if (chosen) return chosen;
  if (target.fullAdmin && !to.fullAdmin && args.fullAdminCount <= 1) return 'last_full_admin';
  if (to.admin && target.staff) return 'staff_address';
  if (to.fullAdmin && !target.fullAdmin && target.accountant) return 'accountant_account';
  return null;
}

/** Activating the accountant account of an address. Null = allowed. */
export function refuseActivation(target: Pick<PersonAccess, 'fullAdmin' | 'staff'>): AccessRefusal | null {
  if (target.fullAdmin) return 'full_admin';
  if (target.staff) return 'staff_address';
  return null;
}

/**
 * Making an admin of an address from the add form, with a chosen access. Null
 * = allowed. The address may be new or belong to a person who already has an
 * account, also an activated accountant; the admin may start with no
 * permission, and the rows are then chosen on his page. Refused: a person who
 * is already an admin, a staff address, and the full level for an activated
 * accountant. Adding never creates or changes an accountant account.
 */
export function refuseNewPerson(args: { admin: boolean; staff: boolean; accountant: boolean; to: ChosenAccess }): AccessRefusal | null {
  if (args.admin) return 'already_listed';
  if (args.staff) return 'staff_address';
  const chosen = refuseChosen(args.to);
  if (chosen) return chosen;
  if (!args.to.admin) return 'not_admin';
  if (args.to.fullAdmin && args.accountant) return 'accountant_account';
  return null;
}

/** Whether a set of rows holds every row of "sees everything, changes nothing". */
function seesEverything(rows: Iterable<string>): boolean {
  const held = new Set(rows);
  return [...PRESET_SEES_EVERYTHING].every((key) => held.has(key));
}

/**
 * Whether a change of access alerts the full admins (a critical audit entry).
 * Two changes do: the full level is given, and the person now holds every row
 * of "sees everything, changes nothing" and did not before. Any other change,
 * also a row that is given, is recorded as a warning and alerts nobody: the
 * page of a person saves each switch on its own, and the owner chose not to get
 * an alert per switch (2026-12-28).
 */
export function accessChangeAlerts(args: { fullGiven: boolean; before: Iterable<string>; after: Iterable<string> }): boolean {
  if (args.fullGiven) return true;
  return seesEverything(args.after) && !seesEverything(args.before);
}
