import * as auditEvents from '../db/queries/auditEvents.js';
import type { AuditActorType, AuditSeverity } from '../db/queries/auditEvents.js';
import type { AnnualReportToolName } from '../agents/annualReport/tools/names.js';
import type { CapitalToolName } from '../agents/declarationOfCapital/toolNames.js';
import { raiseAlert } from '../alerts/raiseAlert.js';
import { logger } from '../util/logger.js';
import { currentPlanRunId } from './planRunScope.js';

/**
 * Every action the platform audits. Dot-namespaced; extend this union when
 * instrumenting a new action site. The `admin.*` template covers the mutating
 * admin API, whose action names derive from the route (see requireAdmin).
 */
export type AuditAction =
  | 'email.client_sent'
  | 'email.document_sent'
  | 'email.accountant_sent'
  // A platform notification to the accountant the provider refused (openspec
  // `conversation-trace`): same content as the sent row plus the error.
  | 'email.accountant_failed'
  | 'wa.text_sent'
  | 'wa.template_sent'
  | 'wa.media_sent'
  | 'document_fetch.login_started'
  | 'document_fetch.otp_submitted'
  | 'document_fetch.document_delivered'
  // A checklist row created at delivery for a fetched kind the list lacked (openspec `phoenix-fetch`).
  | 'document_fetch.document_created'
  // The product of each account of a shared site group, read from its files before the delivery files them (openspec `harel-provident-fund-kind`).
  // No longer written (openspec `classify-fetched-files-by-content`); kept for the steps of older downloads.
  | 'document_fetch.product_read'
  | 'document_fetch.file_split'
  // What code read in one file downloaded from a fund site, and what it decided (openspec `document-fetch`).
  | 'classify_fetched_file'
  | 'document_fetch.files_filtered'
  | 'document_fetch.failed'
  | 'document.collected'
  | 'document.claimed'
  | 'document.resolved'
  | 'document.instances_added'
  | 'document.retired'
  // A row renamed with the company the client named for it (openspec `item-company-clarification`).
  | 'document.company_set'
  // A cost declaration closed by the client's own chat message (openspec `chat-stated-cost`).
  | 'document.stated'
  | 'document.verified'
  | 'document.verification_failed'
  | 'document.status_changed'
  // Old rows only: the attestation was removed (openspec declaration-completion); no code writes these two.
  | 'client.attestation_requested'
  | 'client.attestation_confirmed'
  | 'goal.completed'
  | 'debt.no_debt'
  | 'debt.paid'
  | 'debt.paid_claimed'
  | 'debt.confirmed_paid'
  | 'injection.cycle_suppressed'
  // A file the client sent that could not be fetched/stored after every
  // attempt (openspec `inbound-files`); targets the inbound message row.
  | 'file.ingest_failed'
  // The pages of a scanned PDF were turned upright, or the turn failed (openspec `upright-scanned-pages`).
  | 'file.pages_turned'
  // Code gates — one row per run with detail.result true/false (the sibling
  // agent's doctrine: every LLM result is followed by a named code check that
  // is visible in the trail). See docs/agents.md "Code gates".
  | 'injection_detection_regex'
  | 'validate_injection_scan'
  | 'validate_message_judge'
  | 'validate_form_resolutions'
  | 'validate_page_orientation'
  | 'validate_file_split'
  | 'validate_classification'
  // The check of the calls of one planner turn, written before the steps of the calls (openspec `code-gates`).
  | 'validate_tool_calls'
  | 'validate_message'
  | 'verify_extraction'
  | 'planner.rerun_after_verification'
  // The admin's repair of rows that had a file attached and were never
  // checked (openspec `tied-rows-repair`): one per touched client, every row
  // with its outcome. No planner run follows it.
  | 'repair.tied_rows_checked'
  | 'llm.budget_exceeded'
  // A model provider cannot serve calls for a reason on our side (billing,
  // key, quota, outage, the spend cap) and the work that needs it is held
  // (openspec `llm-provider-outage`): platform rows on open and clear
  // (llm/providerOutage.ts), and one client step per held turn.
  | 'llm.provider_outage'
  | 'llm.provider_recovered'
  | 'outage.held'
  // The provider adapter's translation of an LLM request and the restore of
  // its answer (openspec `conversation-trace`): informational code steps,
  // recorded by llm/generate.ts around every Anthropic / OpenAI call.
  | 'translate_request'
  | 'restore_answer'
  // The primary model did not answer and the stage's backup model on another
  // provider took the call (openspec `llm-model-settings`); llm/llmCall.ts.
  | 'fallback_model'
  // An accountant's dedicated Anthropic keys (openspec `accountant-anthropic-key`):
  // a call moved from one of the accountant's keys to the other (a client
  // code step, llm/generate.ts); a key was set aside; the accountant's
  // waiting work was recovered (platform rows, llm/anthropicKeys.ts and
  // orchestration/outageRecovery.ts).
  | 'api_key_switch'
  | 'llm.dedicated_key_rejected'
  | 'llm.dedicated_key_restored'
  | 'llm.accountant_keys_recovered'
  // Apply phase of the planner (plan.ts, openspec `conversation-trace`): one
  // row per accepted tool call of the planner's answer, named after the tool,
  // with the call's parameters and the outcome of its execution.
  | 'set_required'
  | 'resolve_document' // rows recorded before the tool was renamed set_required (2026-11-25)
  | 'add_instance'
  | 'retire_document'
  | 'set_company'
  // The annual report agent's answer tool (openspec `intake-questions`): one step per call.
  | 'record_answer'
  | 'state_cost'
  | 'state_vehicle'
  | 'attestation' // old rows only: the tool was removed (openspec declaration-completion)
  | 'tie_file'
  | 'mark_collected'
  | 'send_whatsapp_text'
  | 'send_whatsapp_template'
  | 'document_fetch'
  // The terminal tools that end a run without a message (openspec `planner-answer-tools`); `wait` schedules nothing (openspec `wait-for-team-answer`).
  | 'goal_complete'
  | 'client_declined'
  | 'wait'
  // The code-written end-of-run step (a model call before 2026-11-27).
  | 'conclude'
  // The planner asked the client's team member a question (openspec
  // `team-questions`): the tool step, and the closing by a person in the
  // workspace (detail.how = 'answered' | 'handled_outside').
  | 'ask_team'
  // The annual report agent's own tool names (openspec `annual-report-planner-tools`); its rows from before 2026-12-16 carry the shared names above.
  | AnnualReportToolName
  | CapitalToolName
  // The annual report agent's reminder tools (openspec `weekly-reminder`): one step per call.
  | 'create_future_reminder'
  | 'remove_future_reminder'
  | 'stop_weekly_reminders'
  | 'team_question.closed'
  // LEGACY — the apply phase before the per-tool steps (one row per decision
  // field, `withhold_reply` for a collecting answer). No code writes these any
  // more; the names stay so old trails keep rendering.
  | 'apply_resolutions'
  | 'apply_additions'
  | 'apply_retirements'
  | 'apply_stated_costs'
  | 'apply_vehicle_declarations'
  | 'apply_collections'
  | 'apply_attestation'
  | 'send_reply'
  | 'withhold_reply'
  // The fixed closing message after the goal completes (openspec
  // `declaration-completion`): sent, or skipped with the reason.
  | 'send_closing'
  // The fixed acknowledgement after the client declined the WhatsApp
  // collection (openspec `client-decline`): sent, or skipped with the reason.
  | 'send_decline_ack'
  // The fixed questionnaire of the annual report agent (openspec
  // `questionnaire-conversation`), all by code: an answer the client tapped,
  // the next message, and the approval of the summary.
  | 'record_tapped_answer'
  | 'send_questionnaire_message'
  | 'approve_questionnaire'
  // The client declined the WhatsApp collection (button or words): paused,
  // handed to the accountant. detail.source = 'button' | 'planner'.
  | 'client.declined'
  | 'client.auto_enrolled'
  | 'client.kickoff_triggered'
  // An intake question's answer was stored or replaced (openspec `intake-questions`).
  | 'client.answer_recorded'
  // Migration 094 removed the first version's annual report history (openspec `annual-report-agent`).
  | 'admin.annual_report_history_purged'
  // The id of a WhatsApp form was entered, changed or removed (openspec `whatsapp-question-forms`).
  | 'admin.question_form_changed'
  // The kickoff did not start the client: no tax advisor with an email on the
  // row (openspec `client-tax-advisor`). detail.reason names which.
  | 'client.kickoff_refused'
  // An admin's hand-filled test client (openspec `admin-test-client`).
  | 'client.test_created'
  // An admin re-read the advisor cell of a remembered row (openspec `client-tax-advisor`).
  | 'client.tax_advisor_backfilled'
  // The one spouse on file (openspec `spouse-identity`): adopted from a
  // verified document's printed id / replaced by a questionnaire or CRM cell.
  | 'client.spouse_inferred'
  | 'client.spouse_updated'
  // Soft delete (openspec `soft-delete-clients`): the client left the roster,
  // its record and data stay. Actor = the admin while viewing as.
  | 'client.deleted'
  // A full admin set the client's status by hand, silently (openspec
  // `manual-conversation-status`). detail.from / detail.to = the dot states.
  | 'client.status_set_by_hand'
  | 'agent.auto_provisioned'
  | 'wa_business.connected'
  | 'wa_business.disconnected'
  | 'review.message_pending'
  | 'review.message_held'
  // The accountant's staff list (openspec `accountant-employee-access`):
  // target = the accountant, detail.email = the employee's address.
  | 'staff.added'
  | 'staff.removed'
  | `admin.${string}`;

