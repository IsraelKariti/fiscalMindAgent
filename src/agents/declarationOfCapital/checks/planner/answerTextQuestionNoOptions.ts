import type { IntakeQuestion } from '../../../shared/collectorProfileTypes.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer for a question of kind text: the question has no options, so
 * `option_ids` is empty and the answer is in the text. `optionIds` is trimmed
 * and without repeats. A question with options passes.
 */
export function answerTextQuestionNoOptions(tool: string, questionKey: string, question: IntakeQuestion, optionIds: readonly string[]): string | null {
  if (question.kind !== 'text') return null;
  return optionIds.length > 0 ? failed('answer_text_question_no_options', `${tool} for ${questionKey}: this question has no options — pass an empty option_ids and put the answer in the text`) : null;
}
