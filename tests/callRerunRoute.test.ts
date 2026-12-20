import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  executeJudgment,
  executeRerun,
  judgmentReasonOf,
  JUDGMENT_VERDICTS,
  MAX_JUDGMENT_REASON,
  type JudgedRun,
  type JudgmentAuditDetail,
  type JudgmentDeps,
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

// The judgment behind PUT /api/admin/llm-call-reruns/:runId/judgment (`executeJudgment`).

const savedRun: JudgedRun = { id: 'rerun-1', call_id: 'call-1', turn: 2, from_model: 'claude-sonnet-5-5', model: 'claude-haiku-5-5' };

function judgmentHarness(run: JudgedRun | null = savedRun) {
  const written: { runId: string; verdict: string; reason: string; judgedBy: string | null }[] = [];
  const audited: JudgmentAuditDetail[] = [];
  const deps: JudgmentDeps<JudgedRun & { judgment_verdict: string; judgment_reason: string }> = {
    setJudgment: async (runId, judgment) => {
      if (!run) return null;
      written.push({ runId, ...judgment });
      return { ...run, judgment_verdict: judgment.verdict, judgment_reason: judgment.reason };
    },
    audit: (detail) => void audited.push(detail),
  };
  return { deps, written, audited };
}

describe('executeJudgment', () => {
  it('writes the verdict and the reason on the run and returns the run with them', async () => {
    const h = judgmentHarness();
    const outcome = await executeJudgment(h.deps, { runId: 'rerun-1', verdict: 'different', reason: 'the new answer skips tie_file', adminUserId: 'admin-1' });
    assert.equal(outcome.status, 200);
    assert.deepEqual(h.written, [{ runId: 'rerun-1', verdict: 'different', reason: 'the new answer skips tie_file', judgedBy: 'admin-1' }]);
    assert.ok(outcome.status === 200 && outcome.run.judgment_verdict === 'different' && outcome.run.judgment_reason === 'the new answer skips tie_file');
  });

  it('records one audit event with the call, the run, the turn, both models and the verdict, and not the reason', async () => {
    const h = judgmentHarness();
    await executeJudgment(h.deps, { runId: 'rerun-1', verdict: 'equal', reason: 'same tool, same message meaning', adminUserId: 'admin-1' });
    assert.deepEqual(h.audited, [{ callId: 'call-1', rerunId: 'rerun-1', turn: 2, fromModel: 'claude-sonnet-5-5', model: 'claude-haiku-5-5', verdict: 'equal' }]);
  });

  it('a second judgment is one more write and one more event', async () => {
    const h = judgmentHarness();
    await executeJudgment(h.deps, { runId: 'rerun-1', verdict: 'equal', reason: 'first', adminUserId: 'admin-1' });
    await executeJudgment(h.deps, { runId: 'rerun-1', verdict: 'different', reason: 'second', adminUserId: 'admin-1' });
    assert.deepEqual(
      h.written.map((w) => w.verdict),
      ['equal', 'different'],
    );
    assert.equal(h.audited.length, 2);
  });

  it('404 for an unknown run: nothing written, nothing audited', async () => {
    const h = judgmentHarness(null);
    assert.deepEqual(await executeJudgment(h.deps, { runId: 'no-such-run', verdict: 'equal', reason: 'r', adminUserId: 'admin-1' }), { status: 404 });
    assert.equal(h.written.length, 0);
    assert.equal(h.audited.length, 0);
  });
});

describe('the body of a judgment', () => {
  it('has two verdicts only', () => {
    assert.deepEqual([...JUDGMENT_VERDICTS], ['equal', 'different']);
    assert.equal((JUDGMENT_VERDICTS as readonly string[]).includes('better'), false);
  });

  it('takes a reason of 1 to 2000 characters, trimmed', () => {
    assert.equal(judgmentReasonOf('  same answer  '), 'same answer');
    assert.equal(judgmentReasonOf('x'.repeat(MAX_JUDGMENT_REASON)), 'x'.repeat(MAX_JUDGMENT_REASON));
  });

  it('refuses a missing, an empty and a too long reason', () => {
    for (const bad of [undefined, null, 7, '', '   ', 'x'.repeat(MAX_JUDGMENT_REASON + 1)]) assert.equal(judgmentReasonOf(bad), null);
  });
});
