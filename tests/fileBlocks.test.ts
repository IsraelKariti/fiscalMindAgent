import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { AdminConversationStep, ClientFile, LlmCallSummary, Message } from '../web/src/api.js';
import { enclosingFileIds, groupByFile, traceFileIdOf, type FileBlock, type GroupedRow } from '../web/src/components/fileBlocks.js';
import type { TimelineRow } from '../web/src/components/timelineRows.js';

// openspec `conversation-file-blocks`: the trace rows of a file are shown in
// the file's block, a part's block sits inside the original's block, and a
// row joins a block only by the file it recorded.

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const LEUMI = uuid(1);
const HAREL = uuid(2);
const SCAN = uuid(3);
const PART_A = uuid(4);
const PART_B = uuid(5);
const PART_C = uuid(6);
const ITEM = uuid(50);
const GONE = uuid(99);

function file(id: string, parent: string | null = null): ClientFile {
  return { id, filename: `${id}.pdf`, parent_file_id: parent } as unknown as ClientFile;
}
const FILES = new Map([file(LEUMI), file(HAREL), file(SCAN), file(PART_A, SCAN), file(PART_B, SCAN), file(PART_C, SCAN)].map((f) => [f.id, f]));

let seq = 0;
function call(at: number, purpose: string, fileId: string | null, status = 'ok'): TimelineRow {
  return { kind: 'call', at, call: { id: `call-${++seq}`, purpose, clientFileId: fileId, status } as unknown as LlmCallSummary };
}
/** A step whose target is the file itself (a gate, an adapter step, `tie_file`). */
function step(at: number, action: string, fileId: string | null, extra: Partial<AdminConversationStep> = {}): TimelineRow {
  return {
    kind: 'step',
    at,
    step: { id: `step-${++seq}`, action, targetType: fileId ? 'document_file' : null, targetId: fileId, severity: 'info', detail: {}, ...extra } as unknown as AdminConversationStep,
  };
}
/** A verification step: its target is the list item, and its detail names the file. */
function verify(at: number, action: string, fileId: string, result?: boolean): TimelineRow {
  return step(at, action, null, { targetType: 'client_document', targetId: ITEM, detail: { fileId, ...(result === undefined ? {} : { result }) } });
}
function message(at: number, id: string): TimelineRow {
  return { kind: 'message', at, index: 0, message: { id } as unknown as Message };
}

const isBlock = (row: GroupedRow | FileBlock['items'][number]): row is FileBlock => row.kind === 'fileBlock';
/** A short readable form of a grouped timeline: `message`, `call:purpose`, `step:action`, or `[file: …]`. */
function shape(rows: readonly (GroupedRow | FileBlock['items'][number])[]): string[] {
  return rows.map((row) => {
    if (isBlock(row)) return `[${row.file.id.slice(-2)}: ${shape(row.items).join(', ')}]`;
    if (row.kind === 'call') return `call:${row.call.purpose}`;
    if (row.kind === 'step') return `step:${row.step.action}`;
    return row.kind;
  });
}

test('traceFileIdOf: a call by its recorded file, a step by its target or by the one file its detail names', () => {
  assert.equal(traceFileIdOf(call(1, 'file_classification', HAREL), FILES), HAREL);
  assert.equal(traceFileIdOf(step(1, 'validate_classification', HAREL), FILES), HAREL);
  assert.equal(traceFileIdOf(verify(1, 'verify_extraction', HAREL, true), FILES), HAREL);
});

test('traceFileIdOf: rows about no file, a file that is gone, a message', () => {
  assert.equal(traceFileIdOf(call(1, 'planner', null), FILES), null);
  assert.equal(traceFileIdOf(step(1, 'validate_message', null), FILES), null);
  assert.equal(traceFileIdOf(call(1, 'file_classification', GONE), FILES), null);
  assert.equal(traceFileIdOf(verify(1, 'verify_extraction', GONE), FILES), null);
  assert.equal(traceFileIdOf(message(1, 'm1'), FILES), null);
});

// openspec `conversation-step-blocks`: two kinds of step follow another recorded link before the file.
test('traceFileIdOf: a tool-call step that recorded its planner run belongs to no file; an old one keeps its file', () => {
  const RUN = uuid(70);
  assert.equal(traceFileIdOf(step(1, 'tie_file', HAREL, { detail: { tool: 'tie_file', turn: 1 }, planRunId: RUN }), FILES), null);
  assert.equal(traceFileIdOf(step(1, 'tie_file', HAREL, { detail: { tool: 'tie_file', turn: 1 } }), FILES), HAREL);
  // A step of the run that is not a tool call (the gate of a file) keeps its file.
  assert.equal(traceFileIdOf(step(1, 'validate_classification', HAREL, { planRunId: RUN }), FILES), HAREL);
});

