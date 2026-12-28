import type { DataPage } from '../types.js';

/**
 * Text columns of `agent_instances`, checked one by one (openspec
 * `analysis-data`):
 * - `agent_type`: no CHECK. The id of an agent type of the code registry
 *   (src/agents/); returned as a code.
 * - `name`, `logo_blob_key` and the JSON column `settings`: never returned.
 */
export const agentsPage: DataPage = {
  name: 'agents',
  permission: 'data.clients',
  rowIs: 'One agent of an accountant. Every client belongs to one agent.',
  from: 'FROM agent_instances ai',
  timeColumn: 'createdAt',
  timeSql: 'ai.created_at',
  tieSql: 'ai.id',
  tieType: 'uuid',
  filters: { accountantId: 'ai.user_id', agentInstanceId: 'ai.id', clientId: null },
  columns: [
    { name: 'id', kind: 'id', meaning: 'The id of the agent. The other pages name it agentInstanceId.', sql: 'ai.id' },
    { name: 'accountantId', kind: 'id', meaning: 'The accountant the agent belongs to.', sql: 'ai.user_id' },
    { name: 'agentType', kind: 'code', meaning: 'The kind of the agent, for example declaration_of_capital or annual_report_assistant.', sql: 'ai.agent_type' },
    { name: 'enabled', kind: 'yes_no', meaning: 'Whether the agent is switched on for the accountant.', sql: 'ai.enabled' },
    { name: 'taxYear', kind: 'number', meaning: 'The tax year the agent collects documents for.', sql: 'ai.tax_year' },
    { name: 'collectionWindowDays', kind: 'number', meaning: 'How many days the agent collects documents from a client.', sql: 'ai.collection_window_days' },
    { name: 'firstMessageApproval', kind: 'yes_no', meaning: 'Whether the first message to a client waits for an approval before it is sent.', sql: 'ai.first_message_approval' },
    { name: 'createdAt', kind: 'date', meaning: 'When the agent was switched on for the first time. The main date of the row.', sql: 'ai.created_at' },
  ],
};
