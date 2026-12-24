import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { reasonShownBelow, toolStepCallCopyText, toolStepViewOf } from '../web/src/components/toolStepView.js';
import { stepSummaryOf } from '../web/src/components/stepSummary.js';
import { toolRefusalOf } from '../web/src/components/stepGlyph.js';

// openspec `conversation-trace`, "The modal of a tool-call step shows the call, the answer and the refusal".

const REFUSAL = 'set_required (resolution required) for document a1ab17c5 was NOT applied: a required row needs at least one concrete item. Send this call again, and in the same turn call add_required_document_to_client_list once for each item with anchor_document_id = a1ab17c5';
const ARGS = { document_id: 'a1ab17c5', resolution: 'required', evidence_message_id: 'bdb58779', evidence_quote: 'יש לי חשבון בנק בהפועלים', proven_by_file_id: '' };
const refusedDetail = {
  clientName: 'ישראל ישראלי',
  tool: 'decide_if_document_type_is_required',
  turn: 1,
  documentId: 'a1ab17c5',
  name: 'אישור יתרות בנק ליום 31.12.2025',
  quote: 'יש לי חשבון בנק בהפועלים',
  messageId: 'bdb58779',
  applied: false,
  refused: true,
  refusal: REFUSAL,
  reason: `refused: ${REFUSAL}`,
  result: `refused: ${REFUSAL}`,
  args: ARGS,
  refusedBy: 'instances_at_least_one',
};
const check = { id: 'instances_at_least_one', nameHe: 'הקריאה מפרטת לפחות פריט אחד', checksHe: 'קביעת "נדרש" מפרטת לפחות פריט מוחשי אחד.', agentType: 'declaration_of_capital' };
const keysOf = (action: string, detail: Record<string, unknown>) => stepSummaryOf(action, detail).map((row) => row.key);

test('a refused call with a known check: the check with its page, the document, the call as sent, the answer', () => {
  const view = toolStepViewOf({ action: 'decide_if_document_type_is_required', detail: refusedDetail, refusedCheck: check })!;
  assert.deepEqual(view.refusal, {
    check: { id: 'instances_at_least_one', nameHe: check.nameHe, checksHe: check.checksHe, href: '#/agents/declaration_of_capital/checks/instances_at_least_one' },
    subjects: [{ kind: 'document', name: 'אישור יתרות בנק ליום 31.12.2025' }],
  });
  assert.deepEqual(view.call, { name: 'decide_if_document_type_is_required', args: ARGS });
  assert.equal(view.answer, `refused: ${REFUSAL}`);
  // The grey reason line would repeat the answer.
  assert.equal(reasonShownBelow(view, refusedDetail.reason), true);
  // The rows repeat nothing the parts above show: the refusal text is on the screen once, in the answer.
  assert.deepEqual(keysOf('decide_if_document_type_is_required', refusedDetail), ['applied', 'refused', 'turn', 'documentId', 'name', 'quote', 'messageId']);
});

test('the copy button of the call copies the tool name, then the parameters as JSON', () => {
  const view = toolStepViewOf({ action: 'decide_if_document_type_is_required', detail: refusedDetail, refusedCheck: check })!;
  assert.equal(toolStepCallCopyText(view.call!), `decide_if_document_type_is_required\n${JSON.stringify(ARGS, null, 2)}`);
});

test('a refused call with no check id: no check, the subjects and the answer', () => {
  const { refusedBy: _refusedBy, ...detail } = refusedDetail;
  const view = toolStepViewOf({ action: 'decide_if_document_type_is_required', detail, refusedCheck: null })!;
  assert.deepEqual(view.refusal, { check: null, subjects: [{ kind: 'document', name: 'אישור יתרות בנק ליום 31.12.2025' }] });
  assert.notEqual(view.call, null);
});

test('a check that is no longer in the list is shown by its id, with no page when the agent type is unknown', () => {
  const view = toolStepViewOf({ action: 'tie_file', detail: { tool: 'tie_file', refused: true, refusal: 'x', refusedBy: 'old_rule' }, refusedCheck: { id: 'old_rule', nameHe: null, checksHe: null, agentType: null } })!;
  assert.deepEqual(view.refusal!.check, { id: 'old_rule', nameHe: null, checksHe: null, href: null });
});

