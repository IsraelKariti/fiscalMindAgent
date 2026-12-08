/**
 * The calls that wait for a cache map (openspec `planner-cache-block-map`)
 * against a real database: which rows the run over the old calls picks up,
 * and that a stored map takes a row off the list. Runs only through
 * `npm run test:db` (or with DB_TESTS=1) against the local stack's
 * DATABASE_URL (migrations 095 and 096 applied); it creates a throwaway accountant
 * and deletes it and its calls at the end. Not part of `npm test`, which
 * never opens a database.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

describe('calls with no cache map (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  // Imported lazily so a plain `npm test` never opens a pool.
  let pool: typeof import('../src/db/pool.js')['pool'];
  let llmCalls: typeof import('../src/db/queries/llmCalls.js');
  let userId = '';
  const ids: Record<string, string> = {};

  const body = { model: 'claude-sonnet-5-5', system: [{ type: 'text', text: 's' }], messages: [{ role: 'user', content: [{ type: 'text', text: 'block' }] }] };
  const usage = { input_tokens: 4, output_tokens: 1, cache_read_input_tokens: 100, cache_creation: { ephemeral_1h_input_tokens: 0, ephemeral_5m_input_tokens: 5 } };

  async function insertCall(name: string, fields: { provider?: string; purpose?: string; sentBodies?: unknown[] | null; rawUsage?: unknown[] | null }): Promise<void> {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO llm_calls (user_id, purpose, provider, model, status, attempts, request, sent_bodies, raw_usage)
       VALUES ($1, $2, $3, 'claude-sonnet-5-5', 'ok', 1, '{}'::jsonb, $4, $5) RETURNING id`,
      [
        userId,
        fields.purpose ?? 'planner',
        fields.provider ?? 'anthropic',
        fields.sentBodies === null ? null : JSON.stringify(fields.sentBodies ?? [body]),
        fields.rawUsage === null ? null : JSON.stringify(fields.rawUsage ?? [usage]),
      ],
    );
    ids[name] = rows[0]!.id;
  }

  const waiting = async (): Promise<Set<string>> => {
    const mine = new Set(Object.values(ids));
    const rows = await llmCalls.listIdsMissingCacheBlockMap(['planner'], 10_000);
    return new Set(rows.map((r) => r.id).filter((id) => mine.has(id)));
  };

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    llmCalls = await import('../src/db/queries/llmCalls.js');
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'cache map test') RETURNING id`, [`cache-map-${Date.now()}@test.invalid`]);
    userId = rows[0]!.id;
    await insertCall('eligible', {});
    await insertCall('withMap', {});
    await insertCall('noBody', { sentBodies: null });
    await insertCall('noUsage', { rawUsage: null });
    await insertCall('openai', { provider: 'openai' });
    await insertCall('otherStage', { purpose: 'file_classification' });
    await llmCalls.setCacheBlockMap(ids['withMap']!, { state: 'failed', error: 'x' });
  });

  after(async () => {
    if (userId) {
      await pool.query('DELETE FROM llm_calls WHERE user_id = $1', [userId]);
      await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    }
    await pool.end();
  });

  test('lists only an Anthropic planner call with a body, a usage block and no map', async () => {
    assert.deepEqual([...(await waiting())], [ids['eligible']]);
  });

  test('reads the first-turn body and usage of a call', async () => {
    const row = await llmCalls.getCacheMapRow(ids['eligible']!);
    assert.deepEqual(row?.first_body, body);
    assert.deepEqual(row?.first_usage, usage);
    assert.equal(row?.cache_block_map, null);
  });

  test('a map from the first release keeps the call on the list; a version-2 map takes it off', async () => {
    const first = { state: 'done', source: 'usage', readEnd: { kind: 'input', block: 1 }, readTokens: 100, countedTokens: null, countRequests: 0 };
    await llmCalls.setCacheBlockMap(ids['eligible']!, first);
    assert.deepEqual([...(await waiting())], [ids['eligible']]);
    await llmCalls.setCacheBlockMap(ids['eligible']!, { ...first, version: 2, countedTokens: 100, borderTokens: [90, 100] });
    assert.equal((await waiting()).size, 0);
    const row = await llmCalls.getCacheMapRow(ids['eligible']!);
    assert.deepEqual((row?.cache_block_map as { borderTokens: number[] }).borderTokens, [90, 100]);
  });

  test('stored counts of request starts come back by hash and model; a second store of a start is ignored', async () => {
    const model = `test-model-${Date.now()}`;
    try {
      await llmCalls.putPrefixTokenCount(model, 'hash-a', 1000);
      await llmCalls.putPrefixTokenCount(model, 'hash-b', 1100);
      await llmCalls.putPrefixTokenCount(model, 'hash-a', 9999);
      const counts = await llmCalls.getPrefixTokenCounts(model, ['hash-a', 'hash-b', 'hash-c']);
      assert.deepEqual([...counts].sort(), [['hash-a', 1000], ['hash-b', 1100]]);
      assert.equal((await llmCalls.getPrefixTokenCounts(`${model}-other`, ['hash-a'])).size, 0);
      assert.equal((await llmCalls.getPrefixTokenCounts(model, [])).size, 0);
    } finally {
      await pool.query('DELETE FROM llm_prefix_token_counts WHERE model = $1', [model]);
    }
  });
});
