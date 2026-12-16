import * as auditEvents from '../../db/queries/auditEvents.js';
import * as clientDocuments from '../../db/queries/clientDocuments.js';
import * as clients from '../../db/queries/clients.js';
import * as messages from '../../db/queries/messages.js';
import * as teamQuestions from '../../db/queries/teamQuestions.js';
import * as waSenders from '../../db/queries/waSenders.js';
import * as waTemplates from '../../db/queries/waTemplates.js';
import { env } from '../../config/env.js';
import { publishClientUpdated } from '../../events/clientEvents.js';
import { FixedMessageError } from '../../orchestration/fixedMessageError.js';
import { scheduleDraftMessage } from '../../orchestration/scheduleDraftMessage.js';
import { windowCloseTime } from '../../orchestration/whatsappWindow.js';
import type { MessageRow } from '../../db/types.js';
import { logger } from '../../util/logger.js';
import { scheduleQuestionnaireMessage } from '../annualReport/questionnaireSend.js';
import type { CollectorProfile } from '../shared/collectorProfileTypes.js';
import { lastInboundMessageAt, nextBusinessMoment } from '../shared/sendAtGuard.js';
import { capitalClientTaxYear } from '../shared/taxYear.js';
import type { AgentContext } from '../types.js';
import { lastDeliveredOutboundAt } from './verifyBatchRules.js';
import { fixedMessage, fixedMessageTemplate, nextStep, reminderTime, type FixedMessageKind, type ReminderState } from './weeklyReminder.js';

/**
 * The database wiring of the fixed messages (openspec `weekly-reminder`). The
 * rules live in weeklyReminder.ts.
 */

/** The newest time a file check result was written on the client's documents. */
function newestFileResultAt(documents: readonly { verification: Record<string, unknown> | null }[]): Date | null {
  const times = documents
    .map((d) => d.verification?.['verified_at'])
    .filter((at): at is string => typeof at === 'string')
    .map((at) => Date.parse(at))
    .filter((ms) => !Number.isNaN(ms));
  return times.length > 0 ? new Date(Math.max(...times)) : null;
}

/** load_reminder_state — what the conversation looks like now, as the junction reads it. */
async function loadReminderState(ctx: AgentContext, profile: CollectorProfile): Promise<ReminderState> {
  const { client } = ctx;
  const [thread, questions, documents, ...waits] = await Promise.all([
    messages.listFullThreadForClient(client.id),
    teamQuestions.listForClient(client.id),
    clientDocuments.listForClient(client.id),
    // The step of the tool that ends a run with no message: under its own name, and under the shared name on rows from before 2026-12-16.
    auditEvents.listForClientAction(client.id, 'end_run_without_sending_a_message'),
    auditEvents.listForClientAction(client.id, 'wait'),
  ]);
  const history = thread.filter((m) => m.status === 'sent' || m.status === 'received');
  const undelivered = thread.filter((m) => m.direction === 'outbound' && m.status !== 'sent' && m.plan_trigger !== 'weekly_reminder' && m.plan_trigger !== 'questionnaire').map((m) => m.created_at.getTime());
  const closedAt = questions.flatMap((q) => (q.closed_at ? [q.closed_at.getTime()] : []));
  const acceptedWaits = waits.flat().filter((w) => w.detail['applied'] === true).map((w) => w.occurred_at.getTime());
  // A tap code stored is answered by code (openspec `questionnaire-conversation`); after the approval every message is the planner's.
  const questionnaireOpen = profile.questions.length > 0 && client.questionnaire_approved_at === null;
  const isTap = (m: MessageRow): boolean => questionnaireOpen && m.direction === 'inbound' && m.question_key !== null;
  const closesAt = windowCloseTime(lastInboundMessageAt(history));
  return {
    lastInboundAt: lastInboundMessageAt(history.filter((m) => !isTap(m))),
    lastTapAt: lastInboundMessageAt(history.filter(isTap)),
    questionDue: questionnaireOpen && closesAt !== null && closesAt > new Date(),
    lastDeliveredAt: lastDeliveredOutboundAt(history),
    lastWaitAt: acceptedWaits.length > 0 ? new Date(Math.max(...acceptedWaits)) : null,
    questionClosedAt: closedAt.length > 0 ? new Date(Math.max(...closedAt)) : null,
    fileResultAt: newestFileResultAt(documents),
    undeliveredAnswerAt: undelivered.length > 0 ? new Date(Math.max(...undelivered)) : null,
    answerOwed: ctx.hints?.retryAnswer === true || client.outage_held_at !== null,
  };
}

/**
 * plan_next_message — the next action of a client whose type has fixed
 * follow-ups: the planner (`answer`) when something waits for an answer,
 * otherwise the next question, the intro or the weekly reminder, with no model call.
 */
