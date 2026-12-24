import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ANSWER_CHECKS } from '../src/llm/answerChecks.js';
import { MESSAGE_JUDGMENTS, MESSAGE_JUDGMENT_KEYS } from '../src/agents/shared/messageJudgments.js';
import { MessageJudgeAnswerSchema, validateMessageJudge, type MessageJudgeRaw } from '../src/agents/shared/messageJudgeRules.js';
import { messagePassesJudge } from '../src/agents/shared/checks/planner/messagePassesJudge.js';

// openspec `message-judge`: the list of judgments and the gate of the judge's answer.

const MESSAGE = 'Thank you. Please send the mortgage report of Bank Leumi for 31.12.2025.';
const INPUT = 'DOCUMENTS\n- mortgage report (Bank Leumi): approved\n- pay slip: pending\nCLIENT: I sent the mortgage report yesterday.';
const context = { message: MESSAGE, input: INPUT, tokens: ['a1b2c3d4', 'feedc0de'] };

const pass = (key: string) => ({ key, result: 'passed', reason: 'fine', evidence: '' });
const answer = (...judgments: MessageJudgeRaw['judgments']): MessageJudgeRaw => ({ judgments });
const allPass = (): MessageJudgeRaw['judgments'] => MESSAGE_JUDGMENT_KEYS.map(pass);
/** The three judgments, with one of them replaced. */
const withOne = (replaced: MessageJudgeRaw['judgments'][number]): MessageJudgeRaw =>
  answer(...allPass().map((j) => (j.key === replaced.key ? replaced : j)));

describe('the list of judgments', () => {
  it('holds the three judgments, in order, each with the question of the model testing tab', () => {
    assert.deepEqual(MESSAGE_JUDGMENT_KEYS, ['grounded', 'asks_open_only', 'reports_file_results']);
    for (const judgment of MESSAGE_JUDGMENTS) {
      const source = ANSWER_CHECKS.find((c) => c.key === judgment.key);
      assert.ok(source, `${judgment.key} is a check of the model testing tab`);
      assert.equal(source!.kind, 'judge');
      assert.equal(judgment.question, source!.judgeQuestion);
      assert.match(judgment.nameHe, /[\u0590-\u05FF]/);
      assert.match(judgment.checksHe, /[\u0590-\u05FF]/);
    }
  });
});

