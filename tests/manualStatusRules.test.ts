import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import type { Request, Response } from 'express';
import {
  MANUAL_STATUS_TARGETS,
  dotStateOfClient,
  manualStatusChange,
  type ManualStatusTarget,
} from '../src/agents/declarationOfCapital/manualStatusRules.js';
import { setClientStatusByHandWith, type ApplyManualStatus } from '../src/api/manualStatusAdmin.js';
import type { DocumentStatus } from '../src/db/types.js';

// openspec `manual-conversation-status`: a full admin sets the status of one
// client by hand, and nothing is sent to anyone. The rule is pure; the file
// that applies it is read as text, to prove it holds no sender.

const AT = '2026-12-31T10:00:00.000Z';
type Source = 'in_progress' | 'window_ended' | 'refused' | 'done';

const client = (source: Source, deleted = false) => ({
  goal_status: source === 'done' ? ('complete' as const) : ('pending' as const),
  agent_fields: {
    tax_year: 2025,
    ...(source === 'window_ended' ? { overdue_stopped_at: AT, overdue_notified_at: AT } : {}),
    ...(source === 'refused' ? { declined_at: AT } : {}),
  } as Record<string, unknown>,
  deleted_at: deleted ? new Date(AT) : null,
});
const rows = (...statuses: DocumentStatus[]) => statuses.map((status) => ({ status }));
const SETTLED = rows('approved', 'not_required', 'stated', 'retired');
const OPEN = rows('approved', 'pending', 'unresolved');

/** The client after the write, as the UPDATE of `setStatusByHand` leaves it. */
function applied(source: Source, target: ManualStatusTarget, documents = SETTLED) {
  const before = client(source);
  const decision = manualStatusChange(before, documents, target);
  assert.equal(decision.kind, 'change', `${source} → ${target}`);
  if (decision.kind !== 'change') throw new Error('unreachable');
  const fields = { ...before.agent_fields };
  for (const key of decision.write.remove) delete fields[key];
  for (const key of decision.write.stamp) fields[key] = AT;
  return { decision, after: { goal_status: decision.write.goalStatus, agent_fields: fields } };
}

describe('a status set by hand: the three states', () => {
  const DOT = { complete: 'done', window_ended: 'window_ended', refused: 'refused' } as const;

  it('reaches each state from each state that is not complete, and the dot shows it', () => {
    for (const source of ['in_progress', 'window_ended', 'refused'] as const) {
      for (const target of MANUAL_STATUS_TARGETS) {
        if (DOT[target] === source) continue;
        const { decision, after } = applied(source, target);
        assert.equal(decision.from, source);
        assert.equal(decision.to, DOT[target]);
        assert.equal(dotStateOfClient(after), DOT[target], `${source} → ${target}`);
        // Every state carries the mark that keeps the handoff notice away.
        assert.equal(after.agent_fields['status_set_by_hand_at'], AT);
      }
    }
  });

  it('complete: the goal is complete, the pause flag is left alone, the stop markers go', () => {
    const { decision, after } = applied('refused', 'complete');
    assert.equal(decision.write.goalStatus, 'complete');
    assert.equal(decision.write.pause, false);
    assert.equal(after.agent_fields['declined_at'], undefined);
    assert.equal(after.agent_fields['overdue_stopped_at'], undefined);
  });

  it('window ended: paused, both overdue markers stamped, the goal stays pending', () => {
    const { decision, after } = applied('in_progress', 'window_ended', OPEN);
    assert.equal(decision.write.goalStatus, 'pending');
    assert.equal(decision.write.pause, true);
    assert.equal(after.agent_fields['overdue_stopped_at'], AT);
    // The key that stops the overdue scan from handling the same due date again.
    assert.equal(after.agent_fields['overdue_notified_at'], AT);
  });

  it('refused: paused and marked declined, the goal stays pending', () => {
    const { decision, after } = applied('in_progress', 'refused', OPEN);
    assert.equal(decision.write.goalStatus, 'pending');
    assert.equal(decision.write.pause, true);
    assert.equal(after.agent_fields['declined_at'], AT);
  });

  it('from refused to window ended: no longer marked as refused', () => {
    const { after } = applied('refused', 'window_ended', OPEN);
    assert.equal(after.agent_fields['declined_at'], undefined);
    assert.equal(dotStateOfClient(after), 'window_ended');
  });

  it('keeps the other fields of the client', () => {
    assert.equal(applied('in_progress', 'refused').after.agent_fields['tax_year'], 2025);
  });
});

describe('a status set by hand: complete is accepted only for a settled list', () => {
  it('two rows still open: refused, with the number of rows', () => {
    assert.deepEqual(manualStatusChange(client('in_progress'), OPEN, 'complete'), { kind: 'refused', code: 'list_not_settled', unsettledRows: 2 });
  });

  it('a client with no rows: refused', () => {
    assert.deepEqual(manualStatusChange(client('in_progress'), [], 'complete'), { kind: 'refused', code: 'list_not_settled', unsettledRows: 0 });
  });

  it('window ended and refused do not look at the list', () => {
    assert.equal(manualStatusChange(client('in_progress'), OPEN, 'window_ended').kind, 'change');
    assert.equal(manualStatusChange(client('in_progress'), [], 'refused').kind, 'change');
  });
});

