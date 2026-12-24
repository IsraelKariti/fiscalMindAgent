import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer (openspec `intake-questions`): the tool works only for an
 * agent type with intake questions. `hasQuestions` says that the client's
 * agent type has a questionnaire. Runs after the ending rule.
 */
export function answerAgentHasQuestions(tool: string, hasQuestions: boolean): string | null {
  return hasQuestions ? null : failed('answer_agent_has_questions', `${tool}: this agent has no intake questions`);
}
