import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANNUAL_REPORT_QUESTIONS } from '../src/agents/annualReport/questions.js';
import { chosenHe, readReply } from '../src/agents/annualReport/questionnaire.js';
import { formReplyOf, readableBodyOf, tappedIdOf } from '../src/webhook/interactiveReply.js';

// openspec `questionnaire-conversation`: what a client chose, read from the webhook fields.

describe('tappedIdOf', () => {
  it('reads a button and a list row; a typed message has no id', () => {
    assert.equal(tappedIdOf({ ButtonPayload: 'q:own_business:no', Body: 'לא' }), 'q:own_business:no');
    assert.equal(tappedIdOf({ ListId: 'q:marital_status:single', Body: 'רווק/ה' }), 'q:marital_status:single');
    assert.equal(tappedIdOf({ Body: 'כן' }), null);
    assert.equal(tappedIdOf({ ButtonPayload: ' ' }), null);
  });
});

// The three payloads a real phone produced on 2026-12-16.
describe('the real payloads of a button tap, a list tap and a form', () => {
  const payload = (name: string): Record<string, string> => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8'));
  for (const [name, text, key, option] of [['twilioButtonTap', 'כן', 'rent_income', 'yes'], ['twilioListTap', '2', 'rented_apartments', 'two']] as const) {
    it(`${name}: the client's text is readable and the answer is known`, () => {
      const params = payload(name);
      assert.equal(readableBodyOf(params), text);
      const read = readReply(ANNUAL_REPORT_QUESTIONS, { tappedId: tappedIdOf(params), form: formReplyOf(params), body: readableBodyOf(params), last: null });
      assert.ok(read && read.kind === 'answer');
      assert.deepEqual([read.question.key, read.optionIds], [key, [option]]);
    });
  }
  it('twilioFormReply: no text arrives, the token and every choice do', () => {
    const params = payload('twilioFormReply');
    assert.equal(readableBodyOf(params), '');
    const form = formReplyOf(params);
    assert.deepEqual(form, { token: 'q:ni_benefits', formKey: 'ni_benefits', optionIds: ['reserve_duty', 'maternity'] });
    const read = readReply(ANNUAL_REPORT_QUESTIONS, { tappedId: tappedIdOf(params), form, body: '', last: null });
    assert.ok(read && read.kind === 'answer');
    assert.deepEqual([read.question.key, read.optionIds], ['ni_benefits', ['reserve_duty', 'maternity']]);
    assert.equal(chosenHe(ANNUAL_REPORT_QUESTIONS, { tappedId: null, form })?.textHe, 'מילואים, דמי לידה');
  });
  it('a typed message keeps its own text', () => {
    assert.equal(readableBodyOf({ Body: 'שלום' }), 'שלום');
    assert.equal(readableBodyOf({}), '');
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
