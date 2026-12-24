/**
 * The names of the declaration of capital planner's tools (openspec
 * `planner-answer-tools`, "The declaration of capital planner offers its tools
 * under names that say what they do"), in the order they are offered, each
 * with the shared tool it stands for: the engine decides what to run by the
 * shared name, the model and the trace see the name on the left. A tool the
 * annual report agent also offers has the same name there
 * (annualReport/tools/names.ts). The names are stored (audit_events.action) —
 * treat them as frozen once shipped.
 */
export const CAPITAL_TOOL_NAMES = {
  send_free_text_whatsapp_message_to_client: 'send_whatsapp_text',
  send_approved_whatsapp_template_to_client: 'send_whatsapp_template',
  finish_collection_because_everything_is_settled: 'goal_complete',
  stop_collection_because_client_declined: 'client_declined',
  end_run_without_sending_a_message: 'wait',
  ask_office_team_a_question: 'ask_team',
  mark_document_as_received_outside_whatsapp: 'mark_collected',
  attach_received_file_to_required_document: 'tie_file',
  decide_if_document_type_is_required: 'set_required',
  add_required_document_to_client_list: 'add_instance',
  record_property_purchase_cost_stated_by_client: 'state_cost',
  record_vehicle_details_stated_by_client: 'state_vehicle',
  remove_document_from_client_list: 'retire_document',
  set_managing_company_of_document: 'set_company',
  run_website_download_step: 'document_fetch',
} as const;

export type CapitalToolName = keyof typeof CAPITAL_TOOL_NAMES;

/** A character that can be part of a tool name: a name is never matched inside a longer one (`document_fetch` in `document_fetch.failed` is still a match, in `document_fetch_action` it is not). */
const NAME_CHAR = '[A-Za-z0-9_]';

/**
 * A text of the shared tools with every shared name replaced by the name the
 * declaration of capital offers that tool under: the descriptions of the tools
 * point at each other ("one add_instance call for each concrete item"). `wait` is left
 * alone: it is also an English word, and no description names that tool
 * (tests/capitalToolNames.test.ts fails when one does).
 */
export function inCapitalToolNames(text: string): string {
  let out = text;
  for (const [offered, shared] of Object.entries(CAPITAL_TOOL_NAMES)) {
    if (shared === 'wait') continue;
    out = out.replace(new RegExp(`(?<!${NAME_CHAR})${shared}(?!${NAME_CHAR})`, 'g'), offered);
  }
  return out;
}
