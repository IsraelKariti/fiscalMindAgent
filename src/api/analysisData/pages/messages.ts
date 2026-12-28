import type { DataPage } from '../types.js';

/**
 * Text columns of `messages`, checked one by one (openspec `analysis-data`):
 * - `direction`, `channel`, `status`, `review_status`, `plan_trigger`,
 *   `discard_reason`: a CHECK list in the database each.
 * - `subject`, `body`, `reasoning`, `provider_message_id`, `resend_id`,
 *   `wa_content_sid`, `question_key` and the JSON columns
 *   `wa_content_variables`, `blocked`, `offered_options`: never returned. Of
 *   `wa_content_sid` and `blocked` only "is there one" is returned.
 */
export const messagesPage: DataPage = {
  name: 'messages',
  permission: 'data.clients',
  rowIs: 'One message between an agent and a client: sent, received, waiting to be sent, or discarded before it was sent.',
  from: `FROM messages m
LEFT JOIN clients c ON c.id = m.client_id
LEFT JOIN agent_instances ai ON ai.id = c.agent_instance_id`,
  timeColumn: 'createdAt',
  timeSql: 'm.created_at',
  tieSql: 'm.id',
  tieType: 'uuid',
  filters: { accountantId: 'ai.user_id', agentInstanceId: 'c.agent_instance_id', clientId: 'm.client_id' },
  columns: [
    { name: 'id', kind: 'id', meaning: 'The id of the message.', sql: 'm.id' },
    { name: 'clientId', kind: 'id', meaning: 'The client of the conversation. See the page clients.', sql: 'm.client_id' },
    { name: 'agentInstanceId', kind: 'id', meaning: 'The agent of that client.', sql: 'c.agent_instance_id' },
    { name: 'accountantId', kind: 'id', meaning: 'The accountant of that agent.', sql: 'ai.user_id' },
    { name: 'direction', kind: 'code', meaning: 'outbound = written by the agent; inbound = written by the client.', sql: 'm.direction' },
    { name: 'channel', kind: 'code', meaning: 'whatsapp or email.', sql: 'm.channel' },
    { name: 'status', kind: 'code', meaning: 'received (from the client), sent, draft (waiting for its time) or held (waiting for a person). A draft with discardedAt was never sent.', sql: 'm.status' },
    { name: 'reviewStatus', kind: 'code', meaning: 'For a message that waited for an approval before sending: pending, approved or superseded. Empty otherwise.', sql: 'm.review_status' },
    { name: 'planTrigger', kind: 'code', meaning: 'What made the agent write this message, for example client_message, file_verification, kickoff or weekly_reminder.', sql: 'm.plan_trigger' },
    { name: 'planRunId', kind: 'id', meaning: 'The planner run that wrote the message. The page llm-calls carries the same id, so the cost of a message is the sum of the calls of its run.', sql: 'm.plan_run_id' },
    { name: 'isTemplate', kind: 'yes_no', meaning: 'True for a fixed WhatsApp template (an opening or a reminder), false for a text the agent wrote.', sql: 'm.wa_content_sid IS NOT NULL' },
    { name: 'wasBlocked', kind: 'yes_no', meaning: 'True when the safety screen withheld the message.', sql: 'm.blocked IS NOT NULL' },
    { name: 'createdAt', kind: 'date', meaning: 'When the message was stored: received, or written by the agent. The main date of the row.', sql: 'm.created_at' },
    { name: 'scheduledFor', kind: 'date', meaning: 'When an outbound message was planned to be sent.', sql: 'm.scheduled_for' },
    { name: 'heldAt', kind: 'date', meaning: 'When the message started to wait for a person.', sql: 'm.held_at' },
    { name: 'sentAt', kind: 'date', meaning: 'When an outbound message was sent to the client. Empty for a message that was not sent. For a message from the client use createdAt.', sql: 'm.sent_at' },
    { name: 'discardedAt', kind: 'date', meaning: 'When a message that was not sent yet was discarded.', sql: 'm.discarded_at' },
    { name: 'discardReason', kind: 'code', meaning: 'Why it was discarded, for example client_message (the client wrote first) or admin_redraft.', sql: 'm.discard_reason' },
  ],
};
