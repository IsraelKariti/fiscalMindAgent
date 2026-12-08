import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bordersOf,
  cacheMapInputOf,
  cacheMapParts,
  cacheMapViewOf,
  countRequestOf,
  findReadEnd,
  firstMissedOf,
  firstTurnUsageOf,
  readEndFromUsage,
  readEndRange,
  MAX_COUNT_REQUESTS,
  type StoredCacheBlockMap,
} from '../src/llm/cacheBlockMap.js';
import { enqueueMissingCacheBlockMaps, resolveCountKey, workOutCacheBlockMap, type CacheBlockMapDeps } from '../src/llm/cacheBlockMapJob.js';
import { cacheBlockMapJobOptions, requestCacheBlockMap } from '../src/llm/cacheBlockMapRequest.js';
import type { CacheMapCallRow } from '../src/db/queries/llmCalls.js';

// openspec `planner-cache-block-map`: which parts of a planner call's first
// turn were read from Anthropic's prompt cache. Everything here runs without
// a database, a queue or the provider.

type Ttl = '5m' | '1h';

/** A first-turn body with `n` input blocks; `marks` maps a 1-based block number to its mark. */
function bodyOf(n: number, marks: Record<number, Ttl>, systemTtl: Ttl | null = '1h') {
  return {
    model: 'claude-sonnet-5-5',
    max_tokens: 1000,
    system: [{ type: 'text', text: 'instructions', ...(systemTtl ? { cache_control: { type: 'ephemeral', ttl: systemTtl } } : {}) }],
    tools: [{ name: 'wait', description: 'Waits', input_schema: { type: 'object' } }],
    tool_choice: { type: 'auto' },
    messages: [
      {
        role: 'user',
        content: Array.from({ length: n }, (_, i) => ({
          type: 'text',
          text: `\n--- SECTION ${i + 1} ---\nbody of block ${i + 1}`,
          ...(marks[i + 1] ? { cache_control: { type: 'ephemeral', ttl: marks[i + 1] } } : {}),
        })),
      },
    ],
  };
}

const usageOf = (read: number, write1h: number, write5m: number) => ({
  input_tokens: 4,
  output_tokens: 100,
  cache_read_input_tokens: read,
  cache_creation_input_tokens: write1h + write5m,
  cache_creation: { ephemeral_1h_input_tokens: write1h, ephemeral_5m_input_tokens: write5m },
});

/** A counter where border 0 is 1,000 tokens and every input block adds 100. */
const linear = (calls: number[]) => async (border: number) => {
  calls.push(border);
  return 1000 + border * 100;
};

describe('bordersOf', () => {
  it('reads the tools, the mark of the instructions and every input block with its mark and first line', () => {
    const borders = bordersOf(bodyOf(4, { 2: '1h', 3: '1h', 4: '5m' }))!;
    assert.equal(borders.toolCount, 1);
    assert.equal(borders.instructionsMark, '1h');
    assert.deepEqual(
      borders.blocks.map((b) => [b.index, b.mark, b.label]),
      [
        [1, null, '--- SECTION 1 ---'],
        [2, '1h', '--- SECTION 2 ---'],
        [3, '1h', '--- SECTION 3 ---'],
        [4, '5m', '--- SECTION 4 ---'],
      ],
    );
  });

  it('reads a string input as one block', () => {
    const body = { ...bodyOf(1, {}), messages: [{ role: 'user', content: 'one text' }] };
    assert.equal(bordersOf(body)!.blocks.length, 1);
  });

  it('gives nothing for a body with no instructions or no input', () => {
    assert.equal(bordersOf({ model: 'm', messages: [{ role: 'user', content: 'x' }] }), null);
    assert.equal(bordersOf({ model: 'm', system: [{ type: 'text', text: 's' }], messages: [] }), null);
    assert.equal(bordersOf(null), null);
  });
});

