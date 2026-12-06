import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { groupStaffByAccountant, isStaffViewer } from '../src/api/adminRoster.js';

// Who is a row of the admin accountants list and who is a team member of one
// (openspec `accountant-staff-access`).
describe('isStaffViewer', () => {
  it('is true for a user on a staff list who is not an activated accountant', () => {
    assert.equal(isStaffViewer({ whitelisted: false, staff_of_email: 'boss@firm.co.il' }), true);
  });

  it('is false for a waiting user on no staff list', () => {
    assert.equal(isStaffViewer({ whitelisted: false, staff_of_email: null }), false);
  });

  it('is false for an activated accountant, even with a leftover staff row', () => {
    assert.equal(isStaffViewer({ whitelisted: true, staff_of_email: null }), false);
    assert.equal(isStaffViewer({ whitelisted: true, staff_of_email: 'boss@firm.co.il' }), false);
  });
});

describe('groupStaffByAccountant', () => {
  const rows = [
    { id: 's1', accountant_user_id: 'a1', email: 'dana@firm.co.il', name: 'Dana', signed_in: true, created_at: '2026-01-01' },
    { id: 's2', accountant_user_id: 'a2', email: 'noa@other.co.il', name: null, signed_in: false, created_at: '2026-01-02' },
    { id: 's3', accountant_user_id: 'a1', email: 'new@firm.co.il', name: null, signed_in: false, created_at: '2026-01-03' },
  ];

  it('puts each staff row under its accountant, keeping the order', () => {
    const grouped = groupStaffByAccountant(rows);
    assert.deepEqual(
      grouped.get('a1')!.map((s) => s.email),
      ['dana@firm.co.il', 'new@firm.co.il'],
    );
    assert.deepEqual(
      grouped.get('a2')!.map((s) => s.email),
      ['noa@other.co.il'],
    );
  });

  it('keeps an address that never signed in, with no name', () => {
    const entry = groupStaffByAccountant(rows).get('a1')![1];
    assert.deepEqual(entry, { id: 's3', email: 'new@firm.co.il', name: null, signedIn: false, createdAt: '2026-01-03' });
  });

  it('has no entry for an accountant without staff', () => {
    assert.equal(groupStaffByAccountant(rows).get('a3'), undefined);
  });
});
