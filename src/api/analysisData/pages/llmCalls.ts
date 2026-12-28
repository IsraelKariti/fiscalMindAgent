import type { DataPage } from '../types.js';

/**
 * Text columns of `llm_calls`, checked one by one (openspec `analysis-data`):
 * - `status`, `cache_ttl`: a CHECK list in the database.
 * - `purpose`, `provider`, `model`, `app_version`, `fallback_from_provider`,
 *   `fallback_from_model`: no CHECK. Written only by the code, from the stage
 *   list and the model settings of the platform; never from a client, a file or
 *   an answer of a model. Returned as codes (a value that is not shaped like a
 *   code becomes `other`).
 * - `fallback_reason`: no CHECK. Written by `failureReasonLabel`
 *   (src/llm/wireRequest.ts): `timeout`, `network`, `error`, `provider held`
 *   or `status <http status>`. Mapped below to a code list with `other`.
 * - `error`, `response`, `dedicated_key_hint` and the JSON columns `request`,
 *   `sent_bodies`, `raw_usage`, `cache_block_map`: never returned.
 */
export const llmCallsPage: DataPage = {
  name: 'llm-calls',
  permission: 'data.usage',
  rowIs: 'One call to a model.',
  from: 'FROM llm_calls l',
  timeColumn: 'createdAt',
  timeSql: 'l.created_at',
  tieSql: 'l.id',
  tieType: 'uuid',
  filters: { accountantId: 'l.user_id', agentInstanceId: 'l.agent_instance_id', clientId: 'l.client_id' },
  columns: [
    { name: 'id', kind: 'id', meaning: 'The id of the call.', sql: 'l.id' },
    { name: 'createdAt', kind: 'date', meaning: 'When the call ended and was stored. The main date of the row.', sql: 'l.created_at' },
    { name: 'startedAt', kind: 'date', meaning: 'When the call started: createdAt minus durationMs. Empty when the duration is unknown.', sql: `l.created_at - (l.duration_ms * interval '1 millisecond')` },
    { name: 'accountantId', kind: 'id', meaning: 'The accountant the call was made for. Empty for a call of the platform itself.', sql: 'l.user_id' },
    { name: 'agentInstanceId', kind: 'id', meaning: 'The agent the call was made for. See the page agents.', sql: 'l.agent_instance_id' },
    { name: 'clientId', kind: 'id', meaning: 'The client the call was about. Empty for a call with no client.', sql: 'l.client_id' },
    { name: 'fileId', kind: 'id', meaning: 'The file the call read, for a call about one file. See the page files.', sql: 'l.client_file_id' },
    { name: 'messageId', kind: 'id', meaning: 'The message the call belongs to: the client message a screening call checked. See the page messages.', sql: 'l.message_id' },
    { name: 'planRunId', kind: 'id', meaning: 'The planner run the call belongs to. One run = one turn of the conversation; group by it to get the cost of a turn.', sql: 'l.plan_run_id' },
    { name: 'planTurn', kind: 'number', meaning: 'The number of the model turn inside the planner run, from 1.', sql: 'l.plan_turn' },
    { name: 'appVersion', kind: 'code', meaning: 'The version of the platform that made the call.', sql: 'l.app_version' },
    { name: 'stage', kind: 'code', meaning: 'The stage of the platform that made the call, for example planner or file_classification.', sql: 'l.purpose' },
    { name: 'provider', kind: 'code', meaning: 'The company of the model, for example anthropic.', sql: 'l.provider' },
    { name: 'model', kind: 'code', meaning: 'The model that answered.', sql: 'l.model' },
    { name: 'status', kind: 'code', meaning: 'ok or error.', sql: 'l.status' },
    { name: 'attempts', kind: 'number', meaning: 'How many times the request was sent until this result.', sql: 'l.attempts' },
    { name: 'durationMs', kind: 'number', meaning: 'How long the call took, in milliseconds.', sql: 'l.duration_ms' },
    { name: 'inputTokens', kind: 'number', meaning: 'Input tokens that were not read from the cache.', sql: 'l.input_tokens' },
    { name: 'outputTokens', kind: 'number', meaning: 'Output tokens.', sql: 'l.output_tokens' },
    { name: 'thinkingTokens', kind: 'number', meaning: 'Thinking tokens.', sql: 'l.thinking_tokens' },
    { name: 'cachedTokens', kind: 'number', meaning: 'Input tokens read from the cache.', sql: 'l.cached_tokens' },
    { name: 'cacheWriteTokens', kind: 'number', meaning: 'Input tokens written to the cache, all lifetimes together.', sql: 'l.cache_write_tokens' },
    { name: 'cacheWrite5mTokens', kind: 'number', meaning: 'Input tokens written to the 5 minute cache.', sql: 'l.cache_write_5m_tokens' },
    { name: 'cacheWrite1hTokens', kind: 'number', meaning: 'Input tokens written to the 1 hour cache.', sql: 'l.cache_write_1h_tokens' },
    { name: 'cacheTtl', kind: 'code', meaning: 'The cache lifetime the call asked for: 5m or 1h. Empty when it asked for none.', sql: 'l.cache_ttl' },
    { name: 'cost', kind: 'money', meaning: 'The cost of the call in US dollars. Add it up to get a cost per client, per day or per stage.', sql: 'l.cost' },
    { name: 'fallbackFromProvider', kind: 'code', meaning: 'Set when this call ran on the backup model: the company of the first model, which did not answer.', sql: 'l.fallback_from_provider' },
    { name: 'fallbackFromModel', kind: 'code', meaning: 'Set when this call ran on the backup model: the first model, which did not answer.', sql: 'l.fallback_from_model' },
    {
      name: 'fallbackReason',
      kind: 'code',
      meaning: 'Why the first model did not answer: timeout, network, error, provider_held, status_<http status>, or other.',
      sql: `CASE
         WHEN l.fallback_reason IS NULL THEN NULL
         WHEN l.fallback_reason IN ('timeout', 'network', 'error') THEN l.fallback_reason
         WHEN l.fallback_reason = 'provider held' THEN 'provider_held'
         WHEN l.fallback_reason ~ '^status [0-9]{3}$' THEN 'status_' || right(l.fallback_reason, 3)
         ELSE 'other'
       END`,
    },
  ],
};
