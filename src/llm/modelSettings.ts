import * as appSettings from '../db/queries/appSettings.js';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import {
  LLM_CALL_PURPOSES,
  LLM_MODEL_OPTIONS,
  backupConflict,
  providerForModel,
  type LlmCallPurpose,
  type LlmModelOption,
} from './modelCatalog.js';
import { cacheTtlOf, type CacheTtl } from './cost.js';
import { DEFAULT_JUDGE_MODE, judgeModeOf, type JudgeMode } from '../agents/shared/messageJudgeMode.js';

export { CACHE_TTL_OPTIONS, DEFAULT_CACHE_TTL, cacheTtlOf } from './cost.js';
export type { CacheTtl } from './cost.js';

// The static catalog itself is pure and lives in modelCatalog.ts (schemas and
// tests import it without dragging in env/DB); re-exported here so existing
// import sites keep working.
export { LLM_CALL_PURPOSES, LLM_MODEL_OPTIONS, backupConflict, providerForModel } from './modelCatalog.js';
export type { LlmCallPurpose, LlmModelOption, LlmProvider } from './modelCatalog.js';

export const GEMINI_MODEL_SETTING_KEY = 'gemini_model';

/**
 * app_settings key of the model of one stage of one agent type (openspec
 * `agent-type-model-settings`; absent = the platform-wide model).
 */
export function purposeModelSettingKey(agentType: string, purpose: LlmCallPurpose): string {
  return `llm_model:${agentType}:${purpose}`;
}

/** app_settings key of the backup model of one stage of one agent type (absent = no backup). */
export function purposeBackupSettingKey(agentType: string, purpose: LlmCallPurpose): string {
  return `llm_backup_model:${agentType}:${purpose}`;
}

/**
 * The options actually selectable right now: OpenAI/Anthropic models only
 * appear once their API key is set, so the admin can never route every agent
 * onto a provider the deployment cannot call.
 */
export function availableModelOptions(): readonly LlmModelOption[] {
  return LLM_MODEL_OPTIONS.filter((m) => {
    const provider = providerForModel(m);
    if (provider === 'openai') return Boolean(env.OPENAI_API_KEY);
    if (provider === 'anthropic') return Boolean(env.ANTHROPIC_API_KEY);
    return true;
  });
}

export interface GeminiModelState {
  model: string;
  /** True when the model comes from the admin-saved setting rather than the env default. */
  isCustom: boolean;
  updatedAt: Date | null;
}

function resolve(row: { value: string; updated_at: Date } | null): GeminiModelState {
  // A saved value that later dropped out of the options list (or became
  // unavailable, e.g. a GPT model after OPENAI_API_KEY was removed) falls back
  // to the env default instead of silently calling an unreachable model.
  if (row && (availableModelOptions() as readonly string[]).includes(row.value)) {
    return { model: row.value, isCustom: true, updatedAt: row.updated_at };
  }
  return { model: env.GEMINI_MODEL, isCustom: false, updatedAt: null };
}

/**
 * The model an LLM call runs on. Each agent type has its own model per stage
 * (openspec `agent-type-model-settings`): the admin's pick for this agent
 * type and stage when one is set (and its provider is still available), else
 * the platform-wide admin-saved setting, else the GEMINI_MODEL env default. A
 * call with no agent type (`agentType` null) runs on the platform-wide
 * model. Read from the DB per call so the web and worker processes pick up a
 * change without a restart.
 */
export async function getGeminiModel(purpose?: LlmCallPurpose, agentType?: string | null): Promise<string> {
  if (purpose && agentType) {
    const override = await getPurposeModel(agentType, purpose);
    if (override) return override;
  }
  return (await getGeminiModelState()).model;
}

/** The admin's model of one stage of one agent type, or null when unset/unavailable (-> platform-wide model). */
export async function getPurposeModel(agentType: string, purpose: LlmCallPurpose): Promise<string | null> {
  const row = await appSettings.get(purposeModelSettingKey(agentType, purpose));
  return row && (availableModelOptions() as readonly string[]).includes(row.value) ? row.value : null;
}

export async function getPurposeModels(agentType: string): Promise<Record<LlmCallPurpose, string | null>> {
  const entries = await Promise.all(LLM_CALL_PURPOSES.map(async (p) => [p, await getPurposeModel(agentType, p)] as const));
  return Object.fromEntries(entries) as Record<LlmCallPurpose, string | null>;
}

/** Pin (or with null, unpin) the model of one stage of one agent type. */
export async function savePurposeModel(agentType: string, purpose: LlmCallPurpose, model: LlmModelOption | null): Promise<void> {
  if (model === null) await appSettings.remove(purposeModelSettingKey(agentType, purpose));
  else await appSettings.upsert(purposeModelSettingKey(agentType, purpose), model);
}

