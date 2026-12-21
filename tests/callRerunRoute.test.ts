import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  executeRemoveFromTesting,
  executeRerun,
  type RerunAuditDetail,
  type RerunCall,
  type RerunDeps,
  type RerunToSave,
} from '../src/llm/callRerun.js';

// openspec `admin-model-comparison`: the rerun behind POST /api/admin/llm-calls/:id/rerun
// (`executeRerun`), with everything it touches replaced by stubs — nothing
// leaves the process, nothing is read from a database.

const body1 = { model: 'claude-sonnet-5-5', max_tokens: 16000, system: [{ type: 'text', text: 'instructions' }], messages: [{ role: 'user', content: 'turn one' }], tools: [], tool_choice: { type: 'auto' } };
const body2 = { ...body1, messages: [...body1.messages, { role: 'assistant', content: 'earlier answer' }, { role: 'user', content: 'tool results' }] };
const plannerCall: RerunCall = { purpose: 'planner', provider: 'anthropic', model: 'claude-sonnet-5-5', sent_bodies: [body1, body2] };
const usage = { inputTokens: 1000, outputTokens: 50, thinkingTokens: 0, cachedTokens: 100, cacheWrite5mTokens: 0, cacheWrite1hTokens: 400 };
const prices = { inputCostPerToken: 0.000005, outputCostPerToken: 0.000025, thinkingCostPerToken: 0.000025, cachedCostPerToken: 0.0000005, cacheWrite5mCostPerToken: 0.00000625, cacheWrite1hCostPerToken: 0.00001 };

interface Harness {
  deps: RerunDeps<RerunToSave & { id: string }>;
  sent: Record<string, unknown>[];
  saved: RerunToSave[];
  audited: RerunAuditDetail[];
}

function harness(over: { call?: RerunCall | null; sendError?: Error; noPrice?: boolean } = {}): Harness {
  const sent: Record<string, unknown>[] = [];
  const saved: RerunToSave[] = [];
  const audited: RerunAuditDetail[] = [];
  let clock = 1_000;
  return {
    sent,
    saved,
    audited,
    deps: {
      getCall: async () => (over.call === undefined ? plannerCall : over.call),
      availableModels: () => ['gpt-5.5', 'claude-opus-5-5', 'claude-sonnet-5-5', 'gemini-2.5-pro'],
      send: async (body) => {
        sent.push(body);
        clock += 4_200;
        if (over.sendError) throw over.sendError;
        return { answer: { text: 'I wait.', functionCalls: [{ id: 'toolu_1', name: 'wait', args: { reason: 'r' } }] }, usage };
      },
      pricing: async () => (over.noPrice ? null : prices),
      save: async (run) => {
        saved.push(run);
        return { ...run, id: 'rerun-1' };
      },
      audit: (detail) => void audited.push(detail),
      now: () => clock,
    },
  };
}

const ask = { callId: 'call-1', model: 'claude-opus-5-5', turn: 1, adminUserId: 'admin-1' };

describe('executeRerun — refusals send nothing, save nothing, audit nothing', () => {
  const nothingHappened = (h: Harness) => {
    assert.equal(h.sent.length, 0);
    assert.equal(h.saved.length, 0);
    assert.equal(h.audited.length, 0);
  };

  it('404 for an unknown call', async () => {
    const h = harness({ call: null });
    assert.deepEqual(await executeRerun(h.deps, ask), { status: 404 });
    nothingHappened(h);
  });

  it('409 for a call of another stage', async () => {
    const h = harness({ call: { ...plannerCall, purpose: 'file_classification' } });
    assert.deepEqual(await executeRerun(h.deps, ask), { status: 409, reason: 'not_planner' });
    nothingHappened(h);
  });

  it('409 for a planner call that stores no request', async () => {
    const h = harness({ call: { ...plannerCall, sent_bodies: null } });
    assert.deepEqual(await executeRerun(h.deps, ask), { status: 409, reason: 'no_stored_request' });
    nothingHappened(h);
  });

  it('409 for a planner call of another provider', async () => {
    const h = harness({ call: { ...plannerCall, provider: 'openai', model: 'gpt-5.5' } });
    assert.deepEqual(await executeRerun(h.deps, { ...ask, model: 'gpt-5.5' }), { status: 409, reason: 'provider_not_supported' });
    nothingHappened(h);
  });

  it('400 for a model of another provider and for a model outside the list', async () => {
    for (const model of ['gpt-5.5', 'claude-not-in-the-list']) {
      const h = harness();
      const outcome = await executeRerun(h.deps, { ...ask, model });
      assert.equal(outcome.status, 400);
      nothingHappened(h);
    }
  });

  it('400 for a turn the call does not store', async () => {
    for (const turn of [0, 3, 1.5]) {
      const h = harness();
      const outcome = await executeRerun(h.deps, { ...ask, turn });
      assert.equal(outcome.status, 400);
      nothingHappened(h);
    }
  });
});

