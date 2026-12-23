const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * validate_injection_scan, on a "suspected" verdict with a quote: the quote is
 * found word for word in the text the screen reviewed (white space aside).
 * A quote that is not there is dropped; the verdict stays a hit. Runs only
 * when code could read the reviewed text.
 */
export function evidenceVerbatim(text: string, evidence: string): string | null {
  return norm(text).includes(norm(evidence)) ? null : 'evidence not found verbatim in the text under review';
}
