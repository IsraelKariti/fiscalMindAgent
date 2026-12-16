import { nextStepHints, type CallEvent, type CallOutcome } from './nextStep.js';
import type { DecisionContext } from './decisionSchema.js';
import { calledName, isTerminalTool, offeredName, parseTurnCalls, type DecisionToolName, type ParsedToolCall, type ShapeFault, type ToolCall } from './decisionTools.js';
import type { StandaloneTool, ToolAction, ToolView } from '../annualReport/tools/types.js';

/**
 * One step of a planner whose tools each work alone (openspec
 * `annual-report-planner-tools`; `CollectorProfile.stepRunner` =
 * 'standalone'). A step is the calls the model made in one answer. This file
 * decides the order, refuses an ending call that is not alone, asks every tool
 * its own check on the state of that moment, and adds the next step to the
 * results. It writes nothing: the `StandaloneHost` does — plan.ts with the
 * database, the AI tests (evals/annualRun.ts) in memory — so both judge a run
 * with the same code.
 */

/** The groups the calls of a step run in, one after the other; inside a group the order the model wrote. */
const GROUP: Record<DecisionToolName, 'answers' | 'list' | 'files' | 'office' | 'reminders' | 'download' | 'ending'> = {
  record_answer: 'answers',
  add_instance: 'list',
  set_required: 'list',
  retire_document: 'list',
  set_company: 'list',
  state_cost: 'list',
  state_vehicle: 'list',
  tie_file: 'files',
  mark_collected: 'files',
  ask_team: 'office',
  create_future_reminder: 'reminders',
  remove_future_reminder: 'reminders',
  stop_weekly_reminders: 'reminders',
  document_fetch: 'download',
  send_whatsapp_text: 'ending',
  send_whatsapp_template: 'ending',
  ask_next_questionnaire_question: 'ending',
  goal_complete: 'ending',
  client_declined: 'ending',
  wait: 'ending',
};
const GROUP_ORDER = ['answers', 'list', 'files', 'office', 'reminders', 'download'] as const;

/** The calls of one step, sorted out before any of them runs. */
export interface StepPlan {
  /** Not an offered tool, or arguments of the wrong shape. */
  faults: ShapeFault[];
  /** Every call that does not end the run, in the order it runs. */
  calls: ParsedToolCall[];
  /** The ending call, when it is the only call of the step. */
  ending: ParsedToolCall | null;
  /** The ending calls that share the step with another call, each with its refusal. */
  refusedEndings: { call: ParsedToolCall; reason: string }[];
}

/**
 * Sorts out one step (openspec `annual-report-planner-tools`, "A call that ends
 * the run stands alone in its step"): an ending call counts only when the model
 * made no other call in the step — also when the other call is refused, names
 * an unknown tool or is a second ending.
 */
export function planStep(rawCalls: readonly ToolCall[], ctx: DecisionContext): StepPlan {
  const { accepted, faults } = parseTurnCalls(rawCalls, ctx);
  const endings = accepted.filter((c) => isTerminalTool(c.name));
  const calls = GROUP_ORDER.flatMap((group) => accepted.filter((c) => GROUP[c.name] === group));
  const alone = rawCalls.length === 1;
  return {
    faults,
    calls,
    ending: alone ? (endings[0] ?? null) : null,
    refusedEndings: alone ? [] : endings.map((call) => ({ call, reason: notAloneRefusal(call) })),
  };
}

const notAloneRefusal = (call: ParsedToolCall): string =>
  `nothing was sent and the run goes on: ${calledName(call)} ends the run, so it must be the only call of its step — read the results of the other calls of this step, then call it again alone`;

/** What the host answers for one call it ran: the result text, or a refusal when the state changed between the check and the write. */
export type HostOutcome = { refused: false; result: string; event?: CallEvent } | { refused: true; reason: string };

/** A call of the files group with what its check accepted. `change_list` = a document added with files, already on the list. */
export interface ReceivedCall {
  call: ParsedToolCall;
  action: Extract<ToolAction, { kind: 'receive' | 'change_list' }>;
}

/** Who runs the accepted calls. Every method leaves the state `view` reads up to date. */
export interface StandaloneHost {
  /** The state at this moment. */
  view(): ToolView;
  /** Runs one accepted call that is not of the files group. */
  run(call: ParsedToolCall, action: Exclude<ToolAction, { kind: 'receive' }>): Promise<HostOutcome>;
  /**
   * The files group as one: every file attached in the step, every document
   * marked received, every document added with files. They share one company
   * split and one batch of checks; each call gets its own outcome.
   */
  receive(calls: readonly ReceivedCall[]): Promise<Map<ParsedToolCall, HostOutcome>>;
}

