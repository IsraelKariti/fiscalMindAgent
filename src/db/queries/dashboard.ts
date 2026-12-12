import { pool } from '../pool.js';
import type { MessageDirection, GoalStatus } from '../types.js';

/** One client with everything the workspace dashboard shows about it, pre-aggregated in SQL. */
export interface ClientSummaryRow {
  id: string;
  name: string;
  email_address: string;
  goal_status: GoalStatus;
  /** The agent stopped chasing because the collection due date passed. */
  overdue_stopped: boolean;
  /** The agent stopped because the client declined the WhatsApp collection (openspec `client-decline`). */
  declined: boolean;
  created_at: Date;
  docs_total: number;
  docs_collected: number;
  messages_sent: number;
  messages_received: number;
  last_inbound_at: Date | null;
  next_scheduled_for: Date | null;
}

export async function listClientSummaries(userId: string): Promise<ClientSummaryRow[]> {
  const { rows } = await pool.query<ClientSummaryRow>(
    `SELECT c.id, c.name, c.email_address, c.goal_status, c.created_at,
            (c.goal_status = 'pending' AND c.paused AND c.agent_fields ? 'overdue_stopped_at') AS overdue_stopped,
            (c.goal_status = 'pending' AND c.paused AND c.agent_fields ? 'declined_at') AS declined,
            COALESCE(d.total, 0)::int AS docs_total,
            COALESCE(d.collected, 0)::int AS docs_collected,
            COALESCE(e.sent, 0)::int AS messages_sent,
            COALESCE(e.received, 0)::int AS messages_received,
            e.last_inbound_at,
            sj.scheduled_for AS next_scheduled_for
     FROM clients c
     LEFT JOIN (
       SELECT client_id,
              -- 'not_required' / 'retired' rows (capital-declaration intake) are not part of the goal.
              count(*) FILTER (WHERE status NOT IN ('not_required', 'retired')) AS total,
              count(*) FILTER (WHERE status IN ('collected', 'approved', 'stated')) AS collected
       FROM client_documents
       GROUP BY client_id
     ) d ON d.client_id = c.id
     LEFT JOIN (
       SELECT client_id,
              count(*) FILTER (WHERE direction = 'outbound' AND status = 'sent') AS sent,
              count(*) FILTER (WHERE direction = 'inbound' AND status = 'received') AS received,
              max(COALESCE(sent_at, created_at))
                FILTER (WHERE direction = 'inbound' AND status = 'received') AS last_inbound_at
       FROM messages
       GROUP BY client_id
     ) e ON e.client_id = c.id
     LEFT JOIN scheduled_jobs sj ON sj.client_id = c.id
     WHERE c.user_id = $1 AND c.deleted_at IS NULL
     ORDER BY c.created_at DESC`,
    [userId],
  );
  return rows;
}

/** listClientSummaries scoped to one agent instance — agent-scoped API routes use this. */
export async function listClientSummariesForInstance(agentInstanceId: string): Promise<ClientSummaryRow[]> {
  const { rows } = await pool.query<ClientSummaryRow>(
    `SELECT c.id, c.name, c.email_address, c.goal_status, c.created_at,
            (c.goal_status = 'pending' AND c.paused AND c.agent_fields ? 'overdue_stopped_at') AS overdue_stopped,
            (c.goal_status = 'pending' AND c.paused AND c.agent_fields ? 'declined_at') AS declined,
            COALESCE(d.total, 0)::int AS docs_total,
            COALESCE(d.collected, 0)::int AS docs_collected,
            COALESCE(e.sent, 0)::int AS messages_sent,
            COALESCE(e.received, 0)::int AS messages_received,
            e.last_inbound_at,
            sj.scheduled_for AS next_scheduled_for
     FROM clients c
     LEFT JOIN (
       SELECT client_id,
              -- 'not_required' / 'retired' rows (capital-declaration intake) are not part of the goal.
              count(*) FILTER (WHERE status NOT IN ('not_required', 'retired')) AS total,
              count(*) FILTER (WHERE status IN ('collected', 'approved', 'stated')) AS collected
       FROM client_documents
       GROUP BY client_id
     ) d ON d.client_id = c.id
     LEFT JOIN (
       SELECT client_id,
              count(*) FILTER (WHERE direction = 'outbound' AND status = 'sent') AS sent,
              count(*) FILTER (WHERE direction = 'inbound' AND status = 'received') AS received,
              max(COALESCE(sent_at, created_at))
                FILTER (WHERE direction = 'inbound' AND status = 'received') AS last_inbound_at
       FROM messages
       GROUP BY client_id
     ) e ON e.client_id = c.id
     LEFT JOIN scheduled_jobs sj ON sj.client_id = c.id
     WHERE c.agent_instance_id = $1 AND c.deleted_at IS NULL AND c.is_test = false
     ORDER BY c.created_at DESC`,
    [agentInstanceId],
  );
  return rows;
}

export interface MessageActivityRow {
  at: Date;
  direction: MessageDirection;
}

/** Delivered messages across all the user's clients within the window — feeds the weekly activity chart. */
export async function listMessageActivity(userId: string, days: number): Promise<MessageActivityRow[]> {
  const { rows } = await pool.query<MessageActivityRow>(
    `SELECT COALESCE(e.sent_at, e.created_at) AS at, e.direction
     FROM messages e
     JOIN clients c ON c.id = e.client_id
     WHERE c.user_id = $1 AND c.deleted_at IS NULL AND e.status IN ('sent', 'received')
       AND COALESCE(e.sent_at, e.created_at) >= now() - make_interval(days => $2)`,
    [userId, days],
  );
  return rows;
}

export async function countFilesForUser(userId: string): Promise<number> {
  const { rows } = await pool.query<{ count: number }>(
    `SELECT count(*)::int AS count
     FROM document_files f
     JOIN clients c ON c.id = f.client_id
     WHERE c.user_id = $1 AND c.deleted_at IS NULL`,
    [userId],
  );
  return rows[0]?.count ?? 0;
}

/** Delivered messages across one instance's clients within the window — agent-scoped activity chart. */
export async function listMessageActivityForInstance(agentInstanceId: string, days: number): Promise<MessageActivityRow[]> {
  const { rows } = await pool.query<MessageActivityRow>(
    `SELECT COALESCE(e.sent_at, e.created_at) AS at, e.direction
     FROM messages e
     JOIN clients c ON c.id = e.client_id
     WHERE c.agent_instance_id = $1 AND c.deleted_at IS NULL AND c.is_test = false AND e.status IN ('sent', 'received')
       AND COALESCE(e.sent_at, e.created_at) >= now() - make_interval(days => $2)`,
    [agentInstanceId, days],
  );
  return rows;
}

export async function countFilesForInstance(agentInstanceId: string): Promise<number> {
  const { rows } = await pool.query<{ count: number }>(
    `SELECT count(*)::int AS count
     FROM document_files f
     JOIN clients c ON c.id = f.client_id
     WHERE c.agent_instance_id = $1 AND c.deleted_at IS NULL AND c.is_test = false`,
    [agentInstanceId],
  );
  return rows[0]?.count ?? 0;
}
