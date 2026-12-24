import { failed } from '../../../shared/checkFailure.js';

/**
 * goal_complete: the client approved the summary of the questionnaire's
 * answers. `summaryApproved` is false while the client has not approved it,
 * and absent for an agent type without questions: then nothing is checked.
 * `questionTool` is the name the question tool is shown under. Runs after the
 * check of the open questions.
 */
export function endingGoalSummaryApproved(tool: string, summaryApproved: boolean | undefined, questionTool: string): string | null {
  return summaryApproved === false ? failed('ending_goal_summary_approved', `${tool} refused: the client has not approved the summary of the answers yet — end the run with ${questionTool}`) : null;
}
