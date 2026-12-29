import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DRAWN_PERMISSIONS, isDrawn, undrawnRows } from '../web/src/sample/drawnPermissions.js';
import { PERMISSIONS, PERMISSION_KEYS } from '../src/api/permissions/catalog.js';

// openspec `visual-permissions`, design decision 8: the list of the permissions
// the sample of the app draws. The page of a person shows a listed permission
// in the sample and every other one as a row of the box, so a wrong entry
// would hide a permission from both. `npm run check:permission-sample` checks
// in a browser that each listed part is really shown.

const WEB_SRC = fileURLToPath(new URL('../web/src', import.meta.url));

/** Every line of the screens (not of the sample's own files) that names a permission of a `Gate` or of a tab table. */
function permissionLines(): string[] {
  const lines: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        if (name !== 'sample') walk(path);
      } else if (/\.tsx?$/.test(name)) {
        for (const line of readFileSync(path, 'utf8').split('\n')) if (/\bpermission\b/.test(line)) lines.push(line);
      }
    }
  };
  walk(WEB_SRC);
  return lines;
}

test('every drawn permission is a permission of the list', () => {
  for (const key of Object.keys(DRAWN_PERMISSIONS)) assert.ok(PERMISSION_KEYS.includes(key), `${key} is not in the list of permissions`);
});

test('no analysis data permission is drawn: they open no screen', () => {
  for (const key of Object.keys(DRAWN_PERMISSIONS)) assert.ok(!key.startsWith('data.'), key);
  for (const row of PERMISSIONS) if (row.group === 'data') assert.equal(isDrawn(row.key), false, row.key);
});

test('every drawn permission is the permission of a Gate or of a tab table of the screens', () => {
  const lines = permissionLines();
  for (const key of Object.keys(DRAWN_PERMISSIONS)) {
    const named = lines.some((line) => line.includes(`"${key}"`) || line.includes(`'${key}'`));
    assert.ok(named, `${key} is listed as drawn, and no Gate or tab table of web/src names it`);
  }
});

test('every drawn permission has an address of the sample, and the places to open first are permissions', () => {
  for (const [key, drawn] of Object.entries(DRAWN_PERMISSIONS)) {
    assert.match(drawn.hash, /^#\//, key);
    for (const place of drawn.open ?? []) assert.ok(PERMISSION_KEYS.includes(place), `${key}: ${place}`);
  }
});

test('the box holds every permission the sample does not draw, in the order of the list', () => {
  const box = undrawnRows(PERMISSIONS).map((row) => row.key);
  assert.deepEqual(box, PERMISSION_KEYS.filter((key) => !isDrawn(key)));
  // Each permission is in exactly one of the two.
  assert.equal(box.length + Object.keys(DRAWN_PERMISSIONS).length, PERMISSIONS.length);
});

test('the four analysis data permissions are rows of the box', () => {
  const box = new Set(undrawnRows(PERMISSIONS).map((row) => row.key));
  for (const key of ['data.usage', 'data.clients', 'data.documents', 'data.downloads']) assert.ok(box.has(key), key);
});

test('a permission that is added to the list later is a row of the box', () => {
  const rows = [...PERMISSIONS.map((row) => ({ key: row.key })), { key: 'future.new_action' }];
  assert.ok(undrawnRows(rows).some((row) => row.key === 'future.new_action'));
  assert.equal(isDrawn('future.new_action'), false);
  // A name of an object method is not a permission.
  assert.equal(isDrawn('constructor'), false);
  assert.equal(isDrawn('toString'), false);
});
