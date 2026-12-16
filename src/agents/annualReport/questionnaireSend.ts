import { env } from '../../config/env.js';
import * as clientAnswers from '../../db/queries/clientAnswers.js';
import * as waBusinessAccounts from '../../db/queries/waBusinessAccounts.js';
import * as waQuestionForms from '../../db/queries/waQuestionForms.js';
import type { ClientRow, PlanTrigger } from '../../db/types.js';
import { recordAudit } from '../../audit/audit.js';
import { scheduleDraftMessage } from '../../orchestration/scheduleDraftMessage.js';
import type { CollectorProfile } from '../shared/collectorProfileTypes.js';
import { capitalClientTaxYear } from '../shared/taxYear.js';
import { currentForms } from './questionForms.js';
import { givenAnswersOf, type QuestionnaireState } from './questionnaire.js';
import { questionMessage } from './questionMessage.js';

/**
 * The database side of the questionnaire's messages (openspec
 * `questionnaire-conversation`). What is due and how it looks are the pure
 * rules of questionnaire.ts and questionMessage.ts.
 */

/** load_questionnaire_state — the client's answers and the approval, as the rules read them; null for a type without questions. */
export async function loadQuestionnaireState(profile: Pick<CollectorProfile, 'questions'>, client: Pick<ClientRow, 'id' | 'questionnaire_approved_at'>): Promise<QuestionnaireState | null> {
  if (profile.questions.length === 0) return null;
  return { questions: profile.questions, answers: givenAnswersOf(await clientAnswers.listForClient(client.id)), approved: client.questionnaire_approved_at !== null };
}

/** The WhatsApp Business Account the client's messages go out under: the accountant's own, else the platform's. */
async function wabaIdOf(client: Pick<ClientRow, 'user_id'>): Promise<string | null> {
  const own = client.user_id ? await waBusinessAccounts.getByUserId(client.user_id) : null;
  return own?.waba_id ?? env.TWILIO_WABA_ID ?? null;
}

/**
 * schedule_questionnaire_message — sends what the questionnaire needs now, at
 * once, through the normal draft and send worker, so a pause, the review, a
 * failed send and the weekly reminder after it work as for every message.
 * Null when the summary is already approved: nothing is due.
 */
export async function scheduleQuestionnaireMessage(
  client: ClientRow,
  profile: CollectorProfile,
  opts: {
    /** A short text before the question. */
    reply?: string;
    /** The reply was written by the model, so review mode holds the message; a text of the code needs no review. */
    replyByModel?: boolean;
    reasoning?: string;
    /** The planning cycle of the run that asked for it; absent = written by code alone. */
    planTrigger?: PlanTrigger | null;
    planRunId?: string | null;
  } = {},
): Promise<{ messageId: string; questionKey: string } | null> {
  const state = await loadQuestionnaireState(profile, client);
  if (!state) return null;
  const wabaId = await wabaIdOf(client);
  const [contents, registered] = await Promise.all([waQuestionForms.contentSids(), wabaId ? waQuestionForms.listForWaba(wabaId) : []]);
  const message = questionMessage(state, {
    taxYear: capitalClientTaxYear(client, new Date()),
    ...(opts.reply ? { reply: opts.reply } : {}),
    contents,
    forms: currentForms(profile.questions, registered),
  });
  if (!message) return null;
  const { messageId } = await scheduleDraftMessage(client.id, {
    channel: 'whatsapp',
    subject: '',
    body: message.body,
    waContentSid: message.control?.contentSid ?? null,
    waContentVariables: message.control?.variables ?? null,
    delayMs: 0,
    ...(opts.reasoning ? { reasoning: opts.reasoning } : {}),
    planTrigger: opts.planTrigger ?? 'questionnaire',
    planRunId: opts.planRunId ?? null,
    questionKey: message.questionKey,
    offeredOptions: message.offered,
    fixedText: !(opts.replyByModel && opts.reply),
  });
  recordAudit({
    actorType: 'system',
    action: 'send_questionnaire_message',
    agentInstanceId: client.agent_instance_id,
    clientId: client.id,
    targetType: 'wa_message',
    targetId: messageId,
    detail: { clientName: client.name, questionKey: message.questionKey, control: message.control?.kind ?? (message.offered ? 'numbered_text' : 'text'), options: (message.offered ?? []).map((o) => o.label) },
  });
  return { messageId, questionKey: message.questionKey };
}
