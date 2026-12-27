import type { AdminLevel } from './adminLevel.js';

/**
 * Which changes of a person's access are refused (openspec
 * `admin-viewer-permissions`, capability `user-permissions`). Pure: the
 * handlers of peopleAdmin.ts and admin.ts read the facts and ask here.
 *
 * The kinds of access a person can hold: an admin level (none, read-only
 * admin, full admin), an accountant account (activated or not), staff of one
 * accountant. Allowed together: a read-only admin with an accountant account.
 * Not allowed: a full admin with an accountant account, and a staff member
 * with an admin level or with an accountant account.
 */
export type AccessRefusal =
  | 'own_level'
  | 'last_full_admin'
  | 'accountant_account'
  | 'full_admin'
  | 'staff_address'
  | 'nothing_chosen'
  | 'already_listed';

/** The wording of each refusal (the SPA shows its own Hebrew text by the code). */
export const ACCESS_REFUSAL_TEXT: Record<AccessRefusal, string> = {
  own_level: 'You cannot change your own admin access.',
  last_full_admin: 'Cannot lower the last full admin.',
  accountant_account: 'This person is an activated accountant: deactivate the accountant account first.',
  full_admin: 'A full admin cannot be an accountant.',
  staff_address: "This address is on an accountant's staff list.",
  nothing_chosen: 'Choose at least one kind of access.',
  already_listed: 'This address is already listed: change the access on its card.',
};

export interface PersonAccess {
  level: AdminLevel;
  /** Activated accountant (a row in whitelisted_emails). */
  accountant: boolean;
  /** The address is on an accountant's staff list. */
  staff: boolean;
}

/** Setting the admin level of an existing person. Null = allowed (also when nothing changes). */
export function refuseLevelChange(args: {
  actorUserId: string;
  targetUserId: string;
  target: PersonAccess;
  to: AdminLevel;
  fullAdminCount: number;
}): AccessRefusal | null {
  const { target, to } = args;
  if (args.targetUserId === args.actorUserId) return 'own_level';
  if (target.level === to) return null;
  if (target.level === 'full' && args.fullAdminCount <= 1) return 'last_full_admin';
  if (to !== 'none' && target.staff) return 'staff_address';
  if (to === 'full' && target.accountant) return 'accountant_account';
  return null;
}

/** Activating the accountant account of an address. Null = allowed. */
export function refuseActivation(target: Pick<PersonAccess, 'level' | 'staff'>): AccessRefusal | null {
  if (target.level === 'full') return 'full_admin';
  if (target.staff) return 'staff_address';
  return null;
}

/** Adding a person by email with a chosen access. Null = allowed. */
export function refuseNewPerson(args: { exists: boolean; staff: boolean; level: AdminLevel; accountant: boolean }): AccessRefusal | null {
  if (args.exists) return 'already_listed';
  if (args.staff) return 'staff_address';
  if (args.level === 'full' && args.accountant) return 'full_admin';
  if (args.level === 'none' && !args.accountant) return 'nothing_chosen';
  return null;
}
