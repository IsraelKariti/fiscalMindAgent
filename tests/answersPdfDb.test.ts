/**
 * The download of the answers PDF against a real database (openspec
 * `questionnaire-pdf`): who gets the file, its headers, and that the approval
 * leaves the answers' times alone. Runs only through `npm run test:db`; it
 * creates two throwaway accountants and deletes them at the end.
 */
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import express from 'express';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

describe('the answers PDF route (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let clients: typeof import('../src/db/queries/clients.js');
  let clientAnswers: typeof import('../src/db/queries/clientAnswers.js');
  let agentInstances: typeof import('../src/db/queries/agentInstances.js');
  let disconnectRedis: () => void = () => {};
  let server: Server;
  const stamp = Date.now();
  const userIds: string[] = [];
  let annual = '';
  let capital = '';
  let otherAnnual = '';
  let clientId = '';
  let capitalClientId = '';

  const addClient = (userId: string, agentInstanceId: string, name: string) =>
    clients.insert({ userId, agentInstanceId, name, emailAddress: `${name.length}-${agentInstanceId}@test.invalid`, agentFields: { tax_year: 2025, id_number: '18' }, paused: true });
  /** Asks as an accountant; with `admin` as an administrator viewing as that accountant. */
  const ask = (userId: string, agentId: string, id: string, path = 'answers.pdf', admin = false) =>
    fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/agents/${agentId}/clients/${id}/${path}`, {
      headers: { 'x-test-user': userId, 'x-test-real-user': admin ? userIds[1]! : userId },
    });

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    clients = await import('../src/db/queries/clients.js');
    clientAnswers = await import('../src/db/queries/clientAnswers.js');
    agentInstances = await import('../src/db/queries/agentInstances.js');
    const { resolveAgentInstance } = await import('../src/api/agents.js');
    const { buildRouter } = await import('../src/agents/declarationOfCapital/router.js');
    const { redisConnection } = await import('../src/queue/connection.js');
    disconnectRedis = () => redisConnection.disconnect();

    for (const name of ['pdf owner', 'pdf other']) {
      const { rows } = await pool.query<{ id: string }>('INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id', [`${name.replace(' ', '-')}-${stamp}@test.invalid`, name]);
      userIds.push(rows[0]!.id);
    }
    annual = (await agentInstances.enableInstance(userIds[0]!, 'annual_report_assistant')).id;
    capital = (await agentInstances.enableInstance(userIds[0]!, 'declaration_of_capital')).id;
    otherAnnual = (await agentInstances.enableInstance(userIds[1]!, 'annual_report_assistant')).id;
    clientId = (await addClient(userIds[0]!, annual, 'ישראל ישראלי')).id;
    capitalClientId = (await addClient(userIds[0]!, capital, 'לקוח הון')).id;
    await clientAnswers.upsert({ clientId, questionKey: 'marital_status', answer: 'רווק/ה', optionIds: ['single'], freeText: '', source: 'tap', quote: 'רווק/ה', messageId: null });

    const app = express();
    app.use((req, _res, next) => {
      req.userId = req.header('x-test-user');
      req.realUserId = req.header('x-test-real-user');
      next();
    });
    app.use('/agents/:agentId', resolveAgentInstance, buildRouter());
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
  });

  after(async () => {
    await new Promise((resolve) => (server ? server.close(resolve) : resolve(null)));
    if (userIds.length > 0) await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
    await pool.end();
    disconnectRedis();
  });

  test('the accountant gets the file of an own client, under its name and kept by no cache', async () => {
    const res = await ask(userIds[0]!, annual, clientId);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(decodeURIComponent(res.headers.get('content-disposition') ?? ''), "attachment; filename*=UTF-8''ישראל ישראלי - שאלון דוח שנתי 2025.pdf");
    assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  });

  test('another accountant gets "not found", through their own agent and through this one', async () => {
    assert.equal((await ask(userIds[1]!, otherAnnual, clientId)).status, 404);
    assert.equal((await ask(userIds[1]!, annual, clientId)).status, 404);
  });

  test('a capital declaration client and a broken id get "not found"', async () => {
    assert.equal((await ask(userIds[0]!, capital, capitalClientId)).status, 404);
    assert.equal((await ask(userIds[0]!, annual, 'x')).status, 404);
  });

  test('the approval does not touch the times of the answers', async () => {
    const before = await clientAnswers.listForClient(clientId);
    const approved = await clients.approveQuestionnaire(clientId);
    const rows = await clientAnswers.listForClient(clientId);
    assert.deepEqual(rows.map((r) => r.updated_at), before.map((r) => r.updated_at));
    assert.ok(rows.every((r) => r.updated_at <= approved!.questionnaire_approved_at!));
  });

  test('the answers of the tab are still served as before', async () => {
    const res = await ask(userIds[0]!, annual, clientId, 'answers');
    const body = (await res.json()) as { answers: { key: string; options: string[] }[]; questionnaire: { status: string } };
    assert.deepEqual([res.status, body.answers[0]!.options, body.questionnaire.status], [200, ['רווק/ה'], 'approved']);
  });

  test('a deleted client\'s file is for an administrator viewing as the accountant only', async () => {
    assert.equal(await clients.markDeleted(clientId, annual, null), true);
    assert.equal((await ask(userIds[0]!, annual, clientId)).status, 404);
    assert.equal((await ask(userIds[0]!, annual, clientId, 'answers.pdf', true)).status, 200);
  });
});
