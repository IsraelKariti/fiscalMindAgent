/**
 * Which code check wrote a refusal (openspec `code-gates`, "A failed code
 * check of the planner stage is known by its id").
 *
 * A check of the planner stage answers with a text (or a short code), and the
 * code that runs the checks passes that text on as the refusal of the call:
 * nothing carries the id of the check. So every planner check file returns its
 * failure through `failed`, which notes "this text was written by check `id`",
 * and the code that records the step of the refused call asks
 * `checkOfRefusal` for the id (toolStepDetails.ts, `refusedBy`).
 *
 * The notes live in the memory of the process. A refusal is recorded in the
 * same process a moment after its check ran, so the notes only have to hold
 * the refusals of the turns in flight; the oldest are dropped at the bound.
 * A text that is not noted any more resolves to no check, and its step is
 * written without the id.
 */

/** How many refusal texts are remembered. */
export const CHECK_FAILURE_NOTES = 2000;

/** The length a refusal is cut to before it is recorded (decisionJudge.ts, `messageOf`). */
export const REFUSAL_TEXT_LIMIT = 500;

const notes = new Map<string, string>();

/**
 * The failure of the check `id`: returns `text` as it is, and notes which
 * check wrote it. `null` (the check passed) is returned as it is.
 */
export function failed<T extends string | null>(id: string, text: T): T {
  if (text === null || text === '') return text;
  // A text written again moves to the end: the oldest note is the first key.
  notes.delete(text);
  notes.set(text, id);
  if (notes.size > CHECK_FAILURE_NOTES) notes.delete(notes.keys().next().value as string);
  return text;
}

/**
 * The id of the check that wrote this refusal, or null when no check of the
 * list did (the message judge, a text from before the notes). A refusal that
 * was cut to its length limit resolves to the check whose text starts with it.
 */
export function checkOfRefusal(refusal: string): string | null {
  const exact = notes.get(refusal);
  if (exact !== undefined) return exact;
  if (refusal.length < REFUSAL_TEXT_LIMIT) return null;
  let found: string | null = null;
  // The newest note wins: it is the check of the turn in flight.
  for (const [text, id] of notes) if (text.startsWith(refusal)) found = id;
  return found;
}

/** Tests only: forget every note. */
export function forgetCheckFailures(): void {
  notes.clear();
}