/**
 * The admin's backup model of one stage of one agent type, or null when unset
 * or no longer available (its provider's API key removed). Stored as saved:
 * whether it still sits on another provider than the primary is checked where
 * it is used (resolveBackupModel) and where it is saved (the admin routes).
 */
export async function getPurposeBackupModel(agentType: string, purpose: LlmCallPurpose): Promise<string | null> {
  const row = await appSettings.get(purposeBackupSettingKey(agentType, purpose));
  return row && (availableModelOptions() as readonly string[]).includes(row.value) ? row.value : null;
}

export async function getPurposeBackupModels(agentType: string): Promise<Record<LlmCallPurpose, string | null>> {
  const entries = await Promise.all(LLM_CALL_PURPOSES.map(async (p) => [p, await getPurposeBackupModel(agentType, p)] as const));
  return Object.fromEntries(entries) as Record<LlmCallPurpose, string | null>;
}

/** Set (or with null, clear) the backup model of one stage of one agent type. */
export async function savePurposeBackupModel(agentType: string, purpose: LlmCallPurpose, model: LlmModelOption | null): Promise<void> {
  if (model === null) await appSettings.remove(purposeBackupSettingKey(agentType, purpose));
  else await appSettings.upsert(purposeBackupSettingKey(agentType, purpose), model);
}

/**
 * The model a call of this purpose and agent type falls back to when
 * `primaryModel` does not answer (openspec `llm-model-settings`), or null
 * when the stage has no usable backup: no agent type, none set, its provider
 * unavailable, or — defensively, the admin routes refuse such a pair — the
 * same provider as the primary.
 */
export async function resolveBackupModel(purpose: LlmCallPurpose, primaryModel: string, agentType?: string | null): Promise<string | null> {
  if (!agentType) return null;
  const backup = await getPurposeBackupModel(agentType, purpose);
  return backup && !backupConflict(primaryModel, backup) ? backup : null;
}

export async function getGeminiModelState(): Promise<GeminiModelState> {
  return resolve(await appSettings.get(GEMINI_MODEL_SETTING_KEY));
}

export async function saveGeminiModel(model: LlmModelOption): Promise<void> {
  await appSettings.upsert(GEMINI_MODEL_SETTING_KEY, model);
}

/** app_settings key of the Anthropic prompt-cache lifetime of one agent type (absent = 5 minutes). */
export function anthropicCacheTtlSettingKey(agentType: string): string {
  return `anthropic_cache_ttl:${agentType}`;
}

/**
 * The lifetime the Anthropic requests of one agent type ask the prompt cache
 * for (openspec `llm-model-settings`): one admin setting per agent type, read
 * per call so a change applies from the next call without a restart. A call
 * with no agent type takes the default.
 */
export async function getAnthropicCacheTtl(agentType?: string | null): Promise<CacheTtl> {
  if (!agentType) return cacheTtlOf(undefined);
  return cacheTtlOf((await appSettings.get(anthropicCacheTtlSettingKey(agentType)))?.value);
}

export async function saveAnthropicCacheTtl(agentType: string, ttl: CacheTtl): Promise<void> {
  await appSettings.upsert(anthropicCacheTtlSettingKey(agentType), ttl);
}

/** app_settings key of the mode of the message judge of one agent type (absent = record only). */
export function messageJudgeModeSettingKey(agentType: string): string {
  return `message_judge_mode:${agentType}`;
}

/**
 * The mode of the message judge of one agent type (openspec `message-judge`):
 * one admin setting per agent type, read per planner run so a change applies
 * from the next run without a restart. A call with no agent type takes the
 * default.
 */
export async function getMessageJudgeMode(agentType?: string | null): Promise<JudgeMode> {
  if (!agentType) return DEFAULT_JUDGE_MODE;
  return judgeModeOf((await appSettings.get(messageJudgeModeSettingKey(agentType)))?.value);
}

export async function saveMessageJudgeMode(agentType: string, mode: JudgeMode): Promise<void> {
  await appSettings.upsert(messageJudgeModeSettingKey(agentType), mode);
}

/**
 * The agent type of an agent instance (openspec `agent-type-model-settings`):
 * how a call finds the models of its agent type. An instance never changes its
 * type and is never deleted, so a found type is kept in the process.
 */
const agentTypeByInstance = new Map<string, string>();

export async function agentTypeOfInstance(
  agentInstanceId: string | null | undefined,
  lookup: (id: string) => Promise<string | null> = lookupAgentType,
): Promise<string | null> {
  if (!agentInstanceId) return null;
  const known = agentTypeByInstance.get(agentInstanceId);
  if (known) return known;
  const found = await lookup(agentInstanceId);
  if (found) agentTypeByInstance.set(agentInstanceId, found);
  return found;
}

async function lookupAgentType(id: string): Promise<string | null> {
  const { rows } = await pool.query<{ agent_type: string }>('SELECT agent_type FROM agent_instances WHERE id = $1', [id]);
  return rows[0]?.agent_type ?? null;
}
