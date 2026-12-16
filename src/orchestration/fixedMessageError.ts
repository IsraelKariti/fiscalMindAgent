/**
 * A fixed message (openspec `weekly-reminder`: the intro or the weekly
 * reminder) could not be scheduled. `reasonHe` is stored on the client and
 * shown in the workspace next to the retry; the retry runs code again, never
 * the planner.
 */
export class FixedMessageError extends Error {
  constructor(
    public readonly reasonHe: string,
    options?: { cause?: unknown },
  ) {
    super(`fixed message not scheduled: ${reasonHe}`, options);
    this.name = 'FixedMessageError';
  }
}
