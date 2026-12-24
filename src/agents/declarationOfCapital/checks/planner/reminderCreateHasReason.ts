import { failed } from '../../../shared/checkFailure.js';

/**
 * create_future_reminder: the call says why the client is reminded at that
 * time. `reason` is trimmed. The reason is never sent to the client. Runs
 * after the check of `when`.
 */
export function reminderCreateHasReason(reason: string): string | null {
  return reason === '' ? failed('reminder_create_has_reason', 'create_future_reminder: the reason is empty — say in one short sentence why the client is reminded at that time') : null;
}
