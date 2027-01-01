import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { scrollTopToShowRow } from '../web/src/components/rowIntoView.js';

// openspec `client-list-order`: the row of the open client is shown when the client is opened.
// A list 400 px high with rows of 50 px: the visible part holds 8 rows.

test('a fully visible row does not move the list', () => {
  assert.equal(scrollTopToShowRow({ scrollTop: 0, height: 400 }, { top: 100, height: 50 }), null);
  assert.equal(scrollTopToShowRow({ scrollTop: 300, height: 400 }, { top: 300, height: 50 }), null);
  assert.equal(scrollTopToShowRow({ scrollTop: 300, height: 400 }, { top: 650, height: 50 }), null);
});

test('a row below the visible part is brought to the middle', () => {
  // The row of the 41st client: its top is 2000. The middle leaves 175 px above it.
  assert.equal(scrollTopToShowRow({ scrollTop: 0, height: 400 }, { top: 2000, height: 50 }), 1825);
});

test('a row above the visible part is brought to the middle', () => {
  assert.equal(scrollTopToShowRow({ scrollTop: 3000, height: 400 }, { top: 2000, height: 50 }), 1825);
});

test('a row cut by the lower edge moves the list', () => {
  assert.equal(scrollTopToShowRow({ scrollTop: 0, height: 400 }, { top: 380, height: 50 }), 205);
});

test('a row cut by the upper edge moves the list', () => {
  assert.equal(scrollTopToShowRow({ scrollTop: 1000, height: 400 }, { top: 980, height: 50 }), 805);
});

test('a row near the top of the list never gives a value below 0', () => {
  assert.equal(scrollTopToShowRow({ scrollTop: 600, height: 400 }, { top: 50, height: 50 }), 0);
  assert.equal(scrollTopToShowRow({ scrollTop: 20, height: 400 }, { top: 0, height: 50 }), 0);
});

test('a measure that misses an edge by less than a pixel counts as fully visible', () => {
  assert.equal(scrollTopToShowRow({ scrollTop: 100.4, height: 400 }, { top: 100, height: 50 }), null);
  assert.equal(scrollTopToShowRow({ scrollTop: 100, height: 400 }, { top: 450.5, height: 50 }), null);
});
