import { pool } from '../pool.js';
import { normalizeE164 } from '../../util/phone.js';
import { syntheticWaEmail } from '../../util/syntheticEmail.js';
import type { ClientRow, GoalStatus } from '../types.js';

/** Matches a pg unique_violation on one specific constraint/index. */
function isUniqueViolationOn(err: unknown, constraint: string): boolean {
  return (
    err instanceof Error &&
    'code' in err &&
    (err as { code?: string }).code === '23505' &&
    (err as { constraint?: string }).constraint === constraint
  );
}

/**
 * "Live" = not soft-deleted (migration 063, openspec `soft-delete-clients`).
 * Every lookup that drives work — rosters, routing, workers, the planner —
 * carries this predicate, so a deleted client is invisible to everything that
 * acts. Only the explicit any-row readers (getAnyById, listDeletedForInstance,
 * getByIdForInstance with includeDeleted) see deleted rows; they serve the
 * admin's read-only views. The partial unique indexes enforce "no two live
 * clients share an email / phone" in the database, so a missed filter here can
 * at worst show a stale row, never create a duplicate.
 */
const LIVE = 'deleted_at IS NULL';
/** The accountant's view: live and not an admin test client (openspec `admin-test-client`). */
const ROSTER = `${LIVE} AND is_test = false`;

/** The live client with this id — what workers and the planner want: a deleted client ends their work. */
export async function getById(id: string): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(`SELECT * FROM clients WHERE id = $1 AND ${LIVE}`, [id]);
  return rows[0] ?? null;
}

/** The client with this id whether live or deleted — display reads only (admin call / conversation views). */
export async function getAnyById(id: string): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>('SELECT * FROM clients WHERE id = $1', [id]);
  return rows[0] ?? null;
}

/** getById constrained to one user's roster — API routes use this so users can't reach others' clients. */
export async function getByIdForUser(id: string, userId: string): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(`SELECT * FROM clients WHERE id = $1 AND user_id = $2 AND ${LIVE}`, [
    id,
    userId,
  ]);
  return rows[0] ?? null;
}

export async function listForUser(userId: string): Promise<ClientRow[]> {
  const { rows } = await pool.query<ClientRow>(
    `SELECT * FROM clients WHERE user_id = $1 AND ${LIVE} ORDER BY created_at DESC`,
    [userId],
  );
  return rows;
}

/** Case-insensitive: addresses are stored lowercased, but callers may pass any casing. */
export async function getByEmailAddressForUser(userId: string, emailAddress: string): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    `SELECT * FROM clients WHERE user_id = $1 AND lower(email_address) = lower($2) AND ${LIVE}`,
    [userId, emailAddress],
  );
  return rows[0] ?? null;
}

export async function insert(args: {
  userId: string;
  agentInstanceId: string;
  name: string;
  emailAddress: string;
  phone?: string | null;
  /** Per-agent scalar fields (agent_fields JSONB), e.g. due_date. */
  agentFields?: Record<string, unknown>;
  /** Created paused (manual-kickoff agents): the agent stays quiet until an explicit accountant trigger. */
  paused?: boolean;
  /** Admin test client (openspec `admin-test-client`): invisible to the accountant. */
  isTest?: boolean;
}): Promise<ClientRow> {
  const insertRow = async (waPhone: string | null): Promise<ClientRow> => {
    const { rows } = await pool.query<ClientRow>(
      `INSERT INTO clients (user_id, agent_instance_id, name, email_address, phone, goal_status, agent_fields, paused,
                            wa_phone, wa_enabled, wa_opted_in_at, wa_opted_in_by, is_test)
       VALUES ($1, $2, $3, $4, $5, 'pending', COALESCE($6::jsonb, '{}'::jsonb), $8,
               $7::text, $7 IS NOT NULL, CASE WHEN $7 IS NOT NULL THEN now() END, CASE WHEN $7 IS NOT NULL THEN $1::uuid END, $9)
       RETURNING *`,
      // Stored lowercased — inbound routing and the import dedupe match on it.
      [
        args.userId,
        args.agentInstanceId,
        args.name,
        args.emailAddress.trim().toLowerCase(),
        args.phone ?? null,
        args.agentFields ? JSON.stringify(args.agentFields) : null,
        waPhone,
        args.paused ?? false,
        args.isTest ?? false,
      ],
    );
    const row = rows[0];
    if (!row) throw new Error('insert client: no row returned');
    return row;
  };

  // WhatsApp is on by default: a client created with a usable phone number is
  // immediately reachable on both channels, no per-client opt-in step.
  const waPhone = args.phone ? normalizeE164(args.phone) : null;
  try {
    return await insertRow(waPhone);
  } catch (err) {
    // Another of the instance's clients already uses this number — enroll the
    // client anyway, just without the WhatsApp channel.
    if (waPhone && isUniqueViolationOn(err, 'clients_instance_wa_phone_key')) return insertRow(null);
    throw err;
  }
}

