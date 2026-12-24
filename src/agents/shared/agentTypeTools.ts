import { describeAgentTypeChecks } from './agentTypeChecks.js';
import { describeAgentType } from './agentTypeDescription.js';
import { profileFor } from './collectorProfile.js';
import { sharedNameOf } from '../declarationOfCapital/decisionTools.js';

/**
 * The tools of the planner of one agent type, as the tools tab of the admin's
 * agent type screen shows them (openspec `admin-agent-type-page`, "The screen
 * has a tools tab", GET /api/admin/agent-types/:agentType/tools). One entry per
 * tool, in the order every request carries them. Every part is read from what
 * the other tabs read: the tools as sent from the description of the agent
 * type (the prompt tab), the checks from the list of the code checks (the code
 * checks tab), the places from the texts of the request. No database.
 */

export interface AgentTypeTool {
  /** The name of the tool as the request of this agent type writes it: the key of its card and of its address. */
  name: string;
  /**
   * The shared name of the tool, when the agent type offers it under another
   * name: what the code and the code checks call it, and the name of its steps
   * before the type got names of its own. Null when the two are the same.
   */
  sharedName: string | null;
  /** Hebrew: one line on what the tool does. Shown on the screen only. */
  does: string;
  /** The description as the model receives it. */
  description: string;
  /** The parameters as the model receives them (JSON schema). */
  parameters: Record<string, unknown>;
  /** An accepted call ends the run. */
  terminal: boolean;
  /** The code checks of the planner that apply to this tool, in the order of the code checks tab. A check of the whole turn is on no tool. */
  checks: { id: string; name: string }[];
  /**
   * The ids of the places of the instructions that name the tool, in send
   * order: sections of the system instructions, then input blocks whose
   * wording is a fixed text. Each id is an address on the prompt tab
   * (`#/agents/<agentType>/prompt/<id>`).
   */
  places: string[];
}

export interface AgentTypeTools {
  agentType: string;
  tools: AgentTypeTool[];
}

/**
 * Does a text name a tool? Only as code, between backticks: the prompt texts
 * write tool names that way, and a tool name can also be a plain word of a
 * sentence (`wait`).
 */
export function textNamesTool(text: string, toolName: string): boolean {
  return text.includes(`\`${toolName}\``);
}

/**
 * The tools of one agent type, or undefined for a type with no collector
 * profile. `now` only dates the calendar block, one of the places that are read.
 */
export function describeAgentTypeTools(agentType: string, now: Date = new Date()): AgentTypeTools | undefined {
  const profile = profileFor(agentType);
  // The cache lifetime changes the cache marks only, which this description does not read.
  const description = describeAgentType(agentType, now, '5m');
  if (!profile || !description) return undefined;
  const doesOf = new Map<string, string>(profile.tools.map((tool) => [tool.name, tool.doesHe]));
  const sharedOf = new Map<string, string>(profile.tools.map((tool) => [tool.name, sharedNameOf(tool)]));
  const plannerChecks = describeAgentTypeChecks(agentType).groups.find((group) => group.stage === 'planner')?.checks ?? [];
  const places: { id: string; text: string }[] = [
    ...description.systemBlocks.flatMap((block) => block.sections.map((section) => ({ id: section.id, text: section.text }))),
    ...description.inputBlocks.flatMap((block) => (block.id && block.text !== undefined ? [{ id: block.id, text: block.text }] : [])),
  ];
  return {
    agentType: description.agentType,
    tools: description.tools.map((tool) => ({
      name: tool.name,
      sharedName: sharedOf.get(tool.name) !== undefined && sharedOf.get(tool.name) !== tool.name ? sharedOf.get(tool.name)! : null,
      does: doesOf.get(tool.name) ?? '',
      description: tool.description,
      parameters: tool.parameters,
      terminal: tool.terminal,
      checks: plannerChecks.filter((check) => check.tools.includes(tool.name)).map((check) => ({ id: check.id, name: check.name })),
      places: places.filter((place) => textNamesTool(place.text, tool.name)).map((place) => place.id),
    })),
  };
}
