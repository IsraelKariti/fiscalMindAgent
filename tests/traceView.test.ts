import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { TRACE_VIEW_KEY, offeredViews, readTraceView, shownView, traceToggles } from '../web/src/components/traceView.js';

// openspec `conversation-trace`, "A view picker chooses the trace rows of the
// conversation": one choice out of four, each adding rows to the one before it,
// offered by permission and remembered per browser.

const storageOf = (values: Record<string, string>) => ({ getItem: (key: string) => values[key] ?? null });
const OLD = { calls: 'fm.conversationTrace.calls', plannerCalls: 'fm.conversationTrace.plannerCalls', steps: 'fm.conversationTrace.steps' };

test('each option adds rows to the one before it', () => {
  assert.deepEqual(traceToggles('none', true, true), { calls: false, steps: false, plannerCalls: false });
  assert.deepEqual(traceToggles('planner', true, true), { calls: false, steps: false, plannerCalls: true });
  assert.deepEqual(traceToggles('calls', true, true), { calls: true, steps: false, plannerCalls: false });
  assert.deepEqual(traceToggles('steps', true, true), { calls: true, steps: true, plannerCalls: false });
});

test('a view shows rows only with the permission of those rows', () => {
  // The code steps alone: the step rows and no call row.
  assert.deepEqual(traceToggles('steps', false, true), { calls: false, steps: true, plannerCalls: false });
  // A stored choice of a viewer who lost the permission shows nothing.
  assert.deepEqual(traceToggles('planner', false, true), { calls: false, steps: false, plannerCalls: false });
  assert.deepEqual(traceToggles('calls', false, true), { calls: false, steps: false, plannerCalls: false });
  assert.deepEqual(traceToggles('steps', true, false), { calls: true, steps: false, plannerCalls: false });
});

test('the picker offers an option only with the permission of its rows', () => {
  assert.deepEqual(offeredViews(true, true), ['none', 'planner', 'calls', 'steps']);
  assert.deepEqual(offeredViews(true, false), ['none', 'planner', 'calls']);
  assert.deepEqual(offeredViews(false, true), ['none', 'steps']);
  assert.deepEqual(offeredViews(false, false), ['none']);
});

test('the remembered choice of the picker', () => {
  assert.equal(readTraceView(storageOf({ [TRACE_VIEW_KEY]: 'planner' })), 'planner');
  // The choice of the picker wins over the old checkboxes.
  assert.equal(readTraceView(storageOf({ [TRACE_VIEW_KEY]: 'none', [OLD.steps]: '1', [OLD.calls]: '1' })), 'none');
  // A value the picker does not know counts as no choice.
  assert.equal(readTraceView(storageOf({ [TRACE_VIEW_KEY]: 'everything' })), 'none');
});

test('first time: the option that shows the most of what the old checkboxes showed', () => {
  assert.equal(readTraceView(storageOf({})), 'none');
  assert.equal(readTraceView(storageOf({ [OLD.calls]: '0', [OLD.plannerCalls]: '0', [OLD.steps]: '0' })), 'none');
  assert.equal(readTraceView(storageOf({ [OLD.plannerCalls]: '1' })), 'planner');
  assert.equal(readTraceView(storageOf({ [OLD.calls]: '1', [OLD.plannerCalls]: '1' })), 'calls');
  assert.equal(readTraceView(storageOf({ [OLD.calls]: '1', [OLD.steps]: '1' })), 'steps');
  assert.equal(readTraceView(storageOf({ [OLD.steps]: '1' })), 'steps');
  assert.equal(readTraceView(storageOf({ [OLD.plannerCalls]: '1', [OLD.steps]: '1' })), 'steps');
});

test('a browser that refuses its store starts on none', () => {
  assert.equal(
    readTraceView({
      getItem: () => {
        throw new Error('blocked');
      },
    }),
    'none',
  );
});

test('a remembered option that is not offered counts as none', () => {
  assert.equal(shownView('steps', offeredViews(true, false)), 'none');
  assert.equal(shownView('calls', offeredViews(false, true)), 'none');
  assert.equal(shownView('calls', offeredViews(true, false)), 'calls');
  assert.equal(shownView('steps', offeredViews(false, true)), 'steps');
});
