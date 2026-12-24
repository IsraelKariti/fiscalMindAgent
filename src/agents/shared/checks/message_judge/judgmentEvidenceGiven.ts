/**
 * validate_message_judge, on a judgment the judge failed: the judge gave a
 * reason and a quote. A failed judgment without both is "not decided" and
 * refuses nothing.
 */
export function judgmentEvidenceGiven(reason: string, evidence: string): string | null {
  if (reason.trim() === '') return 'the judge failed the judgment without a reason';
  if (evidence.trim() === '') return 'the judge failed the judgment without a quote';
  return null;
}
