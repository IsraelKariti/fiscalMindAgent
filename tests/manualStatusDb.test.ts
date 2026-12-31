/**
 * A status set by hand against a real database and queue (openspec
 * `manual-conversation-status`): what the change stores, the one audit row,
 * and — the point of the feature — that nothing is sent, at the change and by
 * every job that picks clients for an automatic message afterwards. Runs only
 * through `npm run test:db` (or with DB_TESTS=1). It queues no job and sends
 * nothing.
 *
 * A NEW JOB THAT WRITES TO STOPPED CLIENTS ON ITS OWN gets a line in
 * "no automatic selection returns the client" below.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';
const CAPITAL = ['declaration_of_capital'];
const DAY_MS = 86_400_000;

describe('status set by hand (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let clients: typeof import('../src/db/queries/clients.js');
  let clientDocuments: typeof import('../src/db/queries/clientDocuments.js');
  let messages: typeof import('../src/db/queries/messages.js');
  let scheduledJobs: typeof import('../src/db/queries/scheduledJobs.js');
  let teamQuestions: typeof import('../src/db/queries/teamQuestions.js');
  let applyManualStatus: typeof import('../src/agents/declarationOfCapital/manualStatus.js')['applyManualStatus'];
  let userId = '';
  let instanceId = '';
  const stamp = Date.now();
  let made = 0;

  /** A live, unpaused, pending client that every automatic selection would pick: a delivered message, a passed due date, a fresh drafting stamp, an open question. */
  const busyClient = async (name: string, statuses: ('approved' | 'not_required' | 'pending')[]): Promise<string> => {
    made += 1;
    const row = await clients.insert({
      userId,
      agentInstanceId: instanceId,
      name,
      emailAddress: `by-hand-${made}-${stamp}@test.invalid`,
      phone: `+9725${String(stamp + made).slice(-8)}`,
      agentFields: { tax_year: 2025, due_date: '2026-01-01' },
    });
    for (const status of statuses) await clientDocuments.insert({ clientId: row.id, name: `מסמך ${status}`, status });
    const sent = await messages.insertDraft(row.id, { channel: 'whatsapp', subject: '', body: 'שלום' });
    await messages.markSent(sent.id, { providerMessageId: `test-${sent.id}`, sentAt: new Date(Date.now() - 3_600_000) });
    await teamQuestions.insert({ clientId: row.id, agentInstanceId: instanceId, question: 'שאלה', reason: 'בדיקה', evidenceMessageId: null, toEmail: `staff-${stamp}@test.invalid`, toName: 'צוות', toMatch: 'accountant' });
    return row.id;
  };
  const selectedBy = async (id: string): Promise<string[]> => {
    const hits: string[] = [];
    const since = new Date(Date.now() - 7 * DAY_MS).toISOString();
    if ((await clients.listHandoffNoticeDue(CAPITAL, since)).some((c) => c.id === id)) hits.push('handoff notice');
    if ((await clients.listOverdueForAgentTypes('2026-12-31', CAPITAL)).some((c) => c.id === id)) hits.push('overdue scan');
    if ((await clients.listDraftingWithoutSchedule(3600)).includes(id)) hits.push('lost drafting');
    if ((await clients.listDeliveredWithoutPlan(3600)).some((c) => c.id === id)) hits.push('lost after-send plan');
    if ((await teamQuestions.listOpenForReminder()).some((q) => q.client_id === id)) hits.push('team question reminder');
    return hits;
  };
  const messageCount = async (id: string): Promise<number> =>
    (await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM messages WHERE client_id = $1', [id])).rows[0]!.n;
  /** The audit rows of the change; the insert is not awaited by the code, so wait for the wanted number. */
  const auditRows = async (id: string, wanted: number) => {
    const read = async () =>
      (await pool.query<{ actor_type: string; actor_user_id: string | null; detail: Record<string, unknown> }>(
        `SELECT actor_type, actor_user_id, detail FROM audit_events WHERE client_id = $1 AND action = 'client.status_set_by_hand' ORDER BY occurred_at`,
        [id],
      )).rows;
    for (let i = 0; i < 40 && (await read()).length < wanted; i += 1) await new Promise((r) => setTimeout(r, 50));
    return read();
  };

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    clients = await import('../src/db/queries/clients.js');
    clientDocuments = await import('../src/db/queries/clientDocuments.js');
    messages = await import('../src/db/queries/messages.js');
    scheduledJobs = await import('../src/db/queries/scheduledJobs.js');
    teamQuestions = await import('../src/db/queries/teamQuestions.js');
    ({ applyManualStatus } = await import('../src/agents/declarationOfCapital/manualStatus.js'));
    const agentInstances = await import('../src/db/queries/agentInstances.js');
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'status by hand test') RETURNING id`, [`by-hand-owner-${stamp}@test.invalid`]);
    userId = rows[0]!.id;
    instanceId = (await agentInstances.enableInstance(userId, 'declaration_of_capital')).id;
  });

  after(async () => {
    if (userId) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    const { sendMessageQueue } = await import('../src/queue/sendMessageQueue.js');
    const { redisConnection } = await import('../src/queue/connection.js');
    await sendMessageQueue.close();
    redisConnection.disconnect();
    await pool.end();
    // The event publisher keeps its own Redis connection.
    setImmediate(() => process.exit());
  });

  test('the test client is one every automatic selection would pick', async () => {
    const id = await busyClient('לקוח פעיל', ['pending']);
    assert.deepEqual(await selectedBy(id), ['overdue scan', 'lost after-send plan', 'team question reminder']);
    // A drafting stamp moves the client from the one recovery to the other.
    await pool.query('UPDATE clients SET drafting_since = now() WHERE id = $1', [id]);
    assert.deepEqual(await selectedBy(id), ['overdue scan', 'lost drafting', 'team question reminder']);
    // And a real stop of the overdue scan is one the handoff notice picks.
    await clients.markOverdueStopped(id);
    assert.deepEqual(await selectedBy(id), ['handoff notice']);
  });

  for (const target of ['complete', 'window_ended', 'refused'] as const) {
    test(`${target}: the stored state, one audit row, no message, and no automatic selection returns the client`, async () => {
      const id = await busyClient(`לקוח ${target}`, target === 'complete' ? ['approved', 'not_required'] : ['approved', 'pending']);
      await pool.query(`UPDATE clients SET drafting_since = now(), next_reminder_at = now() + interval '7 days', next_reminder_reason = 'בדיקה' WHERE id = $1`, [id]);
      const before = await messageCount(id);

      const outcome = await applyManualStatus(id, target, userId);
      const to = target === 'complete' ? 'done' : target;
      assert.deepEqual(outcome, { ok: true, changed: true, from: 'in_progress', to });

      const row = (await clients.getById(id))!;
      const mark = row.agent_fields['status_set_by_hand_at'];
      assert.equal(typeof mark, 'string');
      assert.equal(row.goal_status, target === 'complete' ? 'complete' : 'pending');
      assert.equal(row.paused, target !== 'complete');
      assert.equal(row.agent_fields['overdue_stopped_at'], target === 'window_ended' ? mark : undefined);
      assert.equal(row.agent_fields['overdue_notified_at'], target === 'window_ended' ? mark : undefined);
      assert.equal(row.agent_fields['declined_at'], target === 'refused' ? mark : undefined);
      assert.equal(row.agent_fields['due_date'], '2026-01-01');
      assert.equal(row.next_reminder_at, null);
      assert.equal(row.next_reminder_reason, null);
      assert.equal(row.drafting_since, null);

      assert.equal(await messageCount(id), before, 'no message row was added');
      assert.deepEqual(await selectedBy(id), []);

      const audit = await auditRows(id, 1);
      assert.equal(audit.length, 1);
      assert.equal(audit[0]!.actor_type, 'admin');
      assert.equal(audit[0]!.actor_user_id, userId);
      assert.equal(audit[0]!.detail['from'], 'in_progress');
      assert.equal(audit[0]!.detail['to'], to);

      // The same request again changes nothing and writes no second row.
      assert.deepEqual(await applyManualStatus(id, target, userId), { ok: true, changed: false, from: to, to });
      await new Promise((r) => setTimeout(r, 300));
      assert.equal((await auditRows(id, 1)).length, 1);
    });
  }

  test('complete is refused while a row is open, and nothing is written', async () => {
    const id = await busyClient('רשימה פתוחה', ['approved', 'pending', 'pending']);
    assert.deepEqual(await applyManualStatus(id, 'complete', userId), { ok: false, code: 'list_not_settled', unsettledRows: 2 });
    const row = (await clients.getById(id))!;
    assert.equal(row.goal_status, 'pending');
    assert.equal(row.paused, false);
    assert.equal(row.agent_fields['status_set_by_hand_at'], undefined);
  });

  test('a complete client, a deleted client and an unknown client are refused', async () => {
    const done = await busyClient('הושלם', ['approved']);
    await applyManualStatus(done, 'complete', userId);
    assert.deepEqual(await applyManualStatus(done, 'window_ended', userId), { ok: false, code: 'already_complete' });
    assert.equal((await clients.getById(done))!.goal_status, 'complete');

    const deleted = await busyClient('נמחק', ['pending']);
    assert.equal(await clients.markDeleted(deleted, instanceId, userId), true);
    assert.deepEqual(await applyManualStatus(deleted, 'refused', userId), { ok: false, code: 'client_not_found' });
    assert.equal((await clients.getAnyById(deleted))!.agent_fields['declined_at'], undefined);

    assert.deepEqual(await applyManualStatus('00000000-0000-4000-8000-000000000000', 'refused', userId), { ok: false, code: 'client_not_found' });
  });

  test('a message that waits to be sent is removed', async () => {
    const id = await busyClient('הודעה מתוזמנת', ['pending']);
    const draft = await messages.insertDraft(id, { channel: 'whatsapp', subject: '', body: 'תזכורת' });
    // The mirror row of a scheduled send; no job is queued, so nothing can leave.
    await scheduledJobs.upsertForClient(id, `send_email:${id}:${draft.id}`, new Date(Date.now() + DAY_MS));
    await applyManualStatus(id, 'window_ended', userId);
    assert.equal(await scheduledJobs.getForClient(id), null);
    const { rows } = await pool.query<{ status: string; discarded_at: Date | null }>('SELECT status, discarded_at FROM messages WHERE id = $1', [draft.id]);
    assert.equal(rows[0]!.status, 'draft');
    assert.ok(rows[0]!.discarded_at, 'the draft is marked as one that will never be sent');
  });

  test('a resume, and a new due date, remove the mark: the client is the agent\'s again', async () => {
    const resumed = await busyClient('חודש', ['pending']);
    await applyManualStatus(resumed, 'window_ended', userId);
    await clients.clearHandedOff(resumed);
    let row = (await clients.getById(resumed))!;
    assert.equal(row.agent_fields['status_set_by_hand_at'], undefined);
    assert.equal(row.agent_fields['overdue_stopped_at'], undefined);

    const redated = await busyClient('מועד חדש', ['pending']);
    await applyManualStatus(redated, 'window_ended', userId);
    await clients.setDueDate(redated, instanceId, '2027-06-30');
    row = (await clients.getById(redated))!;
    assert.equal(row.agent_fields['status_set_by_hand_at'], undefined);
    // A real stop after the new date is told to the client, as for any client.
    await clients.setPaused(redated, false);
    await clients.setDueDate(redated, instanceId, '2026-01-01');
    await clients.markOverdueStopped(redated);
    assert.deepEqual(await selectedBy(redated), ['handoff notice']);
  });
});
