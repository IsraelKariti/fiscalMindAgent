import type { FollowUpMessageInput } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * send_whatsapp_text and send_whatsapp_template: the message of a run is
 * exactly one WhatsApp message, a free text or an approved template, never
 * both and never neither. `hasText` = the text field holds more than blanks.
 * Runs first, before the rules of the text and of the template.
 */
export function messageExactlyOneKind(raw: FollowUpMessageInput, hasText: boolean): string | null {
  if (hasText && raw.whatsapp_template != null) {
    return failed('message_exactly_one_kind', `follow_up filled both whatsapp_text and whatsapp_template — a follow_up carries exactly one WhatsApp message: ${JSON.stringify(raw)}`);
  }
  if (!hasText && raw.whatsapp_template == null) {
    return failed('message_exactly_one_kind', `follow_up needs exactly one WhatsApp message but filled neither whatsapp_text nor whatsapp_template: ${JSON.stringify(raw)}`);
  }
  return null;
}
