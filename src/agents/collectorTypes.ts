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

/**
 * The group of every agent type (openspec `agent-type-groups`): the work the
 * agent does for the office, as the accountant names it. The accountant sees
 * the group only; a type of a group with more than one type is a flavour of
 * it, and only an admin sees which flavour an accountant has. The group of a
 * collector type is the `work` of its profile (tests/agentTypeGroups.test.ts
 * keeps the two equal); the map is here, in the leaf, for the database layer.
 */
export type AgentTypeGroup = 'capital_declaration' | 'annual_report';
export const AGENT_TYPE_GROUPS: Readonly<Record<string, AgentTypeGroup>> = {
  [DECLARATION_OF_CAPITAL]: 'capital_declaration',
  [CAPITAL_DECLARATION_FORMLESS]: 'capital_declaration',
  [ANNUAL_REPORT]: 'annual_report',
};

/** The group of an agent type; undefined for a type the platform does not know. */
export function groupOfAgentType(agentType: string): AgentTypeGroup | undefined {
  return Object.hasOwn(AGENT_TYPE_GROUPS, agentType) ? AGENT_TYPE_GROUPS[agentType] : undefined;
}

/** Every agent type of a group, in the order of the registry. */
export function agentTypesOfGroup(group: AgentTypeGroup): string[] {
  return COLLECTOR_AGENT_TYPES.filter((agentType) => AGENT_TYPE_GROUPS[agentType] === group);
}

/** The other flavours of the group of an agent type: the types an accountant cannot have turned on together with it. */
export function otherFlavoursOf(agentType: string): string[] {
  const group = groupOfAgentType(agentType);
  return group ? agentTypesOfGroup(group).filter((other) => other !== agentType) : [];
}

/** Whether the agent type runs on the collector engine. */
export function isCollectorType(agentType: string | null | undefined): boolean {
  return agentType != null && COLLECTOR_AGENT_TYPES.includes(agentType);
}
