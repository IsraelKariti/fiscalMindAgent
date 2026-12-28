import type { DataPage } from '../types.js';

/**
 * Columns of `audit_events` this page reads, checked one by one (openspec
 * `analysis-data`):
 * - `action`: no CHECK. The name of a step, written by the code; returned as a
 *   code. Only the `document.*` steps about a row of the document list are
 *   read (`target_type = 'client_document'`).
 * - `target_id`: a free text that holds user ids and other things in other
 *   steps. Here it is the id of a document, and the reply returns it only when
 *   it is a uuid (the `id` kind).
 * - From the JSON column `detail`, only the ids of the list `documentIds`
 *   (the steps `document.collected` and `document.claimed` name their
 *   documents there, one step for several documents). The column also holds
 *   the name of the client and of the document: it is never returned whole.
 *
 * One step with a list gives one row per document, so the step id repeats.
 * The place of a row for the paging is therefore the step id and the place of
 * the document in the list.
 */
export const documentEventsPage: DataPage = {
  name: 'document-events',
  permission: 'data.documents',
  rowIs: 'One thing that happened to one document, with its time: collected, approved, failed its check, stated by the client, replaced, changed.',
  from: `FROM audit_events e
CROSS JOIN LATERAL (
  SELECT e.target_id AS document_id, 1::bigint AS place
   WHERE jsonb_typeof(e.detail->'documentIds') IS DISTINCT FROM 'array'
  UNION ALL
  SELECT listed.document_id, listed.place
    FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(e.detail->'documentIds') = 'array' THEN e.detail->'documentIds' ELSE '[]'::jsonb END)
         WITH ORDINALITY AS listed(document_id, place)
) doc
LEFT JOIN clients c ON c.id = e.client_id
LEFT JOIN agent_instances ai ON ai.id = COALESCE(e.agent_instance_id, c.agent_instance_id)`,
  where: `e.action LIKE 'document.%' AND e.target_type = 'client_document'`,
  timeColumn: 'occurredAt',
  timeSql: 'e.occurred_at',
  tieSql: `(e.id::text || ':' || lpad(doc.place::text, 6, '0'))`,
  tieType: 'text',
  filters: { accountantId: 'ai.user_id', agentInstanceId: 'COALESCE(e.agent_instance_id, c.agent_instance_id)', clientId: 'e.client_id' },
  columns: [
    { name: 'eventId', kind: 'id', meaning: 'The id of the step. One step about several documents gives several rows with the same eventId.', sql: 'e.id' },
    { name: 'occurredAt', kind: 'date', meaning: 'When it happened. The main date of the row.', sql: 'e.occurred_at' },
    {
      name: 'action',
      kind: 'code',
      meaning:
        'What happened: document.collected (a file was attached to the document), document.verified (the file passed its check: the document is approved), document.verification_failed (the file failed its check), document.claimed (the client said he sent it), document.stated (the client stated it in the chat), document.resolved (decided if it is required), document.instances_added (rows were added for a kind), document.retired (replaced by other rows), document.status_changed (a person changed the status), document.company_set (the company of the row was set).',
      sql: 'e.action',
    },
    { name: 'clientId', kind: 'id', meaning: 'The client of the document. See the page clients.', sql: 'e.client_id' },
    { name: 'agentInstanceId', kind: 'id', meaning: 'The agent of that client.', sql: 'COALESCE(e.agent_instance_id, c.agent_instance_id)' },
    { name: 'accountantId', kind: 'id', meaning: 'The accountant of that agent.', sql: 'ai.user_id' },
    { name: 'documentId', kind: 'id', meaning: 'The document it happened to. See the page documents. Empty when the step stored no usable id.', sql: 'doc.document_id' },
  ],
};
