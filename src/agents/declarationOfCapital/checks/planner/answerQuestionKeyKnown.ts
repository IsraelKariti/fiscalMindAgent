import { questionOf } from '../../../annualReport/questionnaire.js';
import type { IntakeQuestion } from '../../../shared/collectorProfileTypes.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer: `question_key` names a question of the questionnaire, or the
 * summary (the reply to the summary is recorded under its own key).
 * `questionKey` is trimmed. The refusal lists the keys of the questions.
 */
export function answerQuestionKeyKnown(tool: string, questionKey: string, questions: readonly IntakeQuestion[]): string | null {
  const question = questionOf(questions, questionKey);
  return question ? null : failed('answer_question_key_known', `${tool}: "${questionKey}" is not a question key — the keys are: ${questions.map((q) => q.key).join(', ')}`);
}
