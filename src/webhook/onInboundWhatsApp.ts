import * as agentInstances from '../db/queries/agentInstances.js';
import * as clients from '../db/queries/clients.js';
import * as messages from '../db/queries/messages.js';
import * as waSenders from '../db/queries/waSenders.js';
import { withClientLock } from '../db/withClientLock.js';
import { publishClientUpdated, publishInstanceClientsUpdated } from '../events/clientEvents.js';
import { removeFutureMessage } from '../orchestration/removeFutureMessage.js';
import { loadAgentContext } from '../agents/resolve.js';
import { isKillSwitchOn } from '../agents/killSwitch.js';
import { recordAudit } from '../audit/audit.js';
import { detectInjectionHeuristics } from '../agents/shared/promptSafety.js';
import { formReplyOf, readableBodyOf, tappedIdOf } from './interactiveReply.js';
import { ingestWaMedia, type WaMediaItem } from './ingestWaMedia.js';
import { withInboundInFlight } from '../orchestration/inboundTurn.js';
import type { ClientRow } from '../db/types.js';
import { logger } from '../util/logger.js';

/** The fields of a Twilio inbound-message webhook POST this handler uses. */
export interface TwilioInboundParams {
  MessageSid: string;
  /** e.g. "whatsapp:+972501234567" — the client. */
  From: string;
  /** e.g. "whatsapp:+14155238886" — the accountant's sender number. */
  To: string;
  Body?: string;
  NumMedia?: string;
  /** Quick-reply button tap: the button's id (its text arrives as Body). */
  ButtonPayload?: string;
  [key: string]: string | undefined;
}

/**
 * Standalone messages that mean "stop messaging me here". Deterministic and
 * conservative on purpose (exact match after trimming, not substring): a false
 * positive silently kills the channel, while a miss just leaves it to the
 * accountant to toggle off.
 */
const OPT_OUT_KEYWORDS = new Set([
  'stop',
  'unsubscribe',
  'הסר',
  'הסירו אותי',
  'תפסיקו',
  'תפסיקו לשלוח',
  'לא מעוניין',
  'לא מעוניינת',
  'להסרה',
]);

function isOptOut(body: string): boolean {
  return OPT_OUT_KEYWORDS.has(body.trim().toLowerCase().replace(/[.!]+$/, ''));
}

function stripWhatsAppPrefix(value: string): string {
  return value.replace(/^whatsapp:/i, '');
}

export async function onInboundWhatsApp(params: TwilioInboundParams): Promise<void> {
  if (await isKillSwitchOn()) {
    logger.warn('platform kill switch on, ignoring inbound whatsapp', { messageSid: params.MessageSid });
    return;
  }
  const senderNumber = stripWhatsAppPrefix(params.To);
  const clientNumber = stripWhatsAppPrefix(params.From);

  // Route by which of our numbers received the message — each number is
  // dedicated to exactly one agent instance, so the To-number alone decides
  // both the accountant and the agent.
  const sender = await waSenders.getByPhoneNumber(senderNumber);
  if (!sender) {
    logger.warn('inbound whatsapp for unassigned number, ignoring', { to: senderNumber });
    return;
  }
  const instance = await agentInstances.getById(sender.agent_instance_id);
  if (!instance || !instance.enabled) {
    logger.warn('inbound whatsapp for disabled agent instance, ignoring', {
      to: senderNumber,
      instanceId: sender.agent_instance_id,
    });
    return;
  }

  const client = await clients.getByWaPhoneForInstance(instance.id, clientNumber);
  if (!client) {
    // Clients are pre-created (import scan / kickoff webhook), so an unknown
    // sender is ignored: no client row, no LLM call.
    logger.warn('inbound whatsapp from unknown number, ignoring', { from: clientNumber, to: senderNumber });
    return;
  }

  // Everything below counts as in-flight work of the client's turn: the
  // planner runs once per turn, only after all of it is done (openspec
  // `inbound-turn`). WhatsApp delivers the text and each file of one turn as
  // separate webhooks, so several of these run side by side.
  await withInboundInFlight(client.id, () => handleClientMessage(params, client, clientNumber));
}

/**
 * One inbound WhatsApp webhook of a client's turn. One named function per
 * step: logInjectionTripwires, storeInboundMessage, disableWhatsAppOnOptOut,
 * cancelPendingSendAndShowProcessing, ingestMessageMedia, then the agent's own
 * inbound hook (declarationOfCapitalAgent.onInboundMessage).
 */
