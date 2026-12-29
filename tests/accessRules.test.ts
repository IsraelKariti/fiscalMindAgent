import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { accessChangeAlerts, refuseAccessChange, refuseActivation, refuseNewPerson, type ChosenAccess, type PersonAccess } from '../src/api/accessRules.js';
import { PRESET_SEES_EVERYTHING } from '../src/api/permissions/catalog.js';
import { buildPeople, filterPeople, kindsOf, type PeopleStaffRow, type PeopleUserRow } from '../src/api/peopleList.js';

// openspec `granular-permissions` and `explicit-admin-mark`, capability
// `user-permissions`: which changes of a person's access are refused, and the
// list of the permissions screen.

const person = (over: Partial<PersonAccess> = {}): PersonAccess => ({ fullAdmin: false, accountant: false, staff: false, ...over });
const rows = (...permissions: string[]): ChosenAccess => ({ admin: true, fullAdmin: false, permissions });
const FULL: ChosenAccess = { admin: true, fullAdmin: true, permissions: [] };
/** An admin with no permission yet. */
const NONE = rows();
/** Not an admin. */
const REMOVED: ChosenAccess = { admin: false, fullAdmin: false, permissions: [] };
const change = (target: PersonAccess, to: ChosenAccess, over: { self?: boolean; fullAdminCount?: number } = {}) =>
  refuseAccessChange({
    actorUserId: 'actor',
    targetUserId: over.self ? 'actor' : 'target',
    target,
    to,
    fullAdminCount: over.fullAdminCount ?? 2,
  });

describe('refuseAccessChange', () => {
  it('accepts rows for a plain person and for an activated accountant', () => {
    assert.equal(change(person(), rows('screen.usage')), null);
    assert.equal(change(person({ accountant: true }), rows('screen.accountants', 'view_as.start')), null);
    assert.equal(change(person({ accountant: true }), NONE), null);
  });

  it('refuses the full level for an activated accountant, and accepts it for a plain person', () => {
    assert.equal(change(person({ accountant: true }), FULL), 'accountant_account');
    assert.equal(change(person(), FULL), null);
  });

  it('refuses any admin access for a staff address, also an admin with no permission, and accepts taking it away from one', () => {
    assert.equal(change(person({ staff: true }), rows('screen.usage')), 'staff_address');
    assert.equal(change(person({ staff: true }), FULL), 'staff_address');
    assert.equal(change(person({ staff: true }), NONE), 'staff_address');
    assert.equal(change(person({ staff: true }), REMOVED), null);
  });

  it('accepts an admin with no permission, and removing an admin', () => {
    assert.equal(change(person(), NONE), null);
    assert.equal(change(person({ accountant: true }), NONE), null);
    assert.equal(change(person(), REMOVED), null);
    assert.equal(change(person({ accountant: true }), REMOVED), null);
  });

  it('refuses a permission or the full level for a person who is not an admin', () => {
    assert.equal(change(person(), { admin: false, fullAdmin: false, permissions: ['screen.usage'] }), 'not_admin');
    assert.equal(change(person(), { admin: false, fullAdmin: true, permissions: [] }), 'not_admin');
  });

  it('refuses a change of his own access, whatever it is', () => {
    assert.equal(change(person({ fullAdmin: true }), NONE, { self: true }), 'own_level');
    assert.equal(change(person({ fullAdmin: true }), FULL, { self: true }), 'own_level');
  });

  it('refuses lowering the last full admin, and accepts it while another one exists', () => {
    assert.equal(change(person({ fullAdmin: true }), NONE, { fullAdminCount: 1 }), 'last_full_admin');
    assert.equal(change(person({ fullAdmin: true }), REMOVED, { fullAdminCount: 1 }), 'last_full_admin');
    assert.equal(change(person({ fullAdmin: true }), REMOVED, { fullAdminCount: 2 }), null);
    assert.equal(change(person({ fullAdmin: true }), rows('screen.usage'), { fullAdminCount: 1 }), 'last_full_admin');
    assert.equal(change(person({ fullAdmin: true }), rows('screen.usage'), { fullAdminCount: 2 }), null);
    assert.equal(change(person({ fullAdmin: true }), FULL, { fullAdminCount: 1 }), null, 'nothing is lowered');
  });

  it('refuses a row the list does not know, and a set that misses a row it needs', () => {
    assert.equal(change(person(), rows('screen.usage', 'no.such.row')), 'unknown_permission');
    assert.equal(change(person(), rows('view_as.start')), 'missing_requirement');
    assert.equal(change(person(), rows('screen.accountants', 'view_as.start', 'ws.client.delete')), 'missing_requirement');
    assert.equal(change(person(), rows('screen.accountants', 'view_as.start', 'see.clients', 'ws.client.delete')), null);
    assert.equal(change(person(), rows('wa.release')), 'missing_requirement');
    assert.equal(change(person(), rows('wa.release', 'screen.twilio')), null);
  });

  it('does not look at the rows when the full level is chosen', () => {
    assert.equal(change(person(), { admin: true, fullAdmin: true, permissions: ['no.such.row', 'view_as.start'] }), null);
  });
});

