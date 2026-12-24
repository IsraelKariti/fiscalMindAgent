import { normalizeSendAt } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * send_whatsapp_text, send_whatsapp_template: the send time is a wall-clock
 * time "YYYY-MM-DD HH:MM" or the word "asap". `sendAt` is the value as the
 * call gave it; a missing value is named as an empty one. Runs after the rules
 * of the message itself, and only for an agent type whose planner picks the
 * send time: for a type with fixed reminders code picks it and nothing is
 * checked.
 */
export function endingSendAtValid(sendAt: unknown): string | null {
  if (!normalizeSendAt(typeof sendAt === 'string' ? sendAt : null)) {
    return failed('ending_send_at_valid', `send_at "${String(sendAt ?? '')}" is not valid — give "YYYY-MM-DD HH:MM" in the accountant's timezone, or "asap" for a client who is waiting now`);
  }
  return null;
}
