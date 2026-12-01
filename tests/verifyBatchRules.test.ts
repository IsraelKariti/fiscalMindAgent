import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  decideAcrossFiles,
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
