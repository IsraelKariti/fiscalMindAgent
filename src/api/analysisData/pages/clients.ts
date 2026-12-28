import type { DataPage } from '../types.js';

/**
 * Text columns of `clients`, checked one by one (openspec `analysis-data`):
 * - `goal_status`: a CHECK list in the database.
 * - From the JSON column `agent_fields`, named single values only: the tax
 *   year (a number) and five dates. The column also holds the ID number, the
 *   answers of the questionnaire and the spouse: it is never returned whole.
 * - `name`, `email_address`, `phone`, `wa_phone`, `occupation`, `company`,
 *   `notes`, `waiting_reason`, `next_reminder_reason`, `draft_failed_reason`:
 *   never returned.
 *
 * `goalCompletedAt` has no column: it is the time of the latest
 * `goal.completed` step of the client, while the client is complete. A client
 * that an accountant's change completed has no such step.
 */
export const clientsPage: DataPage = {
  name: 'clients',
  permission: 'data.clients',
  rowIs: 'One client of an agent.',
  from: `FROM clients c
LEFT JOIN agent_instances ai ON ai.id = c.agent_instance_id`,
  timeColumn: 'createdAt',
  timeSql: 'c.created_at',
  tieSql: 'c.id',
  tieType: 'uuid',
  filters: { accountantId: 'ai.user_id', agentInstanceId: 'c.agent_instance_id', clientId: 'c.id' },
  columns: [
    { name: 'id', kind: 'id', meaning: 'The id of the client. The other pages name it clientId.', sql: 'c.id' },
    { name: 'agentInstanceId', kind: 'id', meaning: 'The agent the client belongs to. See the page agents.', sql: 'c.agent_instance_id' },
    { name: 'accountantId', kind: 'id', meaning: 'The accountant of that agent.', sql: 'ai.user_id' },
    { name: 'isTest', kind: 'yes_no', meaning: 'True for a test client made by an admin. Leave these out of real numbers.', sql: 'c.is_test' },
    { name: 'goalStatus', kind: 'code', meaning: 'pending while documents are still collected, complete when the collection ended.', sql: 'c.goal_status' },
    { name: 'paused', kind: 'yes_no', meaning: 'Whether the conversation with the client is paused.', sql: 'c.paused' },
    { name: 'adminPaused', kind: 'yes_no', meaning: 'Whether an admin stopped the sending to this client.', sql: 'c.admin_paused' },
    { name: 'waEnabled', kind: 'yes_no', meaning: 'Whether WhatsApp is switched on for the client.', sql: 'c.wa_enabled' },
    { name: 'taxYear', kind: 'number', meaning: 'The tax year of the client, when it is stored on the client.', sql: `CASE WHEN c.agent_fields->>'tax_year' ~ '^[0-9]{4}$' THEN (c.agent_fields->>'tax_year')::int END` },
    { name: 'dueDate', kind: 'date', meaning: 'The last day of the collection for this client (a day, no time). Empty when none is set.', sql: `left(c.agent_fields->>'due_date', 10)` },
    { name: 'createdAt', kind: 'date', meaning: 'When the client was added. The main date of the row.', sql: 'c.created_at' },
    { name: 'deletedAt', kind: 'date', meaning: 'When the client was deleted from the list. Empty for a client that is not deleted. Leave deleted clients out of real numbers.', sql: 'c.deleted_at' },
    { name: 'questionnaireApprovedAt', kind: 'date', meaning: 'When the client approved the summary of the questionnaire (annual report agent).', sql: 'c.questionnaire_approved_at' },
    { name: 'waOptedInAt', kind: 'date', meaning: 'When WhatsApp was switched on for the client.', sql: 'c.wa_opted_in_at' },
    { name: 'waOptedOutAt', kind: 'date', meaning: 'When the client asked to stop WhatsApp messages.', sql: 'c.wa_opted_out_at' },
    { name: 'declinedAt', kind: 'date', meaning: 'When the client declined the service.', sql: `c.agent_fields->>'declined_at'` },
    { name: 'overdueStoppedAt', kind: 'date', meaning: 'When the agent stopped because the collection time ended.', sql: `c.agent_fields->>'overdue_stopped_at'` },
    { name: 'handoffNoticeSentAt', kind: 'date', meaning: 'When the closing notice that hands the client back to the accountant was sent.', sql: `c.agent_fields->>'handoff_notice_sent_at'` },
    {
      name: 'goalCompletedAt',
      kind: 'date',
      meaning: 'When the agent completed the collection, for a client that is complete now. Empty when an accountant completed the client by hand: that way stores no time.',
      sql: `CASE WHEN c.goal_status = 'complete' THEN (SELECT max(e.occurred_at) FROM audit_events e WHERE e.client_id = c.id AND e.action = 'goal.completed') END`,
    },
  ],
};
