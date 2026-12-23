/**
 * validate_form_resolutions: a "not required" verdict comes with an evidence
 * row (the question and the client's answer it rests on). `proof` is that row,
 * or undefined when the answer has none for the type.
 */
export function formNotRequiredHasEvidence(typeKey: string, proof: unknown): string | null {
  return proof ? null : `${typeKey}: not_required without an evidence row`;
}