describe('executeRerun — an answered rerun', () => {
  it('sends the stored body of the turn with only the model changed, once', async () => {
    const h = harness();
    await executeRerun(h.deps, { ...ask, turn: 2 });
    assert.equal(h.sent.length, 1);
    assert.deepEqual(h.sent[0], { ...body2, model: 'claude-opus-5-5' });
  });

  it('saves the answer with its tokens, prices, cost, duration and the admin, and returns the saved run', async () => {
    const h = harness();
    const outcome = await executeRerun(h.deps, ask);
    assert.equal(outcome.status, 200);
    assert.equal(h.saved.length, 1);
    const run = h.saved[0]!;
    assert.equal(run.callId, 'call-1');
    assert.equal(run.turn, 1);
    assert.equal(run.fromModel, 'claude-sonnet-5-5');
    assert.equal(run.model, 'claude-opus-5-5');
    assert.deepEqual(JSON.parse(run.response), [{ turn: 1, text: 'I wait.' }, { name: 'wait', args: { reason: 'r' }, id: 'toolu_1', turn: 1 }]);
    assert.equal(run.durationMs, 4_200);
    assert.equal(run.inputTokens, 1000);
    assert.equal(run.cacheWrite1hTokens, 400);
    assert.equal(run.inputPricePerToken, prices.inputCostPerToken);
    assert.equal(run.cacheWrite1hPricePerToken, prices.cacheWrite1hCostPerToken);
    // (1000 - 100 - 400) input + 100 cached + 400 written for 1 hour + 50 output.
    assert.ok(Math.abs(run.cost! - (500 * 0.000005 + 100 * 0.0000005 + 400 * 0.00001 + 50 * 0.000025)) < 1e-12);
    assert.equal(run.createdBy, 'admin-1');
    assert.equal(outcome.status === 200 && outcome.run.id, 'rerun-1');
  });

  it('records one audit event with the call, the turn, both models and the cost', async () => {
    const h = harness();
    await executeRerun(h.deps, ask);
    assert.equal(h.audited.length, 1);
    const event = h.audited[0]!;
    assert.equal(event.ok, true);
    assert.equal(event.callId, 'call-1');
    assert.equal(event.turn, 1);
    assert.equal(event.fromModel, 'claude-sonnet-5-5');
    assert.equal(event.model, 'claude-opus-5-5');
    assert.equal(event.rerunId, 'rerun-1');
    assert.equal(event.cost, h.saved[0]!.cost);
  });

  it('saves the tokens with no prices and no cost when the price list has no entry', async () => {
    const h = harness({ noPrice: true });
    await executeRerun(h.deps, ask);
    assert.equal(h.saved[0]!.cost, null);
    assert.equal(h.saved[0]!.inputPricePerToken, null);
    assert.equal(h.saved[0]!.inputTokens, 1000);
  });

  it('allows the original model itself', async () => {
    const h = harness();
    const outcome = await executeRerun(h.deps, { ...ask, model: 'claude-sonnet-5-5' });
    assert.equal(outcome.status, 200);
    assert.deepEqual(h.sent[0], body1);
  });
});

describe('executeRerun — a provider failure', () => {
  it('answers 502 with the provider text, saves nothing and records the failure', async () => {
    const h = harness({ sendError: new Error(`400 {"type":"error","error":{"message":"${'x'.repeat(700)}"}}`) });
    const outcome = await executeRerun(h.deps, ask);
    assert.equal(outcome.status, 502);
    assert.ok(outcome.status === 502 && outcome.error.startsWith('400 {"type":"error"'));
    assert.ok(outcome.status === 502 && outcome.error.length === 500);
    assert.equal(h.sent.length, 1);
    assert.equal(h.saved.length, 0);
    assert.equal(h.audited.length, 1);
    assert.equal(h.audited[0]!.ok, false);
    assert.equal(h.audited[0]!.model, 'claude-opus-5-5');
  });
});

describe('executeRemoveFromTesting — a call leaves the test set with all its runs', () => {
  function removal(runs: number) {
    const deletedFor: string[] = [];
    const audited: { callId: string; deletedRuns: number }[] = [];
    return {
      deletedFor,
      audited,
      deps: {
        deleteRuns: async (callId: string) => {
          deletedFor.push(callId);
          return runs;
        },
        audit: (detail: { callId: string; deletedRuns: number }) => void audited.push(detail),
      },
    };
  }

  it('deletes the runs of that call once, answers how many, and records one audit event', async () => {
    const r = removal(3);
    assert.deepEqual(await executeRemoveFromTesting(r.deps, 'call-1'), { deleted: 3 });
    assert.deepEqual(r.deletedFor, ['call-1']);
    assert.deepEqual(r.audited, [{ callId: 'call-1', deletedRuns: 3 }]);
  });

  it('answers 0 and records nothing for a call with no saved run', async () => {
    const r = removal(0);
    assert.deepEqual(await executeRemoveFromTesting(r.deps, 'call-2'), { deleted: 0 });
    assert.equal(r.audited.length, 0);
  });
});
