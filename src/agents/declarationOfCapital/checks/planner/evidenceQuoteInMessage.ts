import { quoteAppearsIn } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * Every tool that rests on the client's words: the quote of the evidence is
 * written in the cited message, word for word (differences of whitespace are
 * ignored). `text` = the text of the cited message.
 */
export function evidenceQuoteInMessage(what: string, evidence: { message_id: string; quote: string }, text: string): string | null {
  return quoteAppearsIn(evidence.quote, text) ? null : failed('evidence_quote_in_message', `${what}: evidence quote is not contained verbatim in message ${evidence.message_id}`);
}
