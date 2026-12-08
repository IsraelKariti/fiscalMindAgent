import { logger } from '../util/logger.js';
import { cacheMapInputOf } from './cacheBlockMap.js';

/**
 * Asking for the cache map of a call (openspec `planner-cache-block-map`).
 * The call path only adds a background job here; the map itself is worked
 * out in the worker (cacheBlockMapJob.ts). Nothing in this file may delay or
 * fail an LLM call.
 */

/** 'new': a call that just finished. 'old': a call found by the run over the calls that have no map yet. */
export type CacheBlockMapJobKind = 'new' | 'old';

export interface CacheBlockMapJobData {
  callId: string;
}

/** A waiting new call goes before every waiting old call. */
export const CACHE_BLOCK_MAP_PRIORITY: Record<CacheBlockMapJobKind, number> = { new: 1, old: 10 };

/** Tries of one job; after the last one the map is recorded as not worked out. */
export const CACHE_BLOCK_MAP_ATTEMPTS = 5;

/** The first wait between two tries; it doubles each time (1, 2, 4, 8 minutes). */
export const CACHE_BLOCK_MAP_BACKOFF_MS = 60_000;

/** The worker handles at most this many jobs a minute, so the count endpoint's rate limit is not hit. */
export const CACHE_BLOCK_MAP_JOBS_PER_MINUTE = 30;

/**
 * The queue options of one job. The job id is the call id: a call that
 * already waits is never added twice. A finished job is removed, failed or
 * not — the call row holds the result either way.
 */
export function cacheBlockMapJobOptions(callId: string, kind: CacheBlockMapJobKind) {
  return {
    jobId: callId,
    priority: CACHE_BLOCK_MAP_PRIORITY[kind],
    attempts: CACHE_BLOCK_MAP_ATTEMPTS,
    backoff: { type: 'exponential' as const, delay: CACHE_BLOCK_MAP_BACKOFF_MS },
    removeOnComplete: true,
    removeOnFail: true,
  };
}

export type AddCacheBlockMapJob = (callId: string, kind: CacheBlockMapJobKind) => Promise<void>;

/**
 * The queue is loaded on first use, not at import: generate.ts imports this
 * file, and the evals harness and the pure tests import generate.ts without
 * a Redis server.
 */
const addToQueue: AddCacheBlockMapJob = async (callId, kind) => {
  const { addCacheBlockMapJob } = await import('../queue/cacheBlockMapQueue.js');
  await addCacheBlockMapJob(callId, kind);
};

/**
 * Adds the background job for a call row that was just written, when the
 * call gets a cache map (an Anthropic planner call with a first-turn body and
 * usage). Never throws: a queue that cannot be reached costs the map of this
 * call until the next worker start picks it up, nothing else.
 */
export async function requestCacheBlockMap(
  callId: string,
  row: { purpose: string; provider: string; sentBodies?: unknown[] | null; rawUsage: unknown[] | null },
  add: AddCacheBlockMapJob = addToQueue,
): Promise<boolean> {
  try {
    if (!cacheMapInputOf({ purpose: row.purpose, provider: row.provider, sent_bodies: row.sentBodies ?? null, raw_usage: row.rawUsage })) return false;
    await add(callId, 'new');
    return true;
  } catch (err) {
    logger.error('could not add the cache map job of a call', err, { callId });
    return false;
  }
}
