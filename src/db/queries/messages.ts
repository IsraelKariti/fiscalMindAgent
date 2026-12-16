import { COLLECTOR_AGENT_TYPES } from '../../agents/collectorTypes.js';
import { pool } from '../pool.js';
import type { DiscardReason, MessageRow, InjectionBlock, MessageChannel, OfferedOption, PlanTrigger } from '../types.js';

/** Chronological history usable for LLM prompt context: sent outbound mail + received inbound mail only. */
export async function listForClient(clientId: string): Promise<MessageRow[]> {
  const { rows } = await pool.query<MessageRow>(
    `SELECT * FROM messages
     WHERE client_id = $1 AND status IN ('sent', 'received')
     ORDER BY COALESCE(sent_at, created_at) ASC`,
    [clientId],
  );
  return rows;
}

export async function getById(id: string): Promise<MessageRow | null> {
  const { rows } = await pool.query<MessageRow>('SELECT * FROM messages WHERE id = $1', [id]);
  return rows[0] ?? null;
}

/** The full thread — every status, drafts and held rows included. Admin conversation viewer only. */
export async function listFullThreadForClient(clientId: string): Promise<MessageRow[]> {
  const { rows } = await pool.query<MessageRow>(
    `SELECT * FROM messages WHERE client_id = $1 ORDER BY COALESCE(sent_at, created_at) ASC`,
    [clientId],
  );
  return rows;
}

/** Latest message instant per client (sent/received only) — the admin client list's activity column. */
export async function lastMessageAtByClient(clientIds: string[]): Promise<Map<string, Date>> {
  if (clientIds.length === 0) return new Map();
  const { rows } = await pool.query<{ client_id: string; last_at: Date }>(
    `SELECT client_id, MAX(COALESCE(sent_at, created_at)) AS last_at
     FROM messages
     WHERE client_id = ANY($1) AND status IN ('sent', 'received')
     GROUP BY client_id`,
    [clientIds],
  );
  return new Map(rows.map((r) => [r.client_id, r.last_at]));
}