describe('accessChangeAlerts', () => {
  const preset = [...PRESET_SEES_EVERYTHING];

  it('alerts when the full level is given', () => {
    assert.equal(accessChangeAlerts({ fullGiven: true, before: [], after: [] }), true);
    assert.equal(accessChangeAlerts({ fullGiven: true, before: preset, after: [] }), true);
  });

  it('alerts when a person comes to hold every row of "sees everything"', () => {
    assert.equal(accessChangeAlerts({ fullGiven: false, before: [], after: preset }), true);
    assert.equal(accessChangeAlerts({ fullGiven: false, before: preset.slice(1), after: preset }), true, 'the last row of the set');
    assert.equal(accessChangeAlerts({ fullGiven: false, before: ['ws.client.delete'], after: [...preset, 'ws.client.delete'] }), true);
  });

  it('does not alert for rows given one by one, for a person who already saw everything, or for rows taken away', () => {
    assert.equal(accessChangeAlerts({ fullGiven: false, before: [], after: ['screen.accountants', 'view_as.start', 'see.clients', 'see.conversation'] }), false);
    assert.equal(accessChangeAlerts({ fullGiven: false, before: preset, after: [...preset, 'ws.client.delete'] }), false);
    assert.equal(accessChangeAlerts({ fullGiven: false, before: preset, after: preset.slice(1) }), false);
    assert.equal(accessChangeAlerts({ fullGiven: false, before: preset, after: [] }), false);
    assert.equal(accessChangeAlerts({ fullGiven: false, before: [], after: preset.slice(1) }), false, 'one row short of the set');
  });
});

describe('refuseActivation', () => {
  it('refuses a full admin and a staff address, and accepts everyone else', () => {
    assert.equal(refuseActivation({ fullAdmin: true, staff: false }), 'full_admin');
    assert.equal(refuseActivation({ fullAdmin: false, staff: true }), 'staff_address');
    assert.equal(refuseActivation({ fullAdmin: false, staff: false }), null);
  });
});

describe('refuseNewPerson', () => {
  const add = (over: Partial<{ admin: boolean; staff: boolean; accountant: boolean; to: ChosenAccess }>) =>
    refuseNewPerson({ admin: false, staff: false, accountant: false, to: rows('screen.usage'), ...over });

  it('accepts rows, the full level, and an admin with no permission yet', () => {
    assert.equal(add({}), null);
    assert.equal(add({ to: FULL }), null);
    assert.equal(add({ to: NONE }), null);
  });

  it('accepts an activated accountant, with rows or with none, and refuses the full level for him', () => {
    assert.equal(add({ accountant: true }), null);
    assert.equal(add({ accountant: true, to: NONE }), null);
    assert.equal(add({ accountant: true, to: FULL }), 'accountant_account');
  });

  it('refuses a person who is already an admin, and an address on a staff list', () => {
    assert.equal(add({ admin: true }), 'already_listed');
    assert.equal(add({ admin: true, accountant: true, to: NONE }), 'already_listed');
    assert.equal(add({ staff: true }), 'staff_address');
    assert.equal(add({ staff: true, to: NONE }), 'staff_address');
  });

  it('always makes an admin: a request for a person who is not one is refused', () => {
    assert.equal(add({ to: REMOVED }), 'not_admin');
  });

  it('refuses a row the list does not know and a set that misses a row it needs', () => {
    assert.equal(add({ to: rows('no.such.row') }), 'unknown_permission');
    assert.equal(add({ to: rows('view_as.start') }), 'missing_requirement');
  });
});