/**
 * getById constrained to one agent instance — agent-scoped API routes use this.
 * Live, non-test only by default; `includeDeleted` is for the workspace READ
 * routes under an admin's view-as (openspec `soft-delete-clients`) — write
 * routes never pass it; `includeTest` is the admin's view-as scope for every
 * route, read or write (openspec `admin-test-client`, `clientScope` in
 * src/api/viewAs.ts) — the accountant's own session never sees a test client.
 */
export async function getByIdForInstance(
  id: string,
  agentInstanceId: string,
  opts: { includeDeleted?: boolean; includeTest?: boolean } = {},
): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    `SELECT * FROM clients WHERE id = $1 AND agent_instance_id = $2${opts.includeDeleted ? '' : ` AND ${LIVE}`}${
      opts.includeTest ? '' : ' AND is_test = false'
    }`,
    [id, agentInstanceId],
  );
  return rows[0] ?? null;
}

/**
 * The sidebar order (openspec `client-list-order`): the last message really
 * sent or received, newest first; a client with none is placed by the time it
 * was added. Same "last message" as messages.lastMessageAtByClient.
 */
const LAST_MESSAGE_ORDER = `COALESCE(
      (SELECT MAX(COALESCE(e.sent_at, e.created_at)) FROM messages e
       WHERE e.client_id = c.id AND e.status IN ('sent', 'received')),
      c.created_at) DESC, c.created_at DESC, c.id`;

/**
 * The instance's live roster; `includeTest` adds the admin's test clients
 * (view-as only). Newest client first by default; `order: 'lastMessage'` is the
 * workspace sidebar's order.
 */
export async function listForInstance(
  agentInstanceId: string,
  opts: { includeTest?: boolean; order?: 'lastMessage' } = {},
): Promise<ClientRow[]> {
  const { rows } = await pool.query<ClientRow>(
    `SELECT c.* FROM clients c WHERE c.agent_instance_id = $1 AND ${opts.includeTest ? LIVE : ROSTER}
     ORDER BY ${opts.order === 'lastMessage' ? LAST_MESSAGE_ORDER : 'c.created_at DESC'}`,
    [agentInstanceId],
  );
  return rows;
}

/** A deleted client as the admin's list shows it: the row plus the deleter's display name. */
export type DeletedClientRow = ClientRow & { deleted_by_name: string | null };

/** The instance's deleted clients, newest deletion first — the admin's "deleted clients" toggle under view-as. */
export async function listDeletedForInstance(agentInstanceId: string): Promise<DeletedClientRow[]> {
  const { rows } = await pool.query<DeletedClientRow>(
    `SELECT c.*, COALESCE(u.name, u.email) AS deleted_by_name
     FROM clients c
     LEFT JOIN users u ON u.id = c.deleted_by
     WHERE c.agent_instance_id = $1 AND c.deleted_at IS NOT NULL
     ORDER BY c.deleted_at DESC`,
    [agentInstanceId],
  );
  return rows;
}

/** Case-insensitive: addresses are stored lowercased, but callers may pass any casing. */
export async function getByEmailAddressForInstance(
  agentInstanceId: string,
  emailAddress: string,
): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    `SELECT * FROM clients WHERE agent_instance_id = $1 AND lower(email_address) = lower($2) AND ${LIVE}`,
    [agentInstanceId, emailAddress],
  );
  return rows[0] ?? null;
}

/** Inbound WhatsApp routing: the instance's client with this (E.164) number. */
export async function getByWaPhoneForInstance(agentInstanceId: string, waPhone: string): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    `SELECT * FROM clients WHERE agent_instance_id = $1 AND wa_phone = $2 AND ${LIVE}`,
    [agentInstanceId, waPhone],
  );
  return rows[0] ?? null;
}

/** updateDetailsForUser constrained to one agent instance — agent-scoped API routes use this. */
export async function updateDetailsForInstance(
  id: string,
  agentInstanceId: string,
  patch: ClientDetailsPatch,
): Promise<ClientRow | null> {
  const sets: string[] = [];
  const values: unknown[] = [id, agentInstanceId];
  for (const field of ['name', 'occupation', 'phone', 'company', 'notes'] as const) {
    if (patch[field] !== undefined) {
      values.push(patch[field]);
      sets.push(`${field} = $${values.length}`);
    }
  }
  if (sets.length === 0) return getByIdForInstance(id, agentInstanceId);
  const { rows } = await pool.query<ClientRow>(
    `UPDATE clients SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 AND agent_instance_id = $2 AND ${LIVE} RETURNING *`,
    values,
  );
  return rows[0] ?? null;
}

