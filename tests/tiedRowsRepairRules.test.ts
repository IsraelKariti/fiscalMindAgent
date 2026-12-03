import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  REPAIR_STALE_MS,
  countOutcome,
  effectiveRepairState,
  emptyRepairCounts,
  parseRepairState,
  refuseRepairStart,
  rejectionOf,
  repairBaseline,
  repairTargets,
  type RepairState,
} from '../src/agents/declarationOfCapital/tiedRowsRepairRules.js';
import type { ClientDocumentRow, DocumentFileRow, DocumentStatus, FileAnalysis } from '../src/db/types.js';

// openspec `tied-rows-repair`: which rows the admin's repair takes, and how
// its stored state is read. Pure rules — no database, no model.

function doc(id: string, status: DocumentStatus = 'pending', verification: Record<string, unknown> | null = null): ClientDocumentRow {
  return { id, client_id: 'client-1', name: id, description: null, status, type_key: 'bank_balance', paper_key: null, verification } as ClientDocumentRow;
}

function file(id: string, documentId: string | null, overrides: Partial<DocumentFileRow> = {}, analysis: Partial<FileAnalysis> = {}): DocumentFileRow {
  return {
    id,
    client_id: 'client-1',
    client_document_id: documentId,
    content_type: 'application/pdf',
    size_bytes: '1000',
    analysis_status: 'done',
    analysis: { document_kind: 'אישור יתרה', summary: 's', tax_year: '2025', subject_name: null, matched_document_id: null, legible: true, confidence: 'high', ...analysis },
    parent_file_id: null,
    created_at: new Date('2026-12-01T10:00:00Z'),
    ...overrides,
  } as DocumentFileRow;
}

const readable = () => true;

test('a pending row that was never checked and has an analysed file is taken', () => {
  assert.deepEqual(repairTargets([doc('d1')], [file('f1', 'd1')], readable), [{ documentId: 'd1', fileId: 'f1', otherFileIds: [] }]);
});

test('a row whose check rejected its file is not taken', () => {
  const rejected = doc('d1', 'pending', { passed: false, file_id: 'f1', attempts: 1, reasons: ['תאריך שגוי'] });
  assert.deepEqual(repairTargets([rejected], [file('f1', 'd1')], readable), []);
});

test('a row the accountant reopened still carries its old result and is not taken', () => {
  const reopened = doc('d1', 'pending', { passed: true, file_id: 'f1' });
  assert.deepEqual(repairTargets([reopened], [file('f1', 'd1')], readable), []);
});

test('a row with no attached file is not taken', () => {
  assert.deepEqual(repairTargets([doc('d1')], [file('f1', null), file('f2', 'd-other')], readable), []);
});

test('a file that is not evidence does not make its row a candidate', () => {
  const notAnalysed = file('f1', 'd1', { analysis_status: 'not_needed', analysis: null });
  const waiting = file('f2', 'd2', { analysis_status: 'pending', analysis: null });
  const unreadable = file('f3', 'd3', {}, { legible: false });
  const suspected = file('f4', 'd4', {}, { injection_suspected: true });
  const blocked = file('f5', 'd5', { analysis_status: 'blocked', analysis: null });
  const splitParent = file('f6', 'd6', { analysis_status: 'split', analysis: null });
  const docs = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'].map((id) => doc(id));
  assert.deepEqual(repairTargets(docs, [notAnalysed, waiting, unreadable, suspected, blocked, splitParent], readable), []);
});

test('a file of a type or size the check cannot read does not make its row a candidate', () => {
  const word = file('f1', 'd1', { content_type: 'application/msword' });
  const seen: [string, number][] = [];
  const onlyPdf = (contentType: string, size: number) => {
    seen.push([contentType, size]);
    return contentType === 'application/pdf';
  };
  assert.deepEqual(repairTargets([doc('d1')], [word], onlyPdf), []);
  assert.deepEqual(seen, [['application/msword', 1000]]); // the size arrives as a number
});

test('several files on one row: the newest is checked first, the others after it', () => {
  const older = file('f-old', 'd1', { created_at: new Date('2026-11-30T09:00:00Z') });
  const newer = file('f-new', 'd1', { created_at: new Date('2026-12-02T09:00:00Z') });
  const middle = file('f-mid', 'd1', { created_at: new Date('2026-12-01T09:00:00Z') });
  assert.deepEqual(repairTargets([doc('d1')], [older, newer, middle], readable), [
    { documentId: 'd1', fileId: 'f-new', otherFileIds: ['f-mid', 'f-old'] },
  ]);
});

