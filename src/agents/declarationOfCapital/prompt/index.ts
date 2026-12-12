import { loadPromptSections } from '../../shared/promptFile.js';

/**
 * The sections of the declaration of capital's prompt template, in the order
 * the planner sends them (openspec `admin-agent-type-page`): `<id>.md` each,
 * in this folder. An id is part of the section's link
 * (`#/agents/declaration_of_capital/prompt/<id>`): never rename one without
 * intent. tests/promptSections.test.ts fails on a file this list does not name.
 */
export const CAPITAL_PROMPT_SECTION_IDS = [
  'opening',
  'hard_limits',
  'goal',
  'professional_background',
  'document_list',
  'online_questionnaire',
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

export const CAPITAL_PROMPT_SECTIONS = loadPromptSections(new URL('./', import.meta.url), CAPITAL_PROMPT_SECTION_IDS);
