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
  'action_2c_reminders',
  'action_3_end_run',
  'refused_call',
  'scheduled_message',
  'whatsapp_conduct',
  'website_downloads',
  'message_wording',
] as const;

export const ANNUAL_REPORT_PROMPT_SECTIONS = loadPromptSections(new URL('./', import.meta.url), ANNUAL_REPORT_PROMPT_SECTION_IDS);

/**
 * The type's own texts for two blocks that are otherwise shared
 * (shared/prompt/): its planner only answers and picks no `send_at` (openspec
 * `weekly-reminder`), so the contract and the calendar speak of the reminder.
 */
export const ANNUAL_REPORT_OWN_BLOCK_IDS = ['reply_contract', 'reminder_calendar'] as const;

const [replyContract, reminderCalendar] = loadPromptSections(new URL('./', import.meta.url), ANNUAL_REPORT_OWN_BLOCK_IDS);

export const ANNUAL_REPORT_OWN_BLOCKS = { scheduling_contract: replyContract!, calendar: reminderCalendar! };
