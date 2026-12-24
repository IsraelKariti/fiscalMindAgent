import { failed } from '../../../shared/checkFailure.js';

/**
 * ask_team: one question to the office per run (openspec `team-questions`).
 * `asked` says that a question was already accepted in this run. Runs before
 * the rules of the question itself.
 */
export function runOneTeamQuestion(tool: string, asked: boolean): string | null {
  return asked ? failed('run_one_team_question', `${tool} was already called in this run — one question per run`) : null;
}
