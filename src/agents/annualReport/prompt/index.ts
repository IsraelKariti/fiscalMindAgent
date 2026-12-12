import { loadPromptSections } from '../../shared/promptFile.js';

/**
 * The sections of the annual report's prompt template, in the order the
 * planner sends them (openspec `admin-agent-type-page`): `<id>.md` each, in
 * this folder. An id is part of the section's link
 * (`#/agents/annual_report_assistant/prompt/<id>`): never rename one without
 * intent. A section with the same role as one of the declaration of capital
 * has the same id. tests/promptSections.test.ts fails on a file this list does not name.
 */
export const ANNUAL_REPORT_PROMPT_SECTION_IDS = [
  'opening',
  'hard_limits',
  'goal',
  'professional_background',
  'document_list',
  'intake_questions',
  'message_thread',
  'household',
  'action_1_clarify',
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

export const ANNUAL_REPORT_PROMPT_SECTIONS = loadPromptSections(new URL('./', import.meta.url), ANNUAL_REPORT_PROMPT_SECTION_IDS);
