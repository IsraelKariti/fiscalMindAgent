import { ANNUAL_REPORT_PROFILE } from '../annualReport/profile.js';
import { FORMLESS_PROFILE } from '../capitalDeclarationFormless/profile.js';
import { CAPITAL_PROFILE } from '../declarationOfCapital/profile.js';
import { LLM_CALL_PURPOSES, type LlmCallPurpose } from '../../llm/modelCatalog.js';
import type { CollectorProfile } from './collectorProfileTypes.js';

export type { CollectorProfile, IntakeQuestion } from './collectorProfileTypes.js';

/**
 * The collector agent types (openspec `annual-report-agent`): the types that
 * run on the engine in `declarationOfCapital/`. A new collector type adds its
 * profile here and its definition in the agent registry.
 */
const PROFILES: ReadonlyMap<string, CollectorProfile> = new Map([CAPITAL_PROFILE, ANNUAL_REPORT_PROFILE, FORMLESS_PROFILE].map((p) => [p.agentType, p]));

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
 * client_fills_form: does a client of this agent type fill a questionnaire
 * before the conversation? Only then the kickoff reads a form item, the client
 * stores its answers and the planner is shown them. The two other intakes
 * (fixed questions in the chat, the planner's own questions in the
 * conversation) have no form (openspec `capital-declaration-formless`).
 * An unknown type counts as the declaration of capital, as everywhere.
 */
export function clientFillsForm(agentType: string | null | undefined): boolean {
  return profileOrCapital(agentType).intake === 'form';
}

/**
 * The LLM stages an agent type runs (openspec `agent-type-model-settings`): the
 * admin picks a model for each of them on the agent type's models tab. Only a
 * type whose clients fill a form before the conversation has a questionnaire to
 * map: a type that asks in the chat (fixed questions, or the planner's own)
 * has no questionnaire mapping stage. An id that is no collector type keeps
 * every stage, as before profiles existed.
 */
export function llmStagesOfAgentType(agentType: string): LlmCallPurpose[] {
  const profile = profileFor(agentType);
  const noForm = profile !== undefined && profile.intake !== 'form';
  return LLM_CALL_PURPOSES.filter((p) => !(noForm && p === 'questionnaire_schema_mapping'));
}

export { COLLECTOR_AGENT_TYPES, isCollectorType } from '../collectorTypes.js';
