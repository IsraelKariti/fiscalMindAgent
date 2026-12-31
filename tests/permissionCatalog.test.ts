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

// The list of admin permissions (openspec `admin-permissions`). The keys
// are stored in user_permissions, so the list may grow and a key never changes.

const PREFIX: Record<string, string> = { screen: 'screen.', view_as: 'view_as.', see: 'see.', data: 'data.', workspace: 'ws.' };

/** The keys a migration gives, read from its SQL: the list between two marks of the file. */
const keysBetween = (file: string, from: string, to: string): string[] => {
  const sql = readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8');
  const start = sql.indexOf(from);
  const end = sql.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `${file}: the list between "${from}" and "${to}" was not found`);
  return [...sql.slice(start, end).matchAll(/'([a-z_.]+)'/g)].map((m) => m[1]!);
};

describe('the permission catalog', () => {
  it('has the 97 rows of the spec, each key once', () => {
    assert.equal(PERMISSIONS.length, 97);
    assert.equal(new Set(PERMISSION_KEYS).size, 97);
    const count = (group: string): number => PERMISSIONS.filter((p) => p.group === group).length;
    assert.deepEqual([count('screen'), count('view_as'), count('see'), count('data'), count('workspace'), count('action')], [16, 1, 21, 4, 17, 38]);
  });

  it('gives the analysis data rows no row they need: each stands alone, and opens no screen', () => {
    const data = PERMISSIONS.filter((p) => p.group === 'data');
    assert.deepEqual(data.map((p) => p.key), ['data.usage', 'data.clients', 'data.documents', 'data.downloads']);
    for (const p of data) {
      assert.deepEqual([p.requires, p.requiresAny], [[], undefined], p.key);
      assert.equal(p.section, 'data', p.key);
      assert.deepEqual(closeUnder([p.key]), [p.key], p.key);
    }
    // No other row needs a data row either: switching one off takes nothing with it.
    for (const p of PERMISSIONS) {
      for (const key of [...p.requires, ...(p.requiresAny ?? [])]) assert.notEqual(permissionRow(key)?.group, 'data', `${p.key} needs ${key}`);
    }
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

  it('holds one action row of the dashboards: a person changes only the dashboards he created (openspec `dashboards-own-only`)', () => {
    const rows = PERMISSIONS.filter((row) => row.key.startsWith('dashboards.') || row.section === 'act_dashboards');
    assert.deepEqual(rows.map((row) => row.key), ['dashboards.create']);
    assert.deepEqual([rows[0]!.group, rows[0]!.requires], ['action', ['screen.dashboards']]);
    // The two rows "replace any dashboard" and "delete any dashboard" are gone: a stored one gives nothing.
    for (const key of ['dashboards.edit', 'dashboards.delete']) assert.equal(isPermissionKey(key), false, key);
    assert.deepEqual(closeUnder(['dashboards.create', 'dashboards.edit', 'dashboards.delete']), ['screen.dashboards', 'dashboards.create']);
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
  it('is every screen, "view as", every reading row and every analysis data row, and no action', () => {
    assert.equal(PRESET_SEES_EVERYTHING.length, 42);
    for (const key of PRESET_SEES_EVERYTHING) assert.ok(['screen', 'view_as', 'see', 'data'].includes(permissionRow(key)!.group), key);
    for (const p of PERMISSIONS.filter((row) => row.group === 'data')) assert.ok(PRESET_SEES_EVERYTHING.includes(p.key), p.key);
    assert.deepEqual(brokenRequires(PRESET_SEES_EVERYTHING), []);
  });

  it('is what migrations 117 and 118 give, and the dashboards screen that came later and no migration gives', () => {
    const from117 = keysBetween('117_user_permissions.sql', 'unnest(ARRAY[', ']) AS p');
    const from118 = keysBetween('118_analysis_data_permissions.sql', 'unnest(ARRAY[', ']) AS p');
    assert.equal(from117.length, 37);
    assert.deepEqual(from118, ['data.usage', 'data.clients', 'data.documents', 'data.downloads']);
    // `screen.dashboards` (openspec `admin-dashboards`) is part of the shortcut, and no migration gave it to anyone.
    assert.deepEqual([...from117, ...from118], PRESET_SEES_EVERYTHING.filter((key) => key !== 'screen.dashboards'));
  });

  it('migration 118 gives the new rows to a person who holds exactly the 37 rows of migration 117', () => {
    const holder = keysBetween('118_analysis_data_permissions.sql', 'permission = ANY (ARRAY[', ']::text[])');
    assert.deepEqual(holder, keysBetween('117_user_permissions.sql', 'unnest(ARRAY[', ']) AS p'));
    const sql = readFileSync(new URL('../migrations/118_analysis_data_permissions.sql', import.meta.url), 'utf8');
    assert.match(sql, /HAVING count\(\*\) = 37/);
  });
});

describe('the admin level of a person', () => {
  it('is full for a full admin, limited for a person who was made an admin, none otherwise', () => {
    assert.equal(adminLevelOf({ isAdmin: true, isLimitedAdmin: false }), 'full');
    assert.equal(adminLevelOf({ isAdmin: false, isLimitedAdmin: true }), 'limited', 'with rows or with none: the rows do not decide');
    assert.equal(adminLevelOf({ isAdmin: false, isLimitedAdmin: false }), 'none');
    assert.equal(adminLevelOf(null), 'none');
  });
});
