import type { CacheMapCallRow } from '../db/queries/llmCalls.js';
import {
  borderOfReadEnd,
  bordersOf,
  cacheMapInputOf,
  CACHE_MAP_PURPOSES,
  CACHE_MAP_VERSION,
  countRequestOf,
  isCurrentStoredMap,
  nearestBorder,
  prefixHashesOf,
  readEndFromUsage,
  readEndOfBorder,
  readEndRange,
  type StoredCacheBlockMap,
} from './cacheBlockMap.js';
import type { AddCacheBlockMapJob } from './cacheBlockMapRequest.js';

/**
 * The background work of the cache map (openspec `planner-cache-block-map`):
 * one call's map, and the run over the calls that have none yet. The
 * database, the keys and the provider are passed in, so the rules are tested
 * without any of them; the worker supplies the real ones.
 */

/** One stored dedicated key of an accountant, as the count needs it. */
export interface CountKeyRow {
  hint: string;
  /** Null when the stored value cannot be decrypted. */
  apiKey: string | null;
}

/** The key of the count requests of a call: `apiKey` undefined = the platform's key. */
export type CountKey = { ok: true; apiKey: string | undefined } | { ok: false; error: string };

/**
 * The count requests go out on the key the call used. A call sent on a
 * dedicated key whose key is no longer stored gets no count at all: its
 * content never goes out on another key.
 */
export async function resolveCountKey(
  row: Pick<CacheMapCallRow, 'user_id' | 'dedicated_key_hint'>,
  listKeys: (userId: string) => Promise<readonly CountKeyRow[]>,
): Promise<CountKey> {
  if (row.dedicated_key_hint === null) return { ok: true, apiKey: undefined };
  const gone = `the dedicated key ····${row.dedicated_key_hint} the call was sent on is no longer stored`;
  if (row.user_id === null) return { ok: false, error: gone };
  const key = (await listKeys(row.user_id)).find((k) => k.hint === row.dedicated_key_hint && k.apiKey !== null);
  return key ? { ok: true, apiKey: key.apiKey! } : { ok: false, error: gone };
}

export interface CacheBlockMapDeps {
  getRow: (callId: string) => Promise<CacheMapCallRow | null>;
  setMap: (callId: string, map: StoredCacheBlockMap) => Promise<void>;
  listKeys: (userId: string) => Promise<readonly CountKeyRow[]>;
  /** The token count of a request on the given key (undefined = the platform's key). */
  countTokens: (request: Record<string, unknown>, apiKey: string | undefined) => Promise<number>;
  /** The stored token counts of request starts on a model, by hash (cacheBlockMap.ts `prefixHashesOf`). */
  getCounts: (model: string, hashes: readonly string[]) => Promise<ReadonlyMap<string, number>>;
  /** Stores the token count of a request start; a second store of the same start changes nothing. */
  putCount: (model: string, hash: string, tokens: number) => Promise<void>;
}

/** 'skipped': the call gets no map, or already has one. 'failed': recorded as not worked out, no retry. */
export type CacheBlockMapOutcome = 'done' | 'skipped' | 'failed';

/**
 * Works out and stores the cache map of one call: the counted tokens of every
 * border of its first turn, and where the cache read ended. A count is asked
 * for only when no earlier call stored it, one request at a time, and each
 * answer is stored at once. A count request that fails throws, and the queue
 * tries the job again later: the next try continues from the stored counts.
 * `forceCount` ignores the usage-only answer and picks the nearest counted
 * border of the whole request (the live check of the shortcut). A call with a
 * map of the current version is left alone unless `replace` is set.
 */
