import { failed } from '../../../shared/checkFailure.js';

/**
 * send_whatsapp_text: a free text is sent only while the 24h customer-service
 * window of WhatsApp is open. Outside the window only an approved template
 * may be sent. Runs when the message is a free text.
 */
export function freeTextInsideWindow(ctx: { windowOpen: boolean }, tools: { text: string; template: string }): string | null {
  return ctx.windowOpen ? null : failed('free_text_inside_window', `${tools.text} was called outside the 24h window, so a free text cannot be sent now — call ${tools.template} with an approved template instead`);
}
