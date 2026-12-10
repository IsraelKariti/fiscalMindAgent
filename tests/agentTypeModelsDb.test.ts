/**
 * Models per agent type against a real database (openspec
 * `agent-type-model-settings`): two agent types keep their own model, backup
 * model and cache lifetime for the same stage. Runs only through
 * `npm run test:db` (or with DB_TESTS=1), against the local stack's
 * DATABASE_URL. It uses two throwaway agent type names, so the saved models of
 * the real agent types are never touched, and removes its rows at the end.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

const enabled = process.env['DB_TESTS'] === '1' || process.env['npm_lifecycle_event'] === 'test:db';

describe('models per agent type (DB)', { skip: enabled ? false : 'run with `npm run test:db` against the local database' }, () => {
  // Imported lazily so a plain `npm test` never opens a pool.
  let pool: typeof import('../src/db/pool.js')['pool'];
  let settings: typeof import('../src/llm/modelSettings.js');
  const stamp = Date.now();
  const typeA = `zz_test_type_a_${stamp}`;
  const typeB = `zz_test_type_b_${stamp}`;
  let first = '';
  let second = '';

  before(async () => {
    ({ pool } = await import('../src/db/pool.js'));
    settings = await import('../src/llm/modelSettings.js');
    const options = settings.availableModelOptions();
    first = options[0]!;
    // A model of another provider than the first, when the deployment can call one.
    second = options.find((m) => settings.providerForModel(m) !== settings.providerForModel(first)) ?? '';
  });

  after(async () => {
    await pool.query(`DELETE FROM app_settings WHERE key LIKE $1`, [`%zz_test_type_%_${stamp}%`]);
    await pool.end();
  });

  test('a stage with no saved model follows the platform-wide model', async () => {
    const platform = (await settings.getGeminiModelState()).model;
    assert.equal(await settings.getGeminiModel('planner', typeA), platform);
    assert.equal(await settings.getPurposeModel(typeA, 'planner'), null);
  });

  test('a model saved for one agent type does not change the other', async (t) => {
    if (!second) return t.skip('needs models of two providers');
    await settings.savePurposeModel(typeA, 'planner', first as never);
    await settings.savePurposeModel(typeB, 'planner', second as never);
    assert.equal(await settings.getGeminiModel('planner', typeA), first);
    assert.equal(await settings.getGeminiModel('planner', typeB), second);
    // Another stage of the same type is not touched.
    assert.equal(await settings.getPurposeModel(typeA, 'file_classification'), null);
  });

  test('the backup model is per agent type, and a same-provider backup is not used', async (t) => {
    if (!second) return t.skip('needs models of two providers');
    await settings.savePurposeBackupModel(typeA, 'planner', second as never);
    assert.equal(await settings.resolveBackupModel('planner', first, typeA), second);
    assert.equal(await settings.resolveBackupModel('planner', second, typeB), null);
    // Stored on the same provider as the primary: ignored.
    assert.equal(await settings.resolveBackupModel('planner', second, typeA), null);
  });

  test('the cache lifetime is per agent type, 5 minutes when nothing is saved', async () => {
    await settings.saveAnthropicCacheTtl(typeA, '1h');
    assert.equal(await settings.getAnthropicCacheTtl(typeA), '1h');
    assert.equal(await settings.getAnthropicCacheTtl(typeB), '5m');
  });
});
