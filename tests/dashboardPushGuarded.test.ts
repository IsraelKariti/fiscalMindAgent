import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { permissionRow } from '../src/api/permissions/catalog.js';

// The push routes of the dashboards are the one part of the API that is not
// behind the session cookie (openspec `admin-dashboards`). They are outside
// `/admin`, so tests/adminRoutesGuarded.test.ts does not see them. This test
// does the same for them: every route starts with the ticket guard, and the
// guard names an action permission of the list.
//
// The file is read as text: a route is one statement `dashboardPushRouter.<verb>('<path>', ...)`.
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');

/** The routes of a source text. */
export function routesOf(source: string): { verb: string; path: string; handlers: string }[] {
  return [...source.matchAll(/dashboardPushRouter\.(get|post|put|patch|delete|all)\(\s*'([^']*)'\s*,\s*([^;]*?)\);/gs)].map((m) => ({
    verb: m[1]!,
    path: m[2]!,
    handlers: m[3]!.replace(/\s+/g, ' '),
  }));
}

/** The routes that do not start with the ticket guard naming an action permission of the list. */
export function unguarded(source: string): string[] {
  return routesOf(source)
    .filter((r) => {
      const guard = /^requirePushTicket\('([^']+)'\)/.exec(r.handlers);
      return !guard || permissionRow(guard[1]!)?.group !== 'action';
    })
    .map((r) => `${r.verb.toUpperCase()} ${r.path}`);
}

describe('the push routes of src/api/dashboardPush.ts', () => {
  const source = read('../src/api/dashboardPush.ts');

  it('are found by this test (the pattern still matches the file)', () => {
    assert.deepEqual(
      routesOf(source).map((r) => `${r.verb.toUpperCase()} ${r.path}`),
      ['POST /', 'PUT /:id', 'GET /:id'],
    );
  });

  it('all start with the ticket guard, naming an action permission of the list', () => {
    assert.deepEqual(unguarded(source), []);
  });

  it('name the permission of their action: create for a new dashboard, edit for the file of an existing one', () => {
    const keyOf = (verb: string): string => /^requirePushTicket\('([^']+)'\)/.exec(routesOf(source).find((r) => r.verb === verb)!.handlers)![1]!;
    assert.deepEqual([keyOf('post'), keyOf('put'), keyOf('get')], ['dashboards.create', 'dashboards.edit', 'dashboards.edit']);
  });

  it('read the body only after the guard', () => {
    for (const r of routesOf(source)) assert.ok(!/htmlBody.*requirePushTicket/.test(r.handlers), r.path);
  });

  it('fails for a route without the guard, or with a guard that names no action', () => {
    const open = "dashboardPushRouter.post('/', htmlBody, wrap(pushNewDashboard));";
    const byScreen = "dashboardPushRouter.put('/:id', requirePushTicket('screen.dashboards'), htmlBody, wrap(pushDashboardFile));";
    const unknown = "dashboardPushRouter.get('/:id', requirePushTicket('dashboards.nothing'), wrap(fetchDashboardFile));";
    assert.deepEqual(unguarded(`${open}\n${byScreen}\n${unknown}`), ['POST /', 'PUT /:id', 'GET /:id']);
  });

  it('are mounted before the sign-in gate of the API, and nothing else of the dashboards is', () => {
    const router = read('../src/api/router.ts');
    const mount = router.indexOf("apiRouter.use('/dashboard-push', dashboardPushRouter);");
    assert.ok(mount > 0 && mount < router.indexOf('apiRouter.use(requireAuth);'));
    assert.ok(router.indexOf("'/admin/dashboards'") > router.indexOf('apiRouter.use(requireAuth);'));
  });
});
