/**
 * The names of the annual report planner's tools (openspec
 * `annual-report-planner-tools`), in the order they are offered, each with the
 * shared tool it stands for: the engine decides what to run by the shared
 * name, the model and the trace see the name on the left. The names are stored
 * (audit_events.action) — treat them as frozen once shipped.
 */
export const ANNUAL_REPORT_TOOL_NAMES = {
  send_free_text_whatsapp_message_to_client: 'send_whatsapp_text',
  send_approved_whatsapp_template_to_client: 'send_whatsapp_template',
  ask_next_questionnaire_question: 'ask_next_questionnaire_question',
  finish_collection_because_everything_is_settled: 'goal_complete',
  stop_collection_because_client_declined: 'client_declined',
  end_run_without_sending_a_message: 'wait',
  ask_office_team_a_question: 'ask_team',
  create_future_reminder: 'create_future_reminder',
  remove_future_reminder: 'remove_future_reminder',
  stop_weekly_reminders: 'stop_weekly_reminders',
  mark_document_as_received_outside_whatsapp: 'mark_collected',
  attach_received_file_to_required_document: 'tie_file',
  add_required_document_to_client_list: 'add_instance',
  mark_document_type_as_not_required: 'set_required',
  remove_document_from_client_list: 'retire_document',
  set_managing_company_of_document: 'set_company',
  run_website_download_step: 'document_fetch',
  record_client_answer_to_intake_question: 'record_answer',
} as const;

export type AnnualReportToolName = keyof typeof ANNUAL_REPORT_TOOL_NAMES;