test('a row an interrupted repair left collected with no result is taken again', () => {
  assert.deepEqual(repairTargets([doc('d1', 'collected')], [file('f1', 'd1')], readable), [{ documentId: 'd1', fileId: 'f1', otherFileIds: [] }]);
  // A collected row that already has a result (stalled to the accountant) is left alone.
  assert.deepEqual(repairTargets([doc('d1', 'collected', { stalled: true })], [file('f1', 'd1')], readable), []);
});

// openspec change `repair-newer-unchecked-file`: a rejected row with a file
// that arrived after the rejection. The helper `file` stores files at
// 2026-12-01T10:00Z; the rejection below is one day later.
const REJECTED_AT = '2026-12-02T10:47:27.000Z';
const rejection = (overrides: Record<string, unknown> = {}) => ({ passed: false, file_id: 'f-old', attempts: 1, verified_at: REJECTED_AT, reasons: ['r'], ...overrides });
const after = (iso: string) => ({ created_at: new Date(iso) });

test('a rejected row with a file that arrived after the rejection is taken, with the newer file only', () => {
  const row = doc('d1', 'pending', rejection());
  const files = [file('f-old', 'd1'), file('f-new', 'd1', after('2026-12-03T11:48:00Z'))];
  assert.deepEqual(repairTargets([row], files, readable), [{ documentId: 'd1', fileId: 'f-new', otherFileIds: [] }]);
});

test('a rejected row with no file newer than the rejection is not taken', () => {
  const row = doc('d1', 'pending', rejection());
  // f-other was never the rejected file, but it arrived before the check: code cannot tell it was never checked.
  assert.deepEqual(repairTargets([row], [file('f-old', 'd1'), file('f-other', 'd1')], readable), []);
  assert.deepEqual(repairTargets([row], [file('f-same', 'd1', after(REJECTED_AT))], readable), []);
});

test('a rejected row with two newer files: the newest is checked first, the rejected file never', () => {
  const row = doc('d1', 'pending', rejection());
  const files = [file('f-old', 'd1'), file('f-a', 'd1', after('2026-12-03T09:00:00Z')), file('f-b', 'd1', after('2026-12-03T12:00:00Z'))];
  assert.deepEqual(repairTargets([row], files, readable), [{ documentId: 'd1', fileId: 'f-b', otherFileIds: ['f-a'] }]);
});

test('a rejected row whose newer file is not evidence is not taken', () => {
  const row = doc('d1', 'pending', rejection());
  const unreadable = file('f-new', 'd1', after('2026-12-03T11:48:00Z'), { legible: false });
  assert.deepEqual(repairTargets([row], [unreadable], readable), []);
});

test('a row handed to the accountant is not taken, also with a newer file', () => {
  const newer = file('f-new', 'd1', after('2026-12-03T11:48:00Z'));
  assert.deepEqual(repairTargets([doc('d1', 'collected', rejection({ stalled: true }))], [newer], readable), []);
  assert.deepEqual(repairTargets([doc('d1', 'pending', rejection({ stalled: true }))], [newer], readable), []);
});

test('a row the accountant reopened is not taken, also with a newer file', () => {
  const reopened = doc('d1', 'pending', { passed: true, file_id: 'f-old', verified_at: REJECTED_AT });
  assert.deepEqual(repairTargets([reopened], [file('f-new', 'd1', after('2026-12-03T11:48:00Z'))], readable), []);
});

test('a rejection with no readable time is not taken', () => {
  const newer = file('f-new', 'd1', after('2026-12-03T11:48:00Z'));
  assert.deepEqual(repairTargets([doc('d1', 'pending', { passed: false, file_id: 'f-old' })], [newer], readable), []);
  assert.deepEqual(repairTargets([doc('d1', 'pending', rejection({ verified_at: 'not a date' }))], [newer], readable), []);
});

test('a row an interrupted repair left collected with its earlier rejection and a newer file is taken again', () => {
  const row = doc('d1', 'collected', rejection());
  assert.deepEqual(repairTargets([row], [file('f-new', 'd1', after('2026-12-03T11:48:00Z'))], readable), [
    { documentId: 'd1', fileId: 'f-new', otherFileIds: [] },
  ]);
});