describe('readEndFromUsage', () => {
  const borders = bordersOf(bodyOf(73, { 71: '1h', 72: '1h', 73: '5m' }))!;

  it('says nothing was read when the turn read 0 tokens', () => {
    assert.deepEqual(readEndFromUsage(borders, firstTurnUsageOf(usageOf(0, 57_172, 900))!), { kind: 'none' });
  });

  it('ends at the last 1-hour mark when nothing was stored for 1 hour', () => {
    assert.deepEqual(readEndFromUsage(borders, firstTurnUsageOf(usageOf(73_781, 0, 798))!), { kind: 'input', block: 72 });
  });

  it('ends at the last mark when nothing was stored at all', () => {
    assert.deepEqual(readEndFromUsage(borders, firstTurnUsageOf(usageOf(74_579, 0, 0))!), { kind: 'input', block: 73 });
  });

  it('needs a search when tokens were stored for 1 hour', () => {
    const usage = firstTurnUsageOf(usageOf(69_577, 4_816, 798))!;
    assert.equal(readEndFromUsage(borders, usage), null);
    // The read ended before the last 1-hour mark.
    assert.deepEqual(readEndRange(borders, usage), { lo: 0, hi: 71 });
  });

  it('needs a search with the 5-minute lifetime, where every mark shares one lifetime', () => {
    const fiveMinutes = bordersOf(bodyOf(73, { 71: '5m', 72: '5m', 73: '5m' }, '5m'))!;
    const usage = firstTurnUsageOf(usageOf(50_000, 0, 9_000))!;
    assert.equal(readEndFromUsage(fiveMinutes, usage), null);
    assert.deepEqual(readEndRange(fiveMinutes, usage), { lo: 0, hi: 72 });
  });

  it('assumes nothing from a usage block with no lifetime breakdown', () => {
    const usage = firstTurnUsageOf({ input_tokens: 4, output_tokens: 1, cache_read_input_tokens: 50_000, cache_creation_input_tokens: 5_000 })!;
    assert.equal(readEndFromUsage(borders, usage), null);
  });
});

describe('findReadEnd', () => {
  it('finds the border whose count equals the read tokens', async () => {
    const calls: number[] = [];
    const found = await findReadEnd(0, 76, 1000 + 74 * 100, linear(calls));
    assert.equal(found.border, 74);
    assert.equal(found.countedTokens, 8400);
    assert.equal(found.countRequests, calls.length);
  });

  it('picks the nearest border when the count is off by a few tokens', async () => {
    assert.equal((await findReadEnd(0, 76, 1000 + 63 * 100 + 5, linear([]))).border, 63);
    assert.equal((await findReadEnd(0, 76, 1000 + 63 * 100 - 5, linear([]))).border, 63);
  });

  it('finds border 0 (only the instructions) and the last border', async () => {
    assert.equal((await findReadEnd(0, 76, 1003, linear([]))).border, 0);
    assert.equal((await findReadEnd(0, 76, 1000 + 76 * 100, linear([]))).border, 76);
  });

  it('stays inside the given range', async () => {
    const calls: number[] = [];
    const found = await findReadEnd(10, 20, 1000 + 15 * 100, linear(calls));
    assert.equal(found.border, 15);
    assert.ok(calls.every((b) => b >= 10 && b <= 20));
  });

  it('uses at most 12 count requests for 150 blocks, and never counts a border twice', async () => {
    for (const target of [0, 1, 74, 149, 150]) {
      const calls: number[] = [];
      const found = await findReadEnd(0, 150, 1000 + target * 100, linear(calls));
      assert.equal(found.border, target);
      assert.ok(calls.length <= MAX_COUNT_REQUESTS, `${calls.length} requests for border ${target}`);
      assert.equal(new Set(calls).size, calls.length);
    }
  });

  it('stops when the limit of count requests is passed', async () => {
    await assert.rejects(() => findReadEnd(0, 150, 9000, linear([]), 3), /limit of 3 count requests/);
  });
});

describe('countRequestOf', () => {
  const body = bodyOf(5, { 3: '1h', 4: '1h', 5: '5m' });

  it('keeps the model, the tools and the instructions, cuts the input, and carries no cache mark', () => {
    const request = countRequestOf(body, 4);
    assert.equal(request.model, 'claude-sonnet-5-5');
    assert.deepEqual(request.tools, body.tools);
    assert.deepEqual(request.tool_choice, { type: 'auto' });
    const content = (request.messages as { content: { text: string }[] }[])[0]!.content;
    assert.equal(content.length, 4);
    assert.equal(content[3]!.text, body.messages[0]!.content[3]!.text);
    assert.ok(!JSON.stringify(request).includes('cache_control'));
    assert.ok(!('max_tokens' in request));
  });

  it('sends a one-character message for border 0', () => {
    const content = (countRequestOf(body, 0).messages as { content: { text: string }[] }[])[0]!.content;
    assert.deepEqual(content, [{ type: 'text', text: '.' }]);
  });

  it('does not change the stored body', () => {
    const before = JSON.stringify(body);
    countRequestOf(body, 2);
    assert.equal(JSON.stringify(body), before);
  });
});

