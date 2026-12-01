import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
  runTeamQuestionReminderScanWith as runScan,
  teamQuestionReminderBlock,
  type TeamQuestionReminderDeps,
} from '../src/agents/declarationOfCapital/teamQuestionReminder.js';
import type { ClientRow, TeamQuestionRow } from '../src/db/types.js';

// openspec `wait-for-team-answer`: on a business morning, one reminder email
// for every team question still open after two business days.

const TZ = 'Asia/Jerusalem';
const SUNDAY_9 = new Date('2026-11-29T07:00:00.000Z');
const SATURDAY_9 = new Date('2026-11-28T07:00:00.000Z');

const question = (over: Partial<TeamQuestionRow> = {}): TeamQuestionRow =>
  ({
    id: 'q1',
    client_id: 'c1',
    asked_at: new Date('2026-11-25T09:41:00.000Z'),
    to_email: 'elisheva@office.example',
    to_name: 'אלישבע',
    closed_at: null,
    reminded_at: null,
    reminder_count: 0,
    ...over,
  }) as TeamQuestionRow;

const client = (over: Partial<ClientRow> = {}): ClientRow => ({ id: 'c1', name: 'דני לוי', paused: false, goal_status: 'pending', ...over }) as ClientRow;

function harness(over: Partial<TeamQuestionReminderDeps> = {}, questions: TeamQuestionRow[] = [question()]) {
  const sent: { questionId: string; days: number }[] = [];
  const claims: (Date | null)[] = [];
  const releases: { id: string; remindedAt: Date | null; count: number }[] = [];
  const deps: TeamQuestionReminderDeps = {
    killSwitchOn: async () => false,
    listOpen: async () => questions,
    getClient: async () => client(),
    adminPaused: async () => false,
    claim: async (id, previous) => {
      claims.push(previous);
      return questions.find((q) => q.id === id) ?? null;
    },
    release: async (id, remindedAt, count) => {
      releases.push({ id, remindedAt, count });
    },
    send: async (_client, q, days) => {
      sent.push({ questionId: q.id, days });
    },
    ...over,
  };
  return { deps, sent, claims, releases };
}

describe('the team question reminder scan', () => {
  it('sends one reminder per due question, claiming it first', async () => {
    const h = harness({}, [question(), question({ id: 'q2', client_id: 'c2', asked_at: new Date('2026-11-26T09:00:00.000Z') })]);
    assert.deepEqual(await runScan(SUNDAY_9, TZ, h.deps), { due: 1, sent: 1 });
    assert.deepEqual(h.sent, [{ questionId: 'q1', days: 4 }]);
    assert.deepEqual(h.claims, [null]);
  });

  it('does nothing on a Saturday, or with the kill switch on', async () => {
    const saturday = harness();
    assert.deepEqual(await runScan(SATURDAY_9, TZ, saturday.deps), { due: 0, sent: 0 });
    const killed = harness({ killSwitchOn: async () => true });
    assert.deepEqual(await runScan(SUNDAY_9, TZ, killed.deps), { due: 0, sent: 0 });
    assert.equal(saturday.sent.length + killed.sent.length, 0);
  });

  it('skips a deleted, paused or completed client and an admin-paused one, without claiming', async () => {
    for (const over of [
      { getClient: async () => null },
      { getClient: async () => client({ paused: true }) },
      { getClient: async () => client({ goal_status: 'complete' }) },
      { adminPaused: async () => true },
    ] satisfies Partial<TeamQuestionReminderDeps>[]) {
      const h = harness(over);
      assert.deepEqual(await runScan(SUNDAY_9, TZ, h.deps), { due: 1, sent: 0 });
      assert.equal(h.sent.length, 0);
      assert.equal(h.claims.length, 0);
    }
  });

  it('a question another run already reminded (the claim fails) is not sent twice', async () => {
    const h = harness({ claim: async () => null });
    assert.deepEqual(await runScan(SUNDAY_9, TZ, h.deps), { due: 1, sent: 0 });
    assert.equal(h.sent.length, 0);
  });

  it('a failed send gives the claim back with the previous stamp and count', async () => {
    const previous = new Date('2026-11-25T07:00:00.000Z');
    const h = harness(
      {
        send: async () => {
          throw new Error('resend down');
        },
      },
      [question({ asked_at: new Date('2026-11-22T09:00:00.000Z'), reminded_at: previous, reminder_count: 1 })],
    );
    assert.deepEqual(await runScan(SUNDAY_9, TZ, h.deps), { due: 1, sent: 0 });
    assert.deepEqual(h.releases, [{ id: 'q1', remindedAt: previous, count: 1 }]);
  });
});

describe('teamQuestionReminderBlock', () => {
  it('names why a client gets no reminder', () => {
    assert.equal(teamQuestionReminderBlock(null), 'client deleted');
    assert.equal(teamQuestionReminderBlock({ paused: true, goal_status: 'pending' }), 'client paused');
    assert.equal(teamQuestionReminderBlock({ paused: false, goal_status: 'complete' }), 'goal not open');
    assert.equal(teamQuestionReminderBlock({ paused: false, goal_status: 'pending' }), null);
  });
});
