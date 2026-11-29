import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// openspec `token-tiles-cost-and-per-turn`: the token counts of one model
// turn are worked out from the raw usage block the row stores, with the same
// mapping the adapter used when the call ran, so the turns add up to the sums.

for (const [key, value] of Object.entries({
  DATABASE_URL: 'postgres://test',
  REDIS_URL: 'redis://test',
  GEMINI_API_KEY: 'test',
  ANTHROPIC_API_KEY: 'test',
  OPENAI_API_KEY: 'test',
  SECRET_ENC_KEY: 'test-secret-enc-key-test-secret-enc-key-test-secret',
  RESEND_API_KEY: 'test',
})) {
  process.env[key] ??= value;
}

const { turnUsageOf, turnUsagesOf } = await import('../src/gemini/turnUsage.js');
const { anthropicUsageMetadata } = await import('../src/gemini/anthropic.js');
const { usageFromResponse } = await import('../src/gemini/generate.js');
const { runToolLoop } = await import('../src/gemini/toolLoop.js');

const zeros = { inputTokens: 0, outputTokens: 0, thinkingTokens: 0, cachedTokens: 0, cacheWriteTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 };

describe('turnUsageOf', () => {
  it('Anthropic turn that read the cache: the input total holds the cached tokens', () => {
    const block = { input_tokens: 10_089, output_tokens: 813, cache_read_input_tokens: 45_103, cache_creation_input_tokens: 0, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 0 } };
    assert.deepEqual(turnUsageOf('anthropic', block, '1h'), { inputTokens: 55_192, outputTokens: 813, thinkingTokens: 0, cachedTokens: 45_103, cacheWriteTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 });
  });

  it('Anthropic turn that wrote the cache: both lifetimes land in one cache-write count', () => {
    const block = { input_tokens: 7_000, output_tokens: 300, cache_read_input_tokens: 0, cache_creation_input_tokens: 45_000, cache_creation: { ephemeral_5m_input_tokens: 40_000, ephemeral_1h_input_tokens: 5_000 } };
    assert.deepEqual(turnUsageOf('anthropic', block, '5m'), { inputTokens: 52_000, outputTokens: 300, thinkingTokens: 0, cachedTokens: 0, cacheWriteTokens: 45_000, cacheWrite5mTokens: 40_000, cacheWrite1hTokens: 5_000 });
  });

  it('Anthropic block without the lifetime breakdown counts the write under the asked lifetime', () => {
    const block = { input_tokens: 7_000, output_tokens: 300, cache_creation_input_tokens: 45_000 };
    assert.equal(turnUsageOf('anthropic', block, '1h').cacheWriteTokens, 45_000);
  });

  it('OpenAI turn: reasoning tokens leave the output count, cached stay inside the input total', () => {
    const block = { input_tokens: 9_000, output_tokens: 700, input_tokens_details: { cached_tokens: 4_000 }, output_tokens_details: { reasoning_tokens: 500 } };
    assert.deepEqual(turnUsageOf('openai', block, null), { inputTokens: 9_000, outputTokens: 200, thinkingTokens: 500, cachedTokens: 4_000, cacheWriteTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 });
  });

  it('Gemini turn: its own usageMetadata fields', () => {
    const block = { promptTokenCount: 8_000, candidatesTokenCount: 120, thoughtsTokenCount: 60, cachedContentTokenCount: 2_000 };
    assert.deepEqual(turnUsageOf('gemini', block, null), { inputTokens: 8_000, outputTokens: 120, thinkingTokens: 60, cachedTokens: 2_000, cacheWriteTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 });
  });

  it('an empty or unknown block reads as zeros and never throws', () => {
    for (const provider of ['anthropic', 'openai', 'gemini', 'other']) {
      assert.deepEqual(turnUsageOf(provider, {}, null), zeros);
      assert.deepEqual(turnUsageOf(provider, null, null), zeros);
      assert.deepEqual(turnUsageOf(provider, 'text', null), zeros);
      assert.deepEqual(turnUsageOf(provider, { input_tokens: 'many', cache_creation: 'x', input_tokens_details: 7 }, null), zeros);
    }
  });
});

describe('turnUsagesOf', () => {
  it('a row with no raw usage has no turns', () => {
    assert.equal(turnUsagesOf('anthropic', null, null), null);
  });

  it('the turns of a two-turn Anthropic call add up to the sums the tool loop stores', async () => {
    const blocks = [
      { input_tokens: 7_000, output_tokens: 300, cache_read_input_tokens: 0, cache_creation_input_tokens: 45_000, cache_creation: { ephemeral_5m_input_tokens: 45_000, ephemeral_1h_input_tokens: 0 } },
      { input_tokens: 8_000, output_tokens: 200, cache_read_input_tokens: 45_000, cache_creation_input_tokens: 0, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 0 } },
    ];
    // Each turn as the Anthropic adapter hands it to the loop.
    const loop = await runToolLoop(
      async (_transcript, turn) => {
        const raw = blocks[turn - 1]!;
        const usage = usageFromResponse({ usageMetadata: anthropicUsageMetadata(raw, '5m') } as never);
        return { calls: [{ id: `c${turn}`, name: 'x', args: {} }], text: '', usage, rawUsage: [raw] };
      },
      async (_calls, turn) => ({ results: [{ name: 'x', output: 'done' }], ended: turn === 2 }),
      { maxTurns: 12, correctiveNote: 'note' },
    );
    const turns = turnUsagesOf('anthropic', loop.rawUsage, '5m')!;
    assert.equal(turns.length, 2);
    assert.deepEqual(turns[0], { inputTokens: 52_000, outputTokens: 300, thinkingTokens: 0, cachedTokens: 0, cacheWriteTokens: 45_000, cacheWrite5mTokens: 45_000, cacheWrite1hTokens: 0 });
    const sum = (key: keyof (typeof turns)[number]) => turns.reduce((total, t) => total + t[key], 0);
    assert.equal(sum('inputTokens'), loop.usage.inputTokens);
    assert.equal(sum('outputTokens'), loop.usage.outputTokens);
    assert.equal(sum('thinkingTokens'), loop.usage.thinkingTokens);
    assert.equal(sum('cachedTokens'), loop.usage.cachedTokens);
    assert.equal(sum('cacheWriteTokens'), (loop.usage.cacheWrite5mTokens ?? 0) + (loop.usage.cacheWrite1hTokens ?? 0));
  });
});
