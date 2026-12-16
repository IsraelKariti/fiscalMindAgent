import { numberedText } from '../agents/annualReport/questionMessage.js';
import type { ClientRow, MessageRow } from '../db/types.js';
import { logger } from '../util/logger.js';

/** What sendQuestion needs; the send worker binds it, tests pass fakes. */
export interface SendQuestionDeps {
  isWindowOpen: (clientId: string) => Promise<boolean>;
  sendTemplate: (args: { from: string; to: string; contentSid: string; variables: string[] }) => Promise<{ sid: string }>;
  sendText: (args: { from: string; to: string; body: string }) => Promise<{ sid: string }>;
  /** The Twilio content that opens a form (wa_question_contents). */
  formContentSid: () => Promise<string | undefined>;
  replaceControlWithText: (draftId: string, body: string) => Promise<void>;
}

/**
 * send_question — a message of the fixed questionnaire (openspec
 * `questionnaire-conversation`). Its controls need no approval from Meta, so it
 * is deliverable only inside the 24h window, like a free text: null when the
 * window closed, and the plan that follows schedules the weekly reminder. A
 * form WhatsApp refuses is replaced by the same question with its answers
 * numbered. Returns the provider's message id.
 */
export async function sendQuestion(
  client: Pick<ClientRow, 'id'>,
  from: string,
  to: string,
  draft: Pick<MessageRow, 'id' | 'body' | 'wa_content_sid' | 'wa_content_variables' | 'offered_options' | 'question_key'>,
  deps: SendQuestionDeps,
): Promise<string | null> {
  if (!(await deps.isWindowOpen(client.id))) {
    logger.info('whatsapp 24h window closed before a question was sent', { clientId: client.id, draftId: draft.id });
    return null;
  }
  if (!draft.wa_content_sid) return (await deps.sendText({ from, to, body: draft.body })).sid;
  try {
    return (await deps.sendTemplate({ from, to, contentSid: draft.wa_content_sid, variables: draft.wa_content_variables ?? [] })).sid;
  } catch (err) {
    if (draft.wa_content_sid !== (await deps.formContentSid()) || !draft.offered_options) throw err;
    logger.error('whatsapp refused the question form, sending the numbered text', err, { clientId: client.id, draftId: draft.id, questionKey: draft.question_key });
    const body = numberedText(draft.body, draft.offered_options, true);
    await deps.replaceControlWithText(draft.id, body);
    return (await deps.sendText({ from, to, body })).sid;
  }
}
