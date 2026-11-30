import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { goalTransitionAfterChange, isListSettled, isSettledStatus } from '../src/agents/declarationOfCapital/goalCompletion.js';
import type { DocumentStatus } from '../src/db/types.js';

// openspec `declaration-completion`: the goal completes when the list is settled, with no confirmation from the client.
const rows = (...statuses: DocumentStatus[]) => statuses.map((status) => ({ status }));

describe('goal completion on a settled list', () => {
  it('approved, stated, not_required and retired are settled; every other status is open', () => {
    for (const s of ['approved', 'stated', 'not_required', 'retired'] as const) assert.equal(isSettledStatus(s), true, s);
    for (const s of ['unresolved', 'pending', 'claimed', 'collected'] as const) assert.equal(isSettledStatus(s), false, s);
  });

  it('a list is settled only when it has rows and every row is settled', () => {
    assert.equal(isListSettled(rows('approved', 'stated', 'not_required', 'retired')), true);
    assert.equal(isListSettled(rows('approved', 'collected')), false);
    assert.equal(isListSettled([]), false);
  });

  it("the accountant settling the last item completes the goal, with nothing stored about the client's confirmation", () => {
    assert.equal(goalTransitionAfterChange(rows('approved', 'not_required'), 'pending'), 'complete');
    assert.equal(goalTransitionAfterChange(rows('approved', 'pending'), 'pending'), 'none');
  });

  it('reopening an item on a complete client reopens the goal; a settled complete client stays as it is', () => {
    assert.equal(goalTransitionAfterChange(rows('approved', 'pending'), 'complete'), 'reopen');
    assert.equal(goalTransitionAfterChange(rows('approved', 'retired'), 'complete'), 'none');
  });
});
