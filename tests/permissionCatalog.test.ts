import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PERMISSIONS,
  PERMISSION_KEYS,
  PERMISSION_SECTIONS,
  PRESET_SEES_EVERYTHING,
  brokenRequires,
  closeUnder,
  isPermissionKey,
  permissionRow,
} from '../src/api/permissions/catalog.js';
import { adminLevelOf } from '../src/api/adminLevel.js';

// The list of admin permissions (openspec `granular-permissions`). The keys
// are stored in user_permissions, so the list may grow and a key never changes.

const PREFIX: Record<string, string> = { screen: 'screen.', view_as: 'view_as.', see: 'see.', workspace: 'ws.' };

describe('the permission catalog', () => {
  it('has the 91 rows of the spec, each key once', () => {
    assert.equal(PERMISSIONS.length, 91);
    assert.equal(new Set(PERMISSION_KEYS).size, 91);
    const count = (group: string): number => PERMISSIONS.filter((p) => p.group === group).length;
    assert.deepEqual([count('screen'), count('view_as'), count('see'), count('workspace'), count('action')], [15, 1, 21, 17, 37]);
  });

  it('names every key by its group', () => {
    for (const p of PERMISSIONS) {
      const prefix = PREFIX[p.group];
      if (prefix) assert.ok(p.key.startsWith(prefix), p.key);
      else assert.ok(!Object.values(PREFIX).some((other) => p.key.startsWith(other)), p.key);
      assert.match(p.key, /^[a-z_]+(\.[a-z_]+)+$/, p.key);
    }
  });

  it('gives every row a Hebrew name, a Hebrew sentence and a card that exists', () => {
    const sections = new Set<string>(PERMISSION_SECTIONS.map((s) => s.id));
    for (const p of PERMISSIONS) {
      assert.match(p.nameHe, /[\u0590-\u05FF]/, p.key);
      assert.match(p.doesHe, /[\u0590-\u05FF]/, p.key);
      assert.ok(sections.has(p.section), `${p.key}: ${p.section}`);
    }
    for (const section of PERMISSION_SECTIONS) {
      assert.ok(PERMISSIONS.some((p) => p.section === section.id), `no row in ${section.id}`);
    }
  });

  it('needs only rows of the list', () => {
    for (const p of PERMISSIONS) {
      for (const key of [...p.requires, ...(p.requiresAny ?? [])]) assert.ok(isPermissionKey(key), `${p.key} needs ${key}`);
    }
  });

  it('ties every action of the dashboard to its screen, except the one on every screen', () => {
    for (const p of PERMISSIONS.filter((row) => row.group === 'action')) {
      if (p.key === 'outage.probe') {
        assert.deepEqual([p.requires, p.requiresAny], [[], undefined]);
        continue;
      }
      const needed = [...p.requires, ...(p.requiresAny ?? [])];
      assert.ok(needed.length > 0 && needed.every((key) => permissionRow(key)?.group === 'screen'), p.key);
    }
    assert.deepEqual(permissionRow('wa.release')?.requiresAny, ['screen.accountants', 'screen.twilio']);
  });

  it('puts every reading row and every workspace row under "view as", and "view as" under the accountants screen', () => {
    assert.deepEqual(permissionRow('view_as.start')?.requires, ['screen.accountants']);
    for (const p of PERMISSIONS.filter((row) => row.group === 'see' || row.group === 'workspace')) {
      assert.ok(closeUnder([p.key]).includes('view_as.start'), p.key);
    }
    for (const p of PERMISSIONS.filter((row) => row.group === 'workspace')) {
      assert.ok(p.requires.length === 1 && permissionRow(p.requires[0]!)?.group === 'see', p.key);
    }
  });

  it('keeps the rules of the spec between the reading rows', () => {
    const needs = (key: string): readonly string[] => permissionRow(key)!.requires;
    for (const key of ['see.client_details', 'see.conversation', 'see.files', 'see.documents', 'see.team_questions', 'see.answers']) {
      assert.deepEqual(needs(key), ['see.clients'], key);
    }
    for (const key of ['see.questionnaire_form', 'see.test_clients', 'see.deleted_clients', 'see.cost']) assert.deepEqual(needs(key), ['see.clients'], key);
    assert.deepEqual(needs('see.llm_calls'), ['see.conversation']);
    assert.deepEqual(needs('see.code_steps'), ['see.conversation']);
    assert.deepEqual(needs('see.fetch_evidence'), ['see.code_steps']);
    assert.deepEqual(needs('see.client_dashboard'), ['see.conversation', 'see.documents']);
    assert.deepEqual(needs('ws.client.delete'), ['see.clients']);
    assert.deepEqual(needs('ws.conversation.pause'), ['see.conversation']);
    assert.deepEqual(needs('ws.staff.edit'), ['see.settings_staff']);
  });
});

