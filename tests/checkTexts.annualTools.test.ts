import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addRequiredDocument } from '../src/agents/annualReport/tools/addRequiredDocument.js';
import { attachReceivedFile } from '../src/agents/annualReport/tools/attachReceivedFile.js';
import { markReceivedOutsideWhatsapp } from '../src/agents/annualReport/tools/markReceivedOutsideWhatsapp.js';
import { markTypeNotRequired } from '../src/agents/annualReport/tools/markTypeNotRequired.js';
import { removeDocument } from '../src/agents/annualReport/tools/removeDocument.js';
import type { ListLine, StandaloneTool, ToolAction, ToolView } from '../src/agents/annualReport/tools/types.js';
import { freshRunState } from '../src/agents/declarationOfCapital/decisionJudge.js';
import { validateEvidence, validateProvenByFile, type DecisionContext, type IntakeDecisionState } from '../src/agents/declarationOfCapital/decisionSchema.js';
import type { ParsedToolCall } from '../src/agents/declarationOfCapital/decisionTools.js';
import { selfEvidentItemName, type SelfEvidentFile } from '../src/agents/declarationOfCapital/selfEvidentFiles.js';
import type { ClientFileRow } from '../src/db/types.js';
import { checkOfRefusal } from '../src/agents/shared/checkFailure.js';

// openspec `code-gates`, "A failed code check of the planner stage is known by its id": every refusal these tests
// read came out of the real flow, so each must resolve to the check that wrote it.
const fromACheck = (text: string): string => {
  assert.notEqual(checkOfRefusal(text), null, `no check is noted for the refusal: ${text}`);
  return text;
};

// Every failure text written in the tools of the annual report planner
// (src/agents/annualReport/tools/), pinned in full (openspec `code-gates`,
// "Every code check is its own file"): the checks move to their own files, and
// no text, no order and no first failing check may change on the way.
//
// Each case calls the tool's own `check`, the function the step runner calls
// (standaloneStep.ts), with the call as the runner parses it: the shared name
// in `name`, the name the model called in `calledAs`.
//
// The texts of the shared rules these tools call (the evidence of a quote, a
// file as proof) are written in decisionSchema.ts and pinned by its own tests.
// Here only the part these tools write is pinned: what the call is named in
// such a text, and that the shared rule runs at its place in the order. The
// expected text of such a case is built by the shared rule itself.

const ADD = 'add_required_document_to_client_list';
const ATTACH = 'attach_received_file_to_required_document';
const OUTSIDE = 'mark_document_as_received_outside_whatsapp';
const NOT_REQUIRED = 'mark_document_type_as_not_required';
const REMOVE = 'remove_document_from_client_list';

const WORKED = 'I worked at Intel and at Bank Leumi';
const MESSAGES = new Map([['m1', WORKED]]);

const line = (id: string, status: string, name: string, typeKey: string | null = 'ar_form_106', multiInstance = true): ListLine => ({ id, name, status, typeKey, multiInstance });

const OPEN_106 = line('doc-106', 'unresolved', 'Form 106');
const INTEL = line('doc-intel', 'pending', 'Form 106 - Intel');
const OFFICE = line('doc-free', 'pending', 'Office paper', null, false);
const BOOKS = line('doc-books', 'pending', 'Profit and loss report', 'ar_business_books', false);
const BOOKS_OPEN = line('doc-books-open', 'unresolved', 'Business books', 'ar_business_books', false);
const DONATIONS = line('doc-donations', 'not_required', 'Donation receipts', 'ar_donation_receipts');
const REMOVED = line('doc-old', 'retired', 'Form 106 - Old employer');
const LINES = [OPEN_106, INTEL, OFFICE, BOOKS, DONATIONS, REMOVED];

const file = (id: string, over: Partial<ClientFileRow> = {}): ClientFileRow =>
  ({ id, client_id: 'c1', client_document_id: null, parent_file_id: null, filename: `${id}.pdf`, analysis_status: 'done', analysis: null, ...over }) as ClientFileRow;