describe('the permissions list', () => {
  const user = (over: Partial<PeopleUserRow> & { id: string; email: string }): PeopleUserRow => ({
    name: null,
    hebrew_name: null,
    is_admin: false,
    is_limited_admin: false,
    created_at: '2026-01-01',
    whitelisted: false,
    signed_in: true,
    ...over,
  });
  const users: PeopleUserRow[] = [
    user({ id: 'u-none', email: 'none@x.co' }),
    user({ id: 'u-staff', email: 'staff@x.co', name: 'Staff Member' }),
    user({ id: 'u-acc', email: 'acc@x.co', hebrew_name: 'משרד כהן', whitelisted: true }),
    user({ id: 'u-both', email: 'both@x.co', name: 'Friend', whitelisted: true, signed_in: false, is_limited_admin: true }),
    user({ id: 'u-new', email: 'new-admin@x.co', is_limited_admin: true }),
    user({ id: 'u-full', email: 'owner@x.co', is_admin: true }),
  ];
  const staff: PeopleStaffRow[] = [
    { accountant_user_id: 'u-acc', email: 'staff@x.co', name: 'Staff Member', signed_in: true, created_at: '2026-02-01' },
    { accountant_user_id: 'u-acc', email: 'new-staff@x.co', name: null, signed_in: false, created_at: '2026-02-02' },
  ];
  const instances = [
    { user_id: 'u-both', agent_type: 'annual_report_assistant', enabled: true },
    { user_id: 'u-both', agent_type: 'retired_type', enabled: true },
    { user_id: 'u-acc', agent_type: 'declaration_of_capital', enabled: false },
    { user_id: 'u-none', agent_type: 'declaration_of_capital', enabled: true },
  ];
  const known = new Set(['annual_report_assistant', 'declaration_of_capital']);
  const held = new Map([
    ['u-both', ['view_as.start', 'screen.accountants', 'not.a.row']],
    ['u-full', ['screen.usage']],
    // Rows of a person who was not made an admin open nothing and are not shown.
    ['u-acc', ['screen.usage']],
  ]);
  const people = buildPeople(users, staff, instances, known, held);
  const byEmail = (email: string) => people.find((p) => p.email === email)!;

  it('lists every person once, also a staff address that never signed in', () => {
    assert.equal(people.length, 7);
    const invited = byEmail('new-staff@x.co');
    assert.equal(invited.userId, null);
    assert.equal(invited.key, 'staff:new-staff@x.co');
    assert.equal(invited.signedIn, false);
    assert.deepEqual(invited.staffOf, { userId: 'u-acc', email: 'acc@x.co', name: 'משרד כהן' });
  });

  it('shows both kinds of access of a limited admin who is an accountant, with his rows and his known agent types only', () => {
    const friend = byEmail('both@x.co');
    assert.deepEqual(kindsOf(friend), ['limited', 'accountant']);
    assert.equal(friend.adminLevel, 'limited');
    assert.deepEqual(friend.permissions, ['screen.accountants', 'view_as.start'], 'in the order of the list, a key it does not know left out');
    assert.deepEqual(friend.agents, [{ agentType: 'annual_report_assistant', enabled: true }]);
    assert.equal(friend.signedIn, false);
  });

  it('names the accountant of a staff member and shows no agents for a person who is not activated', () => {
    assert.deepEqual(kindsOf(byEmail('staff@x.co')), ['staff']);
    assert.equal(byEmail('staff@x.co').staffOf?.userId, 'u-acc');
    assert.deepEqual(kindsOf(byEmail('none@x.co')), ['none']);
    assert.deepEqual(byEmail('none@x.co').agents, []);
  });

  it('shows a full admin with no rows of his own, and a person who was not made an admin as no admin, whatever rows are stored', () => {
    assert.equal(byEmail('owner@x.co').adminLevel, 'full');
    assert.deepEqual(byEmail('owner@x.co').permissions, []);
    assert.equal(byEmail('acc@x.co').adminLevel, 'none');
    assert.deepEqual(byEmail('acc@x.co').permissions, []);
  });

  it('shows a person who was made an admin and holds no permission yet as a limited admin', () => {
    assert.equal(byEmail('new-admin@x.co').adminLevel, 'limited');
    assert.deepEqual(byEmail('new-admin@x.co').permissions, []);
    assert.deepEqual(kindsOf(byEmail('new-admin@x.co')), ['limited']);
  });

  it('lists the admins only for the permissions screen: no accountant, no staff address, no person with no access', () => {
    assert.deepEqual(filterPeople(people, { adminsOnly: true }).map((p) => p.email), ['owner@x.co', 'both@x.co', 'new-admin@x.co']);
    assert.deepEqual(filterPeople(people, { adminsOnly: true, kind: 'limited' }).map((p) => p.email), ['both@x.co', 'new-admin@x.co']);
    assert.deepEqual(filterPeople(people, { adminsOnly: true, kind: 'full' }).map((p) => p.email), ['owner@x.co']);
    assert.deepEqual(filterPeople(people, { adminsOnly: true, q: 'acc@' }), []);
  });

  it('orders by kind of access: full admins, limited admins, accountants, staff, no access', () => {
    assert.deepEqual(
      people.map((p) => p.email),
      ['owner@x.co', 'both@x.co', 'new-admin@x.co', 'acc@x.co', 'new-staff@x.co', 'staff@x.co', 'none@x.co'],
    );
  });

  it('filters by kind of access and searches the name and the email in any casing', () => {
    assert.deepEqual(filterPeople(people, { kind: 'limited' }).map((p) => p.email), ['both@x.co', 'new-admin@x.co']);
    assert.deepEqual(filterPeople(people, { kind: 'accountant' }).map((p) => p.email), ['both@x.co', 'acc@x.co']);
    assert.deepEqual(filterPeople(people, { kind: 'staff' }).map((p) => p.email), ['new-staff@x.co', 'staff@x.co']);
    assert.deepEqual(filterPeople(people, { q: 'FRIEND' }).map((p) => p.email), ['both@x.co']);
    assert.deepEqual(filterPeople(people, { q: 'כהן' }).map((p) => p.email), ['acc@x.co']);
    assert.deepEqual(filterPeople(people, { q: 'owner@', kind: 'limited' }), []);
  });
});
