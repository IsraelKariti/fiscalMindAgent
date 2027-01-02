import * as messages from '../../db/queries/messages.js';
import * as waSenders from '../../db/queries/waSenders.js';
import { recordAudit } from '../../audit/audit.js';
import { publishClientUpdated } from '../../events/clientEvents.js';
import { sendWhatsAppTextAndRecord } from '../../twilio/sendAndRecord.js';
import { profileFor } from '../shared/collectorProfile.js';
import { runInjectionScreen } from '../shared/injectionScreen.js';
import { holdClientForOutage, isProviderHeld } from '../../orchestration/outageHold.js';
import { sanitizeInline, sanitizeUntrusted } from '../shared/promptSafety.js';
import { logger } from '../../util/logger.js';
import type { AgentContext, InboundEvent } from '../types.js';
import type { ClientRow, MessageRow, InjectionBlock } from '../../db/types.js';

/**
 * The three injection layers on every inbound client message (regex → the
 * dedicated LLM screen → the code check of its proof), BEFORE the planner
 * runs. A hit withholds the message: its text never reaches the planner (the
 * transcript shows a "[message withheld]" marker instead), the client gets a
 * fixed reply over WhatsApp with no model consulted, and the cycle is audited
 * as suppressed. The re-plan still runs afterwards so the scheduled follow-up
 * chain is not broken by an attacker's message.
 *
 * Fails CLOSED: a screen failure blocks like a hit — the accountant sees the
 * audit row and the client is asked to resend. One exception (openspec
 * `llm-provider-outage`): when the screen's provider is under an outage hold
 * no model ran, so there is no verdict — the message is held as unscreened
 * (holdMessage): it reaches no model, the client gets no reply, and the
 * recovery screens it again (screenMessageRow).
 *
 * One named function per step: inboundMessageToScreen (which messages are
 * screened), screenMessageRow (one row through the layers, also the
 * recovery's entry), runInjectionScreen (shared, the three layers),
 * holdMessage (provider held), withholdMessage,
 * sendBlockedReply.
 */

/** Sent verbatim, no model consulted, when a message is withheld. */
export const BLOCKED_REPLY_HE =
  'קיבלנו את הודעתך, אך היא מכילה תוכן שהמערכת אינה יכולה לעבד. נשמח אם תשלח/י שוב את המידע או המסמכים בנוסח פשוט, ונמשיך משם.';

export async function screenInboundMessage(ctx: AgentContext, evt: InboundEvent): Promise<{ blocked: boolean; held: boolean }> {
  const target = await inboundMessageToScreen(evt);
  if (!target) return { blocked: false, held: false };
  return screenMessageRow(ctx, target);
}

/**
 * One inbound row through the three layers. Three outcomes: clean (a row
 * that waited for its screen is released), a hit (withheld + fixed reply), or
 * held — the screen's provider is down, the row waits (openspec
 * `llm-provider-outage`). The recovery calls this for every waiting row.
 */
export async function screenMessageRow(ctx: AgentContext, target: { row: MessageRow; text: string }): Promise<{ blocked: boolean; held: boolean }> {
  const { row, text } = target;
  const client = ctx.client;
  let block: InjectionBlock | null;
  try {
    block = await runInjectionScreen(
      { text: [text] },
      {
        userId: client.user_id,
        agentInstanceId: client.agent_instance_id,
        clientId: client.id,
        source: 'inbound_message',
        targetId: row.id,
        // A type whose clients fill no form names what its screen reads (openspec `capital-declaration-formless`).
        typedContentHe: profileFor(ctx.instance?.agent_type)?.screenTypedContentHe,
      },
      { failureMessage: 'inbound message injection screen failed — withholding the message (fail closed)', logContext: { messageId: row.id } },
    );
  } catch (err) {
    if (!isProviderHeld(err)) throw err;
    await holdMessage(client, row, err);
    return { blocked: false, held: true };
  }
  if (row.screen_pending) await messages.setScreenPending(row.id, false);
  if (!block) return { blocked: false, held: false };
  await withholdMessage(client, row, block);
  await sendBlockedReply(client, row);
  publishClientUpdated(client.id);
  return { blocked: true, held: false };
}

/** The text a waiting row is screened with — the same as a fresh one. */
export function messageScreenText(row: MessageRow): string {
  return `${row.channel === 'email' ? `${sanitizeInline(row.subject, 300)}\n` : ''}${sanitizeUntrusted(row.body, 10_000)}`.trim();
}

/**
 * The screen could not run (provider held): the row is marked waiting for
 * the safety check — not withheld, no injection audit row, no fixed reply —
 * and the client is marked held so the turn waits and the recovery returns.
 */
async function holdMessage(client: ClientRow, row: MessageRow, err: Parameters<typeof holdClientForOutage>[1]): Promise<void> {
  await messages.setScreenPending(row.id, true);
  await holdClientForOutage(client, err, { what: 'message', targetType: 'email', targetId: row.id });
}

/**
 * Which messages are screened: only a new inbound message that is not already
 * withheld and has some text. The text is the sanitized body (and the subject,
 * for an email).
 */
async function inboundMessageToScreen(evt: InboundEvent): Promise<{ row: MessageRow; text: string } | null> {
  if (!evt.isNewMessage || !evt.messageRowId) return null;
  const row = await messages.getById(evt.messageRowId);
  if (!row || row.direction !== 'inbound' || row.blocked) return null;
  const text = messageScreenText(row);
  if (text === '') return null;
  return { row, text };
}

/**
 * The message is withheld: marked blocked on its row, and one audit row (the
 * sibling agent's name for it) says every state change of this cycle is
 * suppressed. The row targets the email so the trail links it to the withheld
 * message.
 */
async function withholdMessage(client: ClientRow, row: MessageRow, block: InjectionBlock): Promise<void> {
  await messages.markBlocked(row.id, block);
  recordAudit({
    actorType: 'agent',
    action: 'injection.cycle_suppressed',
    agentInstanceId: client.agent_instance_id,
    clientId: client.id,
    targetType: 'email',
    targetId: row.id,
    severity: 'critical',
    suspectedInjection: true,
    detail: { clientName: client.name, source: 'inbound_message_screen', messageId: row.id, channel: row.channel, ...block },
  });
}

/**
 * The fixed reply, no model consulted. Only over WhatsApp (an inbound message
 * just opened the 24h window); email clients hear from the planned follow-up.
 * Best-effort: a send failure is logged, the message stays withheld.
 */
async function sendBlockedReply(client: ClientRow, row: MessageRow): Promise<void> {
  if (row.channel !== 'whatsapp' || !client.wa_phone || !client.agent_instance_id) return;
  try {
    const sender = await waSenders.getByInstanceId(client.agent_instance_id);
    if (!sender) return;
    await sendWhatsAppTextAndRecord(client.id, {
      from: sender.phone_number,
      to: client.wa_phone,
      body: BLOCKED_REPLY_HE,
      reasoning: 'injection screen: fixed reply, no model consulted',
      agentInstanceId: client.agent_instance_id,
    });
  } catch (err) {
    logger.error('blocked-message fixed reply failed', err, { clientId: client.id });
  }
}
