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
    // The admin routes load the queues, and each queue keeps a Redis connection open.
    setImmediate(() => process.exit());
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

  // openspec `message-judge`, "Each agent type has a judge mode".
  test('the judge mode is per agent type, record only when nothing is saved', async () => {
    assert.equal(await settings.getMessageJudgeMode(typeA), 'record_only');
    await settings.saveMessageJudgeMode(typeA, 'blocking');
    assert.equal(await settings.getMessageJudgeMode(typeA), 'blocking');
    assert.equal(await settings.getMessageJudgeMode(typeB), 'record_only');
    await settings.saveMessageJudgeMode(typeA, 'off');
    assert.equal(await settings.getMessageJudgeMode(typeA), 'off');
    // A stored value that is no mode reads as the default.
    await pool.query('UPDATE app_settings SET value = $2 WHERE key = $1', [settings.messageJudgeModeSettingKey(typeA), 'strict']);
    assert.equal(await settings.getMessageJudgeMode(typeA), 'record_only');
    // A call with no agent type takes the default.
    assert.equal(await settings.getMessageJudgeMode(null), 'record_only');
  });

  test('migration 114 gave both real agent types a judge mode and the judge stage a model', async () => {
    const { rows } = await pool.query<{ key: string; value: string }>("SELECT key, value FROM app_settings WHERE key LIKE 'message_judge_mode:%' OR key LIKE 'llm_model:%:message_judge' ORDER BY key");
    const byKey = new Map(rows.map((r) => [r.key, r.value]));
    for (const agentType of ['declaration_of_capital', 'annual_report_assistant']) {
      assert.ok(['off', 'record_only', 'blocking'].includes(byKey.get(`message_judge_mode:${agentType}`) ?? ''), agentType);
      assert.ok(byKey.get(`llm_model:${agentType}:message_judge`), agentType);
    }
  });

  // openspec `capital-declaration-formless`: the third agent type starts with the settings of the capital declaration.
  test('migration 124 gave the formless capital declaration type the settings of the capital declaration, without the questionnaire mapping', async () => {
    const { rows } = await pool.query<{ key: string; value: string }>(
      "SELECT key, value FROM app_settings WHERE key LIKE 'llm\\_model:%' OR key LIKE 'llm\\_backup\\_model:%' OR key LIKE 'anthropic\\_cache\\_ttl:%' OR key LIKE 'message\\_judge\\_mode:%'",
    );
    const byKey = new Map(rows.map((r) => [r.key, r.value]));
    const CAPITAL = 'declaration_of_capital';
    const FORMLESS = 'capital_declaration_formless';
    let copied = 0;
    for (const [key] of byKey) {
      for (const prefix of ['llm_model:', 'llm_backup_model:', 'anthropic_cache_ttl:']) {
        if (!key.startsWith(`${prefix}${CAPITAL}`)) continue;
        const own = `${prefix}${FORMLESS}${key.slice(`${prefix}${CAPITAL}`.length)}`;
        // The row exists; its value is the capital declaration's unless an admin changed one of the two since.
        if (key.endsWith(':questionnaire_schema_mapping')) assert.equal(byKey.has(own), false, own);
        else (assert.ok(byKey.has(own), own), copied++);
      }
    }
    assert.ok(copied > 0, 'the capital declaration has saved settings to copy');
    assert.ok(['off', 'record_only', 'blocking'].includes(byKey.get(`message_judge_mode:${FORMLESS}`) ?? ''));
    // The type is in the registry and gets its own default name and window.
    const { getAgentTypeIfKnown, listAgentTypes } = await import('../src/agents/registry.js');
    const { defaultInstanceName } = await import('../src/db/queries/agentInstances.js');
    assert.deepEqual(listAgentTypes().map((t) => t.id), [CAPITAL, 'annual_report_assistant', FORMLESS]);
    assert.equal(getAgentTypeIfKnown(FORMLESS)?.whatsappOnly, true);
    assert.equal(getAgentTypeIfKnown(FORMLESS)?.manualKickoff, true);
    // The name the accountant sees is the name of the group, for both flavours (openspec `agent-type-groups`).
    assert.equal(defaultInstanceName(FORMLESS), 'הצהרת הון');
    assert.equal(defaultInstanceName(CAPITAL), 'הצהרת הון');
    // Every stage the type runs reads a model, as the models tab shows it.
    const { llmStagesOfAgentType } = await import('../src/agents/shared/collectorProfile.js');
    for (const stage of llmStagesOfAgentType(FORMLESS)) assert.ok(await settings.getPurposeModel(FORMLESS, stage), stage);
  });

  test('the judge routes: an admin reads the tab and saves a mode; a bad mode and an unknown agent type are refused', async () => {
    const admin = await import('../src/api/admin.js');
    const send = async (handler: unknown, agentType: string, body?: unknown): Promise<{ status: number; body: Record<string, unknown> }> => {
      const out = { status: 200, body: {} as Record<string, unknown> };
      const res = { status: (code: number) => ((out.status = code), res), json: (value: Record<string, unknown>) => ((out.body = value), res) };
      await (handler as (req: unknown, res: unknown, next: () => void) => unknown)({ params: { agentType }, body, realUserId: 'test-admin' }, res, () => {});
      return out;
    };
    const agentType = 'annual_report_assistant';
    const before = await settings.getMessageJudgeMode(agentType);
    try {
      const read = await send(admin.adminGetAgentTypeJudge, agentType);
      assert.equal(read.status, 200);
      assert.equal(read.body['mode'], before);
      assert.deepEqual(read.body['modes'], ['off', 'record_only', 'blocking']);
      assert.deepEqual((read.body['judgments'] as { key: string }[]).map((j) => j.key), ['grounded', 'asks_open_only', 'reports_file_results']);
      assert.equal(typeof read.body['model'], 'string');

      const next = before === 'blocking' ? 'off' : 'blocking';
      const saved = await send(admin.adminSetAgentTypeJudgeMode, agentType, { mode: next });
      assert.equal(saved.status, 200);
      assert.equal(saved.body['mode'], next);
      assert.equal(await settings.getMessageJudgeMode(agentType), next);
      // The other agent type keeps its own mode.
      assert.equal((await send(admin.adminGetAgentTypeJudge, 'declaration_of_capital')).body['mode'], await settings.getMessageJudgeMode('declaration_of_capital'));

      assert.equal((await send(admin.adminSetAgentTypeJudgeMode, agentType, { mode: 'strict' })).status, 400);
      assert.equal((await send(admin.adminSetAgentTypeJudgeMode, agentType, { mode: 'off', extra: 1 })).status, 400);
      assert.equal(await settings.getMessageJudgeMode(agentType), next);
      assert.equal((await send(admin.adminGetAgentTypeJudge, 'no_such_agent_type')).status, 404);
      assert.equal((await send(admin.adminSetAgentTypeJudgeMode, 'no_such_agent_type', { mode: 'off' })).status, 404);
    } finally {
      // The mode the local database had before the test.
      await settings.saveMessageJudgeMode(agentType, before);
    }
  });

  test('the cache lifetime is per agent type, 5 minutes when nothing is saved', async () => {
    await settings.saveAnthropicCacheTtl(typeA, '1h');
    assert.equal(await settings.getAnthropicCacheTtl(typeA), '1h');
    assert.equal(await settings.getAnthropicCacheTtl(typeB), '5m');
  });
});
