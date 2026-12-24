import { failed } from '../../../shared/checkFailure.js';

/**
 * ask_next_questionnaire_question: the reply the model writes before the
 * question is short enough. `reply` is trimmed. `max` is how many characters
 * fit before the message that is due: 300 before a question, fewer before a
 * long summary, which must still fit one plain WhatsApp text with the reply.
 * Runs before the check of the client's section code in the reply.
 */
export function questionReplyLength(tool: string, reply: string, max: number): string | null {
  return reply.length > max ? failed('question_reply_length', `${tool}: reply_before_question has ${reply.length} characters — at most ${max} fit before the message that is due`) : null;
}
