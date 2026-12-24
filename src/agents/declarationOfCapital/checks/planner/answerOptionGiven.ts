import { checkChoice } from '../../../annualReport/questionnaire.js';
import type { IntakeQuestion } from '../../../shared/collectorProfileTypes.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer for a question with options: at least one option is given.
 * When the client's words fit none of the options nothing is recorded. A
 * question of kind text passes.
 */
export function answerOptionGiven(tool: string, questionKey: string, question: IntakeQuestion, optionIds: readonly string[]): string | null {
  if (question.kind === 'text' || checkChoice(question, optionIds) !== 'empty') return null;
  const ids = question.options.map((o) => o.id).join(', ');
  return failed('answer_option_given', `${tool} for ${questionKey}: no option was given — the options are: ${ids}. When the client's words fit none of them, record nothing and ask again`);
}
