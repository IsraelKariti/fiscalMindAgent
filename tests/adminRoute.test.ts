import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseHash, routeHash } from '../web/src/components/admin/routePaths.js';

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