test('traceFileIdOf: an adapter step that recorded its call takes the file of that call', () => {
  const read = call(1, 'file_classification', HAREL);
  const planner = call(2, 'planner', null);
  assert.ok(read.kind === 'call' && planner.kind === 'call');
  const calls = new Map([read.call, planner.call].map((c) => [c.id, c]));
  assert.equal(traceFileIdOf(step(1, 'translate_request', null, { llmCallId: read.call.id }), FILES, calls), HAREL);
  assert.equal(traceFileIdOf(step(1, 'translate_request', null, { llmCallId: planner.call.id }), FILES, calls), null);
  // A call the timeline does not know: the step is placed by its own target, as before.
  assert.equal(traceFileIdOf(step(1, 'translate_request', LEUMI, { llmCallId: 'call-gone' }), FILES, calls), LEUMI);
});

test('two files processed at the same time: one block each, no row of a file outside its block', () => {
  const rows = [
    message(0, 'm1'),
    step(1, 'injection_detection_regex', LEUMI),
    step(2, 'injection_detection_regex', HAREL),
    call(3, 'file_classification', HAREL),
    call(4, 'file_classification', LEUMI),
    step(5, 'validate_classification', LEUMI),
    step(6, 'validate_classification', HAREL),
  ];
  assert.deepEqual(shape(groupByFile(rows, FILES)), [
    'message',
    '[01: step:injection_detection_regex, call:file_classification, step:validate_classification]',
    '[02: step:injection_detection_regex, call:file_classification, step:validate_classification]',
  ]);
});

test('a late row joins the block of its file, which keeps the place of its first row', () => {
  const rows = [
    message(0, 'm1'),
    call(1, 'file_classification', HAREL),
    call(2, 'planner', null),
    message(3, 'm2'),
    call(4, 'file_classification', LEUMI),
    step(5, 'tie_file', HAREL),
    call(6, 'file_content_extraction', HAREL),
    verify(7, 'verify_extraction', HAREL, true),
    step(8, 'validate_message', null),
  ];
  const grouped = groupByFile(rows, FILES);
  assert.deepEqual(shape(grouped), [
    'message',
    '[02: call:file_classification, step:tie_file, call:file_content_extraction, step:verify_extraction]',
    'call:planner',
    'message',
    '[01: call:file_classification]',
    'step:validate_message',
  ]);
  assert.equal((grouped[1] as FileBlock).at, 1);
});

test('a split file: the original holds its own rows and one block per part', () => {
  const rows = [
    step(1, 'injection_detection_regex', SCAN),
    call(2, 'file_splitting', SCAN),
    step(3, 'validate_file_split', SCAN),
    call(4, 'file_classification', PART_A),
    step(5, 'validate_classification', PART_A),
    call(6, 'file_classification', PART_B),
    step(7, 'validate_classification', PART_B),
    call(8, 'file_classification', PART_C),
    step(9, 'validate_classification', PART_C),
    step(10, 'tie_file', PART_C),
    verify(11, 'verify_extraction', PART_C, true),
  ];
  assert.deepEqual(shape(groupByFile(rows, FILES)), [
    '[03: step:injection_detection_regex, call:file_splitting, step:validate_file_split, ' +
      '[04: call:file_classification, step:validate_classification], ' +
      '[05: call:file_classification, step:validate_classification], ' +
      '[06: call:file_classification, step:validate_classification, step:tie_file, step:verify_extraction]]',
  ]);
});

test('a turned scan: the call of the page orientation stage, its check and the turn step sit in the block of the file, in order', () => {
  // openspec `upright-scanned-pages`: the three rows recorded the file, so they join its block like the rows of every other stage.
  const rows = [
    step(1, 'injection_detection_regex', SCAN),
    call(2, 'page_orientation', SCAN),
    step(3, 'validate_page_orientation', SCAN),
    step(4, 'file.pages_turned', SCAN),
    call(5, 'file_splitting', SCAN),
    step(6, 'validate_file_split', SCAN),
    call(7, 'file_classification', PART_A),
    step(8, 'validate_classification', PART_A),
  ];
  assert.deepEqual(shape(groupByFile(rows, FILES)), [
    '[03: step:injection_detection_regex, call:page_orientation, step:validate_page_orientation, step:file.pages_turned, ' +
      'call:file_splitting, step:validate_file_split, ' +
      '[04: call:file_classification, step:validate_classification]]',
  ]);
});

