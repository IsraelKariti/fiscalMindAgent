import Anthropic from '@anthropic-ai/sdk';
import type { Content, GenerateContentResponse, Part } from '@google/genai';
import type { genaiClient } from './client.js';
import { env } from '../config/env.js';
import { restoreOmittedNulls } from './anthropicSchema.js';
import { declaredToolsOf } from './requestLog.js';
import { anthropicTranscriptMessages, callsFromAnthropicContent, toAnthropicTools } from './toolTransport.js';
import type { TranscriptItem } from './toolLoop.js';
import { cacheMarksOf, sentCacheTtlOf, sentRequestOf, splitInputBlocks, type CacheMark, type InputBlocks } from './wireRequest.js';
import type { ToolContinuation } from './requestLog.js';
import type { CacheTtl } from './cost.js';

type GeminiRequest = Parameters<typeof genaiClient.models.generateContent>[0] & {
  transcript?: readonly TranscriptItem[];
  /** The admin's cache lifetime at call time (llmCall.ts); absent = the default. */
  cacheTtl?: CacheTtl;
  /** The block cuts of a string input and the end of its reusable start (the planner). */
  inputBlocks?: InputBlocks;
  /** The loop rule of a tool-loop stage: its presence puts the moving mark on the newest message. */
  continuation?: ToolContinuation;
};

/**
 * Anthropic's usage block in the Gemini convention the call log uses
 * (openspec `llm-call-cache-usage`). Anthropic's input_tokens EXCLUDES cache
 * reads and cache writes; ours includes both (cached and cache-write are
 * subsets of input). Cache-write tokens are split by lifetime from the
 * provider's own breakdown; an answer without the breakdown counts them all
 * under the lifetime the request asked for. Pure, so the tests pin it.
 */
export function anthropicUsageMetadata(
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_read_input_tokens?: number | null;
    cache_creation_input_tokens?: number | null;
    cache_creation?: { ephemeral_5m_input_tokens?: number | null; ephemeral_1h_input_tokens?: number | null } | null;
  },
  sentTtl: CacheTtl | null,
): {
  promptTokenCount: number;
  candidatesTokenCount: number;
  thoughtsTokenCount: number;
  cachedContentTokenCount: number;
  cacheWrite5mTokenCount: number;
  cacheWrite1hTokenCount: number;
} {
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const cacheCreation = usage.cache_creation_input_tokens ?? 0;
  const breakdown = usage.cache_creation;
  const hasBreakdown = breakdown != null && (breakdown.ephemeral_5m_input_tokens != null || breakdown.ephemeral_1h_input_tokens != null);
  const write1h = hasBreakdown ? (breakdown.ephemeral_1h_input_tokens ?? 0) : sentTtl === '1h' ? cacheCreation : 0;
  const write5m = hasBreakdown ? (breakdown.ephemeral_5m_input_tokens ?? 0) : cacheCreation - write1h;
  return {
    promptTokenCount: usage.input_tokens + cacheRead + write5m + write1h,
    // Anthropic folds thinking tokens into output_tokens and bills them at
    // the output rate, so reporting them all as output keeps costs right.
    candidatesTokenCount: usage.output_tokens,
    thoughtsTokenCount: 0,
    cachedContentTokenCount: cacheRead,
    cacheWrite5mTokenCount: write5m,
    cacheWrite1hTokenCount: write1h,
  };
}

/**
 * The Messages API requires max_tokens. The agents' answers are JSON decisions
 * far below this; on Claude Opus 5 / Sonnet 5 adaptive thinking (on by
 * default) also spends from it.
 */
const MAX_TOKENS = 16_000;

/**
 * One client per API key: the generic key (ANTHROPIC_API_KEY) and each
 * accountant's dedicated keys (openspec `accountant-anthropic-key`). The map
 * is bounded by the number of keys ever used by this process; a replaced key
 * leaves one idle client behind, which holds no connection.
 */
const clients = new Map<string, Anthropic>();

function getClient(apiKey?: string): Anthropic {
  const key = apiKey ?? env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set but an Anthropic model was requested');
  let client = clients.get(key);
  if (!client) {
    // maxRetries: 0 — generateWithRetry owns the retry/backoff policy for every provider.
    client = new Anthropic({ apiKey: key, maxRetries: 0 });
    clients.set(key, client);
  }
  return client;
}

/**
 * The token count of a request, from Anthropic's token-counting endpoint
 * (openspec `planner-cache-block-map`). The endpoint is free and has its own
 * rate limit; the count is the provider's estimate. `apiKey` is an
 * accountant's dedicated key; without it the generic key serves.
 */
export async function countTokensAnthropic(request: Record<string, unknown>, apiKey?: string): Promise<number> {
  const result = await getClient(apiKey).messages.countTokens(request as unknown as Anthropic.MessageCountTokensParams, { timeout: 60_000 });
  return result.input_tokens;
}

