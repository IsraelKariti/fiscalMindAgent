import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { AdminConversation, AdminConversationMessage, AdminConversationStep, LlmCallSummary, Message } from '../web/src/api.js';
import { mergeTrace, placedSteps, showsTurnSummary, summaryKeys, turnFactsOf } from '../web/src/components/timelineRows.js';
import { isFailedTraceRow } from '../web/src/components/fileBlocks.js';

// One re-plan cycle: a planner call wrote a draft, send_reply scheduled
// it, then a regenerate threw it away — the endpoint flags all three. A later
// cycle produced the live draft (not flagged) and its own call and step.
const T0 = Date.parse('2026-10-13T10:00:00Z');
const at = (sec: number) => new Date(T0 + sec * 1000).toISOString();

function call(id: string, endSec: number, durationMs: number, discarded: boolean): LlmCallSummary {
  return {
    id,
    purpose: 'planner',
    createdAt: at(endSec),
    durationMs,
    discarded,
  } as unknown as LlmCallSummary;
}

function step(id: string, sec: number, discarded: boolean): AdminConversationStep {
  return { id, action: 'send_reply', occurredAt: at(sec), discarded } as unknown as AdminConversationStep;
}

function draft(id: string, sec: number, discarded: boolean | undefined): AdminConversationMessage {
  return {
    id,
    direction: 'outbound',
    status: 'draft',
    channel: 'whatsapp',
    subject: '',
    body: `draft ${id}`,
    createdAt: at(sec),
    ...(discarded === undefined ? {} : { discarded }),
  } as unknown as AdminConversationMessage;
}

const inbound: Message = {
  id: 'in',
  direction: 'inbound',
  channel: 'whatsapp',
  subject: '',
  body: 'hi',
  sent_at: at(0),
  created_at: at(0),
} as unknown as Message;

const trace: AdminConversation = {
  messages: [inbound as unknown as AdminConversationMessage, draft('old', 12, true), draft('live', 32, false)],
  // Both calls started at +10s / +30s and ended at +11s / +31s.
  calls: [call('c-old', 11, 1000, true), call('c-live', 31, 1000, false)],
  steps: [step('s-old', 12, true), step('s-live', 32, false)],
} as unknown as AdminConversation;

const ids = (show: { calls: boolean; steps: boolean }) =>
  mergeTrace([inbound], trace, show).map((r) =>
    r.kind === 'message' ? `message:${r.message.id}` : r.kind === 'call' ? `call:${r.call.id}` : r.kind === 'draft' ? `draft:${r.message.id}` : `step:${r.step.id}`,
  );

test('no trace: only the thread', () => {
  assert.deepEqual(
    mergeTrace([inbound], null, { calls: true, steps: true }).map((r) => r.kind),
    ['message'],
  );
});

test('both toggles off: nothing from the trace', () => {
  assert.deepEqual(ids({ calls: false, steps: false }), ['message:in']);
});

test('LLM calls on: discarded draft shows with its call, no step', () => {
  assert.deepEqual(ids({ calls: true, steps: false }), ['message:in', 'call:c-old', 'draft:old', 'call:c-live']);
});

test('code steps only: the discarded step stays hidden, the live one shows', () => {
  assert.deepEqual(ids({ calls: false, steps: true }), ['message:in', 'step:s-live']);
});

test('both on: call, then send_reply, then the discarded draft', () => {
  assert.deepEqual(ids({ calls: true, steps: true }), [
    'message:in',
    'call:c-old',
    'step:s-old',
    'draft:old',
    'call:c-live',
    'step:s-live',
  ]);
});

test('a draft the endpoint did not flag is never a draft row', () => {
  // The live draft is not flagged — the scheduled bubble shows it, not the trace.
  const live = { ...trace, messages: [draft('live', 32, false), draft('unknown', 40, undefined)] } as AdminConversation;
  assert.deepEqual(
    mergeTrace([], live, { calls: true, steps: true }).filter((r) => r.kind === 'draft'),
    [],
  );
});

// Since the per-tool steps (openspec `conversation-trace`) the step that
// scheduled a draft is send_whatsapp_text / send_whatsapp_template; the
// endpoint flags it exactly like a send_reply step, and the rows follow the flag.
test('a discarded send_whatsapp_text step is hidden with the LLM calls off and shown with them on', () => {
  const sendStep = { id: 's-wa', action: 'send_whatsapp_text', occurredAt: at(12), discarded: true } as unknown as AdminConversationStep;
  const withTool = { ...trace, steps: [sendStep, ...trace.steps] } as AdminConversation;
  const rows = (show: { calls: boolean; steps: boolean }) =>
    mergeTrace([inbound], withTool, show).map((r) => (r.kind === 'step' ? `step:${r.step.id}` : r.kind === 'call' ? `call:${r.call.id}` : `${r.kind}`));
  assert.equal(rows({ calls: false, steps: true }).includes('step:s-wa'), false);
  assert.equal(rows({ calls: true, steps: true }).includes('step:s-wa'), true);
});

