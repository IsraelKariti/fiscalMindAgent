import { failed } from '../../../shared/checkFailure.js';

/**
 * stop_weekly_reminders: the weekly reminders stop only while a question to
 * the office is open. `questionOpen` says that one is open, a question asked
 * in this run included. The first rule of the tool.
 */
export function reminderStopQuestionOpen(questionOpen: boolean): string | null {
  if (!questionOpen) {
    return failed('reminder_stop_question_open', 'stop_weekly_reminders: no question to the office is open and none was asked in this run — the weekly reminders go on');
  }
  return null;
}
