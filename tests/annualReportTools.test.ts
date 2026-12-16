import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ANNUAL_REPORT_TOOL_NAMES } from '../src/agents/annualReport/tools/names.js';
import { ANNUAL_REPORT_TOOLS } from '../src/agents/annualReport/tools/index.js';
import { ANNUAL_REPORT_PROFILE } from '../src/agents/annualReport/profile.js';
import { CAPITAL_PROFILE } from '../src/agents/declarationOfCapital/profile.js';
import { DECISION_TOOLS, terminalToolNames, toolJsonSchemas, type ToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';
import { planStep } from '../src/agents/declarationOfCapital/standaloneStep.js';
import { runToolLoop } from '../src/llm/toolLoop.js';
import { add, answer, askOffice, attach, call, finish, linesOf, notRequired, play, remove, say, startTestRun, stayQuiet } from './annualRunHelper.js';

// openspec `annual-report-planner-tools`: every tool of the annual report
// planner works alone, a call that ends the run stands alone in its step, and a
// result may name the next step. The checks and the step runner are the live
// ones; only the client is in memory (evals/annualRun.ts). The database side is
// in annualStepDb.test.ts.

const WORKED = 'עבדתי באינטל ובבנק לאומי';
const INTEL = 'טופס 106 לשנת 2025 - אינטל';
const LEUMI = 'טופס 106 לשנת 2025 - בנק לאומי';
const intel = add({ name: INTEL, evidence_quote: WORKED });
const leumi = add({ name: LEUMI, evidence_quote: WORKED });
const INTEL_LINE = { id: 'doc-intel', type: 'ar_form_106', status: 'pending', name: INTEL };

/** The single result of a run of one call. */
const only = async (client: Parameters<typeof startTestRun>[0], made: ToolCall): Promise<string> => (await play(startTestRun(client), [made]))[0]![0]!;

describe('the tool list', () => {
  it('is the seventeen names in order, each for its shared tool', () => {
    assert.deepEqual(ANNUAL_REPORT_TOOLS.map((t) => [t.name, t.sharedName]), Object.entries(ANNUAL_REPORT_TOOL_NAMES));
    assert.equal(ANNUAL_REPORT_TOOLS.length, 17);
  });

  it('every name fits the 64-character limit, every parameter is required and flat', () => {
    for (const tool of toolJsonSchemas(ANNUAL_REPORT_TOOLS)) {
      assert.match(tool.name, /^[a-z0-9_]{1,64}$/);
      const schema = tool.parameters as { properties: Record<string, { type?: string; items?: { type?: string } }>; required?: string[] };
      assert.deepEqual([...(schema.required ?? [])].sort(), Object.keys(schema.properties).sort(), tool.name);
      for (const [key, p] of Object.entries(schema.properties)) {
        assert.notEqual(p.type, 'object', `${tool.name}.${key}`);
        if (p.type === 'array') assert.equal(p.items?.type, 'string', `${tool.name}.${key}`);
      }
    }
  });

  it('the first five end the run and say that they stand alone', () => {
    assert.deepEqual(terminalToolNames(ANNUAL_REPORT_TOOLS), ANNUAL_REPORT_TOOLS.slice(0, 5).map((t) => t.name));
    for (const tool of ANNUAL_REPORT_TOOLS) {
      assert.equal(tool.endsRun, terminalToolNames(ANNUAL_REPORT_TOOLS).includes(tool.name), tool.name);
      assert.equal(tool.description.includes('the only call of its step'), tool.endsRun, tool.name);
    }
  });

  it('no description names a tool that is not offered', () => {
    const offered = new Set<string>(ANNUAL_REPORT_TOOLS.map((t) => t.name));
    const others = DECISION_TOOLS.map((t) => t.name).filter((n) => !offered.has(n) && n !== 'wait');
    const texts = JSON.stringify(toolJsonSchemas(ANNUAL_REPORT_TOOLS));
    for (const name of others) assert.ok(!new RegExp(`\\b${name}\\b`).test(texts), name);
  });
});

describe('add_required_document_to_client_list', () => {
  it('turns the open line into the document and gives its id', async () => {
    const run = startTestRun({ messages: { m1: WORKED } });
    const [[result]] = (await play(run, [intel])) as [[string]];
    assert.match(result, /created ".*אינטל" — document id doc-ar_form_106/);
    assert.deepEqual(linesOf(run, 'ar_form_106'), [`${INTEL} · pending`]);
  });

  it('two employers give the same list in one step and in two', async () => {
    const together = startTestRun({ messages: { m1: WORKED } });
    const apart = startTestRun({ messages: { m1: WORKED } });
    await play(together, [intel, leumi]);
    await play(apart, [intel], [leumi]);
    assert.deepEqual(linesOf(together, 'ar_form_106'), [`${INTEL} · pending`, `${LEUMI} · pending`]);
    assert.deepEqual(linesOf(apart, 'ar_form_106'), linesOf(together, 'ar_form_106'));
    assert.deepEqual(together.outcome().refusals, []);
  });

  it('a corrected "no" is one call', async () => {
    const quote = 'בעצם כן תרמתי לעמותת לתת';
    const run = startTestRun({ messages: { m1: quote }, lines: [{ type: 'ar_donation_receipts', status: 'not_required' }] });
    await play(run, [add({ document_id: 'doc-ar_donation_receipts', name: 'קבלה על תרומה - לתת', evidence_quote: quote })]);
    assert.deepEqual(linesOf(run, 'ar_donation_receipts'), ['קבלה על תרומה - לתת · pending']);
  });

  it('a document the office already has waits as claimed', async () => {
    const run = startTestRun({ messages: { m1: WORKED } });
    await play(run, [add({ name: INTEL, evidence_quote: WORKED, already_provided: true })]);
    assert.deepEqual(linesOf(run, 'ar_form_106'), [`${INTEL} · claimed`]);
  });

  it('a name that is already on the list is refused with the id of that document', async () => {
    const run = startTestRun({ messages: { m1: WORKED }, lines: [INTEL_LINE] });
    const [[result]] = (await play(run, [add({ document_id: 'doc-intel', name: `  ${INTEL.replace(' - ', '  - ')} `, evidence_quote: WORKED })])) as [[string]];
    assert.match(result, /^refused: .*the list already has .*id doc-intel/);
    assert.equal(linesOf(run, 'ar_form_106').length, 1);
  });

  it('a type that allows one document takes no second one', async () => {
    const line = { id: 'doc-books', type: 'ar_business_books', status: 'pending', name: 'דוח רווח והפסד' };
    const result = await only({ messages: { m1: WORKED }, lines: [line] }, add({ document_id: 'doc-books', name: 'דוח נוסף', evidence_quote: WORKED }));
    assert.match(result, /^refused: .*allows one document only.*doc-books/);
  });

  it('refuses an unknown line, a line of no type, an empty or long name, and evidence that is missing or not the client\'s', async () => {
    const client = { messages: { m1: WORKED }, lines: [{ id: 'doc-free', type: null, status: 'pending', name: 'מסמך של המשרד' }] };
    assert.match(await only(client, add({ document_id: 'nope', name: INTEL, evidence_quote: WORKED })), /^refused: .*not a line of this client's list/);
    assert.match(await only(client, add({ document_id: 'doc-free', name: INTEL, evidence_quote: WORKED })), /^refused: .*belongs to no document type/);
    assert.match(await only(client, add({ name: ' ', evidence_quote: WORKED })), /^refused: .*the name is empty/);
    assert.match(await only(client, add({ name: 'א'.repeat(201), evidence_quote: WORKED })), /^refused: .*201 characters/);
    assert.match(await only(client, add({ name: INTEL, evidence_quote: 'עבדתי בגוגל' })), /^refused: /);
    assert.match(await only(client, add({ name: INTEL, evidence_quote: WORKED, evidence_message_id: 'm9' })), /^refused: /);
    assert.match(await only(client, add({ name: INTEL })), /^refused: /);
  });

  it('a self-evident file proves its own type and no other', async () => {
    const proof = { typeKey: 'ar_study_fund', institutionKey: 'phoenix', issuer: 'הפניקס', holders: ['ישראל ישראלי'], matched: 'client' as const, employer: null };
    const client = { files: [{ id: 'f1' }], intake: { selfEvidentFiles: new Map([['f1', proof]]) } };
    const byFile = { file_ids: ['f1'], evidence_message_id: '', proven_by_file_id: 'f1' };
    const run = startTestRun(client);
    const [[result]] = (await play(run, [add({ ...byFile, document_id: 'doc-ar_study_fund', name: 'קרן השתלמות' })])) as [[string]];
    assert.match(result, /document id doc-ar_study_fund .*APPROVED/);
    assert.equal(linesOf(run, 'ar_study_fund').length, 1);
    assert.match(await only(client, add({ ...byFile, name: INTEL })), /^refused: /);
    // A file that is not self-evident proves nothing.
    assert.match(await only({ files: [{ id: 'f2' }] }, add({ ...byFile, proven_by_file_id: 'f2', file_ids: ['f2'], document_id: 'doc-ar_study_fund', name: 'קרן השתלמות' })), /^refused: /);
  });

  it('a received file named in the call is attached and checked at once', async () => {
    const run = startTestRun({ messages: { m1: WORKED }, files: [{ id: 'f1' }] });
    const [[result]] = (await play(run, [add({ name: INTEL, evidence_quote: WORKED, file_ids: ['f1'] })])) as [[string]];
    assert.match(result, /document id doc-ar_form_106 · verification: APPROVED/);
    assert.deepEqual(linesOf(run, 'ar_form_106'), [`${INTEL} · approved`]);
  });
});

describe('mark_document_type_as_not_required and remove_document_from_client_list', () => {
  it('one sentence settles three lines', async () => {
    const run = startTestRun({ messages: { m1: 'אין לי עסק' } });
    const types = ['ar_business_books', 'ar_withholding_857', 'ar_ni_payments'];
    await play(run, types.map((t) => notRequired(`doc-${t}`, 'אין לי עסק')));
    for (const t of types) assert.match(linesOf(run, t)[0]!, /· not_required$/);
    assert.deepEqual(run.outcome().refusals, []);
  });

  it('a waiting document is refused, and the refusal names the remove tool, which works', async () => {
    const quote = 'בעצם לא עבדתי שם';
    const client = { messages: { m1: quote }, lines: [INTEL_LINE] };
    assert.match(await only(client, notRequired('doc-intel', quote)), /^refused: .*remove_document_from_client_list/);
    const run = startTestRun(client);
    await play(run, [remove('doc-intel', quote)]);
    assert.deepEqual(linesOf(run, 'ar_form_106'), [`${INTEL} · retired`]);
  });

  it('refuses a line that is settled, unknown, or rests on words that are not the client\'s', async () => {
    const client = { messages: { m1: 'לא תרמתי השנה' }, lines: [{ type: 'ar_donation_receipts', status: 'not_required' }] };
    assert.match(await only(client, notRequired('doc-ar_donation_receipts', 'לא תרמתי השנה')), /^refused: .*already marked not required/);
    assert.match(await only(client, notRequired('nope', 'לא תרמתי השנה')), /^refused: .*not a line/);
    assert.match(await only(client, notRequired('doc-ar_form_106', 'לא עבדתי')), /^refused: /);
    assert.match(await only(client, remove('doc-ar_form_106', 'לא תרמתי השנה')), /^refused: .*mark_document_type_as_not_required/);
    assert.match(await only(client, remove('doc-ar_donation_receipts', 'לא תרמתי השנה')), /^refused: .*already marked not required/);
  });
});

describe('files and documents received another way', () => {
  it('one attach call is enough: received and checked', async () => {
    const run = startTestRun({ lines: [INTEL_LINE], files: [{ id: 'f1' }] });
    const [[result]] = (await play(run, [attach('f1', 'doc-intel')])) as [[string]];
    assert.match(result, /^tied · verification: APPROVED/);
    assert.deepEqual(linesOf(run, 'ar_form_106'), [`${INTEL} · approved`]);
  });

  it('refuses an unknown file, an unreadable one, a cut one, and an open line', async () => {
    const files = [{ id: 'f1' }, { id: 'bad', analysis_status: 'blocked' as const }, { id: 'cut', analysis_status: 'split' as const }];
    const client = { lines: [INTEL_LINE], files };
    assert.match(await only(client, attach('nope', 'doc-intel')), /^refused: .*not a received file/);
    assert.match(await only(client, attach('bad', 'doc-intel')), /^refused: .*could not be read safely/);
    assert.match(await only(client, attach('cut', 'doc-intel')), /^refused: .*was cut into parts/);
    assert.match(await only(client, attach('f1', 'nope')), /^refused: .*not a line/);
    assert.match(await only(client, attach('f1', 'doc-ar_study_fund')), /^refused: .*add_required_document_to_client_list/);
  });

  it('a document received outside WhatsApp waits for the accountant; an open or settled line is refused', async () => {
    const mark = (id: string) => call('mark_document_as_received_outside_whatsapp', { document_id: id });
    const run = startTestRun({ lines: [INTEL_LINE] });
    const [[result]] = (await play(run, [mark('doc-intel')])) as [[string]];
    assert.match(result, /waits for the accountant as claimed/);
    assert.deepEqual(linesOf(run, 'ar_form_106'), [`${INTEL} · claimed`]);
    assert.match(await only({}, mark('doc-ar_form_106')), /^refused: .*add_required_document_to_client_list/);
    assert.match(await only({ lines: [{ ...INTEL_LINE, status: 'approved' }] }, mark('doc-intel')), /^refused: .*does not wait/);
  });
});

describe('a step', () => {
  it('a refused call changes nothing and stops nothing', async () => {
    const run = startTestRun({ messages: { m1: 'לא תרמתי השנה' } });
    const [[first, second]] = (await play(run, [add({ name: INTEL, evidence_quote: 'עבדתי באינטל' }), notRequired('doc-ar_donation_receipts', 'לא תרמתי השנה')])) as [[string, string]];
    assert.match(first, /^refused: /);
    assert.match(second, /^resolved not_required/);
    assert.match(linesOf(run, 'ar_form_106')[0]!, /unresolved/);
  });

  it('a refused call that is corrected in the next step does not count as a failure', async () => {
    const run = startTestRun({ messages: { m1: WORKED } });
    await play(run, [add({ name: INTEL, evidence_quote: 'אינטל עבדתי' })], [intel]);
    assert.deepEqual(run.outcome().refusals, []);
    assert.equal(run.outcome().correctedRefusals.length, 1);
  });

  it('runs answers, list, files, office, reminders, download, whatever the order the model wrote', () => {
    const ctx = { windowOpen: true, templates: [], tools: ANNUAL_REPORT_TOOLS, documentFetch: [{ provider: 'israel_tax_authority', state: 'none', available: true, clientOnWhatsapp: true, documentKeys: ['form_106'] }], intake: { resolvable: [], typedRows: [], inboundTexts: new Map(), allSettled: false }, questions: [{ key: 'employment', text: 'x', answered: false }] };
    const plan = planStep(
      [
        call('run_website_download_step', { action: 'client_agreed', provider: 'israel_tax_authority', document_keys: ['form_106'] }),
        call('create_future_reminder', { when: '2027-02-01', reason: 'ביקש' }),
        askOffice,
        attach('f1', 'd1'),
        leumi,
        intel,
        answer('employment', WORKED),
      ],
      ctx as never,
    );
    assert.deepEqual(plan.calls.map((c) => c.name), ['record_answer', 'add_instance', 'add_instance', 'tie_file', 'ask_team', 'create_future_reminder', 'document_fetch']);
    assert.deepEqual(plan.calls.filter((c) => c.name === 'add_instance').map((c) => c.args.name), [LEUMI, INTEL]);
    assert.deepEqual([plan.ending, plan.refusedEndings, plan.faults], [null, [], []]);
  });

  it('a call under a shared name is an unknown tool', async () => {
    const run = startTestRun({ messages: { m1: 'לא תרמתי השנה' } });
    const [[result]] = (await play(run, [call('set_required', { document_id: 'doc-ar_donation_receipts', resolution: 'not_required', evidence_message_id: 'm1', evidence_quote: 'לא תרמתי השנה' })])) as [[string]];
    assert.match(result, /^refused: .*"set_required" is not offered.*mark_document_type_as_not_required/);
  });
});

describe('a call that ends the run stands alone in its step', () => {
  const refusedAlone = /^refused: nothing was sent.*must be the only call of its step/;
  const ended = async (client: Parameters<typeof startTestRun>[0], ...calls: ToolCall[]) => {
    const run = startTestRun(client);
    const [results] = await play(run, calls);
    return { results: results!, ending: run.outcome().ending, message: run.outcome().message };
  };

  it('beside an accepted, a refused and an unknown call: refused, and nothing is sent', async () => {
    const client = { messages: { m1: WORKED } };
    for (const other of [intel, add({ name: INTEL, evidence_quote: 'לא אמרתי' }), call('no_such_tool', {})]) {
      for (const calls of [[other, say()], [say(), other]]) {
        const { results, ending, message } = await ended(client, ...calls);
        assert.match(results[calls.findIndex((c) => c.name.startsWith('send_'))]!, refusedAlone);
        assert.deepEqual([ending, message], ['none', null]);
      }
    }
  });

  it('two ending calls are both refused', async () => {
    const { results, ending } = await ended({}, say(), stayQuiet);
    for (const r of results) assert.match(r, refusedAlone);
    assert.equal(ending, 'none');
  });

  it('alone it ends the run, also as the first step', async () => {
    assert.equal((await ended({}, say())).ending, 'message');
    assert.equal((await ended({}, stayQuiet)).ending, 'wait');
  });

  it('after the results the message is sent, and the refused one counts as corrected', async () => {
    const run = startTestRun({ messages: { m1: WORKED } });
    await play(run, [intel, say()], [say('קיבלתי, אשמח לטופס 106 מאינטל')]);
    const { ending, refusals, correctedRefusals } = run.outcome();
    assert.deepEqual([ending, refusals.length, correctedRefusals.length], ['message', 0, 1]);
  });

  it('a run that asked the office cannot stay quiet', async () => {
    const run = startTestRun({});
    const [, [second]] = (await play(run, [askOffice], [stayQuiet])) as [string[], [string]];
    assert.match(second, /^refused: .*asked the team/);
  });
});

describe('a result names the next step', () => {
  const NO_BUSINESS = 'אין לי עסק';
  const business = answer('self_employed', NO_BUSINESS);

  it('an answer names the open lines its question decides, and not the ones settled in the same step', async () => {
    const client = { messages: { m1: NO_BUSINESS } };
    const all = await only(client, business);
    for (const id of ['doc-ar_business_books', 'doc-ar_withholding_857', 'doc-ar_ni_payments']) assert.ok(all.includes(id), id);
    assert.match(all, /NEXT STEP: .*mark_document_type_as_not_required/);
    const [[partly]] = (await play(startTestRun(client), [business, notRequired('doc-ar_business_books', NO_BUSINESS), notRequired('doc-ar_withholding_857', NO_BUSINESS)])) as [[string]];
    assert.ok(partly.includes('doc-ar_ni_payments'));
    assert.ok(!partly.includes('doc-ar_business_books') && !partly.includes('doc-ar_withholding_857'));
  });

  it('an answer whose lines are all settled, a plain change and a refusal carry no next step', async () => {
    const settled = ['ar_business_books', 'ar_withholding_857', 'ar_ni_payments'].map((type) => ({ type, status: 'not_required' }));
    const client = { messages: { m1: NO_BUSINESS }, lines: settled };
    assert.ok(!(await only(client, business)).includes('NEXT STEP'));
    assert.ok(!(await only(client, notRequired('doc-ar_study_fund', NO_BUSINESS))).includes('NEXT STEP'));
    assert.ok(!(await only(client, notRequired('doc-ar_study_fund', 'מומצא'))).includes('NEXT STEP'));
  });

  it('a rejected file: tell the client the reasons and ask again', async () => {
    const client = { lines: [INTEL_LINE], files: [{ id: 'f1' }], fileCheck: () => ({ outcome: 'reopened' as const, reasons: ['המסמך לשנת 2024'], facts: [] }) };
    const result = await only(client, attach('f1', 'doc-intel'));
    assert.match(result, /REJECTED: המסמך לשנת 2024 .*NEXT STEP: tell the client these reasons/);
    assert.equal(result.match(/corrected document/g)!.length, 1);
  });

  it('the office was asked: tell the client', async () => {
    assert.match(await only({}, askOffice), /NEXT STEP: .*the office is being consulted/);
  });

  describe('nothing is open any more', () => {
    const last = { lines: [INTEL_LINE], openLines: false, answered: 'all' as const, files: [{ id: 'f1' }] };

    it('the last accepted call says to finish, and finishing is then accepted', async () => {
      const run = startTestRun(last);
      const [[result]] = (await play(run, [attach('f1', 'doc-intel')], [finish])) as [[string], string[]];
      assert.match(result, /NEXT STEP: nothing is open any more.*finish_collection_because_everything_is_settled/);
      assert.equal(run.outcome().ending, 'goal_complete');
    });

    it('not while a received file belongs to no line, a question is open, or the office was asked', async () => {
      assert.ok(!(await only({ ...last, files: [{ id: 'f1' }, { id: 'f2' }] }, attach('f1', 'doc-intel'))).includes('nothing is open'));
      assert.ok(!(await only({ ...last, answered: ['employment'] }, attach('f1', 'doc-intel'))).includes('nothing is open'));
      const [results] = await play(startTestRun(last), [attach('f1', 'doc-intel'), askOffice]);
      assert.ok(!results!.join(' ').includes('nothing is open'));
      // A file that cannot be read, or that was cut into parts, does not wait for a line.
      const done = [{ id: 'f1' }, { id: 'bad', analysis_status: 'blocked' as const }, { id: 'cut', analysis_status: 'split' as const }];
      assert.ok((await only({ ...last, files: done }, attach('f1', 'doc-intel'))).includes('nothing is open'));
    });
  });
});

describe('refusals name only tools the type offers', () => {
  it('on every refusal a call can get', async () => {
    const offered = new Set<string>(ANNUAL_REPORT_TOOLS.map((t) => t.name));
    const shared = DECISION_TOOLS.map((t) => t.name).concat('record_answer' as never).filter((n) => !offered.has(n) && n !== 'wait');
    const run = startTestRun({ messages: { m1: WORKED }, lines: [INTEL_LINE], files: [{ id: 'f1' }] });
    const results = await play(
      run,
      [answer('nope', WORKED), answer('employment', 'מומצא'), answer('employment', WORKED, ' '), add({ name: INTEL }), notRequired('doc-intel', WORKED), remove('doc-ar_study_fund', WORKED)],
      [attach('f1', 'doc-ar_study_fund'), call('mark_document_as_received_outside_whatsapp', { document_id: 'doc-ar_study_fund' })],
      [call('set_managing_company_of_document', { document_id: 'doc-intel', company: 'הראל', evidence_message_id: 'm1', evidence_quote: WORKED })],
      [call('run_website_download_step', { action: 'client_agreed', provider: 'x', document_keys: [] }), call('stop_weekly_reminders', { reason: 'x' }), call('remove_future_reminder', { reason: 'x' })],
      [finish],
      [call('send_approved_whatsapp_template_to_client', { template_id: 'x', variables: [], reasoning: 'r' })],
      [notRequired('doc-ar_study_fund', WORKED), askOffice],
      [askOffice],
      [stayQuiet],
      [call('stop_collection_because_client_declined', { reasoning: 'r' })],
    );
    const refusals = results.flat().filter((r) => r.startsWith('refused: '));
    assert.ok(refusals.length >= 15, refusals.join('\n'));
    for (const text of refusals) for (const name of shared) assert.ok(!new RegExp(`\\b${name}\\b`).test(text), `${name} in: ${text}`);
  });
});

describe('the step limit', () => {
  it('leaves room for every question and every document type', () => {
    const { questions, catalog, maxSteps } = ANNUAL_REPORT_PROFILE;
    const needed = questions.length + catalog.length + 5;
    assert.ok(maxSteps >= needed, `maxSteps is ${maxSteps}, and ${questions.length} questions + ${catalog.length} document types + 5 = ${needed}`);
    assert.equal(maxSteps, 50);
    assert.equal(CAPITAL_PROFILE.maxSteps, 12);
  });

  it('the loop of fifty steps ends on the fiftieth, and fails without an ending', async () => {
    const usage = { inputTokens: 1, outputTokens: 1, thinkingTokens: 0, cachedTokens: 0 };
    const loop = (endsAt: number) =>
      runToolLoop(
        async (_transcript, turn) => ({ calls: [{ id: `c${turn}`, name: 'record_client_answer_to_intake_question', args: {} }], text: '', usage }),
        async (calls, turn) => ({ results: calls.map((c) => ({ name: c.name, output: 'done' })), ended: turn === endsAt }),
        { maxTurns: ANNUAL_REPORT_PROFILE.maxSteps, correctiveNote: 'x' },
      );
    assert.deepEqual([(await loop(50)).turns, (await loop(50)).ended], [50, 'terminal']);
    assert.equal((await loop(51)).ended, 'cap');
  });

  it('a client who answers everything at once: one call per step fits', async () => {
    const text = 'לא, אין לי שום דבר כזה';
    const run = startTestRun({ messages: { m1: text } });
    const calls = ANNUAL_REPORT_PROFILE.questions.flatMap((q) => [answer(q.key, text), ...q.decides.map((t) => notRequired(`doc-${t}`, text))]);
    await play(run, ...calls.map((c) => [c]), [say()]);
    const { refusals, answers, ending, documents } = run.outcome();
    assert.deepEqual([refusals.length, answers.length, ending], [0, 17, 'message']);
    assert.deepEqual(documents.filter((d) => d.status === 'unresolved').map((d) => d.type_key), ['ar_other']);
    assert.ok(calls.length + 1 <= ANNUAL_REPORT_PROFILE.maxSteps);
  });
});
