import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_PLACE, placeOf, readFrameMessage, readPageMessage, SIDE_HASH, sideOfHash, trustedSender } from '../web/src/sample/sampleMessages.js';
import { ADMIN_TABS, routeHash, type AdminRoute } from '../web/src/components/admin/routePaths.js';
import { PERMISSION_KEYS } from '../src/api/permissions/catalog.js';

// openspec `visual-permissions`, design decision 6: the messages between the
// page of a person and the frame of the sample, and the place of an address.

const ORIGIN = 'https://app.example';

test('a message is read only from the same site and from the expected window', () => {
  const frame = {};
  assert.equal(trustedSender({ origin: ORIGIN, source: frame }, ORIGIN, frame), true);
  assert.equal(trustedSender({ origin: 'https://evil.example', source: frame }, ORIGIN, frame), false);
  assert.equal(trustedSender({ origin: ORIGIN, source: {} }, ORIGIN, frame), false);
  // No frame yet: nothing is trusted, also not a message with no source.
  assert.equal(trustedSender({ origin: ORIGIN, source: null }, ORIGIN, null), false);
  assert.equal(trustedSender({ origin: ORIGIN, source: undefined }, ORIGIN, undefined), false);
});

test('the messages of the frame are read by their shape', () => {
  assert.deepEqual(readFrameMessage({ type: 'fm-sample-ready' }), { type: 'fm-sample-ready' });
  // A press in the sample only picks what the bar of the page speaks of: a part, or null for the open tab.
  assert.deepEqual(readFrameMessage({ type: 'fm-sample-pick', key: 'accountants.add' }), { type: 'fm-sample-pick', key: 'accountants.add' });
  assert.deepEqual(readFrameMessage({ type: 'fm-sample-pick', key: null }), { type: 'fm-sample-pick', key: null });
  // The frame has no message that gives or takes a permission.
  assert.equal(readFrameMessage({ type: 'fm-sample-toggle', key: 'accountants.add' }), null);
  assert.deepEqual(readFrameMessage({ type: 'fm-sample-place', key: 'screen.audit', side: 'admin' }), { type: 'fm-sample-place', key: 'screen.audit', side: 'admin' });
  assert.deepEqual(readFrameMessage({ type: 'fm-sample-hover', key: null }), { type: 'fm-sample-hover', key: null });
  assert.deepEqual(readFrameMessage({ type: 'fm-sample-height', height: 900 }), { type: 'fm-sample-height', height: 900 });
});

test('a message of the frame with a wrong shape is dropped', () => {
  for (const data of [
    null,
    'fm-sample-pick',
    [],
    { type: 'other' },
    { type: 'fm-sample-pick' },
    { type: 'fm-sample-pick', key: '' },
    { type: 'fm-sample-pick', key: 7 },
    { type: 'fm-sample-place', key: 'screen.audit', side: 'elsewhere' },
    { type: 'fm-sample-hover', key: 7 },
    { type: 'fm-sample-height', height: 0 },
    { type: 'fm-sample-height', height: Number.NaN },
    { type: 'fm-sample-height', height: '900' },
  ])
    assert.equal(readFrameMessage(data), null, JSON.stringify(data));
});

test('the messages of the page are read by their shape', () => {
  const state = { type: 'fm-sample-state', held: ['screen.audit'], fullAdmin: false, editable: true, names: { 'screen.audit': 'ביקורת' } };
  // The list of permissions comes with the access; a message without it, or with a wrong one, carries none.
  assert.deepEqual(readPageMessage(state), { ...state, catalog: null, picked: null });
  assert.deepEqual(readPageMessage({ ...state, catalog: 'all' }), { ...state, catalog: null, picked: null });
  const catalog = { sections: [], permissions: [], preset: [] };
  assert.deepEqual(readPageMessage({ ...state, catalog }), { ...state, catalog, picked: null });
  // The part the bar speaks of comes with the access, so the sample draws the green line on it.
  assert.deepEqual(readPageMessage({ ...state, picked: 'accountants.add' }), { ...state, catalog: null, picked: 'accountants.add' });
  assert.deepEqual(readPageMessage({ ...state, picked: 7 }), { ...state, catalog: null, picked: null });
  assert.deepEqual(readPageMessage({ type: 'fm-sample-go', hash: '#/accountants' }), { type: 'fm-sample-go', hash: '#/accountants' });
  assert.deepEqual(readPageMessage({ type: 'fm-sample-view', top: 120, height: 600 }), { type: 'fm-sample-view', top: 120, height: 600 });
});

