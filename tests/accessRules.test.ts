import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { refuseActivation, refuseLevelChange, refuseNewPerson, type PersonAccess } from '../src/api/accessRules.js';
import { buildPeople, filterPeople, kindsOf, type PeopleStaffRow, type PeopleUserRow } from '../src/api/peopleList.js';

// openspec `admin-viewer-permissions`, capability `user-permissions`: which
// changes of a person's access are refused, and the list of the permissions screen.

const person = (over: Partial<PersonAccess> = {}): PersonAccess => ({ level: 'none', accountant: false, staff: false, ...over });
const change = (target: PersonAccess, to: 'none' | 'viewer' | 'full', over: { self?: boolean; fullAdminCount?: number } = {}) =>
  refuseLevelChange({
    actorUserId: 'actor',
    targetUserId: over.self ? 'actor' : 'target',
    target,
    to,
    fullAdminCount: over.fullAdminCount ?? 2,
  });

describe('refuseLevelChange', () => {
  it('accepts the read-only level for a plain person and for an activated accountant', () => {
    assert.equal(change(person(), 'viewer'), null);
    assert.equal(change(person({ accountant: true }), 'viewer'), null);
  });

  it('accepts the full level for a person who is not an accountant', () => {
    assert.equal(change(person(), 'full'), null);
    assert.equal(change(person({ level: 'viewer' }), 'full'), null);
  });

  it('refuses the full level for an activated accountant', () => {
    assert.equal(change(person({ accountant: true }), 'full'), 'accountant_account');
    assert.equal(change(person({ level: 'viewer', accountant: true }), 'full'), 'accountant_account');
  });

  it('refuses any admin level for a staff address, and still lets one be removed', () => {
    assert.equal(change(person({ staff: true }), 'viewer'), 'staff_address');
    assert.equal(change(person({ staff: true }), 'full'), 'staff_address');
    assert.equal(change(person({ level: 'viewer', staff: true }), 'none'), null);
  });

  it('refuses a change of the actor own level', () => {
    assert.equal(change(person({ level: 'full' }), 'none', { self: true }), 'own_level');
    assert.equal(change(person({ level: 'full' }), 'viewer', { self: true }), 'own_level');
  });

  it('refuses lowering the last full admin, whatever the number of read-only admins', () => {
    assert.equal(change(person({ level: 'full' }), 'none', { fullAdminCount: 1 }), 'last_full_admin');
    assert.equal(change(person({ level: 'full' }), 'viewer', { fullAdminCount: 1 }), 'last_full_admin');
    assert.equal(change(person({ level: 'full' }), 'viewer', { fullAdminCount: 2 }), null);
  });

  it('accepts lowering a read-only admin while one full admin exists', () => {
    assert.equal(change(person({ level: 'viewer', accountant: true }), 'none', { fullAdminCount: 1 }), null);
  });

  it('accepts a change that changes nothing', () => {
    assert.equal(change(person({ level: 'full' }), 'full', { fullAdminCount: 1 }), null);
  });
});

describe('refuseActivation', () => {
  it('accepts a plain person and a read-only admin', () => {
    assert.equal(refuseActivation({ level: 'none', staff: false }), null);
    assert.equal(refuseActivation({ level: 'viewer', staff: false }), null);
  });

  it('refuses a full admin and a staff address', () => {
    assert.equal(refuseActivation({ level: 'full', staff: false }), 'full_admin');
    assert.equal(refuseActivation({ level: 'none', staff: true }), 'staff_address');
  });
});

