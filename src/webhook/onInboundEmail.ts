import * as agentInstances from '../db/queries/agentInstances.js';
import * as agentMailboxes from '../db/queries/agentMailboxes.js';
import * as clients from '../db/queries/clients.js';
import * as messages from '../db/queries/messages.js';
import { withClientLock } from '../db/withClientLock.js';
import { env } from '../config/env.js';
import { resend } from '../resend/client.js';
import { parseEmailAddress, stripQuotedReply } from '../util/email.js';
import { publishClientUpdated, publishInstanceClientsUpdated } from '../events/clientEvents.js';
import { removeFutureMessage } from '../orchestration/removeFutureMessage.js';
import { loadAgentContext } from '../agents/resolve.js';
import { isKillSwitchOn } from '../agents/killSwitch.js';
import { detectInjectionHeuristics } from '../agents/shared/promptSafety.js';
import { ingestAttachments } from './ingestAttachments.js';
import { withInboundInFlight } from '../orchestration/inboundTurn.js';
import type { ClientRow } from '../db/types.js';
import { logger } from '../util/logger.js';

/** `data` of a Resend `email.received` webhook event (metadata only — the body is fetched by id). */
export interface ResendInboundData {
  /** Resend's id for the received email; some payload versions call it `email_id`, others `id`. */
  email_id?: string;
  id?: string;
  from: string;
  to: string[];
  subject: string;
  message_id?: string;
  created_at: string;
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export async function onInboundEmail(data: ResendInboundData): Promise<void> {
  if (await isKillSwitchOn()) {
    logger.warn('platform kill switch on, ignoring inbound email', { from: data.from });
    return;
  }
  const resendId = data.email_id ?? data.id;
  if (!resendId) {
    logger.warn('inbound event missing email id, ignoring');
    return;
  }

  // The inbound MX is a domain catch-all: anyone can mail any local part, so
  // only recipients matching an allocated agent mailbox are processed.
  const domainSuffix = `@${env.AGENT_EMAIL_DOMAIN.toLowerCase()}`;
  const recipient = data.to.map((t) => parseEmailAddress(t)).find((t) => t.endsWith(domainSuffix));
  const mailbox = recipient ? await agentMailboxes.getByEmailAddress(recipient) : null;
  if (!mailbox) {
    logger.warn('inbound email for unallocated address, ignoring', { to: data.to });
    return;
  }

  const fromAddress = parseEmailAddress(data.from);
  // Our own mail looping back: the sender may be any of this user's agent
  // addresses (account mailbox or a derived per-instance one).
  const fromMailbox = await agentMailboxes.getByEmailAddress(fromAddress);
  if (fromMailbox && fromMailbox.user_id === mailbox.user_id) return;

  let client;
  if (mailbox.agent_instance_id) {
    // Per-instance address: the To-address alone identifies the agent
    // instance (exact match — local parts may contain hyphens, never parse).
    const instance = await agentInstances.getById(mailbox.agent_instance_id);
    if (!instance || !instance.enabled) {
      logger.warn('inbound email for disabled agent instance, ignoring', {
        to: mailbox.email_address,
        instanceId: mailbox.agent_instance_id,
      });
      return;
    }
    client = await clients.getByEmailAddressForInstance(instance.id, fromAddress);
  } else {
    // Legacy account address: replies to threads started from the bare
    // mailbox keep routing by owner, as before per-instance addresses existed.
    // Only this mailbox owner's clients — the same address may be another user's client.
    client = await clients.getByEmailAddressForUser(mailbox.user_id, fromAddress);
  }
  if (!client) {
    logger.warn('inbound email from unknown address, ignoring', { fromAddress, mailbox: mailbox.email_address });
    return;
  }

  // Everything below counts as in-flight work of the client's turn: the
  // planner runs once per turn, only after all of it is done (openspec `inbound-turn`).
  const known = client;
  await withInboundInFlight(known.id, () => handleClientEmail(data, resendId, known, fromAddress));
}

async function handleClientEmail(data: ResendInboundData, resendId: string, client: ClientRow, fromAddress: string): Promise<void> {
  // The webhook event carries metadata only; the body lives behind the receiving API.
  const { data: full, error } = await resend.emails.receiving.get(resendId);
  if (error || !full) {
    throw new Error(`failed to fetch received email ${resendId}: ${error?.name ?? 'unknown'} ${error?.message ?? ''}`);
  }
  // Keep only what the client typed — the quoted copy of the thread below the
  // attribution line would otherwise re-embed every earlier email in each reply.
  const body = stripQuotedReply(full.text ?? (full.html ? stripHtml(full.html) : ''));

  // Injection tripwires (telemetry only — the structural defenses live in the
  // prompt builders): flag inbound content that looks like it addresses the LLM.
  const tripwires = detectInjectionHeuristics(`${data.subject}\n${body}`);
  if (tripwires.length > 0) {
    logger.warn('inbound email contains instruction-like text (possible prompt injection)', {
      clientId: client.id,
      fromAddress,
      tripwires,
    });
  }

  const providerMessageId = data.message_id ?? full.message_id ?? `<resend-${resendId}@inbound>`;
  const inserted = await messages.insertInboundIfNew(client.id, {
    channel: 'email',
    providerMessageId: providerMessageId,
    resendId,
    subject: data.subject,
    body,
    sentAt: new Date(data.created_at),
  });
  const messageRow = inserted ?? (await messages.getByProviderMessageIdForClient(client.id, providerMessageId));
  // The sidebar orders clients by the last message (openspec `client-list-order`).
  if (inserted && client.agent_instance_id) publishInstanceClientsUpdated(client.agent_instance_id);

  const agent = await loadAgentContext(client);
  if (inserted && agent.definition.conversationModel === 'scheduled_follow_up') {
    // A new reply always leads to a fresh draft, so cancel the now-outdated pending send
    // right away — before the slow attachment ingestion below — and signal the UI: the
    // timeline must never show the reply alongside the scheduled message it obsoletes, and
    // should show its "processing" placeholder while the agent analyzes the inputs.
    await withClientLock(client.id, () => removeFutureMessage(client.id, 'client_message'));
    // The planner runs later, once for the whole turn — show "processing" from now (openspec `turn-activity-states`).
    if (!client.paused && client.goal_status === 'pending') await clients.markProcessingStarted(client.id);
    publishClientUpdated(client.id);
  }

  // Store attachments before deciding the next step so the LLM sees the files.
  // Runs on duplicate deliveries too (inserted === null): ingestion is
  // idempotent and this backfills attachments a failed earlier run missed.
  const newFiles = await ingestAttachments(
    { clientId: client.id, agentInstanceId: client.agent_instance_id, clientName: client.name, messageId: messageRow?.id ?? null },
    resendId,
    full.attachments ?? [],
  );

  if (inserted || newFiles > 0) {
    await agent.definition.onInboundMessage(agent, {
      channel: 'email',
      messageRowId: messageRow?.id ?? null,
      isNewMessage: inserted !== null,
      newFileCount: newFiles,
      mediaCount: 0,
      buttonPayload: null,
      formReply: null,
    });
  }
}