test('a message of the page with a wrong shape is dropped', () => {
  for (const data of [
    undefined,
    { type: 'fm-sample-state', held: 'all', fullAdmin: false, editable: true, names: {} },
    { type: 'fm-sample-state', held: [1], fullAdmin: false, editable: true, names: {} },
    { type: 'fm-sample-state', held: [], fullAdmin: 'no', editable: true, names: {} },
    { type: 'fm-sample-state', held: [], fullAdmin: false, editable: true, names: { a: 1 } },
    { type: 'fm-sample-state', held: [], fullAdmin: false, editable: true },
    // "Go" moves inside the sample only: never to another page.
    { type: 'fm-sample-go', hash: 'https://evil.example' },
    { type: 'fm-sample-go', hash: '/logout' },
    { type: 'fm-sample-go', hash: 'javascript:alert(1)' },
    { type: 'fm-sample-view', top: 'x', height: 1 },
  ])
    assert.equal(readPageMessage(data), null, JSON.stringify(data));
});

test('an address belongs to the admin dashboard, or to the account of an accountant', () => {
  assert.equal(sideOfHash('#/'), 'admin');
  assert.equal(sideOfHash('#/accountants/dana%40example.com'), 'admin');
  assert.equal(sideOfHash('#/agents/declaration_of_capital'), 'admin');
  assert.equal(sideOfHash(SIDE_HASH.admin), 'admin');
  assert.equal(sideOfHash(SIDE_HASH.account), 'account');
  assert.equal(sideOfHash(`${SIDE_HASH.account}/agents/00000000-0000-4000-8000-000000000101/clients/00000000-0000-4000-8000-000000001001`), 'account');
});

test('the place of every admin address is the permission of its tab', () => {
  // One address per screen of the admin dashboard, the pages under a tab included.
  const routes: [AdminRoute, string][] = [
    [{ screen: 'overview' }, 'screen.overview'],
    [{ screen: 'accountants' }, 'screen.accountants'],
    [{ screen: 'accountant', email: 'dana@example.com' }, 'screen.accountants'],
    [{ screen: 'agent', email: 'dana@example.com', agentType: 'declaration_of_capital' }, 'screen.accountants'],
    [{ screen: 'agents' }, 'screen.agent_types'],
    [{ screen: 'agentType', agentType: 'declaration_of_capital' }, 'screen.agent_types'],
    [{ screen: 'agentType', agentType: 'declaration_of_capital', tab: 'models' }, 'screen.agent_types'],
    [{ screen: 'usage' }, 'screen.usage'],
    [{ screen: 'siteAccess' }, 'screen.site_access'],
    [{ screen: 'fetchEvidence', sessionId: 's1' }, 'screen.site_access'],
    [{ screen: 'twilio' }, 'screen.twilio'],
    [{ screen: 'versions' }, 'screen.versions'],
    [{ screen: 'fallbacks' }, 'screen.fallbacks'],
    [{ screen: 'dashboards' }, 'screen.dashboards'],
    [{ screen: 'dashboard', id: 'd1' }, 'screen.dashboards'],
    [{ screen: 'audit' }, 'screen.audit'],
    [{ screen: 'review' }, 'screen.review'],
    [{ screen: 'llmCalls' }, 'screen.llm_calls'],
    [{ screen: 'llmCalls', callId: 'c1' }, 'screen.llm_calls'],
    [{ screen: 'compare' }, 'screen.model_testing'],
    [{ screen: 'compare', callId: 'c1', runId: 'r1' }, 'screen.model_testing'],
    [{ screen: 'compare', checks: { model: 'gpt-5' } }, 'screen.model_testing'],
    [{ screen: 'llmStages' }, 'screen.llm_stages'],
    [{ screen: 'permissions' }, 'screen.permissions'],
    [{ screen: 'person', userId: 'u1' }, 'screen.permissions'],
    [{ screen: 'settings' }, 'screen.settings'],
  ];
  for (const [route, permission] of routes) assert.equal(placeOf(routeHash(route), null), permission, routeHash(route));
  // Every tab of the admin dashboard is covered, and every place is a permission of the list.
  const covered = new Set(routes.map(([, permission]) => permission));
  for (const { permission } of ADMIN_TABS) assert.ok(covered.has(permission), permission);
  for (const permission of covered) assert.ok(PERMISSION_KEYS.includes(permission), permission);
});

test('an open tab of the account does not change the place of an admin address', () => {
  assert.equal(placeOf('#/accountants', 'see.documents'), 'screen.accountants');
});

test('the place of the account is the "view as" permission until a narrower place is open', () => {
  const agent = `${SIDE_HASH.account}/agents/00000000-0000-4000-8000-000000000101`;
  assert.equal(ACCOUNT_PLACE, 'view_as.start');
  assert.ok(PERMISSION_KEYS.includes(ACCOUNT_PLACE));
  // The agents grid, one agent, its settings, one client: no tab reported yet.
  for (const hash of [SIDE_HASH.account, `${SIDE_HASH.account}/agents`, agent, `${agent}/settings`, `${agent}/clients/00000000-0000-4000-8000-000000001001`]) assert.equal(placeOf(hash, null), 'view_as.start', hash);
  // The open tab of a client, or of the account settings.
  assert.equal(placeOf(`${agent}/clients/00000000-0000-4000-8000-000000001001`, 'see.documents'), 'see.documents');
  assert.equal(placeOf(`${agent}/settings`, 'see.settings_staff'), 'see.settings_staff');
});
