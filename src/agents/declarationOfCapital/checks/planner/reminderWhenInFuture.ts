import { failed } from '../../../shared/checkFailure.js';

/**
 * create_future_reminder: the time is after the moment of the call. `at` is
 * the time `raw` names in the accountant's timezone; a date without an hour
 * (`dateOnly`) takes the clock time of the call, so the day of the call itself
 * is not in the future and the refusal adds the hint about the hour.
 */
export function reminderWhenInFuture(raw: string, dateOnly: boolean, at: Date, now: Date): string | null {
  if (at <= now) {
    return failed('reminder_when_in_future', `create_future_reminder: when "${raw}" is not in the future — give a later time${dateOnly ? ' (for later today, add the hour the client named)' : ''}`);
  }
  return null;
}
