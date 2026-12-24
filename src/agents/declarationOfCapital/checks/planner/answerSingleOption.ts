import { checkChoice } from '../../../annualReport/questionnaire.js';
import type { IntakeQuestion } from '../../../shared/collectorProfileTypes.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer for a question of kind one: exactly one option is given. A
 * question of kind several may take more, and a question of kind text passes.
 */
export function answerSingleOption(tool: string, questionKey: string, question: IntakeQuestion, optionIds: readonly string[]): string | null {
  if (question.kind === 'text' || checkChoice(question, optionIds) !== 'too_many') return null;
  const ids = question.options.map((o) => o.id).join(', ');
  return failed('answer_single_option', `${tool} for ${questionKey}: this question takes exactly one option — the options are: ${ids}`);
}
