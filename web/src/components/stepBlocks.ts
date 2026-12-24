import type { AdminConversationStep } from '../api.js';
import { callOfStep, isFailedWithHeld, isToolCallStep, type CallsById, type FileBlock, type GroupedRow, type HeldSteps } from './fileBlocks.js';
import type { TimelineRow, TraceEntry } from './timelineRows.js';

/**
 * Message blocks, run blocks and the adapter steps of a call (openspec
 * `conversation-step-blocks`): the trace rows that are not about a file,
 * taken out of the flat time-ordered list and shown together.
 *
 *  - the rows of one client message (its injection screen) sit in one block
 *    directly under that message's bubble;
 *  - the rows of one planner run (its call, the check of every turn, its tool
 *    calls, the state changes it wrote, `conclude`, a draft it wrote that was
 *    thrown away) sit in one block;
 *  - the adapter steps of an LLM call are held under the row of that call.
 *
 * A row joins a block only by an id it RECORDED: the message a screen call or
 * a step names, the run a call, a step or a draft names, the call an adapter
 * step names. Nothing here looks at the time of a row or at its neighbours,
 * so a row recorded before the links existed stays where it was.
 *
 * Runs after groupByFile (fileBlocks.ts): the rows inside file blocks are not
 * touched. Pure (no React, no window) so it is unit-tested from the root test
 * suite.
 */

type StepRow = Extract<TraceEntry, { kind: 'step' }>;

/** What the rows are placed by, beyond what each row carries itself. */
export interface TraceLinks {
  /** Every LLM call of the conversation, the ones a toggle hides included. */
  calls: CallsById;
  /** The ids of the messages the client sent. A step about a message the agent sent belongs to no message. */
  inboundMessageIds: ReadonlySet<string>;
  /** Every code step of the conversation, the hidden ones included: a run's outcome is read from its `conclude` step. */
  steps: readonly AdminConversationStep[];
}

export interface MessageBlock {
  kind: 'messageBlock';
  /** The time of the earliest row shown in the block. */
  at: number;
  messageId: string;
  /** A row of the block, or an adapter step held under one of its calls, failed. */
  failed: boolean;
  items: Extract<TraceEntry, { kind: 'call' | 'step' }>[];
}

/** A line inside a run block that names a turn; shown only when the block's rows recorded more than one turn. */
export interface TurnLine {
  kind: 'turnLine';
  turn: number;
}

export interface RunBlock {
  kind: 'runBlock';
  /** The time of the earliest row shown in the block: the block's place in the list. */
  at: number;
  runId: string;
  failed: boolean;
  /** How the run ended: the short outcome text of its `conclude` step; null while the run has none. */
  outcome: string | null;
  items: (TraceEntry | TurnLine)[];
}

/** One entry of the fully grouped timeline. */
export type BlockedRow = TimelineRow | FileBlock | MessageBlock | RunBlock;

/**
 * Takes the adapter steps of the calls whose rows are shown out of the row
 * list: they are held under the row of their call, by call id, in time order.
 * A step whose call's row is not shown (the LLM calls toggle is off, or the
 * call is gone) stays a row of the list.
 */
export function holdAdapterSteps(rows: readonly TimelineRow[]): { rows: TimelineRow[]; held: Map<string, StepRow[]> } {
  const shownCalls = new Set<string>();
  for (const row of rows) if (row.kind === 'call') shownCalls.add(row.call.id);
  const kept: TimelineRow[] = [];
  const held = new Map<string, StepRow[]>();
  for (const row of rows) {
    const callId = row.kind === 'step' ? row.step.llmCallId : null;
    if (row.kind !== 'step' || !callId || !shownCalls.has(callId)) {
      kept.push(row);
      continue;
    }
    const steps = held.get(callId);
    if (steps) steps.push(row);
    else held.set(callId, [row]);
  }
  return { rows: kept, held };
}

/**
 * The client message a row belongs to, or null: a call by the message it
 * recorded that it screened, a step by its recorded target, an adapter step
 * by its call. Only a message the client sent counts.
 */
export function messageIdOfRow(row: TimelineRow, links: TraceLinks): string | null {
  let id: string | null | undefined = null;
  if (row.kind === 'call') id = row.call.messageId;
  else if (row.kind === 'step') {
    const call = callOfStep(row.step, links.calls);
    id = call ? call.messageId : row.step.targetType === 'email' ? row.step.targetId : null;
  }
  return id && links.inboundMessageIds.has(id) ? id : null;
}

/**
 * The planner run a row belongs to, or null: a call and a step by the run
 * they recorded, an adapter step by its call, a discarded draft by the run
 * that wrote it. A message bubble belongs to none.
 */
export function runIdOfRow(row: TimelineRow, links: TraceLinks): string | null {
  if (row.kind === 'call') return row.call.planRunId ?? null;
  if (row.kind === 'draft') return row.message.planRunId ?? null;
  if (row.kind !== 'step') return null;
  const call = callOfStep(row.step, links.calls);
  return (call ? call.planRunId : row.step.planRunId) ?? null;
}

