/**
 * The groups of agent types against a real database (openspec
 * `agent-type-groups`): the name a new agent gets, and the rule that an
 * accountant has at most one turned-on flavour of a group. Runs only through
 * `npm run test:db` (or with DB_TESTS=1), against the local stack's
 * DATABASE_URL; it creates throwaway accountants and deletes them (and
 * everything under them, by cascade) at the end.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

describe('agent type groups (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  // Imported lazily so a plain `npm test` never opens a pool.
  let pool: typeof import('../src/db/pool.js')['pool'];
  let agentInstances: typeof import('../src/db/queries/agentInstances.js');
  const stamp = Date.now();
  const userIds: string[] = [];
  const CAPITAL = 'declaration_of_capital';
  const FORMLESS = 'capital_declaration_formless';
  const ANNUAL = 'annual_report_assistant';

  const newUser = async (label: string): Promise<string> => {
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'agent groups test') RETURNING id`, [
      `groups-${label}-${stamp}@test.invalid`,
    ]);
    userIds.push(rows[0]!.id);
    return rows[0]!.id;
  };
  const turnedOn = async (userId: string): Promise<string[]> =>
    (await pool.query<{ agent_type: string }>('SELECT agent_type FROM agent_instances WHERE user_id = $1 AND enabled ORDER BY agent_type', [userId])).rows.map((r) => r.agent_type);
  const rowCount = async (userId: string): Promise<number> =>
    (await pool.query('SELECT 1 FROM agent_instances WHERE user_id = $1', [userId])).rows.length;

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    agentInstances = await import('../src/db/queries/agentInstances.js');
  });

  after(async () => {
    if (userIds.length > 0) await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
    await pool.end();
    // The admin routes and the registry load the queues, and each queue keeps a Redis connection open.
    setImmediate(() => process.exit());
  });

  test('a new agent gets the name of its group: both capital declaration flavours the same one', async () => {
    const a = await newUser('name-a');
    const b = await newUser('name-b');
    assert.equal((await agentInstances.enableInstance(a, CAPITAL)).name, 'הצהרת הון');
    assert.equal((await agentInstances.enableInstance(b, FORMLESS)).name, 'הצהרת הון');
    assert.equal((await agentInstances.enableInstance(b, ANNUAL)).name, 'דוח שנתי');
  });

  test('a second flavour of the group is refused and writes nothing; another group is accepted', async () => {
    const userId = await newUser('rule');
    const first = await agentInstances.tryEnableInstance(userId, CAPITAL);
    assert.ok('instance' in first);
    const second = await agentInstances.tryEnableInstance(userId, FORMLESS);
    assert.deepEqual(second, { refused: 'group_flavour_on', onAgentType: CAPITAL });
    assert.equal(await rowCount(userId), 1);
    assert.equal((await agentInstances.turnedOnFlavourOfGroup(userId, FORMLESS))?.agent_type, CAPITAL);
    assert.equal(await agentInstances.turnedOnFlavourOfGroup(userId, CAPITAL), null);
    assert.equal(await agentInstances.turnedOnFlavourOfGroup(userId, ANNUAL), null);
    await assert.rejects(agentInstances.enableInstance(userId, FORMLESS), /declaration_of_capital of the same group is turned on/);
    // A type of another group goes beside it.
    assert.ok('instance' in (await agentInstances.tryEnableInstance(userId, ANNUAL)));
    assert.deepEqual(await turnedOn(userId), [ANNUAL, CAPITAL]);
  });

  test('switching the flavour: turn one off, turn the other on; the row of the first stays, turned off, and comes back as it was', async () => {
    const userId = await newUser('switch');
    const capital = await agentInstances.enableInstance(userId, CAPITAL);
    await agentInstances.setCollectionWindowDays(capital.id, 30);
    await agentInstances.disableInstance(userId, CAPITAL);
    const formless = await agentInstances.enableInstance(userId, FORMLESS);
    assert.notEqual(formless.id, capital.id);
    assert.deepEqual(await turnedOn(userId), [FORMLESS]);
    assert.equal(await rowCount(userId), 2);
    // While the formless flavour is on, the first cannot be turned on again.
    assert.deepEqual(await agentInstances.tryEnableInstance(userId, CAPITAL), { refused: 'group_flavour_on', onAgentType: FORMLESS });
    assert.equal((await agentInstances.getById(capital.id))!.enabled, false);
    // Back: the same row, with the window the admin set.
    await agentInstances.disableInstance(userId, FORMLESS);
    const again = await agentInstances.enableInstance(userId, CAPITAL);
    assert.equal(again.id, capital.id);
    assert.equal(again.collection_window_days, 30);
    assert.deepEqual(await turnedOn(userId), [CAPITAL]);
  });

  test('the same flavour can be turned on twice in a row: the second call gives the same row', async () => {
    const userId = await newUser('same');
    const first = await agentInstances.enableInstance(userId, FORMLESS);
    const again = await agentInstances.enableInstance(userId, FORMLESS);
    assert.equal(again.id, first.id);
    assert.equal(await rowCount(userId), 1);
  });

  test('two requests at once leave one turned-on flavour', async () => {
    for (let round = 0; round < 5; round++) {
      const userId = await newUser(`race-${round}`);
      const results = await Promise.all([agentInstances.tryEnableInstance(userId, CAPITAL), agentInstances.tryEnableInstance(userId, FORMLESS)]);
      assert.equal(results.filter((r) => 'instance' in r).length, 1, `round ${round}`);
      assert.equal(results.filter((r) => 'refused' in r).length, 1, `round ${round}`);
      assert.equal((await turnedOn(userId)).length, 1, `round ${round}`);
      assert.equal(await rowCount(userId), 1, `round ${round}`);
    }
  });

  test('the turn-on route answers 409 with the flavour that is on, and writes nothing', async () => {
    const admin = await import('../src/api/admin.js');
    const userId = await newUser('route');
    const send = async (agentType: string): Promise<{ status: number; body: Record<string, unknown> }> => {
      const out = { status: 200, body: {} as Record<string, unknown> };
      const res = { status: (code: number) => ((out.status = code), res), json: (value: Record<string, unknown>) => ((out.body = value), res) };
      await (admin.adminEnableAgent as unknown as (req: unknown, res: unknown, next: () => void) => unknown)({ params: { userId }, body: { agentType }, realUserId: 'test-admin' }, res, () => {});
      return out;
    };
    const first = await send(FORMLESS);
    assert.equal(first.status, 201);
    assert.equal((first.body['agent'] as { name: string }).name, 'הצהרת הון');
    const second = await send(CAPITAL);
    assert.equal(second.status, 409);
    assert.equal(second.body['code'], 'group_flavour_on');
    assert.equal(second.body['onAgentType'], FORMLESS);
    assert.deepEqual(await turnedOn(userId), [FORMLESS]);
    assert.equal(await rowCount(userId), 1);
    const mailboxes = await pool.query('SELECT 1 FROM agent_mailboxes WHERE user_id = $1', [userId]);
    assert.equal(mailboxes.rows.length, 0);
    assert.equal((await send(ANNUAL)).status, 201);
  });

  test('the registry gives every type its group, and migration 125 left no agent with the old default name', async () => {
    const { listAgentTypes } = await import('../src/agents/registry.js');
    assert.deepEqual(listAgentTypes().map((t) => [t.id, t.group]), [
      [CAPITAL, 'capital_declaration'],
      [ANNUAL, 'annual_report'],
      [FORMLESS, 'capital_declaration'],
    ]);
    const { rows } = await pool.query(`SELECT 1 FROM agent_instances WHERE agent_type = $1 AND name = 'הצהרת הון ללא שאלון'`, [FORMLESS]);
    assert.equal(rows.length, 0);
  });
});