function partToBlock(part: Part): Anthropic.ContentBlockParam {
  if (part.text !== undefined) return { type: 'text', text: part.text };
  const inline = part.inlineData;
  if (inline?.data && inline.mimeType) {
    if (inline.mimeType.startsWith('image/')) {
      return {
        type: 'image',
        source: {
          type: 'base64',
          media_type: inline.mimeType as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp',
          data: inline.data,
        },
      };
    }
    // Plain text (a spreadsheet's rendering, shared/modelFile.ts): a text document, not a PDF.
    if (inline.mimeType.startsWith('text/')) {
      return { type: 'document', source: { type: 'text', media_type: 'text/plain', data: Buffer.from(inline.data, 'base64').toString('utf8') } };
    }
    // Non-image binaries (in practice: PDFs).
    return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: inline.data } };
  }
  throw new Error('unsupported Gemini part for Anthropic translation');
}

/**
 * Our callers pass either a bare string or an array of {role, parts} turns.
 * A string with block cuts becomes one user message of several text blocks
 * (the same text, cut where the cache can reuse its start).
 */
function toMessages(contents: GeminiRequest['contents'], inputBlocks?: InputBlocks): Anthropic.MessageParam[] {
  if (typeof contents === 'string') {
    if (!inputBlocks) return [{ role: 'user', content: contents }];
    return [{ role: 'user', content: splitInputBlocks(contents, inputBlocks).map((text) => ({ type: 'text' as const, text })) }];
  }
  if (!Array.isArray(contents)) throw new Error('unsupported Gemini contents shape for Anthropic translation');
  return contents.map((turn) => {
    if (typeof turn === 'string') return { role: 'user' as const, content: turn };
    const content = turn as Content;
    return {
      role: content.role === 'model' ? ('assistant' as const) : ('user' as const),
      content: (content.parts ?? []).map(partToBlock),
    };
  });
}

/** A content block that can carry a cache mark (every block a user message of ours holds). */
type MarkableBlock = Exclude<Anthropic.ContentBlockParam, Anthropic.ThinkingBlockParam | Anthropic.RedactedThinkingBlockParam>;

/** The message with one of its blocks marked (a string content becomes one text block); the other blocks are untouched. */
function withMarkedBlock(message: Anthropic.MessageParam, index: number, mark: CacheMark): Anthropic.MessageParam {
  const cache_control = { type: 'ephemeral' as const, ttl: mark.ttl };
  if (typeof message.content === 'string') return { ...message, content: [{ type: 'text', text: message.content, cache_control }] };
  const at = index < 0 ? message.content.length + index : index;
  return { ...message, content: message.content.map((block, i) => (i === at ? ({ ...(block as MarkableBlock), cache_control } as Anthropic.ContentBlockParam) : block)) };
}

/**
 * Puts the input marks and the moving mark on the messages (openspec
 * `llm-call-cache-usage`, wireRequest.ts `cacheMarksOf`): each input mark on
 * its block of the input, the moving one on the last block of the newest message —
 * the input on turn 1, the tool results (or the corrective note) afterwards.
 * The newest message of a request is always ours (a user message), so its
 * last block can always carry a mark.
 */
export function withCacheMarks(messages: Anthropic.MessageParam[], marks: readonly CacheMark[]): Anthropic.MessageParam[] {
  const out = [...messages];
  for (const input of marks) {
    if (input.at === 'input' && out.length > 0 && input.block !== undefined) out[0] = withMarkedBlock(out[0]!, input.block, input);
  }
  const last = marks.find((m) => m.at === 'last_message');
  const lastIndex = out.length - 1;
  if (last && lastIndex >= 0 && out[lastIndex]!.role === 'user') out[lastIndex] = withMarkedBlock(out[lastIndex]!, -1, last);
  return out;
}

/**
 * Serves a Gemini-shaped generateContent request via Anthropic's Messages API,
 * returning a GenerateContentResponse-compatible object — the same contract as
 * openai.ts, covering exactly what the agents use: text + inlineData contents,
 * systemInstruction, responseJsonSchema OR tools (tool choice left to the
 * model, parallel calls allowed, the calls returned as `functionCalls` with
 * their ids; a `transcript` of earlier turns and tool results is replayed
 * after the prompt — toolLoop.ts), and token usage.
 * `temperature` is intentionally NOT forwarded — Claude Opus 5 / Sonnet 5
 * reject sampling params. `thinking` is left at each model's default (adaptive
 * on Opus 5 / Sonnet 5, off on Haiku 4.5).
 * `apiKey` is an accountant's dedicated key; without it the generic key
 * serves (generate.ts decides, and never omits it for an accountant that has
 * dedicated keys).
 */
export async function generateContentAnthropic(
  request: GeminiRequest,
  apiKey?: string,
  /** Told the request body right before it is sent (openspec `llm-call-modal-raw-payload`): the same object the SDK gets. */
  onBody?: (body: unknown) => void,
): Promise<GenerateContentResponse> {
  const body = anthropicBodyOf(request);
  onBody?.(body);
  return sendAnthropicBody(body, {
    apiKey,
    timeoutMs: request.config?.httpOptions?.timeout,
    jsonSchema: request.config?.responseJsonSchema,
    // The lifetime of the cache mark, from the same rule the call row records (wireRequest.ts).
    cacheTtl: sentCacheTtlOf('anthropic', request),
  });
}

