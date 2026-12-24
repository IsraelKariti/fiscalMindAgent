import type { IntakeQuestion } from '../../../shared/collectorProfileTypes.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer for a question of kind text: the answer is what the client
 * said, and it is not empty. `text` is trimmed. A question with options
 * passes: there the text is only what the client added beyond the options.
 */
export function answerTextNotEmpty(tool: string, questionKey: string, question: IntakeQuestion, text: string): string | null {
  if (question.kind !== 'text') return null;
  return text === '' ? failed('answer_text_not_empty', `${tool} for ${questionKey}: the answer is empty — give what the client said in a short Hebrew text`) : null;
}
