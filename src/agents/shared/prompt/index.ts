import { loadPrompt, loadPromptSections } from '../promptFile.js';

/**
 * The three blocks of the system instructions that are one section each and
 * the same for every agent type (openspec `admin-agent-type-page`): one .md
 * file per block, named by the block key. Only the fixed text is in the file;
 * the code fills in what changes (the platform block names of the input-safety
 * rule, the dates under the calendar rule).
 */
export const SHARED_PROMPT_SECTION_IDS = ['scheduling_contract', 'input_safety', 'calendar'] as const;
export type SharedPromptSectionId = (typeof SHARED_PROMPT_SECTION_IDS)[number];

const sections = loadPromptSections(new URL('./', import.meta.url), SHARED_PROMPT_SECTION_IDS);

/** The fixed text of each shared block, by its id. */
export const SHARED_PROMPT_TEXT = Object.fromEntries(sections.map((section) => [section.id, section.text])) as Record<SharedPromptSectionId, string>;

/**
 * The id of the RUN CONTEXT text: the name of its file, and the address of the
 * block on the admin's agent type screen (`#/agents/<agentType>/prompt/run_context`).
 * Not a block of the system instructions, so it is not in SHARED_PROMPT_SECTION_IDS.
 */
export const RUN_CONTEXT_TEXT_ID = 'run_context';

/**
 * The wording of the RUN CONTEXT block of the planner's input (openspec
 * `admin-agent-type-page`, "The RUN CONTEXT block is a fixed text with
 * variables"): the lines between the block's opening and closing lines, one
 * {{variable}} per value. buildRunContextSection fills it at call time.
 */
export const RUN_CONTEXT_TEXT = loadPrompt(new URL(`./${RUN_CONTEXT_TEXT_ID}.md`, import.meta.url));
