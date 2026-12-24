import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { CHECK_FAILURE_NOTES, REFUSAL_TEXT_LIMIT, checkOfRefusal, failed, forgetCheckFailures } from '../src/agents/shared/checkFailure.js';
import { instancesAtLeastOne } from '../src/agents/declarationOfCapital/checks/planner/instancesAtLeastOne.js';
import { tieCompaniesAgree } from '../src/agents/declarationOfCapital/checks/planner/tieCompaniesAgree.js';
import { toolIsOffered } from '../src/agents/declarationOfCapital/checks/planner/toolIsOffered.js';
import { setCompanyRecognised } from '../src/agents/declarationOfCapital/checks/planner/setCompanyRecognised.js';
import { messagePassesJudge } from '../src/agents/shared/checks/planner/messagePassesJudge.js';

// openspec `code-gates`, "A failed code check of the planner stage is known by its id".

describe('failed() and checkOfRefusal()', () => {
  beforeEach(() => forgetCheckFailures());

  it('failed returns the text as it is, and the text resolves to the check', () => {
    assert.equal(failed('some_rule', 'row x: too many'), 'row x: too many');
    assert.equal(checkOfRefusal('row x: too many'), 'some_rule');
  });

  it('a check that passed notes nothing', () => {
    assert.equal(failed('some_rule', null), null);
    assert.equal(checkOfRefusal(''), null);
  });

  it('a text no check wrote resolves to no check', () => {
    failed('some_rule', 'row x: too many');
    assert.equal(checkOfRefusal('row y: too many'), null);
    // A short text is never matched by its start.
    assert.equal(checkOfRefusal('row x'), null);
  });

  it('a refusal that was cut to its length limit resolves to the check whose text starts with it', () => {
    const long = `the list: ${'x'.repeat(REFUSAL_TEXT_LIMIT + 200)}`;
    failed('long_rule', long);
    assert.equal(checkOfRefusal(long.slice(0, REFUSAL_TEXT_LIMIT)), 'long_rule');
    // A text of the limit's length that no noted text starts with.
    assert.equal(checkOfRefusal('y'.repeat(REFUSAL_TEXT_LIMIT)), null);
  });

  it('the same text written again by another check resolves to the later one', () => {
    failed('first_rule', 'same words');
    failed('second_rule', 'same words');
    assert.equal(checkOfRefusal('same words'), 'second_rule');
  });

  it('the oldest note is dropped at the bound, and a text written again is kept', () => {
    failed('old_rule', 'the first text');
    failed('kept_rule', 'the second text');
    for (let i = 0; i < CHECK_FAILURE_NOTES - 2; i += 1) failed('filler', `filler ${i}`);
    assert.equal(checkOfRefusal('the first text'), 'old_rule');
    // Written again: it is the newest note now.
    failed('kept_rule', 'the second text');
    failed('filler', 'one more');
    assert.equal(checkOfRefusal('the first text'), null);
    assert.equal(checkOfRefusal('the second text'), 'kept_rule');
  });
});

describe('the check files mark their failure', () => {
  beforeEach(() => forgetCheckFailures());

  it('a check that writes a text', () => {
    const text = instancesAtLeastOne('set_required (required) of doc-bank', [], 'add_required_document_to_client_list');
    assert.equal(checkOfRefusal(text!), 'instances_at_least_one');
    // The check passed: nothing to resolve.
    assert.equal(instancesAtLeastOne('set_required (required) of doc-bank', [{}], 'add_required_document_to_client_list'), null);
  });

  it('a check that answers with a code', () => {
    assert.equal(tieCompaniesAgree('different'), 'companies_differ');
    assert.equal(checkOfRefusal('companies_differ'), 'tie_companies_agree');
  });

  it('the refusal of the message judge is the text of the planner check message_passes_judge', () => {
    const text = messagePassesJudge('send_free_text_whatsapp_message_to_client', [{ key: 'no_invented_facts', reason: 'the amount is not in the input', evidence: '85,000' }]);
    assert.equal(checkOfRefusal(text!), 'message_passes_judge');
  });

  it('a long text of a real check, cut as a refusal is cut', () => {
    const tools = Array.from({ length: 40 }, (_, i) => ({ name: `a_tool_with_a_long_name_number_${i}` }));
    const text = toolIsOffered({ name: 'set_required' }, tools, [])!;
    assert.ok(text.length > REFUSAL_TEXT_LIMIT);
    assert.equal(checkOfRefusal(text.slice(0, REFUSAL_TEXT_LIMIT)), 'tool_is_offered');
  });

  it('a check that never fails marks nothing', () => {
    assert.equal(setCompanyRecognised(null), 'not in table');
    assert.equal(checkOfRefusal('not in table'), null);
  });
});