const FILES = [
  file('f1'),
  file('cut', { analysis_status: 'split' }),
  file('bad', { analysis_status: 'blocked' }),
  file('odd', { analysis: { injection_suspected: true, legible: true } as ClientFileRow['analysis'] }),
  file('blur', { analysis: { injection_suspected: false, legible: false } as ClientFileRow['analysis'] }),
];

const intakeOf = (over: Partial<IntakeDecisionState> = {}): IntakeDecisionState => ({ resolvable: [], typedRows: [], inboundTexts: MESSAGES, allSettled: false, ...over });

/** What a check reads: the list, the files and the client's messages. `intake: null` = a client with no document list. */
function viewOf(over: { lines?: readonly ListLine[]; files?: readonly ClientFileRow[]; intake?: IntakeDecisionState | null } = {}): ToolView {
  const intake = over.intake === undefined ? intakeOf() : over.intake;
  const ctx: DecisionContext = { windowOpen: true, templates: [], ...(intake ? { intake } : {}) };
  return { ctx, lines: over.lines ?? LINES, files: over.files ?? FILES, state: freshRunState(), live: { hasDocuments: true, allSettled: false }, trigger: null };
}

/** The call as the step runner parses it for a tool with a name of its own. */
const callOf = (tool: StandaloneTool, args: Record<string, unknown>): ParsedToolCall => ({ name: tool.sharedName, calledAs: tool.name, args });

/** The refusal a call is answered with; null when the call is accepted. */
function refusalOf(tool: StandaloneTool, args: Record<string, unknown>, view: ToolView = viewOf()): string | null {
  const judged = tool.check(callOf(tool, args), view);
  return judged.ok ? null : fromACheck(judged.refusal);
}

/** What an accepted call asks for; fails the test when the call is refused. */
function actionOf(tool: StandaloneTool, args: Record<string, unknown>, view: ToolView = viewOf()): ToolAction {
  const judged = tool.check(callOf(tool, args), view);
  if (!judged.ok) throw new Error(`refused: ${judged.refusal}`);
  return judged.value;
}

/** The text a shared rule throws. */
function thrownBy(rule: () => unknown): string {
  try {
    rule();
  } catch (err) {
    return (err as Error).message;
  }
  throw new Error('the shared rule accepted the value');
}

/** The three ways the evidence of a quote fails, as [the call's evidence parameters, the text the shared rule gives for a call named `what`]. */
const badEvidence = (what: string): [Record<string, unknown>, string][] => [
  [{ evidence_message_id: '', evidence_quote: '' }, thrownBy(() => validateEvidence(null, MESSAGES, what))],
  [{ evidence_message_id: 'm9', evidence_quote: WORKED }, thrownBy(() => validateEvidence({ message_id: 'm9', quote: WORKED }, MESSAGES, what))],
  [{ evidence_message_id: 'm1', evidence_quote: 'I worked at Google' }, thrownBy(() => validateEvidence({ message_id: 'm1', quote: 'I worked at Google' }, MESSAGES, what))],
];

const GOOD_QUOTE = { evidence_message_id: 'm1', evidence_quote: WORKED };
const BAD_QUOTE = { evidence_message_id: 'm1', evidence_quote: 'I worked at Google' };

