import { Queue } from 'bullmq';
import { bullOpts } from './connection.js';
import { cacheBlockMapJobOptions, type CacheBlockMapJobData, type CacheBlockMapJobKind } from '../llm/cacheBlockMapRequest.js';

export const CACHE_BLOCK_MAP_QUEUE_NAME = 'cache_block_map';

/**
 * One job per planner call (openspec `planner-cache-block-map`): the worker
 * works out which parts of the call's first turn were read from the prompt
 * cache. The web app and the worker both add jobs; only the worker runs them.
 */
export const cacheBlockMapQueue = new Queue<CacheBlockMapJobData>(CACHE_BLOCK_MAP_QUEUE_NAME, { ...bullOpts });

export async function addCacheBlockMapJob(callId: string, kind: CacheBlockMapJobKind): Promise<void> {
  await cacheBlockMapQueue.add('cache_block_map', { callId }, cacheBlockMapJobOptions(callId, kind));
}
