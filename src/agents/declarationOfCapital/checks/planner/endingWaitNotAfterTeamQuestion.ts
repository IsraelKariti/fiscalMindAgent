import { failed } from '../../../shared/checkFailure.js';

/**
 * wait: a run that asked the team owes the client a message — the client is
 * told first that the office is being consulted. `asked` says that a question
 * to the team was accepted in this run. Runs after the reason check.
 */
export function endingWaitNotAfterTeamQuestion(tool: string, asked: boolean): string | null {
  return asked ? failed('ending_wait_not_after_team_question', `${tool} refused: this run asked the team — first tell the client that the office is being consulted; you may end without a message in a later run`) : null;
}