/**
 * Soft-deletes the instance's client (openspec `soft-delete-clients`): stamps
 * deleted_at / deleted_by and keeps the row and everything under it. False when
 * the client is not the instance's or is already deleted — the route answers
 * "not found" either way, so a double delete changes nothing.
 */
export async function markDeleted(id: string, agentInstanceId: string, actorUserId: string | null): Promise<boolean> {
  const { rowCount } = await pool.query(
    `UPDATE clients SET deleted_at = now(), deleted_by = $3
     WHERE id = $1 AND agent_instance_id = $2 AND deleted_at IS NULL`,
    [id, agentInstanceId, actorUserId],
  );
  return (rowCount ?? 0) > 0;
}

export interface ClientDetailsPatch {
  name?: string;
  occupation?: string | null;
  phone?: string | null;
  company?: string | null;
  notes?: string | null;
}

/** Updates only the provided profile fields; returns the updated row (null if the client isn't the user's). */
export async function updateDetailsForUser(
  id: string,
  userId: string,
  patch: ClientDetailsPatch,
): Promise<ClientRow | null> {
  const sets: string[] = [];
  const values: unknown[] = [id, userId];
  for (const field of ['name', 'occupation', 'phone', 'company', 'notes'] as const) {
    if (patch[field] !== undefined) {
      values.push(patch[field]);
      sets.push(`${field} = $${values.length}`);
    }
  }
  if (sets.length === 0) return getByIdForUser(id, userId);
  const { rows } = await pool.query<ClientRow>(
    `UPDATE clients SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 AND user_id = $2 AND ${LIVE} RETURNING *`,
    values,
  );
  return rows[0] ?? null;
}

/**
 * Enables the WhatsApp channel: stores the validated E.164 number and records
 * who opted the client in and when (clearing any earlier opt-out).
 */
export async function enableWhatsApp(id: string, args: { waPhone: string; optedInBy: string }): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    `UPDATE clients
     SET wa_phone = $2, wa_enabled = true, wa_opted_in_at = now(), wa_opted_in_by = $3,
         wa_opted_out_at = NULL, updated_at = now()
     WHERE id = $1 RETURNING *`,
    [id, args.waPhone, args.optedInBy],
  );
  return rows[0] ?? null;
}

/**
 * Default-on WhatsApp for an existing client that gained a phone number (client
 * details edit, source-column backfill): enables the channel unless the client
 * already has a number stored or ever opted out — an explicit opt-out is never
 * silently reversed. A collision with another client's number is swallowed
 * (returns null; the channel just stays off).
 */
export async function autoEnableWhatsApp(id: string, waPhone: string): Promise<ClientRow | null> {
  try {
    const { rows } = await pool.query<ClientRow>(
      `UPDATE clients
       SET wa_phone = $2, wa_enabled = true, wa_opted_in_at = now(), updated_at = now()
       WHERE id = $1 AND wa_phone IS NULL AND wa_opted_out_at IS NULL
       RETURNING *`,
      [id, waPhone],
    );
    return rows[0] ?? null;
  } catch (err) {
    if (isUniqueViolationOn(err, 'clients_instance_wa_phone_key')) return null;
    throw err;
  }
}

/** Disables the WhatsApp channel (accountant toggle or client opt-out); the number is kept. */
export async function disableWhatsApp(id: string): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    `UPDATE clients
     SET wa_enabled = false, wa_opted_out_at = now(), updated_at = now()
     WHERE id = $1 RETURNING *`,
    [id],
  );
  return rows[0] ?? null;
}

/** Flips the outreach pause switch; returns the updated row (null if the client is gone). */
export async function setPaused(id: string, paused: boolean): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    'UPDATE clients SET paused = $2, updated_at = now() WHERE id = $1 RETURNING *',
    [id, paused],
  );
  return rows[0] ?? null;
}

/** Admin-owned emergency brake (048), separate from the accountant-visible `paused`. updated_at is left alone — the accountant didn't edit anything. */
export async function setAdminPaused(id: string, on: boolean): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>('UPDATE clients SET admin_paused = $2 WHERE id = $1 RETURNING *', [
    id,
    on,
  ]);
  return rows[0] ?? null;
}

