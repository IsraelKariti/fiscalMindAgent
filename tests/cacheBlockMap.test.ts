import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  blockNamesOf,
  bordersOf,
  cacheMapInputOf,
  cacheMapParts,
  cacheMapViewOf,
  countRequestOf,
  firstMissedOf,
  firstTurnUsageOf,
  isCurrentStoredMap,
  nearestBorder,
  prefixHashesOf,
  readEndFromUsage,
  readEndRange,
  type StoredCacheBlockMap,
} from '../src/llm/cacheBlockMap.js';
import { buildPrompt, THREAD_SECTIONS } from '../src/agents/declarationOfCapital/prompt.js';
import { splitInputBlocks } from '../src/llm/wireRequest.js';
import type { ClientRow, MessageRow } from '../src/db/types.js';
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

/** Counts where border 0 is 1,000 tokens and every input block adds 100. */
const linear = (blocks: number): number[] => Array.from({ length: blocks + 1 }, (_, border) => 1000 + border * 100);

describe('bordersOf', () => {
  it('reads the tools, the mark of the instructions and every input block with its mark and first line', () => {
    const borders = bordersOf(bodyOf(4, { 2: '1h', 3: '1h', 4: '5m' }))!;
    assert.equal(borders.toolCount, 1);
    assert.equal(borders.instructionsMark, '1h');
    assert.deepEqual(
      borders.blocks.map((b) => [b.index, b.mark, b.name]),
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

describe('nearestBorder', () => {
  it('finds the border whose count equals the read tokens', () => {
    assert.equal(nearestBorder({ lo: 0, hi: 76 }, linear(76), 1000 + 74 * 100), 74);
  });

  it('picks the nearest border when the count is off by a few tokens', () => {
    assert.equal(nearestBorder({ lo: 0, hi: 76 }, linear(76), 1000 + 63 * 100 + 5), 63);
    assert.equal(nearestBorder({ lo: 0, hi: 76 }, linear(76), 1000 + 63 * 100 - 5), 63);
    // The spec's numbers: 68,514 reported, 68,509 after block 63, 72,712 after block 64.
    const counts = linear(64);
    counts[63] = 68_509;
    counts[64] = 72_712;
    assert.equal(nearestBorder({ lo: 0, hi: 64 }, counts, 68_514), 63);
  });

  it('finds border 0 (only the instructions) and the last border', () => {
    assert.equal(nearestBorder({ lo: 0, hi: 76 }, linear(76), 1003), 0);
    assert.equal(nearestBorder({ lo: 0, hi: 76 }, linear(76), 1000 + 76 * 100), 76);
  });

  it('stays inside the given range', () => {
    assert.equal(nearestBorder({ lo: 10, hi: 20 }, linear(76), 1000 + 15 * 100), 15);
    assert.equal(nearestBorder({ lo: 10, hi: 20 }, linear(76), 1000 + 40 * 100), 20);
    assert.equal(nearestBorder({ lo: 10, hi: 20 }, linear(76), 1000), 10);
  });
});

describe('blockNamesOf', () => {
  const T = '1a2b3c4d';
  const open = (name: string) => `--- ${name} [${T}] ---`;
  const close = (name: string) => `--- END ${name} [${T}] ---`;
  const section = (name: string, body = 'text') => `${open(name)}\n${body}\n${close(name)}`;
  const EARLIER = 'MESSAGE THREAD - EARLIER MESSAGES (chronological)';
  const FRESH = 'MESSAGE THREAD - NEW MESSAGES (waiting for your answer)';

  it('names a call with one section per block', () => {
    const names = blockNamesOf([
      `${section('SUBMITTED QUESTIONNAIRE')}\n\n`,
      `${section('DOCUMENT TYPE REQUIREMENTS')}\n\n`,
      `${open(EARLIER)}\n[#1] 2026-12-01 | From: client\nשלום`,
      '\n\n[#2] 2026-12-01 | From: accountant\nתשובה',
      '\n\n[#3] 2026-12-02 | From: client\nעוד',
      `\n${close(EARLIER)}\n\n${section('CLIENT IDENTITY')}`,
      `\n\n${section('REQUIRED DOCUMENTS')}`,
      `\n\n${section('COLLECTION DEADLINE')}`,
      `\n\n${section('RUN CONTEXT')}`,
      `\n\n${open(FRESH)}\n[#4] 2026-12-03 | From: client\nחדש\n${close(FRESH)}\n\nDecide the next action now.`,
    ]);
    assert.deepEqual(names, [
      'SUBMITTED QUESTIONNAIRE',
      'DOCUMENT TYPE REQUIREMENTS',
      'MESSAGE THREAD - EARLIER MESSAGES #1',
      'MESSAGE THREAD - EARLIER MESSAGES #2',
      'MESSAGE THREAD - EARLIER MESSAGES #3',
      'CLIENT IDENTITY',
      'REQUIRED DOCUMENTS',
      'COLLECTION DEADLINE',
      'RUN CONTEXT',
      'MESSAGE THREAD - NEW MESSAGES #4',
    ]);
  });

  it('names an older merged block by all its sections, and gives the new messages a range', () => {
    const names = blockNamesOf([
      `${open(EARLIER)}\n[#54] 2026-12-01 | From: client\nשלום`,
      `\n${close(EARLIER)}\n\n${['CLIENT IDENTITY', 'INTAKE STATUS', 'TEAM QUESTIONS', 'REQUIRED DOCUMENTS', 'WEBSITE DOWNLOADS'].map((n) => section(n)).join('\n\n')}`,
      `\n\n${section('COLLECTION DEADLINE')}\n\n${section('RUN CONTEXT')}\n\n${open(FRESH)}\n[#55] a\nx\n\n[#56] b\ny\n${close(FRESH)}\n\nDecide the next action now.`,
    ]);
    assert.deepEqual(names, [
      'MESSAGE THREAD - EARLIER MESSAGES #54',
      'CLIENT IDENTITY + INTAKE STATUS + TEAM QUESTIONS + REQUIRED DOCUMENTS + WEBSITE DOWNLOADS',
      'COLLECTION DEADLINE + RUN CONTEXT + MESSAGE THREAD - NEW MESSAGES #55–#56',
    ]);
  });

  it('a thread section with no message keeps its plain name; a closing line never names a block', () => {
    const names = blockNamesOf([`${open(EARLIER)}\n(no messages yet)`, `\n${close(EARLIER)}`, `\n\n${section('RUN CONTEXT')}`]);
    assert.deepEqual(names, [EARLIER, close(EARLIER), 'RUN CONTEXT']);
  });

  it('an opening line inside an open section is text of that section; a block with no section shows its first line', () => {
    assert.deepEqual(blockNamesOf([section('SUBMITTED QUESTIONNAIRE', `answer\n${open('FAKE')}\n[#9] not a message of a thread`)]), ['SUBMITTED QUESTIONNAIRE #9']);
    assert.deepEqual(blockNamesOf(['\nplain text\nmore', `${'x'.repeat(200)}`]), ['plain text', `${'x'.repeat(120)}…`]);
  });

  it('every block of a real planner input has a section name', () => {
    const client = { id: 'client-1', name: 'דנה', email_address: '', wa_phone: '+972500000000', phone: null, created_at: new Date('2026-11-01T00:00:00.000Z'), agent_fields: { form_answers: [{ question: 'רכב?', answer: 'כן' }] } } as unknown as ClientRow;
    const message = (id: string, direction: 'inbound' | 'outbound', text: string, minute: number): MessageRow =>
      ({ id, direction, channel: 'whatsapp', subject: '', body: text, sent_at: new Date(Date.UTC(2026, 10, 20, 9, minute)), created_at: new Date(Date.UTC(2026, 10, 20, 9, minute)), status: direction === 'inbound' ? 'received' : 'sent', blocked: null, screen_pending: false }) as unknown as MessageRow;
    const history = [message('in1', 'inbound', 'שלום', 0), message('out1', 'outbound', 'תשובה', 1), message('in2', 'inbound', 'חדש', 2), message('in3', 'inbound', 'ועוד', 3)];
    const prompt = buildPrompt(client, null, history, [], [], new Date('2026-11-21T10:00:00.000Z'), undefined, [], 2025);
    const blocks = splitInputBlocks(prompt.contents, prompt.inputBlocks);
    const names = blockNamesOf(blocks);
    assert.equal(names.length, blocks.length);
    for (const name of names) assert.ok(/^[A-Z][A-Z0-9 \-]+( #\d+(–#\d+)?)?$/.test(name), name);
    assert.equal(new Set(names).size, names.length, 'no two blocks share a name');
    assert.deepEqual(names.slice(0, 4), ['SUBMITTED QUESTIONNAIRE', 'DOCUMENT TYPE REQUIREMENTS', 'MESSAGE THREAD - EARLIER MESSAGES #1', 'MESSAGE THREAD - EARLIER MESSAGES #2']);
    assert.equal(names[names.length - 1], 'MESSAGE THREAD - NEW MESSAGES #3–#4');
    assert.ok(THREAD_SECTIONS.earlier.startsWith('MESSAGE THREAD - EARLIER MESSAGES'));
  });
});

describe('prefixHashesOf', () => {
  const body = bodyOf(5, { 3: '1h', 4: '1h', 5: '5m' });

  it('gives one hash per border; equal bodies give equal hashes', () => {
    const hashes = prefixHashesOf(body)!;
    assert.equal(hashes.length, 6);
    assert.equal(new Set(hashes).size, 6);
    assert.deepEqual(prefixHashesOf(JSON.parse(JSON.stringify(body))), hashes);
  });

  it('the cache marks and the output limit do not change a hash', () => {
    assert.deepEqual(prefixHashesOf({ ...bodyOf(5, {}, null), max_tokens: 9 }), prefixHashesOf(body));
  });

  it('a changed block changes its hash and every later one; a longer input keeps the shared start', () => {
    const hashes = prefixHashesOf(body)!;
    const changed = bodyOf(5, {});
    changed.messages[0]!.content[2]!.text += '!';
    const other = prefixHashesOf(changed)!;
    assert.deepEqual(other.slice(0, 3), hashes.slice(0, 3));
    for (let i = 3; i < 6; i++) assert.notEqual(other[i], hashes[i]);
    assert.deepEqual(prefixHashesOf(bodyOf(8, {}))!.slice(0, 6), hashes);
  });

  it('another model, tool list or instruction text changes every hash', () => {
    const hashes = prefixHashesOf(body)!;
    for (const other of [{ ...body, model: 'claude-opus-5-5' }, { ...body, tools: [] }, { ...body, system: [{ type: 'text', text: 'other' }] }]) {
      const changed = prefixHashesOf(other)!;
      assert.ok(changed.every((h, i) => h !== hashes[i]));
    }
    assert.equal(prefixHashesOf({ model: 'm', messages: [] }), null);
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
    assert.equal(missed.name, '--- SECTION 74 ---');
  });

  it('every part carries its cache mark; only the marked parts do', () => {
    const borders = bordersOf(bodyOf(21, { 12: '1h', 17: '1h', 21: '5m' }))!;
    const parts = cacheMapParts(borders, { kind: 'input', block: 17 });
    assert.deepEqual(
      parts.filter((p) => p.mark !== null).map((p) => [p.kind, p.block, p.mark]),
      [['instructions', undefined, '1h'], ['input', 12, '1h'], ['input', 17, '1h'], ['input', 21, '5m']],
    );
  });

  it('the tokens of a block are its border count minus the one before; the instructions carry the tools-and-instructions number', () => {
    const borders = bordersOf(bodyOf(2, { 2: '5m' }))!;
    const parts = cacheMapParts(borders, { kind: 'instructions' }, [47_558, 48_900, 54_400]);
    assert.deepEqual(parts.map((p) => p.tokens), [null, 47_558, 1_342, 5_500]);
  });

  it('the tokens up to the end of the read add up to the counted tokens of that border', () => {
    const borders = bordersOf(bodyOf(76, { 74: '1h', 75: '1h', 76: '5m' }))!;
    const counts = linear(76).map((n, i) => n + i * i);
    const parts = cacheMapParts(borders, { kind: 'input', block: 63 }, counts);
    const read = parts.filter((p) => p.status === 'read').reduce((sum, p) => sum + (p.tokens ?? 0), 0);
    assert.equal(read, counts[63]);
  });

  it('no recorded counts, or counts of another shape: every token number is empty', () => {
    const borders = bordersOf(bodyOf(3, { 3: '5m' }))!;
    assert.ok(cacheMapParts(borders, { kind: 'instructions' }).every((p) => p.tokens === null));
    assert.ok(cacheMapParts(borders, { kind: 'instructions' }, [1, 2]).every((p) => p.tokens === null));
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
    // A map from the first release: shown as it is, with no token numbers.
    assert.ok(view.parts.every((p) => p.tokens === null));
    assert.equal(isCurrentStoredMap(stored), false);
  });

  it('shows the token numbers of a version-2 map', () => {
    const stored: StoredCacheBlockMap = { state: 'done', version: 2, source: 'usage', readEnd: { kind: 'input', block: 3 }, readTokens: 1300, countedTokens: 1300, borderTokens: [1000, 1100, 1200, 1300, 1400], countRequests: 5 };
    const view = cacheMapViewOf({ ...row, cache_block_map: stored });
    assert.ok(view && view.state === 'done');
    assert.deepEqual(view.parts.map((p) => p.tokens), [null, 1000, 100, 100, 100, 100]);
    assert.deepEqual(view.parts.map((p) => p.mark), [null, '1h', null, '1h', '1h', '5m']);
    assert.equal(isCurrentStoredMap(stored), true);
    assert.equal(isCurrentStoredMap({ state: 'failed', error: 'x' }), true);
    assert.equal(isCurrentStoredMap(null), false);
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
  type Counter = (request: Record<string, unknown>, apiKey: string | undefined) => Promise<number>;
  /** The stored counts of request starts, shared by the calls of one test. */
  const newStore = () => new Map<string, number>();
  function depsFor(row: Partial<CacheMapCallRow> | null, counter: Counter, store: Map<string, number> = newStore()) {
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
      getCounts: async (model, hashes) => new Map(hashes.filter((h) => store.has(`${model}:${h}`)).map((h) => [h, store.get(`${model}:${h}`)!])),
      putCount: async (model, hash, tokens) => {
        if (!store.has(`${model}:${hash}`)) store.set(`${model}:${hash}`, tokens);
      },
    };
    return { deps, stored, store };
  }
  /** The border a count request stands for: 0 for the one-character message. */
  const borderOf = (request: Record<string, unknown>): number => {
    const content = (request.messages as { content: { text: string }[] }[])[0]!.content;
    return content.length === 1 && content[0]!.text === '.' ? 0 : content.length;
  };
  /** Counts 1,000 tokens for the instructions and 100 for each input block of the request. */
  const byBlocks =
    (seen: number[] = [], keys: (string | undefined)[] = []): Counter =>
    async (request, apiKey) => {
      seen.push(borderOf(request));
      keys.push(apiKey);
      return 1000 + borderOf(request) * 100;
    };
  const body = bodyOf(73, { 71: '1h', 72: '1h', 73: '5m' });
  const doneOf = (map: StoredCacheBlockMap | undefined) => {
    assert.ok(map && map.state === 'done');
    return map;
  };

  it('the first call of a client counts every border, one at a time and in order', async () => {
    const seen: number[] = [];
    let running = 0;
    const counter: Counter = async (request, apiKey) => {
      assert.equal(running, 0, 'one count request at a time');
      running += 1;
      await new Promise((resolve) => setImmediate(resolve));
      running -= 1;
      return byBlocks(seen)(request, apiKey);
    };
    const { deps, stored } = depsFor({ first_body: bodyOf(20, { 19: '1h', 20: '5m' }), first_usage: usageOf(2900, 0, 100) }, counter);
    assert.equal(await workOutCacheBlockMap('c1', deps), 'done');
    assert.deepEqual(seen, Array.from({ length: 21 }, (_, i) => i));
    const map = doneOf(stored[0]);
    assert.equal(map.version, 2);
    assert.equal(map.countRequests, 21);
    assert.deepEqual(map.borderTokens, linear(20));
  });

  it('a call that read everything takes the end of the read from the usage report, whatever the counts are', async () => {
    const { deps, stored } = depsFor({ first_body: body, first_usage: usageOf(73_781, 0, 798) }, byBlocks());
    assert.equal(await workOutCacheBlockMap('c1', deps), 'done');
    const map = doneOf(stored[0]);
    assert.equal(map.source, 'usage');
    assert.deepEqual(map.readEnd, { kind: 'input', block: 72 });
    assert.equal(map.readTokens, 73_781);
    assert.equal(map.countedTokens, 1000 + 72 * 100);
    assert.equal(map.borderTokens!.length, 74);
  });

  it('a call that read nothing records no counted tokens for the end of the read, and still every border', async () => {
    const { deps, stored } = depsFor({ first_body: body, first_usage: usageOf(0, 8200, 100) }, byBlocks());
    assert.equal(await workOutCacheBlockMap('c1', deps), 'done');
    const map = doneOf(stored[0]);
    assert.deepEqual(map.readEnd, { kind: 'none' });
    assert.equal(map.countedTokens, null);
    assert.equal(map.borderTokens!.length, 74);
  });

  it('a call whose read ended early picks the nearest counted border the usage report allows', async () => {
    const { deps, stored } = depsFor({ first_body: body, first_usage: usageOf(1000 + 40 * 100 + 4, 3200, 100) }, byBlocks());
    assert.equal(await workOutCacheBlockMap('c1', deps), 'done');
    const map = doneOf(stored[0]);
    assert.equal(map.source, 'counted');
    assert.deepEqual(map.readEnd, { kind: 'input', block: 40 });
    assert.equal(map.countedTokens, 5000);
    // Tokens stored for 1 hour: the read ended before the last 1-hour mark, even when a later border is nearer.
    const late = depsFor({ first_body: body, first_usage: usageOf(1000 + 73 * 100, 3200, 100) }, byBlocks());
    await workOutCacheBlockMap('c1', late.deps);
    assert.deepEqual(doneOf(late.stored[0]).readEnd, { kind: 'input', block: 71 });
  });

  it('a later call of the same client counts only its new borders; an identical call counts none', async () => {
    const store = newStore();
    const first = depsFor({ first_body: bodyOf(18, { 17: '1h', 18: '5m' }), first_usage: usageOf(2700, 0, 100) }, byBlocks(), store);
    await workOutCacheBlockMap('c1', first.deps);
    assert.equal(doneOf(first.stored[0]).countRequests, 19);

    const seen: number[] = [];
    const later = depsFor({ first_body: bodyOf(22, { 21: '1h', 22: '5m' }), first_usage: usageOf(2700, 400, 100) }, byBlocks(seen), store);
    await workOutCacheBlockMap('c1', later.deps);
    assert.deepEqual(seen, [19, 20, 21, 22]);
    const map = doneOf(later.stored[0]);
    assert.equal(map.countRequests, 4);
    assert.deepEqual(map.borderTokens, linear(22));
    assert.deepEqual(map.readEnd, { kind: 'input', block: 17 });

    const again: number[] = [];
    const same = depsFor({ first_body: bodyOf(22, { 21: '1h', 22: '5m' }), first_usage: usageOf(2700, 400, 100) }, byBlocks(again), store);
    await workOutCacheBlockMap('c1', same.deps);
    assert.deepEqual(again, []);
    assert.equal(doneOf(same.stored[0]).countRequests, 0);
    assert.deepEqual(doneOf(same.stored[0]).borderTokens, linear(22));
  });

  it('counts are per model: the same request on another model is counted again', async () => {
    const store = newStore();
    await workOutCacheBlockMap('c1', depsFor({ first_body: bodyOf(3, { 3: '5m' }), first_usage: usageOf(0, 0, 100) }, byBlocks(), store).deps);
    const seen: number[] = [];
    await workOutCacheBlockMap('c1', depsFor({ first_body: { ...bodyOf(3, { 3: '5m' }), model: 'claude-opus-5-5' }, first_usage: usageOf(0, 0, 100) }, byBlocks(seen), store).deps);
    assert.equal(seen.length, 4);
  });

  it('a count that fails in the middle throws and stores no map; the next try continues from the stored counts', async () => {
    const store = newStore();
    const seen: number[] = [];
    const failing: Counter = async (request, apiKey) => {
      if (borderOf(request) === 8) throw new Error('429 rate limit');
      return byBlocks(seen)(request, apiKey);
    };
    const row = { first_body: bodyOf(20, { 19: '1h', 20: '5m' }), first_usage: usageOf(2900, 0, 100) };
    const first = depsFor(row, failing, store);
    await assert.rejects(() => workOutCacheBlockMap('c1', first.deps), /429/);
    assert.equal(first.stored.length, 0);
    assert.equal(store.size, 8);

    const retried: number[] = [];
    const second = depsFor(row, byBlocks(retried), store);
    assert.equal(await workOutCacheBlockMap('c1', second.deps), 'done');
    assert.deepEqual(retried, Array.from({ length: 13 }, (_, i) => i + 8));
    assert.equal(doneOf(second.stored[0]).countRequests, 13);
  });

  it('a forced count finds the same border as the usage report', async () => {
    const { deps, stored } = depsFor({ first_body: body, first_usage: usageOf(1000 + 72 * 100, 0, 100) }, byBlocks());
    assert.equal(await workOutCacheBlockMap('c1', deps, { forceCount: true }), 'done');
    const map = doneOf(stored[0]);
    assert.equal(map.source, 'counted');
    assert.deepEqual(map.readEnd, { kind: 'input', block: 72 });
  });

  it('sends the count requests on the dedicated key of the call', async () => {
    const keys: (string | undefined)[] = [];
    const { deps } = depsFor({ first_body: body, first_usage: usageOf(5000, 3200, 100), dedicated_key_hint: 'Ab3d' }, byBlocks([], keys));
    deps.listKeys = async () => [{ hint: 'Ab3d', apiKey: 'sk-ant-main' }];
    await workOutCacheBlockMap('c1', deps);
    assert.ok(keys.length > 0 && keys.every((k) => k === 'sk-ant-main'));
  });

  it('the dedicated key is gone: no count request; a failure, or the end of the read alone when the usage report gives it', async () => {
    const seen: number[] = [];
    const needsCount = depsFor({ first_body: body, first_usage: usageOf(5000, 3200, 100), dedicated_key_hint: 'Ab3d' }, byBlocks(seen));
    assert.equal(await workOutCacheBlockMap('c1', needsCount.deps), 'failed');
    assert.equal(needsCount.stored[0]!.state, 'failed');
    const fromUsage = depsFor({ first_body: body, first_usage: usageOf(8200, 0, 100), dedicated_key_hint: 'Ab3d' }, byBlocks(seen));
    assert.equal(await workOutCacheBlockMap('c1', fromUsage.deps), 'done');
    assert.deepEqual(fromUsage.stored[0], { state: 'done', version: 2, source: 'usage', readEnd: { kind: 'input', block: 72 }, readTokens: 8200, countedTokens: null, borderTokens: null, countRequests: 0 });
    assert.equal(seen.length, 0);
  });

  it('works a map from the first release out again, and leaves a version-2 or failed map alone', async () => {
    const old = { state: 'done', source: 'usage', readEnd: { kind: 'input', block: 72 }, readTokens: 8200, countedTokens: null, countRequests: 0 };
    const again = depsFor({ first_body: body, first_usage: usageOf(8200, 0, 100), cache_block_map: old }, byBlocks());
    assert.equal(await workOutCacheBlockMap('c1', again.deps), 'done');
    assert.equal(doneOf(again.stored[0]).version, 2);
    assert.equal(doneOf(again.stored[0]).borderTokens!.length, 74);
    for (const map of [{ ...old, version: 2, borderTokens: [] }, { state: 'failed', error: 'x' }]) {
      const kept = depsFor({ first_body: body, first_usage: usageOf(8200, 0, 100), cache_block_map: map }, byBlocks());
      assert.equal(await workOutCacheBlockMap('c1', kept.deps), 'skipped');
      assert.equal(kept.stored.length, 0);
    }
  });

  it('skips a call that gets no map and a missing call', async () => {
    const counter = byBlocks();
    for (const row of [
      { first_body: body, first_usage: usageOf(5000, 0, 100), provider: 'openai' },
      { first_body: null, first_usage: usageOf(5000, 0, 100) },
      { first_body: body, first_usage: null },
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
