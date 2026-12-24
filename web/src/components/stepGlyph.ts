/**
 * The icon of a code-step row in the admin trace (openspec `conversation-trace`):
 * a tool-call step (one per call of the planner's turns, named after the
 * tool, the code-written conclude step included) shows a tool; the legacy apply_* / send_reply / withhold_reply rows
 * and the code-only actions (send_closing, send_decline_ack, …) a gear; every
 * check and security event a shield. A critical row and an accountant email
 * keep their own marks. Shared by the workspace timeline and the admin viewer.
 */

/**
 * The annual report agent's own tool names (openspec `annual-report-planner-tools`), each also the name of its step.
 * The three reminder tools keep their shared names and are in the list below. tests/stepGlyph.test.ts compares this
 * list with src/agents/annualReport/tools/names.ts.
 */
export const ANNUAL_REPORT_TOOL_STEPS = [
  'send_free_text_whatsapp_message_to_client',
  'send_approved_whatsapp_template_to_client',
  'finish_collection_because_everything_is_settled',
  'stop_collection_because_client_declined',
  'end_run_without_sending_a_message',
  'ask_office_team_a_question',
  'mark_document_as_received_outside_whatsapp',
  'attach_received_file_to_required_document',
  'add_required_document_to_client_list',
  'mark_document_type_as_not_required',
  'remove_document_from_client_list',
  'set_managing_company_of_document',
  'run_website_download_step',
  'record_client_answer_to_intake_question',
] as const;

/**
 * The declaration of capital's own tool names (openspec `planner-answer-tools`): the three tools the annual report agent
 * does not offer. Its other twelve tools carry the names of the list above. tests/stepGlyph.test.ts compares this list
 * with src/agents/declarationOfCapital/toolNames.ts.
 */
export const CAPITAL_TOOL_STEPS = ['decide_if_document_type_is_required', 'record_property_purchase_cost_stated_by_client', 'record_vehicle_details_stated_by_client'] as const;

/** The planner's tools, each also the name of its execution step. */
export const PLANNER_TOOL_STEPS: ReadonlySet<string> = new Set([
  'set_required',
  'resolve_document', // rows recorded before the rename (2026-11-25)
  'add_instance',
  'retire_document',
  'set_company',
  'state_cost',
  'state_vehicle',
  'attestation', // old rows only: the tool was removed (openspec declaration-completion)
  'tie_file',
  'mark_collected',
  'send_whatsapp_text',
  'send_whatsapp_template',
  'document_fetch',
  'tax_fetch', // rows recorded before the rename (2026-11-25)
  'goal_complete',
  'client_declined',
  'wait', // the agent ended the run with no message (openspec `wait-for-team-answer`)
  'conclude', // a model call before 2026-11-27; since then the code-written end-of-run step, kept under the tool icon
  'ask_team',
  'create_future_reminder', // the annual report agent's reminder tools (openspec `weekly-reminder`)
  'remove_future_reminder',
  'stop_weekly_reminders',
  'ask_next_questionnaire_question', // the annual report agent ends a run with the questionnaire's next question (openspec `questionnaire-conversation`)
  ...ANNUAL_REPORT_TOOL_STEPS,
  ...CAPITAL_TOOL_STEPS, // the declaration of capital's steps since its tools got long names (2026-12-24); its older rows keep the shared names above
  'record_answer', // the annual report agent stores the client's answer to an intake question (openspec `intake-questions`)
]);

/**
 * The label of every tool step: the tool's own name. Four shared names were always shown as words
 * (the fallback of a step with no label), and stay so.
 */
export const PLANNER_TOOL_STEP_LABELS: Record<string, string> = {
  ...Object.fromEntries([...PLANNER_TOOL_STEPS].map((name) => [name, name])),
  goal_complete: 'Goal Complete',
  client_declined: 'Client Declined',
  wait: 'Wait',
  ask_team: 'Ask Team',
};

/** Code-only steps that change state (not a check, not a tool call). */
const CODE_ACTION_STEPS: ReadonlySet<string> = new Set(['send_reply', 'withhold_reply', 'send_closing', 'send_decline_ack', 'record_tapped_answer', 'send_questionnaire_message', 'approve_questionnaire', 'planner.rerun_after_verification', 'repair.tied_rows_checked', 'goal.completed']);

export function isPlannerToolStep(action: string): boolean {
  return PLANNER_TOOL_STEPS.has(action);
}

/**
 * What kind of row a code step is — the words the icon's tooltip shows. A
 * check and a recorded event share the shield, so the tooltip tells them
 * apart: a check carries a result (or is named validate_* / verify_*).
 */
export type StepKind = 'critical' | 'accountant_email' | 'tool_call' | 'code_action' | 'check' | 'event';

const CHECK_STEP = /^(validate_|verify_|injection_detection_)/;

export function stepKind(step: { action: string; severity: string; detail?: Record<string, unknown> | null }, accountantEmail = false): StepKind {
  if (step.severity === 'critical') return 'critical';
  if (accountantEmail) return 'accountant_email';
  if (isPlannerToolStep(step.action)) return 'tool_call';
  if (step.action.startsWith('apply_') || CODE_ACTION_STEPS.has(step.action)) return 'code_action';
  return CHECK_STEP.test(step.action) || typeof step.detail?.['result'] === 'boolean' ? 'check' : 'event';
}

/**
 * The refusal of a tool-call step the code refused (toolStepDetails.ts
 * `refusedDetail`): the reason the model was given, without the "refused: "
 * prefix. Null for a call that ran, and for a row that is not a tool call.
 * The trace row shows it as a red "refused" pill and the reason beside it.
 */
export function toolRefusalOf(step: { action: string; detail?: Record<string, unknown> | null }): string | null {
  // A file tie the checks refused says so in `outcome` (toolStepDetails.ts, `tieSteps`); any other refused call in `refused`.
  if (!isPlannerToolStep(step.action) || (step.detail?.['refused'] !== true && step.detail?.['outcome'] !== 'refused')) return null;
  const refusal = step.detail['refusal'];
  if (typeof refusal === 'string' && refusal !== '') return refusal;
  const reason = step.detail?.['reason'];
  return typeof reason === 'string' ? reason.replace(/^refused: /, '') : '';
}

const KIND_GLYPHS: Record<StepKind, string> = { critical: '⛔', accountant_email: '✉️', tool_call: '🛠️', code_action: '⚙️', check: '🛡️', event: '🛡️' };

export function stepGlyph(step: { action: string; severity: string }, accountantEmail = false): string {
  return KIND_GLYPHS[stepKind(step, accountantEmail)];
}
