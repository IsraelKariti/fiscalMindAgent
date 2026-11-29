/**
 * The input tokens a reader is shown (openspec `llm-call-cache-usage`): only
 * the tokens billed at the input price. The stored `inputTokens` is the whole
 * prompt — it also holds the cache-read and cache-write tokens, which are
 * billed at their own rates and shown as their own figures. Works on one call
 * and on sums alike. Pure, so it is unit-tested from the root test suite.
 */
export function fullPriceInputTokens(u: { inputTokens: number; cachedTokens: number; cacheWriteTokens?: number | null }): number {
  return Math.max(0, u.inputTokens - u.cachedTokens - (u.cacheWriteTokens ?? 0));
}

/** The cache-write figures of a call or of one of its turns, as the API serves them. */
export interface CacheWriteCounts {
  cacheWriteTokens?: number | null;
  cacheWrite5mTokens?: number | null;
  cacheWrite1hTokens?: number | null;
}

/** The cache-write rates of a call: one per lifetime, plus the single rate of rows that have no split. */
export interface CacheWritePrices {
  cacheWritePricePerToken?: number | null;
  cacheWrite5mPricePerToken?: number | null;
  cacheWrite1hPricePerToken?: number | null;
  cacheTtl?: '5m' | '1h' | null;
}

/** One lifetime's share of the cache-write tile: how many tokens were written with it and at which rate. */
export interface CacheWriteLine {
  ttl: '5m' | '1h';
  tokens: number;
  rate: number | null;
}

/**
 * The lines of the cache-write tile (openspec `llm-call-cache-usage`): one
 * per lifetime the call wrote with, the 1-hour line first (it sits earlier in
 * the request). A call can write with both lifetimes, each at its own rate.
 * Counts without a split (an answer of an older server) fall under the
 * lifetime the call asked for. Nothing written = no line.
 */
export function cacheWriteLines(counts: CacheWriteCounts, prices: CacheWritePrices): CacheWriteLine[] {
  const total = counts.cacheWriteTokens ?? 0;
  const hasSplit = counts.cacheWrite5mTokens != null || counts.cacheWrite1hTokens != null;
  const write1h = hasSplit ? (counts.cacheWrite1hTokens ?? 0) : prices.cacheTtl === '1h' ? total : 0;
  const write5m = hasSplit ? (counts.cacheWrite5mTokens ?? 0) : total - write1h;
  const single = prices.cacheWritePricePerToken ?? null;
  const rate1h = prices.cacheWrite1hPricePerToken ?? (prices.cacheTtl === '1h' ? single : null);
  const rate5m = prices.cacheWrite5mPricePerToken ?? (prices.cacheTtl !== '1h' ? single : null);
  const lines: CacheWriteLine[] = [];
  if (write1h > 0) lines.push({ ttl: '1h', tokens: write1h, rate: rate1h });
  if (write5m > 0) lines.push({ ttl: '5m', tokens: write5m, rate: rate5m });
  return lines;
}

/** What the written tokens cost: the sum of the lines; 0 for none, null when a line has no rate. */
export function cacheWriteCost(lines: readonly CacheWriteLine[]): number | null {
  let sum = 0;
  for (const line of lines) {
    if (line.rate === null) return null;
    sum += line.tokens * line.rate;
  }
  return sum;
}
