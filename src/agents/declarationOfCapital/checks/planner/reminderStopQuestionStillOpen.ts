import { failed } from '../../../shared/checkFailure.js';

/**
 * validate_message, `stop_weekly_reminders`: the question to the office the
 * stop leans on is still open when the stop is written. Runs at the write:
 * when the office closed the question between the check and the write,
 * nothing is stopped.
 */
export function reminderStopQuestionStillOpen(stopped: boolean): string | null {
  if (stopped) return null;
  return failed('reminder_stop_question_still_open', 'stop_weekly_reminders: the question to the office was closed in the meantime — the weekly reminders go on');
}