/** Where a row of the main list sits: a tool-call step of a run in its run; else by its message; else by its run; else it stays. */
function homeOf(row: TimelineRow, links: TraceLinks): { messageId: string } | { runId: string } | null {
  if (row.kind === 'message') return null;
  const runId = runIdOfRow(row, links);
  if (runId && row.kind === 'step' && isToolCallStep(row.step)) return { runId };
  const messageId = messageIdOfRow(row, links);
  if (messageId) return { messageId };
  return runId ? { runId } : null;
}

/** The turn number a row recorded (`validate_message`, the tool-call steps, and the call and the step of the message judge), or null. */
export function turnOfRow(row: TraceEntry): number | null {
  const turn = row.kind === 'step' ? row.step.detail['turn'] : row.kind === 'call' ? row.call.planTurn : null;
  return typeof turn === 'number' && Number.isInteger(turn) ? turn : null;
}

/**
 * The rows of a run block with a line before the first row of each turn —
 * only when the rows recorded more than one turn number. A row that recorded
 * no turn keeps its place and gets no line.
 */
export function withTurnLines(rows: readonly TraceEntry[]): (TraceEntry | TurnLine)[] {
  const turns = new Set(rows.map(turnOfRow).filter((turn): turn is number => turn !== null));
  if (turns.size < 2) return [...rows];
  const named = new Set<number>();
  const out: (TraceEntry | TurnLine)[] = [];
  for (const row of rows) {
    const turn = turnOfRow(row);
    if (turn !== null && !named.has(turn)) {
      named.add(turn);
      out.push({ kind: 'turnLine', turn });
    }
    out.push(row);
  }
  return out;
}

/** How each run ended: the `reason` line of its `conclude` step (the newest, if a run ever had two), by run id. */
export function runOutcomes(steps: readonly AdminConversationStep[]): Map<string, string> {
  const outcomes = new Map<string, string>();
  for (const step of steps) {
    const reason = step.detail['reason'];
    if (step.action === 'conclude' && step.planRunId && typeof reason === 'string' && reason !== '') outcomes.set(step.planRunId, reason);
  }
  return outcomes;
}

const failedOf = (rows: readonly TraceEntry[], held: HeldSteps | undefined): boolean =>
  rows.some((row) => row.kind !== 'draft' && isFailedWithHeld(row, held));

/**
 * Turns the output of groupByFile into the fully grouped timeline: every
 * main-list row of a client message moves into that message's block, which
 * sits directly after the message's bubble (or at its earliest row when the
 * bubble is not in the list); every main-list row of a planner run moves
 * into that run's block, which takes the place of the run's earliest row.
 * File blocks, bubbles and rows with no link keep their place and order.
 */
export function groupByMessageAndRun(rows: readonly GroupedRow[], links: TraceLinks, held?: HeldSteps): BlockedRow[] {
  const messageRows = new Map<string, MessageBlock['items']>();
  const runRows = new Map<string, TraceEntry[]>();
  const homes = new Map<GroupedRow, ReturnType<typeof homeOf>>();
  const bubbles = new Set<string>();
  for (const row of rows) {
    if (row.kind === 'fileBlock') continue;
    if (row.kind === 'message') {
      bubbles.add(row.message.id);
      continue;
    }
    const home = homeOf(row, links);
    homes.set(row, home);
    if (!home) continue;
    if ('messageId' in home) {
      // Only calls and steps name a message (messageIdOfRow), never a draft.
      const items = messageRows.get(home.messageId) ?? [];
      if (row.kind !== 'draft') items.push(row);
      messageRows.set(home.messageId, items);
    } else {
      const items = runRows.get(home.runId) ?? [];
      items.push(row);
      runRows.set(home.runId, items);
    }
  }
  if (messageRows.size === 0 && runRows.size === 0) return [...rows];

  const outcomes = runOutcomes(links.steps);
  const messageBlockOf = (messageId: string): MessageBlock => {
    const items = messageRows.get(messageId)!;
    return { kind: 'messageBlock', at: items[0]!.at, messageId, failed: failedOf(items, held), items };
  };
  const out: BlockedRow[] = [];
  const placed = new Set<string>();
  for (const row of rows) {
    if (row.kind === 'fileBlock') {
      out.push(row);
      continue;
    }
    if (row.kind === 'message') {
      out.push(row);
      if (messageRows.has(row.message.id)) out.push(messageBlockOf(row.message.id));
      continue;
    }
    const home = homes.get(row);
    if (!home) {
      out.push(row);
      continue;
    }
    if ('messageId' in home) {
      // Under its bubble when the bubble is in the list; else at the block's earliest row.
      if (bubbles.has(home.messageId) || placed.has(`m:${home.messageId}`)) continue;
      placed.add(`m:${home.messageId}`);
      out.push(messageBlockOf(home.messageId));
      continue;
    }
    if (placed.has(`r:${home.runId}`)) continue;
    placed.add(`r:${home.runId}`);
    const items = runRows.get(home.runId)!;
    out.push({
      kind: 'runBlock',
      at: items[0]!.at,
      runId: home.runId,
      failed: failedOf(items, held),
      outcome: outcomes.get(home.runId) ?? null,
      items: withTurnLines(items),
    });
  }
  return out;
}
