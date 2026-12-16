import * as clientAnswers from '../../db/queries/clientAnswers.js';
import * as clients from '../../db/queries/clients.js';
import * as messages from '../../db/queries/messages.js';
import { withClientLock } from '../../db/withClientLock.js';
import type { ClientRow, MessageRow } from '../../db/types.js';
import { recordAudit } from '../../audit/audit.js';
import { publishClientUpdated } from '../../events/clientEvents.js';
import { adminCommsPaused } from '../../orchestration/adminPause.js';
import { removeFutureMessage } from '../../orchestration/removeFutureMessage.js';
import { queuedReplanUntil, requestReplan } from '../../orchestration/requestReplan.js';
import { scheduleDraftMessage } from '../../orchestration/scheduleDraftMessage.js';
import { logger } from '../../util/logger.js';
import { handleClientDecline, isDeclineButton } from '../declarationOfCapital/clientDecline.js';
import type { CollectorProfile } from '../shared/collectorProfileTypes.js';
import type { AgentContext, InboundEvent } from '../types.js';
import { answerTextHe, chosenHe, readReply, stepOf, SUMMARY_KEY, type ReadReply } from './questionnaire.js';
import { approveQuestionnaire } from './questionnaireApproval.js';
import { loadQuestionnaireState, scheduleQuestionnaireMessage } from './questionnaireSend.js';

/**
 * The questionnaire's side of an inbound WhatsApp message (openspec
 * `questionnaire-conversation`): a button of the intro, or an answer the
 * client chose, is handled by code with no model call. Everything else is free
 * text and goes to the planner.
 */

/** The decline button of this agent's intro template, exactly as approved. */
export const ANNUAL_DECLINE_BUTTON_TEXT = 'אל תכינו לי דוח';
/** The other two buttons of the intro: their ids and texts. */
const START = { id: 'start', text: 'בוא נתחיל' };
const LATER = { id: 'later', text: 'אחר כך' };
/** What a tap on an intro button is stored under on its message, so it does not wait for the planner. */
const INTRO_KEY = 'intro';

const LATER_TEXT = 'בסדר גמור. אפשר לכתוב לי כאן בכל זמן, ונתחיל בשאלות.';
const AGAIN_TEXT = {
  conflict: 'סימנת שאין אף אחד מהם, יחד עם תשובה נוספת. אפשר לבחור שוב?',
  empty: 'לא הצלחתי לקרוא את הבחירה. אפשר לבחור שוב?',
} as const;

/** The junction of an inbound message of this agent type (docs/pipeline.md). True = handled, nothing more to do. */
export async function handleQuestionnaireInbound(ctx: AgentContext, evt: InboundEvent, profile: CollectorProfile): Promise<boolean> {
  if (profile.questions.length === 0 || evt.channel !== 'whatsapp' || !evt.isNewMessage || !evt.messageRowId) return false;
  const row = await messages.getById(evt.messageRowId);
  if (!row) return false;
  if (isDeclineButton(evt, row.body, ANNUAL_DECLINE_BUTTON_TEXT)) {
    await withClientLock(ctx.client.id, () => handleClientDecline(ctx, 'button'));
    return true;
  }
  // A message with a file is never a tap.
  if (evt.mediaCount > 0) return false;
  return withClientLock(ctx.client.id, () => answerByCode(ctx, evt, row, profile));
}

const isButton = (evt: InboundEvent, body: string, button: { id: string; text: string }): boolean => evt.buttonPayload === button.id || body.trim() === button.text;

/** The caller holds the client lock, so two taps, or a tap and a planner run, never work on the same state. */
async function answerByCode(ctx: AgentContext, evt: InboundEvent, row: MessageRow, profile: CollectorProfile): Promise<boolean> {
  const client = await clients.getById(ctx.client.id);
  const state = client && client.goal_status === 'pending' ? await loadQuestionnaireState(profile, client) : null;
  // After the approval a tap on an old question may change the documents: the planner handles it.
  if (!client || !state || state.approved) {
    await nameTheQuestion(row, evt, profile);
    return false;
  }

  if (isButton(evt, row.body, LATER)) {
    await messages.setQuestionKey(row.id, INTRO_KEY);
    await sendAfterTap(client, () => scheduleDraftMessage(client.id, { channel: 'whatsapp', subject: '', body: LATER_TEXT, delayMs: 0, planTrigger: 'questionnaire', fixedText: true }));
    return true;
  }
  if (isButton(evt, row.body, START)) {
    await messages.setQuestionKey(row.id, INTRO_KEY);
    await sendAfterTap(client, () => scheduleQuestionnaireMessage(client, profile));
    return true;
  }

  const last = await messages.lastSentQuestion(client.id);
  const read = readReply(profile.questions, {
    tappedId: evt.buttonPayload,
    form: evt.formReply,
    body: row.body,
    last: last?.question_key ? { questionKey: last.question_key, numbered: last.wa_content_sid === null && last.offered_options !== null } : null,
  });
  if (!read) return false;
  await messages.setQuestionKey(row.id, read.question.key);
  logUnknownOptions(client, evt, read);
  if (read.kind === 'ask_again') {
    logger.info('questionnaire form cannot be stored, asking again', { clientId: client.id, questionKey: read.question.key, why: read.why });
    const chosen = chosenHe(profile.questions, { tappedId: null, form: evt.formReply });
    if (chosen) await messages.overwriteBody(row.id, chosen.textHe);
    await sendAfterTap(client, () => scheduleQuestionnaireMessage(client, profile, { reply: AGAIN_TEXT[read.why] }));
    return true;
  }
  if (read.question.key === SUMMARY_KEY && read.optionIds.includes('all_correct') && stepOf(state).kind !== 'ask') {
    await approveByTap(client, row, read, profile);
    return true;
  }
  // "All correct" on an old summary while a question is open again: nothing to store, the open question is sent.
  if (read.question.key !== SUMMARY_KEY || read.optionIds.includes('needs_fix')) await storeTap(client, row, read, evt);
  await sendAfterTap(client, () => scheduleQuestionnaireMessage(client, profile));
  return true;
}