describe('validateMessageJudge', () => {
  it('every judgment passed: the answer is usable and nothing failed', () => {
    const gate = validateMessageJudge(answer(...allPass()), context);
    assert.equal(gate.result, true);
    assert.equal(gate.reason, null);
    assert.deepEqual(gate.failed, []);
    assert.deepEqual(gate.checks, [
      { key: 'judgments_complete', passed: true, note: null, observed: 'grounded=passed, asks_open_only=passed, reports_file_results=passed', expected: 'grounded, asks_open_only, reports_file_results' },
      { key: 'grounded', passed: true, note: null, observed: 'fine', expected: null },
      { key: 'asks_open_only', passed: true, note: null, observed: 'fine', expected: null },
      { key: 'reports_file_results', passed: true, note: null, observed: 'fine', expected: null },
    ]);
  });

  it('a failed judgment with a quote from the message is kept', () => {
    const gate = validateMessageJudge(
      answer(
        pass('grounded'),
        { key: 'asks_open_only', result: 'failed', reason: 'The mortgage report is already approved.', evidence: 'Please send the   mortgage report of Bank Leumi' },
        { key: 'reports_file_results', result: 'not_applicable', reason: 'No new file result.', evidence: '' },
      ),
      context,
    );
    assert.equal(gate.result, true);
    assert.deepEqual(
      gate.failed.map((j) => j.key),
      ['asks_open_only'],
    );
    assert.deepEqual(gate.checks.slice(1), [
      { key: 'grounded', passed: true, note: null, observed: 'fine', expected: null },
      { key: 'asks_open_only', passed: false, note: 'The mortgage report is already approved.', observed: 'Please send the   mortgage report of Bank Leumi', expected: null },
      { key: 'reports_file_results', passed: null, note: 'No new file result.', observed: null, expected: null },
    ]);
  });

  it('a failed judgment with a quote from the input is kept', () => {
    const gate = validateMessageJudge(withOne({ key: 'grounded', result: 'failed', reason: 'Wrong status.', evidence: 'mortgage report (Bank Leumi): approved' }), context);
    assert.deepEqual(
      gate.failed.map((j) => j.key),
      ['grounded'],
    );
  });

  it('a failed judgment with a quote that is not found is not decided', () => {
    const gate = validateMessageJudge(withOne({ key: 'grounded', result: 'failed', reason: 'Invented.', evidence: 'the links in the previous message' }), context);
    assert.equal(gate.result, true);
    assert.deepEqual(gate.failed, []);
    const judged = gate.judgments.find((j) => j.key === 'grounded')!;
    assert.equal(judged.verdict, 'not_decided');
    assert.equal(judged.notDecidedBecause, 'the quote of the judge is found neither in the message nor in the input');
    assert.deepEqual(gate.checks[1], {
      key: 'grounded',
      passed: null,
      note: 'the quote of the judge is found neither in the message nor in the input',
      observed: 'the links in the previous message',
      expected: null,
    });
  });

  it('a failed judgment without a quote, or without a reason, is not decided', () => {
    const noQuote = validateMessageJudge(withOne({ key: 'grounded', result: 'failed', reason: 'Invented.', evidence: '  ' }), context);
    assert.equal(noQuote.judgments[0]!.notDecidedBecause, 'the judge failed the judgment without a quote');
    const noReason = validateMessageJudge(withOne({ key: 'grounded', result: 'failed', reason: '', evidence: 'Thank you.' }), context);
    assert.equal(noReason.judgments[0]!.notDecidedBecause, 'the judge failed the judgment without a reason');
    assert.deepEqual(noQuote.failed, []);
    assert.deepEqual(noReason.failed, []);
  });

  it('a reason of 300 characters is kept, a reason of 301 is not decided', () => {
    const at = validateMessageJudge(withOne({ key: 'grounded', result: 'failed', reason: 'x'.repeat(300), evidence: 'Thank you.' }), context);
    assert.equal(at.failed.length, 1);
    const over = validateMessageJudge(withOne({ key: 'grounded', result: 'failed', reason: 'x'.repeat(301), evidence: 'Thank you.' }), context);
    assert.deepEqual(over.failed, []);
    assert.equal(over.judgments[0]!.notDecidedBecause, 'the reason of the judge is 301 characters long — at most 300');
  });

  it('a reason or a quote with the section code is not decided', () => {
    const gate = validateMessageJudge(withOne({ key: 'grounded', result: 'failed', reason: 'See --- INPUT [a1b2c3d4] ---', evidence: 'Thank you.' }), context);
    assert.deepEqual(gate.failed, []);
    assert.equal(gate.judgments[0]!.notDecidedBecause, 'the reason or the quote of the judge contains the internal section code of its input');
  });

  it('a missing judgment fails the whole answer', () => {
    const gate = validateMessageJudge(answer(pass('asks_open_only'), pass('reports_file_results')), context);
    assert.equal(gate.result, false);
    assert.equal(gate.reason, 'the judge gave no result for: grounded');
    assert.deepEqual(gate.judgments, []);
    assert.deepEqual(gate.checks, [
      {
        key: 'judgments_complete',
        passed: false,
        note: 'the judge gave no result for: grounded',
        observed: 'asks_open_only=passed, reports_file_results=passed',
        expected: 'grounded, asks_open_only, reports_file_results',
      },
    ]);
  });

  it('an unknown key, a key answered twice and an unknown result each fail the whole answer', () => {
    assert.equal(validateMessageJudge(answer(...allPass(), pass('one_request')), context).reason, 'the judge answered a judgment that is not on the list: one_request');
    assert.equal(validateMessageJudge(answer(...allPass(), pass('grounded')), context).reason, 'the judge gave more than one result for: grounded');
    assert.equal(
      validateMessageJudge(withOne({ key: 'grounded', result: 'maybe', reason: '', evidence: '' }), context).reason,
      'a result is not one of passed / failed / not_applicable: grounded=maybe',
    );
  });

  it('the parser of the answer fills a missing reason and a missing quote with the empty text', () => {
    const parsed = MessageJudgeAnswerSchema.parse({ judgments: [{ key: 'grounded', result: 'passed' }] });
    assert.deepEqual(parsed.judgments[0], { key: 'grounded', result: 'passed', reason: '', evidence: '' });
  });
});

describe('messagePassesJudge', () => {
  it('no failed judgment: no refusal', () => {
    assert.equal(messagePassesJudge('send_whatsapp_text', []), null);
  });

  it('the refusal names every failed judgment with its reason and its quote', () => {
    assert.equal(
      messagePassesJudge('send_whatsapp_text', [
        { key: 'asks_open_only', reason: 'The mortgage report is already approved.', evidence: 'Please send the mortgage report' },
        { key: 'grounded', reason: 'No link was sent.', evidence: 'the links above' },
      ]),
      'send_whatsapp_text: the message judge failed asks_open_only: The mortgage report is already approved. (quote: "Please send the mortgage report"); grounded: No link was sent. (quote: "the links above") — nothing was sent; write the message again without this fault',
    );
  });
});
