import { checkChoice } from '../../../annualReport/questionnaire.js';
import type { IntakeQuestion } from '../../../shared/collectorProfileTypes.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer for a question with options: every id of `option_ids` is an
 * option of this question. The refusal lists the options. A question of kind
 * text passes. The first of the four checks of the chosen options.
 */
export function answerOptionsOfQuestion(tool: string, questionKey: string, question: IntakeQuestion, optionIds: readonly string[]): string | null {
  if (question.kind === 'text' || checkChoice(question, optionIds) !== 'unknown') return null;
  const ids = question.options.map((o) => o.id).join(', ');
  return failed('answer_options_of_question', `${tool} for ${questionKey}: an option of option_ids does not belong to this question — the options are: ${ids}`);
}