/** One call of the step after it ran: the text the model is answered with. */
export interface StepResult {
  call: ParsedToolCall;
  refused: boolean;
  result: string;
}

export interface StepReport {
  faults: ShapeFault[];
  /** Every call that passed the shape check, in the order it was decided. */
  results: StepResult[];
}

/**
 * Runs one step: the calls one after another, each judged on what the calls
 * before it left; the files as one group; the ending call only when it is
 * alone. A refused call changes nothing and stops nothing.
 */
export async function runStandaloneStep(rawCalls: readonly ToolCall[], host: StandaloneHost, decides: (questionKey: string) => readonly string[]): Promise<StepReport> {
  const plan = planStep(rawCalls, host.view().ctx);
  const outcomes: (CallOutcome & { result: string })[] = [];
  const settle = (call: ParsedToolCall, outcome: HostOutcome): void => {
    const result = outcome.refused ? `refused: ${outcome.reason}` : outcome.result;
    outcomes.push({ call, refused: outcome.refused, result, event: outcome.refused ? null : (outcome.event ?? null) });
  };
  const judge = (call: ParsedToolCall) => toolOf(call, host.view()).check(call, host.view());

  const received: ReceivedCall[] = [];
  const runOne = async (call: ParsedToolCall): Promise<void> => {
    const early = questionnaireGate(call, host.view().ctx);
    if (early) return settle(call, { refused: true, reason: early });
    const judged = judge(call);
    if (!judged.ok) return settle(call, { refused: true, reason: judged.refusal });
    if (judged.value.kind === 'receive') return void received.push({ call, action: judged.value });
    const outcome = await host.run(call, judged.value);
    // A document added with files is on the list now; its files join the files group.
    if (judged.value.kind === 'change_list' && !outcome.refused && namesFiles(judged.value)) return void received.push({ call, action: judged.value });
    settle(call, outcome);
  };

  const isFileOrBefore = (call: ParsedToolCall): boolean => ['answers', 'list', 'files'].includes(GROUP[call.name]);
  for (const call of plan.calls.filter(isFileOrBefore)) await runOne(call);
  if (received.length > 0) {
    const byCall = await host.receive(received);
    for (const { call } of received) settle(call, byCall.get(call) ?? { refused: false, result: 'done' });
  }
  for (const call of plan.calls.filter((c) => !isFileOrBefore(c))) await runOne(call);
  for (const { call, reason } of plan.refusedEndings) settle(call, { refused: true, reason });
  if (plan.ending) await runOne(plan.ending);

  // A step that ended the run has no next step.
  const hints = host.view().state.endedBy ? new Map<ParsedToolCall, string>() : nextStepHints(outcomes, host.view(), decides);
  return {
    faults: plan.faults,
    results: outcomes.map(({ call, refused, result }) => ({ call, refused, result: hints.has(call) ? `${result} · ${hints.get(call)!}` : result })),
  };
}

/**
 * The document tools wait for the approved summary (openspec
 * `annual-report-planner-tools`): the answers decide the list, so nothing of
 * it moves before the client approved them. Null when the call may go on.
 */
export function questionnaireGate(call: ParsedToolCall, ctx: DecisionContext): string | null {
  if (!ctx.questionnaire || ctx.questionnaire.approved || !['list', 'files', 'download'].includes(GROUP[call.name])) return null;
  return `${calledName(call)} refused: the client has not approved the summary of the answers yet, so the document list waits — nothing was lost, a file the client sent is kept. Go on with the questionnaire: end the run with ${offeredName('ask_next_questionnaire_question', ctx.tools)}`;
}

const namesFiles = (action: Extract<ToolAction, { kind: 'change_list' }>): boolean =>
  [...action.changes.resolutions.flatMap((r) => (r.resolution === 'required' ? r.instances : [])), ...action.changes.addedInstances.flatMap((a) => a.instances)].some((i) => i.fileIds.length > 0);

/** The tool of a parsed call, with its check. */
function toolOf(call: ParsedToolCall, view: ToolView): StandaloneTool {
  const tool = (view.ctx.tools ?? []).find((t) => t.name === calledName(call));
  if (!tool || !('check' in tool)) throw new Error(`standaloneStep: the offered tool ${calledName(call)} has no check of its own`);
  return tool as StandaloneTool;
}
