import type { Content, GenerateContentResponse, Part } from '@google/genai';
import type { genaiClient } from './client.js';
import { env } from '../config/env.js';
import { declaredToolsOf, type ToolContinuation } from './requestLog.js';
import { callsFromOpenAiOutput, openAiContinuationInput, openAiPreviousResponseId, toOpenAiTools, type OpenAiResponseData } from './toolTransport.js';
import type { TranscriptItem } from './toolLoop.js';
import { sentRequestOf } from './wireRequest.js';

const OPENAI_RESPONSES_URL = 'https://api.openai.com/v1/responses';

/** Carries the HTTP status so generate.ts can apply the same retry policy as for Gemini's ApiError. */
export class OpenAiApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'OpenAiApiError';
  }
}

type GeminiRequest = Parameters<typeof genaiClient.models.generateContent>[0] & { continuation?: ToolContinuation; transcript?: readonly TranscriptItem[] };

interface OpenAiContentItem {
  type: 'input_text' | 'output_text' | 'input_image' | 'input_file';
  text?: string;
  image_url?: string;
  filename?: string;
  file_data?: string;
}

interface OpenAiInputItem {
  role: 'user' | 'assistant';
  content: OpenAiContentItem[];
}

function partToContentItem(part: Part, role: 'user' | 'assistant'): OpenAiContentItem {
  if (part.text !== undefined) {
    return { type: role === 'assistant' ? 'output_text' : 'input_text', text: part.text };
  }
  const inline = part.inlineData;
  if (inline?.data && inline.mimeType) {
    const dataUrl = `data:${inline.mimeType};base64,${inline.data}`;
    if (inline.mimeType.startsWith('image/')) return { type: 'input_image', image_url: dataUrl };
    // Plain text (a spreadsheet's rendering, shared/modelFile.ts): sent as the text it is.
    if (inline.mimeType.startsWith('text/')) {
      return { type: role === 'assistant' ? 'output_text' : 'input_text', text: Buffer.from(inline.data, 'base64').toString('utf8') };
    }
    // Non-image binaries (in practice: PDFs). The Responses API requires a
    // filename alongside inline file data; the callers don't thread one
    // through, so a placeholder does.
    return { type: 'input_file', filename: 'document.pdf', file_data: dataUrl };
  }
  throw new Error('unsupported Gemini part for OpenAI translation');
}

/** Our callers pass either a bare string or an array of {role, parts} turns. */
function toInput(contents: GeminiRequest['contents']): OpenAiInputItem[] {
  if (typeof contents === 'string') {
    return [{ role: 'user', content: [{ type: 'input_text', text: contents }] }];
  }
  if (!Array.isArray(contents)) throw new Error('unsupported Gemini contents shape for OpenAI translation');
  return contents.map((turn) => {
    if (typeof turn === 'string') {
      return { role: 'user' as const, content: [{ type: 'input_text' as const, text: turn }] };
    }
    const content = turn as Content;
    const role = content.role === 'model' ? ('assistant' as const) : ('user' as const);
    return { role, content: (content.parts ?? []).map((p) => partToContentItem(p, role)) };
  });
}

function extractText(output: unknown): string {
  if (!Array.isArray(output)) return '';
  return output
    .filter((item): item is { type: string; content?: unknown } => typeof item === 'object' && item !== null)
    .filter((item) => item.type === 'message' && Array.isArray(item.content))
    .flatMap((item) => item.content as { type?: string; text?: string }[])
    .filter((c) => c.type === 'output_text' && typeof c.text === 'string')
    .map((c) => c.text)
    .join('');
}

/**
 * OpenAI's usage block in the Gemini convention the call log uses. Pure, and
 * shared with turnUsage.ts so a turn's tiles and the stored sums use one
 * mapping (openspec `token-tiles-cost-and-per-turn`).
 */
export function openAiUsageMetadata(usage: OpenAiResponseData['usage'] | null | undefined): {
  promptTokenCount: number;
  candidatesTokenCount: number;
  thoughtsTokenCount: number;
  cachedContentTokenCount: number;
} {
  const outputTokens = usage?.output_tokens ?? 0;
  const reasoningTokens = usage?.output_tokens_details?.reasoning_tokens ?? 0;
  return {
    promptTokenCount: usage?.input_tokens ?? 0,
    // OpenAI's output_tokens includes reasoning; Gemini reports them apart,
    // and usageFromResponse/pricing assume the disjoint convention.
    candidatesTokenCount: Math.max(0, outputTokens - reasoningTokens),
    thoughtsTokenCount: reasoningTokens,
    // Like Gemini's cachedContentTokenCount, OpenAI's cached_tokens are a
    // subset of input_tokens — the convention usageFromResponse assumes.
    cachedContentTokenCount: usage?.input_tokens_details?.cached_tokens ?? 0,
  };
}

