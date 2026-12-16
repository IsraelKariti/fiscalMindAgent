/**
 * The annual report agent against a real database (openspec
 * `annual-report-agent`, `intake-questions`): the answers table of migration
 * 093, the seeded checklist, the review-queue scope and the fresh start of
 * migration 094. Runs only through `npm run test:db` (or with DB_TESTS=1),
 * against the local stack's DATABASE_URL; it creates a throwaway accountant
 * and deletes it (and everything under it, by cascade) at the end. Not part
 * of `npm test`, which never opens a database.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

describe('annual report agent (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  // Imported lazily so a plain `npm test` never opens a pool.
  let pool: typeof import('../src/db/pool.js')['pool'];
  let clients: typeof import('../src/db/queries/clients.js');
  let clientDocuments: typeof import('../src/db/queries/clientDocuments.js');
  let clientAnswers: typeof import('../src/db/queries/clientAnswers.js');
  let agentInstances: typeof import('../src/db/queries/agentInstances.js');
  let messages: typeof import('../src/db/queries/messages.js');
  let catalog: typeof import('../src/agents/declarationOfCapital/catalog.js');
  let profiles: typeof import('../src/agents/shared/collectorProfile.js');
  let answersView: typeof import('../src/agents/annualReport/answersView.js')['answersView'];
  let userId = '';
  let instanceId = '';
  let clientId = '';
  const stamp = Date.now();

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    clients = await import('../src/db/queries/clients.js');
    clientDocuments = await import('../src/db/queries/clientDocuments.js');
    clientAnswers = await import('../src/db/queries/clientAnswers.js');
    agentInstances = await import('../src/db/queries/agentInstances.js');
    messages = await import('../src/db/queries/messages.js');
    catalog = await import('../src/agents/declarationOfCapital/catalog.js');
    profiles = await import('../src/agents/shared/collectorProfile.js');
    ({ answersView } = await import('../src/agents/annualReport/answersView.js'));
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'annual report test') RETURNING id`, [
      `annual-owner-${stamp}@test.invalid`,
    ]);
    userId = rows[0]!.id;
    instanceId = (await agentInstances.enableInstance(userId, 'annual_report_assistant')).id;
    const client = await clients.insert({
      userId,
      agentInstanceId: instanceId,
      name: 'Annual Client',
      emailAddress: `annual-${stamp}@test.invalid`,
      agentFields: { tax_year: 2025 },
      paused: true,
    });
    clientId = client.id;
  });

  after(async () => {
    if (userId) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    await pool.end();
  });

  test('the accountant has one annual report instance, named in Hebrew, and enabling it again gives the same row', async () => {
    const again = await agentInstances.enableInstance(userId, 'annual_report_assistant');
    assert.equal(again.id, instanceId);
    assert.equal(again.name, 'דוח שנתי');
    const { rows } = await pool.query(`SELECT id FROM agent_instances WHERE user_id = $1 AND agent_type = 'annual_report_assistant'`, [userId]);
    assert.equal(rows.length, 1);
  });

  test('a new annual report instance has a 120-day window, a capital declaration one 14, and enabling again keeps a set window', async () => {
    const window = async (id: string) => (await agentInstances.getById(id))!.collection_window_days;
    assert.equal(await window(instanceId), 120);
    const capital = await agentInstances.enableInstance(userId, 'declaration_of_capital');
    assert.equal(capital.collection_window_days, 14);

    await agentInstances.setCollectionWindowDays(instanceId, 60);
    await agentInstances.disableInstance(userId, 'annual_report_assistant');
    await agentInstances.enableInstance(userId, 'annual_report_assistant');
    assert.equal(await window(instanceId), 60);
  });

  test('a new client is seeded with the annual report types, all unresolved', async () => {
    const profile = profiles.profileFor('annual_report_assistant')!;
    for (const doc of catalog.catalogSeedRows(2025, profile.catalog)) {
      await clientDocuments.insert({ clientId, name: doc.name, description: doc.description, typeKey: doc.typeKey, status: 'unresolved' });
    }
    const docs = await clientDocuments.listForClient(clientId);
    assert.equal(docs.length, profile.catalog.length);
    assert.ok(docs.every((d) => d.status === 'unresolved' && d.type_key?.startsWith('ar_')));
    const stored = await clients.getById(clientId);
    assert.equal(stored?.agent_fields['form_answers'], undefined);
  });

  const given = (questionKey: string, optionIds: string[], answer: string, over: Partial<Parameters<typeof clientAnswers.upsert>[0]> = {}) =>
    clientAnswers.upsert({ clientId, questionKey, answer, optionIds, freeText: '', source: 'tap', quote: answer, messageId: null, ...over });

  test('an answer is stored once per question; a second answer replaces it and returns the first', async () => {
    const first = await given('employee_or_pension', ['no'], 'לא');
    assert.equal(first.previousAnswer, null);
    const second = await given('employee_or_pension', ['yes'], 'כן - אינטל', { freeText: 'אינטל', source: 'text', quote: 'בעצם עבדתי באינטל' });
    assert.equal(second.previousAnswer, 'לא');
    assert.equal(second.row.id, first.row.id);
    assert.deepEqual([second.row.option_ids, second.row.free_text, second.row.source], [['yes'], 'אינטל', 'text']);
    await given('marital_status', ['single'], 'רווק/ה');
    const rows = await clientAnswers.listForClient(clientId);
    assert.deepEqual(rows.map((r) => r.question_key), ['employee_or_pension', 'marital_status']);
    assert.ok(rows[0]!.updated_at.getTime() >= rows[0]!.created_at.getTime());
  });

  test('"something is wrong" about the summary can be taken back', async () => {
    await given('summary', ['needs_fix'], 'יש מה לתקן');
    await clientAnswers.remove(clientId, 'summary');
    assert.ok((await clientAnswers.listForClient(clientId)).every((r) => r.question_key !== 'summary'));
  });

  test('the answers view shows the questions this client is asked, answered or not', async () => {
    const profile = profiles.profileFor('annual_report_assistant')!;
    const { answers, questionnaire } = answersView(profile.questions, await clientAnswers.listForClient(clientId), 2025, null);
    assert.equal(questionnaire.status, 'in_progress');
    assert.ok(answers.every((v) => !v.key.startsWith('spouse_')), 'a single client is not asked about a spouse');
    const of = (key: string) => answers.find((v) => v.key === key)!;
    assert.deepEqual([of('marital_status').options, of('marital_status').source, of('marital_status').quote], [['רווק/ה'], 'tap', null]);
    assert.deepEqual([of('employee_or_pension').options, of('employee_or_pension').freeText, of('employee_or_pension').quote], [['כן'], 'אינטל', 'בעצם עבדתי באינטל']);
    assert.deepEqual([of('rent_income').answer, of('rent_income').source, of('rent_income').answeredAt], [null, null, null]);
  });

  test('the approval is stamped once', async () => {
    const approved = await clients.approveQuestionnaire(clientId);
    assert.ok(approved?.questionnaire_approved_at instanceof Date);
    assert.equal(await clients.approveQuestionnaire(clientId), null);
    await pool.query('UPDATE clients SET questionnaire_approved_at = NULL WHERE id = $1', [clientId]);
  });

  test('the answers go with the client', async () => {
    const other = await clients.insert({ userId, agentInstanceId: instanceId, name: 'Gone', emailAddress: `gone-${stamp}@test.invalid`, paused: true });
    await clientAnswers.upsert({ clientId: other.id, questionKey: 'marital_status', answer: 'א', optionIds: [], freeText: '', source: 'tap', quote: 'א', messageId: null });
    await pool.query('DELETE FROM clients WHERE id = $1', [other.id]);
    assert.deepEqual(await clientAnswers.listForClient(other.id), []);
  });

  test('the review queue reads both collector types', async () => {
    // The query runs with the collector type list as its parameter.
    assert.equal(typeof (await messages.countPendingReview()), 'number');
    assert.ok(Array.isArray(await messages.listPendingReview()));
  });

  test('the annual report agent is never offered a template of another agent type', async () => {
    const waTemplates = await import('../src/db/queries/waTemplates.js');
    const offered = await waTemplates.listForAgentType('annual_report_assistant');
    assert.ok(offered.every((t) => t.agent_type === null || t.agent_type === 'annual_report_assistant'));
    const capital = await waTemplates.listForAgentType('declaration_of_capital');
    assert.ok(capital.every((t) => t.agent_type !== 'annual_report_assistant'));
  });

  test('after migration 094 the audit log is append-only again and the purge queue exists', async () => {
    await assert.rejects(pool.query(`DELETE FROM audit_events WHERE id = (SELECT id FROM audit_events LIMIT 1)`), /append-only/);
    const { rows } = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM blob_purge_queue');
    assert.equal(typeof rows[0]!.n, 'number');
  });
});
