import { isDue, type GivenAnswers } from '../../../annualReport/questionnaire.js';
import type { IntakeQuestion } from '../../../shared/collectorProfileTypes.js';

/**
 * record_answer: the question is asked of this client. A question with a
 * condition is due only when the stored answer to the question it depends on
 * holds one of the named options. Runs for every key except the summary.
 */
export function answerQuestionIsDue(tool: string, questionKey: string, questions: readonly IntakeQuestion[], question: IntakeQuestion, answers: GivenAnswers): string | null {
  return isDue(questions, question, answers) ? null : `${tool} for ${questionKey}: it is asked only when ${question.dueWhen!.key} is answered with ${question.dueWhen!.options.join(' / ')}`;
}