// The planner calls toggle (openspec `trace-planner-calls-toggle`): the
// planner's call rows on their own. A per-file call (here a document
// extraction that ran between the two planner calls) needs the LLM calls toggle.
const extraction = { id: 'c-extract', purpose: 'file_content_extraction', createdAt: at(21), durationMs: 1000 } as unknown as LlmCallSummary;
const withExtraction = { ...trace, calls: [...trace.calls, extraction] } as AdminConversation;
const idsWithExtraction = (show: { calls: boolean; steps: boolean; plannerCalls?: boolean }) =>
  mergeTrace([inbound], withExtraction, show).map((r) =>
    r.kind === 'message' ? `message:${r.message.id}` : r.kind === 'call' ? `call:${r.call.id}` : r.kind === 'draft' ? `draft:${r.message.id}` : `step:${r.step.id}`,
  );

test('planner calls alone: the planner calls and the discarded draft, no other call', () => {
  assert.deepEqual(idsWithExtraction({ calls: false, steps: false, plannerCalls: true }), [
    'message:in',
    'call:c-old',
    'draft:old',
    'call:c-live',
  ]);
});

test('planner calls with code steps: the discarded step shows too', () => {
  assert.deepEqual(idsWithExtraction({ calls: false, steps: true, plannerCalls: true }), [
    'message:in',
    'call:c-old',
    'step:s-old',
    'draft:old',
    'call:c-live',
    'step:s-live',
  ]);
});

test('LLM calls on: every call once, whatever the planner calls toggle says', () => {
  const all = ['message:in', 'call:c-old', 'draft:old', 'call:c-extract', 'call:c-live'];
  assert.deepEqual(idsWithExtraction({ calls: true, steps: false, plannerCalls: true }), all);
  assert.deepEqual(idsWithExtraction({ calls: true, steps: false, plannerCalls: false }), all);
  assert.deepEqual(idsWithExtraction({ calls: true, steps: false }), all);
});

test('both call toggles off: no call and no discarded draft', () => {
  assert.deepEqual(idsWithExtraction({ calls: false, steps: false, plannerCalls: false }), ['message:in']);
  assert.deepEqual(idsWithExtraction({ calls: false, steps: true, plannerCalls: false }), ['message:in', 'step:s-live']);
});

// openspec `conversation-trace`: "The validate_message row of a turn is shown only when it says something new".
const RUN = '11111111-1111-4111-8111-111111111111';
let nextId = 0;
function runStep(action: string, sec: number, detail: Record<string, unknown>, run: string | null = RUN): AdminConversationStep {
  nextId += 1;
  return { id: `s${nextId}`, action, occurredAt: at(sec), severity: 'info', detail, planRunId: run } as unknown as AdminConversationStep;
}
const passed = (key: string) => ({ key, passed: true, note: null });
const failed = (key: string) => ({ key, passed: false, note: 'why' });
const shown = (steps: AdminConversationStep[]) => placedSteps(steps).map((r) => r.step.action);

test('a turn summary that only repeats a refusal is not a row', () => {
  const steps = [
    runStep('validate_tool_calls', 1, { turn: 1, result: true, checks: [passed('tool_calls')] }),
    runStep('set_required', 2, { tool: 'set_required', turn: 1, refused: true, refusal: 'needs an instance' }),
    runStep('validate_message', 3, { turn: 1, result: false, checks: [passed('tool_calls'), failed('business_rules')] }),
  ];
  assert.deepEqual(shown(steps), ['validate_tool_calls', 'set_required']);
  assert.equal(showsTurnSummary(steps[2]!, turnFactsOf(steps)), false);
  // The refused call is the failed row of the turn, so its block keeps its mark.
  assert.equal(isFailedTraceRow({ kind: 'step', at: 0, step: steps[1]! }), true);
  assert.equal(isFailedTraceRow({ kind: 'step', at: 0, step: runStep('tie_file', 2, { tool: 'tie_file', turn: 1 }) }), false);
});