describe('closeUnder', () => {
  it('switches on what a row needs, and what that needs', () => {
    assert.deepEqual(closeUnder(['ws.client.delete']), ['screen.accountants', 'view_as.start', 'see.clients', 'ws.client.delete']);
    assert.deepEqual(closeUnder(['site_access.route']), ['screen.site_access', 'site_access.route']);
    assert.deepEqual(closeUnder(['see.conversation']), ['screen.accountants', 'view_as.start', 'see.clients', 'see.conversation']);
  });

  it('takes the first of "any of" only when none is held', () => {
    assert.deepEqual(closeUnder(['wa.release']), ['screen.accountants', 'wa.release']);
    assert.deepEqual(closeUnder(['screen.twilio', 'wa.release']), ['screen.twilio', 'wa.release']);
  });

  it('drops a key the list does not know, and returns the order of the list', () => {
    assert.deepEqual(closeUnder(['outage.probe', 'no.such.row', 'screen.overview']), ['screen.overview', 'outage.probe']);
  });

  it('never leaves a broken set, for any single row', () => {
    for (const key of PERMISSION_KEYS) assert.deepEqual(brokenRequires(closeUnder([key])), [], key);
  });
});

describe('brokenRequires', () => {
  it('names the rows whose needed row is missing', () => {
    assert.deepEqual(brokenRequires(['ws.client.delete']), ['ws.client.delete']);
    assert.deepEqual(brokenRequires(['view_as.start', 'see.clients', 'screen.accountants']), []);
    assert.deepEqual(brokenRequires(['see.clients', 'screen.accountants']), ['see.clients']);
    assert.deepEqual(brokenRequires(['wa.release']), ['wa.release']);
    assert.deepEqual(brokenRequires(['wa.release', 'screen.twilio']), []);
    assert.deepEqual(brokenRequires([]), []);
  });
});

describe('the shortcut "sees everything, changes nothing"', () => {
  it('is every screen, "view as" and every reading row, and no action', () => {
    assert.equal(PRESET_SEES_EVERYTHING.length, 37);
    for (const key of PRESET_SEES_EVERYTHING) assert.ok(['screen', 'view_as', 'see'].includes(permissionRow(key)!.group), key);
    assert.deepEqual(brokenRequires(PRESET_SEES_EVERYTHING), []);
  });

  it('is what migration 117 gives to a read-only admin', () => {
    const sql = readFileSync(new URL('../migrations/117_user_permissions.sql', import.meta.url), 'utf8');
    const list = sql.slice(sql.indexOf('unnest(ARRAY['), sql.indexOf(']) AS p'));
    const keys = [...list.matchAll(/'([a-z_.]+)'/g)].map((m) => m[1]!);
    assert.deepEqual(keys, [...PRESET_SEES_EVERYTHING]);
  });
});

describe('the admin level of a person', () => {
  it('is full for a full admin, limited with at least one row, none otherwise', () => {
    assert.equal(adminLevelOf({ isAdmin: true, permissions: [] }), 'full');
    assert.equal(adminLevelOf({ isAdmin: true, permissions: ['screen.usage'] }), 'full');
    assert.equal(adminLevelOf({ isAdmin: false, permissions: ['screen.usage'] }), 'limited');
    assert.equal(adminLevelOf({ isAdmin: false, permissions: [] }), 'none');
    assert.equal(adminLevelOf(null), 'none');
  });
});
