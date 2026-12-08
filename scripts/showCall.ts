import { pool } from '../src/db/pool.js';
import * as clients from '../src/db/queries/clients.js';
import * as llmCalls from '../src/db/queries/llmCalls.js';
import { turnUsagesOf } from '../src/llm/turnUsage.js';
import { cacheMapViewOfCallRow } from '../src/llm/cacheBlockMap.js';

/**
 * Prints one LLM call as JSON, from a call link copied in the call detail
 * modal (`<site>/#/llm-calls/<id>`) or from a bare id. Same shape as the
 * modal's "copy details" text (camelCase keys, the exact request, the raw
 * response). Reads the database DATABASE_URL points at — the local one. A
 * link from another host (sandbox, production) names a row this database
 * does not hold: ask for the modal's "copy details" text instead.
 *
 *   npm run call -- "<link-or-id>"
 *
 * Exit code: 0 = printed, 1 = no uuid in the argument, or no such call.
 */

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

async function main(): Promise<number> {
  const arg = process.argv[2] ?? '';
  // The call id is the last uuid of the link (the hash segment).
  const id = arg.match(UUID)?.pop();
  if (!id) {
    console.error('Usage: npm run call -- "<call link or id>" (no call id found in the argument)');
    return 1;
  }
  const row = await llmCalls.getById(id);
  if (!row) {
    console.error(`Call ${id} is not in this database. If the link is from another environment, paste the modal's "copy details" text instead.`);
    return 1;
  }
  const client = row.client_id ? await clients.getById(row.client_id) : null;
  const cacheMapRow = await llmCalls.getCacheMapRow(row.id);
  console.log(
    JSON.stringify(
      {
        id: row.id,
        createdAt: row.created_at,
        userId: row.user_id,
        agentInstanceId: row.agent_instance_id,
        clientId: row.client_id,
        clientName: client?.name ?? null,
        documentFileId: row.document_file_id,
        documentFileName: row.document_filename,
        purpose: row.purpose,
        provider: row.provider,
        model: row.model,
        status: row.status,
        error: row.error,
        attempts: row.attempts,
        durationMs: row.duration_ms,
        inputTokens: row.input_tokens,
        // The tokens billed at the input price: the stored total minus the cache-read and cache-write tokens.
        fullPriceInputTokens: Math.max(0, row.input_tokens - row.cached_tokens - (row.cache_write_tokens ?? 0)),
        outputTokens: row.output_tokens,
        thinkingTokens: row.thinking_tokens,
        cachedTokens: row.cached_tokens,
        inputPricePerToken: row.input_price_per_token,
        outputPricePerToken: row.output_price_per_token,
        thinkingPricePerToken: row.thinking_price_per_token,
        cachedPricePerToken: row.cached_price_per_token,
        cacheWriteTokens: row.cache_write_tokens,
        cacheWritePricePerToken: row.cache_write_price_per_token,
        cacheWrite5mTokens: row.cache_write_5m_tokens,
        cacheWrite1hTokens: row.cache_write_1h_tokens,
        cacheWrite5mPricePerToken: row.cache_write_5m_price_per_token,
        cacheWrite1hPricePerToken: row.cache_write_1h_price_per_token,
        cacheTtl: row.cache_ttl,
        rawUsage: row.raw_usage,
        // The token counts of every model turn (openspec `token-tiles-cost-and-per-turn`).
        turnUsage: turnUsagesOf(row.provider, row.raw_usage, row.cache_ttl),
        // Which parts of the first turn were read from the prompt cache (openspec `planner-cache-block-map`).
        cacheMap: cacheMapRow ? cacheMapViewOfCallRow(cacheMapRow) : null,
        cost: row.cost,
        request: row.request,
        response: row.response,
      },
      null,
      2,
    ),
  );
  return 0;
}

main()
  .catch((err) => {
    console.error(err);
    return 1;
  })
  .then(async (code) => {
    await pool.end();
    process.exit(code);
  });
