import { checkChoice } from '../../../annualReport/questionnaire.js';
import type { IntakeQuestion } from '../../../shared/collectorProfileTypes.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer for a question of kind several: the "none of these" option is
 * never given together with another option. A question of kind text passes.
 * The last of the four checks of the chosen options.
 */
export function answerNoneOptionAlone(tool: string, questionKey: string, question: IntakeQuestion, optionIds: readonly string[]): string | null {
  if (question.kind === 'text' || checkChoice(question, optionIds) !== 'none_with_others') return null;
  return failed('answer_none_option_alone', `${tool} for ${questionKey}: the "none" option cannot stand together with another one — record what the client has, or only "none"`);
}