async function handleClientMessage(params: TwilioInboundParams, client: ClientRow, clientNumber: string): Promise<void> {
  const body = readableBodyOf(params);
  logInjectionTripwires(client, clientNumber, body);
  const { inserted, messageRow } = await storeInboundMessage(client, params, body);
  if (inserted && isOptOut(body)) await disableWhatsAppOnOptOut(client);
  const agent = await loadAgentContext(client);
  if (inserted && agent.definition.conversationModel === 'scheduled_follow_up') await cancelPendingSendAndShowProcessing(client);
  const newFiles = await ingestMessageMedia(params, client, body, messageRow?.id ?? null);
  if (inserted || newFiles > 0) {
    await agent.definition.onInboundMessage(agent, {
      channel: 'whatsapp',
      messageRowId: messageRow?.id ?? null,
      isNewMessage: inserted !== null,
      newFileCount: newFiles,
      mediaCount: Number(params.NumMedia ?? '0') || 0,
      buttonPayload: tappedIdOf(params),
      formReply: formReplyOf(params),
    });
  }
}

/**
 * Injection tripwires (telemetry only — the structural defenses live in the
 * prompt builders and the injection screen): flag inbound content that looks
 * like it addresses the LLM.
 */
function logInjectionTripwires(client: ClientRow, clientNumber: string, body: string): void {
  const tripwires = detectInjectionHeuristics(body);
  if (tripwires.length > 0) {
    logger.warn('inbound whatsapp contains instruction-like text (possible prompt injection)', {
      clientId: client.id,
      from: clientNumber,
      tripwires,
    });
  }
}

/** Stores the message once per Twilio MessageSid. `inserted` is null on a duplicate delivery; `messageRow` is the stored row either way. */
async function storeInboundMessage(
  client: ClientRow,
  params: TwilioInboundParams,
  body: string,
): Promise<{ inserted: Awaited<ReturnType<typeof messages.insertInboundIfNew>>; messageRow: Awaited<ReturnType<typeof messages.getByProviderMessageIdForClient>> }> {
  const inserted = await messages.insertInboundIfNew(client.id, {
    channel: 'whatsapp',
    providerMessageId: params.MessageSid,
    subject: '',
    body,
    sentAt: new Date(),
  });
  const messageRow = inserted ?? (await messages.getByProviderMessageIdForClient(client.id, params.MessageSid));
  // The sidebar orders clients by the last message (openspec `client-list-order`).
  if (inserted && client.agent_instance_id) publishInstanceClientsUpdated(client.agent_instance_id);
  return { inserted, messageRow };
}

/**
 * Client-side opt-out: flip the channel off before the agent re-plans, so
 * the next decision already sees WhatsApp as unavailable.
 */
async function disableWhatsAppOnOptOut(client: ClientRow): Promise<void> {
  await clients.disableWhatsApp(client.id);
  logger.info('whatsapp opt-out detected, channel disabled', { clientId: client.id });
}

/**
 * A new reply always leads to a fresh draft, so the now-outdated pending send
 * is cancelled right away — before the slow media ingestion — and the UI is
 * signalled (same contract as inbound email). The planner runs later, once
 * for the whole turn — "processing" shows from now (openspec
 * `turn-activity-states`): the inputs are being analyzed, nothing is drafted yet.
 */
async function cancelPendingSendAndShowProcessing(client: ClientRow): Promise<void> {
  await withClientLock(client.id, () => removeFutureMessage(client.id, 'client_message'));
  if (!client.paused && client.goal_status === 'pending') await clients.markProcessingStarted(client.id);
  publishClientUpdated(client.id);
}

/**
 * Stores the message's media before the agent decides the next step, so the
 * LLM sees the files. Runs on duplicate deliveries too: ingestion is
 * idempotent and backfills items a failed earlier run missed. Returns how many
 * new files were stored.
 */
async function ingestMessageMedia(params: TwilioInboundParams, client: ClientRow, body: string, messageId: string | null): Promise<number> {
  const numMedia = Number(params.NumMedia ?? '0') || 0;
  const media: WaMediaItem[] = [];
  for (let i = 0; i < numMedia; i++) {
    const url = params[`MediaUrl${i}`];
    if (url) media.push({ url, contentType: params[`MediaContentType${i}`] ?? '' });
  }
  if (media.length === 0) return 0;
  return ingestWaMedia(
    { clientId: client.id, agentInstanceId: client.agent_instance_id, clientName: client.name, messageId: messageId },
    params.MessageSid,
    media,
    body,
  );
}
