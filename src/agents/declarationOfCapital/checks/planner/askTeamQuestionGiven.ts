import { failed } from '../../../shared/checkFailure.js';

/**
 * ask_team (openspec `team-questions`): the question for the team member is
 * not empty. `question` is trimmed before the check. Runs first.
 */
export function askTeamQuestionGiven(tool: string, question: string): string | null {
  return question === '' ? failed('ask_team_question_given', `${tool}: the question is empty — write the question for the team member, or drop the call`) : null;
}
