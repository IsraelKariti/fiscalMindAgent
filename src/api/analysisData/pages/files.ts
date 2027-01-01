import type { DataPage } from '../types.js';

/**
 * Text columns of `client_files`, checked one by one (openspec
 * `analysis-data`):
 * - `analysis_status`: no CHECK; the enum `FileAnalysisStatus`
 *   (src/db/types.ts), written by the code. Returned as a code.
 * - `content_type`: no CHECK, and it arrives from outside with the file. It is
 *   returned only when it is one of the types below; anything else is `other`.
 * - `provider_attachment_id`: never returned. Only its prefix is read: a file
 *   the platform downloaded from a website starts with `documentfetch-` or
 *   `taxfetch-` (src/agents/declarationOfCapital/documentFetch/deliver.ts).
 * - From the JSON column `analysis`, two named single values: the document
 *   type and the paper the platform found. The column also holds the name on
 *   the file and a summary of its content: it is never returned whole.
 * - `filename`, `label`, `blob_key`, `original_blob_key`, `sha256` and the JSON column `blocked`:
 *   never returned.
 */
const FROM_WEBSITE = (alias: string): string => `(${alias}.provider_attachment_id LIKE 'documentfetch-%' OR ${alias}.provider_attachment_id LIKE 'taxfetch-%')`;

export const filesPage: DataPage = {
  name: 'files',
  permission: 'data.documents',
  rowIs: 'One file of a client: sent by the client, downloaded by the platform from a website, or cut out of a larger file.',
  from: `FROM client_files f
LEFT JOIN client_files parent ON parent.id = f.parent_file_id
LEFT JOIN clients c ON c.id = f.client_id
LEFT JOIN agent_instances ai ON ai.id = c.agent_instance_id`,
  timeColumn: 'createdAt',
  timeSql: 'f.created_at',
  tieSql: 'f.id',
  tieType: 'uuid',
  filters: { accountantId: 'ai.user_id', agentInstanceId: 'c.agent_instance_id', clientId: 'f.client_id' },
  columns: [
    { name: 'id', kind: 'id', meaning: 'The id of the file. The other pages name it fileId.', sql: 'f.id' },
    { name: 'clientId', kind: 'id', meaning: 'The client the file belongs to. See the page clients.', sql: 'f.client_id' },
    { name: 'agentInstanceId', kind: 'id', meaning: 'The agent of that client.', sql: 'c.agent_instance_id' },
    { name: 'accountantId', kind: 'id', meaning: 'The accountant of that agent.', sql: 'ai.user_id' },
    { name: 'messageId', kind: 'id', meaning: 'The message the file is stored with. See the page messages.', sql: 'f.message_id' },
    { name: 'documentId', kind: 'id', meaning: 'The document of the list the file is attached to. Empty while it is attached to none. See the page documents.', sql: 'f.client_document_id' },
    { name: 'parentFileId', kind: 'id', meaning: 'For a file cut out of a larger file: the larger file. Empty otherwise.', sql: 'f.parent_file_id' },
    {
      name: 'source',
      kind: 'code',
      meaning: 'website_download = the platform downloaded it from an external website; client_upload = the client sent it. A cut file has the source of the file it was cut from.',
      sql: `CASE WHEN ${FROM_WEBSITE('f')} OR ${FROM_WEBSITE('parent')} THEN 'website_download' ELSE 'client_upload' END`,
    },
    { name: 'isSplitParent', kind: 'yes_no', meaning: 'True for a file that was cut into several files, one per document. Count its cut files, not the file itself.', sql: `f.analysis_status = 'split'` },
    {
      name: 'contentType',
      kind: 'code',
      meaning: 'The kind of the file: application/pdf, an image type, a spreadsheet or a text type, or other.',
      sql: `CASE
         WHEN f.content_type IS NULL THEN NULL
         WHEN lower(f.content_type) IN (
           'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', 'image/tiff',
           'text/plain', 'text/csv', 'application/vnd.ms-excel',
           'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
           'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'
         ) THEN lower(f.content_type)
         ELSE 'other'
       END`,
    },
    { name: 'sizeBytes', kind: 'number', meaning: 'The size of the file in bytes.', sql: 'f.size_bytes' },
    { name: 'pages', kind: 'number', meaning: 'For a file cut out of a larger file: how many pages it holds. Empty otherwise.', sql: 'CASE WHEN f.parent_file_id IS NOT NULL THEN COALESCE(cardinality(f.page_list), f.page_to - f.page_from + 1) END' },
    {
      name: 'analysisStatus',
      kind: 'code',
      meaning: 'Where the reading of the file stands: pending, done, failed, unsupported, blocked (the safety screen withheld it), not_needed (downloaded by the platform, no reading needed) or split (cut into several files).',
      sql: 'f.analysis_status',
    },
    { name: 'documentType', kind: 'code', meaning: 'The kind of document the platform found in the file: a key of the document list of the agent type, or other. Empty when the file was not classified.', sql: `f.analysis->>'document_type'` },
    { name: 'documentPaper', kind: 'code', meaning: 'For a kind that has several papers: the paper the platform found in the file.', sql: `f.analysis->>'document_paper'` },
    { name: 'createdAt', kind: 'date', meaning: 'When the file was stored. The main date of the row.', sql: 'f.created_at' },
    { name: 'analyzedAt', kind: 'date', meaning: 'When the reading of the file ended.', sql: 'f.analyzed_at' },
  ],
};
