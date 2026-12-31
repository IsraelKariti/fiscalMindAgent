import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { AdminConversation, AdminConversationMessage, AdminConversationStep, ClientFile, LlmCallSummary, Message } from '../web/src/api.js';
import { groupByFile, traceFileIdOf, type FileBlock } from '../web/src/components/fileBlocks.js';
import {
  groupByMessageAndRun,
  holdAdapterSteps,
  messageIdOfRow,
  runIdOfRow,
  runOutcomes,
  withTurnLines,
  type BlockedRow,
  type MessageBlock,
  type RunBlock,
  type TraceLinks,
  type TurnLine,
} from '../web/src/components/stepBlocks.js';
import { mergeTrace, type TimelineRow, type TraceEntry } from '../web/src/components/timelineRows.js';

// openspec `conversation-step-blocks`: the rows of a client message sit in one
// block under its bubble, the rows of a planner run sit in one block, the
// adapter steps of a call are held under the call's row, and a row joins a
// block only by an id it recorded.

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const HAREL = uuid(1);
const ITEM = uuid(50);
const MSG_1 = uuid(101);
const MSG_2 = uuid(102);
const SENT = uuid(103);
const RUN_1 = uuid(201);
const RUN_2 = uuid(202);

const FILES = new Map([{ id: HAREL, filename: 'harel.pdf', parent_file_id: null } as unknown as ClientFile].map((f) => [f.id, f]));

let seq = 0;
type CallRow = Extract<TimelineRow, { kind: 'call' }>;
type StepRow = Extract<TimelineRow, { kind: 'step' }>;
function call(at: number, purpose: string, extra: Partial<LlmCallSummary> = {}): CallRow {
  return { kind: 'call', at, call: { id: `call-${++seq}`, purpose, clientFileId: null, status: 'ok', ...extra } as unknown as LlmCallSummary };
}
function step(at: number, action: string, extra: Partial<AdminConversationStep> = {}): StepRow {
  return { kind: 'step', at, step: { id: `step-${++seq}`, action, targetType: null, targetId: null, severity: 'info', detail: {}, ...extra } as unknown as AdminConversationStep };
}
/** A step of a message's screen: its target is the message. */
const screenStep = (at: number, action: string, messageId: string, extra: Partial<AdminConversationStep> = {}) =>
  step(at, action, { targetType: 'email', targetId: messageId, ...extra });
/** A step a planner run wrote. */
const runStep = (at: number, action: string, runId: string, detail: Record<string, unknown> = {}, extra: Partial<AdminConversationStep> = {}) =>
  step(at, action, { planRunId: runId, detail, ...extra });
/** A tool-call step: its details name the tool and the turn. */
const toolStep = (at: number, tool: string, runId: string | null, turn: number, extra: Partial<AdminConversationStep> = {}) =>
  step(at, tool, { planRunId: runId, detail: { tool, turn }, ...extra });
/** An adapter step of a call. */
const adapter = (at: number, action: string, of: CallRow | null, extra: Partial<AdminConversationStep> = {}) =>
  step(at, action, { llmCallId: of ? of.call.id : null, ...extra });
function bubble(at: number, id: string, direction: 'inbound' | 'outbound' = 'inbound'): TimelineRow {
  return { kind: 'message', at, index: 0, message: { id, direction } as unknown as Message };
}
function draft(at: number, runId: string | null): TimelineRow {
  return { kind: 'draft', at, message: { id: `draft-${++seq}`, planRunId: runId, discarded: true } as unknown as AdminConversationMessage };
}

/** The links of a timeline: every call and step of `all` (also ones `rows` hides), the client's messages. */
function linksOf(all: readonly TimelineRow[], inbound: string[] = [MSG_1, MSG_2]): TraceLinks {
  return {
    calls: new Map(all.filter((r): r is CallRow => r.kind === 'call').map((r) => [r.call.id, r.call])),
    inboundMessageIds: new Set(inbound),
    steps: all.filter((r): r is StepRow => r.kind === 'step').map((r) => r.step),
  };
}

