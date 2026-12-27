import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Every route of the admin panel passes requireAdmin FIRST (openspec
// `admin-viewer-permissions`): it is the one place that tells a full admin, a
// read-only admin and everyone else apart, and that audits the changes. A new
// admin route without it would be open to every activated accountant.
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

describe('the admin routes of src/api/router.ts', () => {
  it('are found by this test (the pattern still matches the file)', () => {
    assert.ok(adminRoutes.length > 100, `only ${adminRoutes.length} admin routes found`);
    assert.ok(adminRoutes.some((r) => r.verb === 'get' && r.path === '/admin/people'));
    assert.ok(adminRoutes.some((r) => r.verb === 'put' && r.path === '/admin/users/:userId/admin-access'));
  });

  it('all start with requireAdmin', () => {
    const unguarded = adminRoutes.filter((r) => !r.handlers.startsWith('wrap(requireAdmin)'));
    assert.deepEqual(unguarded.map((r) => `${r.verb.toUpperCase()} ${r.path}`), []);
  });

  it('are the only routes under /admin: no router is mounted there', () => {
    assert.equal(/apiRouter\.use\(\s*'\/admin/.test(source), false);
  });

  it('no longer hold the two old routes that gave and took the admin right', () => {
    assert.equal(adminRoutes.some((r) => r.path.startsWith('/admin/admins')), false);
  });
});

describe('the order of the access gates', () => {
  it('runs the gate of the read-only admin right after the sign-in check and before the staff viewer', () => {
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
