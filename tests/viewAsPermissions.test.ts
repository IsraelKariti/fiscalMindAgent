import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VIEW_AS_KEYS, viewAsPermissionFor } from '../src/api/permissions/viewAsMap.js';
import { isPermissionKey } from '../src/api/permissions/catalog.js';

// What a limited admin may send while he views as an accountant (openspec
// `granular-permissions`): each request needs one permission, and a request
// the map does not know is refused.

const A = '/agents/5b0c2d6e-0000-4000-8000-000000000001';
const C = `${A}/clients/7c1d3e7f-0000-4000-8000-000000000002`;

describe('viewAsPermissionFor', () => {
  const rows: [string, string, string][] = [
    ['GET', '/agents', 'view_as.start'],
    ['GET', `${A}/events`, 'view_as.start'],
    ['GET', `${C}/events`, 'see.clients'],
    ['GET', `${A}/dashboard`, 'see.agent_dashboard'],
    ['GET', `${A}/clients`, 'see.clients'],
    ['GET', C, 'see.clients'],
    ['GET', `${C}/messages`, 'see.conversation'],
    ['GET', `${C}/files`, 'see.files'],
    ['GET', `${C}/files.zip`, 'see.files'],
    ['GET', `${C}/files/9d2e/download`, 'see.files'],
    ['GET', `${C}/files/9d2e/view`, 'see.files'],
    ['GET', `${C}/documents`, 'see.documents'],
    ['GET', `${C}/answers`, 'see.answers'],
    ['GET', `${C}/answers.pdf`, 'see.answers'],
    ['GET', '/mailbox', 'see.settings_connections'],
    ['GET', '/monday-connection', 'see.settings_connections'],
    ['GET', '/google-connection', 'see.settings_connections'],
    ['GET', '/wa-business', 'see.settings_connections'],
    ['GET', `${A}/email-sender`, 'see.settings_connections'],
    ['GET', `${A}/wa-sender`, 'see.settings_connections'],
    ['GET', '/staff', 'see.settings_staff'],
    ['GET', `${A}/client-sources/settings`, 'see.settings_client_sources'],
    ['GET', '/google-connection/url', 'ws.integrations.edit'],
    ['GET', '/monday-connection/url', 'ws.integrations.edit'],
    ['DELETE', '/monday-connection', 'ws.integrations.edit'],
    ['DELETE', '/google-connection', 'ws.integrations.edit'],
    ['GET', '/google-connection/picker', 'ws.client_sources.edit'],
    ['GET', `${A}/client-sources/monday/boards`, 'ws.client_sources.edit'],
    ['GET', `${A}/client-sources/google/spreadsheets/1AbC/meta`, 'ws.client_sources.edit'],
    ['PUT', `${A}/client-sources/settings`, 'ws.client_sources.edit'],
    ['POST', `${A}/client-sources/scan`, 'ws.client_sources.import'],
    ['POST', '/wa-business', 'ws.whatsapp_business.edit'],
    ['DELETE', '/wa-business', 'ws.whatsapp_business.edit'],
    ['POST', '/staff', 'ws.staff.edit'],
    ['DELETE', '/staff/3f', 'ws.staff.edit'],
    ['POST', `${A}/clients`, 'ws.client.add'],
    ['PATCH', C, 'ws.client.edit'],
    ['PUT', `${C}/due-date`, 'ws.client.edit'],
    ['PUT', `${C}/whatsapp`, 'ws.client.whatsapp'],
    ['DELETE', C, 'ws.client.delete'],
    ['PUT', `${C}/pause`, 'ws.conversation.pause'],
    ['POST', `${C}/send-now`, 'ws.conversation.send'],
    ['POST', `${C}/retry-send`, 'ws.conversation.send'],
    ['POST', `${C}/redraft`, 'ws.conversation.redraft'],
    ['POST', `${C}/team-questions/4a/close`, 'ws.team_question.answer'],
    ['PATCH', `${C}/documents/5b`, 'ws.documents.edit'],
    ['DELETE', `${C}/documents/5b`, 'ws.documents.edit'],
    ['POST', `${A}/clients/test`, 'ws.test_client.add'],
    ['POST', `${A}/clients/tax-advisor-backfill`, 'ws.tax_advisor.reread'],
  ];
  for (const [method, path, key] of rows) {
    it(`${method} ${path.replace(A, '/agents/:id').replace(/clients\/7c1d[^/]*/, 'clients/:id')} needs ${key}`, () => {
      assert.equal(viewAsPermissionFor(method, path), key);
    });
  }

  it('asks for the deleted clients row when the list is the deleted one', () => {
    assert.equal(viewAsPermissionFor('GET', `${A}/clients`, { deleted: '1' }), 'see.deleted_clients');
    assert.equal(viewAsPermissionFor('GET', `${A}/clients`, { deleted: '0' }), 'see.clients');
    assert.equal(viewAsPermissionFor('POST', `${A}/clients`, { deleted: '1' }), 'ws.client.add');
  });

  it('treats HEAD as GET and any letter case of the method', () => {
    assert.equal(viewAsPermissionFor('HEAD', `${C}/files/9d2e/view`), 'see.files');
    assert.equal(viewAsPermissionFor('delete', C), 'ws.client.delete');
  });

  it('refuses a request it does not know, a GET too', () => {
    assert.equal(viewAsPermissionFor('GET', `${C}/something-new`), null);
    assert.equal(viewAsPermissionFor('GET', '/a-new-account-read'), null);
    assert.equal(viewAsPermissionFor('POST', `${C}/a-new-action`), null);
    assert.equal(viewAsPermissionFor('PUT', C), null);
    assert.equal(viewAsPermissionFor('GET', `${C}/files/9d2e/view/extra`), null);
  });

  it('names only permissions of the list', () => {
    for (const key of VIEW_AS_KEYS) assert.ok(isPermissionKey(key), key);
  });
});

// Every route a signed-in person reaches outside /admin is in one of these
// four files. Each is read as text (importing one would load every agent):
// a route added later with no row in the map fails here.
describe('the routes of the workspace and of the account', () => {
  const routesOf = (file: string, router: string, prefix: string): { verb: string; path: string }[] => {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    const pattern = new RegExp(`\\b${router}\\.(get|post|put|patch|delete)\\(\\s*'([^']+)'`, 'g');
    return [...source.matchAll(pattern)].map((m) => ({ verb: m[1]!.toUpperCase(), path: prefix + m[2]!.replace(/:[A-Za-z]+/g, 'x1') }));
  };
  const all = [
    ...routesOf('api/workspace.ts', 'workspaceRouter', A),
    ...routesOf('agents/declarationOfCapital/router.ts', 'router', A),
    ...routesOf('agents/shared/clientSourcesRoutes.ts', 'router', A),
    ...routesOf('api/account.ts', 'accountRouter', ''),
  ];

  it('are found by this test (the patterns still match the files)', () => {
    assert.ok(all.length >= 48, `only ${all.length} routes found`);
    assert.ok(all.some((r) => r.verb === 'PUT' && r.path.endsWith('/clients/x1/pause')));
    assert.ok(all.some((r) => r.verb === 'POST' && r.path === '/staff'));
    assert.ok(all.some((r) => r.verb === 'POST' && r.path.endsWith('/client-sources/scan')));
  });

  it('each have a row in the map', () => {
    const missing = all.filter((r) => viewAsPermissionFor(r.verb, r.path) === null).map((r) => `${r.verb} ${r.path.replace(A, '')}`);
    assert.deepEqual(missing, []);
  });
});