/** The whole pipeline of the timeline, as Timeline.tsx runs it. */
function group(shown: readonly TimelineRow[], all: readonly TimelineRow[] = shown): { rows: BlockedRow[]; held: Map<string, StepRow[]> } {
  const links = linksOf(all);
  const sorted = [...shown].sort((a, b) => a.at - b.at);
  const { rows, held } = holdAdapterSteps(sorted);
  return { rows: groupByMessageAndRun(groupByFile(rows, FILES, links.calls, held), links, held), held };
}

type Shown = BlockedRow | FileBlock['items'][number] | TraceEntry | TurnLine;
/** A short readable form of a grouped timeline. */
function shape(rows: readonly Shown[]): string[] {
  return rows.map((row) => {
    switch (row.kind) {
      case 'fileBlock':
        return `[file ${row.file.filename}: ${shape(row.items).join(', ')}]`;
      case 'messageBlock':
        return `[message ${row.messageId.slice(-3)}: ${shape(row.items).join(', ')}]`;
      case 'runBlock':
        return `[run ${row.runId.slice(-3)}: ${shape(row.items).join(', ')}]`;
      case 'turnLine':
        return `turn ${row.turn}`;
      case 'call':
        return `call:${row.call.purpose}`;
      case 'step':
        return `step:${row.step.action}`;
      case 'message':
        return `bubble ${row.message.id.slice(-3)}`;
      default:
        return row.kind;
    }
  });
}
const blockOf = <K extends 'messageBlock' | 'runBlock'>(rows: readonly BlockedRow[], kind: K, n = 0) =>
  rows.filter((r) => r.kind === kind)[n] as K extends 'messageBlock' ? MessageBlock : RunBlock;

test('messageIdOfRow: a screen call by its message, a step by its target, an adapter step by its call', () => {
  const screen = call(2, 'injection_detection_llm', { messageId: MSG_1 });
  const links = linksOf([screen]);
  assert.equal(messageIdOfRow(screen, links), MSG_1);
  assert.equal(messageIdOfRow(screenStep(1, 'injection_detection_regex', MSG_1), links), MSG_1);
  assert.equal(messageIdOfRow(screenStep(3, 'injection.cycle_suppressed', MSG_1), links), MSG_1);
  assert.equal(messageIdOfRow(screenStep(3, 'file.ingest_failed', MSG_1), links), MSG_1);
  assert.equal(messageIdOfRow(adapter(1, 'translate_request', screen), links), MSG_1);
});

test('messageIdOfRow: an old screen call, a step about a sent message, a bubble, an unknown call', () => {
  const links = linksOf([]);
  assert.equal(messageIdOfRow(call(2, 'injection_detection_llm'), links), null);
  assert.equal(messageIdOfRow(screenStep(3, 'email.client_sent', SENT), links), null);
  assert.equal(messageIdOfRow(bubble(1, MSG_1), links), null);
  assert.equal(messageIdOfRow(step(1, 'translate_request', { llmCallId: 'call-gone' }), links), null);
});

test('runIdOfRow: a call, a step and a discarded draft by the run they recorded, an adapter step by its call', () => {
  const planner = call(1, 'planner', { planRunId: RUN_1 });
  const links = linksOf([planner]);
  assert.equal(runIdOfRow(planner, links), RUN_1);
  assert.equal(runIdOfRow(runStep(2, 'validate_message', RUN_1), links), RUN_1);
  assert.equal(runIdOfRow(draft(3, RUN_1), links), RUN_1);
  assert.equal(runIdOfRow(adapter(0, 'translate_request', planner), links), RUN_1);
  // Old rows, and rows outside every run.
  assert.equal(runIdOfRow(step(2, 'conclude'), links), null);
  assert.equal(runIdOfRow(step(9, 'wa.text_sent'), links), null);
  assert.equal(runIdOfRow(draft(3, null), links), null);
  assert.equal(runIdOfRow(bubble(1, MSG_1), links), null);
});

