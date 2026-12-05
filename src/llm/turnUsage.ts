import { anthropicUsageMetadata } from './anthropic.js';
import { openAiUsageMetadata } from './openai.js';
import type { CacheTtl } from './cost.js';

/**
 * The token counts of one model turn, in the convention of an llm_calls row
 * (openspec `token-tiles-cost-and-per-turn`): `inputTokens` is the whole
 * prompt, with the cached and cache-write tokens counted inside it.
 */
export interface TurnTokenCounts {
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  cachedTokens: number;
  /** Both cache lifetimes together. */
  cacheWriteTokens: number;
  /** The cache-write tokens of each lifetime; their sum is cacheWriteTokens. */
  cacheWrite5mTokens: number;
  cacheWrite1hTokens: number;
}

/** A turn with no tokens: an unknown usage shape reads as this. */
const NO_TOKENS: TurnTokenCounts = { inputTokens: 0, outputTokens: 0, thinkingTokens: 0, cachedTokens: 0, cacheWriteTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0 };

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/**
 * One raw usage block of a row's `raw_usage` as token counts. It uses the
 * same mapping the adapter used when the call ran, so the turns add up to the
 * stored sums. A block of an unknown shape reads as zeros; it never throws.
 */
export function turnUsageOf(provider: string, rawBlock: unknown, cacheTtl: CacheTtl | null): TurnTokenCounts {
  const block = rawBlock !== null && typeof rawBlock === 'object' ? (rawBlock as Record<string, unknown>) : {};
  try {
    if (provider === 'anthropic') {
      const meta = anthropicUsageMetadata({ ...block, input_tokens: count(block.input_tokens), output_tokens: count(block.output_tokens) }, cacheTtl);
      return {
        inputTokens: count(meta.promptTokenCount),
        outputTokens: count(meta.candidatesTokenCount),
        thinkingTokens: count(meta.thoughtsTokenCount),
        cachedTokens: count(meta.cachedContentTokenCount),
        cacheWriteTokens: count(meta.cacheWrite5mTokenCount) + count(meta.cacheWrite1hTokenCount),
        cacheWrite5mTokens: count(meta.cacheWrite5mTokenCount),
        cacheWrite1hTokens: count(meta.cacheWrite1hTokenCount),
      };
    }
    if (provider === 'openai') {
      const meta = openAiUsageMetadata(block as Parameters<typeof openAiUsageMetadata>[0]);
      return {
        inputTokens: count(meta.promptTokenCount),
        outputTokens: count(meta.candidatesTokenCount),
        thinkingTokens: count(meta.thoughtsTokenCount),
        cachedTokens: count(meta.cachedContentTokenCount),
        cacheWriteTokens: 0,
        cacheWrite5mTokens: 0,
        cacheWrite1hTokens: 0,
      };
    }
  } catch {
    // An unknown shape: fall through to zeros.
    return { ...NO_TOKENS };
  }
  // Gemini: the block is its own usageMetadata, read with the fields usageFromResponse reads.
  return {
    inputTokens: count(block.promptTokenCount),
    outputTokens: count(block.candidatesTokenCount),
    thinkingTokens: count(block.thoughtsTokenCount),
    cachedTokens: count(block.cachedContentTokenCount),
    cacheWriteTokens: count(block.cacheWrite5mTokenCount) + count(block.cacheWrite1hTokenCount),
    cacheWrite5mTokens: count(block.cacheWrite5mTokenCount),
    cacheWrite1hTokens: count(block.cacheWrite1hTokenCount),
  };
}

/** Every turn of a row's `raw_usage`, in turn order; null when the row has none. */
export function turnUsagesOf(provider: string, rawUsage: unknown[] | null, cacheTtl: CacheTtl | null): TurnTokenCounts[] | null {
  return Array.isArray(rawUsage) ? rawUsage.map((block) => turnUsageOf(provider, block, cacheTtl)) : null;
}
