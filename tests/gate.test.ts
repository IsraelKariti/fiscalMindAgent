import test from 'node:test';
import assert from 'node:assert/strict';
import { gateShows, sampleMark, sampleToggles } from '../web/src/agents/gateRules.js';

// openspec `visual-permissions`: the decisions of `Gate`. In the normal app a
// gate shows its element exactly when `can(key) && ...` showed it before.

const holds = (...keys: string[]) => {
  const held = new Set(keys);
  return (key: string) => held.has(key);
};
/** A viewer who is not limited by permissions (a full admin, an accountant): `can` is always true. */
const everything = () => true;

test('a gate of one permission shows its element only to a viewer who holds it', () => {
  assert.equal(gateShows(holds('accountants.add'), 'accountants.add'), true);
  assert.equal(gateShows(holds('accountants.rename'), 'accountants.add'), false);
  assert.equal(gateShows(holds(), 'accountants.add'), false);
});

test('a gate of several permissions shows its element when one of them is held', () => {
  assert.equal(gateShows(holds('wa.buy'), undefined, ['wa.assign', 'wa.buy']), true);
  assert.equal(gateShows(holds('wa.detach'), undefined, ['wa.assign', 'wa.buy']), false);
  assert.equal(gateShows(holds(), undefined, []), false);
});

test('a viewer who is not limited by permissions sees every gated element', () => {
  assert.equal(gateShows(everything, 'accountants.delete'), true);
  assert.equal(gateShows(everything, undefined, ['wa.assign', 'wa.buy']), true);
});

test('a gate that names no permission shows its element', () => {
  assert.equal(gateShows(holds(), undefined, undefined), true);
});

test('the sample marks a gate as held or not held by the person of the page', () => {
  assert.equal(sampleMark(new Set(['screen.audit']), false, 'screen.audit'), 'held');
  assert.equal(sampleMark(new Set(['screen.audit']), false, 'alerts.ack'), 'off');
});

test('the sample marks every gate as held for a full admin', () => {
  assert.equal(sampleMark(new Set(), true, 'alerts.ack'), 'held');
});

test('a gate of several permissions carries no mark in the sample', () => {
  assert.equal(sampleMark(new Set(['wa.buy']), false, undefined), 'none');
});

test('a press switches a permission only on a part, and only when the viewer may change access', () => {
  assert.equal(sampleToggles('part', true, false, 'alerts.ack'), true);
  // A tab opens; the bar above the sample switches it.
  assert.equal(sampleToggles('place', true, false, 'screen.audit'), false);
  // A viewer who only holds the permissions screen.
  assert.equal(sampleToggles('part', false, false, 'alerts.ack'), false);
  // The page of a full admin.
  assert.equal(sampleToggles('part', true, true, 'alerts.ack'), false);
  // A gate of several permissions.
  assert.equal(sampleToggles('part', true, false, undefined), false);
});
