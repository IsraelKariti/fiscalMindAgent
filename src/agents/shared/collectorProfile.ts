import { ANNUAL_REPORT_PROFILE } from '../annualReport/profile.js';
import { CAPITAL_PROFILE } from '../declarationOfCapital/profile.js';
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

export { COLLECTOR_AGENT_TYPES, isCollectorType } from '../collectorTypes.js';
