import { TERMINAL_TOOL_NAMES, toolJsonSchemas, type DecisionToolJson } from '../declarationOfCapital/decisionTools.js';
import {
  PLANNER_CACHE_BOUNDARY_GROUPS,
  PROMPT_PLACEHOLDER_MEANINGS,
  SYSTEM_BLOCK_SEPARATOR,
  plannerInputSectionsFor,
  systemPromptBlocks,
  type PlannerInputGroup,
  type SystemBlockKey,
} from '../declarationOfCapital/prompt.js';
import { profileFor } from './collectorProfile.js';
import { promptSectionTitle } from './promptFile.js';
import type { CacheTtl } from '../../llm/cost.js';
import { LOOP_CACHE_TTL } from '../../llm/wireRequest.js';

/**
 * One agent type as the admin's agent type screen shows it (openspec
 * `admin-agent-type-page`, GET /api/admin/agent-types/:agentType): what its
 * planner sends to the model. Every part is read from the lists the planner
 * itself reads (systemPromptBlocks, PLANNER_INPUT_LAYOUT, the profile's tools,
 * questions and catalog), so the screen cannot drift from the request.
 */
export interface AgentTypeDescription {
  agentType: string;
  /**
   * The system instructions block by block, in order. Joined with `systemBlockSeparator` they are the planner's system prompt.
   * `sections` are the block's sections, one per file: the parts of the template (joined with one blank line they are the
   * block's text), or the one section of another block, whose id is the block key.
   */
  systemBlocks: { key: SystemBlockKey; text: string; cacheMark: CacheMarkKind | null; sections: SystemBlockSection[] }[];
  systemBlockSeparator: string;
  /** The placeholders the template keeps, filled per client at call time, each with its meaning (Hebrew). */
  variables: { name: string; meaning: string }[];
  /** The blocks of the planner's input this agent type can send, in order; `holds` and `presentWhen` are Hebrew. */
  inputBlocks: { name: string; group: PlannerInputGroup; holds: string; presentWhen: string; cacheMark: CacheMarkKind | null }[];
  /** The planner's tools in the order every request carries them; `terminal` = an accepted call ends the run. */
  tools: (DecisionToolJson & { terminal: boolean })[];
  /** How the document list is first settled: a questionnaire, or questions asked in the chat. */
  intake: 'form' | 'questions';
  questions: { key: string; textHe: string; decides: string[] }[];
  documentTypes: { key: string; name: string }[];
}

/**
 * One section of the system instructions as the screen shows and links it (`#/agents/<agentType>/prompt/<id>`):
 * `id` is the name of its file, `title` the bold title that opens it (empty for the opening of a template).
 */
export interface SystemBlockSection {
  id: string;
  title: string;
  text: string;
}

/**
 * The lifetime of the cache mark an Anthropic request carries after a block
 * (wireRequest.ts · cacheMarksOf): the lifetime the admin set on the
 * instructions and on the two reusable starts of the input; always 5 minutes
 * on the newest message, which the next turn of the same run reads.
 */
export type CacheMarkKind = CacheTtl;

function placeholdersOf(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)) found.add(m[1] ?? '');
  return [...found].filter(Boolean).sort();
}

/**
 * Describes one agent type, or returns undefined for a type with no collector
 * profile. The template block is the unrendered template ({{tax_year}} stays
 * visible: it is filled per client); the calendar block is the one of `now`.
 * `cacheTtl` is the lifetime the admin set (getAnthropicCacheTtl).
 */
export function describeAgentType(agentType: string, now: Date, cacheTtl: CacheTtl): AgentTypeDescription | undefined {
  const profile = profileFor(agentType);
  if (!profile) return undefined;
  const terminal = new Set<string>(TERMINAL_TOOL_NAMES);
  const blocks = systemPromptBlocks(undefined, now, profile);
  // The instructions carry one mark, at their end.
  const systemBlocks = blocks.map((block, i) => ({
    key: block.key,
    text: block.key === 'template' ? profile.promptTemplate : block.text,
    cacheMark: i === blocks.length - 1 ? cacheTtl : null,
    sections:
      block.key === 'template'
        ? profile.promptSections.map((section) => ({ id: section.id, title: promptSectionTitle(section.text), text: section.text }))
        : [{ id: block.key, title: '', text: block.text }],
  }));
  const sections = plannerInputSectionsFor(profile);
  const lastOfGroup = (group: PlannerInputGroup): string | undefined => sections.filter((s) => s.group === group).at(-1)?.name;
  const storedAfter = new Set(PLANNER_CACHE_BOUNDARY_GROUPS.map(lastOfGroup));
  const cacheMarkOf = (name: string): CacheMarkKind | null => (storedAfter.has(name) ? cacheTtl : name === sections.at(-1)?.name ? LOOP_CACHE_TTL : null);
  const meanings: Record<string, string> = PROMPT_PLACEHOLDER_MEANINGS;
  return {
    agentType: profile.agentType,
    systemBlocks,
    systemBlockSeparator: SYSTEM_BLOCK_SEPARATOR,
    variables: placeholdersOf(profile.promptTemplate).map((name) => ({ name, meaning: meanings[name] ?? '' })),
    inputBlocks: sections.map(({ name, group, holds, presentWhen }) => ({ name, group, holds, presentWhen, cacheMark: cacheMarkOf(name) })),
    tools: toolJsonSchemas(profile.tools).map((tool) => ({ ...tool, terminal: terminal.has(tool.name) })),
    intake: profile.intake,
    questions: profile.questions.map((q) => ({ key: q.key, textHe: q.textHe, decides: [...q.decides] })),
    documentTypes: profile.catalog.map((type) => ({ key: type.key, name: type.shortNameHe })),
  };
}