describe('cacheMapParts', () => {
  it('the conversation grew: read up to block 74 of 76, the rest stored', () => {
    const borders = bordersOf(bodyOf(76, { 74: '1h', 75: '1h', 76: '5m' }))!;
    const parts = cacheMapParts(borders, { kind: 'input', block: 73 });
    assert.equal(parts.length, 78);
    assert.deepEqual(parts.slice(0, 2).map((p) => [p.kind, p.status]), [['tools', 'read'], ['instructions', 'read']]);
    assert.ok(parts.slice(2, 75).every((p) => p.status === 'read'));
    assert.deepEqual(parts.slice(75).map((p) => [p.block, p.status]), [[74, 'stored_1h'], [75, 'stored_1h'], [76, 'stored_5m']]);
    const missed = firstMissedOf(parts)!;
    assert.equal(missed.block, 74);
    assert.equal(missed.label, '--- SECTION 74 ---');
  });

  it('second call of a new client: only the tools and the instructions were read', () => {
    const borders = bordersOf(bodyOf(5, { 3: '1h', 4: '1h', 5: '5m' }))!;
    const parts = cacheMapParts(borders, { kind: 'instructions' });
    assert.deepEqual(parts.map((p) => p.status), ['read', 'read', 'stored_1h', 'stored_1h', 'stored_1h', 'stored_1h', 'stored_5m']);
    assert.equal(firstMissedOf(parts)!.block, 1);
  });

  it('the tool list changed: nothing was read, the miss starts in the tools', () => {
    const borders = bordersOf(bodyOf(3, { 2: '1h', 3: '5m' }))!;
    const parts = cacheMapParts(borders, { kind: 'none' });
    assert.ok(parts.every((p) => p.status !== 'read'));
    assert.deepEqual(parts.slice(0, 2).map((p) => p.status), ['stored_1h', 'stored_1h']);
    assert.equal(firstMissedOf(parts)!.kind, 'tools');
  });

  it('a part after the last mark is sent without storing; everything read has no first miss', () => {
    const borders = bordersOf(bodyOf(3, { 2: '1h' }))!;
    assert.equal(cacheMapParts(borders, { kind: 'input', block: 2 })[4]!.status, 'not_stored');
    assert.equal(firstMissedOf(cacheMapParts(borders, { kind: 'input', block: 3 })), null);
  });
});

describe('cacheMapViewOf', () => {
  const body = bodyOf(4, { 2: '1h', 3: '1h', 4: '5m' });
  const row = { purpose: 'planner', provider: 'anthropic', sent_bodies: [body], raw_usage: [usageOf(5000, 0, 300)], cache_block_map: null as unknown };

  it('is being worked out while an eligible call has no map', () => {
    assert.deepEqual(cacheMapViewOf(row), { state: 'pending' });
  });

  it('shows the parts and the first miss of a recorded map', () => {
    const stored: StoredCacheBlockMap = { state: 'done', source: 'counted', readEnd: { kind: 'input', block: 2 }, readTokens: 5000, countedTokens: 4996, countRequests: 3 };
    const view = cacheMapViewOf({ ...row, cache_block_map: stored });
    assert.ok(view && view.state === 'done');
    assert.equal(view.firstMissed?.block, 3);
    assert.equal(view.countedTokens, 4996);
    assert.equal(view.parts.length, 6);
  });

  it('says so when the map could not be worked out', () => {
    assert.deepEqual(cacheMapViewOf({ ...row, cache_block_map: { state: 'failed', error: '429 rate limit' } }), { state: 'failed', error: '429 rate limit' });
  });

  it('gives no section for another provider, another stage, no body or no usage', () => {
    assert.equal(cacheMapViewOf({ ...row, provider: 'openai' }), null);
    assert.equal(cacheMapViewOf({ ...row, purpose: 'file_classification' }), null);
    assert.equal(cacheMapViewOf({ ...row, sent_bodies: null }), null);
    assert.equal(cacheMapViewOf({ ...row, raw_usage: null }), null);
    assert.equal(cacheMapInputOf({ ...row, raw_usage: [{ promptTokenCount: 5 }] }), null);
  });
});

