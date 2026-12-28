import type { DataPage } from '../types.js';

/**
 * Text columns of `client_documents`, checked one by one (openspec
 * `analysis-data`):
 * - `status`, `replaced_by`: a CHECK list in the database each.
 * - `type_key`, `paper_key`: no CHECK. Keys of the document catalog of the
 *   agent type (src/agents/<type>/catalog.ts), written by the code; returned as
 *   codes.
 * - From the JSON column `resolution_evidence`, only its `source`, mapped
 *   below to a code list with `other`. The column also holds quotes of the
 *   client and names of companies: it is never returned whole.
 * - From the JSON column `verification`, four named single values: passed,
 *   attempts, stalled and the time of the check. The column also holds the
 *   fields read from the file: it is never returned whole.
 * - `name` (the company or the employer is written into it), `description`:
 *   never returned.
 */
export const documentsPage: DataPage = {
  name: 'documents',
  permission: 'data.documents',
  rowIs: 'One document on the list of a client: asked from him, stated by him, or found not required.',
  from: `FROM client_documents d
LEFT JOIN clients c ON c.id = d.client_id
LEFT JOIN agent_instances ai ON ai.id = c.agent_instance_id`,
  timeColumn: 'createdAt',
  timeSql: 'd.created_at',
  tieSql: 'd.id',
  tieType: 'uuid',
  filters: { accountantId: 'ai.user_id', agentInstanceId: 'c.agent_instance_id', clientId: 'd.client_id' },
  columns: [
    { name: 'id', kind: 'id', meaning: 'The id of the document. The other pages name it documentId.', sql: 'd.id' },
    { name: 'clientId', kind: 'id', meaning: 'The client the document belongs to. See the page clients.', sql: 'd.client_id' },
    { name: 'agentInstanceId', kind: 'id', meaning: 'The agent of that client.', sql: 'c.agent_instance_id' },
    { name: 'accountantId', kind: 'id', meaning: 'The accountant of that agent.', sql: 'ai.user_id' },
    { name: 'typeKey', kind: 'code', meaning: 'The kind of the document, a key of the document list of the agent type. Empty for a document an accountant added by hand.', sql: 'd.type_key' },
    { name: 'paperKey', kind: 'code', meaning: 'For a kind that has several papers: which paper this row stands for. Empty otherwise.', sql: 'd.paper_key' },
    {
      name: 'status',
      kind: 'code',
      meaning:
        'unresolved (not decided yet if it is needed), not_required, pending (asked, not received), claimed (the client says he sent it), collected (a file is attached, not checked yet), approved (the file passed its check), stated (the client stated it in the chat), retired (replaced by other rows). The dashboard of the platform counts as "on the list" every status but not_required and retired, and as "collected" the statuses collected, approved and stated.',
      sql: 'd.status',
    },
    { name: 'replacedBy', kind: 'code', meaning: 'For a retired row: documents or client_declaration.', sql: 'd.replaced_by' },
    {
      name: 'closedBy',
      kind: 'code',
      meaning:
        'What the decision about the row rests on, when the platform stored it: client_message, form, form_empty, not_asked, file, approved_file, self_evident_file, fetched_file, chat, chat_vehicle, or other.',
      sql: `CASE
         WHEN d.resolution_evidence IS NULL THEN NULL
         WHEN d.resolution_evidence->>'source' IN ('form', 'form_empty', 'not_asked', 'file', 'approved_file', 'self_evident_file', 'fetched_file', 'chat', 'chat_vehicle') THEN d.resolution_evidence->>'source'
         WHEN d.resolution_evidence->>'source' IS NULL AND d.resolution_evidence ? 'message_id' THEN 'client_message'
         ELSE 'other'
       END`,
    },
    { name: 'checkPassed', kind: 'yes_no', meaning: 'The result of the latest check of a file for this document. Empty when no file was checked.', sql: `d.verification->>'passed'` },
    { name: 'checkAttempts', kind: 'number', meaning: 'How many files were checked for this document until now.', sql: `CASE WHEN d.verification->>'attempts' ~ '^[0-9]{1,6}$' THEN (d.verification->>'attempts')::int END` },
    { name: 'checkStalled', kind: 'yes_no', meaning: 'True when the checks failed too many times and the platform stopped asking for another file. Empty when no file was checked.', sql: `CASE WHEN d.verification IS NOT NULL THEN COALESCE(d.verification->>'stalled', 'false') = 'true' END` },
    { name: 'checkedAt', kind: 'date', meaning: 'When the latest check of a file for this document ended.', sql: `d.verification->>'verified_at'` },
    { name: 'createdAt', kind: 'date', meaning: 'When the row was added to the list of the client. The main date of the row.', sql: 'd.created_at' },
    { name: 'updatedAt', kind: 'date', meaning: 'When the row last changed. For the time of each change use the page document-events.', sql: 'd.updated_at' },
  ],
};
