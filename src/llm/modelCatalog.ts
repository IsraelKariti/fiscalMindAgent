/**
 * The static model catalog — pure (no env/DB imports) so config schemas and
 * tests can use it; availability filtering (API keys) lives in
 * modelSettings.ts, which re-exports everything here.
 */

/**
 * Models the admin can pick from. Each id must exist in LiteLLM's pricing
 * registry — as `gemini/<id>` for Gemini models, bare `<id>` for OpenAI and
 * Anthropic — or cost tracking goes dark (see pricing.ts).
 */
export const LLM_MODEL_OPTIONS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.7-flash',
  'gemini-2.5-pro',
  'gemini-3.1-pro-preview',
  'gpt-5',
  'gpt-5-mini',
  'gpt-5-nano',
  'gpt-5-pro',
  'gpt-5.1',
  'gpt-5.2',
  'gpt-5.2-pro',
  'gpt-5.4',
  'gpt-5.4-mini',
  'gpt-5.4-nano',
  'gpt-5.4-pro',
  'gpt-5.5',
  'gpt-5.5-pro',
  'gpt-5.6-sol',
  'gpt-5.6-terra',
  'gpt-5.6-luna',
  'gpt-6-astra',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
  'claude-sonnet-5',
  'claude-haiku-5-5',
  'claude-opus-4-8',
  'claude-opus-4-7',
  'claude-opus-4-6',
  'claude-sonnet-4-6',
  'claude-opus-4-5',
  'claude-sonnet-4-5',
  'claude-haiku-4-5',
  'claude-opus-4-1',
  'claude-opus-4-20250514',
  'claude-sonnet-4-20250514',
  'claude-3-7-sonnet-20250219',
] as const;

export type LlmModelOption = (typeof LLM_MODEL_OPTIONS)[number];

export type LlmProvider = 'gemini' | 'openai' | 'anthropic';

/** Which API a model id is served by (generate.ts routes on this). */
export function providerForModel(model: string): LlmProvider {
  if (model.startsWith('gpt-')) return 'openai';
  if (model.startsWith('claude-')) return 'anthropic';
  return 'gemini';
}

/**
 * True when both models are served by the same provider. A stage's backup
 * model must be elsewhere (openspec `llm-model-settings`): a provider outage
 * takes every model of that provider down with it.
 */
export function backupConflict(primary: string, backup: string): boolean {
  return providerForModel(primary) === providerForModel(backup);
}

/**
 * The pipeline's LLM call sites, by their llm_calls.purpose value. The admin
 * can pin a default model and a backup model to each (modelSettings.ts).
 */
export const LLM_CALL_PURPOSES = [
  'planner',
  'message_judge',
  'questionnaire_schema_mapping',
  'injection_detection_llm',
  'page_orientation',
  'file_splitting',
  'file_classification',
  'file_content_extraction',
] as const;
export type LlmCallPurpose = (typeof LLM_CALL_PURPOSES)[number];
