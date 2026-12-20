/**
 * The questionnaire's tap path against a real database and queue (openspec
 * `questionnaire-conversation`): an answer is stored and the next message is
 * scheduled with no model call, and the approval settles the list. Runs only
 * through `npm run test:db` (or with DB_TESTS=1). It uses its own Redis
 * database, so a running dev worker never sees its jobs, and the instance has
 * no WhatsApp number, so nothing can be sent.
 */
import 'dotenv/config';
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';
if (enabled) {
  const url = new URL(process.env['REDIS_URL']!);
  url.pathname = '/15';
  process.env['REDIS_URL'] = url.toString();
  // A business account with no forms: the forms registered in this database must not change the result.
  process.env['TWILIO_WABA_ID'] = '1';
  // Every send to a real address is dropped and logged (src/util/outboundGuard.ts).
  process.env['OUTBOUND_ALLOWLIST'] = 'nobody@test.invalid';
}

describe('questionnaire taps (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let clients: typeof import('../src/db/queries/clients.js');
  let clientAnswers: typeof import('../src/db/queries/clientAnswers.js');
  let clientDocuments: typeof import('../src/db/queries/clientDocuments.js');
  let messages: typeof import('../src/db/queries/messages.js');
  let inbound: typeof import('../src/agents/annualReport/questionnaireInbound.js');
  let replan: typeof import('../src/orchestration/requestReplan.js');
  let removeFutureMessage: typeof import('../src/orchestration/removeFutureMessage.js')['removeFutureMessage'];
  let profile: NonNullable<ReturnType<typeof import('../src/agents/shared/collectorProfile.js')['profileFor']>>;
  let instance: import('../src/db/types.js').AgentInstanceRow;
  let userId = '';
  let clientId = '';
  let count = 0;
  const stamp = Date.now();

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    clients = await import('../src/db/queries/clients.js');
    clientAnswers = await import('../src/db/queries/clientAnswers.js');
    clientDocuments = await import('../src/db/queries/clientDocuments.js');
    messages = await import('../src/db/queries/messages.js');
    inbound = await import('../src/agents/annualReport/questionnaireInbound.js');
    replan = await import('../src/orchestration/requestReplan.js');
    ({ removeFutureMessage } = await import('../src/orchestration/removeFutureMessage.js'));
    profile = (await import('../src/agents/shared/collectorProfile.js')).profileFor('annual_report_assistant')!;
    const agentInstances = await import('../src/db/queries/agentInstances.js');
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'questionnaire test') RETURNING id`, [`questionnaire-${stamp}@test.invalid`]);
    userId = rows[0]!.id;
    instance = await agentInstances.enableInstance(userId, 'annual_report_assistant');
  });

  beforeEach(async () => {
    count += 1;
    const row = await clients.insert({
      userId,
      agentInstanceId: instance.id,
      name: 'ישראל ישראלי',
      emailAddress: `questionnaire-${count}-${stamp}@test.invalid`,
      phone: `+9725${String(stamp + count).slice(-8)}`,
      agentFields: { tax_year: 2025 },
      paused: false,
      isTest: true,
    });
    clientId = row.id;
  });

  after(async () => {
    const { sendMessageQueue } = await import('../src/queue/sendMessageQueue.js');
    const { replanQueue } = await import('../src/queue/replanQueue.js');
    const { redisConnection } = await import('../src/queue/connection.js');
    if (userId) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    await sendMessageQueue.obliterate({ force: true });
    await replanQueue.obliterate({ force: true });
    await Promise.all([sendMessageQueue.close(), replanQueue.close()]);
    redisConnection.disconnect();
    await pool.end();
    setImmediate(() => process.exit());
  });

  const ANSWERED: Record<string, string[]> = {
    marital_status: ['single'], worked_as_employee: ['yes'], received_pension: ['no'], own_business: ['no'], ni_benefits: ['none'], private_life_insurance: ['no'], rent_income: ['no'],
    securities_investments: ['no'], income_abroad: ['no'], asset_sale: ['no'], tax_credits: ['none'], grants: ['none'], other_income: ['no'], note_to_advisor: ['no'],
  };
  const store = async (answers: Record<string, string[]>): Promise<void> => {
    for (const [questionKey, optionIds] of Object.entries(answers)) await clientAnswers.upsert({ clientId, questionKey, answer: optionIds.join(), optionIds, freeText: '', source: 'tap', quote: 'x', messageId: null });
  };
  let sid = 0;
  /** One inbound webhook as the agent sees it: the stored message and what Twilio said about it. True = handled by code. */
  const receive = async (body: string, over: { tapped?: string; form?: { token: string | null; formKey: string | null; optionIds: string[] }; isNewMessage?: boolean; mediaCount?: number } = {}): Promise<boolean> => {
    const row = (await messages.insertInboundIfNew(clientId, { channel: 'whatsapp', providerMessageId: `SMtest-${stamp}-${++sid}`, subject: '', body, sentAt: new Date() }))!;
    const client = (await clients.getById(clientId))!;
    return inbound.handleQuestionnaireInbound(
      { instance, client, accountant: null },
      { channel: 'whatsapp', messageRowId: row.id, isNewMessage: over.isNewMessage ?? true, newFileCount: 0, mediaCount: over.mediaCount ?? 0, buttonPayload: over.tapped ?? null, formReply: over.form ?? null },
      profile,
    );
  };
  const lastReceived = async () => (await messages.listFullThreadForClient(clientId)).filter((m) => m.direction === 'inbound').at(-1)!;
  const answers = async (): Promise<Record<string, string[]>> => Object.fromEntries((await clientAnswers.listForClient(clientId)).map((r) => [r.question_key, r.option_ids]));
  const drafts = async () => (await messages.listFullThreadForClient(clientId)).filter((m) => m.direction === 'outbound' && m.status === 'draft' && !m.discarded_at);
  const due = async (): Promise<string | null> => {
    const open = await drafts();
    assert.ok(open.length <= 1, `${open.length} messages wait`);
    return open[0]?.question_key ?? null;
  };
  /** The waiting message reaches the client. */
  const deliver = async (): Promise<void> => {
    const [draft] = await drafts();
    await messages.markSent(draft!.id, { providerMessageId: `SMout-${draft!.id}`, sentAt: new Date() });
  };
  const modelCalls = async (): Promise<number> => (await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM llm_calls WHERE client_id = $1', [clientId])).rows[0]!.n;

  test('"start" sends the first question with its four answers; each tap stores and sends the next, with no model call', async () => {
    assert.equal(await receive('בוא נתחיל', { tapped: 'start' }), true);
    const [first] = await drafts();
    assert.deepEqual([first!.question_key, first!.plan_trigger, first!.review_status, first!.offered_options?.length], ['marital_status', 'questionnaire', 'approved', 4]);
    assert.ok(first!.wa_content_sid);
    await deliver();
    assert.equal(await receive('רווק/ה', { tapped: 'q:marital_status:single' }), true);
    assert.equal(await due(), 'worked_as_employee');
    assert.deepEqual(await answers(), { marital_status: ['single'] });
    const [stored] = await clientAnswers.listForClient(clientId);
    assert.deepEqual([stored!.source, stored!.answer], ['tap', 'רווק/ה']);
    assert.equal(await modelCalls(), 0);
    assert.equal(await replan.queuedReplanUntil(clientId), null);
  });

  test('a typed answer that equals an offered one is a tap; other words go to the planner', async () => {
    await store({ marital_status: ['single'], received_pension: ['no'] });
    await receive('בוא נתחיל', { tapped: 'start' });
    await deliver();
    assert.equal(await receive('כן.'), true);
    assert.deepEqual((await answers())['worked_as_employee'], ['yes']);
    await deliver();
    assert.equal(await receive('לא היה לי עסק, אבל עזרתי לאח שלי'), false);
    assert.equal((await answers())['own_business'], undefined);
  });

  test('a tap on an older question replaces its answer, and what became due is asked', async () => {
    await store({ ...ANSWERED });
    await pool.query(`DELETE FROM client_answers WHERE client_id = $1 AND question_key = 'income_abroad'`, [clientId]);
    assert.equal(await receive('כן', { tapped: 'q:rent_income:yes' }), true);
    assert.deepEqual((await answers())['rent_income'], ['yes']);
    assert.equal(await due(), 'rented_apartments');
  });

  test('a second delivery of the same tap, a message with a file and a paused client send nothing', async () => {
    assert.equal(await receive('כן', { tapped: 'q:rent_income:yes', isNewMessage: false }), false);
    assert.equal(await receive('כן', { tapped: 'q:rent_income:yes', mediaCount: 1 }), false);
    assert.deepEqual(await answers(), {});
    await pool.query('UPDATE clients SET paused = true WHERE id = $1', [clientId]);
    assert.equal(await receive('כן', { tapped: 'q:rent_income:yes' }), true);
    assert.deepEqual(await answers(), { rent_income: ['yes'] });
    assert.deepEqual(await drafts(), []);
  });

  test('a tap while a free text waits for the planner is stored and sends nothing', async () => {
    await replan.requestReplan(clientId);
    assert.equal(await receive('כן', { tapped: 'q:rent_income:yes' }), true);
    assert.deepEqual(await answers(), { rent_income: ['yes'] });
    assert.deepEqual(await drafts(), []);
  });

  test('with no registered form the options are numbered, and numbers are read by code', async () => {
    await store({ marital_status: ['single'], worked_as_employee: ['yes'], received_pension: ['no'] });
    await receive('לא', { tapped: 'q:own_business:no' });
    const [question] = await drafts();
    assert.equal(question!.question_key, 'ni_benefits');
    assert.equal(question!.wa_content_sid, null);
    assert.match(question!.body, /1\. [\s\S]*2\. /);
    await deliver();
    assert.equal(await receive('9'), false);
    await receive('1, 3');
    assert.deepEqual((await answers())['ni_benefits'], ['reserve_duty', 'maternity']);
  });

  test('a form: the choices are stored and shown in Hebrew; "none" with another option is asked again', async () => {
    await store({ marital_status: ['single'], worked_as_employee: ['yes'], received_pension: ['no'], own_business: ['no'] });
    const form = (...optionIds: string[]) => ({ token: 'q:ni_benefits', formKey: 'ni_benefits', optionIds });
    await receive('', { form: form('reserve_duty', 'none') });
    assert.equal((await answers())['ni_benefits'], undefined);
    const [again] = await drafts();
    assert.equal(again!.question_key, 'ni_benefits');
    assert.match(again!.body, /^סימנת שאין/);
    assert.equal((await lastReceived()).body, 'מילואים, לא קיבלתי');
    await deliver();
    await receive('', { form: form('maternity', 'reserve_duty', 'unknown_id') });
    assert.deepEqual((await answers())['ni_benefits'], ['reserve_duty', 'maternity']);
    assert.equal((await lastReceived()).body, 'מילואים, דמי לידה');
    assert.equal(await due(), 'private_life_insurance');
  });

  test('"later" answers with one sentence and no question', async () => {
    assert.equal(await receive('אחר כך', { tapped: 'later' }), true);
    const [reply] = await drafts();
    assert.equal(reply!.question_key, null);
    assert.ok(!reply!.body.includes('?'));
  });

  test('the decline button of the intro stops the client', async () => {
    assert.equal(await receive('אל תכינו לי דוח', { tapped: 'decline' }), true);
    const row = (await clients.getById(clientId))!;
    assert.equal(row.goal_status === 'pending' && !row.paused, false);
    assert.deepEqual(await drafts(), []);
  });

  test('"something is wrong" asks what; the corrected answer brings a new summary; "all correct" settles the list once', async () => {
    for (const { typeKey } of profile.catalog.map((t) => ({ typeKey: t.key }))) await clientDocuments.insert({ clientId, name: typeKey, description: null, typeKey, status: 'unresolved' });
    await store(ANSWERED);
    await receive('צריך לתקן', { tapped: 'q:summary:needs_fix' });
    assert.equal(await due(), 'correction');
    await deliver();
    await receive('כן', { tapped: 'q:income_abroad:yes' });
    assert.equal(await due(), 'summary');
    assert.equal((await answers())['summary'], undefined);
    await deliver();
    assert.equal(await receive('הכל נכון', { tapped: 'q:summary:all_correct' }), true);
    const client = (await clients.getById(clientId))!;
    assert.ok(client.questionnaire_approved_at);
    assert.deepEqual(await drafts(), [], 'the planner writes the next message');
    assert.ok(await replan.queuedReplanUntil(clientId));
    const open = (await clientDocuments.listForClient(clientId)).filter((d) => d.status === 'unresolved').map((d) => d.type_key).sort();
    // Work "yes" and pension "no": the employer's Form 106 stays open, the pension payer's does not.
    assert.deepEqual(open, ['ar_foreign_broker_report', 'ar_foreign_income', 'ar_form_106', 'ar_other']);
    const evidence = Object.fromEntries((await clientDocuments.listForClient(clientId)).map((d) => [d.type_key, d.resolution_evidence]));
    assert.deepEqual(evidence['ar_form_161'], { source: 'not_asked' });
    assert.equal((evidence['ar_rental_contract'] as { source: string }).source, 'form');
    assert.equal(await modelCalls(), 0);
    // A late tap goes to the planner: the approval does not happen twice.
    assert.equal(await receive('הכל נכון', { tapped: 'q:summary:all_correct' }), false);
    assert.equal((await clients.getById(clientId))!.questionnaire_approved_at!.getTime(), client.questionnaire_approved_at.getTime());
    assert.equal((await lastReceived()).body, 'הכל נכון');
    // A late answer to an old question: the planner must see which question it belongs to.
    const topic = (key: string) => profile.questions.find((q) => q.key === key)!.topicHe;
    assert.equal(await receive('כן', { tapped: 'q:rent_income:yes' }), false);
    assert.equal((await lastReceived()).body, `${topic('rent_income')}: כן`);
    assert.equal(await receive('', { form: { token: 'q:ni_benefits', formKey: 'ni_benefits', optionIds: ['reserve_duty', 'maternity'] } }), false);
    assert.equal((await lastReceived()).body, `${topic('ni_benefits')}: מילואים, דמי לידה`);
    assert.equal(await receive('תודה'), false);
    assert.equal((await lastReceived()).body, 'תודה');
  });

  test('review mode holds a question only when the model wrote a reply before it', async () => {
    const { scheduleQuestionnaireMessage } = await import('../src/agents/annualReport/questionnaireSend.js');
    const { setReviewMode } = await import('../src/db/queries/agentInstances.js');
    await setReviewMode(instance.id, true);
    try {
      const client = (await clients.getById(clientId))!;
      await scheduleQuestionnaireMessage(client, profile);
      assert.equal((await drafts())[0]!.review_status, 'approved');
      await removeFutureMessage(clientId, 'client_message');
      await scheduleQuestionnaireMessage(client, profile, { reply: 'עוד 2 דקות.', replyByModel: true });
      const [withReply] = await drafts();
      assert.notEqual(withReply!.review_status, 'approved');
      assert.ok(withReply!.body.startsWith('עוד 2 דקות.'));
    } finally {
      await setReviewMode(instance.id, false);
    }
  });

  test('an unsent question is deleted, not kept as a discarded draft', async () => {
    await receive('בוא נתחיל', { tapped: 'start' });
    await removeFutureMessage(clientId, 'client_message');
    assert.equal((await messages.listFullThreadForClient(clientId)).filter((m) => m.direction === 'outbound').length, 0);
  });
});
