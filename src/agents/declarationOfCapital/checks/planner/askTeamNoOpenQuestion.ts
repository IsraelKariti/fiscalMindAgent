import type { DecisionContext } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * ask_team (openspec `team-questions`): no question of this client still
 * waits for the team. `ctx.openTeamQuestion` = the waiting question, null or
 * absent when there is none. The text shows when it was asked and its first
 * 120 characters.
 */
export function askTeamNoOpenQuestion(tool: string, ctx: Pick<DecisionContext, 'openTeamQuestion'>): string | null {
  if (ctx.openTeamQuestion) {
    return failed('ask_team_no_open_question', `${tool}: a question for the team is already open since ${ctx.openTeamQuestion.askedAt.toISOString().slice(0, 16).replace('T', ' ')} ("${ctx.openTeamQuestion.question.slice(0, 120)}") — do not ask again; tell the client the office is still checking if they ask, and continue with the rest`);
  }
  return null;
}