/**
 * Serves a Gemini-shaped generateContent request via OpenAI's Responses API,
 * returning a GenerateContentResponse-compatible object, so the agents' call
 * sites stay provider-agnostic. Covers exactly what they use: text +
 * inlineData contents, systemInstruction, responseJsonSchema OR tools (the
 * calls returned as `functionCalls` with their ids; a `transcript` of earlier
 * turns continues the previous response — toolLoop.ts), and token usage.
 * `temperature` is intentionally NOT forwarded — the GPT-5 reasoning family
 * rejects non-default values.
 */
export async function generateContentOpenAI(
  request: GeminiRequest,
  /** Told the request body right before it is sent (openspec `llm-call-modal-raw-payload`): the same object that is serialized. */
  onBody?: (body: unknown) => void,
): Promise<GenerateContentResponse> {
  if (!env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not set but an OpenAI model was requested');
  const body = openAiBodyOf(request);
  onBody?.(body);
  const timeoutMs = request.config?.httpOptions?.timeout;
  const res = await fetch(OPENAI_RESPONSES_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
  });
  if (!res.ok) {
    const errBody = (await res.text().catch(() => '')).slice(0, 500);
    throw new OpenAiApiError(res.status, `OpenAI HTTP ${res.status}: ${errBody}`);
  }
  const data = (await res.json()) as OpenAiResponseData;
  const output = Array.isArray(data.output) ? data.output : [];
  const calls = callsFromOpenAiOutput(output);
  const text = extractText(output);
  return {
    text: text || undefined,
    ...(calls.length > 0 ? { functionCalls: calls } : {}),
    // The response id the loop's next turn continues from (toolLoop.ts).
    responseId: data.id,
    usageMetadata: openAiUsageMetadata(data.usage),
    // The provider's usage block as returned, for the call row (openspec `llm-call-cache-usage`).
    ...(data.usage ? { rawUsage: [data.usage] } : {}),
  } as GenerateContentResponse;
}

/**
 * The Responses API request body of a Gemini-shaped request: exactly the
 * object that is serialized and sent. The key travels in a header, never here.
 */
export function openAiBodyOf(request: GeminiRequest): Record<string, unknown> {
  const systemInstruction = request.config?.systemInstruction;
  if (systemInstruction !== undefined && typeof systemInstruction !== 'string') {
    throw new Error('unsupported systemInstruction shape for OpenAI translation');
  }
  const jsonSchema = request.config?.responseJsonSchema;

  const tools = declaredToolsOf(request.config);
  const previousResponseId = openAiPreviousResponseId(request.transcript ?? []);
  let body: Record<string, unknown>;
  if (previousResponseId !== null) {
    // A later turn of the tool loop (toolLoop.ts): the request names the previous
    // response, so the server keeps the input, the model's answers and its
    // reasoning items; the input is the results of the last turn's calls (and a
    // corrective note when the turn made no call). The server does NOT keep the
    // instructions from one response to the next, so every turn sends them
    // again (openspec `openai-loop-resend-instructions`): the same string as the
    // first turn, which also keeps the start of the request equal to turn 1.
    body = {
      model: request.model,
      previous_response_id: previousResponseId,
      input: openAiContinuationInput(request.transcript ?? []),
      tools: toOpenAiTools(tools),
      tool_choice: 'auto',
      parallel_tool_calls: true,
    };
    if (systemInstruction) body.instructions = systemInstruction;
  } else {
    body = {
      model: request.model,
      input: toInput(request.contents),
    };
    if (systemInstruction) body.instructions = systemInstruction;
    if (jsonSchema) {
      // strict:true — every stage schema already meets OpenAI's strict-mode
      // shape (every property required, additionalProperties:false on every
      // object, null unions as type arrays / anyOf), so the model's answer is
      // guaranteed to match the schema word for word (checked 2026-10-14).
      // The schema as sent comes from wireRequest.ts, the copy the call log stores.
      body.text = { format: { type: 'json_schema', name: 'response', strict: true, schema: sentRequestOf('openai', request)?.responseJsonSchema } };
    }
    if (tools.length > 0) {
      // The planner's flat tools: the tool choice is the model's (a turn may be text only), several calls in one turn allowed.
      body.tools = toOpenAiTools(tools);
      body.tool_choice = 'auto';
      body.parallel_tool_calls = true;
    }
  }
  return body;
}
