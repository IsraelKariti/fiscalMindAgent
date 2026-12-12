/**
 * The workspace sidebar order (openspec `client-list-order`) against a real
 * database — the rule lives in the ORDER BY of the roster query, so a pure
 * test cannot cover it. Runs only through `npm run test:db` (or with
 * DB_TESTS=1), against the local stack's DATABASE_URL; it creates a throwaway
 * accountant and deletes it (and everything under it, by cascade) at the end.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

describe('client list order (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  let pool: typeof import('../src/db/pool.js')['pool'];
  let clients: typeof import('../src/db/queries/clients.js');
  let userId = '';
  let instanceId = '';
  const stamp = Date.now();
  const ids: Record<string, string> = {};

  /** Adds a client whose "added" time is `createdAt`. */
  async function addClient(key: string, createdAt: string, isTest = false): Promise<void> {
    const row = await clients.insert({
      userId,
      agentInstanceId: instanceId,
      name: key,
      emailAddress: `${key}-${stamp}@test.invalid`,
      phone: null,
      paused: true,
      isTest,
    });
    await pool.query('UPDATE clients SET created_at = $2 WHERE id = $1', [row.id, createdAt]);
    ids[key] = row.id;
  }

  /** Adds one message row; `sentAt` null leaves only the row's creation time. */
  async function addMessage(
    key: string,
    direction: 'inbound' | 'outbound',
    status: 'sent' | 'received' | 'draft',
    createdAt: string,
    sentAt: string | null,
  ): Promise<void> {
    await pool.query(
      `INSERT INTO messages (client_id, direction, status, channel, subject, body, created_at, sent_at)
       VALUES ($1, $2, $3, 'whatsapp', '', 'x', $4, $5)`,
      [ids[key], direction, status, createdAt, sentAt],
    );
  }

  const order = async (opts: Parameters<typeof clients.listForInstance>[1]) =>
    (await clients.listForInstance(instanceId, opts)).map((c) => c.name);

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    clients = await import('../src/db/queries/clients.js');
    const agentInstances = await import('../src/db/queries/agentInstances.js');
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO users (email, name) VALUES ($1, 'client-order test') RETURNING id`,
      [`owner-order-${stamp}@test.invalid`],
    );
    userId = rows[0]!.id;
    instanceId = (await agentInstances.enableInstance(userId, 'declaration_of_capital')).id;

    // Added in this order: received, sent, drafted, silent, admintest (newest).
    await addClient('received', '2026-01-01T08:00:00Z');
    await addClient('sent', '2026-01-02T08:00:00Z');
    await addClient('drafted', '2026-01-03T08:00:00Z');
    await addClient('silent', '2026-01-10T12:00:00Z');
    await addClient('admintest', '2026-01-04T08:00:00Z', true);

    // received: the client wrote on Jan 20 (the newest message of the accountant's list).
    await addMessage('received', 'inbound', 'received', '2026-01-20T10:00:00Z', '2026-01-20T10:00:00Z');
    // sent: drafted on Jan 5, really sent on Jan 15 — the send time counts.
    await addMessage('sent', 'outbound', 'sent', '2026-01-05T10:00:00Z', '2026-01-15T10:00:00Z');
    // drafted: a real message on Jan 6, then a draft on Jan 25 that must not count.
    await addMessage('drafted', 'outbound', 'sent', '2026-01-06T10:00:00Z', '2026-01-06T10:00:00Z');
    await addMessage('drafted', 'outbound', 'draft', '2026-01-25T10:00:00Z', null);
    // admintest: the newest message of all.
    await addMessage('admintest', 'inbound', 'received', '2026-01-30T10:00:00Z', '2026-01-30T10:00:00Z');
  });

  after(async () => {
    if (userId) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    await pool.end();
  });

  test('last message first; a draft does not count; no messages = the time the client was added', async () => {
    // Jan 20, Jan 15, Jan 10 (added, no messages), Jan 6.
    assert.deepEqual(await order({ order: 'lastMessage' }), ['received', 'sent', 'silent', 'drafted']);
  });

  test('the admin scope orders the test client by the same rule', async () => {
    assert.deepEqual(await order({ order: 'lastMessage', includeTest: true }), [
      'admintest',
      'received',
      'sent',
      'silent',
      'drafted',
    ]);
  });

  test('without the option the roster stays newest client first', async () => {
    assert.deepEqual(await order({}), ['silent', 'drafted', 'sent', 'received']);
  });
});