/**
 * A tap the planner reads: the button says only "yes", and a form reply has no
 * text at all, so the topic of its question is written before the choice.
 */
async function nameTheQuestion(row: MessageRow, evt: InboundEvent, profile: CollectorProfile): Promise<void> {
  const chosen = chosenHe(profile.questions, { tappedId: evt.buttonPayload, form: evt.formReply });
  if (chosen && chosen.question.key !== SUMMARY_KEY) await messages.overwriteBody(row.id, `${chosen.question.topicHe}: ${chosen.textHe}`);
}

function logUnknownOptions(client: ClientRow, evt: InboundEvent, { question }: ReadReply): void {
  const unknown = (evt.formReply?.optionIds ?? []).filter((id) => !question.options.some((o) => o.id === id));
  if (unknown.length > 0) logger.warn('questionnaire form holds unknown options, ignored', { clientId: client.id, questionKey: question.key, unknown: unknown.slice(0, 10).map((id) => id.slice(0, 60)) });
}

type TappedAnswer = Extract<ReadReply, { kind: 'answer' }>;

/** store_tapped_answer — the answer, the readable text of a form reply, the audit entry that is also the trace step. */
async function storeTap(client: ClientRow, row: MessageRow, { question, optionIds }: TappedAnswer, evt: InboundEvent): Promise<void> {
  const answer = answerTextHe(question, { optionIds, text: '' });
  if (evt.formReply) await messages.overwriteBody(row.id, answer);
  const { previousAnswer } = await clientAnswers.upsert({ clientId: client.id, questionKey: question.key, answer, optionIds, freeText: '', source: 'tap', quote: answer, messageId: row.id });
  // A changed answer takes back "something is wrong" about the summary: a new summary follows.
  if (question.key !== SUMMARY_KEY) await clientAnswers.remove(client.id, SUMMARY_KEY);
  recordTapStep(client, row, question.key, answer, previousAnswer);
}

function recordTapStep(client: ClientRow, row: MessageRow, questionKey: string, answer: string, previousAnswer: string | null): void {
  recordAudit({
    actorType: 'system',
    action: 'record_tapped_answer',
    agentInstanceId: client.agent_instance_id,
    clientId: client.id,
    detail: { clientName: client.name, questionKey, answer, previousAnswer, messageId: row.id },
  });
}

/** approve_by_tap — "all correct": the approval, then the planner for the first documents. */
async function approveByTap(client: ClientRow, row: MessageRow, { question, optionIds }: TappedAnswer, profile: CollectorProfile): Promise<void> {
  recordTapStep(client, row, question.key, answerTextHe(question, { optionIds, text: '' }), null);
  await clientAnswers.remove(client.id, SUMMARY_KEY);
  await approveQuestionnaire(client, profile, { mayWrite: await mayWriteTo(client) });
  await requestReplan(client.id);
}

const mayWriteTo = async (client: ClientRow): Promise<boolean> => !client.paused && !(await adminCommsPaused(client));

/**
 * send_after_tap — the next message, at once. Nothing is sent to a paused
 * client (the resume sends what is due), nor while a free text of the client
 * waits for the planner: that run asks the next question.
 */
async function sendAfterTap(client: ClientRow, send: () => Promise<unknown>): Promise<void> {
  try {
    const waiting = await queuedReplanUntil(client.id);
    if (waiting === null && (await mayWriteTo(client))) {
      // A planner run that ended just before this tap may have left a message: the tap makes it obsolete.
      await removeFutureMessage(client.id, 'client_message');
      await send();
    }
    // A queued planner run keeps the "processing" state the webhook showed.
    if (waiting === null) await clients.clearDraftingState(client.id);
  } catch (err) {
    // The answer is stored; the client shows the failed state and the retry sends what is due.
    logger.error('sending the next question failed', err, { clientId: client.id });
    await clients.markDraftingFailed(client.id, 'השאלה הבאה לא נשלחה');
  }
  publishClientUpdated(client.id);
}