export async function planNextMessage(
  ctx: AgentContext,
  profile: CollectorProfile,
  everyDays: number,
  answer: (ctx: AgentContext) => Promise<void>,
): Promise<void> {
  const trigger = ctx.hints?.trigger ?? null;
  const state = await loadReminderState(ctx, profile);
  const step = nextStep(trigger, state);
  if (step === 'answer') return answer(ctx);
  if (step === 'question') return void (await scheduleQuestionnaireMessage(ctx.client, profile));
  if (step === 'intro') return scheduleFixedMessage(ctx, profile, 'intro', nextBusinessMoment(new Date(), env.ACCOUNTANT_TIMEZONE));
  const from = [state.lastDeliveredAt, state.lastWaitAt].reduce<Date>((max, d) => (d && d > max ? d : max), new Date(0));
  await scheduleReminder(ctx, profile, { from, everyDays, writeNow: ctx.hints?.writeNow === true });
}

/**
 * plan_after_wait — what follows a run the planner ended with `wait`: the
 * reminder, counted from now (or the intro, for a client who wrote before the
 * first message). Taken from the run itself: its `wait` step may not be stored yet.
 */
export async function planAfterWait(ctx: AgentContext, profile: CollectorProfile, everyDays: number): Promise<void> {
  const now = new Date();
  if (!(await messages.hasDeliveredOutbound(ctx.client.id))) {
    return scheduleFixedMessage(ctx, profile, 'intro', nextBusinessMoment(now, env.ACCOUNTANT_TIMEZONE));
  }
  await scheduleReminder(ctx, profile, { from: now, everyDays });
}

/**
 * schedule_reminder — the future reminder the agent created, at its own time,
 * else the weekly one `everyDays` after `from`. While the agent stopped the
 * weekly reminders (an open office question is the only thing left), nothing
 * is scheduled and the client is marked as waiting with the agent's reason —
 * unless a future reminder waits, or the accountant asked to write now.
 */
export async function scheduleReminder(
  ctx: AgentContext,
  profile: CollectorProfile,
  opts: { from: Date; everyDays: number; writeNow?: boolean },
): Promise<void> {
  const clientId = ctx.client.id;
  const writeNow = opts.writeNow === true;
  // Read fresh: the run that just ended wrote the agent's reminder on the row.
  const client = (await clients.getById(clientId)) ?? ctx.client;
  let setAt = client.next_reminder_at;
  if (setAt && setAt <= opts.from) {
    // Its time passed before this message left: the message took its place.
    await clients.setNextReminder(clientId, null);
    setAt = null;
  }
  const question = await teamQuestions.getOpenForClient(clientId);
  if (question?.weekly_stopped_reason && !setAt && !writeNow) {
    await clients.markWaiting(clientId, question.weekly_stopped_reason);
    publishClientUpdated(clientId);
    logger.info('weekly reminders stopped: only an office question is left', { clientId, questionId: question.id });
    return;
  }
  const at = reminderTime({ now: new Date(), from: opts.from, setAt, everyDays: opts.everyDays, writeNow, timeZone: env.ACCOUNTANT_TIMEZONE });
  await scheduleFixedMessage(ctx, profile, 'reminder', at);
}

/** schedule_fixed_message — fills the approved template and stores it as a scheduled draft. Throws FixedMessageError when it cannot go out. */
async function scheduleFixedMessage(ctx: AgentContext, profile: CollectorProfile, kind: FixedMessageKind, at: Date): Promise<void> {
  const { client } = ctx;
  const now = new Date();
  const [sender, templates] = await Promise.all([
    client.agent_instance_id ? waSenders.getByInstanceId(client.agent_instance_id) : null,
    waTemplates.listForAgentType(profile.agentType),
  ]);
  const message = fixedMessage(kind, client, ctx.accountant, sender, fixedMessageTemplate(templates, profile.agentType, kind), capitalClientTaxYear(client, now));
  if (!message.send) throw new FixedMessageError(message.reason);
  try {
    const { messageId } = await scheduleDraftMessage(client.id, {
      channel: 'whatsapp',
      subject: '',
      body: message.renderedBody,
      waContentSid: message.contentSid,
      waContentVariables: message.variables,
      delayMs: Math.max(0, at.getTime() - Date.now()),
      // Held first message (openspec `first-message-approval`): stored, not queued.
      hold: ctx.hints?.hold === true,
      planTrigger: kind === 'reminder' ? 'weekly_reminder' : (ctx.hints?.trigger ?? null),
    });
    logger.info('fixed message scheduled', { clientId: client.id, kind, messageId, at: at.toISOString() });
  } catch (err) {
    throw new FixedMessageError('תזמון ההודעה נכשל', { cause: err });
  }
}