test('two messages sent one after the other: each block sits directly under its own bubble', () => {
  const s1 = call(12, 'injection_detection_llm', { messageId: MSG_1 });
  const s2 = call(14, 'injection_detection_llm', { messageId: MSG_2 });
  const { rows } = group([
    bubble(10, MSG_1),
    bubble(11, MSG_2),
    // Recorded mixed in time, the second message's regex before the first's.
    screenStep(11.5, 'injection_detection_regex', MSG_2),
    screenStep(11.6, 'injection_detection_regex', MSG_1),
    s1,
    s2,
    screenStep(15, 'validate_injection_scan', MSG_2),
    screenStep(16, 'validate_injection_scan', MSG_1),
  ]);
  assert.deepEqual(shape(rows), [
    'bubble 101',
    '[message 101: step:injection_detection_regex, call:injection_detection_llm, step:validate_injection_scan]',
    'bubble 102',
    '[message 102: step:injection_detection_regex, call:injection_detection_llm, step:validate_injection_scan]',
  ]);
});

test('a message with no shown row has no block; a file-only message keeps its file block', () => {
  const { rows } = group([bubble(10, MSG_1), call(11, 'file_classification', { clientFileId: HAREL })]);
  assert.deepEqual(shape(rows), ['bubble 101', '[file harel.pdf: call:file_classification]']);
});

test('an old screen call recorded no message: its steps are in the block, the call stays in the main list', () => {
  const { rows } = group([
    bubble(10, MSG_1),
    screenStep(11, 'injection_detection_regex', MSG_1),
    call(12, 'injection_detection_llm'),
    screenStep(13, 'validate_injection_scan', MSG_1),
  ]);
  assert.deepEqual(shape(rows), ['bubble 101', '[message 101: step:injection_detection_regex, step:validate_injection_scan]', 'call:injection_detection_llm']);
});

test('a step about a message the agent sent stays in the main list', () => {
  const { rows } = group([bubble(10, SENT, 'outbound'), screenStep(11, 'email.client_sent', SENT)]);
  assert.deepEqual(shape(rows), ['bubble 103', 'step:email.client_sent']);
});

test('a message block whose bubble is not in the list sits at its earliest row', () => {
  const { rows } = group([step(5, 'admin.review_message_approved'), screenStep(11, 'injection_detection_regex', MSG_1), screenStep(13, 'validate_injection_scan', MSG_1)]);
  assert.deepEqual(shape(rows), ['step:admin.review_message_approved', '[message 101: step:injection_detection_regex, step:validate_injection_scan]']);
});

test('one run: every row of the run in one block, at the place of its earliest row', () => {
  const { rows } = group([
    bubble(10, MSG_1),
    call(20, 'planner', { planRunId: RUN_1 }),
    runStep(21, 'validate_message', RUN_1, { turn: 1, result: true }),
    toolStep(22, 'mark_collected', RUN_1, 1),
    runStep(23, 'document.collected', RUN_1),
    runStep(24, 'validate_message', RUN_1, { turn: 2, result: true }),
    toolStep(25, 'send_whatsapp_text', RUN_1, 2),
    runStep(26, 'conclude', RUN_1, { reason: 'message scheduled' }),
    bubble(30, SENT, 'outbound'),
    step(31, 'wa.text_sent'),
  ]);
  assert.deepEqual(shape(rows), [
    'bubble 101',
    '[run 201: call:planner, turn 1, step:validate_message, step:mark_collected, step:document.collected, turn 2, step:validate_message, step:send_whatsapp_text, step:conclude]',
    'bubble 103',
    'step:wa.text_sent',
  ]);
  const block = blockOf(rows, 'runBlock');
  assert.equal(block.at, 20);
  assert.equal(block.outcome, 'message scheduled');
  assert.equal(block.failed, false);
});

test('two runs close in time: two blocks, each with its own rows', () => {
  const { rows } = group([
    call(20, 'planner', { planRunId: RUN_1 }),
    call(21, 'planner', { planRunId: RUN_2 }),
    runStep(22, 'conclude', RUN_1, { reason: 'waiting' }),
    runStep(23, 'conclude', RUN_2, { reason: 'message scheduled' }),
  ]);
  assert.deepEqual(shape(rows), ['[run 201: call:planner, step:conclude]', '[run 202: call:planner, step:conclude]']);
});

test('a discarded draft shows inside the block of the run that wrote it; an old draft stays outside', () => {
  const { rows } = group([call(20, 'planner', { planRunId: RUN_1 }), draft(21, RUN_1), draft(40, null)]);
  assert.deepEqual(shape(rows), ['[run 201: call:planner, draft]', 'draft']);
});

