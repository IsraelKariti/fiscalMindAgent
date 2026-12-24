/**
 * validate_message_judge, on a judgment the judge failed: the reason and the
 * quote do not contain the section code of the judge's own input (the code in
 * the border lines). The two texts go back to the planner inside the refusal;
 * a text that carries a section code could look like a border there. Such a
 * judgment is "not decided".
 */
export function judgmentReasonNoSectionCode(reason: string, evidence: string, token: string | undefined): string | null {
  if (!token) return null;
  return reason.includes(token) || evidence.includes(token) ? 'the reason or the quote of the judge contains the internal section code of its input' : null;
}
