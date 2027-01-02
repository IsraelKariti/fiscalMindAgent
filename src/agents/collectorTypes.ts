import { ANNUAL_REPORT } from './annualReport/agentType.js';
import { CAPITAL_DECLARATION_FORMLESS } from './capitalDeclarationFormless/agentType.js';
import { DECLARATION_OF_CAPITAL } from './declarationOfCapital/agentType.js';

/**
 * The ids of the collector agent types (openspec `annual-report-agent`): the
 * types that run on the engine in `declarationOfCapital/` — kickoff, planner,
 * scans, review queue, team questions. A leaf module (ids only) so the
 * database layer and the scans can filter by it without loading the
 * profiles; shared/collectorProfile.ts holds the profile of each id
 * (tests/collectorProfile.test.ts keeps the two lists equal).
 */
export const COLLECTOR_AGENT_TYPES: readonly string[] = [DECLARATION_OF_CAPITAL, ANNUAL_REPORT, CAPITAL_DECLARATION_FORMLESS];

/** Whether the agent type runs on the collector engine. */
export function isCollectorType(agentType: string | null | undefined): boolean {
  return agentType != null && COLLECTOR_AGENT_TYPES.includes(agentType);
}
