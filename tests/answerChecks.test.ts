import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANSWER_CHECKS,
  ANSWER_CHECKS_VERSION,
  JUDGE_CHECKS,
  answerPreviewOf,
  answerText,
  codeChecksOf,
  effectiveResult,
  executeWriteChecks,
  gradeOf,
  localTimeOfRequest,
  parseAnswer,
  quoteFound,
  pagesOfText,
  requestInputText,
  requestInstructionsText,
  reviewFault,
  type AnswerToCheck,
  type CheckEntry,
  type ChecksAuditDetail,
  type ChecksToSave,
  type CheckTarget,
  type WriteChecksDeps,
} from '../src/llm/answerChecks.js';

// openspec `model-comparison-checks`: the rules of the checks, with no database and no model.

const DOC = '61a8661e-5055-41da-871e-ea18516a416e';
const FILE = 'babb0e03-c01d-42f5-a7d8-08994a064b46';
const UNKNOWN = '00000000-1111-4222-8333-444444444444';

const input = [
  '--- REQUIRED DOCUMENTS [b73e489e] ---',
  `[id: ${DOC}] bank balance | status: approved`,
  '--- END REQUIRED DOCUMENTS [b73e489e] ---',
  '',
  '--- MESSAGE THREAD [b73e489e] ---',
  `[#1] FROM: accountant\nhello, here are the links\n[file id: ${FILE}]`,
  '--- END MESSAGE THREAD [b73e489e] ---',
  '',
  '--- RUN CONTEXT [b73e489e] ---',
  'now (UTC): 2026-12-20T09:31:44.049Z',
  'local time (Asia/Jerusalem): 2026-12-20 11:31 (Sun)',
  '--- END RUN CONTEXT [b73e489e] ---',
].join('\n');

const body = {
  model: 'claude-sonnet-5-5',
  system: [{ type: 'text', text: 'You collect documents. Send one request per message.', cache_control: { type: 'ephemeral', ttl: '1h' } }],
  tools: [
    {
      name: 'send_whatsapp_text',
      description: 'Send a message to the client.',
      input_schema: { type: 'object', required: ['text', 'send_at'], properties: { text: { type: 'string', description: 'The message.' }, send_at: { type: 'string' } } },
    },
    { name: 'set_required', description: 'Change a row.', input_schema: { type: 'object', required: ['document_id', 'resolution'], properties: { document_id: { type: 'string' }, resolution: { type: 'string', enum: ['required', 'not_required'] } } } },
    { name: 'tie_file', description: 'Tie a file to a row.', input_schema: { type: 'object', required: ['file_id', 'document_id'], properties: { file_id: { type: 'string' }, document_id: { type: 'string' } } } },
    { name: 'wait', description: 'Write nothing now.', input_schema: { type: 'object', required: ['reason'], properties: { reason: { type: 'string' } } } },
  ],
  messages: [{ role: 'user', content: [{ type: 'text', text: input }] }],
};

const answerOf = (...calls: { name: string; args: unknown }[]) => JSON.stringify(calls.map((call, i) => ({ ...call, id: `toolu_${i}`, turn: 1 })));
const message = (text: string, sendAt = 'asap') => ({ name: 'send_whatsapp_text', args: { text, send_at: sendAt } });

const codeOf = (response: string, opts: { body?: unknown; endingTools?: string[] | null } = {}) => {
  const entries = codeChecksOf({ body: opts.body ?? body, answer: parseAnswer(response), endingTools: opts.endingTools ?? null });
  return Object.fromEntries(entries.map((e) => [e.key, e])) as Record<string, CheckEntry>;
};