describe('pinned failure texts of add_required_document_to_client_list', () => {
  const add = (over: Record<string, unknown>) => ({ document_id: 'doc-106', name: 'Form 106 - Bank Leumi', description: '', already_provided: false, file_ids: [], ...GOOD_QUOTE, proven_by_file_id: '', ...over });
  const refusal = (over: Record<string, unknown>, view?: ToolView) => refusalOf(addRequiredDocument, add(over), view);

  it('the client has no document list', () => {
    assert.equal(refusal({}, viewOf({ intake: null })), 'add_required_document_to_client_list: this client has no document list');
  });

  it('the id is not a line of the list', () => {
    assert.equal(refusal({ document_id: 'nope' }), "add_required_document_to_client_list: document nope is not a line of this client's list — give the id of a line of the document type");
    // An id that is missing or only spaces is an empty id.
    assert.equal(refusal({ document_id: '  ' }), "add_required_document_to_client_list: document  is not a line of this client's list — give the id of a line of the document type");
    assert.equal(refusal({ document_id: undefined }), "add_required_document_to_client_list: document  is not a line of this client's list — give the id of a line of the document type");
  });

  it('the line belongs to no document type', () => {
    assert.equal(refusal({ document_id: 'doc-free' }), 'add_required_document_to_client_list: "Office paper" belongs to no document type — give the id of a line of the document type');
  });

  it('the name is empty', () => {
    const text = 'add_required_document_to_client_list: the name is empty — name the concrete document, with the employer or the company';
    assert.equal(refusal({ name: '' }), text);
    assert.equal(refusal({ name: ' \n ' }), text);
    assert.equal(refusal({ name: undefined }), text);
  });

  it('the name is longer than 200 characters', () => {
    assert.equal(refusal({ name: 'a'.repeat(201) }), 'add_required_document_to_client_list: the name has 201 characters — give at most 200');
    assert.equal(refusal({ name: 'a'.repeat(1234) }), 'add_required_document_to_client_list: the name has 1234 characters — give at most 200');
    // The spaces around a name do not count, and exactly 200 characters are allowed.
    assert.equal(refusal({ name: `  ${'a'.repeat(200)}  ` }), null);
  });

  it('a type that allows one document already has it', () => {
    const text = 'add_required_document_to_client_list: this document type allows one document only, and the list already has it: "Profit and loss report", id doc-books';
    assert.equal(refusal({ document_id: 'doc-books', name: 'Another report' }), text);
    // Also when the call names an open line of the type: the refusal names the document, not the line of the call.
    assert.equal(refusal({ document_id: 'doc-books-open', name: 'Another report' }, viewOf({ lines: [BOOKS_OPEN, BOOKS] })), text);
    // Every status of a document counts, a removed document and an open line do not.
    for (const status of ['claimed', 'collected', 'approved']) {
      assert.equal(refusal({ document_id: 'doc-books-open', name: 'Another report' }, viewOf({ lines: [BOOKS_OPEN, { ...BOOKS, status }] })), text, status);
    }
    assert.equal(refusal({ document_id: 'doc-books-open', name: 'Another report' }, viewOf({ lines: [BOOKS_OPEN, { ...BOOKS, status: 'retired' }] })), null);
    assert.equal(refusal({ document_id: 'doc-books-open', name: 'Another report' }, viewOf({ lines: [BOOKS_OPEN, { ...BOOKS, status: 'not_required' }] })), null);
    // A type that allows several documents takes a second one.
    assert.equal(refusal({ document_id: 'doc-intel' }), null);
  });

  it('the list already has a document of that name', () => {
    const text = 'add_required_document_to_client_list: the list already has "Form 106 - Intel", id doc-intel — use that id; add another document only under a name that tells the two apart';
    assert.equal(refusal({ document_id: 'doc-intel', name: 'Form 106 - Intel' }), text);
    // Letter case and spaces do not tell two names apart, and the open line of the type may be the one named.
    assert.equal(refusal({ document_id: 'doc-106', name: '  form 106  -\tINTEL ' }), text);
    // A removed document of that name does not count.
    assert.equal(refusal({ name: 'Form 106 - Old employer' }), null);
  });

  it('the name is compared after a self-evident file added its company to it', () => {
    const proof: SelfEvidentFile = { typeKey: 'ar_study_fund', institutionKey: 'phoenix', issuer: 'הפניקס', holders: ['ישראל ישראלי'], matched: 'client', employer: null };
    const named = selfEvidentItemName('Study fund', proof);
    assert.notEqual(named, 'Study fund');
    const lines = [line('doc-fund-open', 'unresolved', 'Study fund (open)', 'ar_study_fund'), line('doc-fund', 'pending', named, 'ar_study_fund')];
    const view = viewOf({ lines, intake: intakeOf({ selfEvidentFiles: new Map([['f1', proof]]) }) });
    const byFile = { document_id: 'doc-fund-open', name: 'Study fund', evidence_message_id: '', evidence_quote: '', proven_by_file_id: 'f1', file_ids: ['f1'] };
    assert.equal(refusal(byFile, view), `add_required_document_to_client_list: the list already has "${named}", id doc-fund — use that id; add another document only under a name that tells the two apart`);
    // On the client's words the name stays as written, so it is another document.
    assert.equal(refusal({ ...byFile, ...GOOD_QUOTE, proven_by_file_id: '' }, view), null);
  });

  it('the evidence rule names the call by the tool and the first 80 characters of the name', () => {
    for (const [evidence, text] of badEvidence(`${ADD} "Form 106 - Bank Leumi"`)) assert.equal(refusal(evidence), text);
    const long = 'b'.repeat(100);
    for (const [evidence, text] of badEvidence(`${ADD} "${'b'.repeat(80)}"`)) assert.equal(refusal({ name: long, ...evidence }), text);
  });

  it('the file-as-proof rule names the call the same way, and a refusal is cut at 500 characters', () => {
    const what = `${ADD} "Form 106 - Bank Leumi"`;
    const proof: SelfEvidentFile = { typeKey: 'ar_study_fund', institutionKey: 'phoenix', issuer: 'הפניקס', holders: ['ישראל ישראלי'], matched: 'client', employer: null };
    const intake = intakeOf({ selfEvidentFiles: new Map([['f1', proof]]) });
    const asked = { name: 'Form 106 - Bank Leumi', description: null, alreadyProvided: false, fileIds: [], paperKey: null, statedCost: null, statedVehicle: null };
    const row = { id: 'doc-106', status: 'unresolved' as const, typeKey: 'ar_form_106', multiInstance: true };
    const shared = (fileId: string) => thrownBy(() => validateProvenByFile(fileId, { kind: 'resolve', row, instances: [asked] }, intake, what));
    const byFile = (fileId: string) => ({ evidence_message_id: '', evidence_quote: '', proven_by_file_id: fileId });
    const view = viewOf({ intake });
    // A file that is not self-evident, and a self-evident file of another type.
    assert.equal(refusal(byFile('f2'), view), shared('f2'));
    assert.equal(refusal(byFile('f1'), view), shared('f1'));
    assert.notEqual(shared('f1'), shared('f2').replace('f2', 'f1'));
    const longId = 'x'.repeat(400);
    assert.ok(shared(longId).length > 500);
    assert.equal(refusal(byFile(longId), view), shared(longId).slice(0, 500));
    // A quote wins when both are given: the file is not read.
    assert.equal(refusal({ ...BAD_QUOTE, proven_by_file_id: 'f2' }, view), badEvidence(what)[2]![1]);
    assert.equal(refusal({ ...GOOD_QUOTE, proven_by_file_id: 'f2' }, view), null);
  });

  it('a call that breaks two rules is answered by the first one', () => {
    const noList = viewOf({ intake: null });
    // no list → unknown line → line of no type → the name → one document only → the evidence → the same name
    assert.equal(refusal({ document_id: 'nope', name: '' }, noList), 'add_required_document_to_client_list: this client has no document list');
    assert.equal(refusal({ document_id: 'nope', name: '', ...BAD_QUOTE }), "add_required_document_to_client_list: document nope is not a line of this client's list — give the id of a line of the document type");
    assert.equal(refusal({ document_id: 'doc-free', name: '' }), 'add_required_document_to_client_list: "Office paper" belongs to no document type — give the id of a line of the document type');
    assert.equal(refusal({ document_id: 'doc-free', name: 'a'.repeat(201) }), 'add_required_document_to_client_list: "Office paper" belongs to no document type — give the id of a line of the document type');
    assert.equal(refusal({ document_id: 'doc-books', name: '' }), 'add_required_document_to_client_list: the name is empty — name the concrete document, with the employer or the company');
    assert.equal(refusal({ document_id: 'doc-books', name: 'a'.repeat(201), ...BAD_QUOTE }), 'add_required_document_to_client_list: the name has 201 characters — give at most 200');
    assert.equal(
      refusal({ document_id: 'doc-books', name: 'Profit and loss report', ...BAD_QUOTE }),
      'add_required_document_to_client_list: this document type allows one document only, and the list already has it: "Profit and loss report", id doc-books',
    );
    // A name that is already on the list, on words that are not the client's: the evidence rule answers.
    assert.equal(refusal({ document_id: 'doc-intel', name: 'Form 106 - Intel', ...BAD_QUOTE }), badEvidence(`${ADD} "Form 106 - Intel"`)[2]![1]);
    assert.equal(refusal({ document_id: 'doc-intel', name: 'Form 106 - Intel', evidence_message_id: '', evidence_quote: '', proven_by_file_id: 'f2' }), thrownBy(() => validateProvenByFile('f2', { kind: 'resolve', row: { id: 'doc-intel', status: 'unresolved', typeKey: 'ar_form_106', multiInstance: true }, instances: [] }, intakeOf(), `${ADD} "Form 106 - Intel"`)));
  });

  it('an accepted call turns the open line of the type into the document, or adds a line when none is open', () => {
    const onOpen = actionOf(addRequiredDocument, add({ document_id: 'doc-intel' }));
    assert.equal(onOpen.kind, 'change_list');
    if (onOpen.kind !== 'change_list') return;
    assert.deepEqual(onOpen.changes.resolutions.map((r) => [r.documentId, r.resolution]), [['doc-106', 'required']]);
    assert.deepEqual(onOpen.changes.addedInstances, []);
    const added = actionOf(addRequiredDocument, add({ document_id: 'doc-intel' }), viewOf({ lines: [INTEL] }));
    if (added.kind !== 'change_list') return assert.fail(added.kind);
    assert.deepEqual(added.changes.resolutions, []);
    assert.deepEqual(added.changes.addedInstances.map((a) => [a.anchorDocumentId, a.instances[0]!.name, a.evidence]), [['doc-intel', 'Form 106 - Bank Leumi', { message_id: 'm1', quote: WORKED }]]);
  });
});