export interface AuditEvent {
  actorType: AuditActorType;
  action: AuditAction;
  actorUserId?: string | null;
  agentInstanceId?: string | null;
  clientId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  severity?: AuditSeverity;
  suspectedInjection?: boolean;
  /** Human-readable context (client name, subject, counts). FKs SET NULL on delete — labels here keep the row meaningful. */
  detail?: Record<string, unknown>;
  /**
   * The planner run the step belongs to (openspec `conversation-step-blocks`).
   * Leave it out: a step written while a run executes takes the run from the
   * scope (planRunScope.ts). Name it only to override the scope.
   */
  planRunId?: string | null;
  /** The LLM call an adapter step belongs to (`translate_request`, `restore_answer`, `fallback_model`, `api_key_switch`): the id of that call's row. */
  llmCallId?: string | null;
}

/**
 * Appends one row to the audit trail. Fire-and-forget by design: recording
 * must never fail or slow the action it describes, so this returns void and
 * logs (rather than throws) on failure. Critical events additionally raise an
 * event-time admin alert — that's the "minutes, not days" detection path.
 *
 * Deliberately NOT gated on the kill switch: recording and alerting must keep
 * working during an incident — they are how the incident is seen.
 */
export function recordAudit(e: AuditEvent): void {
  void writeAudit(e);
}

