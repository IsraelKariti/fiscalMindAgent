import type { FollowUpMessageInput } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * send_whatsapp_text and send_whatsapp_template: the message of a run is
 * exactly one WhatsApp message, a free text or an approved template, never
 * both and never neither. `hasText` = the text field holds more than blanks.
 * Runs first, before the rules of the text and of the template.
 */
export function messageExactlyOneKind(raw: FollowUpMessageInput, hasText: boolean, tools: { text: string; template: string }): string | null {
  if (hasText && raw.whatsapp_template != null) {
    return failed('message_exactly_one_kind', `the turn calls both ${tools.text} and ${tools.template} — a run sends exactly one WhatsApp message: call only one of the two`);
  }
  if (!hasText && raw.whatsapp_template == null) {
    return failed('message_exactly_one_kind', `the message of the run is empty — call ${tools.text} with a non-empty text, or ${tools.template} with a template_id`);
  }
  return null;
}
