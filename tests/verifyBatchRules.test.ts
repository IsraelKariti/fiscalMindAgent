import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  decideAcrossFiles,
  lastDeliveredOutboundAt,
  MAX_RESULTS_AWAITING_DELIVERY,
  resultsAwaitingDelivery,
  runVerificationBatch,
  type FileCheck,
  type VerificationTarget,
} from '../src/agents/declarationOfCapital/verifyBatchRules.js';

describe('decideAcrossFiles', () => {
  const checks = (byFile: Record<string, FileCheck<string>>, seen: string[] = []) => async (fileId: string) => {
    seen.push(fileId);
    return byFile[fileId]!;
  };
  const pass = (v: string): FileCheck<string> => ({ verdict: v, passed: true });
  const fail = (v: string): FileCheck<string> => ({ verdict: v, passed: false });

  it('the first passing file decides and later files are not read', async () => {
    const seen: string[] = [];
    const decision = await decideAcrossFiles(['f1', 'f2', 'f3'], checks({ f1: fail('v1'), f2: pass('v2'), f3: pass('v3') }, seen));
    assert.deepEqual(decision, { fileId: 'f2', verdict: 'v2' });
    assert.deepEqual(seen, ['f1', 'f2']);
  });

  it('when no file passes, the first failed file decides', async () => {
    const decision = await decideAcrossFiles(['f1', 'f2'], checks({ f1: fail('v1'), f2: fail('v2') }));
    assert.deepEqual(decision, { fileId: 'f1', verdict: 'v1' });
  });

  it('a file with no verdict is passed over', async () => {
    const decision = await decideAcrossFiles(['f1', 'f2'], checks({ f1: { verdict: null, outcome: 'skipped' }, f2: pass('v2') }));
    assert.deepEqual(decision, { fileId: 'f2', verdict: 'v2' });
  });

  it('a file that stalls the document ends the checks', async () => {
    const seen: string[] = [];
    const decision = await decideAcrossFiles(['f1', 'f2'], checks({ f1: { verdict: null, outcome: 'stalled' }, f2: pass('v2') }, seen));
    assert.deepEqual(decision, { fileId: 'f1', verdict: null, outcome: 'stalled' });
    assert.deepEqual(seen, ['f1']);
  });

  it('no verdict from any file is skipped', async () => {
    const decision = await decideAcrossFiles(['f1'], checks({ f1: { verdict: null, outcome: 'skipped' } }));
    assert.deepEqual(decision, { fileId: 'f1', verdict: null, outcome: 'skipped' });
  });
});

const a: VerificationTarget = { documentId: 'doc-a', fileId: 'file-a' };
const b: VerificationTarget = { documentId: 'doc-b', fileId: 'file-b' };
const c: VerificationTarget = { documentId: 'doc-c', fileId: 'file-c' };

describe('runVerificationBatch', () => {
  it('verifies every target in order and returns each outcome', async () => {
    const seen: string[] = [];
    const results = await runVerificationBatch([a, b], async (t) => {
      seen.push(t.documentId);
      return t === a ? 'approved' : 'reopened';
    });
    assert.deepEqual(seen, ['doc-a', 'doc-b']);
    assert.deepEqual(results, [
      { ...a, outcome: 'approved' },
      { ...b, outcome: 'reopened' },
    ]);
  });

  it('a throwing target does not stop the batch', async () => {
    const errors: string[] = [];
    const results = await runVerificationBatch(
      [a, b, c],
      async (t) => {
        if (t === b) throw new Error('model down');
        return 'approved';
      },
      { onError: (t) => errors.push(t.documentId) },
    );
    assert.deepEqual(results.map((r) => r.outcome), ['approved', 'error', 'approved']);
    assert.deepEqual(errors, ['doc-b']);
  });

  it('runs the beforeEach hook once per target, before its verification', async () => {
    const order: string[] = [];
    await runVerificationBatch(
      [a, b],
      async (t) => {
        order.push(`verify:${t.documentId}`);
        return 'skipped';
      },
      { beforeEach: async (t) => void order.push(`before:${t.documentId}`) },
    );
    assert.deepEqual(order, ['before:doc-a', 'verify:doc-a', 'before:doc-b', 'verify:doc-b']);
  });

  it('reports the file that decided when the check names one', async () => {
    const results = await runVerificationBatch([{ ...a, otherFileIds: ['file-a2'] }], async () => ({ outcome: 'approved', fileId: 'file-a2' }));
    assert.deepEqual(results, [{ documentId: 'doc-a', fileId: 'file-a2', outcome: 'approved' }]);
  });

  it('an empty batch returns no results', async () => {
    assert.deepEqual(await runVerificationBatch([], async () => 'approved'), []);
  });
});

describe('lastDeliveredOutboundAt', () => {
  const at = (iso: string) => new Date(iso);
  it('is null when no outbound message was delivered', () => {
    assert.equal(lastDeliveredOutboundAt([]), null);
    assert.equal(lastDeliveredOutboundAt([{ direction: 'inbound', sent_at: at('2026-01-01T10:00:00Z') }, { direction: 'outbound', sent_at: null }]), null);
  });

  it('is the latest sent_at of an outbound message', () => {
    const latest = lastDeliveredOutboundAt([
      { direction: 'outbound', sent_at: at('2026-01-01T10:00:00Z') },
      { direction: 'inbound', sent_at: at('2026-01-03T10:00:00Z') },
      { direction: 'outbound', sent_at: at('2026-01-02T10:00:00Z') },
    ]);
    assert.equal(latest?.toISOString(), '2026-01-02T10:00:00.000Z');
  });
});