/**
 * The same record, for the one case where the order of two steps must not
 * depend on which insert the database stamps first: the caller waits until
 * this row is stored, so every step it writes afterwards has a later time
 * (the `validate_tool_calls` row of a planner turn, openspec `code-gates`).
 * Like `recordAudit` it never throws: a failed insert is logged.
 */
export function recordAuditInOrder(e: AuditEvent): Promise<void> {
  return writeAudit(e);
}

function writeAudit(e: AuditEvent): Promise<void> {
  const severity = e.severity ?? 'info';
  // Read now, in the caller's context: the insert below runs later, on its own.
  const planRunId = e.planRunId === undefined ? currentPlanRunId() : e.planRunId;
  return (async () => {
    await auditEvents.insert({
      actorType: e.actorType,
      actorUserId: e.actorUserId ?? null,
      agentInstanceId: e.agentInstanceId ?? null,
      clientId: e.clientId ?? null,
      action: e.action,
      targetType: e.targetType ?? null,
      targetId: e.targetId ?? null,
      severity,
      suspectedInjection: e.suspectedInjection ?? false,
      detail: e.detail ?? {},
      planRunId,
      llmCallId: e.llmCallId ?? null,
    });
    if (severity === 'critical') {
      await raiseAlert({
        rule: `critical_event:${e.action}`,
        scopeKey: e.agentInstanceId ?? e.actorUserId ?? '',
        severity: 'critical',
        title: criticalTitle(e.action),
        detail: { action: e.action, clientId: e.clientId ?? null, ...e.detail },
      });
    }
  })().catch((err) => logger.error('audit record failed', err, { action: e.action }));
}

/** Alert title (shown in the admin email + alerts list) for a critical audit event. */
function criticalTitle(action: string): string {
  switch (action) {
    case 'injection.cycle_suppressed':
      return 'חשד להזרקת פרומפט — מחזור תכנון דוכא';
    case 'admin.kill_switch_set':
      return 'מתג החירום הכלל-מערכתי שונה';
    case 'llm.provider_outage':
      return 'ספק המודלים אינו זמין — העבודה ממתינה';
    case 'admin.whitelist_added':
      return 'נוספה גישה לחשבון חדש (whitelist)';
    default:
      return `אירוע קריטי: ${action}`;
  }
}

export { redactForAudit } from './redact.js';
