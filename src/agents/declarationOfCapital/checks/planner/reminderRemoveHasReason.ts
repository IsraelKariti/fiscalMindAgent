/**
 * remove_future_reminder: the call says why the reminder is no longer
 * relevant. `reason` is trimmed. Runs after the check that a reminder waits.
 */
export function reminderRemoveHasReason(reason: string): string | null {
  return reason === '' ? 'remove_future_reminder: the reason is empty — say in one short sentence why the reminder is no longer relevant' : null;
}