/**
 * Stamps the start of a planning attempt (and clears any earlier failure).
 * Agent-status fields only, so updated_at is left alone — it tracks accountant edits.
 */
export async function markDraftingStarted(id: string): Promise<void> {
  // The planner takes over from the input analysis: one activity at a time (openspec `turn-activity-states`).
  // A new attempt also ends a chosen wait (openspec `wait-for-team-answer`): the stamp means "the last run ended waiting, and nothing has run since".
  await pool.query(
    'UPDATE clients SET drafting_since = now(), processing_since = NULL, draft_failed_at = NULL, draft_failed_reason = NULL, waiting_since = NULL, waiting_reason = NULL WHERE id = $1',
    [id],
  );
}

/**
 * Marks the client as waiting by the agent's own choice (openspec
 * `wait-for-team-answer`): the planner run ended on `wait`, nothing is
 * scheduled. Agent-status fields only, so updated_at is left alone.
 */
export async function markWaiting(id: string, reason: string): Promise<void> {
  await pool.query('UPDATE clients SET waiting_since = now(), waiting_reason = $2 WHERE id = $1', [id, reason]);
}

/**
 * Stores the future reminder the agent created, with its reason (openspec
 * `weekly-reminder`), or clears it with null: the weekly one applies again.
 * Agent-status fields only, so updated_at is left alone.
 */
export async function setNextReminder(id: string, next: { at: Date; reason: string } | null): Promise<void> {
  await pool.query('UPDATE clients SET next_reminder_at = $2, next_reminder_reason = $3 WHERE id = $1', [id, next?.at ?? null, next?.reason ?? null]);
}

/**
 * Stamps (or refreshes) the analysis of the turn's inputs (openspec
 * `turn-activity-states`): the workspace shows "processing" while it is fresh.
 */
export async function markProcessingStarted(id: string): Promise<void> {
  await pool.query('UPDATE clients SET processing_since = now(), draft_failed_at = NULL, draft_failed_reason = NULL WHERE id = $1', [id]);
}

/** The analysis is over and only a timer remains: the workspace shows nothing. */
export async function clearProcessing(id: string): Promise<void> {
  await pool.query('UPDATE clients SET processing_since = NULL WHERE id = $1', [id]);
}

/** Records that the planning attempt threw; the UI offers a manual retry. */
export async function markDraftingFailed(id: string, reason: string | null = null): Promise<void> {
  await pool.query('UPDATE clients SET drafting_since = NULL, processing_since = NULL, draft_failed_at = now(), draft_failed_reason = $2 WHERE id = $1', [id, reason]);
}

/** Clears both activity stamps after a successful planning attempt. */
export async function clearDraftingState(id: string): Promise<void> {
  await pool.query('UPDATE clients SET drafting_since = NULL, processing_since = NULL, draft_failed_at = NULL, draft_failed_reason = NULL WHERE id = $1', [id]);
}

/**
 * Held by a provider outage (079, openspec `llm-provider-outage`): a message,
 * file or planner run of this client stopped on the hold. Keeps the first
 * stamp of the hold (the trace step is written once per turn). Returns true
 * when this call set the marker, false when it was already set.
 */
export async function markOutageHeld(id: string, provider: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `UPDATE clients SET outage_held_at = now(), outage_held_provider = $2, drafting_since = NULL, draft_failed_at = NULL, draft_failed_reason = NULL
     WHERE id = $1 AND outage_held_at IS NULL`,
    [id, provider],
  );
  return (rowCount ?? 0) > 0;
}

/** The recovery (or a state that no longer allows a plan) releases the client. */
export async function clearOutageHeld(id: string): Promise<void> {
  await pool.query('UPDATE clients SET outage_held_at = NULL, outage_held_provider = NULL, outage_ack_sent_at = NULL WHERE id = $1', [id]);
}

/** Every client waiting on a hold — on the given provider, or on any when omitted. */
export async function listOutageHeld(provider?: string): Promise<ClientRow[]> {
  const { rows } = await pool.query<ClientRow>(
    `SELECT * FROM clients WHERE outage_held_at IS NOT NULL AND ($1::text IS NULL OR outage_held_provider = $1) ORDER BY outage_held_at`,
    [provider ?? null],
  );
  return rows;
}

/** The held clients of one accountant: the recovery after that accountant's dedicated Anthropic keys work again (openspec `accountant-anthropic-key`). */
export async function listOutageHeldForUser(userId: string): Promise<ClientRow[]> {
  const { rows } = await pool.query<ClientRow>('SELECT * FROM clients WHERE outage_held_at IS NOT NULL AND user_id = $1 ORDER BY outage_held_at', [userId]);
  return rows;
}