test('old steps recorded no run: the planner call has a block, the steps stay in the main list', () => {
  const { rows } = group([call(20, 'planner', { planRunId: RUN_1 }), step(21, 'validate_message', { detail: { turn: 1 } }), step(22, 'conclude')]);
  assert.deepEqual(shape(rows), ['[run 201: call:planner]', 'step:validate_message', 'step:conclude']);
});

test('a tie during a run: the tool-call step is in the run block, the file reading stays in the file block', () => {
  const tie = toolStep(22, 'tie_file', RUN_1, 1, { targetType: 'document_file', targetId: HAREL });
  // The verification ran inside the run, so it recorded the run too; it is still a row of its file.
  const verify = step(24, 'verify_extraction', { planRunId: RUN_1, targetType: 'client_document', targetId: ITEM, detail: { fileId: HAREL, result: true } });
  assert.equal(traceFileIdOf(tie, FILES), null);
  assert.equal(traceFileIdOf(verify, FILES), HAREL);
  const { rows } = group([
    call(5, 'file_classification', { clientFileId: HAREL }),
    call(20, 'planner', { planRunId: RUN_1 }),
    runStep(21, 'validate_message', RUN_1, { turn: 1 }),
    tie,
    call(23, 'file_content_extraction', { clientFileId: HAREL }),
    verify,
  ]);
  assert.deepEqual(shape(rows), [
    '[file harel.pdf: call:file_classification, call:file_content_extraction, step:verify_extraction]',
    '[run 201: call:planner, step:validate_message, step:tie_file]',
  ]);
});

test('an old tie_file step recorded no run: it stays in the block of its file', () => {
  const tie = toolStep(22, 'tie_file', null, 1, { targetType: 'document_file', targetId: HAREL });
  assert.equal(traceFileIdOf(tie, FILES), HAREL);
});

test('a row with no link stays in the main list, at its time', () => {
  const { rows } = group([call(20, 'planner', { planRunId: RUN_1 }), step(21, 'admin.review_message_approved'), runStep(22, 'conclude', RUN_1)]);
  assert.deepEqual(shape(rows), ['[run 201: call:planner, step:conclude]', 'step:admin.review_message_approved']);
});

test('adapter steps are held under the row of their call, in every kind of block', () => {
  const screen = call(12, 'injection_detection_llm', { messageId: MSG_1 });
  const planner = call(20, 'planner', { planRunId: RUN_1 });
  const classify = call(5, 'file_classification', { clientFileId: HAREL });
  const { rows, held } = group([
    bubble(10, MSG_1),
    adapter(4, 'translate_request', classify, { targetType: 'document_file', targetId: HAREL }),
    classify,
    screenStep(11, 'injection_detection_regex', MSG_1),
    adapter(11.5, 'translate_request', screen),
    screen,
    adapter(12.5, 'restore_answer', screen),
    screenStep(13, 'validate_injection_scan', MSG_1),
    adapter(19, 'translate_request', planner, { planRunId: RUN_1 }),
    planner,
    adapter(25, 'restore_answer', planner, { planRunId: RUN_1 }),
    runStep(26, 'conclude', RUN_1),
  ]);
  assert.deepEqual(shape(rows), [
    '[file harel.pdf: call:file_classification]',
    'bubble 101',
    '[message 101: step:injection_detection_regex, call:injection_detection_llm, step:validate_injection_scan]',
    '[run 201: call:planner, step:conclude]',
  ]);
  assert.deepEqual(held.get(screen.call.id)?.map((s) => s.step.action), ['translate_request', 'restore_answer']);
  assert.deepEqual(held.get(planner.call.id)?.map((s) => s.step.action), ['translate_request', 'restore_answer']);
  assert.deepEqual(held.get(classify.call.id)?.map((s) => s.step.action), ['translate_request']);
});

