import { TERMINAL_TOOL_NAMES, toolJsonSchemas, type DecisionToolJson } from '../declarationOfCapital/decisionTools.js';
import {
  SYSTEM_BLOCK_SEPARATOR,
  plannerInputSectionsFor,
  systemPromptBlocks,
  type PlannerInputGroup,
  type SystemBlockKey,
} from '../declarationOfCapital/prompt.js';
import { profileFor } from './collectorProfile.js';

/**
 * One agent type as the admin's agent type screen shows it (openspec
 * `admin-agent-type-page`, GET /api/admin/agent-types/:agentType): what its
 * planner sends to the model. Every part is read from the lists the planner
 * itself reads (systemPromptBlocks, PLANNER_INPUT_LAYOUT, the profile's tools,
 * questions and catalog), so the screen cannot drift from the request.
 */
export interface AgentTypeDescription {
  agentType: string;
  /** The system instructions block by block, in order. Joined with `systemBlockSeparator` they are the planner's system prompt. */
  systemBlocks: { key: SystemBlockKey; text: string }[];
  systemBlockSeparator: string;
  /** The placeholders the template keeps, filled per client at call time. */
  placeholders: string[];
  /** The sections of the planner's input this agent type can send, in order. */
  inputSections: { name: string; group: PlannerInputGroup; holds: string; presentWhen: string }[];
  /** The planner's tools in the order every request carries them; `terminal` = an accepted call ends the run. */
  tools: (DecisionToolJson & { terminal: boolean })[];
  /** How the document list is first settled: a questionnaire, or questions asked in the chat. */
  intake: 'form' | 'questions';
  questions: { key: string; textHe: string; decides: string[] }[];
  documentTypes: { key: string; name: string }[];
}

function placeholdersOf(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)) found.add(m[1] ?? '');
  return [...found].filter(Boolean).sort();
}

/**
 * Describes one agent type, or returns undefined for a type with no collector
 * profile. The template block is the unrendered template ({{tax_year}} stays
 * visible: it is filled per client); the calendar block is the one of `now`.
 */
export function describeAgentType(agentType: string, now: Date): AgentTypeDescription | undefined {
  const profile = profileFor(agentType);
  if (!profile) return undefined;
  const terminal = new Set<string>(TERMINAL_TOOL_NAMES);
  const systemBlocks = systemPromptBlocks(undefined, now, profile).map((block) =>
    block.key === 'template' ? { key: block.key, text: profile.promptTemplate } : block,
  );
  return {
    agentType: profile.agentType,
    systemBlocks,
    systemBlockSeparator: SYSTEM_BLOCK_SEPARATOR,
    placeholders: placeholdersOf(profile.promptTemplate),
    inputSections: plannerInputSectionsFor(profile).map(({ name, group, holds, presentWhen }) => ({ name, group, holds, presentWhen })),
    tools: toolJsonSchemas(profile.tools).map((tool) => ({ ...tool, terminal: terminal.has(tool.name) })),
    intake: profile.intake,
    questions: profile.questions.map((q) => ({ key: q.key, textHe: q.textHe, decides: [...q.decides] })),
    documentTypes: profile.catalog.map((type) => ({ key: type.key, name: type.shortNameHe })),
  };
}