export async function workOutCacheBlockMap(callId: string, deps: CacheBlockMapDeps, opts: { forceCount?: boolean; replace?: boolean } = {}): Promise<CacheBlockMapOutcome> {
  const row = await deps.getRow(callId);
  if (!row) return 'skipped';
  if (isCurrentStoredMap(row.cache_block_map) && !opts.replace) return 'skipped';
  const input = cacheMapInputOf({
    purpose: row.purpose,
    provider: row.provider,
    sent_bodies: row.first_body === null || row.first_body === undefined ? null : [row.first_body],
    raw_usage: row.first_usage === null || row.first_usage === undefined ? null : [row.first_usage],
  });
  if (!input) return 'skipped';
  const borders = bordersOf(input.body);
  const hashes = prefixHashesOf(input.body);
  if (!borders || !hashes) {
    await deps.setMap(callId, { state: 'failed', error: 'the stored request body cannot be read' });
    return 'failed';
  }
  const { usage } = input;
  const known = opts.forceCount && usage.readTokens > 0 ? null : readEndFromUsage(borders, usage);
  // The model of the request itself: the counts are per model.
  const model = typeof (input.body as { model?: unknown }).model === 'string' ? (input.body as { model: string }).model : row.model;
  const stored = await deps.getCounts(model, hashes);
  const borderTokens: (number | undefined)[] = hashes.map((hash) => stored.get(hash));
  let countRequests = 0;
  if (borderTokens.some((tokens) => tokens === undefined)) {
    const key = await resolveCountKey(row, deps.listKeys);
    if (!key.ok) {
      // No key to count with: the end of the read is still recorded when the usage report gives it.
      if (known) {
        await deps.setMap(callId, { state: 'done', version: CACHE_MAP_VERSION, source: 'usage', readEnd: known, readTokens: usage.readTokens, countedTokens: null, borderTokens: null, countRequests: 0 });
        return 'done';
      }
      await deps.setMap(callId, { state: 'failed', error: key.error });
      return 'failed';
    }
    for (let border = 0; border < hashes.length; border++) {
      if (borderTokens[border] !== undefined) continue;
      const tokens = await deps.countTokens(countRequestOf(input.body, border), key.apiKey);
      await deps.putCount(model, hashes[border]!, tokens);
      borderTokens[border] = tokens;
      countRequests += 1;
    }
  }
  const counts = borderTokens as number[];
  const whole = { lo: 0, hi: borders.blocks.length };
  const readEnd = known ?? readEndOfBorder(nearestBorder(opts.forceCount ? whole : (readEndRange(borders, usage) ?? whole), counts, usage.readTokens));
  const readBorder = borderOfReadEnd(readEnd);
  await deps.setMap(callId, {
    state: 'done',
    version: CACHE_MAP_VERSION,
    source: known ? 'usage' : 'counted',
    readEnd,
    readTokens: usage.readTokens,
    countedTokens: readBorder >= 0 ? counts[readBorder]! : null,
    borderTokens: counts,
    countRequests,
  });
  return 'done';
}

export interface MissingMapsDeps {
  listMissing: (purposes: readonly string[], limit: number, before?: Date) => Promise<{ id: string; created_at: Date }[]>;
  add: AddCacheBlockMapJob;
}

const MISSING_PAGE_SIZE = 200;

/**
 * Adds a job for every call that gets a cache map and has none yet, or has
 * one from before the token numbers (openspec `cache-map-section-blocks`) —
 * the calls recorded before the map existed, and any call whose job was lost.
 * Runs at every worker start and is safe to repeat: the job id is the call
 * id, so a call that already waits is not added twice, and a call whose job
 * ended (with a map or with a recorded failure) is no longer listed. Returns
 * how many jobs it asked for.
 */
export async function enqueueMissingCacheBlockMaps(deps: MissingMapsDeps): Promise<number> {
  let before: Date | undefined;
  let added = 0;
  for (;;) {
    const page = await deps.listMissing([...CACHE_MAP_PURPOSES], MISSING_PAGE_SIZE, before);
    for (const call of page) {
      await deps.add(call.id, 'old');
      added += 1;
    }
    if (page.length < MISSING_PAGE_SIZE) return added;
    before = page[page.length - 1]!.created_at;
  }
}
