import { failed } from '../../../shared/checkFailure.js';

/**
 * create_future_reminder: the reminder leaves no later than the client's
 * collection due date. `leavesOn` is the day the reminder leaves
 * ("YYYY-MM-DD"): a date without an hour moves into working hours, so it can
 * be a later day than the one `raw` names, and the refusal then names it.
 * `dueDate` is null for a client without a due date: nothing is checked. The
 * last rule of the tool.
 */
export function reminderWhenUpToDueDate(raw: string, leavesOn: string, dueDate: string | null): string | null {
  if (dueDate !== null && leavesOn > dueDate) {
    const moved = leavesOn === raw.slice(0, 10) ? '' : ` (the next working day after it is ${leavesOn})`;
    return failed('reminder_when_up_to_due_date', `create_future_reminder: when "${raw}"${moved} is later than the collection due date ${dueDate} — give a date up to ${dueDate}, or drop the call: the weekly reminder goes on`);
  }
  return null;
}
