/**
 * Who is a row in the admin accountants list and who is a team member of one
 * (openspec `accountant-staff-access`). Pure rules over rows already read, so
 * the handler stays a thin read-and-serialize.
 */

/** The fields of a user row that decide whether it is a staff viewer. */
export interface RosterUser {
  whitelisted: boolean;
  staff_of_email: string | null;
}

/** One staff row as read for the admin panel (accountantStaff.listAllWithNames). */
export interface RosterStaffRow {
  id: string;
  accountant_user_id: string;
  email: string;
  name: string | null;
  signed_in: boolean;
  created_at: string | Date;
}

/** One team member as the admin panel receives it. */
export interface RosterStaffEntry {
  id: string;
  email: string;
  name: string | null;
  signedIn: boolean;
  createdAt: string | Date;
}

/**
 * A staff viewer: on an accountant's staff list and not an activated
 * accountant. Such a user is shown inside their accountant's team, never as
 * a row of the accountants list.
 */
export function isStaffViewer(user: RosterUser): boolean {
  return user.staff_of_email !== null && !user.whitelisted;
}

/** Each accountant's team, keyed by the accountant's user id, in the order the rows came (oldest first). */
export function groupStaffByAccountant(rows: RosterStaffRow[]): Map<string, RosterStaffEntry[]> {
  const byAccountant = new Map<string, RosterStaffEntry[]>();
  for (const row of rows) {
    const entries = byAccountant.get(row.accountant_user_id) ?? [];
    entries.push({ id: row.id, email: row.email, name: row.name, signedIn: row.signed_in, createdAt: row.created_at });
    byAccountant.set(row.accountant_user_id, entries);
  }
  return byAccountant;
}
