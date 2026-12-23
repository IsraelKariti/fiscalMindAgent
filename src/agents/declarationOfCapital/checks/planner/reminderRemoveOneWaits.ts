/**
 * remove_future_reminder: a future reminder waits for the client. `waits`
 * says that one does at the moment of the call (a reminder removed earlier in
 * the same run no longer waits). The first rule of the tool.
 */
export function reminderRemoveOneWaits(waits: boolean): string | null {
  return waits ? null : 'remove_future_reminder: no future reminder waits (the input has no FUTURE REMINDER section) — nothing to remove';
}
