import { pool } from '../../db/pool.js';
import type { PageFilters } from './paging.js';
import { buildQuery, replyOf, type PageReply } from './query.js';
import type { DataPage } from './types.js';

/**
 * Runs the query of a data page (openspec `analysis-data`, "A read of a data
 * page cannot slow the platform down"): on its own connection, inside a
 * read-only transaction with a time limit. `SET LOCAL` ends with the
 * transaction, so the limit never reaches another query of the pool, and a
 * read-only transaction refuses every write.
 */

/** How long one request of a data page may run. */
export const TIME_LIMIT_MS = 20_000;

/** The query was stopped by the time limit. The route answers 503 with the code `too_slow`. */
export class TooSlowError extends Error {
  constructor() {
    super('The request took too long.');
    this.name = 'TooSlowError';
  }
}

/** Postgres: "canceling statement due to statement timeout". */
const QUERY_CANCELED = '57014';

export async function runReadOnly(text: string, values: unknown[], timeLimitMs: number = TIME_LIMIT_MS): Promise<Record<string, unknown>[]> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    await client.query(`SET LOCAL statement_timeout = ${Math.max(1, Math.floor(timeLimitMs))}`);
    const result = await client.query<Record<string, unknown>>(text, values);
    await client.query('COMMIT');
    return result.rows;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    if ((err as { code?: string }).code === QUERY_CANCELED) throw new TooSlowError();
    throw err;
  } finally {
    client.release();
  }
}

export async function runPage(page: DataPage, filters: PageFilters, timeLimitMs: number = TIME_LIMIT_MS): Promise<PageReply> {
  const { text, values } = buildQuery(page, filters);
  return replyOf(page, await runReadOnly(text, values, timeLimitMs), filters.limit);
}