describe('pinned failure texts of attach_received_file_to_required_document', () => {
  const refusal = (fileId: unknown, documentId: unknown, view?: ToolView) => refusalOf(attachReceivedFile, { file_id: fileId, document_id: documentId, evidence_message_id: '', evidence_quote: '' }, view);

  it('the file is not a received file of the client', () => {
    assert.equal(refusal('nope', 'doc-intel'), 'attach_received_file_to_required_document: file nope is not a received file of this client');
    assert.equal(refusal(undefined, 'doc-intel'), 'attach_received_file_to_required_document: file  is not a received file of this client');
  });

  it('the file was cut into parts', () => {
    assert.equal(refusal('cut', 'doc-intel'), 'attach_received_file_to_required_document: file cut holds several documents and was cut into parts — attach each part on its own');
  });

  it('the file could not be read safely', () => {
    // Blocked by the injection screen, flagged by the content analysis, or not legible.
    assert.equal(refusal('bad', 'doc-intel'), 'attach_received_file_to_required_document: file bad could not be read safely, so it counts as no document — ask the client to send it again');
    assert.equal(refusal('odd', 'doc-intel'), 'attach_received_file_to_required_document: file odd could not be read safely, so it counts as no document — ask the client to send it again');
    assert.equal(refusal('blur', 'doc-intel'), 'attach_received_file_to_required_document: file blur could not be read safely, so it counts as no document — ask the client to send it again');
  });

  it('the id is not a line of the list', () => {
    assert.equal(refusal('f1', 'nope'), "attach_received_file_to_required_document: document nope is not a line of this client's list");
    assert.equal(refusal('f1', undefined), "attach_received_file_to_required_document: document  is not a line of this client's list");
  });

  it('the line is not a document the client was asked for', () => {
    assert.equal(
      refusal('f1', 'doc-106'),
      'attach_received_file_to_required_document: "Form 106" is not a document the client was asked for (the line is still open) — add the document with add_required_document_to_client_list and name this file in file_ids',
    );
    assert.equal(
      refusal('f1', 'doc-donations'),
      'attach_received_file_to_required_document: "Donation receipts" is not a document the client was asked for (it is marked not required) — add the document with add_required_document_to_client_list and name this file in file_ids',
    );
  });

  it('a call that breaks two rules is answered by the first one', () => {
    // unknown file → cut file → unreadable file → unknown line → open line
    assert.equal(refusal('nope', 'nope'), 'attach_received_file_to_required_document: file nope is not a received file of this client');
    assert.equal(refusal('nope', 'doc-106'), 'attach_received_file_to_required_document: file nope is not a received file of this client');
    assert.equal(refusal('cut', 'nope'), 'attach_received_file_to_required_document: file cut holds several documents and was cut into parts — attach each part on its own');
    assert.equal(refusal('cut', 'doc-106'), 'attach_received_file_to_required_document: file cut holds several documents and was cut into parts — attach each part on its own');
    assert.equal(refusal('bad', 'nope'), 'attach_received_file_to_required_document: file bad could not be read safely, so it counts as no document — ask the client to send it again');
    assert.equal(refusal('blur', 'doc-donations'), 'attach_received_file_to_required_document: file blur could not be read safely, so it counts as no document — ask the client to send it again');
  });

  it('a quote that is not the client\'s refuses nothing: the file is attached without evidence', () => {
    const attach = (evidence: Record<string, unknown>) => actionOf(attachReceivedFile, { file_id: 'f1', document_id: 'doc-intel', ...evidence });
    assert.deepEqual(attach(BAD_QUOTE), { kind: 'receive', file: { file_id: 'f1', document_id: 'doc-intel', evidence: null }, outsideDocumentId: null });
    assert.deepEqual(attach({ evidence_message_id: 'm9', evidence_quote: WORKED }), { kind: 'receive', file: { file_id: 'f1', document_id: 'doc-intel', evidence: null }, outsideDocumentId: null });
    assert.deepEqual(attach({ evidence_message_id: '', evidence_quote: '' }), { kind: 'receive', file: { file_id: 'f1', document_id: 'doc-intel', evidence: null }, outsideDocumentId: null });
    assert.deepEqual(attach(GOOD_QUOTE), { kind: 'receive', file: { file_id: 'f1', document_id: 'doc-intel', evidence: { message_id: 'm1', quote: WORKED } }, outsideDocumentId: null });
    // Every status of a document takes a file, a removed one too.
    for (const id of ['doc-intel', 'doc-free', 'doc-books', 'doc-old']) assert.equal(refusalOf(attachReceivedFile, { file_id: 'f1', document_id: id, evidence_message_id: '', evidence_quote: '' }), null, id);
  });
});

