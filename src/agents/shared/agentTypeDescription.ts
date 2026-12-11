import { TERMINAL_TOOL_NAMES, toolJsonSchemas, type DecisionToolJson } from '../declarationOfCapital/decisionTools.js';
import {
  INTAKE_QUESTIONS_SECTION,
  PLANNER_CACHE_BOUNDARY_GROUPS,
  PLATFORM_SECTIONS,
  PROMPT_PLACEHOLDER_CHANGES,
  PROMPT_PLACEHOLDER_MEANINGS,
  RUN_CONTEXT_VARIABLE_INFO,
  SYSTEM_BLOCK_SEPARATOR,
  plannerInputSectionsFor,
  systemPromptBlocks,
  TYPE_REQUIREMENTS_SECTION,
  type PlannerInputGroup,
  type SystemBlockKey,
} from '../declarationOfCapital/prompt.js';
import { profileFor } from './collectorProfile.js';
import { promptSectionTitle } from './promptFile.js';
import { RUN_CONTEXT_TEXT, RUN_CONTEXT_TEXT_ID } from './prompt/index.js';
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
  /** The `{{name}}` variables of the fixed texts, filled at call time: those of the system instructions first, then those of RUN CONTEXT. */
  variables: AgentTypeVariable[];
  /**
   * The blocks of the planner's input this agent type can send, in order; `holds` and `presentWhen` are Hebrew.
   * A block whose wording is a text file (RUN CONTEXT) also carries that text, unfilled, and the `id` of its address.
   * `list` names the list of this description the block carries (`questions` or `documentTypes`): the screen shows it inside the block.
   * `oneBlockPer` is set on a section the request sends as several blocks, one per message (the earlier messages).
   */
  inputBlocks: { name: string; group: PlannerInputGroup; holds: string; presentWhen: string; cacheMark: CacheMarkKind | null; id?: string; text?: string; list?: InputBlockList; oneBlockPer?: 'message' }[];
  /** The planner's tools in the order every request carries them; `terminal` = an accepted call ends the run. */
  tools: (DecisionToolJson & { terminal: boolean })[];
  /** How the document list is first settled: a questionnaire, or questions asked in the chat. */
  intake: 'form' | 'questions';
  questions: { key: string; textHe: string; decides: string[] }[];
  documentTypes: { key: string; name: string }[];
}

/** A list of the description that one input block carries in the request. */
export type InputBlockList = 'questions' | 'documentTypes';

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
 * One `{{name}}` variable as the variables tab of the screen shows it (openspec `admin-agent-type-page`,
 * "The screen has a variables tab"). `meaning` and `changes` (when its value changes) are Hebrew.
 * `places` are the ids where the texts hold it, in send order: section ids of the system
 * instructions for `system`, the id of the RUN CONTEXT block for `run_context`. Each id is an
 * address on the screen (`#/agents/<agentType>/prompt/<id>`).
 */
export interface AgentTypeVariable {
  name: string;
  meaning: string;
  changes: string;
  group: 'system' | 'run_context';
  places: string[];
}

/**
 * The lifetime of the cache mark an Anthropic request carries after a block
 * (wireRequest.ts · cacheMarksOf): the lifetime the admin set on the
 * instructions and on the two reusable starts of the input; always 5 minutes
 * on the newest message, which the next turn of the same run reads.
 */
export type CacheMarkKind = CacheTtl;

/** The names of the `{{name}}` variables a text holds, in the order they first appear. */
function placeholdersOf(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)) found.add(m[1] ?? '');
  return [...found].filter(Boolean);
}

/** The variables of the system instructions: every name a section holds, sorted, with the sections that hold it in order. */
function systemVariables(sections: SystemBlockSection[]): AgentTypeVariable[] {
  const places = new Map<string, string[]>();
  for (const section of sections) {
    for (const name of placeholdersOf(section.text)) places.set(name, [...(places.get(name) ?? []), section.id]);
  }
  const meanings: Record<string, string> = PROMPT_PLACEHOLDER_MEANINGS;
  const changes: Record<string, string> = PROMPT_PLACEHOLDER_CHANGES;
  return [...places.keys()].sort().map((name) => ({ name, meaning: meanings[name] ?? '', changes: changes[name] ?? '', group: 'system', places: places.get(name)! }));
}

/** The variables of the RUN CONTEXT text, in the order the text writes them. */
function runContextVariables(): AgentTypeVariable[] {
  const info: Record<string, { meaning: string; changes: string }> = RUN_CONTEXT_VARIABLE_INFO;
  return placeholdersOf(RUN_CONTEXT_TEXT).map((name) => ({
    name,
    meaning: info[name]?.meaning ?? '',
    changes: info[name]?.changes ?? '',
    group: 'run_context',
    places: [RUN_CONTEXT_TEXT_ID],
  }));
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
  // The one input block whose wording is a text file: shown with its text and reachable by its own address.
  const textOf = (name: string): { id?: string; text?: string } => (name === PLATFORM_SECTIONS.runContext ? { id: RUN_CONTEXT_TEXT_ID, text: RUN_CONTEXT_TEXT } : {});
  // The input blocks that carry a list of this description: the catalog, and the fixed intake questions.
  const listOf = (name: string): { list?: InputBlockList } =>
    name === TYPE_REQUIREMENTS_SECTION ? { list: 'documentTypes' } : name === INTAKE_QUESTIONS_SECTION ? { list: 'questions' } : {};
  return {
    agentType: profile.agentType,
    systemBlocks,
    systemBlockSeparator: SYSTEM_BLOCK_SEPARATOR,
    variables: [...systemVariables(systemBlocks.flatMap((block) => block.sections)), ...runContextVariables()],
    inputBlocks: sections.map(({ name, group, holds, presentWhen, oneBlockPer }) => ({
      name,
      group,
      holds,
      presentWhen,
      cacheMark: cacheMarkOf(name),
      ...textOf(name),
      ...listOf(name),
      ...(oneBlockPer ? { oneBlockPer } : {}),
    })),
    tools: toolJsonSchemas(profile.tools).map((tool) => ({ ...tool, terminal: terminal.has(tool.name) })),
    intake: profile.intake,
    questions: profile.questions.map((q) => ({ key: q.key, textHe: q.textHe, decides: [...q.decides] })),
    documentTypes: profile.catalog.map((type) => ({ key: type.key, name: type.shortNameHe })),
  };
}
