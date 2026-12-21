import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseHash, routeHash, sectionHash } from '../web/src/components/admin/routePaths.js';

// openspec `agent-type-model-settings`: the open tab of the agent type screen is part of the address.

test('the agent type screen opens on the prompt tab, with no tab in the address', () => {
  assert.deepEqual(parseHash('#/agents/declaration_of_capital'), { screen: 'agentType', agentType: 'declaration_of_capital' });
  assert.equal(routeHash({ screen: 'agentType', agentType: 'declaration_of_capital' }), '#/agents/declaration_of_capital');
  assert.equal(routeHash({ screen: 'agentType', agentType: 'declaration_of_capital', tab: 'prompt' }), '#/agents/declaration_of_capital');
});

test('the models tab has its own address, and a refresh lands on it', () => {
  const hash = routeHash({ screen: 'agentType', agentType: 'annual_report_assistant', tab: 'models' });
  assert.equal(hash, '#/agents/annual_report_assistant/models');
  assert.deepEqual(parseHash(hash), { screen: 'agentType', agentType: 'annual_report_assistant', tab: 'models' });
});

// openspec `admin-agent-type-page`, "Every section has its own address".

test('the forms tab has its own address (openspec `whatsapp-question-forms`)', () => {
  const hash = routeHash({ screen: 'agentType', agentType: 'annual_report_assistant', tab: 'forms' });
  assert.equal(hash, '#/agents/annual_report_assistant/forms');
  assert.deepEqual(parseHash(hash), { screen: 'agentType', agentType: 'annual_report_assistant', tab: 'forms' });
});

test('a section of the system instructions has its own address on the prompt tab', () => {
  const hash = sectionHash('declaration_of_capital', 'goal');
  assert.equal(hash, '#/agents/declaration_of_capital/prompt/goal');
  assert.deepEqual(parseHash(hash), { screen: 'agentType', agentType: 'declaration_of_capital', section: 'goal' });
  assert.equal(routeHash({ screen: 'agentType', agentType: 'declaration_of_capital', section: 'goal' }), hash);
  assert.equal(routeHash({ screen: 'agentType', agentType: 'annual_report_assistant', tab: 'prompt', section: 'scheduling_contract' }), '#/agents/annual_report_assistant/prompt/scheduling_contract');
});

test('an address with no section id, and the models tab, are read as before', () => {
  assert.deepEqual(parseHash('#/agents/declaration_of_capital/prompt'), { screen: 'agentType', agentType: 'declaration_of_capital' });
  assert.deepEqual(parseHash('#/agents/x/models'), { screen: 'agentType', agentType: 'x', tab: 'models' });
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'models', section: 'goal' }), '#/agents/x/models');
});

// openspec `admin-agent-type-page`, "The screen has tabs".
test('the variables tab has its own address, and a refresh lands on it', () => {
  const hash = routeHash({ screen: 'agentType', agentType: 'declaration_of_capital', tab: 'variables' });
  assert.equal(hash, '#/agents/declaration_of_capital/variables');
  assert.deepEqual(parseHash(hash), { screen: 'agentType', agentType: 'declaration_of_capital', tab: 'variables' });
  // A section belongs to the prompt tab only.
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'variables', section: 'goal' }), '#/agents/x/variables');
});

// "The RUN CONTEXT block is a fixed text with variables": the block shares the section address.
test('the RUN CONTEXT block has an address on the prompt tab', () => {
  const hash = sectionHash('annual_report_assistant', 'run_context');
  assert.equal(hash, '#/agents/annual_report_assistant/prompt/run_context');
  assert.deepEqual(parseHash(hash), { screen: 'agentType', agentType: 'annual_report_assistant', section: 'run_context' });
});

// openspec `admin-model-comparison`: the model comparison screen and a loaded call each have an address.

test('the model comparison screen has its own address, with and without a call', () => {
  assert.deepEqual(parseHash('#/compare'), { screen: 'compare' });
  assert.equal(routeHash({ screen: 'compare' }), '#/compare');
  const hash = routeHash({ screen: 'compare', callId: 'f956f701-9637-4b87-b619-02f338b10925' });
  assert.equal(hash, '#/compare/f956f701-9637-4b87-b619-02f338b10925');
  assert.deepEqual(parseHash(hash), { screen: 'compare', callId: 'f956f701-9637-4b87-b619-02f338b10925' });
  // A saved run has its own address under its call.
  const runHash = routeHash({ screen: 'compare', callId: 'f956f701-9637-4b87-b619-02f338b10925', runId: '0b6f3c1e-2d4a-4f5b-9c7d-8e1a2b3c4d5e' });
  assert.equal(runHash, '#/compare/f956f701-9637-4b87-b619-02f338b10925/0b6f3c1e-2d4a-4f5b-9c7d-8e1a2b3c4d5e');
  assert.deepEqual(parseHash(runHash), { screen: 'compare', callId: 'f956f701-9637-4b87-b619-02f338b10925', runId: '0b6f3c1e-2d4a-4f5b-9c7d-8e1a2b3c4d5e' });
});

// openspec `model-comparison-checks`: the checks screen of a model pair, and its open check, each have an address.

test('the checks screen of a model pair has its own address, with and without an open check', () => {
  const pair = { fromModel: 'claude-sonnet-5-5', model: 'claude-haiku-5-5' };
  const hash = routeHash({ screen: 'compare', pair });
  assert.equal(hash, '#/compare/checks/claude-sonnet-5-5/claude-haiku-5-5');
  assert.deepEqual(parseHash(hash), { screen: 'compare', pair });
  const open = routeHash({ screen: 'compare', pair: { ...pair, check: 'grounded' } });
  assert.equal(open, '#/compare/checks/claude-sonnet-5-5/claude-haiku-5-5/grounded');
  assert.deepEqual(parseHash(open), { screen: 'compare', pair: { ...pair, check: 'grounded' } });
  // A model name with a character that an address escapes comes back as it was.
  const odd = { fromModel: 'gpt-5.5', model: 'vendor/model one' };
  assert.deepEqual(parseHash(routeHash({ screen: 'compare', pair: odd })), { screen: 'compare', pair: odd });
  // Without both models there is no pair: the main screen.
  assert.deepEqual(parseHash('#/compare/checks'), { screen: 'compare' });
  assert.deepEqual(parseHash('#/compare/checks/claude-sonnet-5-5'), { screen: 'compare' });
  // A call id still opens a call.
  assert.deepEqual(parseHash('#/compare/f956f701-9637-4b87-b619-02f338b10925'), { screen: 'compare', callId: 'f956f701-9637-4b87-b619-02f338b10925' });
});
