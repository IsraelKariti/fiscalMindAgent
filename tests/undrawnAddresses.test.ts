import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DATA_PAGES, pathOf } from '../src/api/analysisData/index.js';
import { PERMISSIONS } from '../src/api/permissions/catalog.js';
import { viewAsPermissionFor } from '../src/api/permissions/viewAsMap.js';
import { DRAWN_PERMISSIONS } from '../web/src/sample/drawnPermissions.js';
import { UNDRAWN_ADDRESSES } from '../web/src/sample/undrawnAddresses.js';

// The card of a permission with no picture shows the server addresses the
// permission opens. The lists are written by hand in the web app, so these
// tests compare them with the server: the routes of router.ts, the data pages
// and the map of the workspace routes.

const source = readFileSync(new URL('../src/api/router.ts', import.meta.url), 'utf8');
const adminRoutes = [...source.matchAll(/apiRouter\.(get|post|put|patch|delete)\(\s*'(\/admin[^']*)'\s*,\s*wrap\(requirePermission\(([^)]*)\)\)/gs)].map((m) => ({
  address: `${m[1]!.toUpperCase()} /api${m[2]!}`,
  keys: [...m[3]!.matchAll(/'([^']+)'/g)].map((k) => k[1]!),
}));

const undrawn = PERMISSIONS.filter((row) => !(row.key in DRAWN_PERMISSIONS)).map((row) => row.key);
const sorted = (list: readonly string[]): string[] => [...list].sort();

test('every permission with no picture has its server addresses, and no other key has', () => {
  assert.deepEqual(sorted(Object.keys(UNDRAWN_ADDRESSES)), sorted(undrawn));
  for (const key of undrawn) assert.ok(UNDRAWN_ADDRESSES[key]!.length > 0, key);
});

test('the addresses of an admin permission are the routes the server guards with its key', () => {
  for (const key of undrawn.filter((k) => !k.startsWith('ws.'))) {
    const guarded = adminRoutes.filter((route) => route.keys.includes(key)).map((route) => route.address);
    assert.deepEqual(sorted(UNDRAWN_ADDRESSES[key]!), sorted(guarded), key);
  }
});

test('the addresses of a data permission are its data pages', () => {
  for (const key of undrawn.filter((k) => k.startsWith('data.'))) {
    const pages = DATA_PAGES.filter((page) => page.permission === key).map((page) => `GET /api${pathOf(page)}`);
    assert.deepEqual(sorted(UNDRAWN_ADDRESSES[key]!), sorted(pages), key);
  }
});

test('the addresses of a workspace permission are routes that ask for its key under "view as"', () => {
  for (const key of undrawn.filter((k) => k.startsWith('ws.'))) {
    for (const address of UNDRAWN_ADDRESSES[key]!) {
      const [method, path] = address.split(' ') as [string, string];
      assert.ok(path.startsWith('/api/agents/:agentId/'), address);
      // The map sees the path as the workspace router does: without "/api", with a real id.
      assert.equal(viewAsPermissionFor(method, path.replace('/api', '').replace(/:[A-Za-z]+/g, 'x1')), key, address);
    }
  }
});
