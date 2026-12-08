import { Worker } from 'bullmq';
import { bullOpts } from './connection.js';
import { addCacheBlockMapJob, CACHE_BLOCK_MAP_QUEUE_NAME } from './cacheBlockMapQueue.js';
import * as llmCalls from '../db/queries/llmCalls.js';
import * as keyRows from '../db/queries/accountantAnthropicKeys.js';
import { countTokensAnthropic } from '../llm/anthropic.js';
import { enqueueMissingCacheBlockMaps, workOutCacheBlockMap, type CacheBlockMapDeps } from '../llm/cacheBlockMapJob.js';
import { CACHE_BLOCK_MAP_ATTEMPTS, CACHE_BLOCK_MAP_JOBS_PER_MINUTE, type CacheBlockMapJobData } from '../llm/cacheBlockMapRequest.js';
import { logger } from '../util/logger.js';

/** The real database, keys and provider of the cache map job. */
export const cacheBlockMapDeps: CacheBlockMapDeps = {
  getRow: llmCalls.getCacheMapRow,
  setMap: llmCalls.setCacheBlockMap,
  listKeys: keyRows.listForUser,
  countTokens: countTokensAnthropic,
  getCounts: llmCalls.getPrefixTokenCounts,
  putCount: llmCalls.putPrefixTokenCount,
};

/**
 * Works out the cache map of planner calls (openspec
 * `planner-cache-block-map`), one call at a time and at most
 * CACHE_BLOCK_MAP_JOBS_PER_MINUTE a minute, so the count endpoint's rate
 * limit is not hit. A failed count is tried again by the queue; after the
 * last try the call records that its map could not be worked out. Nothing
 * here touches the conversation.
 */
export function createCacheBlockMapWorker(): Worker<CacheBlockMapJobData> {
  const worker = new Worker<CacheBlockMapJobData>(
    CACHE_BLOCK_MAP_QUEUE_NAME,
    async (job) => {
      await workOutCacheBlockMap(job.data.callId, cacheBlockMapDeps);
    },
    { ...bullOpts, concurrency: 1, limiter: { max: CACHE_BLOCK_MAP_JOBS_PER_MINUTE, duration: 60_000 } },
  );
  worker.on('failed', (job, err) => {
    if (!job) return;
    const last = job.attemptsMade >= (job.opts.attempts ?? CACHE_BLOCK_MAP_ATTEMPTS);
    logger.warn('cache_block_map job failed', { callId: job.data.callId, attempt: job.attemptsMade, last, err: String(err) });
    if (!last) return;
    llmCalls
      .setCacheBlockMap(job.data.callId, { state: 'failed', error: (err instanceof Error ? err.message : String(err)).slice(0, 600) })
      .catch((storeErr) => logger.error('could not record the failed cache map of a call', storeErr, { callId: job.data.callId }));
  });
  return worker;
}

/**
 * Adds the jobs of every call that has no cache map yet, or one with no token
 * numbers: on the first start after a deploy, and nothing on later starts. No
 * manual step.
 */
export async function enqueueMissingCacheBlockMapJobs(): Promise<void> {
  const added = await enqueueMissingCacheBlockMaps({ listMissing: llmCalls.listIdsMissingCacheBlockMap, add: addCacheBlockMapJob });
  if (added > 0) logger.info('cache_block_map: jobs added for calls with no cache map', { added });
}