describe('a status set by hand: the requests that are refused', () => {
  it('a complete client is not changed by hand', () => {
    assert.deepEqual(manualStatusChange(client('done'), SETTLED, 'window_ended'), { kind: 'refused', code: 'already_complete' });
    assert.deepEqual(manualStatusChange(client('done'), SETTLED, 'refused'), { kind: 'refused', code: 'already_complete' });
  });

  it('a deleted client is not found, whatever its state', () => {
    for (const target of MANUAL_STATUS_TARGETS) {
      assert.deepEqual(manualStatusChange(client('in_progress', true), SETTLED, target), { kind: 'refused', code: 'client_not_found' });
    }
  });

  it('the state the client already has changes nothing', () => {
    assert.deepEqual(manualStatusChange(client('window_ended'), OPEN, 'window_ended'), { kind: 'unchanged', from: 'window_ended', to: 'window_ended' });
    assert.deepEqual(manualStatusChange(client('refused'), OPEN, 'refused'), { kind: 'unchanged', from: 'refused', to: 'refused' });
    assert.deepEqual(manualStatusChange(client('done'), SETTLED, 'complete'), { kind: 'unchanged', from: 'done', to: 'done' });
  });
});

describe('a status set by hand: the files that apply it hold no sender', () => {
  const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
  const importsOf = (source: string): string[] => [...source.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]!);
  // A WhatsApp send, an email to the accountant, the monday board, a new plan.
  // (mondayDocumentsStatus.js is allowed: it holds the dot rule and the label texts, and writes nothing.)
  const SENDERS = /twilio|sendAndRecord|notifyAccountant|mondayStatusSync|mondayData|\/monday\/|resend|email|closingMessage|setFutureMessage|resumeFutureMessage|plan\.js|handoffNotice|clientDecline/i;

  for (const file of ['../src/agents/declarationOfCapital/manualStatus.ts', '../src/agents/declarationOfCapital/manualStatusRules.ts', '../src/api/manualStatusAdmin.ts']) {
    it(`${file.split('/').pop()} imports nothing that sends`, () => {
      const imports = importsOf(read(file));
      assert.ok(imports.length > 0, 'the pattern still finds the imports');
      assert.deepEqual(imports.filter((path) => SENDERS.test(path)), []);
    });
  }

  it('manualStatus.ts calls no sender by name', () => {
    const source = read('../src/agents/declarationOfCapital/manualStatus.ts').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.equal(/sendWhatsApp|sendClosingMessage|sendGoalCompleteEmail|sendToAccountant|syncMondayDocumentsStatus|setFutureMessage|requestReplan/.test(source), false);
  });
});

describe('POST /api/admin/clients/:clientId/status', () => {
  const CLIENT = '883423f3-9d14-4721-adaf-d78d904492d8';

  async function call(body: unknown, clientId: string, apply: ApplyManualStatus) {
    const answer: { status: number; body: unknown } = { status: 200, body: null };
    const res = {
      status(code: number) {
        answer.status = code;
        return res;
      },
      json(value: unknown) {
        answer.body = value;
        return res;
      },
    };
    await setClientStatusByHandWith(apply)({ body, params: { clientId }, realUserId: 'admin-1' } as unknown as Request, res as unknown as Response, () => {});
    return answer;
  }
  const never: ApplyManualStatus = async () => {
    throw new Error('the change must not be applied');
  };

  it('is behind the guard of a full admin, and behind no permission', () => {
    const router = readFileSync(new URL('../src/api/router.ts', import.meta.url), 'utf8');
    assert.ok(router.includes("apiRouter.post('/admin/clients/:clientId/status', wrap(requireFullAdmin), wrap(setClientStatusByHandWith(applyManualStatus)));"));
  });

  it('refuses a state that is not one of the three, a missing state and an extra field', async () => {
    for (const body of [{ status: 'in_progress' }, { status: 'done' }, {}, null, { status: 'complete', notify: true }]) {
      const answer = await call(body, CLIENT, never);
      assert.equal(answer.status, 400);
      assert.equal((answer.body as { code: string }).code, 'invalid_status');
    }
  });

  it('answers "not found" for an id that is not an id', async () => {
    const answer = await call({ status: 'complete' }, 'not-an-id', never);
    assert.equal(answer.status, 404);
    assert.equal((answer.body as { code: string }).code, 'client_not_found');
  });

  it('passes the client, the state and the admin on, and answers with the two dot states', async () => {
    const seen: unknown[] = [];
    const answer = await call({ status: 'window_ended' }, CLIENT, async (...args) => {
      seen.push(args);
      return { ok: true, changed: true, from: 'in_progress', to: 'window_ended' };
    });
    assert.deepEqual(seen, [[CLIENT, 'window_ended', 'admin-1']]);
    assert.deepEqual(answer, { status: 200, body: { changed: true, from: 'in_progress', to: 'window_ended' } });
  });

  it('gives each refusal its own code, and the number of open rows', async () => {
    const refusals = [
      [{ ok: false, code: 'client_not_found' }, 404, { code: 'client_not_found' }],
      [{ ok: false, code: 'already_complete' }, 409, { code: 'already_complete' }],
      [{ ok: false, code: 'list_not_settled', unsettledRows: 2 }, 409, { code: 'list_not_settled', unsettledRows: 2 }],
    ] as const;
    for (const [outcome, status, body] of refusals) {
      assert.deepEqual(await call({ status: 'complete' }, CLIENT, async () => outcome), { status, body });
    }
  });
});
