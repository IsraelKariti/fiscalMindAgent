import { ANNUAL_REPORT_PROFILE } from '../annualReport/profile.js';
import { CAPITAL_PROFILE } from '../declarationOfCapital/profile.js';
import { LLM_CALL_PURPOSES, type LlmCallPurpose } from '../../llm/modelCatalog.js';
import type { CollectorProfile } from './collectorProfileTypes.js';

export type { CollectorProfile, IntakeQuestion } from './collectorProfileTypes.js';

/**
 * The collector agent types (openspec `annual-report-agent`): the types that
 * run on the engine in `declarationOfCapital/`. A new collector type adds its
 * profile here and its definition in the agent registry.
 */
const PROFILES: ReadonlyMap<string, CollectorProfile> = new Map([CAPITAL_PROFILE, ANNUAL_REPORT_PROFILE].map((p) => [p.agentType, p]));

/** The profile of an agent type, or undefined when the type is not a collector type. */
export function profileFor(agentType: string | null | undefined): CollectorProfile | undefined {
  return agentType ? PROFILES.get(agentType) : undefined;
}

/**
 * The profile the engine works with for a client's instance: the type's own,
 * or the declaration of capital's when the type is unknown (a client with no
 * instance row — the behaviour before profiles existed).
 */
export function profileOrCapital(agentType: string | null | undefined): CollectorProfile {
  return profileFor(agentType) ?? CAPITAL_PROFILE;
}

/**
 * The LLM stages an agent type runs (openspec `agent-type-model-settings`): the
 * admin picks a model for each of them on the agent type's models tab. A type
 * whose intake is questions in the chat has no questionnaire to map, so it has
 * no questionnaire mapping stage.
 */
export function llmStagesOfAgentType(agentType: string): LlmCallPurpose[] {
  const questions = profileFor(agentType)?.intake === 'questions';
  return LLM_CALL_PURPOSES.filter((p) => !(questions && p === 'questionnaire_schema_mapping'));
}

export { COLLECTOR_AGENT_TYPES, isCollectorType } from '../collectorTypes.js';
