import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ADMIN_TABS, AGENT_TYPE_TABS, checkHash, dashboardHash, documentHash, firstAllowedTab, functionHash, judgmentHash, parseHash, routeHash, screenPermission, sectionHash, stageHash, tabOf, toolHash } from '../web/src/components/admin/routePaths.js';
import { PERMISSIONS } from '../src/api/permissions/catalog.js';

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

// "The screen has tabs" and "Every document type card has its own address".
test('the documents tab comes after the tools tab and has its own address, with and without a document type', () => {
  assert.deepEqual([...AGENT_TYPE_TABS], ['prompt', 'variables', 'tools', 'documents', 'stages', 'checks', 'judge', 'functions', 'models', 'forms']);
  const hash = routeHash({ screen: 'agentType', agentType: 'declaration_of_capital', tab: 'documents' });
  assert.equal(hash, '#/agents/declaration_of_capital/documents');
  assert.deepEqual(parseHash(hash), { screen: 'agentType', agentType: 'declaration_of_capital', tab: 'documents' });
  // One card: the key of the document type, or `generic` for the shared instructions.
  const card = documentHash('declaration_of_capital', 'mortgage_balance');
  assert.equal(card, '#/agents/declaration_of_capital/documents/mortgage_balance');
  assert.deepEqual(parseHash(card), { screen: 'agentType', agentType: 'declaration_of_capital', tab: 'documents', section: 'mortgage_balance' });
  assert.equal(routeHash({ screen: 'agentType', agentType: 'declaration_of_capital', tab: 'documents', section: 'mortgage_balance' }), card);
  assert.equal(documentHash('annual_report_assistant', 'generic'), '#/agents/annual_report_assistant/documents/generic');
  // A document type belongs to the documents tab only: another tab drops it, and a section link is as before.
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'models', section: 'mortgage_balance' }), '#/agents/x/models');
  assert.deepEqual(parseHash('#/agents/x/prompt/goal'), { screen: 'agentType', agentType: 'x', section: 'goal' });
});

// openspec `admin-agent-type-page`, "The screen has tabs" and "Every stage card has its own address".
test('the stages tab comes after the documents tab and has its own address, with and without a stage', () => {
  assert.equal(AGENT_TYPE_TABS.indexOf('stages'), AGENT_TYPE_TABS.indexOf('documents') + 1);
  const hash = routeHash({ screen: 'agentType', agentType: 'annual_report_assistant', tab: 'stages' });
  assert.equal(hash, '#/agents/annual_report_assistant/stages');
  assert.deepEqual(parseHash(hash), { screen: 'agentType', agentType: 'annual_report_assistant', tab: 'stages' });
  // One card of the tab: the key of the stage.
  const card = stageHash('declaration_of_capital', 'file_classification');
  assert.equal(card, '#/agents/declaration_of_capital/stages/file_classification');
  assert.deepEqual(parseHash(card), { screen: 'agentType', agentType: 'declaration_of_capital', tab: 'stages', section: 'file_classification' });
  assert.equal(routeHash({ screen: 'agentType', agentType: 'declaration_of_capital', tab: 'stages', section: 'file_classification' }), card);
  // A stage belongs to the stages tab only: another tab drops it, and the other addresses are as before.
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'models', section: 'file_classification' }), '#/agents/x/models');
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'documents', section: 'mortgage_balance' }), '#/agents/x/documents/mortgage_balance');
  assert.deepEqual(parseHash('#/agents/x/documents/mortgage_balance'), { screen: 'agentType', agentType: 'x', tab: 'documents', section: 'mortgage_balance' });
  assert.deepEqual(parseHash('#/agents/x/prompt/goal'), { screen: 'agentType', agentType: 'x', section: 'goal' });
});

// openspec `admin-agent-type-page`, "The screen has tabs" and "Every function card has its own address".
// "The screen has a code checks tab" and "Every code check card has its own address".
test('the code checks tab is after the stages tab and has its own address, with a check, with a stage and with none', () => {
  assert.equal(AGENT_TYPE_TABS.indexOf('checks'), AGENT_TYPE_TABS.indexOf('stages') + 1);
  const hash = routeHash({ screen: 'agentType', agentType: 'annual_report_assistant', tab: 'checks' });
  assert.equal(hash, '#/agents/annual_report_assistant/checks');
  assert.deepEqual(parseHash(hash), { screen: 'agentType', agentType: 'annual_report_assistant', tab: 'checks' });
  // One card: the id of the check.
  const card = checkHash('declaration_of_capital', 'set_company_in_quote');
  assert.equal(card, '#/agents/declaration_of_capital/checks/set_company_in_quote');
  assert.deepEqual(parseHash(card), { screen: 'agentType', agentType: 'declaration_of_capital', tab: 'checks', section: 'set_company_in_quote' });
  assert.equal(routeHash({ screen: 'agentType', agentType: 'declaration_of_capital', tab: 'checks', section: 'set_company_in_quote' }), card);
  // One group: the key of its stage.
  const group = checkHash('annual_report_assistant', 'file_classification');
  assert.equal(group, '#/agents/annual_report_assistant/checks/file_classification');
  assert.equal(routeHash(parseHash(group)), group);
  // A check belongs to the code checks tab only: another tab drops it.
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'models', section: 'set_company_in_quote' }), '#/agents/x/models');
});

