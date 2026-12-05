import Anthropic from '@anthropic-ai/sdk';
import type { GenerateContentResponse } from '@google/genai';
import { anthropicUsageMetadata } from './anthropic.js';
import { recordLlmCall, type LlmRequest } from './generate.js';
import { LLM_MODEL_OPTIONS, providerForModel } from './modelCatalog.js';
import { outageKindOf, type KeyScopedKind } from './outageRules.js';

/**
 * The check call of a dedicated Anthropic key (openspec
 * `accountant-anthropic-key`): one minimal model call sent directly with the
 * key, before a key is saved and while a key is set aside. It never goes
 * through runLlmCall — no hold check, no hold opened, no retries. An answered
 * check is recorded as an LLM call of that accountant on that key, so the
 * app's record of the key is complete; a refused check costs nothing at
 * Anthropic and writes no row.
 */

/** The cheapest Anthropic model of the catalog; the first catalog Anthropic model when it is gone. */
const PREFERRED_CHECK_MODEL = 'claude-haiku-4-5';
const CHECK_TIMEOUT_MS = 20_000;
const CHECK_MAX_TOKENS = 16;

export function keyCheckModel(): string {
  const options = LLM_MODEL_OPTIONS as readonly string[];
  if (options.includes(PREFERRED_CHECK_MODEL)) return PREFERRED_CHECK_MODEL;
  return options.find((m) => providerForModel(m) === 'anthropic') ?? PREFERRED_CHECK_MODEL;
}

export type KeyCheckResult =
  | { ok: true }
  /** `kind` is null when the failure says nothing about the key: Anthropic was unreachable, timed out or had a server error. */
  | { ok: false; kind: KeyScopedKind | null; error: string };

/**
 * What a failed check says about the key. Anthropic's refusal of the key or
 * its workspace is the kind the hold rules already name; a failure without an
 * answer (network, timeout, server error) says nothing about the key; any
 * other refusal of this fixed request can only be about the key. Pure.
 */
export function keyCheckFailureKind(err: unknown): KeyScopedKind | null {
  const kind = outageKindOf(err);
  if (kind === 'auth' || kind === 'billing' || kind === 'quota' || kind === 'rate_limit') return kind;
  if (kind === 'server' || kind === 'unreachable') return null;
  if (err instanceof Anthropic.APIError && typeof err.status === 'number' && err.status >= 400 && err.status < 500) return 'auth';
  return null;
}

export async function checkAnthropicKey(apiKey: string, owner: { userId: string; hint: string }): Promise<KeyCheckResult> {
  const model = keyCheckModel();
  const startedAt = Date.now();
  try {
    const client = new Anthropic({ apiKey, maxRetries: 0 });
    const response = await client.messages.create(
      { model, max_tokens: CHECK_MAX_TOKENS, messages: [{ role: 'user', content: 'ping' }] },
      { timeout: CHECK_TIMEOUT_MS },
    );
    const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
    const request: LlmRequest = { model, contents: 'ping' };
    const recorded = {
      text: text || undefined,
      usageMetadata: anthropicUsageMetadata(response.usage, null),
      rawUsage: [response.usage],
    } as unknown as GenerateContentResponse;
    // Awaited: the admin page reads the key's totals right after the check.
    await recordLlmCall(
      { userId: owner.userId, agentInstanceId: null, clientId: null, purpose: 'key_check' },
      request,
      'anthropic',
      null,
      startedAt,
      1,
      { response: recorded, traceSteps: false },
      owner.hint,
    );
    return { ok: true };
  } catch (err) {
    return { ok: false, kind: keyCheckFailureKind(err), error: err instanceof Error ? err.message : String(err) };
  }
}
