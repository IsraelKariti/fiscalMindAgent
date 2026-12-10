import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { backupConflict, LLM_MODEL_OPTIONS, providerForModel } from '../src/llm/modelCatalog.js';

// openspec `llm-model-settings`: a stage's backup model must be served by a
// different provider than its primary — the pure rule the admin routes and
// resolveBackupModel both apply.

test('a backup on the same provider as the primary conflicts', () => {
  assert.equal(backupConflict('gemini-3.7-flash', 'gemini-2.5-flash'), true);
  assert.equal(backupConflict('gpt-6-astra', 'gpt-5.5'), true);
  assert.equal(backupConflict('claude-opus-5', 'claude-sonnet-5'), true);
  assert.equal(backupConflict('gemini-3.7-flash', 'gemini-3.7-flash'), true);
});

test('a backup on another provider does not conflict', () => {
  assert.equal(backupConflict('gemini-3.7-flash', 'gpt-6-astra'), false);
  assert.equal(backupConflict('gemini-3.7-flash', 'claude-opus-5'), false);
  assert.equal(backupConflict('gpt-6-astra', 'claude-sonnet-5'), false);
  assert.equal(backupConflict('claude-opus-5', 'gemini-2.5-flash'), false);
});

test('every catalog model has a provider, so every pair is decidable', () => {
  for (const m of LLM_MODEL_OPTIONS) assert.ok(['gemini', 'openai', 'anthropic'].includes(providerForModel(m)), m);
});

// openspec `agent-type-model-settings`: each agent type has its own models, so
// the settings keys carry the agent type, and a call finds its agent type from
// its instance.

test('the settings keys of two agent types differ for the same stage', async () => {
  const { purposeModelSettingKey, purposeBackupSettingKey, anthropicCacheTtlSettingKey } = await import('../src/llm/modelSettings.js');
  assert.equal(purposeModelSettingKey('declaration_of_capital', 'planner'), 'llm_model:declaration_of_capital:planner');
  assert.equal(purposeModelSettingKey('annual_report_assistant', 'planner'), 'llm_model:annual_report_assistant:planner');
  assert.equal(purposeBackupSettingKey('annual_report_assistant', 'file_classification'), 'llm_backup_model:annual_report_assistant:file_classification');
  assert.equal(anthropicCacheTtlSettingKey('annual_report_assistant'), 'anthropic_cache_ttl:annual_report_assistant');
});

test('a call with no agent type has no backup and the default cache lifetime, without reading a setting', async () => {
  const { resolveBackupModel, getAnthropicCacheTtl, DEFAULT_CACHE_TTL } = await import('../src/llm/modelSettings.js');
  assert.equal(await resolveBackupModel('planner', 'gpt-6-astra', null), null);
  assert.equal(await getAnthropicCacheTtl(null), DEFAULT_CACHE_TTL);
});

test('the agent type of an instance is looked up once and then remembered', async () => {
  const { agentTypeOfInstance } = await import('../src/llm/modelSettings.js');
  let lookups = 0;
  const lookup = async (id: string) => {
    lookups += 1;
    return id === 'inst-ar' ? 'annual_report_assistant' : null;
  };
  assert.equal(await agentTypeOfInstance(null, lookup), null);
  assert.equal(await agentTypeOfInstance('inst-ar', lookup), 'annual_report_assistant');
  assert.equal(await agentTypeOfInstance('inst-ar', lookup), 'annual_report_assistant');
  assert.equal(lookups, 1);
  // An unknown instance is not remembered: it is looked up again.
  assert.equal(await agentTypeOfInstance('inst-none', lookup), null);
  assert.equal(await agentTypeOfInstance('inst-none', lookup), null);
  assert.equal(lookups, 3);
});

test('the stages of an agent type: the annual report agent has no questionnaire mapping stage', async () => {
  const { llmStagesOfAgentType } = await import('../src/agents/shared/collectorProfile.js');
  assert.ok(llmStagesOfAgentType('declaration_of_capital').includes('questionnaire_schema_mapping'));
  assert.ok(!llmStagesOfAgentType('annual_report_assistant').includes('questionnaire_schema_mapping'));
  assert.ok(llmStagesOfAgentType('annual_report_assistant').includes('planner'));
});
