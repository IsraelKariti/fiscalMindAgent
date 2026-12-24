import { failed } from '../../../shared/checkFailure.js';

/**
 * validate_message, the tool that sends the next message of the
 * questionnaire: a question, or the summary, is still due when the message is
 * scheduled. Runs at the write, after the check of the call passed: when
 * nothing is due any more, no message is scheduled.
 */
export function questionnaireMessageIsDue(called: string, scheduled: boolean): string | null {
  if (scheduled) return null;
  return failed('questionnaire_message_is_due', `${called}: nothing of the questionnaire is due any more`);
}
