import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `planner-answer-tools`, "The AI tests of the declaration of capital
// planner judge a run turn by turn": the run with the client in memory
// (evals/capitalRun.ts) judges every turn with the checks of the app, answers
// a call with the real result or the real refusal, and lets the next turn see
// what the turn before changed. The calls are written by hand: no model.

for (const [key, value] of Object.entries({
  DATABASE_URL: 'postgres://test',
  REDIS_URL: 'redis://test',
  GEMINI_API_KEY: 'test',
  ANTHROPIC_API_KEY: 'test',
  OPENAI_API_KEY: 'test',
  SECRET_ENC_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  RESEND_API_KEY: 'test',
})) {
  process.env[key] ??= value;
}
process.env.ACCOUNTANT_TIMEZONE = 'Asia/Jerusalem';

const { startCapitalRun } = await import('../evals/capitalRun.js');
const { parseFileCheck } = await import('../evals/annualRun.js');
const { loadStage, playCapitalCase, withoutFixedResults } = await import('../evals/stages.js');
const { CAPITAL_TOOLS } = await import('../src/agents/declarationOfCapital/capitalTools.js');
const { buildIntakeState } = await import('../src/agents/declarationOfCapital/intakeState.js');
const { checkOfRefusal } = await import('../src/agents/shared/checkFailure.js');
type ToolCall = import('../src/agents/declarationOfCapital/decisionTools.js').ToolCall;
type CapitalRunInput = import('../evals/capitalRun.js').CapitalRunInput;
type ClientDocumentRow = import('../src/db/types.js').ClientDocumentRow;
type ClientFileRow = import('../src/db/types.js').ClientFileRow;
type ClientRow = import('../src/db/types.js').ClientRow;
type MessageRow = import('../src/db/types.js').MessageRow;

const AT = new Date('2026-03-01T08:00:00Z');
const SAID = 'יש לי חשבון בנק בהפועלים וגם בלאומי. אין לי רכב.';
const CLIENT = { id: 'client-1', name: 'ישראל ישראלי', agent_fields: {} } as unknown as ClientRow;
const HISTORY = [{ id: 'm1', direction: 'inbound', subject: '', body: SAID, blocked: null }] as unknown as MessageRow[];

const row = (id: string, typeKey: string, status: string, name: string): ClientDocumentRow =>
  ({ id, client_id: 'client-1', name, description: null, status, type_key: typeKey, paper_key: null, verification: null, resolution_evidence: null, replaced_by: null, created_at: AT, updated_at: AT }) as ClientDocumentRow;
const file = (id: string, matchedDocumentId: string | null, documentType: string): ClientFileRow =>
  ({
    id,
    client_id: 'client-1',
    message_id: 'm1',
    client_document_id: null,
    filename: `${id}.pdf`,
    analysis_status: 'done',
    analysis: { document_kind: 'אישור', summary: 'אישור', subject_name: 'ישראל ישראלי', issuer_name: null, matched_document_id: matchedDocumentId, match_dropped: null, legible: true, confidence: 'high', injection_suspected: false, document_type: documentType },
    blocked: null,
    parent_file_id: null,
  }) as unknown as ClientFileRow;

/** The list of the test client: an open bank row, an open vehicle row, and two rows that wait for their file. */
const LIST = (): ClientDocumentRow[] => [
  row('doc-bank', 'bank_balance', 'unresolved', 'אישור יתרות בנק ליום 31.12.2025'),
  row('doc-vehicle', 'vehicle', 'unresolved', 'רישיון רכב'),
  row('doc-mortgage', 'mortgage_balance', 'pending', 'אישור יתרת משכנתא ליום 31.12.2025'),
  row('doc-prior', 'prior_declaration', 'pending', 'הצהרת הון קודמת'),
];

function start(over: Partial<CapitalRunInput> = {}) {
  const documents = over.documents ?? LIST();
  const files = over.files ?? [];
  return startCapitalRun({
    ctx: { windowOpen: true, templates: [], tools: CAPITAL_TOOLS },
    documents,
    files,
    intakeOf: (rows, received) => buildIntakeState(CLIENT, HISTORY, rows, received),
    ...over,
  });
}

