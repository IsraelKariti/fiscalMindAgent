import { Worker, type Job } from 'bullmq';
import { bullOpts } from './connection.js';
import { SEND_MESSAGE_QUEUE_NAME } from './sendMessageQueue.js';
import { sendQuestion } from './sendQuestion.js';
import { withClientLock } from '../db/withClientLock.js';
import * as clients from '../db/queries/clients.js';
import * as messages from '../db/queries/messages.js';
import * as scheduledJobs from '../db/queries/scheduledJobs.js';
import * as agentInstances from '../db/queries/agentInstances.js';
import * as users from '../db/queries/users.js';
import * as waSenders from '../db/queries/waSenders.js';
import * as waQuestionForms from '../db/queries/waQuestionForms.js';
import { formatFrom, resolveSenderMailbox } from '../agents/instanceEmail.js';
import { sendEmail } from '../resend/send.js';
import { sendWhatsAppTemplate, sendWhatsAppText } from '../twilio/send.js';
import { publishClientUpdated, publishInstanceClientsUpdated } from '../events/clientEvents.js';
import { removeFutureMessage } from '../orchestration/removeFutureMessage.js';
import { setFutureMessage } from '../orchestration/setFutureMessage.js';
import { queuedReplanUntil, requestReplanAfterSend } from '../orchestration/requestReplan.js';
import { planAfterDelivery } from '../orchestration/planAfterDelivery.js';
import { profileOfClient } from '../agents/shared/clientWork.js';
import { isWhatsAppWindowOpen } from '../orchestration/whatsappWindow.js';
import { agentWorkBlocked } from '../agents/killSwitch.js';
import { adminCommsPaused, isSupervisedInstance } from '../orchestration/adminPause.js';
import { sendReviewReminderEmail } from '../orchestration/reviewAlert.js';
import { recordAudit } from '../audit/audit.js';
import { getAgentTypeIfKnown } from '../agents/registry.js';
import { logger } from '../util/logger.js';
import type { AgentInstanceRow, ClientRow, MessageRow } from '../db/types.js';