export async function insertDraft(
  clientId: string,
  args: {
    channel: MessageChannel;
    /** '' on whatsapp drafts. */
    subject: string;
    body: string;
    reasoning?: string | null;
    /** Twilio Content SID + variables when this is a WhatsApp template message. */
    waContentSid?: string | null;
    waContentVariables?: string[] | null;
    /** Draft outcome columns (076, openspec `discarded-message-analytics`); planner drafts only. */
    planTrigger?: PlanTrigger | null;
    scheduledFor?: Date | null;
    planRunId?: string | null;
    /** The question of the fixed questionnaire this message asks, with the offered answers (104). */
    questionKey?: string | null;
    offeredOptions?: readonly OfferedOption[] | null;
  },
): Promise<MessageRow> {
  const { rows } = await pool.query<MessageRow>(
    `INSERT INTO messages (client_id, direction, status, channel, subject, body, reasoning, wa_content_sid, wa_content_variables,
                         plan_trigger, scheduled_for, plan_run_id, question_key, offered_options)
     VALUES ($1, 'outbound', 'draft', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
    [
      clientId,
      args.channel,
      args.subject,
      args.body,
      args.reasoning ?? null,
      args.waContentSid ?? null,
      args.waContentVariables == null ? null : JSON.stringify(args.waContentVariables),
      args.planTrigger ?? null,
      args.scheduledFor ?? null,
      args.planRunId ?? null,
      args.questionKey ?? null,
      args.offeredOptions == null ? null : JSON.stringify(args.offeredOptions),
    ],
  );
  const row = rows[0];
  if (!row) throw new Error('insertDraft: no row returned');
  return row;
}

export async function markSent(
  id: string,
  args: { providerMessageId: string | null; resendId?: string | null; sentAt: Date },
): Promise<void> {
  await pool.query(
    `UPDATE messages SET status = 'sent', provider_message_id = $2, resend_id = $3, sent_at = $4 WHERE id = $1`,
    [id, args.providerMessageId, args.resendId ?? null, args.sentAt],
  );
}

/** Returns the inserted row, or null if a row with this provider_message_id already existed (idempotent). */
export async function insertInboundIfNew(
  clientId: string,
  args: {
    channel: MessageChannel;
    /** RFC 5322 Message-ID (email) or Twilio MessageSid (whatsapp). */
    providerMessageId: string;
    resendId?: string | null;
    subject: string;
    body: string;
    sentAt: Date;
  },
): Promise<MessageRow | null> {
  const { rows } = await pool.query<MessageRow>(
    `INSERT INTO messages (client_id, direction, status, channel, provider_message_id, resend_id, subject, body, sent_at)
     VALUES ($1, 'inbound', 'received', $2, $3, $4, $5, $6, $7)
     ON CONFLICT (client_id, provider_message_id) DO NOTHING
     RETURNING *`,
    [clientId, args.channel, args.providerMessageId, args.resendId ?? null, args.subject, args.body, args.sentAt],
  );
  return rows[0] ?? null;
}

/**
 * Overwrites a stored message body in place. Only used to redact one-time
 * secrets (tax-portal OTPs) after they have been consumed — the code has no
 * reason to live in the DB, and the conversation UI shows the masked body.
 */
/** The injection screen withheld this inbound message from the planner (054). */
export async function markBlocked(id: string, blocked: InjectionBlock): Promise<void> {
  await pool.query(`UPDATE messages SET blocked = $2 WHERE id = $1`, [id, JSON.stringify(blocked)]);
}

/** The screen could not run (provider held, 079): the text waits, unseen by any model, until it is screened. */
export async function setScreenPending(id: string, pending: boolean): Promise<void> {
  await pool.query(`UPDATE messages SET screen_pending = $2 WHERE id = $1`, [id, pending]);
}

/** Every inbound message waiting for its screen, oldest first; recovery re-screens them. */
export async function listScreenPending(): Promise<MessageRow[]> {
  const { rows } = await pool.query<MessageRow>(`SELECT * FROM messages WHERE screen_pending ORDER BY created_at`);
  return rows;
}

export async function countScreenPendingForClient(clientId: string): Promise<number> {
  const { rows } = await pool.query<{ count: string }>(
    `SELECT count(*) AS count FROM messages WHERE client_id = $1 AND screen_pending`,
    [clientId],
  );
  return Number(rows[0]?.count ?? 0);
}

export async function overwriteBody(id: string, body: string): Promise<void> {
  await pool.query('UPDATE messages SET body = $2 WHERE id = $1', [id, body]);
}

/** Dedupe is per conversation (019): the same provider message may exist in several clients' threads. */
export async function getByProviderMessageIdForClient(clientId: string, providerMessageId: string): Promise<MessageRow | null> {
  const { rows } = await pool.query<MessageRow>('SELECT * FROM messages WHERE client_id = $1 AND provider_message_id = $2', [
    clientId,
    providerMessageId,
  ]);
  return rows[0] ?? null;
}

/**
 * Email Message-IDs of the client's conversation so far, oldest first — feeds
 * In-Reply-To/References on the next send. Email-only: WhatsApp rows store
 * Twilio MessageSids in provider_message_id, which must not leak into email headers.
 */
export async function listMessageIdsForClient(clientId: string): Promise<string[]> {
  const { rows } = await pool.query<{ provider_message_id: string }>(
    `SELECT provider_message_id FROM messages
     WHERE client_id = $1 AND status IN ('sent', 'received') AND channel = 'email' AND provider_message_id IS NOT NULL
     ORDER BY COALESCE(sent_at, created_at) ASC`,
    [clientId],
  );
  return rows.map((r) => r.provider_message_id);
}

/**
 * Admin review (048) — all transitions are status-guarded so races (double
 * click, concurrent replan, worker retry) resolve to 0 rows instead of
 * corrupting state.
 */
export async function markReviewPending(id: string): Promise<MessageRow | null> {
  const { rows } = await pool.query<MessageRow>(
    `UPDATE messages SET review_status = 'pending'
     WHERE id = $1 AND status = 'draft' AND review_status IS NULL RETURNING *`,
    [id],
  );
  return rows[0] ?? null;
}

/** Parks a draft whose send time arrived unapproved. Also promotes drafts scheduled before review mode was switched on ('pending' + the caller's reminder alert). */
export async function markHeld(id: string): Promise<MessageRow | null> {
  const { rows } = await pool.query<MessageRow>(
    `UPDATE messages SET status = 'held', held_at = now(), review_status = 'pending'
     WHERE id = $1 AND status = 'draft' RETURNING *`,
    [id],
  );
  return rows[0] ?? null;
}

/** Approves a pending draft (scheduled or parked); flips 'held' back to 'draft' so the worker accepts it. Null = it was no longer pending (superseded / double-approve). */
export async function approvePending(id: string): Promise<MessageRow | null> {
  const { rows } = await pool.query<MessageRow>(
    `UPDATE messages SET review_status = 'approved', status = 'draft'
     WHERE id = $1 AND review_status = 'pending' RETURNING *`,
    [id],
  );
  return rows[0] ?? null;
}

/** A replan made the client's pending drafts obsolete; parked ones rejoin the abandoned-draft lifecycle, stamped discarded (076). */
export async function supersedePendingReview(clientId: string, reason: DiscardReason): Promise<void> {
  await pool.query(
    `UPDATE messages SET review_status = 'superseded', status = 'draft',
       discarded_at = COALESCE(discarded_at, now()), discard_reason = COALESCE(discard_reason, $2)
     WHERE client_id = $1 AND review_status = 'pending'`,
    [clientId, reason],
  );
}

/**
 * The pending draft was cancelled and will not be sent (openspec
 * `discarded-message-analytics`): stamp when and why, once. The status guard
 * keeps a sent row clean — the post-send re-plan cancels a row that is
 * already 'sent'.
 */
export async function markDiscarded(messageId: string, reason: DiscardReason): Promise<void> {
  await pool.query(
    `UPDATE messages SET discarded_at = now(), discard_reason = $2
     WHERE id = $1 AND direction = 'outbound' AND status IN ('draft', 'held') AND discarded_at IS NULL`,
    [messageId, reason],
  );
}

/**
 * Deletes the client's fixed message that was not sent — a reminder (openspec
 * `weekly-reminder`) or a question of the questionnaire: it cost no model call and its text is known, so a
 * cancelled one leaves no row and no discarded bubble. A sent one stays.
 */
export async function deleteUnsentReminder(clientId: string): Promise<void> {
  await pool.query(
    `DELETE FROM messages
     WHERE client_id = $1 AND direction = 'outbound' AND status IN ('draft', 'held') AND plan_trigger IN ('weekly_reminder', 'questionnaire')`,
    [clientId],
  );
}

/** Badge count; same scoping as listPendingReview so the badge always matches the list. */
export async function countPendingReview(): Promise<number> {
  const { rows } = await pool.query<{ count: number }>(
    `SELECT count(*)::int AS count
     FROM messages e
     JOIN clients c ON c.id = e.client_id
     JOIN agent_instances i ON i.id = c.agent_instance_id
     WHERE e.review_status = 'pending' AND i.agent_type = ANY($1) AND c.deleted_at IS NULL`,
    [COLLECTOR_AGENT_TYPES],
  );
  return rows[0]?.count ?? 0;
}

export type ReviewQueueRow = MessageRow & {
  client_name: string;
  client_admin_paused: boolean;
  agent_instance_id: string | null;
  agent_type: string | null;
  instance_name: string | null;
  accountant_email: string | null;
  accountant_name: string | null;
  scheduled_for: Date | null;
};

/** The admin review queue: pending drafts with the context the UI shows. The agent_type filter is belt-and-braces — only declaration_of_capital drafts ever get flagged. */
export async function listPendingReview(): Promise<ReviewQueueRow[]> {
  const { rows } = await pool.query<ReviewQueueRow>(
    `SELECT e.*, c.name AS client_name, c.admin_paused AS client_admin_paused,
            i.id AS agent_instance_id, i.agent_type, i.name AS instance_name,
            u.email AS accountant_email, u.name AS accountant_name,
            sj.scheduled_for
     FROM messages e
     JOIN clients c ON c.id = e.client_id
     LEFT JOIN agent_instances i ON i.id = c.agent_instance_id
     LEFT JOIN users u ON u.id = c.user_id
     LEFT JOIN scheduled_jobs sj ON sj.client_id = e.client_id
     WHERE e.review_status = 'pending' AND i.agent_type = ANY($1) AND c.deleted_at IS NULL
     ORDER BY COALESCE(sj.scheduled_for, e.created_at) ASC`,
    [COLLECTOR_AGENT_TYPES],
  );
  return rows;
}

/**
 * Whether any WhatsApp message was ever delivered to the client (status
 * `sent`). Drafts, held first messages and discarded rows do not count: until
 * one send went out, the client is still at first contact (openspec
 * `whatsapp-templates`).
 */
export async function hasDeliveredOutbound(clientId: string): Promise<boolean> {
  const { rows } = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM messages
       WHERE client_id = $1 AND direction = 'outbound' AND channel = 'whatsapp' AND status = 'sent'
     ) AS exists`,
    [clientId],
  );
  return rows[0]?.exists === true;
}

