import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer under the key of the summary: the reply to the summary is
 * recorded only while the client has not approved it. `approved` says that the
 * client already approved the summary; a correction after that is recorded
 * under the question it belongs to. Runs only for the summary key.
 */
export function answerSummaryNotApproved(tool: string, questionKey: string, approved: boolean): string | null {
  return approved ? failed('answer_summary_not_approved', `${tool} for ${questionKey}: the client already approved the summary — record a correction under the question it belongs to`) : null;
}
