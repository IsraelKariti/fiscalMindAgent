import { failed } from '../../../shared/checkFailure.js';

/**
 * ask_next_questionnaire_question: the questionnaire is still open. Once the
 * client approved the summary there is no next question, and the agent writes
 * its own message. `approved` says that the client approved the summary;
 * `messageTool` is the name the agent type offers the free text message tool
 * under.
 */
export function questionSummaryNotApproved(tool: string, approved: boolean, messageTool: string): string | null {
  return approved ? failed('question_summary_not_approved', `${tool} refused: the client already approved the summary — write the message with ${messageTool}`) : null;
}
