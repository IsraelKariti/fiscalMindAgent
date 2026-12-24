import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer under the key of the summary: the summary waits for the
 * client only after every question that is asked of the client has an answer.
 * `unansweredKey` is the key of the first question still without an answer,
 * or null when none is open. Runs only for the summary key, after the check
 * that the summary is not approved yet.
 */
export function answerSummaryWasSent(tool: string, questionKey: string, unansweredKey: string | null): string | null {
  return unansweredKey !== null ? failed('answer_summary_was_sent', `${tool} for ${questionKey}: the summary was not sent yet — ${unansweredKey} is still unanswered`) : null;
}