export async function onScheduledSend(job: Job<{ clientId: string; messageId: string }>): Promise<void> {
  const { clientId } = job.data;
  // A send queued before the rename of migration 098 carries the id under the old key `emailId`.
  const messageId = job.data.messageId ?? (job.data as { emailId?: string }).emailId ?? '';

  await withClientLock(clientId, async () => {
    const client = await clients.getById(clientId);
    if (!client) {
      logger.warn('client missing, skipping send', { clientId });
      return;
    }
    if (client.goal_status === 'complete') {
      logger.info('goal already complete, skipping send', { clientId });
      return;
    }
    if (client.paused) {
      // Pausing removes the pending job, so this only catches races (a job that
      // went active as the pause landed) and boot-time resyncs of stale rows.
      logger.info('client paused, skipping send', { clientId });
      return;
    }
    // Disabling an agent (or the platform kill switch) must also drain sends
    // that were queued while it was still enabled — the flag flip alone doesn't
    // touch BullMQ, so the check has to happen here at send time.
    const blocked = await agentWorkBlocked(client);
    if (blocked) {
      logger.warn('agent disabled, dropping queued send', { clientId, messageId, reason: blocked });
      return;
    }
    const instance = client.agent_instance_id ? await agentInstances.getById(client.agent_instance_id) : null;
    if (await adminCommsPaused(client, instance)) {
      // Admin emergency brake (048): swallow the due send silently. The draft
      // and the scheduled_jobs mirror stay, so the accountant's timeline keeps
      // showing a normal "scheduled" bubble; the admin unpause replans.
      logger.info('client admin-paused, swallowing queued send', { clientId, messageId });
      return;
    }

    const draft = await messages.getById(messageId);
    if (!draft || draft.status !== 'draft') {
      // Idempotency: BullMQ retried this job (e.g. after a crash) after it already sent once.
      // Also parks stay parked: 'held' drafts (048) hit this on resyncs/retries.
      logger.warn('draft missing or already sent, skipping (retry/duplicate)', { clientId, messageId });
      return;
    }
    if (isSupervisedInstance(instance) && instance.review_mode && draft.review_status !== 'approved') {
      // Admin review gate (048): the send time arrived but the admin hasn't
      // approved the draft — park it instead of sending. Checked at act time
      // like the kill switch, so every enqueue path (plan, resync, send-now,
      // kickoff) is covered. Approval flips it back to 'draft' and re-enqueues.
      const held = await messages.markHeld(draft.id);
      if (held) {
        recordAudit({
          actorType: 'agent',
          action: 'review.message_held',
          agentInstanceId: client.agent_instance_id,
          clientId: client.id,
          targetType: draft.channel === 'whatsapp' ? 'wa_message' : 'email',
          targetId: draft.id,
          detail: { clientName: client.name, channel: draft.channel },
        });
        sendReviewReminderEmail(client, instance, held).catch((err) => {
          logger.error('review reminder email failed', err, { clientId, draftId: draft.id });
        });
      }
      return; // no replan — the plan stays parked on this draft
    }

    // First contact is decided before the send: a delivered outbound existing
    // afterwards but not before means this message was the first one.
    const contactedBefore = await messages.hasDeliveredOutbound(clientId);
    let sent: SendOutcome;
    try {
      sent = draft.channel === 'whatsapp' ? await sendWhatsAppDraft(client, draft) : await sendEmailDraft(client, draft);
    } catch (err) {
      // The provider rejected the send. Keep the tracking row and the draft but
      // stamp the failure, so the timeline shows the draft in a failed state
      // with a manual Retry (retryFailedSend) instead of a phantom "scheduled"
      // bubble that can never send.
      await scheduledJobs.markSendFailed(clientId);
      publishClientUpdated(clientId);
      throw err;
    }
    if (sent === 'sent' && !contactedBefore) await onFirstContact(client, instance);
    // Either way the pending action is settled — plan the next one. After a
    // delivered message the next plan waits the after-send delay (openspec
    // `after-send-plan-delay`): most clients answer within minutes, and the
    // reply then merges into one planner run. On the not-sent path the
    // abandoned draft simply stays in 'draft' status (the established pattern)
    // and the fresh decision, taken at once, sees the current state. A type
    // with fixed follow-ups has no planner run to wait for: its weekly reminder
    // is scheduled at once (openspec `weekly-reminder`).
    if (sent === 'sent') {
      await removeFutureMessage(clientId, 'send_settled');
      await planAfterDelivery(clientId, draft.plan_trigger, {
        followUps: (await profileOfClient(client)).followUps,
        requestReplanAfterSend,
        queuedReplanUntil,
        clearNextReminder: (id) => clients.setNextReminder(id, null),
        planNow: (id) => setFutureMessage(id, 'agent_message_sent'),
      });
      // removeFutureMessage already ticked the page, but before the wait was
      // queued; tick again so the next read sees it (openspec `after-send-wait-state`).
      publishClientUpdated(clientId);
      // The sidebar orders clients by the last message (openspec `client-list-order`).
      if (client.agent_instance_id) publishInstanceClientsUpdated(client.agent_instance_id);
    } else if (sent === 'not_sent') {
      await removeFutureMessage(clientId, 'send_settled');
      await setFutureMessage(clientId, 'agent_message_sent');
    }
  });
}

type SendOutcome = 'sent' | 'not_sent' | 'skip_planning';

/**
 * First-contact junction: the agent type's hook runs once, right after the
 * first delivered message, before the replan so the next plan already sees
 * what it wrote (the collection window's due date). Never fails the send.
 */
async function onFirstContact(client: ClientRow, instance: AgentInstanceRow | null): Promise<void> {
  const hook = instance ? getAgentTypeIfKnown(instance.agent_type)?.onFirstContact : undefined;
  if (!hook) return;
  try {
    const fresh = (await clients.getById(client.id)) ?? client;
    const accountant = client.user_id ? await users.getById(client.user_id) : null;
    await hook({ instance, client: fresh, accountant }, new Date());
  } catch (err) {
    logger.error('first-contact hook failed', err, { clientId: client.id });
  }
}

async function sendEmailDraft(client: ClientRow, draft: MessageRow): Promise<SendOutcome> {
  // Each agent sends from its own admin-assigned address with a role display
  // name so clients can tell the conversations apart; pre-mandatory-email
  // instances that never got an address keep the accountant's legacy account
  // mailbox (their replies route by owner).
  const sender = await resolveSenderMailbox(client.agent_instance_id, client.user_id);
  if (!sender) {
    logger.warn('no sender address for client, skipping send', {
      clientId: client.id,
      instanceId: client.agent_instance_id,
      userId: client.user_id,
    });
    return 'skip_planning';
  }

  const instance = client.agent_instance_id ? await agentInstances.getById(client.agent_instance_id) : null;
  const accountant = client.user_id ? await users.getById(client.user_id) : null;
  const displayName =
    [accountant?.hebrew_name?.trim() || accountant?.name, instance?.name].filter(Boolean).join(' – ') || null;

  // Thread the conversation via In-Reply-To/References built from the
  // Message-IDs exchanged with this client so far (capped to the last 20).
  const messageIds = await messages.listMessageIdsForClient(client.id);
  const result = await sendEmail({
    from: formatFrom(displayName, sender.email_address),
    to: client.email_address,
    subject: draft.subject,
    body: draft.body,
    inReplyTo: messageIds.at(-1),
    references: messageIds.slice(-20),
  });

  await messages.markSent(draft.id, { providerMessageId: result.messageId, resendId: result.resendId, sentAt: new Date() });
  recordAudit({
    actorType: 'agent',
    action: 'email.client_sent',
    agentInstanceId: client.agent_instance_id,
    clientId: client.id,
    targetType: 'email',
    targetId: draft.id,
    detail: { clientName: client.name, to: client.email_address, subject: draft.subject },
  });
  return 'sent';
}