test('repairBaseline: null for an unchecked row, the time of the rejection for a rejected one', () => {
  assert.equal(repairBaseline(doc('d1')), null);
  assert.equal(repairBaseline(doc('d1', 'pending', rejection())), REJECTED_AT);
  assert.equal(rejectionOf({ passed: true, verified_at: REJECTED_AT }), null);
  assert.equal(rejectionOf(rejection({ stalled: true })), null);
});

test('rows of every other status are never taken', () => {
  const statuses: DocumentStatus[] = ['unresolved', 'claimed', 'approved', 'stated', 'not_required', 'retired'];
  const docs = statuses.map((status, i) => doc(`d${i}`, status));
  const files = statuses.map((_, i) => file(`f${i}`, `d${i}`));
  assert.deepEqual(repairTargets(docs, files, readable), []);
});

test('countOutcome adds one to the outcome and leaves the rest', () => {
  let counts = emptyRepairCounts();
  for (const outcome of ['approved', 'approved', 'reopened', 'stalled', 'failed', 'skipped'] as const) counts = countOutcome(counts, outcome);
  assert.deepEqual(counts, { clients: 0, approved: 2, reopened: 1, stalled: 1, failed: 1, skipped: 1 });
});

function state(overrides: Partial<RepairState> = {}): RepairState {
  return {
    ...emptyRepairCounts(),
    status: 'running',
    startedAt: '2026-12-03T14:00:00.000Z',
    startedBy: { id: 'admin-1', name: 'Admin' },
    heartbeatAt: '2026-12-03T14:05:00.000Z',
    finishedAt: null,
    total: 31,
    handled: 10,
    stopReason: null,
    ...overrides,
  };
}

test('effectiveRepairState: a running state with a fresh heartbeat stays running', () => {
  const now = new Date(new Date('2026-12-03T14:05:00.000Z').getTime() + REPAIR_STALE_MS);
  assert.equal(effectiveRepairState(state(), now)?.status, 'running');
});

test('effectiveRepairState: a running state with an old heartbeat reads as stopped, interrupted, with its counts', () => {
  const now = new Date(new Date('2026-12-03T14:05:00.000Z').getTime() + REPAIR_STALE_MS + 1);
  const effective = effectiveRepairState(state({ approved: 8 }), now);
  assert.equal(effective?.status, 'stopped');
  assert.equal(effective?.stopReason, 'interrupted');
  assert.equal(effective?.finishedAt, '2026-12-03T14:05:00.000Z');
  assert.equal(effective?.handled, 10);
  assert.equal(effective?.approved, 8);
});

test('effectiveRepairState: a finished state and no state are returned as they are', () => {
  const done = state({ status: 'done', finishedAt: '2026-12-03T14:20:00.000Z' });
  assert.equal(effectiveRepairState(done, new Date('2027-01-01T00:00:00Z')), done);
  assert.equal(effectiveRepairState(null, new Date()), null);
});

test('parseRepairState: reads a stored state and refuses anything else', () => {
  assert.deepEqual(parseRepairState(JSON.stringify(state())), state());
  assert.equal(parseRepairState(undefined), null);
  assert.equal(parseRepairState(''), null);
  assert.equal(parseRepairState('not json'), null);
  assert.equal(parseRepairState('{"status":"weird"}'), null);
  assert.equal(parseRepairState('null'), null);
});

test('refuseRepairStart: kill switch, a running repair, and nothing to check each refuse', () => {
  assert.equal(refuseRepairStart({ killSwitchOn: true, state: null, candidateRows: 5 }), 'kill_switch');
  assert.equal(refuseRepairStart({ killSwitchOn: false, state: state(), candidateRows: 5 }), 'already_running');
  assert.equal(refuseRepairStart({ killSwitchOn: false, state: null, candidateRows: 0 }), 'nothing_to_check');
  assert.equal(refuseRepairStart({ killSwitchOn: false, state: state({ status: 'done' }), candidateRows: 5 }), null);
  assert.equal(refuseRepairStart({ killSwitchOn: false, state: state({ status: 'stopped', stopReason: 'interrupted' }), candidateRows: 5 }), null);
});