describe('pinned failure texts of mark_document_as_received_outside_whatsapp', () => {
  const refusal = (documentId: unknown, view?: ToolView) => refusalOf(markReceivedOutsideWhatsapp, { document_id: documentId }, view);
  const withStatus = (status: string) => viewOf({ lines: [{ ...INTEL, status }] });

  it('the id is not a line of the list', () => {
    assert.equal(refusal('nope'), "mark_document_as_received_outside_whatsapp: document nope is not a line of this client's list");
    assert.equal(refusal(undefined), "mark_document_as_received_outside_whatsapp: document  is not a line of this client's list");
  });

  it('the line is not a document the client was asked for', () => {
    assert.equal(refusal('doc-106'), 'mark_document_as_received_outside_whatsapp: "Form 106" is not a document the client was asked for — add it with add_required_document_to_client_list and already_provided true');
    assert.equal(
      refusal('doc-donations'),
      'mark_document_as_received_outside_whatsapp: "Donation receipts" is not a document the client was asked for — add it with add_required_document_to_client_list and already_provided true',
    );
  });

  it('the document does not wait for the client', () => {
    assert.equal(refusal('doc-intel', withStatus('approved')), 'mark_document_as_received_outside_whatsapp: "Form 106 - Intel" does not wait for the client (approved) — nothing to mark');
    assert.equal(refusal('doc-intel', withStatus('claimed')), 'mark_document_as_received_outside_whatsapp: "Form 106 - Intel" does not wait for the client (claimed) — nothing to mark');
    assert.equal(refusal('doc-intel', withStatus('collected')), 'mark_document_as_received_outside_whatsapp: "Form 106 - Intel" does not wait for the client (collected) — nothing to mark');
    assert.equal(refusal('doc-old'), 'mark_document_as_received_outside_whatsapp: "Form 106 - Old employer" does not wait for the client (retired) — nothing to mark');
    assert.deepEqual(actionOf(markReceivedOutsideWhatsapp, { document_id: 'doc-intel' }), { kind: 'receive', file: null, outsideDocumentId: 'doc-intel' });
    assert.equal(refusal('doc-free'), null);
  });

  it('a call that breaks two rules is answered by the first one', () => {
    // An open line is not a document the client was asked for, and it does not wait for the client either: the first rule answers, without the status.
    for (const status of ['unresolved', 'not_required']) {
      assert.equal(
        refusal('doc-intel', withStatus(status)),
        'mark_document_as_received_outside_whatsapp: "Form 106 - Intel" is not a document the client was asked for — add it with add_required_document_to_client_list and already_provided true',
        status,
      );
    }
  });
});

