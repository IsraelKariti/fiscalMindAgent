import { adminLevelOf, type AdminLevel } from './adminLevel.js';
import { PERMISSION_KEYS } from './permissions/catalog.js';

/**
 * The list behind the admin permissions screen (openspec
 * `granular-permissions` and `explicit-admin-mark`, capability
 * `user-permissions`): one entry per person the platform knows, with every
 * kind of access the person holds. The screen lists the admins only
 * (`adminsOnly` of filterPeople); the page of one person reads any person.
 * Pure rules over rows already read, so the handler stays a thin
 * read-and-serialize.
 */

/** The fields of a users row the list needs (users.listAll). */
export interface PeopleUserRow {
  id: string;
  email: string;
  name: string | null;
  hebrew_name: string | null;
  is_admin: boolean;
  is_limited_admin: boolean;
  created_at: string | Date;
  whitelisted: boolean;
  signed_in: boolean;
}

/** One staff row (accountantStaff.listAllWithNames). */
export interface PeopleStaffRow {
  accountant_user_id: string;
  email: string;
  name: string | null;
  signed_in: boolean;
  created_at: string | Date;
}

/** One agent instance (agentInstances.listAllWithClientCounts). */
export interface PeopleInstanceRow {
  user_id: string;
  agent_type: string;
  enabled: boolean;
}

export const PERSON_KINDS = ['full', 'limited', 'accountant', 'staff', 'none'] as const;
export type PersonKind = (typeof PERSON_KINDS)[number];

export interface Person {
  /** Stable key of the card: the user id, or `staff:<email>` for a staff address that never signed in. */
  key: string;
  userId: string | null;
  email: string;
  name: string | null;
  hebrewName: string | null;
  signedIn: boolean;
  adminLevel: AdminLevel;
  /** The permissions a limited admin holds, in the order of the catalog, none when he has none yet (empty for everyone else: a full admin holds all, a person who is not an admin holds none). */
  permissions: string[];
  /** Activated accountant. */
  accountant: boolean;
  /** The agent types of the accountant, enabled or not (types the platform no longer has are left out). */
  agents: { agentType: string; enabled: boolean }[];
  /** The accountant whose staff list holds this address. */
  staffOf: { userId: string; email: string; name: string | null } | null;
  createdAt: string | Date;
}

/** Every person: users first, then staff addresses that have no users row yet. */
export function buildPeople(
  userRows: PeopleUserRow[],
  staffRows: PeopleStaffRow[],
  instanceRows: PeopleInstanceRow[],
  knownAgentTypes: ReadonlySet<string>,
  permissionsByUser: ReadonlyMap<string, readonly string[]> = new Map(),
): Person[] {
  const usersById = new Map(userRows.map((u) => [u.id, u]));
  const staffByEmail = new Map(staffRows.map((s) => [s.email.toLowerCase(), s]));
  const agentsByUser = new Map<string, { agentType: string; enabled: boolean }[]>();
  for (const instance of instanceRows) {
    if (!knownAgentTypes.has(instance.agent_type)) continue;
    const entries = agentsByUser.get(instance.user_id) ?? [];
    entries.push({ agentType: instance.agent_type, enabled: instance.enabled });
    agentsByUser.set(instance.user_id, entries);
  }
  const staffOf = (row: PeopleStaffRow | undefined): Person['staffOf'] => {
    const accountant = row ? usersById.get(row.accountant_user_id) : undefined;
    return accountant ? { userId: accountant.id, email: accountant.email, name: accountant.hebrew_name ?? accountant.name } : null;
  };

  const rowsOf = (u: PeopleUserRow): string[] => {
    if (u.is_admin || !u.is_limited_admin) return [];
    const held = new Set(permissionsByUser.get(u.id) ?? []);
    return PERMISSION_KEYS.filter((key) => held.has(key));
  };
  const people: Person[] = userRows.map((u) => ({
    key: u.id,
    userId: u.id,
    email: u.email,
    name: u.name,
    hebrewName: u.hebrew_name,
    signedIn: u.signed_in,
    adminLevel: adminLevelOf({ isAdmin: u.is_admin, isLimitedAdmin: u.is_limited_admin }),
    permissions: rowsOf(u),
    accountant: u.whitelisted,
    agents: u.whitelisted ? (agentsByUser.get(u.id) ?? []) : [],
    staffOf: staffOf(staffByEmail.get(u.email.toLowerCase())),
    createdAt: u.created_at,
  }));
  const userEmails = new Set(userRows.map((u) => u.email.toLowerCase()));
  for (const row of staffRows) {
    if (userEmails.has(row.email.toLowerCase())) continue;
    people.push({
      key: `staff:${row.email.toLowerCase()}`,
      userId: null,
      email: row.email,
      name: row.name,
      hebrewName: null,
      signedIn: false,
      adminLevel: 'none',
      permissions: [],
      accountant: false,
      agents: [],
      staffOf: staffOf(row),
      createdAt: row.created_at,
    });
  }
  return people.sort(byKindThenEmail);
}

/** Every kind of access the person holds; `none` alone when he holds nothing. */
export function kindsOf(person: Person): PersonKind[] {
  const kinds: PersonKind[] = [];
  if (person.adminLevel === 'full') kinds.push('full');
  if (person.adminLevel === 'limited') kinds.push('limited');
  if (person.accountant) kinds.push('accountant');
  if (person.staffOf) kinds.push('staff');
  return kinds.length > 0 ? kinds : ['none'];
}

function byKindThenEmail(a: Person, b: Person): number {
  const rank = (p: Person): number => PERSON_KINDS.indexOf(kindsOf(p)[0]!);
  return rank(a) - rank(b) || a.email.localeCompare(b.email);
}

/** The kinds the permissions screen filters by: it lists admins only. */
export const ADMIN_KINDS = ['full', 'limited'] as const satisfies readonly PersonKind[];

/** The people that match the search text (name or email, any casing) and the kind filter; with `adminsOnly`, the admins among them. */
export function filterPeople(people: Person[], opts: { q?: string; kind?: PersonKind; adminsOnly?: boolean }): Person[] {
  const q = (opts.q ?? '').trim().toLowerCase();
  return people.filter((p) => {
    if (opts.adminsOnly && p.adminLevel === 'none') return false;
    if (opts.kind && !kindsOf(p).includes(opts.kind)) return false;
    if (!q) return true;
    return [p.email, p.name ?? '', p.hebrewName ?? ''].some((text) => text.toLowerCase().includes(q));
  });
}