test('the judge tab comes after the code checks tab and has its own address, with and without a judgment', () => {
  assert.equal(AGENT_TYPE_TABS.indexOf('judge'), AGENT_TYPE_TABS.indexOf('checks') + 1);
  const hash = routeHash({ screen: 'agentType', agentType: 'annual_report_assistant', tab: 'judge' });
  assert.equal(hash, '#/agents/annual_report_assistant/judge');
  assert.deepEqual(parseHash(hash), { screen: 'agentType', agentType: 'annual_report_assistant', tab: 'judge' });
  // One card of the tab: the key of the judgment.
  const card = judgmentHash('declaration_of_capital', 'grounded');
  assert.equal(card, '#/agents/declaration_of_capital/judge/grounded');
  assert.deepEqual(parseHash(card), { screen: 'agentType', agentType: 'declaration_of_capital', tab: 'judge', section: 'grounded' });
  assert.equal(routeHash(parseHash(card)), card);
  // A judgment belongs to the judge tab only: another tab drops it.
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'models', section: 'grounded' }), '#/agents/x/models');
});

test('the functions tab is between the judge tab and the models tab and has its own address, with and without a function', () => {
  assert.equal(AGENT_TYPE_TABS.indexOf('functions'), AGENT_TYPE_TABS.indexOf('judge') + 1);
  assert.equal(AGENT_TYPE_TABS.indexOf('models'), AGENT_TYPE_TABS.indexOf('functions') + 1);
  const hash = routeHash({ screen: 'agentType', agentType: 'annual_report_assistant', tab: 'functions' });
  assert.equal(hash, '#/agents/annual_report_assistant/functions');
  assert.deepEqual(parseHash(hash), { screen: 'agentType', agentType: 'annual_report_assistant', tab: 'functions' });
  // One card of the tab: the name of the function. The name keeps its capital letters.
  const card = functionHash('declaration_of_capital', 'catalogLines');
  assert.equal(card, '#/agents/declaration_of_capital/functions/catalogLines');
  assert.deepEqual(parseHash(card), { screen: 'agentType', agentType: 'declaration_of_capital', tab: 'functions', section: 'catalogLines' });
  assert.equal(routeHash({ screen: 'agentType', agentType: 'declaration_of_capital', tab: 'functions', section: 'catalogLines' }), card);
  assert.equal(routeHash(parseHash(functionHash('annual_report_assistant', 'paperContext'))), '#/agents/annual_report_assistant/functions/paperContext');
  // A function belongs to the functions tab only: another tab drops it, and the other addresses are as before.
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'stages' }), '#/agents/x/stages');
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'models', section: 'catalogLines' }), '#/agents/x/models');
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'stages', section: 'file_classification' }), '#/agents/x/stages/file_classification');
  assert.deepEqual(parseHash('#/agents/x/models'), { screen: 'agentType', agentType: 'x', tab: 'models' });
});

// "The screen has tabs" and "Every tool card has its own address".
test('the tools tab is the third tab and has its own address, with and without a tool', () => {
  assert.equal(AGENT_TYPE_TABS.indexOf('tools'), AGENT_TYPE_TABS.indexOf('variables') + 1);
  assert.equal(AGENT_TYPE_TABS.indexOf('documents'), AGENT_TYPE_TABS.indexOf('tools') + 1);
  const hash = routeHash({ screen: 'agentType', agentType: 'annual_report_assistant', tab: 'tools' });
  assert.equal(hash, '#/agents/annual_report_assistant/tools');
  assert.deepEqual(parseHash(hash), { screen: 'agentType', agentType: 'annual_report_assistant', tab: 'tools' });
  // One card of the tab: the name of the tool as the request of the agent type writes it.
  const card = toolHash('declaration_of_capital', 'tie_file');
  assert.equal(card, '#/agents/declaration_of_capital/tools/tie_file');
  assert.deepEqual(parseHash(card), { screen: 'agentType', agentType: 'declaration_of_capital', tab: 'tools', section: 'tie_file' });
  assert.equal(routeHash({ screen: 'agentType', agentType: 'declaration_of_capital', tab: 'tools', section: 'tie_file' }), card);
  assert.equal(routeHash(parseHash(toolHash('annual_report_assistant', 'ask_office_team_a_question'))), '#/agents/annual_report_assistant/tools/ask_office_team_a_question');
  // A tool belongs to the tools tab only: another tab drops it.
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'models', section: 'tie_file' }), '#/agents/x/models');
  assert.equal(routeHash({ screen: 'agentType', agentType: 'x', tab: 'variables', section: 'tie_file' }), '#/agents/x/variables');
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

// openspec `model-comparison-checks`: the checks screen of a model, and its open check, each have an address.

