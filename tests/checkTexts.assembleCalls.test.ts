import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assembleCalls, type ParsedToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';
import { checkOfRefusal } from '../src/agents/shared/checkFailure.js';

// openspec `code-gates`, "A failed code check of the planner stage is known by its id": every refusal these tests
// read came out of the real flow, so each must resolve to the check that wrote it.
const fromACheck = (text: string): string => {
  assert.notEqual(checkOfRefusal(text), null, `no check is noted for the refusal: ${text}`);
  return text;
};

// The pinned refusal texts of the rules that hold between the calls of one
// checklist unit (assembleCalls; openspec change `agent-code-checks-tab`).
// The model reads these as the refusal of the unit, so not one character may
// change when the rules move to their own files.

const call = (name: ParsedToolCall['name'], args: Record<string, unknown>): ParsedToolCall => ({ name, args });
const messageOf = (calls: ParsedToolCall[]): string | null => {
  try {
    assembleCalls(calls);
    return null;
  } catch (err) {
    return fromACheck((err as Error).message);
  }
};
const required = (id: string) => call('set_required', { document_id: id, resolution: 'required', evidence_message_id: 'm1', evidence_quote: 'q' });
const cost = (args: Record<string, unknown>) => call('state_cost', { document_id: '', instance_name: '', amount: 100, currency: 'ILS', evidence_message_id: 'm1', evidence_quote: 'q', ...args });
const vehicle = (args: Record<string, unknown>) =>
  call('state_vehicle', { document_id: '', instance_name: '', manufacturer: '', model: '', production_year: 0, license_plate: '', purchase_cost: 0, currency: '', evidence_message_id: 'm1', evidence_quote: 'q', ...args });

describe('pinned refusal texts of assembleCalls', () => {
  it('set_required twice for one row', () => {
    assert.equal(messageOf([required('doc-1'), required('doc-1')]), 'set_required was called twice for document doc-1 in this turn — resolve each row once');
    assert.equal(messageOf([required('doc-1'), required('doc-2')]), null);
  });

  it('a statement names exactly one target', () => {
    const cost1 = 'state_cost names exactly one target: document_id for an existing item, or instance_name for an item added in this turn';
    const vehicle1 = 'state_vehicle names exactly one target: document_id for an existing item, or instance_name for an item added in this turn';
    assert.equal(messageOf([cost({})]), cost1);
    assert.equal(messageOf([cost({ document_id: 'doc-1', instance_name: 'דירה' })]), cost1);
    assert.equal(messageOf([vehicle({})]), vehicle1);
    assert.equal(messageOf([vehicle({ document_id: 'doc-1', instance_name: 'רכב' })]), vehicle1);
    assert.equal(messageOf([cost({ document_id: 'doc-1' })]), null);
    assert.equal(messageOf([vehicle({ document_id: 'doc-1' })]), null);
  });

  it('a statement on an instance that no add_instance call of the turn adds', () => {
    assert.equal(
      messageOf([cost({ instance_name: ' אין כזה ' })]),
      'state_cost names instance "אין כזה" but no add_instance call of this turn has that name — use the exact name of the add_instance call of the same turn, or the document id an earlier turn\'s add_instance result returned',
    );
    assert.equal(
      messageOf([vehicle({ instance_name: 'רכב' })]),
      'state_vehicle names instance "רכב" but no add_instance call of this turn has that name — use the exact name of the add_instance call of the same turn, or the document id an earlier turn\'s add_instance result returned',
    );
  });

  it('which rule answers first: the row resolved twice, then the cost statement, then the vehicle statement', () => {
    assert.equal(
      messageOf([vehicle({}), cost({}), required('doc-1'), required('doc-1')]),
      'set_required was called twice for document doc-1 in this turn — resolve each row once',
    );
    assert.equal(messageOf([vehicle({}), cost({})]), 'state_cost names exactly one target: document_id for an existing item, or instance_name for an item added in this turn');
  });
});