export async function countOutageHeld(): Promise<number> {
  const { rows } = await pool.query<{ count: string }>('SELECT count(*) AS count FROM clients WHERE outage_held_at IS NOT NULL');
  return Number(rows[0]?.count ?? 0);
}

/** Stamps the one calm acknowledgement of this hold; false when it was already sent. */
export async function markOutageAckSent(id: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    'UPDATE clients SET outage_ack_sent_at = now() WHERE id = $1 AND outage_held_at IS NOT NULL AND outage_ack_sent_at IS NULL',
    [id],
  );
  return (rowCount ?? 0) > 0;
}

/**
 * Clients whose planning attempt started within the last `withinSeconds` and
 * that have nothing scheduled — on worker boot these are turns whose deferred
 * re-plan may have been lost with Redis (see recoverLostReplans).
 */
export async function listDraftingWithoutSchedule(withinSeconds: number): Promise<string[]> {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT c.id FROM clients c
     WHERE (c.drafting_since > now() - make_interval(secs => $1) OR c.processing_since > now() - make_interval(secs => $1))
       AND c.deleted_at IS NULL
       AND c.goal_status = 'pending' AND NOT c.paused
       AND NOT EXISTS (SELECT 1 FROM scheduled_jobs s WHERE s.client_id = c.id)`,
    [withinSeconds],
  );
  return rows.map((r) => r.id);
}

/**
 * Clients whose latest outbound message was delivered and that have nothing
 * planned: no scheduled send, no drafting attempt, no replan in sight. On
 * worker boot these are after-send waits (openspec `after-send-plan-delay`)
 * that may have been lost with Redis (see recoverLostReplans). Bounded to
 * sends newer than the delay plus a day, so an old idle client is not woken.
 */
export async function listDeliveredWithoutPlan(delaySeconds: number): Promise<{ id: string; sentAt: Date }[]> {
  const { rows } = await pool.query<{ id: string; sent_at: Date }>(
    `SELECT c.id, e.sent_at
     FROM clients c
     JOIN LATERAL (
       SELECT status, sent_at FROM messages
       WHERE client_id = c.id AND direction = 'outbound' AND discarded_at IS NULL
       ORDER BY created_at DESC LIMIT 1
     ) e ON TRUE
     WHERE c.deleted_at IS NULL
       AND c.goal_status = 'pending' AND NOT c.paused
       AND c.drafting_since IS NULL AND c.processing_since IS NULL AND c.draft_failed_at IS NULL
       AND c.waiting_since IS NULL
       AND e.status = 'sent'
       AND e.sent_at > now() - make_interval(secs => $1) - interval '1 day'
       AND NOT EXISTS (SELECT 1 FROM scheduled_jobs s WHERE s.client_id = c.id)`,
    [delaySeconds],
  );
  return rows.map((r) => ({ id: r.id, sentAt: r.sent_at }));
}

export async function updateGoalStatus(id: string, goalStatus: GoalStatus): Promise<void> {
  await pool.query('UPDATE clients SET goal_status = $2, updated_at = now() WHERE id = $1', [id, goalStatus]);
}

/**
 * Clients of the given agent types whose collection due date has passed and
 * whose accountant has not been notified yet. `todayLocal` is "YYYY-MM-DD" in
 * the accountant's timezone — the string compare works because due_date shares
 * the format (enforced by the regex). Manually paused clients are skipped (the
 * agent wasn't chasing them anyway), as are ownerless legacy CLI rows.
 */
export async function listOverdueForAgentTypes(todayLocal: string, agentTypes: string[]): Promise<ClientRow[]> {
  const { rows } = await pool.query<ClientRow>(
    `SELECT c.* FROM clients c
     JOIN agent_instances ai ON ai.id = c.agent_instance_id
     WHERE ai.agent_type = ANY($2::text[])
       AND c.deleted_at IS NULL AND c.is_test = false
       AND c.goal_status = 'pending' AND c.paused = false AND c.user_id IS NOT NULL
       AND (c.agent_fields->>'due_date') ~ '^\\d{4}-\\d{2}-\\d{2}$'
       AND (c.agent_fields->>'due_date') < $1
       AND (c.agent_fields->>'overdue_notified_at') IS NULL`,
    [todayLocal, agentTypes],
  );
  return rows;
}

/**
 * The admin's repair (openspec `tied-rows-repair`): the live clients with an
 * open declaration that have at least one row with an analysed file attached
 * and either no check result, or a rejection (not handed to the accountant)
 * older than that file. A coarse filter — tiedRowsRepairRules.ts
 * `repairTargets` decides each row. Paused clients and test clients are
 * included: the repair sends nothing. Oldest client first, so two runs walk
 * in the same order.
 */
export async function listOpenWithUncheckedTiedRows(agentTypes: string[]): Promise<ClientRow[]> {
  const { rows } = await pool.query<ClientRow>(
    `SELECT c.* FROM clients c
     JOIN agent_instances ai ON ai.id = c.agent_instance_id
     WHERE ai.agent_type = ANY($1::text[])
       AND c.deleted_at IS NULL AND c.goal_status = 'pending'
       AND EXISTS (
         SELECT 1 FROM client_documents d
         JOIN client_files f ON f.client_document_id = d.id
         WHERE d.client_id = c.id AND d.status IN ('pending', 'collected')
           AND f.analysis_status = 'done'
           AND (
             d.verification IS NULL
             OR (
               d.verification->>'passed' = 'false'
               AND COALESCE(d.verification->>'stalled', 'false') <> 'true'
               -- CASE, not AND: the cast must never run on a text that is not a timestamp.
               AND f.created_at > CASE
                 WHEN d.verification->>'verified_at' ~ '^\\d{4}-\\d{2}-\\d{2}T' THEN (d.verification->>'verified_at')::timestamptz
               END
             )
           )
       )
     ORDER BY c.created_at, c.id`,
    [agentTypes],
  );
  return rows;
}

/**
 * Atomically claims an overdue client: pauses it and stamps both overdue
 * markers. The WHERE conditions make concurrent scans (boot + cron) race-safe —
 * only one run gets the row back; null means another run already handled it or
 * the client's state changed since it was listed.
 */
export async function markOverdueStopped(id: string): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    `UPDATE clients
     SET paused = true,
         agent_fields = agent_fields || jsonb_build_object('overdue_notified_at', $2::text, 'overdue_stopped_at', $2::text),
         updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL AND goal_status = 'pending' AND paused = false
       AND (agent_fields->>'overdue_notified_at') IS NULL
     RETURNING *`,
    [id, new Date().toISOString()],
  );
  return rows[0] ?? null;
}

/**
 * The WHERE both handoff-notice queries share: still stopped by the window, not yet told. $1 = oldest stop time (ISO).
 * A stop an admin set by hand (openspec `manual-conversation-status`) is silent: it never gets the notice.
 */
const HANDOFF_NOTICE_DUE = `c.deleted_at IS NULL AND c.goal_status = 'pending' AND c.paused = true
       AND (c.agent_fields->>'overdue_stopped_at') IS NOT NULL
       AND (c.agent_fields->>'overdue_stopped_at') >= $1
       AND (c.agent_fields->>'handoff_notice_sent_at') IS NULL
       AND (c.agent_fields->>'status_set_by_hand_at') IS NULL`;

/**
 * Clients the agent stopped at the end of the collection window that have not
 * received the handoff notice yet (openspec `handoff-notice`). `sinceIso`
 * bounds how old the stop may be; the string compare works because the marker
 * is always written by toISOString(). A resumed client or one with a new due
 * date has no `overdue_stopped_at`, and a declined one never had it.
 */
export async function listHandoffNoticeDue(agentTypes: string[], sinceIso: string): Promise<ClientRow[]> {
  const { rows } = await pool.query<ClientRow>(
    `SELECT c.* FROM clients c
     JOIN agent_instances ai ON ai.id = c.agent_instance_id
     WHERE ai.agent_type = ANY($2::text[])
       AND ${HANDOFF_NOTICE_DUE}`,
    [sinceIso, agentTypes],
  );
  return rows;
}

/**
 * Atomically claims the handoff notice for a client: stamps
 * `handoff_notice_sent_at` only while the client is still due. Null means
 * another run claimed it or the stop no longer holds (resumed, new due date).
 */
export async function claimHandoffNotice(id: string, sinceIso: string): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    `UPDATE clients c
     SET agent_fields = agent_fields || jsonb_build_object('handoff_notice_sent_at', $3::text)
     WHERE c.id = $2 AND ${HANDOFF_NOTICE_DUE}
     RETURNING *`,
    [sinceIso, id, new Date().toISOString()],
  );
  return rows[0] ?? null;
}

/** Gives the claim back after the provider refused the notice, so the next business morning tries again. */
export async function releaseHandoffNotice(id: string): Promise<void> {
  await pool.query(`UPDATE clients SET agent_fields = agent_fields - 'handoff_notice_sent_at' WHERE id = $1`, [id]);
}

/**
 * Sets or clears the client's collection due date. Either way the overdue
 * markers and the decline marker are dropped, so a changed date can notify
 * again when the new date passes and any "handed off" UI state is cleared.
 * The handoff-notice marker goes too: a second stop tells the client again.
 * So does the mark of a status set by hand: the client is the agent's again.
 */
export async function setDueDate(
  id: string,
  agentInstanceId: string,
  dueDate: string | null,
): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    `UPDATE clients
     SET agent_fields = CASE WHEN $3::text IS NULL
           THEN agent_fields - 'due_date' - 'overdue_notified_at' - 'overdue_stopped_at' - 'declined_at' - 'handoff_notice_sent_at' - 'status_set_by_hand_at'
           ELSE (agent_fields - 'overdue_notified_at' - 'overdue_stopped_at' - 'declined_at' - 'handoff_notice_sent_at' - 'status_set_by_hand_at') || jsonb_build_object('due_date', $3::text) END,
         updated_at = now()
     WHERE id = $1 AND agent_instance_id = $2
     RETURNING *`,
    [id, agentInstanceId, dueDate],
  );
  return rows[0] ?? null;
}

/**
 * Clears the "handed off" UI markers on resume: the overdue stop and the
 * client's decline (openspec `client-decline`), and the mark of a status set
 * by hand (openspec `manual-conversation-status`). The overdue_notified_at
 * idempotency key stays, so the accountant is not emailed again for the same
 * due date; a decline after a resume is a new event and emails again.
 */
export async function clearHandedOff(id: string): Promise<void> {
  await pool.query(`UPDATE clients SET agent_fields = agent_fields - 'overdue_stopped_at' - 'declined_at' - 'status_set_by_hand_at' WHERE id = $1`, [id]);
}

/**
 * The one write of a status set by hand (openspec `manual-conversation-status`;
 * what to write is decided by manualStatusRules.ts). Stamps and removes the
 * named `agent_fields` keys, sets the goal, pauses when asked, and removes a
 * future reminder. Conditional: a deleted client, or one whose goal is already
 * complete, returns null and nothing is written — so two requests at once
 * cannot both win. Sends nothing and notifies no one.
 */
export async function setStatusByHand(
  id: string,
  write: { goalStatus: GoalStatus; pause: boolean; stamp: readonly string[]; remove: readonly string[] },
  atIso: string,
): Promise<ClientRow | null> {
  const stamped = Object.fromEntries(write.stamp.map((key) => [key, atIso]));
  const { rows } = await pool.query<ClientRow>(
    `UPDATE clients
     SET goal_status = $2,
         paused = paused OR $3::boolean,
         agent_fields = (agent_fields - $4::text[]) || $5::jsonb,
         next_reminder_at = NULL,
         next_reminder_reason = NULL,
         updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL AND goal_status = 'pending'
     RETURNING *`,
    [id, write.goalStatus, write.pause, [...write.remove], JSON.stringify(stamped)],
  );
  return rows[0] ?? null;
}

/** Whether the client is paused because it was handed to the accountant (overdue stop or decline). */
export function isHandedOff(client: Pick<ClientRow, 'paused' | 'agent_fields'>): boolean {
  return client.paused && (typeof client.agent_fields['overdue_stopped_at'] === 'string' || typeof client.agent_fields['declined_at'] === 'string');
}

/**
 * Client decline (openspec `client-decline`): pauses the client and stamps
 * `declined_at`; a future reminder the agent created is gone with it
 * (openspec `weekly-reminder`). Conditional, so a second decline, a complete or a deleted
 * client returns null and the caller does nothing more.
 */
export async function markDeclined(id: string): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    `UPDATE clients
     SET paused = true,
         agent_fields = agent_fields || jsonb_build_object('declined_at', $2::text),
         next_reminder_at = NULL,
         next_reminder_reason = NULL,
         updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL AND goal_status = 'pending'
       AND (agent_fields->>'declined_at') IS NULL
     RETURNING *`,
    [id, new Date().toISOString()],
  );
  return rows[0] ?? null;
}

/**
 * Collection window (openspec `collection-window`): stamps the automatic
 * due date at first contact, only when the client carries no due date (a
 * hand-set one wins, a cleared one stays cleared). True when written.
 */
export async function setDueDateIfAbsent(id: string, dueDate: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `UPDATE clients
     SET agent_fields = agent_fields || jsonb_build_object('due_date', $2::text), updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL AND (agent_fields->>'due_date') IS NULL`,
    [id, dueDate],
  );
  return (rowCount ?? 0) > 0;
}

/**
 * Remembers which monday board row the client came from (agent_fields JSONB) —
 * the write-back address of the board status sync. Agent bookkeeping, so
 * updated_at is left alone — it tracks accountant edits.
 */
export async function setMondayItem(id: string, boardId: string, itemId: string): Promise<void> {
  await pool.query(
    `UPDATE clients SET agent_fields = agent_fields || jsonb_build_object('monday_board_id', $2::text, 'monday_item_id', $3::text) WHERE id = $1`,
    [id, boardId, itemId],
  );
}

/** Why the last monday kickoff did not start the client (openspec `client-tax-advisor`). */
export type KickoffBlockedReason = 'advisor_column_unmapped' | 'advisor_cell_empty' | 'advisor_email_unavailable';

/**
 * Stamps why the monday kickoff refused to start the client
 * (`agent_fields.kickoff_blocked`, shown as a header badge). Agent
 * bookkeeping — updated_at is left alone.
 */
export async function setKickoffBlocked(id: string, reason: KickoffBlockedReason, at: Date = new Date()): Promise<void> {
  await pool.query(
    `UPDATE clients SET agent_fields = agent_fields || jsonb_build_object('kickoff_blocked', jsonb_build_object('reason', $2::text, 'at', $3::text)) WHERE id = $1`,
    [id, reason, at.toISOString()],
  );
}

/** Clears the blocked-kickoff stamp once a kickoff starts the client. */
export async function clearKickoffBlocked(id: string): Promise<void> {
  await pool.query(`UPDATE clients SET agent_fields = agent_fields - 'kickoff_blocked' WHERE id = $1`, [id]);
}

/**
 * Stamps the declaration-of-capital engagement identity read from the monday
 * board row at kickoff: the tax-office file number, the declaration year the
 * checklist targets, and the linked CRM / questionnaire item ids. Merged into
 * agent_fields (agent bookkeeping — updated_at is left alone).
 */
export async function setDeclarationEngagement(
  id: string,
  fields: {
    taxYear?: number;
    fileNumber?: string;
    idNumber?: string;
    crmItemId?: string;
    formItemId?: string;
    formAnswers?: Array<{ question: string; answer: string }>;
    /** The one spouse on file (openspec `spouse-identity`), already merged by spouseIdentity.mergeSpouse. */
    spouse?: Record<string, unknown>;
    maritalStatus?: 'married' | 'not_married';
    /** The tax advisor read from the board (openspec `client-tax-advisor`); null clears the key (cell emptied), undefined leaves it. */
    taxAdvisor?: Record<string, unknown> | null;
  },
): Promise<void> {
  if (fields.taxAdvisor === null) {
    await pool.query(`UPDATE clients SET agent_fields = agent_fields - 'tax_advisor' WHERE id = $1`, [id]);
  }
  const patch: Record<string, unknown> = {};
  if (fields.taxYear !== undefined) patch['tax_year'] = fields.taxYear;
  if (fields.fileNumber !== undefined) patch['file_number'] = fields.fileNumber;
  if (fields.idNumber !== undefined) patch['id_number'] = fields.idNumber;
  if (fields.crmItemId !== undefined) patch['monday_crm_item_id'] = fields.crmItemId;
  if (fields.formItemId !== undefined) patch['monday_form_item_id'] = fields.formItemId;
  if (fields.formAnswers !== undefined) patch['form_answers'] = fields.formAnswers;
  if (fields.spouse !== undefined) patch['spouse'] = fields.spouse;
  if (fields.maritalStatus !== undefined) patch['marital_status'] = fields.maritalStatus;
  if (fields.taxAdvisor) patch['tax_advisor'] = fields.taxAdvisor;
  if (Object.keys(patch).length === 0) return;
  await pool.query(`UPDATE clients SET agent_fields = agent_fields || $2::jsonb WHERE id = $1`, [
    id,
    JSON.stringify(patch),
  ]);
}

export async function updateName(id: string, name: string): Promise<void> {
  await pool.query('UPDATE clients SET name = $2, updated_at = now() WHERE id = $1', [id, name]);
}

/** Stamps the client's approval of the questionnaire's summary (104), once: null when it was already approved or the client is gone. */
export async function approveQuestionnaire(id: string): Promise<ClientRow | null> {
  const { rows } = await pool.query<ClientRow>(
    'UPDATE clients SET questionnaire_approved_at = now(), updated_at = now() WHERE id = $1 AND deleted_at IS NULL AND questionnaire_approved_at IS NULL RETURNING *',
    [id],
  );
  return rows[0] ?? null;
}