test('the checks screen of a model has its own address, with and without an open check', () => {
  const hash = routeHash({ screen: 'compare', checks: { model: 'claude-haiku-5-5' } });
  assert.equal(hash, '#/compare/checks/claude-haiku-5-5');
  assert.deepEqual(parseHash(hash), { screen: 'compare', checks: { model: 'claude-haiku-5-5' } });
  const open = routeHash({ screen: 'compare', checks: { model: 'claude-haiku-5-5', check: 'grounded' } });
  assert.equal(open, '#/compare/checks/claude-haiku-5-5/grounded');
  assert.deepEqual(parseHash(open), { screen: 'compare', checks: { model: 'claude-haiku-5-5', check: 'grounded' } });
  // A model name with a character that an address escapes comes back as it was.
  const odd = { model: 'vendor/model one' };
  assert.deepEqual(parseHash(routeHash({ screen: 'compare', checks: odd })), { screen: 'compare', checks: odd });
  // Without a model there is no checks screen: the main screen.
  assert.deepEqual(parseHash('#/compare/checks'), { screen: 'compare' });
  // A call id still opens a call.
  assert.deepEqual(parseHash('#/compare/f956f701-9637-4b87-b619-02f338b10925'), { screen: 'compare', callId: 'f956f701-9637-4b87-b619-02f338b10925' });
});

// openspec `granular-permissions`: the permissions screen and the page of one person have their own addresses.

test('the permissions screen has its own address', () => {
  assert.equal(routeHash({ screen: 'permissions' }), '#/permissions');
  assert.deepEqual(parseHash('#/permissions'), { screen: 'permissions' });
});

test('the page of one person has its own address, under the permissions tab', () => {
  const userId = 'f956f701-9637-4b87-b619-02f338b10925';
  assert.equal(routeHash({ screen: 'person', userId }), `#/permissions/${userId}`);
  assert.deepEqual(parseHash(`#/permissions/${userId}`), { screen: 'person', userId });
  assert.equal(tabOf({ screen: 'person', userId }), 'permissions');
  assert.equal(screenPermission({ screen: 'person', userId }), 'screen.permissions');
});

// openspec `admin-dashboards`: the dashboards tab and the screen of one dashboard have their own addresses.

test('the dashboards tab has its own address', () => {
  assert.equal(routeHash({ screen: 'dashboards' }), '#/dashboards');
  assert.deepEqual(parseHash('#/dashboards'), { screen: 'dashboards' });
  assert.deepEqual(parseHash('#/dashboards/'), { screen: 'dashboards' });
  assert.equal(screenPermission({ screen: 'dashboards' }), 'screen.dashboards');
});

test('the screen of one dashboard has its own address, under the dashboards tab', () => {
  const id = '3f0c1c5e-6a0e-4c58-9d55-0b9d8c0f2a11';
  assert.equal(routeHash({ screen: 'dashboard', id }), `#/dashboards/${id}`);
  assert.equal(dashboardHash(id), `#/dashboards/${id}`);
  assert.deepEqual(parseHash(`#/dashboards/${id}`), { screen: 'dashboard', id });
  assert.equal(tabOf({ screen: 'dashboard', id }), 'dashboards');
  assert.equal(screenPermission({ screen: 'dashboard', id }), 'screen.dashboards');
});

test('the dashboards tab is the second tab of the panel', () => {
  assert.deepEqual(ADMIN_TABS.slice(0, 3).map((entry) => entry.tab), ['overview', 'dashboards', 'accountants']);
  assert.equal(firstAllowedTab((key) => key === 'screen.dashboards' || key === 'screen.settings'), 'dashboards');
});

test('every screen permission of the list opens exactly one tab, and every tab has one', () => {
  const screenKeys = PERMISSIONS.filter((p) => p.group === 'screen').map((p) => p.key).sort();
  assert.deepEqual(ADMIN_TABS.map((entry) => entry.permission).slice().sort(), screenKeys);
  assert.equal(new Set(ADMIN_TABS.map((entry) => entry.tab)).size, ADMIN_TABS.length);
});

test('a page under a tab needs the permission of that tab', () => {
  assert.equal(screenPermission({ screen: 'accountant', email: 'a@x.co' }), 'screen.accountants');
  assert.equal(screenPermission({ screen: 'agent', email: 'a@x.co', agentType: 'declaration_of_capital' }), 'screen.accountants');
  assert.equal(screenPermission({ screen: 'agentType', agentType: 'declaration_of_capital' }), 'screen.agent_types');
  assert.equal(screenPermission({ screen: 'fetchEvidence', sessionId: 's1' }), 'screen.site_access');
  assert.equal(screenPermission({ screen: 'compare' }), 'screen.model_testing');
  assert.equal(screenPermission({ screen: 'overview' }), 'screen.overview');
});

test('a person lands on the first tab he holds, in the order of the panel', () => {
  assert.equal(firstAllowedTab(() => true), 'overview');
  assert.equal(firstAllowedTab((key) => key === 'screen.twilio' || key === 'screen.settings'), 'twilio');
  assert.equal(firstAllowedTab((key) => key === 'outage.probe'), null);
});
