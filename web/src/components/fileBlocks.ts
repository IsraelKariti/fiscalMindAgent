import type { AdminConversationStep, ClientFile, LlmCallSummary } from '../api.js';
import { stepFileIdOf } from './stepLink.js';
import type { TimelineRow, TraceEntry } from './timelineRows.js';

/**
 * File blocks of the admin trace (openspec `conversation-file-blocks`): the
 * trace rows of one received file, taken out of the flat time-ordered list
 * and shown together. A part cut out of a larger file has its own block
 * inside the block of the original.
 *
 * A row joins a block only by the file it RECORDED — a call's file, a step's
 * file target, or the one file a verification step names. Nothing here looks
 * at the time of a row or at its neighbours, so a row can never land in the
 * wrong file's block; a row that recorded no file stays in the main list.
 *
 * Two kinds of step follow another recorded link first (openspec
 * `conversation-step-blocks`): a tool-call step that recorded its planner run
 * belongs to that run, never to a file, and an adapter step that recorded its
 * LLM call belongs where that call belongs.
 *
 * Pure (no React, no window) so it is unit-tested from the root test suite.
 */

/** A trace row that can sit inside a block. */
export type FileTraceRow = Extract<TraceEntry, { kind: 'call' | 'step' }>;

export interface FileBlock {
  kind: 'fileBlock';
  /** The time of the earliest row shown in the block or in a block inside it: the block's place in its list. */
  at: number;
  file: ClientFile;
  /** A row of the block, or of a block inside it, failed: a check with result false, a warning or critical step, a failed call. */
  failed: boolean;
  /** The file's own rows and the blocks of the parts cut out of it, in time order. */
  items: (FileTraceRow | FileBlock)[];
}

/** One entry of the grouped timeline: a row of the main list, or a file's block. */
export type GroupedRow = TimelineRow | FileBlock;

/** Every LLM call the conversation endpoint sent, by id: the hidden ones too, so a step can be placed by its call while the call rows are off. */
export type CallsById = ReadonlyMap<string, LlmCallSummary>;

/** The adapter steps a call holds under its row (stepBlocks.ts · holdAdapterSteps), by call id. */
export type HeldSteps = ReadonlyMap<string, readonly Extract<TraceEntry, { kind: 'step' }>[]>;

/** A tool-call step: a step named after a planner tool. Every such step records its tool's name in its details. */
export function isToolCallStep(step: Pick<AdminConversationStep, 'detail'>): boolean {
  return typeof step.detail['tool'] === 'string';
}

/**
 * The LLM call a step recorded that it belongs to (an adapter step:
 * `translate_request`, `restore_answer`, `fallback_model`, `api_key_switch`),
 * when the timeline knows that call; else null — a step that recorded no call
 * (every other step, and adapter steps older than the link) or a call that is
 * gone.
 */
export function callOfStep(step: Pick<AdminConversationStep, 'llmCallId'>, calls: CallsById | undefined): LlmCallSummary | null {
  return (step.llmCallId && calls?.get(step.llmCallId)) || null;
}

/**
 * The received file a timeline row belongs to, or null: a message, a
 * discarded draft, a row that recorded no file, and a row whose file is not
 * one of this client's files (`files`) all belong to none. A tool-call step
 * that recorded its planner run belongs to none (it sits in its run's block);
 * a step that recorded its LLM call takes the file of that call.
 */
export function traceFileIdOf(row: TimelineRow, files: ReadonlyMap<string, ClientFile>, calls?: CallsById): string | null {
  const fileId = row.kind === 'call' ? row.call.clientFileId : row.kind === 'step' ? fileIdOfStep(row.step, calls) : null;
  return fileId && files.has(fileId) ? fileId : null;
}

function fileIdOfStep(step: AdminConversationStep, calls: CallsById | undefined): string | null {
  if (isToolCallStep(step) && step.planRunId) return null;
  const call = callOfStep(step, calls);
  return call ? call.clientFileId : stepFileIdOf(step);
}

/** True for a row the block's warning mark reports. */
export function isFailedTraceRow(row: FileTraceRow): boolean {
  if (row.kind === 'call') return row.call.status === 'error';
  const { severity, detail } = row.step;
  // A tool call the code refused is a failed row (openspec `conversation-trace`): its turn summary may not be shown.
  if (isToolCallStep(row.step) && detail['refused'] === true) return true;
  return detail['result'] === false || severity === 'warning' || severity === 'critical';
}

/** True for a row the block's warning mark reports, the adapter steps held under a call's row included. */
export function isFailedWithHeld(row: FileTraceRow, held: HeldSteps | undefined): boolean {
  if (isFailedTraceRow(row)) return true;
  return row.kind === 'call' && (held?.get(row.call.id) ?? []).some(isFailedTraceRow);
}

/**
 * Turns the time-ordered rows of `mergeTrace` into the grouped timeline: every
 * row of a file moves into that file's block, and the block takes the place of
 * the file's earliest row. The rows of a part go into the part's block, which
 * sits inside the original's block at the place of the part's earliest row; an
 * original with no row of its own still gets a block to hold its parts.
 * Everything else keeps its place and its order. `calls` places an adapter
 * step by its call; `held` lets the warning mark count the adapter steps a
 * call row holds.
 */
export function groupByFile(
  rows: readonly TimelineRow[],
  files: ReadonlyMap<string, ClientFile>,
  calls?: CallsById,
  held?: HeldSteps,
): GroupedRow[] {
  const out: GroupedRow[] = [];
  const blocks = new Map<string, FileBlock>();

  // The block of a file, created on its first row (or on the first row of one of its parts).
  const blockOf = (fileId: string, at: number, seen: ReadonlySet<string>): FileBlock => {
    const existing = blocks.get(fileId);
    if (existing) return existing;
    const file = files.get(fileId)!;
    const block: FileBlock = { kind: 'fileBlock', at, file, failed: false, items: [] };
    blocks.set(fileId, block);
    const parentId = file.parent_file_id ?? null;
    // A parent the timeline does not have, or a parent chain that loops, makes this a top-level block.
    if (parentId && files.has(parentId) && !seen.has(parentId)) blockOf(parentId, at, new Set(seen).add(fileId)).items.push(block);
    else out.push(block);
    return block;
  };

  for (const row of rows) {
    const fileId = traceFileIdOf(row, files, calls);
    if (fileId === null || (row.kind !== 'call' && row.kind !== 'step')) {
      out.push(row);
      continue;
    }
    blockOf(fileId, row.at, new Set([fileId])).items.push(row);
  }

  const markFailed = (block: FileBlock): boolean => {
    let failed = false;
    for (const item of block.items) {
      if (item.kind === 'fileBlock' ? markFailed(item) : isFailedWithHeld(item, held)) failed = true;
    }
    block.failed = failed;
    return failed;
  };
  for (const entry of out) if (entry.kind === 'fileBlock') markFailed(entry);
  return out;
}

/**
 * The files whose blocks hide a file's place in the timeline: the chain of
 * files it was cut out of, nearest first. The chip of a part sits under the
 * split step row inside its original's block, so a jump to the part must open
 * that block (and any block around it) first.
 */
export function enclosingFileIds(file: ClientFile, files: ReadonlyMap<string, ClientFile>): string[] {
  const chain: string[] = [];
  let parentId = file.parent_file_id ?? null;
  while (parentId && files.has(parentId) && !chain.includes(parentId) && parentId !== file.id) {
    chain.push(parentId);
    parentId = files.get(parentId)!.parent_file_id ?? null;
  }
  return chain;
}
