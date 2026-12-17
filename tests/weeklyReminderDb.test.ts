/**
 * The fixed messages of the annual report agent against a real database and
 * queue (openspec `weekly-reminder`): the failed state with its reason, the
 * weekly reminder after a delivery, the future reminder the agent created, the
 * stop while an office question is open, the held intro, and the reminder that leaves no trace. Runs
 * only through `npm run test:db` (or with DB_TESTS=1). Every job it queues is
 * days away and is removed at the end, so nothing is sent.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';
const DAY_MS = 86_400_000;

describe('weekly reminder (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let clients: typeof import('../src/db/queries/clients.js');
  let messages: typeof import('../src/db/queries/messages.js');
  let scheduledJobs: typeof import('../src/db/queries/scheduledJobs.js');
  let teamQuestions: typeof import('../src/db/queries/teamQuestions.js');
  let waTemplates: typeof import('../src/db/queries/waTemplates.js');
  let draftOutcomes: typeof import('../src/db/queries/draftOutcomes.js');
  let guard: typeof import('../src/agents/shared/sendAtGuard.js');
  let setFutureMessage: typeof import('../src/orchestration/setFutureMessage.js')['setFutureMessage'];
  let removeFutureMessage: typeof import('../src/orchestration/removeFutureMessage.js')['removeFutureMessage'];
  let timeZone = '';
  let userId = '';
  let instanceId = '';
  let clientId = '';
  const templateIds: string[] = [];
  const clientIds: string[] = [];
  const stamp = Date.now();
  const deliveredAt = new Date(stamp - 2 * 3_600_000);

  const newClient = async (name: string, paused: boolean): Promise<string> => {
    const row = await clients.insert({
      userId,
      agentInstanceId: instanceId,
      name,
      emailAddress: `reminder-${clientIds.length}-${stamp}@test.invalid`,
      phone: `+9725${String(stamp + clientIds.length).slice(-8)}`,
      agentFields: { tax_year: 2025 },
      paused,
      isTest: true,
    });
    clientIds.push(row.id);
    return row.id;
  };
  const deliver = async (id: string, at: Date): Promise<void> => {
    const draft = await messages.insertDraft(id, { channel: 'whatsapp', subject: '', body: 'שלום' });
    await messages.markSent(draft.id, { providerMessageId: `test-${draft.id}`, sentAt: at });
  };
  const reminders = async (id: string) => (await messages.listFullThreadForClient(id)).filter((m) => m.plan_trigger === 'weekly_reminder');
  const plannedAt = async (id: string): Promise<number> => new Date((await scheduledJobs.getForClient(id))!.scheduled_for).getTime();
  const near = (actual: number, expected: Date): void => assert.ok(Math.abs(actual - expected.getTime()) < 60_000, `${new Date(actual).toISOString()} is not ${expected.toISOString()}`);
  const defaultTime = (from: Date): Date => guard.nextBusinessMoment(guard.addLocalDays(from, 7, timeZone), timeZone);

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    clients = await import('../src/db/queries/clients.js');
    messages = await import('../src/db/queries/messages.js');
    scheduledJobs = await import('../src/db/queries/scheduledJobs.js');
    teamQuestions = await import('../src/db/queries/teamQuestions.js');
    waTemplates = await import('../src/db/queries/waTemplates.js');
    draftOutcomes = await import('../src/db/queries/draftOutcomes.js');
    guard = await import('../src/agents/shared/sendAtGuard.js');
    ({ setFutureMessage } = await import('../src/orchestration/setFutureMessage.js'));
    ({ removeFutureMessage } = await import('../src/orchestration/removeFutureMessage.js'));
    timeZone = (await import('../src/config/env.js')).env.ACCOUNTANT_TIMEZONE;
    const agentInstances = await import('../src/db/queries/agentInstances.js');
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'reminder test') RETURNING id`, [`reminder-owner-${stamp}@test.invalid`]);
    userId = rows[0]!.id;
    instanceId = (await agentInstances.enableInstance(userId, 'annual_report_assistant')).id;
    clientId = await newClient('ישראל ישראלי', false);
    await deliver(clientId, deliveredAt);
  });

  after(async () => {
    for (const id of clientIds) await removeFutureMessage(id, 'client_deleted').catch(() => {});
    for (const id of templateIds) await waTemplates.remove(id);
    if (userId) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    const { sendMessageQueue } = await import('../src/queue/sendMessageQueue.js');
    const { redisConnection } = await import('../src/queue/connection.js');
    await sendMessageQueue.close();
    redisConnection.disconnect();
    await pool.end();
    // The event publisher keeps its own Redis connection.
    setImmediate(() => process.exit());
  });

  test('a message that cannot go out leaves the failed state with its reason, and no draft', async () => {
    await assert.rejects(setFutureMessage(clientId, 'agent_message_sent'));
    let row = (await clients.getById(clientId))!;
    assert.ok(row.draft_failed_at);
    assert.match(row.draft_failed_reason ?? '', /מספר WhatsApp/);
    const waSenders = await import('../src/db/queries/waSenders.js');
    await waSenders.upsertForInstance(instanceId, `+1555${String(stamp).slice(-7)}`);
    const own = (await waTemplates.listForAgentType('annual_report_assistant')).filter((t) => t.agent_type === 'annual_report_assistant');
    if (!own.some((t) => t.purpose === 'reopen')) {
      await assert.rejects(setFutureMessage(clientId, 'agent_message_sent'));
      row = (await clients.getById(clientId))!;
      assert.match(row.draft_failed_reason ?? '', /annual_report_update/);
      templateIds.push((await waTemplates.insert({ contentSid: `HXtest-update-${stamp}`, name: 'annual_report_update', body: 'שלום {{1}}, המשרד של {{2}}', variableCount: 2, agentType: 'annual_report_assistant', purpose: 'reopen' })).id);
    }
    if (!own.some((t) => t.purpose === 'intro')) {
      templateIds.push((await waTemplates.insert({ contentSid: `HXtest-intro-${stamp}`, name: 'annual_report_intro', body: 'שלום {{1}}, {{2}}, {{3}}, {{4}}', variableCount: 4, agentType: 'annual_report_assistant', purpose: 'intro' })).id);
    }
    assert.equal(await scheduledJobs.getForClient(clientId), null);
  });

  test('after a delivery the reminder is scheduled a week later, with no model call', async () => {
    await setFutureMessage(clientId, 'agent_message_sent');
    const [reminder, ...more] = await reminders(clientId);
    assert.equal(more.length, 0);
    assert.equal(reminder!.status, 'draft');
    assert.ok(reminder!.body.includes('ישראל'));
    near(await plannedAt(clientId), defaultTime(deliveredAt));
    const row = (await clients.getById(clientId))!;
    assert.equal(row.draft_failed_at, null);
    assert.equal(row.draft_failed_reason, null);
    const { rows } = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM llm_calls WHERE client_id = $1', [clientId]);
    assert.equal(rows[0]!.n, 0);
  });

  test('a question of the questionnaire is followed by the reminder a week later, as every message', async () => {
    const asked = await newClient('נועה לוי', false);
    const draft = await messages.insertDraft(asked, { channel: 'whatsapp', subject: '', body: 'עבדת כשכיר?', planTrigger: 'questionnaire', questionKey: 'employee_or_pension' });
    await messages.markSent(draft.id, { providerMessageId: `test-${draft.id}`, sentAt: deliveredAt });
    await setFutureMessage(asked, 'agent_message_sent');
    assert.equal((await reminders(asked)).length, 1);
    near(await plannedAt(asked), defaultTime(deliveredAt));
    await removeFutureMessage(asked, 'client_message');
  });

  test('a client message removes the reminder without a trace, and the analytics never count one', async () => {
    const before = await draftOutcomes.listForInstance(instanceId, new Date(stamp - DAY_MS), new Date(Date.now() + DAY_MS));
    assert.ok(before.every((d) => d.plan_trigger !== 'weekly_reminder'));
    await removeFutureMessage(clientId, 'client_message');
    assert.deepEqual(await reminders(clientId), []);
    assert.equal(await scheduledJobs.getForClient(clientId), null);
  });

  test('a future reminder stays through a client message, is replaced by a new one, and after it the week is back', async () => {
    const setAt = new Date(stamp + 14 * DAY_MS);
    await clients.setNextReminder(clientId, { at: setAt, reason: 'הלקוח ביקש תזכורת בעוד שבועיים' });
    await setFutureMessage(clientId, 'agent_message_sent');
    near(await plannedAt(clientId), setAt);
    await removeFutureMessage(clientId, 'client_message');
    const row = (await clients.getById(clientId))!;
    assert.equal(row.next_reminder_at?.getTime(), setAt.getTime());
    assert.equal(row.next_reminder_reason, 'הלקוח ביקש תזכורת בעוד שבועיים');
    // The client wrote "thanks", the agent answered: the same reminder again.
    await setFutureMessage(clientId, 'agent_message_sent');
    near(await plannedAt(clientId), setAt);
    await removeFutureMessage(clientId, 'client_message');
    const later = new Date(stamp + 20 * DAY_MS);
    await clients.setNextReminder(clientId, { at: later, reason: 'הלקוח ביקש מועד אחר' });
    await setFutureMessage(clientId, 'agent_message_sent');
    near(await plannedAt(clientId), later);
    assert.equal((await reminders(clientId)).length, 1);
    await removeFutureMessage(clientId, 'client_message');
    await clients.setNextReminder(clientId, null);
    await setFutureMessage(clientId, 'agent_message_sent');
    near(await plannedAt(clientId), defaultTime(deliveredAt));
    await removeFutureMessage(clientId, 'client_message');
  });

  test('a future reminder whose time passed before the answer left is used up', async () => {
    await clients.setNextReminder(clientId, { at: new Date(deliveredAt.getTime() - 3_600_000), reason: 'עבר' });
    await setFutureMessage(clientId, 'agent_message_sent');
    near(await plannedAt(clientId), defaultTime(deliveredAt));
    assert.equal((await clients.getById(clientId))!.next_reminder_at, null);
    await removeFutureMessage(clientId, 'client_message');
  });

  test('a decline clears the future reminder', async () => {
    const declined = await newClient('רון כהן', false);
    await clients.setNextReminder(declined, { at: new Date(stamp + 14 * DAY_MS), reason: 'הלקוח ביקש' });
    const row = (await clients.markDeclined(declined))!;
    assert.deepEqual([row.next_reminder_at, row.next_reminder_reason], [null, null]);
  });

  test('a manual retry keeps the time of the reminder', async () => {
    await setFutureMessage(clientId, 'admin_redraft', { retryAnswer: false, writeNow: false });
    near(await plannedAt(clientId), defaultTime(deliveredAt));
    await removeFutureMessage(clientId, 'admin_redraft');
  });

  test('no weekly reminder while the agent stopped them; a future one still goes out; the stop ends with the question', async () => {
    const reason = 'ממתין לתשובת המשרד על הגג הסולארי';
    assert.equal(await teamQuestions.setWeeklyStopped(clientId, reason), false);
    const question = await teamQuestions.insert({ clientId, agentInstanceId: instanceId, question: 'ש', reason: '', evidenceMessageId: null, toEmail: 'team@test.invalid', toName: 'צוות', toMatch: 'accountant' });
    assert.equal(question.weekly_stopped_reason, null);
    assert.equal(await teamQuestions.setWeeklyStopped(clientId, reason), true);
    await setFutureMessage(clientId, 'agent_message_sent');
    assert.equal(await scheduledJobs.getForClient(clientId), null);
    const row = (await clients.getById(clientId))!;
    assert.ok(row.waiting_since);
    assert.equal(row.waiting_reason, reason);
    // A future reminder the agent created is not stopped.
    const setAt = new Date(stamp + 14 * DAY_MS);
    await clients.setNextReminder(clientId, { at: setAt, reason: 'הלקוח ביקש' });
    await setFutureMessage(clientId, 'resume');
    near(await plannedAt(clientId), setAt);
    await removeFutureMessage(clientId, 'client_message');
    await clients.setNextReminder(clientId, null);
    // The next planner run clears the stop (plan.ts): the week is back.
    await teamQuestions.setWeeklyStopped(clientId, null);
    await setFutureMessage(clientId, 'resume');
    near(await plannedAt(clientId), defaultTime(deliveredAt));
    assert.equal((await clients.getById(clientId))!.waiting_since, null);
    await removeFutureMessage(clientId, 'client_message');
    // Closing the question ends the stop with no cleanup.
    await teamQuestions.setWeeklyStopped(clientId, reason);
    await pool.query(`UPDATE team_questions SET closed_at = $2, closed_how = 'handled_outside' WHERE id = $1`, [question.id, new Date(deliveredAt.getTime() - 60_000)]);
    await setFutureMessage(clientId, 'agent_message_sent');
    near(await plannedAt(clientId), defaultTime(deliveredAt));
    await removeFutureMessage(clientId, 'client_message');
  });

  test('the first message is the filled intro, held while the new client is paused', async () => {
    const fresh = await newClient('דנה לוי', true);
    await setFutureMessage(fresh, 'kickoff');
    const [intro, ...more] = await messages.listFullThreadForClient(fresh);
    assert.equal(more.length, 0);
    assert.equal(intro!.status, 'draft');
    assert.deepEqual([intro!.plan_trigger, intro!.wa_content_variables?.[0], intro!.wa_content_variables?.[2]], ['kickoff', 'דנה', '2025']);
    const { sendMessageQueue } = await import('../src/queue/sendMessageQueue.js');
    const row = await scheduledJobs.getForClient(fresh);
    if (row) assert.equal((await sendMessageQueue.getJob(row.bullmq_job_id)) ?? null, null);
  });
});