const QUOTE = { evidence_message_id: 'm1', evidence_quote: 'יש לי חשבון בנק בהפועלים' };
const decide = (documentId: string, resolution: 'required' | 'not_required', quote = QUOTE.evidence_quote): ToolCall => ({
  name: 'decide_if_document_type_is_required',
  args: { document_id: documentId, resolution, evidence_message_id: 'm1', evidence_quote: quote, proven_by_file_id: '' },
});
const add = (name: string, anchor = 'doc-bank'): ToolCall => ({
  name: 'add_required_document_to_client_list',
  args: { anchor_document_id: anchor, name, description: '', already_provided: false, file_ids: [], paper_key: '', ...QUOTE, proven_by_file_id: '' },
});
const attach = (fileId: string, documentId: string): ToolCall => ({ name: 'attach_received_file_to_required_document', args: { file_id: fileId, document_id: documentId, evidence_message_id: '', evidence_quote: '' } });
const say = (text = 'תודה, רשמתי.'): ToolCall => ({ name: 'send_free_text_whatsapp_message_to_client', args: { text, send_at: 'asap', reasoning: 'r' } });
const finish = (): ToolCall => ({ name: 'finish_collection_because_everything_is_settled', args: { reasoning: 'r' } });
const outputs = (step: { results: { output: string }[] }): string[] => step.results.map((r) => r.output);

describe('a run of the declaration of capital planner in memory', () => {
  it('the production case: the decision alone, then its items alone, are both refused with the texts of the app', () => {
    const run = start();
    const [first] = outputs(run.step([decide('doc-bank', 'required')]));
    assert.match(first!, /^refused: decide_if_document_type_is_required \(resolution required\) for document doc-bank was NOT applied: .* in the same turn call add_required_document_to_client_list once for each item/);
    assert.equal(checkOfRefusal(first!.slice('refused: '.length)), 'instances_at_least_one');
    const second = outputs(run.step([add('אישור יתרות — בנק הפועלים'), add('אישור יתרות — בנק לאומי')]));
    for (const text of second) assert.match(text, /^refused: add_required_document_to_client_list: document doc-bank is not marked required yet, so nothing was added/);
    const last = run.step([say()]);
    assert.equal(last.ended, true);
    const outcome = run.outcome();
    assert.equal(outcome.ending, 'message');
    assert.equal(outcome.refusals.length, 3);
    assert.deepEqual(outcome.correctedRefusals, []);
    assert.deepEqual(outcome.changes.resolutions, []);
    assert.equal(outcome.documents.find((d) => d.id === 'doc-bank')!.status, 'unresolved');
  });

  it('the model puts the refusal right: the list changes, and the refusal is counted as corrected', () => {
    const run = start();
    run.step([decide('doc-bank', 'required')]);
    const second = outputs(run.step([decide('doc-bank', 'required'), add('אישור יתרות — בנק הפועלים')]));
    assert.deepEqual(second, ['resolved required · 1 rows — document ids doc-bank', 'created "אישור יתרות — בנק הפועלים" — document id doc-bank']);
    run.step([say()]);
    const outcome = run.outcome();
    assert.deepEqual(outcome.refusals, []);
    assert.equal(outcome.correctedRefusals.length, 1);
    assert.equal(outcome.changes.resolutions.length, 1);
    const bank = outcome.documents.find((d) => d.id === 'doc-bank')!;
    assert.deepEqual([bank.status, bank.name], ['pending', 'אישור יתרות — בנק הפועלים']);
  });

  it('a change of turn 1 is known in turn 2: a second item under the decided row is accepted, and counts with the row', () => {
    const run = start();
    run.step([decide('doc-bank', 'required'), add('אישור יתרות — בנק הפועלים')]);
    const second = outputs(run.step([add('אישור יתרות — בנק לאומי')]));
    assert.deepEqual(second, ['created "אישור יתרות — בנק לאומי" — document id eval-row-1']);
    const outcome = run.outcome();
    assert.deepEqual(outcome.refusals, []);
    const resolution = outcome.changes.resolutions[0]!;
    assert.equal(resolution.resolution === 'required' && resolution.instances.length, 2);
    assert.deepEqual(outcome.changes.addedInstances, []);
    assert.deepEqual(outcome.documents.filter((d) => d.type_key === 'bank_balance').map((d) => [d.id, d.status]), [['doc-bank', 'pending'], ['eval-row-1', 'pending']]);
  });

  it('a row decided in turn 1 cannot be decided again in turn 2', () => {
    const run = start();
    run.step([decide('doc-vehicle', 'not_required', 'אין לי רכב')]);
    const [again] = outputs(run.step([decide('doc-vehicle', 'not_required', 'אין לי רכב')]));
    assert.match(again!, /^refused: /);
  });

  it('an item under a row that is no row of the client is refused, and stays a refusal when it is never put right', () => {
    const run = start();
    const [text] = outputs(run.step([add('חשבון', 'doc-nope')]));
    assert.equal(checkOfRefusal(text!.slice('refused: '.length)), 'add_instance_anchor_is_resolved_row');
    run.step([say()]);
    const outcome = run.outcome();
    assert.equal(outcome.refusals.length, 1);
    assert.deepEqual(outcome.correctedRefusals, []);
  });

  it('a file attach is answered with the outcome of the file check: approved by default, and the row is closed', () => {
    const run = start({ files: [file('f1', 'doc-prior', 'prior_declaration')] });
    const [text] = outputs(run.step([attach('f1', 'doc-prior')]));
    assert.match(text!, /verification: APPROVED — the document is closed/);
    const outcome = run.outcome();
    assert.equal(outcome.documents.find((d) => d.id === 'doc-prior')!.status, 'approved');
    assert.deepEqual(outcome.changes.matched_files.map((m) => [m.file_id, m.document_id]), [['f1', 'doc-prior']]);
    assert.deepEqual(outcome.refusals, []);
  });

  it('a file attach the company check of the app refuses is answered with the code and its sentence, and nothing is attached', () => {
    // The file names no company, and the call gives no words of the client that tie it to the mortgage row.
    const run = start({ files: [file('f1', 'doc-mortgage', 'mortgage_balance')] });
    const [text] = outputs(run.step([attach('f1', 'doc-mortgage')]));
    assert.match(text!, /^refused: company_unidentified_no_client_quote — the company of the file was not recognised/);
    const outcome = run.outcome();
    assert.equal(outcome.documents.find((d) => d.id === 'doc-mortgage')!.status, 'pending');
    assert.deepEqual(outcome.changes.matched_files, []);
    assert.equal(outcome.refusals.length, 1);
  });

  it('a file check the case sets as rejected: the result says why, and the row waits again', () => {
    const run = start({ files: [file('f1', 'doc-prior', 'prior_declaration')], fileCheck: () => parseFileCheck('rejected: ההצהרה היא של שנה אחרת') });
    const [text] = outputs(run.step([attach('f1', 'doc-prior')]));
    assert.match(text!, /verification: REJECTED: ההצהרה היא של שנה אחרת — the row is pending again/);
    assert.equal(run.outcome().documents.find((d) => d.id === 'doc-prior')!.status, 'pending');
  });

  it('the finish call is judged on the list as it is in its turn', () => {
    const documents = [row('doc-vehicle', 'vehicle', 'unresolved', 'רישיון רכב'), row('doc-mortgage', 'mortgage_balance', 'approved', 'אישור יתרת משכנתא')];
    const early = start({ documents });
    assert.match(outputs(early.step([finish()]))[0]!, /^refused: /);
    const run = start({ documents });
    run.step([decide('doc-vehicle', 'not_required', 'אין לי רכב')]);
    const last = run.step([finish()]);
    assert.equal(last.ended, true);
    assert.equal(run.outcome().ending, 'goal_complete');
  });

  it('nothing is accepted after the run ended', () => {
    const run = start();
    run.step([say()]);
    assert.match(outputs(run.step([decide('doc-vehicle', 'not_required', 'אין לי רכב')]))[0]!, /^refused: /);
  });
});

