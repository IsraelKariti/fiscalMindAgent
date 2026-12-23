/**
 * validate_injection_scan, on a "clean" verdict: a clean verdict carries no
 * quote. A quote beside it is dropped and the verdict stays clean.
 * `evidence` is the model's quote, trimmed ('' = none).
 */
export function cleanWithoutEvidence(evidence: string): string | null {
  return evidence === '' ? null : 'clean verdict carries evidence';
}
