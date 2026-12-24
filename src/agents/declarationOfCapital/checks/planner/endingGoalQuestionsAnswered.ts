import { failed } from '../../../shared/checkFailure.js';

/**
 * goal_complete (openspec `intake-questions`): every intake question that is
 * asked of the client has an answer. `open` holds the keys of the questions
 * still without an answer (an answer recorded earlier in the same run closed
 * its question); it is empty for an agent type without questions.
 * `answerTool` is the name the answer tool is shown under. Runs after the
 * ending rule.
 */
export function endingGoalQuestionsAnswered(tool: string, open: readonly string[], answerTool: string): string | null {
  if (open.length > 0) {
    return failed('ending_goal_questions_answered', `${tool} refused: intake questions are still unanswered: ${open.join(', ')} — ask the client and record each answer with ${answerTool}`);
  }
  return null;
}
