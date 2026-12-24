import { quoteAppearsIn } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer: the quote appears word for word in an inbound message the
 * model was shown (differences of spaces and line breaks do not count).
 * `messages` are the texts of the client's messages, without the ones the
 * injection screen withheld: such a message never counts. The last rule of
 * the tool.
 */
export function answerQuoteInMessage(tool: string, questionKey: string, quote: string, messages: readonly string[]): string | null {
  const found = messages.some((body) => quoteAppearsIn(quote, body));
  return found ? null : failed('answer_quote_in_message', `${tool} for ${questionKey}: the quote is not contained verbatim in any message of the client — quote the client's exact words`);
}