/** When the client last wrote on WhatsApp — determines whether the 24h free-form window is open. */
export async function lastInboundWhatsAppAt(clientId: string): Promise<Date | null> {
  const { rows } = await pool.query<{ last_at: Date | null }>(
    `SELECT MAX(COALESCE(sent_at, created_at)) AS last_at FROM messages
     WHERE client_id = $1 AND direction = 'inbound' AND channel = 'whatsapp'`,
    [clientId],
  );
  return rows[0]?.last_at ?? null;
}

/** The questionnaire question an inbound message answers with a tap (104). */
export async function setQuestionKey(id: string, questionKey: string): Promise<void> {
  await pool.query('UPDATE messages SET question_key = $2 WHERE id = $1', [id, questionKey]);
}

/** The last message the client got, when it is one of the questionnaire, else null: what a typed "yes" answers (openspec `questionnaire-conversation`). */
export async function lastSentQuestion(clientId: string): Promise<MessageRow | null> {
  const { rows } = await pool.query<MessageRow>(
    `SELECT * FROM messages
     WHERE client_id = $1 AND direction = 'outbound' AND status = 'sent'
     ORDER BY sent_at DESC LIMIT 1`,
    [clientId],
  );
  return rows[0]?.question_key ? rows[0] : null;
}

/** A draft of fixed text only (openspec `admin-message-review`): approved from the start, so review mode does not hold it. */
export async function markFixedTextApproved(id: string): Promise<void> {
  await pool.query(`UPDATE messages SET review_status = 'approved' WHERE id = $1 AND status = 'draft' AND review_status IS NULL`, [id]);
}

/** Turns a questionnaire draft whose form WhatsApp refused into the plain numbered text that is sent instead. */
export async function replaceControlWithText(id: string, body: string): Promise<void> {
  await pool.query('UPDATE messages SET body = $2, wa_content_sid = NULL, wa_content_variables = NULL WHERE id = $1', [id, body]);
}