test('with the call rows hidden, the adapter steps are rows of the block their call belongs to', () => {
  const screen = call(12, 'injection_detection_llm', { messageId: MSG_1 });
  const planner = call(20, 'planner', { planRunId: RUN_1 });
  const classify = call(5, 'file_classification', { clientFileId: HAREL });
  const steps = [
    // Recorded before the file target existed on adapter steps: placed by its call alone.
    adapter(4, 'translate_request', classify),
    screenStep(11, 'injection_detection_regex', MSG_1),
    adapter(11.5, 'translate_request', screen),
    adapter(12.5, 'restore_answer', screen),
    adapter(19, 'translate_request', planner),
    runStep(26, 'conclude', RUN_1),
  ];
  const { rows, held } = group([bubble(10, MSG_1), ...steps], [bubble(10, MSG_1), ...steps, screen, planner, classify]);
  assert.equal(held.size, 0);
  assert.deepEqual(shape(rows), [
    '[file harel.pdf: step:translate_request]',
    'bubble 101',
    '[message 101: step:injection_detection_regex, step:translate_request, step:restore_answer]',
    '[run 201: step:translate_request, step:conclude]',
  ]);
});

test('an old adapter step recorded no call: an ordinary row of the main list', () => {
  const screen = call(12, 'injection_detection_llm', { messageId: MSG_1 });
  const { rows, held } = group([bubble(10, MSG_1), adapter(11.5, 'translate_request', null), screen]);
  assert.equal(held.size, 0);
  assert.deepEqual(shape(rows), ['bubble 101', '[message 101: call:injection_detection_llm]', 'step:translate_request']);
});

test('withTurnLines: a line before the first row of each turn, only when there is more than one turn', () => {
  const one = [call(1, 'planner'), toolStep(2, 'wait', RUN_1, 1), runStep(3, 'conclude', RUN_1)];
  assert.deepEqual(shape(withTurnLines(one)), ['call:planner', 'step:wait', 'step:conclude']);
  const two = [call(1, 'planner'), toolStep(2, 'tie_file', RUN_1, 1), runStep(3, 'document.collected', RUN_1), toolStep(4, 'mark_collected', RUN_1, 1), toolStep(5, 'wait', RUN_1, 2)];
  assert.deepEqual(shape(withTurnLines(two)), ['call:planner', 'turn 1', 'step:tie_file', 'step:document.collected', 'step:mark_collected', 'turn 2', 'step:wait']);
});

test('withTurnLines: the call of the message judge sits under the line of the turn it recorded', () => {
  // openspec `message-judge`: the judge call records its turn (llm_calls.plan_turn); the planner call records none.
  const rows = [
    call(1, 'planner'),
    call(2, 'message_judge', { planTurn: 1 }),
    runStep(3, 'validate_message_judge', RUN_1, { turn: 1 }),
    runStep(4, 'validate_message', RUN_1, { turn: 1 }),
    call(5, 'message_judge', { planTurn: 2 }),
    runStep(6, 'validate_message_judge', RUN_1, { turn: 2 }),
    toolStep(7, 'send_whatsapp_text', RUN_1, 2),
  ];
  assert.deepEqual(shape(withTurnLines(rows)), [
    'call:planner',
    'turn 1',
    'call:message_judge',
    'step:validate_message_judge',
    'step:validate_message',
    'turn 2',
    'call:message_judge',
    'step:validate_message_judge',
    'step:send_whatsapp_text',
  ]);
});

test('the warning mark: a failed check, a critical step, a failed call, and a held fallback step', () => {
  const failedCheck = group([call(20, 'planner', { planRunId: RUN_1 }), runStep(21, 'validate_message', RUN_1, { turn: 1, result: false })]);
  assert.equal(blockOf(failedCheck.rows, 'runBlock').failed, true);

  const suspected = group([bubble(10, MSG_1), screenStep(13, 'validate_injection_scan', MSG_1, { severity: 'critical' })]);
  assert.equal(blockOf(suspected.rows, 'messageBlock').failed, true);

  const failedCall = group([bubble(10, MSG_1), call(12, 'injection_detection_llm', { messageId: MSG_1, status: 'error' })]);
  assert.equal(blockOf(failedCall.rows, 'messageBlock').failed, true);

  const planner = call(20, 'planner', { planRunId: RUN_1 });
  const backup = group([adapter(19, 'fallback_model', planner, { severity: 'warning' }), planner]);
  assert.deepEqual(shape(backup.rows), ['[run 201: call:planner]']);
  assert.equal(blockOf(backup.rows, 'runBlock').failed, true);

  const clean = group([bubble(10, MSG_1), screenStep(13, 'validate_injection_scan', MSG_1, { detail: { result: true } })]);
  assert.equal(blockOf(clean.rows, 'messageBlock').failed, false);
});