describe('pinned failure texts of mark_document_type_as_not_required', () => {
  const refusal = (documentId: unknown, evidence: Record<string, unknown> = GOOD_QUOTE, view?: ToolView) => refusalOf(markTypeNotRequired, { document_id: documentId, ...evidence }, view);
  const withStatus = (status: string) => viewOf({ lines: [{ ...INTEL, status }] });

  it('the id is not a line of the list', () => {
    assert.equal(refusal('nope'), "mark_document_type_as_not_required: document nope is not a line of this client's list");
    assert.equal(refusal(undefined), "mark_document_type_as_not_required: document  is not a line of this client's list");
  });

  it('the line is already marked not required', () => {
    assert.equal(refusal('doc-donations'), 'mark_document_type_as_not_required: "Donation receipts" is already marked not required — nothing to do');
  });

  it('the line was already removed', () => {
    assert.equal(refusal('doc-old'), 'mark_document_type_as_not_required: "Form 106 - Old employer" was already removed from the list — nothing to do');
  });

  it('the line is a document, not an open line', () => {
    assert.equal(refusal('doc-intel'), 'mark_document_type_as_not_required: "Form 106 - Intel" is not an open line, it is a document of the list (pending) — a document is removed with remove_document_from_client_list');
    for (const status of ['claimed', 'collected', 'approved']) {
      assert.equal(
        refusal('doc-intel', GOOD_QUOTE, withStatus(status)),
        `mark_document_type_as_not_required: "Form 106 - Intel" is not an open line, it is a document of the list (${status}) — a document is removed with remove_document_from_client_list`,
      );
    }
    // A line of no document type is judged the same way.
    assert.equal(refusal('doc-free'), 'mark_document_type_as_not_required: "Office paper" is not an open line, it is a document of the list (pending) — a document is removed with remove_document_from_client_list');
  });

  it('the evidence rule names the call by the tool and the name of the line', () => {
    for (const [evidence, text] of badEvidence(`${NOT_REQUIRED} of "Form 106"`)) assert.equal(refusal('doc-106', evidence), text);
    const accepted = actionOf(markTypeNotRequired, { document_id: 'doc-106', ...GOOD_QUOTE });
    if (accepted.kind !== 'change_list') return assert.fail(accepted.kind);
    assert.deepEqual(accepted.changes.resolutions, [{ documentId: 'doc-106', resolution: 'not_required', evidence: { message_id: 'm1', quote: WORKED } }]);
  });

  it('a call that breaks two rules is answered by the first one', () => {
    // unknown line → already not required → already removed → a document → the evidence
    assert.equal(refusal('nope', BAD_QUOTE), "mark_document_type_as_not_required: document nope is not a line of this client's list");
    // A settled or removed line is not an open line either: its own rule answers, not the rule of a document.
    assert.equal(refusal('doc-intel', BAD_QUOTE, withStatus('not_required')), 'mark_document_type_as_not_required: "Form 106 - Intel" is already marked not required — nothing to do');
    assert.equal(refusal('doc-intel', BAD_QUOTE, withStatus('retired')), 'mark_document_type_as_not_required: "Form 106 - Intel" was already removed from the list — nothing to do');
    assert.equal(
      refusal('doc-intel', BAD_QUOTE),
      'mark_document_type_as_not_required: "Form 106 - Intel" is not an open line, it is a document of the list (pending) — a document is removed with remove_document_from_client_list',
    );
  });
});

