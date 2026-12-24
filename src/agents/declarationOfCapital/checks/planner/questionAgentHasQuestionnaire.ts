import { failed } from '../../../shared/checkFailure.js';

/**
 * ask_next_questionnaire_question (openspec `annual-report-planner-tools`):
 * the tool works only for an agent type with a questionnaire.
 * `hasQuestionnaire` says that the client's agent type has one. Runs after the
 * ending rule.
 */
export function questionAgentHasQuestionnaire(tool: string, hasQuestionnaire: boolean): string | null {
  return hasQuestionnaire ? null : failed('question_agent_has_questionnaire', `${tool}: this agent has no questionnaire`);
}