test('a refused step stored before the call was kept: the refusal and the answer, no call', () => {
  const old = {
    tool: 'set_required',
    turn: 1,
    documentId: 'a1ab17c5',
    name: 'אישור יתרות בנק ליום 31.12.2025',
    quote: 'יש לי חשבון בנק בהפועלים',
    applied: false,
    refused: true,
    refusal: 'set_required (required) of a1ab17c5 needs at least one instance ({name, description})',
    reason: 'refused: set_required (required) of a1ab17c5 needs at least one instance ({name, description})',
    result: 'refused: set_required (required) of a1ab17c5 needs at least one instance ({name, description})',
  };
  const view = toolStepViewOf({ action: 'set_required', detail: old })!;
  assert.equal(view.call, null);
  assert.deepEqual(view.refusal, { check: null, subjects: [{ kind: 'document', name: 'אישור יתרות בנק ליום 31.12.2025' }] });
  assert.equal(view.answer, old.result);
  assert.deepEqual(keysOf('set_required', old), ['applied', 'refused', 'turn', 'documentId', 'name', 'quote']);
});

test('a call that ran: no refusal, the call as sent and the answer; the reason line shows only when the answer does not start with it', () => {
  const ran = {
    tool: 'attach_received_file_to_required_document',
    turn: 2,
    fileId: 'f1',
    fileName: 'bank.pdf',
    documentId: 'd1',
    name: 'אישור יתרות בנק — הפועלים',
    outcome: 'tied',
    applied: true,
    reason: 'tied',
    result: 'tied · verification: APPROVED — the document is closed',
    args: { file_id: 'f1', document_id: 'd1' },
  };
  const view = toolStepViewOf({ action: 'attach_received_file_to_required_document', detail: ran })!;
  assert.equal(view.refusal, null);
  assert.deepEqual(view.call, { name: 'attach_received_file_to_required_document', args: { file_id: 'f1', document_id: 'd1' } });
  assert.equal(view.answer, ran.result);
  assert.equal(reasonShownBelow(view, 'tied'), true);
  assert.equal(reasonShownBelow(view, 'something else'), false);
  assert.equal(reasonShownBelow(view, null), false);
  // A step that ran keeps a row named `refusal` out of its way only when it was refused.
  assert.deepEqual(keysOf('attach_received_file_to_required_document', ran), ['applied', 'turn', 'fileId', 'fileName', 'documentId', 'name', 'outcome']);
});

test('a file tie the checks refused is a refused call: the mark, the file and the document', () => {
  const tie = { tool: 'tie_file', fileId: 'f1', fileName: 'harel.pdf', documentId: 'd1', name: 'קרן השתלמות — מגדל', outcome: 'refused', refusal: 'companies_differ', reason: 'refused: companies_differ', result: 'refused: companies_differ', refusedBy: 'tie_companies_agree', args: { file_id: 'f1', document_id: 'd1' } };
  assert.equal(toolRefusalOf({ action: 'tie_file', detail: tie }), 'companies_differ');
  const view = toolStepViewOf({ action: 'tie_file', detail: tie, refusedCheck: { id: 'tie_companies_agree', nameHe: 'n', checksHe: 'c', agentType: 'declaration_of_capital' } })!;
  assert.deepEqual(view.refusal!.subjects, [{ kind: 'document', name: 'קרן השתלמות — מגדל' }, { kind: 'file', name: 'harel.pdf' }]);
  assert.equal(keysOf('tie_file', tie).includes('refusal'), false);
  // A tie that ran is not one.
  assert.equal(toolRefusalOf({ action: 'tie_file', detail: { ...tie, outcome: 'tied' } }), null);
});

test('a step that is not a tool call has no view, and its reason line stays', () => {
  assert.equal(toolStepViewOf({ action: 'validate_message', detail: { result: false, reason: 'x', args: {} } }), null);
  assert.equal(reasonShownBelow(null, 'x'), false);
});