describe('resultsAwaitingDelivery', () => {
  const DELIVERED = new Date('2026-01-10T09:00:00Z');
  const record = (fileId: string, verifiedAt: string, passed: boolean, more: Record<string, unknown> = {}) => ({
    passed,
    reasons: [],
    file_id: fileId,
    verified_at: verifiedAt,
    attempts: 1,
    ...more,
  });
  const doc = (id: string, verification: Record<string, unknown> | null) => ({ id, verification });

  it('lists every stored result when no message was delivered yet', () => {
    const results = resultsAwaitingDelivery([doc('d1', record('f1', '2026-01-09T08:00:00Z', true)), doc('d2', null)], null);
    assert.deepEqual(results, [{ documentId: 'd1', fileId: 'f1', outcome: 'approved' }]);
  });

  it('does not list a result that is older than the last delivered message', () => {
    assert.deepEqual(resultsAwaitingDelivery([doc('d1', record('f1', '2026-01-10T08:59:59Z', false))], DELIVERED), []);
    assert.deepEqual(resultsAwaitingDelivery([doc('d1', record('f1', '2026-01-10T09:00:00Z', false))], DELIVERED), []);
  });

  it('lists a result that finished after the last delivered message, the oldest first', () => {
    const results = resultsAwaitingDelivery(
      [
        doc('later', record('f2', '2026-01-10T12:00:00Z', true)),
        doc('before', record('f0', '2026-01-09T12:00:00Z', true)),
        doc('earlier', record('f1', '2026-01-10T10:00:00Z', false)),
      ],
      DELIVERED,
    );
    assert.deepEqual(results, [
      { documentId: 'earlier', fileId: 'f1', outcome: 'reopened' },
      { documentId: 'later', fileId: 'f2', outcome: 'approved' },
    ]);
  });

  it('a stalled record is handed to the office, not rejected', () => {
    const results = resultsAwaitingDelivery([doc('d1', record('f1', '2026-01-10T10:00:00Z', false, { stalled: true }))], DELIVERED);
    assert.deepEqual(results, [{ documentId: 'd1', fileId: 'f1', outcome: 'stalled' }]);
  });

  it('skips a record that cannot be placed in time or names no file', () => {
    const results = resultsAwaitingDelivery(
      [
        doc('no-time', { passed: true, file_id: 'f1' }),
        doc('bad-time', record('f2', 'yesterday', true)),
        doc('no-file', { passed: true, verified_at: '2026-01-10T10:00:00Z' }),
      ],
      DELIVERED,
    );
    assert.deepEqual(results, []);
  });

  it('adds the outcomes of the run hint that leave no record, last', () => {
    const results = resultsAwaitingDelivery([doc('d1', record('f1', '2026-01-10T10:00:00Z', true)), doc('d2', null), doc('d3', null)], DELIVERED, [
      { documentId: 'd2', fileId: 'f2', outcome: 'skipped' },
      { documentId: 'd3', fileId: 'f3', outcome: 'error' },
    ]);
    assert.deepEqual(results, [
      { documentId: 'd1', fileId: 'f1', outcome: 'approved' },
      { documentId: 'd2', fileId: 'f2', outcome: 'skipped' },
      { documentId: 'd3', fileId: 'f3', outcome: 'error' },
    ]);
  });

  it('does not list a document twice, and takes the outcome from the record', () => {
    const results = resultsAwaitingDelivery([doc('d1', record('f1', '2026-01-10T10:00:00Z', false))], DELIVERED, [
      { documentId: 'd1', fileId: 'f1', outcome: 'reopened' },
      { documentId: 'd1', fileId: 'f1', outcome: 'skipped' },
    ]);
    assert.deepEqual(results, [{ documentId: 'd1', fileId: 'f1', outcome: 'reopened' }]);
  });

  it('does not take an approved or rejected outcome from the hint alone', () => {
    const results = resultsAwaitingDelivery([doc('d1', record('f1', '2026-01-10T08:00:00Z', true))], DELIVERED, [{ documentId: 'd1', fileId: 'f1', outcome: 'approved' }]);
    assert.deepEqual(results, []);
  });

  it('keeps the most recent results when there are more than the limit', () => {
    const many = Array.from({ length: MAX_RESULTS_AWAITING_DELIVERY + 3 }, (_, i) =>
      doc(`d${i}`, record(`f${i}`, `2026-01-10T10:${String(i).padStart(2, '0')}:00Z`, true)),
    );
    const results = resultsAwaitingDelivery(many, DELIVERED);
    assert.equal(results.length, MAX_RESULTS_AWAITING_DELIVERY);
    assert.equal(results[0]!.documentId, 'd3');
    assert.equal(results.at(-1)!.documentId, `d${MAX_RESULTS_AWAITING_DELIVERY + 2}`);
  });
});
