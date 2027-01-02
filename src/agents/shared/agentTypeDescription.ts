import { terminalToolNames, toolJsonSchemas, type DecisionTool, type DecisionToolJson } from '../declarationOfCapital/decisionTools.js';
import {
  INTAKE_QUESTIONS_SECTION,
  PLANNER_CACHE_BOUNDARY_GROUPS,
  PROMPT_PLACEHOLDER_CHANGES,
  PROMPT_PLACEHOLDER_MEANINGS,
  INPUT_TEXT_VARIABLE_INFO,
  listStateValues,
  SYSTEM_BLOCK_SEPARATOR,
  plannerInputSectionsFor,
  systemPromptBlocks,
  TYPE_REQUIREMENTS_SECTION,
  type PlannerInputGroup,
  type PlannerInputSection,
  type SystemBlockKey,
} from '../declarationOfCapital/prompt.js';
import { profileFor } from './collectorProfile.js';
import { promptSectionShortTitle } from './promptFile.js';
import { INPUT_BLOCK_TEXTS } from './prompt/index.js';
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
  /** The `{{name}}` variables of the fixed texts, filled at call time: those of the system instructions first, then those of the input blocks. */
  variables: AgentTypeVariable[];
  /**
   * The blocks of the planner's input this agent type can send, in order; `holds` and `presentWhen` are Hebrew.
   * A block whose wording is a text file (RUN CONTEXT, CLIENT IDENTITY, INTAKE STATUS, COLLECTION DEADLINE) also carries that text, unfilled, and the `id` of its address.
   * `list` names the list of this description the block carries (`questions` or `documentTypes`): the screen shows it inside the block.
   * `oneBlockPer` is set on a section the request sends as several blocks, one per message (the earlier messages).
   */
  inputBlocks: { name: string; group: PlannerInputGroup; holds: string; presentWhen: string; cacheMark: CacheMarkKind | null; id?: string; text?: string; list?: InputBlockList; oneBlockPer?: 'message' }[];
  /** The planner's tools in the order every request carries them; `terminal` = an accepted call ends the run. */
  tools: (DecisionToolJson & { terminal: boolean })[];
  /** How the document list is first settled: a questionnaire, fixed questions asked in the chat, or the planner's own questions in the conversation. */
  intake: 'form' | 'questions' | 'conversation';
  questions: { key: string; textHe: string; decides: string[] }[];
  /** Some questions are sent as a WhatsApp form, so the screen has the forms tab (openspec `whatsapp-question-forms`). */
  hasQuestionForms: boolean;
  documentTypes: { key: string; name: string }[];
}

/** A list of the description that one input block carries in the request. */
export type InputBlockList = 'questions' | 'documentTypes';

/**
 * One section of the system instructions as the screen shows and links it (`#/agents/<agentType>/prompt/<id>`):
 * `id` is the name of its file, `title` the short form of the bold title that opens it (promptSectionShortTitle; empty for the opening of a template).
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
 * instructions for `system`, the ids of the input blocks that hold it for `input`. Each id is an
 * address on the screen (`#/agents/<agentType>/prompt/<id>`). `values` are the fixed texts
 * the value can be, as the model receives them; set only for a value with a closed set of texts.
 */
export interface AgentTypeVariable {
  name: string;
  meaning: string;
  changes: string;
  group: 'system' | 'input';
  places: string[];
  values?: string[];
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

/**
 * The variables of the input blocks whose wording is a text file: in the order of the blocks in the
 * request and, inside a block, in the order its text writes them. A name two texts hold is one variable.
 * The list state names the finish tool as the type offers it.
 */
function inputVariables(sections: readonly PlannerInputSection[], tools: readonly DecisionTool[]): AgentTypeVariable[] {
  const info: Record<string, { meaning: string; changes: string; values?: readonly string[] }> = INPUT_TEXT_VARIABLE_INFO;
  const byName = new Map<string, AgentTypeVariable>();
  for (const { textId } of sections) {
    if (!textId) continue;
    for (const name of placeholdersOf(INPUT_BLOCK_TEXTS[textId])) {
      const known = byName.get(name);
      if (known) known.places.push(textId);
      else {
        const values = name === 'list_state' ? listStateValues(tools) : info[name]?.values;
        byName.set(name, { name, meaning: info[name]?.meaning ?? '', changes: info[name]?.changes ?? '', group: 'input', places: [textId], ...(values ? { values: [...values] } : {}) });
      }
    }
  }
  return [...byName.values()];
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
  const terminal = new Set<string>(terminalToolNames(profile.tools));
  const blocks = systemPromptBlocks(undefined, now, profile);
  const ownBlocks: Partial<Record<SystemBlockKey, string>> = {
    scheduling_contract: profile.ownBlocks?.scheduling_contract?.id,
    input_safety: profile.ownBlocks?.input_safety?.id,
    calendar: profile.ownBlocks?.calendar?.id,
  };
  // The instructions carry one mark, at their end.
  const systemBlocks = blocks.map((block, i) => ({
    key: block.key,
    text: block.key === 'template' ? profile.promptTemplate : block.text,
    cacheMark: i === blocks.length - 1 ? cacheTtl : null,
    sections:
      block.key === 'template'
        ? profile.promptSections.map((section) => ({ id: section.id, title: promptSectionShortTitle(section.text), text: section.text }))
        : // A block the type words itself is its own file, named by the section id.
          [{ id: ownBlocks[block.key] ?? block.key, title: '', text: block.text }],
  }));
  const sections = plannerInputSectionsFor(profile);
  const lastOfGroup = (group: PlannerInputGroup): string | undefined => sections.filter((s) => s.group === group).at(-1)?.name;
  const storedAfter = new Set(PLANNER_CACHE_BOUNDARY_GROUPS.map(lastOfGroup));
  const cacheMarkOf = (name: string): CacheMarkKind | null => (storedAfter.has(name) ? cacheTtl : name === sections.at(-1)?.name ? LOOP_CACHE_TTL : null);
  // The input blocks that carry a list of this description: the catalog, and the fixed intake questions.
  const listOf = (name: string): { list?: InputBlockList } =>
    name === TYPE_REQUIREMENTS_SECTION ? { list: 'documentTypes' } : name === INTAKE_QUESTIONS_SECTION ? { list: 'questions' } : {};
  return {
    agentType: profile.agentType,
    systemBlocks,
    systemBlockSeparator: SYSTEM_BLOCK_SEPARATOR,
    variables: [...systemVariables(systemBlocks.flatMap((block) => block.sections)), ...inputVariables(sections, profile.tools)],
    inputBlocks: sections.map(({ name, group, holds, presentWhen, oneBlockPer, textId }) => ({
      name,
      group,
      holds,
      presentWhen,
      cacheMark: cacheMarkOf(name),
      // A block whose wording is a text file: shown with its text and reachable by its own address.
      ...(textId ? { id: textId, text: INPUT_BLOCK_TEXTS[textId] } : {}),
      ...listOf(name),
      ...(oneBlockPer ? { oneBlockPer } : {}),
    })),
    tools: toolJsonSchemas(profile.tools).map((tool) => ({ ...tool, terminal: terminal.has(tool.name) })),
    intake: profile.intake,
    questions: profile.questions.map((q) => ({ key: q.key, textHe: q.textHe, decides: [...q.decides] })),
    hasQuestionForms: profile.questions.some((q) => q.formKey),
    documentTypes: profile.catalog.map((type) => ({ key: type.key, name: type.shortNameHe })),
  };
}
