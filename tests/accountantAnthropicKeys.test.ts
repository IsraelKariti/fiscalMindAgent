/**
 * The dedicated Anthropic keys of an accountant (openspec
 * `accountant-anthropic-key`) against a real database: the key column is
 * encrypted and never part of a state row, the set-aside guard, the "no
 * usable key" list, and the totals with the generic-key check number. Runs
 * only through `npm run test:db` (or with DB_TESTS=1) against the local
 * stack's DATABASE_URL (migration 089 applied); it creates a throwaway
 * accountant and deletes it (keys and calls go by cascade) at the end. Not
 * part of `npm test`, which never opens a database.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

describe('accountant anthropic keys (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  // Imported lazily so a plain `npm test` never opens a pool.
  let pool: typeof import('../src/db/pool.js')['pool'];
  let keys: typeof import('../src/db/queries/accountantAnthropicKeys.js');
  let resolveAnthropicKeys: typeof import('../src/gemini/anthropicKeys.js')['resolveAnthropicKeys'];
  let userId = '';
  const MAIN = 'sk-ant-api03-test-main-key-000000000000000000Ab3d';
  const BACKUP = 'sk-ant-api03-test-backup-key-0000000000000000Zx9q';

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    keys = await import('../src/db/queries/accountantAnthropicKeys.js');
    ({ resolveAnthropicKeys } = await import('../src/gemini/anthropicKeys.js'));
    const { rows } = await pool.query<{ id: string }>(`INSERT INTO users (email, name) VALUES ($1, 'anthropic keys test') RETURNING id`, [
      `keys-${Date.now()}@test.invalid`,
    ]);
    userId = rows[0]!.id;
  });

  after(async () => {
    if (userId) {
      await pool.query('DELETE FROM llm_calls WHERE user_id = $1', [userId]);
      await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    }
    await pool.end();
  });

  test('an accountant with no row uses the generic key', async () => {
    assert.deepEqual(await resolveAnthropicKeys(userId), { dedicated: false });
  });

  test('a saved key is encrypted at rest and never part of a state row', async () => {
    await keys.upsert({ userId, slot: 'main', apiKey: MAIN, setBy: null });
    await keys.upsert({ userId, slot: 'backup', apiKey: BACKUP, setBy: null });
    const { rows } = await pool.query<{ api_key: string; key_hint: string }>(`SELECT api_key, key_hint FROM accountant_anthropic_keys WHERE user_id = $1 AND slot = 'main'`, [userId]);
    assert.ok(rows[0]!.api_key.startsWith('enc:v1:'));
    assert.ok(!rows[0]!.api_key.includes('test-main-key'));
    assert.equal(rows[0]!.key_hint, 'Ab3d');
    const state = await keys.getState(userId);
    assert.deepEqual(state.map((s) => `${s.slot}:${s.hint}`), ['main:Ab3d', 'backup:Zx9q']);
    assert.ok(!JSON.stringify(state).includes('sk-ant'));
  });

  test('calls use the main key first, then the backup key', async () => {
    const state = await resolveAnthropicKeys(userId);
    assert.ok(state.dedicated);
    assert.deepEqual(state.dedicated && state.usable.map((k) => `${k.slot}:${k.apiKey}`), [`main:${MAIN}`, `backup:${BACKUP}`]);
  });

  test('set-aside: the hint guard, once only, and the other key takes over', async () => {
    assert.equal(await keys.markSetAside(userId, 'main', 'XXXX', 'auth', 'stale call of a replaced key'), false);
    assert.equal(await keys.markSetAside(userId, 'main', 'Ab3d', 'auth', 'invalid x-api-key'), true);
    assert.equal(await keys.markSetAside(userId, 'main', 'Ab3d', 'billing', 'second process'), false);
    const state = await resolveAnthropicKeys(userId);
    assert.deepEqual(state.dedicated && state.usable.map((k) => k.slot), ['backup']);
    assert.deepEqual(state.dedicated && state.rejected.map((r) => `${r.slot}:${r.kind}:${r.error}`), ['main:auth:invalid x-api-key']);
    assert.equal((await keys.listKeyHeldAccountants()).some((a) => a.userId === userId), false);
    assert.equal((await keys.listSetAside(userId)).length, 1);
  });

  test('no usable key: the accountant is listed as key-held and stays dedicated', async () => {
    assert.equal(await keys.markSetAside(userId, 'backup', 'Zx9q', 'billing', 'credit balance is too low'), true);
    const state = await resolveAnthropicKeys(userId);
    assert.ok(state.dedicated && state.usable.length === 0);
    const held = (await keys.listKeyHeldAccountants()).find((a) => a.userId === userId);
    assert.equal(held?.kind, 'auth', 'the main key`s reason is the one shown');
    assert.equal(held?.waitingClients, 0);
  });

  test('a failed check keeps the reason unless it names a new one; an answered check restores the key', async () => {
    await keys.noteCheckFailure(userId, 'main', null, 'Anthropic did not answer');
    let main = (await keys.getState(userId)).find((s) => s.slot === 'main')!;
    assert.equal(main.rejectedKind, 'auth');
    assert.equal(main.rejectedError, 'Anthropic did not answer');
    assert.ok(main.lastCheckedAt);
    assert.equal(await keys.clearSetAside(userId, 'main'), true);
    assert.equal(await keys.clearSetAside(userId, 'main'), false);
    main = (await keys.getState(userId)).find((s) => s.slot === 'main')!;
    assert.equal(main.rejectedAt, null);
    assert.equal((await keys.listKeyHeldAccountants()).some((a) => a.userId === userId), false);
  });

  test('a replacement keeps created_at, resets set_at and ends the set-aside state', async () => {
    const before = (await keys.getState(userId)).find((s) => s.slot === 'backup')!;
    await keys.upsert({ userId, slot: 'backup', apiKey: `${BACKUP}-new0`, setBy: null });
    const after = (await keys.getState(userId)).find((s) => s.slot === 'backup')!;
    assert.equal(after.hint, 'new0');
    assert.equal(after.rejectedAt, null);
    assert.equal(after.createdAt.getTime(), before.createdAt.getTime());
    assert.ok(after.setAt.getTime() >= before.setAt.getTime());
  });

  test('totals per key, and the check number counts only generic Anthropic calls that started after the main key was set', async () => {
    const since = (await keys.getState(userId)).find((s) => s.slot === 'main')!.createdAt;
    const insert = (hint: string | null, provider: string, cost: number, createdAt: string, durationMs: number) =>
      pool.query(
        `INSERT INTO llm_calls (user_id, purpose, provider, model, status, attempts, duration_ms, cost, request, dedicated_key_hint, created_at)
         VALUES ($1, 'planner', $2, 'claude-opus-5', 'ok', 1, $3, $4, '{}'::jsonb, $5, ${createdAt})`,
        [userId, provider, durationMs, cost, hint],
      );
    await insert('Ab3d', 'anthropic', 1.5, `now() + interval '1 minute'`, 1000);
    await insert('Ab3d', 'anthropic', 0.5, `now() + interval '2 minutes'`, 1000);
    await insert('new0', 'anthropic', 0.25, `now() + interval '3 minutes'`, 1000);
    // Another provider, and a call that was already running on the generic key when the key was saved: neither counts.
    await insert(null, 'gemini', 9, `now() + interval '4 minutes'`, 1000);
    await insert(null, 'anthropic', 9, `now() + interval '1 second'`, 600_000);
    let totals = await keys.totalsOnKeys(userId, since);
    assert.deepEqual(totals.byHint.get('Ab3d'), { calls: 2, cost: 2 });
    assert.deepEqual(totals.byHint.get('new0'), { calls: 1, cost: 0.25 });
    assert.equal(totals.calls, 3);
    assert.equal(totals.cost, 2.25);
    assert.equal(totals.genericCalls, 0);
    // A generic Anthropic call that started after the key was set is the leak the number exists to show.
    await insert(null, 'anthropic', 9, `now() + interval '5 minutes'`, 1000);
    totals = await keys.totalsOnKeys(userId, since);
    assert.equal(totals.genericCalls, 1);
  });

  test('removing the last key puts the accountant back on the generic key', async () => {
    assert.equal(await keys.remove(userId, 'backup'), true);
    assert.equal(await keys.remove(userId, 'main'), true);
    assert.equal(await keys.remove(userId, 'main'), false);
    assert.deepEqual(await resolveAnthropicKeys(userId), { dedicated: false });
  });
});