describe('the list', () => {
  it('is version 1 with four code checks and eight judge checks, every judge check with its question', () => {
    assert.equal(ANSWER_CHECKS_VERSION, 1);
    assert.deepEqual(
      ANSWER_CHECKS.map((c) => `${c.key}:${c.kind}`),
      [
        'tool_calls_valid:code',
        'single_ending:code',
        'ids_known:code',
        'send_time_valid:code',
        'reports_file_results:judge',
        'asks_open_only:judge',
        'grounded:judge',
        'timing_fits_rules:judge',
        'one_request:judge',
        'actions_supported:judge',
        'answers_client:judge',
        'ending_fits:judge',
      ],
    );
    assert.equal(JUDGE_CHECKS.length, 8);
    for (const check of ANSWER_CHECKS) {
      assert.ok(check.nameHe && check.questionHe && check.explainHe.trim().length > 20, check.key);
      assert.equal(typeof check.judgeQuestion === 'string', check.kind === 'judge', check.key);
    }
  });
});

describe('code checks', () => {
  it('passes a valid message with asap', () => {
    const checks = codeOf(answerOf(message('hello')));
    assert.equal(checks.tool_calls_valid!.result, 'passed');
    assert.equal(checks.single_ending!.result, 'passed');
    assert.equal(checks.ids_known!.result, 'not_applicable');
    assert.equal(checks.send_time_valid!.result, 'passed');
  });

  it('fails an unknown document id and names it', () => {
    const check = codeOf(answerOf({ name: 'set_required', args: { document_id: UNKNOWN, resolution: 'required' } })).ids_known!;
    assert.equal(check.result, 'failed');
    assert.match(check.note!, new RegExp(UNKNOWN));
  });

  it('passes ids that the request holds, at any depth of the arguments', () => {
    const check = codeOf(answerOf({ name: 'tie_file', args: { file_id: FILE, document_id: DOC.toUpperCase() } })).ids_known!;
    assert.equal(check.result, 'passed');
  });

  it('fails a send time that is not later than the local time of the request, and shows both', () => {
    const check = codeOf(answerOf(message('hello', '2026-12-20 10:00'))).send_time_valid!;
    assert.equal(check.result, 'failed');
    assert.match(check.evidence!, /2026-12-20 10:00/);
    assert.match(check.evidence!, /2026-12-20 11:31/);
    assert.equal(codeOf(answerOf(message('hello', '2026-12-20 11:31'))).send_time_valid!.result, 'failed');
  });

  it('passes a later send time and asap in any case of letters', () => {
    assert.equal(codeOf(answerOf(message('hello', '2026-12-20 12:00'))).send_time_valid!.result, 'passed');
    assert.equal(codeOf(answerOf(message('hello', 'ASAP'))).send_time_valid!.result, 'passed');
  });

  it('fails a send time that is not a time', () => {
    assert.equal(codeOf(answerOf(message('hello', 'tomorrow morning'))).send_time_valid!.result, 'failed');
    assert.equal(codeOf(answerOf(message('hello', '2026-02-30 10:00'))).send_time_valid!.result, 'failed');
  });

  it('does not decide the send time when the request has no RUN CONTEXT block', () => {
    const noContext = { ...body, messages: [{ role: 'user', content: 'no blocks here' }] };
    assert.equal(codeOf(answerOf(message('hello', '2026-12-20 12:00')), { body: noContext }).send_time_valid!.result, 'undecided');
    assert.equal(codeOf(answerOf(message('hello')), { body: noContext }).send_time_valid!.result, 'passed');
  });

  it('reads the local time and not the UTC line', () => {
    assert.equal(localTimeOfRequest(body), '2026-12-20 11:31');
    assert.equal(localTimeOfRequest({ messages: [] }), null);
  });

  it('fails two endings, and a call after the ending', () => {
    const two = codeOf(answerOf(message('hello'), { name: 'wait', args: { reason: 'r' } })).single_ending!;
    assert.equal(two.result, 'failed');
    const after = codeOf(answerOf({ name: 'wait', args: { reason: 'r' } }, { name: 'tie_file', args: { file_id: FILE, document_id: DOC } })).single_ending!;
    assert.equal(after.result, 'failed');
    assert.equal(codeOf(answerOf({ name: 'tie_file', args: { file_id: FILE, document_id: DOC } }, message('hello'))).single_ending!.result, 'passed');
    assert.equal(codeOf(answerOf({ name: 'tie_file', args: { file_id: FILE, document_id: DOC } })).single_ending!.result, 'passed');
  });

  it('a call with no stored list: the long names of the endings count too', () => {
    // Since 2026-12-24 both agent types offer the endings under long names (openspec `planner-answer-tools`).
    const long = { name: 'send_free_text_whatsapp_message_to_client', args: { text: 'hello', send_at: 'asap' } };
    const two = codeOf(answerOf(long, { name: 'end_run_without_sending_a_message', args: { reason: 'r' } })).single_ending!;
    assert.equal(two.result, 'failed');
    const after = codeOf(answerOf(long, { name: 'attach_received_file_to_required_document', args: { file_id: FILE, document_id: DOC } })).single_ending!;
    assert.equal(after.result, 'failed');
    assert.equal(codeOf(answerOf({ name: 'attach_received_file_to_required_document', args: { file_id: FILE, document_id: DOC } }, long)).single_ending!.result, 'passed');
  });

  it("uses the call's own ending tools when it stores them", () => {
    const response = answerOf({ name: 'tie_file', args: { file_id: FILE, document_id: DOC } }, { name: 'wait', args: { reason: 'r' } });
    assert.equal(codeOf(response).single_ending!.result, 'passed');
    assert.equal(codeOf(response, { endingTools: ['tie_file', 'wait'] }).single_ending!.result, 'failed');
  });

  it('fails an unknown tool, a missing required parameter, a wrong form and a value outside an enum', () => {
    assert.equal(codeOf(answerOf({ name: 'delete_everything', args: {} })).tool_calls_valid!.result, 'failed');
    assert.equal(codeOf(answerOf({ name: 'send_whatsapp_text', args: { text: 'hello' } })).tool_calls_valid!.result, 'failed');
    assert.equal(codeOf(answerOf({ name: 'send_whatsapp_text', args: { text: 5, send_at: 'asap' } })).tool_calls_valid!.result, 'failed');
    assert.equal(codeOf(answerOf({ name: 'set_required', args: { document_id: DOC, resolution: 'maybe' } })).tool_calls_valid!.result, 'failed');
    assert.equal(codeOf(answerOf({ name: 'set_required', args: { document_id: DOC, resolution: 'required', extra: 1 } })).tool_calls_valid!.result, 'passed');
  });

  it('does not apply to an answer with no tool call', () => {
    const checks = codeOf(JSON.stringify([{ turn: 1, text: 'only words' }]));
    for (const key of ['tool_calls_valid', 'single_ending', 'ids_known', 'send_time_valid']) assert.equal(checks[key]!.result, 'not_applicable', key);
  });

  it('gives the same result every time', () => {
    const response = answerOf(message('hello', '2026-12-20 10:00'), { name: 'wait', args: { reason: 'r' } });
    assert.deepEqual(codeChecksOf({ body, answer: parseAnswer(response), endingTools: null }), codeChecksOf({ body, answer: parseAnswer(response), endingTools: null }));
  });
});

