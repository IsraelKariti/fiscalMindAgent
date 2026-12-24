const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * validate_message_judge, on a judgment the judge failed with a quote: the
 * quote is found word for word (white space aside) in the message or in the
 * input the judge read. A quote that is in neither makes the judgment "not
 * decided": a judge that cannot point at the wrong sentence refuses nothing.
 */
export function judgmentEvidenceVerbatim(evidence: string, texts: readonly string[]): string | null {
  const quote = norm(evidence);
  return texts.some((text) => norm(text).includes(quote)) ? null : 'the quote of the judge is found neither in the message nor in the input';
}
