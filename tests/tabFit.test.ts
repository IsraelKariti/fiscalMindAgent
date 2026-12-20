import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { fitTabs } from '../web/src/components/tabFit.js';

// Which tabs fit on the workspace top line (openspec `agent-switcher`).

const base = { moreWidth: 30, gap: 4 };

test('every tab shows when all of them fit without the arrow', () => {
  // 3 tabs of 100 + 2 gaps of 4 = 308.
  assert.deepEqual(fitTabs({ ...base, widths: [100, 100, 100], available: 308, activeIndex: 0 }), [0, 1, 2]);
});

test('no tabs: nothing to show', () => {
  assert.deepEqual(fitTabs({ ...base, widths: [], available: 0, activeIndex: -1 }), []);
});

test('tabs that do not fit next to the arrow are hidden, in order', () => {
  // Budget for tabs = 250 - 30 - 4 = 216: two tabs (204) fit, the third does not.
  assert.deepEqual(fitTabs({ ...base, widths: [100, 100, 100, 100], available: 250, activeIndex: 0 }), [0, 1]);
});

test('one pixel short of fitting all: the arrow takes room, so more than one tab can drop', () => {
  // All four need 412; with 411 the arrow leaves 377 → three tabs (308) fit.
  assert.deepEqual(fitTabs({ ...base, widths: [100, 100, 100, 100], available: 411, activeIndex: 0 }), [0, 1, 2]);
  // With 330 the arrow leaves 296 → only two tabs (204) fit.
  assert.deepEqual(fitTabs({ ...base, widths: [100, 100, 100, 100], available: 330, activeIndex: 0 }), [0, 1]);
});

test('a hidden open tab takes the last visible place', () => {
  // Visible run is [0, 1]; open tab 3 replaces tab 1.
  assert.deepEqual(fitTabs({ ...base, widths: [100, 100, 100, 100], available: 250, activeIndex: 3 }), [0, 3]);
});

test('a hidden open tab that fits next to the whole run pushes nobody out', () => {
  // Budget 216: [0, 1] use 204; tab 2 (150) does not fit, open tab 3 (8) does.
  assert.deepEqual(fitTabs({ ...base, widths: [100, 100, 150, 8], available: 250, activeIndex: 3 }), [0, 1, 3]);
});

test('a wide open tab pushes out more than one tab', () => {
  // Budget 216: open tab 3 is 180, so only it fits next to nothing else.
  assert.deepEqual(fitTabs({ ...base, widths: [100, 100, 100, 180], available: 250, activeIndex: 3 }), [3]);
});

test('the open tab stays visible even when nothing fits', () => {
  assert.deepEqual(fitTabs({ ...base, widths: [100, 100, 100], available: 60, activeIndex: 1 }), [1]);
});

test('no open tab and no room: every tab goes into the list', () => {
  assert.deepEqual(fitTabs({ ...base, widths: [100, 100, 100], available: 60, activeIndex: -1 }), []);
});

test('the visible tabs keep the tab order', () => {
  const visible = fitTabs({ ...base, widths: [80, 80, 80, 80, 80, 80], available: 300, activeIndex: 5 });
  assert.deepEqual(visible, [...visible].sort((a, b) => a - b));
  assert.ok(visible.includes(5));
});