describe('a declaration of capital case of the AI tests', () => {
  const { stage, ctx, cases } = loadStage('planner');
  const BANK = (cases as unknown as { id: string; thread: { direction: string; body: string }[]; expects: { max_corrected_refusals?: number } }[]).find((c) => c.id === 'dec_66')!;
  const said = BANK.thread.filter((m) => m.direction === 'inbound').at(-1)!.body;
  const quote = { evidence_message_id: 'msg-4', evidence_quote: said };
  const decideBank: ToolCall = { name: 'decide_if_document_type_is_required', args: { document_id: 'doc-bank_balance', resolution: 'required', ...quote, proven_by_file_id: '' } };
  const addBank: ToolCall = {
    name: 'add_required_document_to_client_list',
    args: { anchor_document_id: 'doc-bank_balance', name: 'אישור יתרות ליום 31.12.2025 — בנק הפועלים', description: '', already_provided: false, file_ids: [], paper_key: '', ...quote, proven_by_file_id: '' },
  };
  const reply = say('תודה. אשמח לקבל אישור יתרות מבנק הפועלים.');
  async function judgeCase(c: unknown, turns: ToolCall[][]): Promise<{ failed: string[]; info: Record<string, unknown> }> {
    const calls = turns.flatMap((made, i) => made.map((k) => ({ ...k, turn: i + 1 })));
    const { checks, info } = await stage.judge(c as never, { calls, texts: [], turns: turns.length, ended: 'terminal' }, ctx);
    return { failed: checks.filter((k) => !k.pass).map((k) => k.key), info: info as Record<string, unknown> };
  }
  const judge = (...turns: ToolCall[][]) => judgeCase(BANK, turns);
  const caseOf = (id: string) => (cases as unknown as { id: string }[]).find((c) => c.id === id)!;

  it('the decision and its item in one turn pass every check', async () => {
    const { failed, info } = await judge([decideBank, addBank], [reply]);
    assert.deepEqual(failed, []);
    assert.deepEqual(info.corrected_refusals, []);
  });

  it('the decision in turn 1 and its item in turn 2 fail the case, as the app refuses both', async () => {
    const { failed, info } = await judge([decideBank], [addBank], [reply]);
    assert.ok(failed.includes('gate'));
    assert.ok(failed.includes('resolved_documents'));
    assert.equal((info.refusals as string[]).length, 2);
  });

  it('a refusal the model put right fails only a case that accepts none', async () => {
    assert.equal(BANK.expects.max_corrected_refusals, 0);
    const { failed, info } = await judge([decideBank], [decideBank, addBank], [reply]);
    assert.deepEqual(failed, ['corrected_refusals']);
    assert.equal((info.corrected_refusals as string[]).length, 1);
  });

  it('vehicle details recorded one turn after the item was added, by the id of its row, count as stated on the new item', async () => {
    const said = { evidence_message_id: 'msg-4', evidence_quote: 'את הקבלה של הרכב אין לי', proven_by_file_id: '' };
    const addCar: ToolCall = {
      name: 'add_required_document_to_client_list',
      args: { anchor_document_id: 'doc-car-licence', name: 'הצהרת הלקוח על הרכב - מאזדה 3', description: '', already_provided: false, file_ids: [], paper_key: 'vehicle_declaration', ...said },
    };
    const removeReceipt: ToolCall = { name: 'remove_document_from_client_list', args: { document_id: 'doc-car-receipt', ...said } };
    const details = (target: { document_id: string; instance_name: string }): ToolCall => ({
      name: 'record_vehicle_details_stated_by_client',
      args: { ...target, manufacturer: '', model: '', production_year: 0, license_plate: '', purchase_cost: 85000, currency: 'ILS', evidence_message_id: 'msg-4', evidence_quote: 'שילמתי עליו 85,000 ש"ח' },
    });
    const thanks = say('תודה ישראל! רשמתי את עלות הרכישה: 85,000 ש"ח. את רישיון הרכב אפשר לצרף כאן בשיחה.');

    // The add result names the id of the new row; the next turn records the details on that id.
    const [first] = playCapitalCase(caseOf('dec_26'), ctx, [[addCar, removeReceipt]]);
    assert.match(first![0]!, /— document id eval-row-1$/);
    const byId = await judgeCase(caseOf('dec_26'), [[addCar, removeReceipt], [details({ document_id: 'eval-row-1', instance_name: '' })], [thanks]]);
    assert.deepEqual(byId.failed, []);

    // By the name of the item, one turn late: refused, as in the app. Put right by the id, the case passes with one corrected refusal.
    const byName = await judgeCase(caseOf('dec_26'), [
      [addCar, removeReceipt],
      [details({ document_id: '', instance_name: 'הצהרת הלקוח על הרכב - מאזדה 3' })],
      [details({ document_id: 'eval-row-1', instance_name: '' })],
      [thanks],
    ]);
    assert.deepEqual(byName.failed, []);
    assert.equal((byName.info.corrected_refusals as string[]).length, 1);
  });

  it('an item that a file proves is named by code after the company of the file, and its add call still names the row', () => {
    const proof = { evidence_message_id: '', evidence_quote: '', proven_by_file_id: 'file-phoenix' };
    const decideFund: ToolCall = { name: 'decide_if_document_type_is_required', args: { document_id: 'doc-study', resolution: 'required', ...proof } };
    const addFund: ToolCall = {
      name: 'add_required_document_to_client_list',
      args: { anchor_document_id: 'doc-study', name: 'קרן השתלמות בהפניקס - אישור מס להצהרת הון ליום 31.12.2025', description: '', already_provided: false, file_ids: ['file-phoenix'], paper_key: '', ...proof },
    };
    const [first] = playCapitalCase(caseOf('dec_35'), ctx, [[decideFund, addFund]]);
    assert.equal(first![0], 'resolved required · 1 rows — document ids doc-study');
    assert.match(first![1]!, /^created ".+" · 1 file — document id doc-study · verification: APPROVED/);
  });

  it('a case that sets a fixed tool result is refused when the cases are loaded', () => {
    assert.throws(() => withoutFixedResults({ cases: [{ id: 'dec_x', tool_results: { tie_file: 'tied' } }] }), /dec_x set tool_results/);
    assert.doesNotThrow(() => withoutFixedResults({ cases: [{ id: 'dec_y' }] }));
  });
});
