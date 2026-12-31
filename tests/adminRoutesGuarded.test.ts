import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PERMISSIONS, isPermissionKey } from '../src/api/permissions/catalog.js';
import { VIEW_AS_KEYS } from '../src/api/permissions/viewAsMap.js';

// Every route of the admin panel starts with a guard of requireAdmin.ts (openspec
// `granular-permissions`): the guard names the permission the route needs, tells
// a full admin, a limited admin and everyone else apart, and audits the changes.
// A new admin route without one would be open to every activated accountant.
//
// The router file is read as text: importing it would load every agent and
// open the queues. A route is one statement `apiRouter.<verb>('<path>', ...)`.
const source = readFileSync(new URL('../src/api/router.ts', import.meta.url), 'utf8');
const routes = [...source.matchAll(/apiRouter\.(get|post|put|patch|delete|all)\(\s*'([^']+)'\s*,\s*([^;]*?)\);/gs)].map((m) => ({
  verb: m[1]!,
  path: m[2]!,
  handlers: m[3]!.replace(/\s+/g, ' '),
}));
const adminRoutes = routes.filter((r) => r.path.startsWith('/admin'));

/** The keys a guard `requirePermission('a', 'b')` names; none for the two guards that take no key. */
const keysOf = (handlers: string): string[] => {
  const guard = /^wrap\(requirePermission\(([^)]*)\)\)/.exec(handlers);
  return guard ? [...guard[1]!.matchAll(/'([^']+)'/g)].map((m) => m[1]!) : [];
};
const GUARD = /^wrap\((requirePermission\([^)]+\)|requireFullAdmin|requireAnyAdmin)\)/;

describe('the admin routes of src/api/router.ts', () => {
  it('are found by this test (the pattern still matches the file)', () => {
    assert.ok(adminRoutes.length > 100, `only ${adminRoutes.length} admin routes found`);
    assert.ok(adminRoutes.some((r) => r.verb === 'get' && r.path === '/admin/people'));
    assert.ok(adminRoutes.some((r) => r.verb === 'put' && r.path === '/admin/users/:userId/permissions'));
  });

  it('all start with a guard: a permission, any admin, or a full admin only', () => {
    const unguarded = adminRoutes.filter((r) => !GUARD.test(r.handlers));
    assert.deepEqual(unguarded.map((r) => `${r.verb.toUpperCase()} ${r.path}`), []);
  });

  it('name only permissions of the list', () => {
    const unknown = adminRoutes.flatMap((r) => keysOf(r.handlers).filter((key) => !isPermissionKey(key)).map((key) => `${r.verb.toUpperCase()} ${r.path}: ${key}`));
    assert.deepEqual(unknown, []);
  });

  it('never open a route that changes something by a permission that only shows something', () => {
    const wrong = adminRoutes
      .filter((r) => r.verb !== 'get')
      .flatMap((r) => keysOf(r.handlers).filter((key) => /^(screen|see)\./.test(key)).map((key) => `${r.verb.toUpperCase()} ${r.path}: ${key}`));
    assert.deepEqual(wrong, []);
  });

  it('open only reads by an analysis data permission: every route behind a `data.*` key is a GET with that key alone', () => {
    const behindData = adminRoutes.filter((r) => keysOf(r.handlers).some((key) => key.startsWith('data.')));
    assert.ok(behindData.length >= 8, `only ${behindData.length} routes behind a data key`);
    for (const r of behindData) {
      assert.equal(r.verb, 'get', `${r.verb.toUpperCase()} ${r.path}`);
      assert.equal(keysOf(r.handlers).length, 1, `${r.path}: a data page is opened by its own permission only`);
      assert.ok(r.path.startsWith('/admin/analysis-data/'), r.path);
    }
    for (const p of PERMISSIONS.filter((row) => row.group === 'data')) {
      assert.ok(behindData.some((r) => keysOf(r.handlers)[0] === p.key), `${p.key} opens no data page`);
    }
  });

  it('give every permission of the list a route or a row of the "view as" map: none is a row with no effect', () => {
    const used = new Set([...adminRoutes.flatMap((r) => keysOf(r.handlers)), ...VIEW_AS_KEYS]);
    // Decided inside a reply, not by a route of their own: the test clients and the cost in the client list,
    // the details and the stored form of a client, the dashboard tab of a client (drawn by the screen from
    // the messages and the documents), a client's team questions, and the kickoff link.
    const inReplies = ['see.test_clients', 'see.cost', 'see.client_details', 'see.questionnaire_form', 'see.client_dashboard', 'see.team_questions', 'ws.kickoff_link.see'];
    const unused = PERMISSIONS.map((p) => p.key).filter((key) => !used.has(key) && !inReplies.includes(key));
    assert.deepEqual(unused, []);
    for (const key of inReplies) assert.ok(isPermissionKey(key), key);
  });

  it('keep the three changes of a person access, and the status set by hand, for a full admin only', () => {
    const fullOnly = adminRoutes.filter((r) => r.handlers.startsWith('wrap(requireFullAdmin)')).map((r) => `${r.verb.toUpperCase()} ${r.path}`);
    // The status of a client set by hand is silent (openspec `manual-conversation-status`): no permission row opens it.
    assert.deepEqual(fullOnly.sort(), ['POST /admin/clients/:clientId/status', 'POST /admin/people', 'PUT /admin/users/:userId/permissions']);
    const anyAdmin = adminRoutes.filter((r) => r.handlers.startsWith('wrap(requireAnyAdmin)')).map((r) => `${r.verb.toUpperCase()} ${r.path}`);
    // The list of the data pages for analysis is open to every admin: it holds only the pages the person may read.
    assert.deepEqual(anyAdmin.sort(), ['GET /admin/analysis-data', 'GET /admin/llm-outage', 'POST /admin/impersonate/stop']);
  });

  it('are the only routes under /admin: no router is mounted there', () => {
    assert.equal(/apiRouter\.use\(\s*'\/admin/.test(source), false);
  });

  it('no longer hold the old routes that gave and took the admin right', () => {
    assert.equal(adminRoutes.some((r) => r.path.startsWith('/admin/admins')), false);
    assert.equal(adminRoutes.some((r) => r.path.endsWith('/admin-access')), false);
    assert.equal(source.includes('requireAdmin)'), false);
  });
});

describe('the order of the access gates', () => {
  it('runs the gate of the limited admin right after the sign-in check and before the staff viewer', () => {
    const at = (text: string): number => {
      const index = source.indexOf(text);
      assert.notEqual(index, -1, text);
      return index;
    };
    const auth = at('apiRouter.use(requireAuth);');
    const gate = at('apiRouter.use(adminViewerGate);');
    const staff = at('apiRouter.use(wrap(resolveStaffViewer));');
    const firstAdminRoute = at("apiRouter.get('/admin/accountants'");
    const account = at('apiRouter.use(accountRouter);');
    assert.ok(auth < gate && gate < staff && staff < firstAdminRoute && firstAdminRoute < account);
  });
});
