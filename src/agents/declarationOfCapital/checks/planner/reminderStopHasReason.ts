import { failed } from '../../../shared/checkFailure.js';

/**
 * stop_weekly_reminders: the call says what the agent is waiting for.
 * `reason` is trimmed. Runs after the check that a question to the office is
 * open.
 */
export function reminderStopHasReason(reason: string): string | null {
  return reason === '' ? failed('reminder_stop_has_reason', 'stop_weekly_reminders: the reason is empty — say in one short sentence what you are waiting for') : null;
}