describe('refuseNewPerson', () => {
  const add = (over: Partial<Parameters<typeof refuseNewPerson>[0]> = {}) =>
    refuseNewPerson({ exists: false, staff: false, level: 'viewer', accountant: false, ...over });

  it('accepts a read-only admin, with and without an accountant account, and an accountant alone', () => {
    assert.equal(add(), null);
    assert.equal(add({ accountant: true }), null);
    assert.equal(add({ level: 'none', accountant: true }), null);
    assert.equal(add({ level: 'full' }), null);
  });

  it('refuses an address that is listed, a staff address, a full admin with an account, and no access at all', () => {
    assert.equal(add({ exists: true }), 'already_listed');
    assert.equal(add({ staff: true }), 'staff_address');
    assert.equal(add({ level: 'full', accountant: true }), 'full_admin');
    assert.equal(add({ level: 'none', accountant: false }), 'nothing_chosen');
  });
});

describe('the permissions list', () => {
  const user = (over: Partial<PeopleUserRow> & { id: string; email: string }): PeopleUserRow => ({
    name: null,
    hebrew_name: null,
    is_admin: false,
    is_admin_viewer: false,
    created_at: '2026-01-01',
    whitelisted: false,
    signed_in: true,
    ...over,
  });
  const users: PeopleUserRow[] = [
    user({ id: 'u-none', email: 'none@x.co' }),
    user({ id: 'u-staff', email: 'staff@x.co', name: 'Staff Member' }),
    user({ id: 'u-acc', email: 'acc@x.co', hebrew_name: 'משרד כהן', whitelisted: true }),
    user({ id: 'u-both', email: 'both@x.co', name: 'Friend', is_admin_viewer: true, whitelisted: true, signed_in: false }),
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
  const people = buildPeople(users, staff, instances, known);
  const byEmail = (email: string) => people.find((p) => p.email === email)!;

  it('lists every person once, also a staff address that never signed in', () => {
    assert.equal(people.length, 6);
    const invited = byEmail('new-staff@x.co');
    assert.equal(invited.userId, null);
    assert.equal(invited.key, 'staff:new-staff@x.co');
    assert.equal(invited.signedIn, false);
    assert.deepEqual(invited.staffOf, { userId: 'u-acc', email: 'acc@x.co', name: 'משרד כהן' });
  });

  it('shows both kinds of access of a read-only admin who is an accountant, with his known agent types only', () => {
    const friend = byEmail('both@x.co');
    assert.deepEqual(kindsOf(friend), ['viewer', 'accountant']);
    assert.deepEqual(friend.agents, [{ agentType: 'annual_report_assistant', enabled: true }]);
    assert.equal(friend.signedIn, false);
  });

  it('names the accountant of a staff member and shows no agents for a person who is not activated', () => {
    assert.deepEqual(kindsOf(byEmail('staff@x.co')), ['staff']);
    assert.equal(byEmail('staff@x.co').staffOf?.userId, 'u-acc');
    assert.deepEqual(kindsOf(byEmail('none@x.co')), ['none']);
    assert.deepEqual(byEmail('none@x.co').agents, []);
  });

  it('orders by kind of access: full admins, read-only admins, accountants, staff, no access', () => {
    assert.deepEqual(
      people.map((p) => p.email),
      ['owner@x.co', 'both@x.co', 'acc@x.co', 'new-staff@x.co', 'staff@x.co', 'none@x.co'],
    );
  });

  it('filters by kind of access and searches the name and the email in any casing', () => {
    assert.deepEqual(filterPeople(people, { kind: 'viewer' }).map((p) => p.email), ['both@x.co']);
    assert.deepEqual(filterPeople(people, { kind: 'accountant' }).map((p) => p.email), ['both@x.co', 'acc@x.co']);
    assert.deepEqual(filterPeople(people, { kind: 'staff' }).map((p) => p.email), ['new-staff@x.co', 'staff@x.co']);
    assert.deepEqual(filterPeople(people, { q: 'FRIEND' }).map((p) => p.email), ['both@x.co']);
    assert.deepEqual(filterPeople(people, { q: 'כהן' }).map((p) => p.email), ['acc@x.co']);
    assert.deepEqual(filterPeople(people, { q: 'owner@', kind: 'viewer' }), []);
  });
});
