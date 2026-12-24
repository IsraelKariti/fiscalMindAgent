import { failed } from '../../../shared/checkFailure.js';

/**
 * record_answer: the call quotes the client's own words. `quote` is trimmed.
 * Runs after the checks of the chosen options and of the text.
 */
export function answerQuoteGiven(tool: string, questionKey: string, quote: string): string | null {
  return quote === '' ? failed('answer_quote_given', `${tool} for ${questionKey}: the quote is empty — quote the client's own words from one of the client's messages`) : null;
}