describe('pinned failure texts of remove_document_from_client_list', () => {
  const refusal = (documentId: unknown, evidence: Record<string, unknown> = GOOD_QUOTE, view?: ToolView) => refusalOf(removeDocument, { document_id: documentId, ...evidence }, view);
  const withStatus = (status: string, typeKey: string | null = 'ar_form_106') => viewOf({ lines: [{ ...INTEL, status, typeKey }] });

  it('the id is not a line of the list', () => {
    assert.equal(refusal('nope'), "remove_document_from_client_list: document nope is not a line of this client's list");
    assert.equal(refusal(undefined), "remove_document_from_client_list: document  is not a line of this client's list");
  });

  it('the line belongs to no document type', () => {
    assert.equal(refusal('doc-free'), 'remove_document_from_client_list: "Office paper" belongs to no document type, the office added it — only the office removes it');
  });

  it('the line is an open line', () => {
    assert.equal(refusal('doc-106'), 'remove_document_from_client_list: "Form 106" is an open line, not a document — settle it with mark_document_type_as_not_required');
  });

  it('the line is already marked not required', () => {
    assert.equal(refusal('doc-donations'), 'remove_document_from_client_list: "Donation receipts" is already marked not required — nothing to do');
  });

  it('the document was already removed', () => {
    assert.equal(refusal('doc-old'), 'remove_document_from_client_list: "Form 106 - Old employer" was already removed — nothing to do');
  });

  it('the evidence rule names the call by the tool and the name of the document', () => {
    for (const [evidence, text] of badEvidence(`${REMOVE} of "Form 106 - Intel"`)) assert.equal(refusal('doc-intel', evidence), text);
    // Every status of a document may be removed.
    for (const status of ['pending', 'claimed', 'collected', 'approved']) {
      const accepted = actionOf(removeDocument, { document_id: 'doc-intel', ...GOOD_QUOTE }, withStatus(status));
      if (accepted.kind !== 'change_list') return assert.fail(accepted.kind);
      assert.deepEqual(accepted.changes.retired, [{ documentId: 'doc-intel', evidence: { message_id: 'm1', quote: WORKED } }], status);
    }
  });

  it('a call that breaks two rules is answered by the first one', () => {
    // unknown line → line of no type → open line → not required → removed → the evidence
    assert.equal(refusal('nope', BAD_QUOTE), "remove_document_from_client_list: document nope is not a line of this client's list");
    for (const status of ['unresolved', 'not_required', 'retired']) {
      assert.equal(refusal('doc-intel', BAD_QUOTE, withStatus(status, null)), 'remove_document_from_client_list: "Form 106 - Intel" belongs to no document type, the office added it — only the office removes it', status);
    }
    assert.equal(refusal('doc-intel', BAD_QUOTE, withStatus('unresolved')), 'remove_document_from_client_list: "Form 106 - Intel" is an open line, not a document — settle it with mark_document_type_as_not_required');
    assert.equal(refusal('doc-intel', BAD_QUOTE, withStatus('not_required')), 'remove_document_from_client_list: "Form 106 - Intel" is already marked not required — nothing to do');
    assert.equal(refusal('doc-intel', BAD_QUOTE, withStatus('retired')), 'remove_document_from_client_list: "Form 106 - Intel" was already removed — nothing to do');
  });
});

describe('the names in the pinned texts', () => {
  it('are the names the five tools are called by', () => {
    assert.deepEqual(
      [addRequiredDocument.name, attachReceivedFile.name, markReceivedOutsideWhatsapp.name, markTypeNotRequired.name, removeDocument.name],
      [ADD, ATTACH, OUTSIDE, NOT_REQUIRED, REMOVE],
    );
  });
});
