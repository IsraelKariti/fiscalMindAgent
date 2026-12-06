import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { answersSummary, isAnswered } from '../web/src/components/answersSummary.js';

// The answers tab (openspec `client-answers-tab`): the header says how many of
// the agent's intake questions the client has answered.

test('the header counts the answered questions out of all of them', () => {
  const answers = [{ answer: 'שכיר באינטל' }, { answer: null }, { answer: 'לא תרם' }, { answer: null }];
  assert.deepEqual(answersSummary(answers), { answered: 2, total: 4 });
});

test('nothing answered yet, and an empty list', () => {
  assert.deepEqual(answersSummary([{ answer: null }, { answer: null }]), { answered: 0, total: 2 });
  assert.deepEqual(answersSummary([]), { answered: 0, total: 0 });
});

test('a question is answered once an answer is stored, even an empty-looking one', () => {
  assert.equal(isAnswered({ answer: null }), false);
  assert.equal(isAnswered({ answer: 'לא יודע' }), true);
});
