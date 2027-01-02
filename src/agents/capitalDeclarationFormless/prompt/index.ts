import { CAPITAL_PROMPT_SECTIONS } from '../../declarationOfCapital/prompt/index.js';
import { loadPromptSections, type PromptSection } from '../../shared/promptFile.js';

/**
 * The sections of the formless capital declaration's prompt template, in the
 * order the planner sends them (openspec `capital-declaration-formless`, "The
 * type has its own instructions, and they never speak of a form").
 *
 * A section is one of two things:
 *  - its own file in this folder (`FORMLESS_OWN_SECTION_IDS`): the sections
 *    whose text differs from the declaration of capital's, and `interview`,
 *    which stands where the declaration of capital has `online_questionnaire`;
 *  - the declaration of capital's section with the same id, the same object:
 *    one text for both types, so a change of it reaches both.
 *
 * A change of a declaration of capital section that has a copy here is made in
 * both files. An id is part of the section's link
 * (`#/agents/capital_declaration_formless/prompt/<id>`): never rename one
 * without intent. tests/promptSections.test.ts fails on a file of this folder
 * the own list does not name.
 */
export const FORMLESS_PROMPT_SECTION_IDS = [
  'opening',
  'hard_limits',
  'goal',
  'professional_background',
  'document_list',
  'interview',
  'message_thread',
  'household',
  'action_1_clarify',
  'proven_facts',
  'action_1b_update_list',
  'action_2_statuses',
  'action_2b_ask_team',
  'action_3_end_run',
  'refused_call',
  'scheduled_message',
  'whatsapp_conduct',
  'website_downloads',
  'message_wording',
  'send_at',
] as const;

/** The sections that are a file of this folder. */
export const FORMLESS_OWN_SECTION_IDS = [
  'document_list',
  'interview',
  'household',
  'action_1_clarify',
  'proven_facts',
  'action_1b_update_list',
  'scheduled_message',
  'website_downloads',
  'message_wording',
] as const;

const OWN = new Map(loadPromptSections(new URL('./', import.meta.url), FORMLESS_OWN_SECTION_IDS).map((section) => [section.id, section]));
const CAPITAL = new Map(CAPITAL_PROMPT_SECTIONS.map((section) => [section.id, section]));

/** The section with this id: the own file, else the declaration of capital's. A missing one stops the boot. */
function sectionOf(id: string): PromptSection {
  const section = OWN.get(id) ?? CAPITAL.get(id);
  if (!section) throw new Error(`formless capital declaration prompt: no section "${id}"`);
  return section;
}

export const FORMLESS_PROMPT_SECTIONS: PromptSection[] = FORMLESS_PROMPT_SECTION_IDS.map(sectionOf);

/**
 * The type's own text for a block of the system instructions that is otherwise
 * shared (shared/prompt/), openspec `capital-declaration-formless`, "The type
 * has its own instructions, and they never speak of a form": the input-safety
 * rule, whose shared text lists questionnaire answers among the kinds of client
 * content. The own text is the shared text without them, and nothing else
 * differs: a change of shared/prompt/input_safety.md is made here too
 * (tests/formlessModelTexts.test.ts fails otherwise). Not a section of the
 * template, so it is not in FORMLESS_OWN_SECTION_IDS.
 */
export const FORMLESS_OWN_BLOCK_IDS = ['conversation_input_safety'] as const;

const [conversationInputSafety] = loadPromptSections(new URL('./', import.meta.url), FORMLESS_OWN_BLOCK_IDS);

export const FORMLESS_OWN_BLOCKS = { input_safety: conversationInputSafety! };
