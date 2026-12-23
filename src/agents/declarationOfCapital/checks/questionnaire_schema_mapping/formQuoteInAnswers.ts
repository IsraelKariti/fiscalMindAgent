import { quoteAppearsIn } from '../../formIntakeRules.js';

/**
 * validate_form_resolutions: the quote of a "not required" verdict is found
 * word for word in the answers the client gave on the form. `allAnswersText`
 * is every non-empty answer, one per line.
 */
export function formQuoteInAnswers(typeKey: string, quote: string, allAnswersText: string): string | null {
  return quoteAppearsIn(quote, allAnswersText) ? null : `${typeKey}: quote not found verbatim in the form answers`;
}