test('an original with no shown row still gets a block that holds its parts', () => {
  const grouped = groupByFile([message(0, 'm1'), call(4, 'file_classification', PART_B)], FILES);
  assert.deepEqual(shape(grouped), ['message', '[03: [05: call:file_classification]]']);
  assert.equal((grouped[1] as FileBlock).at, 4);
});

test('a part whose original the timeline does not have is a top-level block', () => {
  const orphan = file(uuid(7), GONE);
  const files = new Map([...FILES, [orphan.id, orphan]]);
  assert.deepEqual(shape(groupByFile([call(1, 'file_classification', orphan.id)], files)), ['[07: call:file_classification]']);
});

test('a row with no recorded file stays in the main list, also between the rows of a file', () => {
  const rows = [
    step(1, 'injection_detection_regex', HAREL),
    // Recorded before the adapter steps and the file screen call named their file.
    step(2, 'translate_request', null),
    call(3, 'injection_detection_llm', null),
    step(4, 'validate_injection_scan', HAREL),
    call(5, 'file_classification', GONE),
  ];
  assert.deepEqual(shape(groupByFile(rows, FILES)), [
    '[02: step:injection_detection_regex, step:validate_injection_scan]',
    'step:translate_request',
    'call:injection_detection_llm',
    'call:file_classification',
  ]);
});

test('the warning mark: a failed check, a warning step or a failed call, and it rises from a part to its original', () => {
  const failedOf = (rows: TimelineRow[]) => groupByFile(rows, FILES).filter(isBlock).map((b) => b.failed);
  assert.deepEqual(failedOf([verify(1, 'verify_extraction', HAREL, true), step(2, 'tie_file', HAREL)]), [false]);
  assert.deepEqual(failedOf([verify(1, 'verify_extraction', HAREL, false)]), [true]);
  assert.deepEqual(failedOf([step(1, 'fallback_model', HAREL, { severity: 'warning' })]), [true]);
  assert.deepEqual(failedOf([step(1, 'injection.cycle_suppressed', HAREL, { severity: 'critical' })]), [true]);
  assert.deepEqual(failedOf([call(1, 'file_classification', HAREL, 'error')]), [true]);

  const [scan] = groupByFile([step(1, 'validate_file_split', SCAN), call(2, 'file_classification', PART_A), verify(3, 'verify_extraction', PART_B, false)], FILES) as FileBlock[];
  assert.equal(scan!.failed, true);
  assert.deepEqual(scan!.items.filter(isBlock).map((b) => b.failed), [false, true]);
});

test('no file rows: the list is returned as it was', () => {
  const rows = [message(0, 'm1'), call(1, 'planner', null), step(2, 'validate_message', null)];
  assert.deepEqual(groupByFile(rows, FILES), rows);
});

test('enclosingFileIds: the files a part was cut out of; none for a file the client sent', () => {
  assert.deepEqual(enclosingFileIds(FILES.get(PART_B)!, FILES), [SCAN]);
  assert.deepEqual(enclosingFileIds(FILES.get(HAREL)!, FILES), []);
  assert.deepEqual(enclosingFileIds(file(uuid(7), GONE), FILES), []);
});

// openspec `document-fetch`: the step in which code classified a downloaded
// file sits in the block of that file, before the file check; the step of a
// file cut from another sits in the block of the cut file, inside its original.
test('classify_fetched_file: in the block of its file, and for a cut file in the block of the cut file', () => {
  const whole = groupByFile([step(1, 'classify_fetched_file', HAREL, { detail: { result: true } }), verify(2, 'verify_extraction', HAREL, true)], FILES);
  assert.deepEqual(shape(whole), ['[02: step:classify_fetched_file, step:verify_extraction]']);

  const cut = groupByFile(
    [
      step(1, 'classify_fetched_file', SCAN, { detail: { result: true, cut: true } }),
      step(2, 'classify_fetched_file', PART_A, { detail: { result: true } }),
      step(3, 'classify_fetched_file', PART_B, { detail: { result: true } }),
      verify(4, 'verify_extraction', PART_A, true),
    ],
    FILES,
  );
  assert.deepEqual(shape(cut), ['[03: step:classify_fetched_file, [04: step:classify_fetched_file, step:verify_extraction], [05: step:classify_fetched_file]]']);

  // A file that was not recognised: its warning step marks the block.
  const [unknown] = groupByFile([step(1, 'classify_fetched_file', LEUMI, { severity: 'warning', detail: { result: false } })], FILES) as FileBlock[];
  assert.equal(unknown!.failed, true);
});
