/**
 * validate_injection_scan, on a "suspected" verdict: the model must quote the
 * text it suspects. Without a quote the verdict stays a hit, with no evidence.
 * `evidence` is the model's quote, trimmed ('' = none).
 */
export function hitHasEvidence(evidence: string): string | null {
  return evidence === '' ? 'hit without evidence' : null;
}
