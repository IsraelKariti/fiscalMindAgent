import { isWallClockDateTime } from '../../../../util/time.js';
import { failed } from '../../../shared/checkFailure.js';

/** Whether the value names a real day and hour (2027-02-30 and 25:00 do not). */
function isRealTime(value: string): boolean {
  const iso = `${value.slice(0, 10)}T${value.length > 10 ? value.slice(11, 16) : '00:00'}`;
  const ms = Date.parse(`${iso}:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 16) === iso;
}

/**
 * create_future_reminder: `when` is a real day ("YYYY-MM-DD") or a real day
 * and hour ("YYYY-MM-DD HH:MM"). `raw` is the value trimmed, with a space
 * where the model wrote "T"; `dateOnly` says that it has the form of a date
 * without an hour. The first rule of the tool.
 */
export function reminderWhenValid(raw: string, dateOnly: boolean): string | null {
  if ((!dateOnly && !isWallClockDateTime(raw)) || !isRealTime(raw)) {
    return failed('reminder_when_valid', `create_future_reminder: when "${raw}" is not valid — give "YYYY-MM-DD", or "YYYY-MM-DD HH:MM" when the client named an hour`);
  }
  return null;
}