test('a turn summary with an ending or a judge check is a row and says which', () => {
  const ending = runStep('validate_message', 5, { turn: 2, result: true, checks: [passed('tool_calls'), passed('business_rules'), passed('message_judge'), passed('ending')] });
  const steps = [
    runStep('validate_tool_calls', 3, { turn: 2, result: true, checks: [passed('tool_calls')] }),
    runStep('send_whatsapp_text', 4, { tool: 'send_whatsapp_text', turn: 2 }),
    ending,
  ];
  assert.deepEqual(shown(steps), ['validate_tool_calls', 'send_whatsapp_text', 'validate_message']);
  assert.deepEqual(summaryKeys(ending), ['message_judge', 'ending']);
  // A run that ended with no ending tool: the row holds only the failed check.
  const noEnding = runStep('validate_message', 9, { turn: 12, result: false, checks: [failed('ending')] });
  assert.equal(showsTurnSummary(noEnding, turnFactsOf([noEnding])), true);
  assert.deepEqual(summaryKeys(noEnding), ['ending']);
  // Only a turn summary shows keys.
  assert.deepEqual(summaryKeys(steps[0]!), []);
});

test('a turn recorded before the change: a passed check of the calls hides, a failed one keeps the row', () => {
  const tool = runStep('tie_file', 2, { tool: 'tie_file', turn: 1 });
  const oldPassed = runStep('validate_message', 3, { turn: 1, result: true, checks: [passed('tool_calls'), passed('business_rules')] });
  assert.deepEqual(shown([tool, oldPassed]), ['tie_file']);
  const oldFailed = runStep('validate_message', 3, { turn: 1, result: false, checks: [failed('tool_calls')] });
  assert.deepEqual(shown([oldFailed]), ['validate_message']);
  // With the row of the check of the calls in the turn, the same failed check is already shown.
  const row = runStep('validate_tool_calls', 1, { turn: 1, result: false, checks: [failed('tool_calls')] });
  assert.deepEqual(shown([row, oldFailed]), ['validate_tool_calls']);
  // A business rule with no tool-call row in the turn (an answer older than the tool steps) keeps the row.
  assert.deepEqual(shown([oldPassed]), ['validate_message']);
});

test('a turn summary that recorded no run, no turn or no check is shown as it is', () => {
  const noTurn = runStep('validate_message', 1, { result: true, checks: [passed('tool_calls')] });
  const noRun = runStep('validate_message', 1, { turn: 1, result: true, checks: [passed('tool_calls')] }, null);
  const noChecks = runStep('validate_message', 1, { turn: 1, result: true });
  for (const step of [noTurn, noRun, noChecks]) assert.equal(showsTurnSummary(step, turnFactsOf([step])), true);
});

test('steps written in the same instant: the check of the calls first, the turn summary last', () => {
  // The annual report agent writes the steps of a turn together; the database can stamp them in any order.
  const steps = [
    runStep('validate_message', 7, { turn: 1, result: true, checks: [passed('tool_calls'), passed('business_rules'), passed('ending')] }),
    runStep('record_client_answer_to_intake_question', 7, { tool: 'record_answer', turn: 1 }),
    runStep('validate_tool_calls', 7, { turn: 1, result: true, checks: [passed('tool_calls')] }),
    runStep('ask_next_questionnaire_question', 8, { tool: 'ask_next', turn: 1 }),
  ];
  const trace = { messages: [], calls: [], steps } as unknown as AdminConversation;
  const rows = mergeTrace([], trace, { calls: true, steps: true }).map((r) => (r.kind === 'step' ? r.step.action : r.kind));
  assert.deepEqual(rows, ['validate_tool_calls', 'record_client_answer_to_intake_question', 'ask_next_questionnaire_question', 'validate_message']);
  // The hidden step is still in the list the trace reads the run outcome from.
  assert.equal(trace.steps.length, 4);
});

test('the check of the calls comes before the judge call of its turn, whenever the database stamped it', () => {
  // The annual report agent writes the steps of a turn when the turn is over: the judge call started before them.
  const judgeCall = { id: 'judge', purpose: 'message_judge', createdAt: at(6), durationMs: 2000, planRunId: RUN, planTurn: 1 } as unknown as LlmCallSummary;
  const steps = [
    runStep('validate_message_judge', 6, { turn: 1, result: true }),
    runStep('validate_tool_calls', 7, { turn: 1, result: true, checks: [passed('tool_calls')] }),
    runStep('send_free_text_whatsapp_message_to_client', 7, { tool: 'send_whatsapp_text', turn: 1 }),
    runStep('validate_message', 7, { turn: 1, result: true, checks: [passed('tool_calls'), passed('business_rules'), passed('message_judge'), passed('ending')] }),
  ];
  const trace = { messages: [], calls: [judgeCall], steps } as unknown as AdminConversation;
  const rows = mergeTrace([], trace, { calls: true, steps: true }).map((r) => (r.kind === 'step' ? r.step.action : r.kind === 'call' ? `call:${r.call.purpose}` : r.kind));
  assert.deepEqual(rows, ['validate_tool_calls', 'call:message_judge', 'validate_message_judge', 'send_free_text_whatsapp_message_to_client', 'validate_message']);
});