/**
 * Sends a ready Messages API body and returns the Gemini-shaped answer: the
 * one send path of this adapter. `generateContentAnthropic` builds its body
 * and comes here; the rerun of a stored call (openspec
 * `admin-model-comparison`, callRerun.ts) comes here with the stored body.
 * One attempt, no retry — the caller owns that policy. `jsonSchema` is the
 * declared schema of a form-answer stage (its omitted nulls are put back);
 * `cacheTtl` is the lifetime the request asked for, used only when the
 * provider's usage block has no per-lifetime breakdown.
 */
export async function sendAnthropicBody(
  body: Anthropic.MessageCreateParamsNonStreaming,
  opts: { apiKey?: string; timeoutMs?: number; jsonSchema?: unknown; cacheTtl?: CacheTtl | null } = {},
): Promise<GenerateContentResponse> {
  const response = await getClient(opts.apiKey).messages.create(body, { timeout: opts.timeoutMs });
  return anthropicAnswerOf(response, opts.jsonSchema, opts.cacheTtl ?? null);
}

/**
 * The Messages API request body of a Gemini-shaped request: exactly the object
 * the SDK is given. No key, no header, no timeout — those travel apart.
 */
export function anthropicBodyOf(request: GeminiRequest): Anthropic.MessageCreateParamsNonStreaming {
  const systemInstruction = request.config?.systemInstruction;
  if (systemInstruction !== undefined && typeof systemInstruction !== 'string') {
    throw new Error('unsupported systemInstruction shape for Anthropic translation');
  }
  const jsonSchema = request.config?.responseJsonSchema;
  const tools = declaredToolsOf(request.config);
  // The schema as sent comes from wireRequest.ts — the same copy the call log
  // stores, so the log can never drift from the wire.
  const sentSchema = sentRequestOf('anthropic', request)?.responseJsonSchema;
  // The lifetime of the cache mark, from the same rule the call row records (wireRequest.ts).
  const cacheTtl = sentCacheTtlOf('anthropic', request);

  return {
      model: request.model,
      max_tokens: MAX_TOKENS,
      // Prompt caching is opt-in on Anthropic. The mark on the system block
      // caches everything before it too (tools render first), so a repeat call
      // within the lifetime reads tools + system at the cache-read rate. A
      // stage that cut its input marks the end of the input's reusable start,
      // and a tool loop marks the end of its newest message, so the next turn
      // reads everything this one sent. Prompts under the model's minimum
      // cacheable size are simply not cached.
      messages: withCacheMarks(
        [...toMessages(request.contents, request.inputBlocks), ...anthropicTranscriptMessages(request.transcript ?? [])],
        cacheMarksOf('anthropic', request),
      ),
      ...(systemInstruction
        ? {
            system: [
              {
                type: 'text' as const,
                text: systemInstruction,
                ...(cacheTtl ? { cache_control: { type: 'ephemeral' as const, ttl: cacheTtl } } : {}),
              },
            ],
          }
        : {}),
      ...(jsonSchema
        ? { output_config: { format: { type: 'json_schema' as const, schema: sentSchema as Record<string, unknown> } } }
        : {}),
      ...(tools.length > 0 ? { tools: toAnthropicTools(tools), tool_choice: { type: 'auto' as const } } : {}),
  };
}

/** The Gemini-shaped answer of a Messages API response. */
function anthropicAnswerOf(response: Anthropic.Message, jsonSchema: unknown, cacheTtl: ReturnType<typeof sentCacheTtlOf>): GenerateContentResponse {
  if (response.stop_reason === 'refusal') {
    throw new Error(`Anthropic model refused the request: ${response.stop_details?.explanation ?? 'no explanation'}`);
  }

  const calls = callsFromAnthropicContent(response.content);
  let text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map((block) => block.text)
    .join('');
  // toAnthropicSchema turned "null when unused" fields into "omitted when
  // unused"; put the explicit nulls back so callers see the Gemini-shaped
  // answer their Zod schemas expect. `restoredFields` (the paths filled) rides
  // on the response for the `restore_answer` trace step (wireRequest.ts).
  let restoredFields: string[] | undefined;
  if (text && jsonSchema) {
    try {
      const filled: string[] = [];
      text = JSON.stringify(restoreOmittedNulls(jsonSchema, JSON.parse(text), filled));
      restoredFields = filled;
    } catch {
      // Not parseable JSON — hand it through; the caller's validation owns the rejection.
    }
  }
  return {
    text: text || undefined,
    ...(calls.length > 0 ? { functionCalls: calls } : {}),
    ...(restoredFields ? { restoredFields } : {}),
    // The answer's own blocks (thinking included) and id, replayed by the loop's next turn.
    providerTurn: response.content,
    responseId: response.id,
    usageMetadata: anthropicUsageMetadata(response.usage, cacheTtl),
    // The provider's usage block as returned, for the call row (openspec `llm-call-cache-usage`).
    rawUsage: [response.usage],
  } as unknown as GenerateContentResponse;
}
