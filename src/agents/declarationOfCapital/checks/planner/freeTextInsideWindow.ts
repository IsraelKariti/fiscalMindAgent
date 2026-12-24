import type { FollowUpMessageInput } from '../../decisionSchema.js';
import { failed } from '../../../shared/checkFailure.js';

/**
 * send_whatsapp_text: a free text is sent only while the 24h customer-service
 * window of WhatsApp is open. Outside the window only an approved template
 * may be sent. Runs when the message is a free text.
 */
export function freeTextInsideWindow(raw: FollowUpMessageInput, ctx: { windowOpen: boolean }): string | null {
  return ctx.windowOpen ? null : failed('free_text_inside_window', `follow_up chose free-form whatsapp outside the 24h window: ${JSON.stringify(raw)}`);
}
