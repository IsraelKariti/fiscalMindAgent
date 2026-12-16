import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formReplyOf, tappedIdOf } from '../src/webhook/interactiveReply.js';

// openspec `questionnaire-conversation`: what a client chose, read from the webhook fields.

describe('tappedIdOf', () => {
  it('reads a button and a list row; a typed message has no id', () => {
    assert.equal(tappedIdOf({ ButtonPayload: 'q:own_business:no', Body: 'לא' }), 'q:own_business:no');
    assert.equal(tappedIdOf({ ListId: 'q:marital_status:single', Body: 'רווק/ה' }), 'q:marital_status:single');
    assert.equal(tappedIdOf({ Body: 'כן' }), null);
    assert.equal(tappedIdOf({ ButtonPayload: ' ' }), null);
  });
});

describe('formReplyOf', () => {
  const choices = { flow_token: 'q:grants', form: 'grants', choices: ['a', 'b'] };
  const expected = { token: 'q:grants', formKey: 'grants', optionIds: ['a', 'b'] };
  it('finds the choices at the top, or inside a JSON text', () => {
    assert.deepEqual(formReplyOf({ InteractiveData: JSON.stringify(choices) }), expected);
    assert.deepEqual(formReplyOf({ InteractiveData: JSON.stringify({ type: 'nfm_reply', nfm_reply: { name: 'flow', response_json: JSON.stringify(choices) } }) }), expected);
  });
  it('a reply with no token still names its form; what cannot be read is no form reply', () => {
    assert.deepEqual(formReplyOf({ InteractiveData: JSON.stringify({ form: 'grants', choices: ['a', 7] }) }), { token: null, formKey: 'grants', optionIds: ['a'] });
    for (const raw of [undefined, '', '{', '"text"', '{"a":1}']) assert.equal(formReplyOf({ InteractiveData: raw }), null);
  });
});