test('the outcome of a run is read from its conclude step, also while the code steps are hidden', () => {
  const planner = call(20, 'planner', { planRunId: RUN_1 });
  const conclude = runStep(26, 'conclude', RUN_1, { reason: 'waiting • 1 turns' });
  const { rows } = group([planner], [planner, conclude]);
  assert.deepEqual(shape(rows), ['[run 201: call:planner]']);
  assert.equal(blockOf(rows, 'runBlock').outcome, 'waiting • 1 turns');
  // A run still in progress has no outcome.
  assert.equal(blockOf(group([call(30, 'planner', { planRunId: RUN_2 })]).rows, 'runBlock').outcome, null);
  assert.deepEqual([...runOutcomes([conclude.step, step(1, 'conclude', { detail: { reason: 'old, no run' } }).step])], [[RUN_1, 'waiting • 1 turns']]);
});

test('no linked rows: the list is returned as it was', () => {
  const rows = [bubble(1, MSG_1), step(2, 'admin.review_message_approved'), bubble(3, SENT, 'outbound')];
  assert.deepEqual(group(rows).rows, rows);
});

// The view picker on "planner calls" (openspec `conversation-step-blocks`,
// "Message blocks and run blocks are always shown with their rows"): the rows
// are the ones mergeTrace gives for the planner calls alone, and they pass
// through the same grouping as every other view.
test('the planner calls alone: each planner call in the block of its run, with the discarded draft and the outcome of the run', () => {
  const t0 = Date.parse('2026-12-31T10:00:00Z');
  const iso = (sec: number) => new Date(t0 + sec * 1000).toISOString();
  const llmCall = (id: string, sec: number, purpose: string, extra: Partial<LlmCallSummary> = {}) =>
    ({ id, purpose, createdAt: iso(sec), durationMs: 0, clientFileId: null, status: 'ok', ...extra }) as unknown as LlmCallSummary;
  const auditStep = (id: string, sec: number, action: string, extra: Partial<AdminConversationStep> = {}) =>
    ({ id, action, occurredAt: iso(sec), targetType: null, targetId: null, severity: 'info', detail: {}, ...extra }) as unknown as AdminConversationStep;
  const trace = {
    calls: [
      llmCall('c-screen', 11, 'injection_detection_llm', { messageId: MSG_1 }),
      llmCall('c-file', 15, 'file_content_extraction', { clientFileId: HAREL }),
      llmCall('c-run', 20, 'planner', { planRunId: RUN_1 }),
      llmCall('c-old', 40, 'planner'),
    ],
    steps: [
      auditStep('s-screen', 12, 'validate_injection_scan', { targetType: 'email', targetId: MSG_1 }),
      auditStep('s-tool', 22, 'mark_collected', { planRunId: RUN_1, detail: { tool: 'mark_collected', turn: 1 } }),
      auditStep('s-end', 26, 'conclude', { planRunId: RUN_1, detail: { reason: 'message scheduled' } }),
    ],
    messages: [{ id: 'd-1', direction: 'outbound', createdAt: iso(21), planRunId: RUN_1, discarded: true } as unknown as AdminConversationMessage],
  } as unknown as AdminConversation;
  const inbound = { id: MSG_1, direction: 'inbound', created_at: iso(10), sent_at: null } as unknown as Message;

  const merged = mergeTrace([inbound], trace, { calls: false, steps: false, plannerCalls: true });
  const links: TraceLinks = { calls: new Map(trace.calls.map((c) => [c.id, c])), inboundMessageIds: new Set([MSG_1]), steps: trace.steps };
  const { rows: heldRows, held } = holdAdapterSteps(merged);
  const rows = groupByMessageAndRun(groupByFile(heldRows, FILES, links.calls, held), links, held);

  // No row of the message or of the file is shown, so neither has a block. An old planner call recorded no run.
  assert.deepEqual(shape(rows), ['bubble 101', '[run 201: call:planner, draft]', 'call:planner']);
  assert.equal(blockOf(rows, 'runBlock').outcome, 'message scheduled');
});
