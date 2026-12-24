/** The longest reason of the judge that may reach the planner as part of a refusal. */
const MAX_REASON = 300;

/**
 * validate_message_judge, on a judgment the judge failed: the reason is at
 * most 300 characters. The reason goes back to the planner inside the refusal,
 * so it stays one short sentence. A longer reason makes the judgment "not
 * decided".
 */
export function judgmentReasonLength(reason: string): string | null {
  const length = reason.trim().length;
  return length <= MAX_REASON ? null : `the reason of the judge is ${length} characters long — at most ${MAX_REASON}`;
}
