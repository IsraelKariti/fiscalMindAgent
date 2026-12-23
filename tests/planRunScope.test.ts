import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { currentPlanRunId, runInPlanRun } from '../src/audit/planRunScope.js';

// openspec `conversation-step-blocks`: a code step written while a planner run
// executes records the run. recordAudit reads the run from this scope.

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 1));

test('outside every run there is no run', () => {
  assert.equal(currentPlanRunId(), null);
});

test('inside a run, before and after an await, the run is known', async () => {
  await runInPlanRun('run-a', async () => {
    assert.equal(currentPlanRunId(), 'run-a');
    await tick();
    assert.equal(currentPlanRunId(), 'run-a');
  });
  assert.equal(currentPlanRunId(), null);
});

test('work the run starts and does not wait for keeps the run', async () => {
  let seen: string | null = 'unset';
  let done: Promise<void> = Promise.resolve();
  await runInPlanRun('run-b', async () => {
    // Fire-and-forget, like the team question email.
    done = (async () => {
      await tick();
      await tick();
      seen = currentPlanRunId();
    })();
  });
  assert.equal(currentPlanRunId(), null);
  await done;
  assert.equal(seen, 'run-b');
});

test('two runs side by side do not mix', async () => {
  const seen: Record<string, string | null> = {};
  await Promise.all(
    ['run-c', 'run-d'].map((id) =>
      runInPlanRun(id, async () => {
        await tick();
        seen[id] = currentPlanRunId();
      }),
    ),
  );
  assert.deepEqual(seen, { 'run-c': 'run-c', 'run-d': 'run-d' });
});

test('a failed run leaves no run behind', async () => {
  await assert.rejects(runInPlanRun('run-e', async () => { throw new Error('boom'); }));
  assert.equal(currentPlanRunId(), null);
});