async function sendWhatsAppDraft(client: ClientRow, draft: MessageRow): Promise<SendOutcome> {
  // The channel may have been disabled (opt-out, toggle) after drafting; a
  // re-plan falls back to email rather than sending anyway.
  const sender = client.agent_instance_id ? await waSenders.getByInstanceId(client.agent_instance_id) : null;
  if (!client.wa_enabled || !client.wa_phone || !sender) {
    logger.warn('whatsapp draft no longer sendable, re-planning', {
      clientId: client.id,
      waEnabled: client.wa_enabled,
      hasPhone: Boolean(client.wa_phone),
      hasSender: Boolean(sender),
    });
    return 'not_sent';
  }

  // The controls of a question need no approval from Meta, so they are deliverable only inside the 24h window, like a free text.
  if (draft.question_key) return sendQuestionDraft(client, sender.phone_number, client.wa_phone, draft);

  if (draft.wa_content_sid) {
    const { sid } = await sendWhatsAppTemplate({
      from: sender.phone_number,
      to: client.wa_phone,
      contentSid: draft.wa_content_sid,
      variables: draft.wa_content_variables ?? [],
    });
    await messages.markSent(draft.id, { providerMessageId: sid, sentAt: new Date() });
    recordAudit({
      actorType: 'agent',
      action: 'wa.template_sent',
      agentInstanceId: client.agent_instance_id,
      clientId: client.id,
      targetType: 'wa_message',
      targetId: draft.id,
      detail: { clientName: client.name, to: client.wa_phone, contentSid: draft.wa_content_sid },
    });
    return 'sent';
  }

  // Free-form drafts are only deliverable inside the 24h customer-service
  // window. If it closed while the draft waited, don't downgrade silently —
  // re-plan so the LLM decides again (template or email) with current state.
  if (!(await isWhatsAppWindowOpen(client.id))) {
    logger.info('whatsapp 24h window closed before send, re-planning', { clientId: client.id, draftId: draft.id });
    return 'not_sent';
  }

  const { sid } = await sendWhatsAppText({ from: sender.phone_number, to: client.wa_phone, body: draft.body });
  await messages.markSent(draft.id, { providerMessageId: sid, sentAt: new Date() });
  recordAudit({
    actorType: 'agent',
    action: 'wa.text_sent',
    agentInstanceId: client.agent_instance_id,
    clientId: client.id,
    targetType: 'wa_message',
    targetId: draft.id,
    detail: { clientName: client.name, to: client.wa_phone },
  });
  return 'sent';
}

/** A message of the fixed questionnaire; the rules are in sendQuestion.ts. */
async function sendQuestionDraft(client: ClientRow, from: string, to: string, draft: MessageRow): Promise<SendOutcome> {
  const sid = await sendQuestion(client, from, to, draft, {
    isWindowOpen: isWhatsAppWindowOpen,
    sendTemplate: sendWhatsAppTemplate,
    sendText: sendWhatsAppText,
    formContentSid: async () => (await waQuestionForms.contentSids())['form'],
    replaceControlWithText: messages.replaceControlWithText,
  });
  if (sid === null) return 'not_sent';
  await messages.markSent(draft.id, { providerMessageId: sid, sentAt: new Date() });
  recordAudit({
    actorType: 'agent',
    action: 'wa.text_sent',
    agentInstanceId: client.agent_instance_id,
    clientId: client.id,
    targetType: 'wa_message',
    targetId: draft.id,
    detail: { clientName: client.name, to, questionKey: draft.question_key },
  });
  return 'sent';
}

export function createSendMessageWorker(): Worker {
  const worker = new Worker(SEND_MESSAGE_QUEUE_NAME, onScheduledSend, { ...bullOpts });
  worker.on('completed', (job) => logger.info('send_email job completed', { jobId: job.id }));
  worker.on('failed', (job, err) => logger.error('send_email job failed', err, { jobId: job?.id }));
  return worker;
}