describe('resolveCountKey', () => {
  const keys = async () => [
    { hint: 'Ab3d', apiKey: 'sk-ant-main' },
    { hint: 'Zx9q', apiKey: null },
  ];

  it('uses the platform key for a call sent on it', async () => {
    assert.deepEqual(await resolveCountKey({ user_id: 'u1', dedicated_key_hint: null }, keys), { ok: true, apiKey: undefined });
  });

  it('uses the dedicated key the call was sent on', async () => {
    assert.deepEqual(await resolveCountKey({ user_id: 'u1', dedicated_key_hint: 'Ab3d' }, keys), { ok: true, apiKey: 'sk-ant-main' });
  });

  it('refuses when that key is gone or cannot be read, and never falls back to the platform key', async () => {
    for (const hint of ['Qq11', 'Zx9q']) {
      const key = await resolveCountKey({ user_id: 'u1', dedicated_key_hint: hint }, keys);
      assert.equal(key.ok, false);
    }
    assert.equal((await resolveCountKey({ user_id: null, dedicated_key_hint: 'Ab3d' }, keys)).ok, false);
  });
});

describe('workOutCacheBlockMap', () => {
  function depsFor(row: Partial<CacheMapCallRow> | null, counter: (request: Record<string, unknown>, apiKey: string | undefined) => Promise<number>) {
    const stored: StoredCacheBlockMap[] = [];
    const deps: CacheBlockMapDeps = {
      getRow: async () =>
        row === null
          ? null
          : { id: 'c1', purpose: 'planner', provider: 'anthropic', model: 'claude-sonnet-5-5', user_id: 'u1', dedicated_key_hint: null, first_body: null, first_usage: null, cache_block_map: null, ...row },
      setMap: async (_id, map) => {
        stored.push(map);
      },
      listKeys: async () => [],
      countTokens: counter,
    };
    return { deps, stored };
  }
  /** Counts 1,000 tokens for the instructions and 100 for each input block of the request. */
  const byBlocks = (seen: (string | undefined)[] = []) => async (request: Record<string, unknown>, apiKey: string | undefined) => {
    seen.push(apiKey);
    const content = (request.messages as { content: { text: string }[] }[])[0]!.content;
    return content.length === 1 && content[0]!.text === '.' ? 1000 : 1000 + content.length * 100;
  };
  const body = bodyOf(73, { 71: '1h', 72: '1h', 73: '5m' });

  it('a call that read everything stores a map from the usage report, with no count request', async () => {
    const seen: (string | undefined)[] = [];
    const { deps, stored } = depsFor({ first_body: body, first_usage: usageOf(8200, 0, 100) }, byBlocks(seen));
    assert.equal(await workOutCacheBlockMap('c1', deps), 'done');
    assert.deepEqual(stored, [{ state: 'done', source: 'usage', readEnd: { kind: 'input', block: 72 }, readTokens: 8200, countedTokens: null, countRequests: 0 }]);
    assert.equal(seen.length, 0);
  });

  it('a call whose read ended early stores a counted map', async () => {
    const seen: (string | undefined)[] = [];
    const { deps, stored } = depsFor({ first_body: body, first_usage: usageOf(1000 + 40 * 100, 3200, 100) }, byBlocks(seen));
    assert.equal(await workOutCacheBlockMap('c1', deps), 'done');
    assert.equal(stored.length, 1);
    const map = stored[0]!;
    assert.ok(map.state === 'done' && map.source === 'counted');
    assert.deepEqual(map.readEnd, { kind: 'input', block: 40 });
    assert.equal(map.countedTokens, 5000);
    assert.equal(map.countRequests, seen.length);
    assert.ok(seen.length > 0 && seen.length <= MAX_COUNT_REQUESTS);
  });

  it('a forced count finds the same border as the usage report', async () => {
    const { deps, stored } = depsFor({ first_body: body, first_usage: usageOf(1000 + 72 * 100, 0, 100) }, byBlocks());
    assert.equal(await workOutCacheBlockMap('c1', deps, { forceCount: true }), 'done');
    const map = stored[0]!;
    assert.ok(map.state === 'done' && map.source === 'counted');
    assert.deepEqual(map.readEnd, { kind: 'input', block: 72 });
  });

  it('sends the count requests on the dedicated key of the call', async () => {
    const seen: (string | undefined)[] = [];
    const { deps } = depsFor({ first_body: body, first_usage: usageOf(5000, 3200, 100), dedicated_key_hint: 'Ab3d' }, byBlocks(seen));
    deps.listKeys = async () => [{ hint: 'Ab3d', apiKey: 'sk-ant-main' }];
    await workOutCacheBlockMap('c1', deps);
    assert.ok(seen.length > 0 && seen.every((k) => k === 'sk-ant-main'));
  });

  it('records a failure at once, with no count request, when the dedicated key is gone', async () => {
    const seen: (string | undefined)[] = [];
    const { deps, stored } = depsFor({ first_body: body, first_usage: usageOf(5000, 3200, 100), dedicated_key_hint: 'Ab3d' }, byBlocks(seen));
    assert.equal(await workOutCacheBlockMap('c1', deps), 'failed');
    assert.equal(stored[0]!.state, 'failed');
    assert.equal(seen.length, 0);
  });

  it('lets a failed count request throw, so the queue tries again, and stores nothing', async () => {
    const { deps, stored } = depsFor({ first_body: body, first_usage: usageOf(5000, 3200, 100) }, async () => {
      throw new Error('429 rate limit');
    });
    await assert.rejects(() => workOutCacheBlockMap('c1', deps), /429/);
    assert.equal(stored.length, 0);
  });

  it('skips a call that gets no map, a call that has one, and a missing call', async () => {
    const counter = byBlocks();
    for (const row of [
      { first_body: body, first_usage: usageOf(5000, 0, 100), provider: 'openai' },
      { first_body: null, first_usage: usageOf(5000, 0, 100) },
      { first_body: body, first_usage: null },
      { first_body: body, first_usage: usageOf(5000, 0, 100), cache_block_map: { state: 'failed', error: 'x' } },
      null,
    ]) {
      const { deps, stored } = depsFor(row, counter);
      assert.equal(await workOutCacheBlockMap('c1', deps), 'skipped');
      assert.equal(stored.length, 0);
    }
  });
});