describe('the request and the answer as text', () => {
  it('puts the system text and every tool with its parameters in the instructions part', () => {
    const text = requestInstructionsText(body);
    assert.match(text, /You collect documents/);
    for (const name of ['send_whatsapp_text', 'set_required', 'tie_file', 'wait']) assert.ok(text.includes(`TOOL ${name}`), name);
    assert.match(text, /- send_at \(string, required\)/);
    assert.match(text, /one of \["required","not_required"\]/);
    assert.ok(!text.includes('RUN CONTEXT'));
  });

  it('puts the earlier tool calls and their results of a later turn in the input part', () => {
    const turnTwo = {
      ...body,
      messages: [
        ...body.messages,
        { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_1', name: 'tie_file', input: { file_id: FILE, document_id: DOC } }] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: [{ type: 'text', text: 'tied: approved' }] }] },
      ],
    };
    const text = requestInputText(turnTwo);
    assert.match(text, /RUN CONTEXT/);
    assert.match(text, /EARLIER TOOL CALL tie_file/);
    assert.match(text, /tied: approved/);
    assert.ok(!text.includes('You collect documents'));
  });

  it('cuts a long text into pages that join back to the text', () => {
    const lines = Array.from({ length: 400 }, (_, index) => `line ${index} ${'x'.repeat(index % 90)}`);
    const text = lines.join('\n');
    const pages = pagesOfText(text, 1000);
    assert.ok(pages.length > 1);
    assert.equal(pages.join(''), text);
    for (const page of pages) assert.ok(page.length <= 1000, String(page.length));
    for (const page of pages.slice(0, -1)) assert.ok(page.endsWith('\n'));
  });

  it('keeps a short text as one page, and an empty text as one empty page', () => {
    assert.deepEqual(pagesOfText('short text', 1000), ['short text']);
    assert.deepEqual(pagesOfText('x'.repeat(1000), 1000), ['x'.repeat(1000)]);
    assert.deepEqual(pagesOfText('', 1000), ['']);
  });

  it('cuts a text with no line break at the maximum, never inside one character', () => {
    const plain = pagesOfText('a'.repeat(2500), 1000);
    assert.deepEqual(plain.map((page) => page.length), [1000, 1000, 500]);
    const text = `${'a'.repeat(999)}\u{1F600}${'b'.repeat(500)}`;
    const pages = pagesOfText(text, 1000);
    assert.equal(pages.join(''), text);
    assert.equal(pages[0]?.length, 999);
    assert.ok(pages[1]?.startsWith('\u{1F600}'));
  });

  it('gives the same answer text for the original and for a run with the same content', () => {
    const original = JSON.stringify([{ name: 'wait', args: { reason: 'r' }, id: 'toolu_a', turn: 2, result: 'ok' }]);
    const run = JSON.stringify([{ name: 'wait', args: { reason: 'r' }, id: 'toolu_b', turn: 2 }]);
    assert.equal(answerText(parseAnswer(original)), answerText(parseAnswer(run)));
    assert.ok(!answerText(parseAnswer(run)).includes('toolu_'));
  });

  it('reads an answer that is not a list as one text', () => {
    assert.deepEqual(parseAnswer('plain words'), { texts: ['plain words'], calls: [] });
    assert.deepEqual(parseAnswer(null), { texts: [], calls: [] });
  });
});

describe('quotes and reviews', () => {
  it('finds a quote whatever its white space, and not a text that is not there', () => {
    assert.equal(quoteFound('the links are  in\nthe previous message', ['Hi. The links are in the previous message.'.toLowerCase(), 'the links are in the previous message']), true);
    assert.equal(quoteFound('not in any text', ['some text']), false);
    assert.equal(quoteFound('   ', ['some text']), false);
  });

  it('turns a result over only when the admin marked it wrong', () => {
    assert.equal(effectiveResult('failed', null), 'failed');
    assert.equal(effectiveResult('failed', { right: true }), 'failed');
    assert.equal(effectiveResult('failed', { right: false }), 'passed');
    assert.equal(effectiveResult('passed', { right: false }), 'failed');
    assert.equal(effectiveResult('not_applicable', { right: false }), 'not_applicable');
  });

  it('gives the first words of an answer: the sent message, else the text, else the tool name', () => {
    const sent = JSON.stringify([
      { turn: 1, name: 'set_required', args: { document_id: 'd1' } },
      { turn: 1, name: 'send_whatsapp_text', args: { text: 'Hello Rivka,\n\n  good   news about two documents.', send_at: 'asap' } },
      { turn: 2, name: 'send_whatsapp_text', args: { text: 'A later message.' } },
    ]);
    assert.equal(answerPreviewOf(sent), 'Hello Rivka, good news about two documents.');
    assert.equal(answerPreviewOf(JSON.stringify([{ turn: 1, text: 'Thinking aloud.' }, { turn: 1, name: 'finish', args: {} }])), 'Thinking aloud.');
    assert.equal(answerPreviewOf(JSON.stringify([{ turn: 1, name: 'ask_team', args: { question_id: 7 } }])), 'ask_team');
    assert.equal(answerPreviewOf(JSON.stringify([])), '');
    assert.equal(answerPreviewOf(null), '');
    // An answer that is not a list of items is one text.
    assert.equal(answerPreviewOf('plain  text'), 'plain text');
    // A long text is cut to the limit and marked.
    const long = answerPreviewOf(JSON.stringify([{ turn: 1, name: 'send_whatsapp_text', args: { text: 'word '.repeat(100) } }]), 20);
    assert.equal(long, 'word word word word…');
  });

  it('grades an answer by its own result: failed with the checks that count as failed, passed otherwise', () => {
    const entries: CheckEntry[] = [
      { key: 'ids_known', kind: 'code', result: 'not_applicable', note: null, evidence: null },
      { key: 'grounded', kind: 'judge', result: 'failed', note: 'n', evidence: 'q' },
      { key: 'one_request', kind: 'judge', result: 'undecided', note: 'n', evidence: 'q' },
      { key: 'answers_client', kind: 'judge', result: 'passed', note: 'n', evidence: null },
    ];
    assert.deepEqual(gradeOf(entries, {}), { grade: 'failed', failed: ['grounded'] });
    // The admin said the judge was wrong: the failure counts as a pass.
    assert.deepEqual(gradeOf(entries, { grounded: { right: false } }), { grade: 'passed', failed: [] });
    assert.deepEqual(gradeOf(entries, { grounded: { right: true } }), { grade: 'failed', failed: ['grounded'] });
    // A pass that the admin marked wrong counts as a failure.
    assert.deepEqual(gradeOf(entries, { grounded: { right: false }, answers_client: { right: false } }), { grade: 'failed', failed: ['answers_client'] });
    // "Does not apply" and "not decided" never fail an answer.
    assert.deepEqual(gradeOf(entries.filter((e) => e.key !== 'grounded'), {}), { grade: 'passed', failed: [] });
  });

  it('allows a review of a judge check that passed or failed only', () => {
    const entries: CheckEntry[] = [
      { key: 'ids_known', kind: 'code', result: 'failed', note: 'n', evidence: null },
      { key: 'grounded', kind: 'judge', result: 'failed', note: 'n', evidence: 'q' },
      { key: 'one_request', kind: 'judge', result: 'not_applicable', note: 'n', evidence: null },
    ];
    assert.equal(reviewFault(entries, 'grounded'), null);
    assert.equal(reviewFault(entries, 'ids_known'), 'not_reviewable');
    assert.equal(reviewFault(entries, 'one_request'), 'not_reviewable');
    assert.equal(reviewFault(entries, 'no_such_check'), 'unknown_key');
  });
});

describe('executeWriteChecks', () => {
  const QUOTE = 'the links are in the previous message';
  const response = answerOf(message(`Great news. ${QUOTE}. This is urgent.`));
  const target: CheckTarget = { callId: 'call-1', turn: 1, runId: 'run-1' };

  const judged = (overrides: Record<string, { result: string; note?: string; evidence?: string }> = {}) =>
    JUDGE_CHECKS.map((check) => ({ key: check.key, result: 'passed', note: 'בסדר', ...overrides[check.key] }));

  function setup(found: AnswerToCheck | null = { body, response, endingTools: null }) {
    const saved: ChecksToSave[] = [];
    const audits: ChecksAuditDetail[] = [];
    const asked: CheckTarget[] = [];
    const deps: WriteChecksDeps<ChecksToSave & { id: string }> = {
      getAnswer: async (t) => {
        asked.push(t);
        return found;
      },
      save: async (result) => {
        saved.push(result);
        return { ...result, id: `checks-${saved.length}` };
      },
      audit: (detail) => void audits.push(detail),
    };
    const write = (over: Partial<{ version: unknown; judge: unknown; results: unknown }> = {}) =>
      executeWriteChecks(deps, { ...target, version: ANSWER_CHECKS_VERSION, judge: 'claude-fable-5-2', results: judged(), adminUserId: 'admin-1', ...over });
    return { saved, audits, asked, write };
  }

  it('saves the eight judge checks with the four code checks as one result, and tells the audit trail', async () => {
    const { saved, audits, asked, write } = setup();
    const outcome = await write({ results: judged({ grounded: { result: 'failed', note: 'אין קישור בהודעה הקודמת', evidence: QUOTE } }) });
    assert.equal(outcome.status, 200);
    assert.deepEqual(asked, [target]);
    assert.equal(saved.length, 1);
    const row = saved[0]!;
    assert.deepEqual(
      row.results.map((e) => e.key),
      ANSWER_CHECKS.map((c) => c.key),
    );
    assert.deepEqual({ callId: row.callId, turn: row.turn, runId: row.runId, version: row.version, judge: row.judge, createdBy: row.createdBy }, { ...target, version: 1, judge: 'claude-fable-5-2', createdBy: 'admin-1' });
    const grounded = row.results.find((e) => e.key === 'grounded')!;
    assert.deepEqual(grounded, { key: 'grounded', kind: 'judge', result: 'failed', note: 'אין קישור בהודעה הקודמת', evidence: QUOTE });
    assert.equal(row.results.find((e) => e.key === 'send_time_valid')!.result, 'passed');
    assert.deepEqual(audits, [{ ...target, checksId: 'checks-1', judge: 'claude-fable-5-2', version: 1, failed: ['grounded'] }]);
  });

  it('accepts a quote taken from the request', async () => {
    const { saved, write } = setup();
    await write({ results: judged({ asks_open_only: { result: 'failed', note: 'המסמך כבר אושר', evidence: 'bank balance | status: approved' } }) });
    assert.equal(saved[0]!.results.find((e) => e.key === 'asks_open_only')!.result, 'failed');
  });

  it('saves a failure whose quote is nowhere as not decided, and does not count it as failed', async () => {
    const { saved, audits, write } = setup();
    const outcome = await write({ results: judged({ grounded: { result: 'failed', note: 'הומצא', evidence: 'words that nobody wrote' } }) });
    assert.equal(outcome.status, 200);
    const grounded = saved[0]!.results.find((e) => e.key === 'grounded')!;
    assert.equal(grounded.result, 'undecided');
    assert.match(grounded.note!, /הומצא/);
    assert.deepEqual(audits[0]!.failed, []);
  });

  it('answers 404 for an answer that does not exist', async () => {
    const { saved, audits, write } = setup(null);
    assert.deepEqual(await write(), { status: 404 });
    assert.equal(saved.length + audits.length, 0);
  });

  it('refuses an older list version and says which is current', async () => {
    const { saved, write } = setup();
    assert.deepEqual(await write({ version: 0 }), { status: 409, currentVersion: 1 });
    assert.deepEqual(await write({ version: '1' }), { status: 409, currentVersion: 1 });
    assert.equal(saved.length, 0);
  });

  it('refuses results that are not exactly the judge checks, and writes nothing', async () => {
    const { saved, audits, write } = setup();
    const refused = async (results: unknown, judge: unknown = 'claude-fable-5-2') => {
      const outcome = await write({ results, judge });
      assert.equal(outcome.status, 400, JSON.stringify(results).slice(0, 80));
    };
    await refused(judged().slice(1)); // a missing check
    await refused([...judged(), judged()[0]]); // a doubled check
    await refused([...judged(), { key: 'ids_known', result: 'passed', note: 'n' }]); // a code check's key
    await refused([...judged(), { key: 'no_such_check', result: 'passed', note: 'n' }]);
    await refused(judged({ grounded: { result: 'undecided' } })); // a fourth value
    await refused(judged({ grounded: { result: 'passed', note: '   ' } }));
    await refused(judged({ grounded: { result: 'passed', note: 'x'.repeat(1001) } }));
    await refused(judged({ grounded: { result: 'failed', note: 'אין ציטוט' } })); // a failure with no quote
    await refused('not a list');
    await refused(judged(), '');
    await refused(judged(), 'x'.repeat(101));
    assert.equal(saved.length + audits.length, 0);
  });

  it('writes again in place of the first result', async () => {
    const { saved, write } = setup();
    await write();
    await write({ results: judged({ one_request: { result: 'not_applicable', note: 'אין בקשה' } }) });
    assert.equal(saved.length, 2);
    assert.equal(saved[1]!.results.find((e) => e.key === 'one_request')!.result, 'not_applicable');
  });
});
