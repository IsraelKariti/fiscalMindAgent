import { providerForModel } from './modelSettings.js';
import { logger } from '../util/logger.js';

// The arithmetic lives in cost.ts (pure, tested); re-exported here so call
// sites import prices and cost math from one place.
import { cacheWriteRatesOf } from './cost.js';

export { cacheWriteRate, cacheWriteRatesOf, cacheWriteRowFields, computeCost } from './cost.js';
export type { CacheTtl } from './cost.js';

// Google publishes Gemini prices only as an HTML docs page, so we read them from
// LiteLLM's community-maintained registry instead — the de-facto standard pricing
// JSON that mirrors the official per-model rates.
const LITELLM_PRICES_URL =
  'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json';
const REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;
const FAILURE_RETRY_MS = 5 * 60 * 1000;

/** USD per single token (LiteLLM's unit — multiply by 1e6 for the per-1M rate). */
export interface LlmPricing {
  model: string;
  inputCostPerToken: number;
  outputCostPerToken: number;
  thinkingCostPerToken: number;
  /** Rate for prompt-cache READ tokens (a subset of input tokens, discounted). */
  cachedCostPerToken: number;
  /** Rate for prompt-cache WRITE tokens with a 5-minute lifetime (a subset of input tokens). */
  cacheWrite5mCostPerToken: number;
  /** The same for a 1-hour lifetime. */
  cacheWrite1hCostPerToken: number;
}


// The whole registry is cached (not one model's entry) because the admin can
// switch the active model at runtime; the lookup happens per call.
let table: Record<string, Record<string, unknown> | undefined> | null = null;
let nextFetchAt = 0;
let inflight: Promise<void> | null = null;

async function refresh(): Promise<void> {
  try {
    const res = await fetch(LITELLM_PRICES_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    table = (await res.json()) as Record<string, Record<string, unknown> | undefined>;
    nextFetchAt = Date.now() + REFRESH_INTERVAL_MS;
    logger.info('LLM pricing table refreshed', { models: Object.keys(table).length });
  } catch (err) {
    nextFetchAt = Date.now() + FAILURE_RETRY_MS;
    logger.error('LLM pricing refresh failed', err, { stale: table !== null });
  }
}

/**
 * Current prices for the given model (Gemini or OpenAI), from a registry table cached in
 * memory for a day. On fetch failure the previous table keeps being served
 * (null only before the first successful fetch) and the fetch is retried after
 * a few minutes. An unknown model also yields null so callers show token
 * counts without prices.
 */
export async function getPricingForModel(model: string): Promise<LlmPricing | null> {
  if (Date.now() >= nextFetchAt) {
    inflight ??= refresh().finally(() => {
      inflight = null;
    });
    await inflight;
  }
  if (!table) return null;

  // LiteLLM keys Gemini models under a provider prefix but OpenAI and
  // Anthropic models bare.
  const key = providerForModel(model) === 'gemini' ? `gemini/${model}` : model;
  const entry = table[key];
  const input = entry?.input_cost_per_token;
  const output = entry?.output_cost_per_token;
  if (typeof input !== 'number' || typeof output !== 'number') {
    logger.error('no pricing entry for model', { model: key });
    return null;
  }
  const reasoning = entry?.output_cost_per_reasoning_token;
  const cached = entry?.cache_read_input_token_cost;
  return {
    model,
    inputCostPerToken: input,
    outputCostPerToken: output,
    // Both providers bill thinking tokens at the output rate unless listed separately.
    thinkingCostPerToken: typeof reasoning === 'number' ? reasoning : output,
    // Cache reads bill at a discount where offered; the input rate otherwise.
    cachedCostPerToken: typeof cached === 'number' ? cached : input,
    ...cacheWriteRatesOf(entry, input, providerForModel(model)),
  };
}
