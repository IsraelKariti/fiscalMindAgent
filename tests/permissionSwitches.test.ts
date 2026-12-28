import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { changedRows, inListOrder, levelOf, switchOff, switchOn } from '../web/src/components/admin/permissionSwitches.js';
import { PERMISSIONS, PERMISSION_KEYS, PRESET_SEES_EVERYTHING, brokenRequires, closeUnder } from '../src/api/permissions/catalog.js';

// openspec `granular-permissions`, "Dependencies": the switches of the person
// page keep the rule the server checks, on the real list of permissions.

const on = (held: Iterable<string>, key: string) => switchOn(PERMISSIONS, new Set(held), key);
const off = (held: Iterable<string>, key: string) => switchOff(PERMISSIONS, new Set(held), key);
const sorted = (set: Iterable<string>) => [...set].sort();

describe('switching a row on', () => {
  it('switches on the row it needs', () => {
    assert.deepEqual(sorted(on([], 'site_access.route')), ['screen.site_access', 'site_access.route']);
  });

  it('the owner example: "see the conversation" brings the client list, "view as" and the accountants screen', () => {
    assert.deepEqual(sorted(on([], 'see.conversation')), ['screen.accountants', 'see.clients', 'see.conversation', 'view_as.start']);
  });

  it('an action in a workspace brings what it needs to be seen', () => {
    assert.deepEqual(sorted(on([], 'ws.client.delete')), ['screen.accountants', 'see.clients', 'view_as.start', 'ws.client.delete']);
  });

  it('a row that needs one of two screens takes the first when none is held, and keeps the one that is held', () => {
    assert.deepEqual(sorted(on([], 'wa.release')), ['screen.accountants', 'wa.release']);
    assert.deepEqual(sorted(on(['screen.twilio'], 'wa.release')), ['screen.twilio', 'wa.release']);
  });

  it('gives the same set as the server for every row of the list, and the server accepts it', () => {
    for (const key of PERMISSION_KEYS) {
      const set = on(['screen.usage'], key);
      assert.deepEqual(sorted(set), sorted(closeUnder(['screen.usage', key])), key);
      assert.deepEqual(brokenRequires(set), [], key);
    }
  });

  it('leaves the set as it is for a key the list does not know', () => {
    assert.deepEqual(sorted(on(['screen.usage'], 'no.such.row')), ['screen.usage']);
  });

  it('an analysis data row switches on no other row: it stands alone, with no screen', () => {
    assert.deepEqual(sorted(on([], 'data.documents')), ['data.documents']);
    assert.deepEqual(sorted(on(['screen.usage'], 'data.usage')), ['data.usage', 'screen.usage']);
  });
});

describe('switching a row off', () => {
  it('switches off the rows that need it, and the rows that need those', () => {
    const held = closeUnder(['accountants.add', 'ws.client.delete', 'see.files', 'screen.usage', 'settings.budget']);
    assert.deepEqual(sorted(off(held, 'screen.accountants')), ['screen.settings', 'screen.usage', 'settings.budget']);
  });

  it('keeps a row that needs one of two screens while one of them stays', () => {
    const held = ['screen.accountants', 'screen.twilio', 'wa.release'];
    assert.deepEqual(sorted(off(held, 'screen.accountants')), ['screen.twilio', 'wa.release']);
    assert.deepEqual(sorted(off(['screen.twilio', 'wa.release'], 'screen.twilio')), []);
  });

  it('touches nothing else', () => {
    assert.deepEqual(sorted(off(['screen.usage', 'screen.audit', 'alerts.ack'], 'alerts.ack')), ['screen.audit', 'screen.usage']);
  });

  it('an analysis data row takes no other row with it, so the page has nothing to warn about', () => {
    const held = ['data.usage', 'data.documents', 'screen.usage'];
    const after = off(held, 'data.documents');
    assert.deepEqual(sorted(after), ['data.usage', 'screen.usage']);
    assert.deepEqual(changedRows(PERMISSIONS, new Set(held), after), { added: [], removed: ['data.documents'] });
    for (const key of ['screen.usage', 'screen.accountants', 'view_as.start']) assert.ok(off([...PERMISSION_KEYS], key).has('data.usage'), key);
  });

  it('leaves a set the server accepts, whatever row is switched off from every row', () => {
    for (const key of PERMISSION_KEYS) assert.deepEqual(brokenRequires(off(PERMISSION_KEYS, key)), [], key);
  });
});

describe('what a save changes', () => {
  it('lists the rows given and the rows taken away, in the order of the list', () => {
    const before = new Set(['screen.usage', 'screen.accountants', 'view_as.start']);
    const after = new Set(['screen.accountants', 'see.clients', 'view_as.start', 'screen.audit']);
    assert.deepEqual(changedRows(PERMISSIONS, before, after), { added: ['screen.audit', 'see.clients'], removed: ['screen.usage'] });
    assert.deepEqual(inListOrder(PERMISSIONS, new Set(['see.clients', 'screen.audit', 'no.such.row'])), ['screen.audit', 'see.clients']);
  });

  it('the shortcut "sees everything, changes nothing" is a set the server accepts', () => {
    assert.deepEqual(brokenRequires(PRESET_SEES_EVERYTHING), []);
  });
});

describe('the access level switch', () => {
  const preset = [...PRESET_SEES_EVERYTHING];

  it('names the full level, no row at all, and exactly the rows of the shortcut', () => {
    assert.equal(levelOf(true, new Set(), preset), 'full');
    assert.equal(levelOf(true, new Set(['screen.usage']), preset), 'full');
    assert.equal(levelOf(false, new Set(), preset), 'none');
    assert.equal(levelOf(false, new Set(preset), preset), 'preset');
  });

  it('names nothing for rows chosen one by one', () => {
    assert.equal(levelOf(false, new Set(['screen.accountants']), preset), null);
    assert.equal(levelOf(false, new Set(preset.slice(1)), preset), null);
    assert.equal(levelOf(false, new Set([...preset, 'ws.client.delete']), preset), null);
    assert.equal(levelOf(false, new Set([...preset.slice(1), 'ws.client.delete']), preset), null, 'the same count, other rows');
  });
});