describe('the job request of a call', () => {
  const body = bodyOf(3, { 2: '1h', 3: '5m' });
  const row = { purpose: 'planner', provider: 'anthropic', sentBodies: [body], rawUsage: [usageOf(100, 0, 5)] };

  it('gives a new call priority over an old call, 5 tries with a growing wait, and the call id as the job id', () => {
    const fresh = cacheBlockMapJobOptions('call-1', 'new');
    const old = cacheBlockMapJobOptions('call-1', 'old');
    assert.ok(fresh.priority < old.priority);
    assert.equal(fresh.jobId, 'call-1');
    assert.equal(fresh.attempts, 5);
    assert.deepEqual(fresh.backoff, { type: 'exponential', delay: 60_000 });
    assert.equal(fresh.removeOnComplete, true);
    assert.equal(fresh.removeOnFail, true);
  });

  it('adds a job for an Anthropic planner call with a body and usage', async () => {
    const added: [string, string][] = [];
    assert.equal(await requestCacheBlockMap('call-1', row, async (id, kind) => void added.push([id, kind])), true);
    assert.deepEqual(added, [['call-1', 'new']]);
  });

  it('adds nothing for a call that gets no map', async () => {
    const added: string[] = [];
    const add = async (id: string) => void added.push(id);
    assert.equal(await requestCacheBlockMap('c', { ...row, provider: 'openai' }, add), false);
    assert.equal(await requestCacheBlockMap('c', { ...row, purpose: 'file_classification' }, add), false);
    assert.equal(await requestCacheBlockMap('c', { ...row, rawUsage: null }, add), false);
    assert.equal(await requestCacheBlockMap('c', { ...row, sentBodies: null }, add), false);
    assert.deepEqual(added, []);
  });

  it('never throws when the queue cannot be reached', async () => {
    const result = await requestCacheBlockMap('call-1', row, async () => {
      throw new Error('redis is down');
    });
    assert.equal(result, false);
  });
});

describe('enqueueMissingCacheBlockMaps', () => {
  it('adds one old-call job per call with no map, page after page, and nothing on a second run', async () => {
    // 450 calls with no map; a call leaves the list once its job has stored a result.
    const missing = Array.from({ length: 450 }, (_, i) => ({ id: `call-${i}`, created_at: new Date(Date.UTC(2026, 11, 1) - i * 60_000) }));
    const done = new Set<string>();
    const added: [string, string][] = [];
    const deps = {
      listMissing: async (purposes: readonly string[], limit: number, before?: Date) => {
        assert.deepEqual(purposes, ['planner']);
        return missing.filter((c) => !done.has(c.id) && (!before || c.created_at < before)).slice(0, limit);
      },
      add: async (id: string, kind: string) => void added.push([id, kind]),
    };
    assert.equal(await enqueueMissingCacheBlockMaps(deps), 450);
    assert.equal(new Set(added.map(([id]) => id)).size, 450);
    assert.ok(added.every(([, kind]) => kind === 'old'));
    for (const c of missing) done.add(c.id);
    added.length = 0;
    assert.equal(await enqueueMissingCacheBlockMaps(deps), 0);
    assert.deepEqual(added, []);
  });
});
