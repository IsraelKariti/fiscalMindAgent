import { DETAILS_MISMATCH_ERROR_PREFIX, NO_DOCUMENTS_ERROR_PREFIX } from '../../../agents/declarationOfCapital/documentFetch/types.js';
import type { DataPage } from '../types.js';

/**
 * Text columns of `document_fetch_sessions`, checked one by one (openspec
 * `analysis-data`):
 * - `status`: a CHECK list in the database.
 * - `provider`: no CHECK. The id of a site of the code
 *   (src/agents/declarationOfCapital/documentFetch/providers.ts); returned as
 *   a code.
 * - `document_keys`: a list of keys of the document list, written by the
 *   code; returned as a list of codes.
 * - `error`: a free text (it can hold the answer of a site). Never returned.
 *   It becomes a failure code by its known beginnings, with `other` last. The
 *   beginnings are the two constants of documentFetch/types.ts and the fixed
 *   texts of documentFetch/runner.ts.
 */
const startsWith = (prefix: string): string => `s.error LIKE '${prefix.replace(/'/g, "''").replace(/[%_\\]/g, '\\$&')}%'`;

export const FAILURE_CODES = ['no_documents', 'details_mismatch', 'otp_rejected', 'no_credentials', 'otp_timeout', 'session_lost', 'other'] as const;

export const websiteDownloadsPage: DataPage = {
  name: 'website-downloads',
  permission: 'data.downloads',
  rowIs: 'One try of the platform to download documents for a client from an external website, with the login of the client.',
  from: `FROM document_fetch_sessions s
LEFT JOIN clients c ON c.id = s.client_id
LEFT JOIN agent_instances ai ON ai.id = c.agent_instance_id`,
  timeColumn: 'createdAt',
  timeSql: 's.created_at',
  tieSql: 's.id',
  tieType: 'uuid',
  filters: { accountantId: 'ai.user_id', agentInstanceId: 'c.agent_instance_id', clientId: 's.client_id' },
  columns: [
    { name: 'id', kind: 'id', meaning: 'The id of the download.', sql: 's.id' },
    { name: 'clientId', kind: 'id', meaning: 'The client it was done for. See the page clients.', sql: 's.client_id' },
    { name: 'agentInstanceId', kind: 'id', meaning: 'The agent of that client.', sql: 'c.agent_instance_id' },
    { name: 'accountantId', kind: 'id', meaning: 'The accountant of that agent.', sql: 'ai.user_id' },
    { name: 'documentId', kind: 'id', meaning: 'The document of the list the download was started for, when there is one. See the page documents.', sql: 's.client_document_id' },
    { name: 'provider', kind: 'code', meaning: 'The website, for example harel, migdal or israel_tax_authority.', sql: 's.provider' },
    {
      name: 'status',
      kind: 'code',
      meaning: 'delivered = a document was downloaded and stored. failed, expired and cancelled = it ended with no document. Every other status = still running (agreed, wa_intro_sent, logging_in, awaiting_otp, verifying, downloading).',
      sql: 's.status',
    },
    { name: 'taxYear', kind: 'number', meaning: 'The tax year the documents were asked for.', sql: 's.tax_year' },
    { name: 'otpAttempts', kind: 'number', meaning: 'How many one-time codes of the client were tried.', sql: 's.otp_attempts' },
    { name: 'documentKeys', kind: 'code_list', meaning: 'The kinds of documents the download was meant to bring: keys of the document list.', sql: 's.document_keys' },
    {
      name: 'failureCode',
      kind: 'code',
      meaning:
        'Why it ended with no document. Empty when no error is stored. no_documents (the site held no document for the year), details_mismatch (the site refused the login details), otp_rejected (wrong codes too many times), no_credentials (no login is stored for the client), otp_timeout (the client sent no code in time), session_lost (the browser session was lost), other.',
      sql: `CASE
         WHEN s.error IS NULL OR s.error = '' THEN NULL
         WHEN ${startsWith(NO_DOCUMENTS_ERROR_PREFIX)} THEN 'no_documents'
         WHEN ${startsWith(DETAILS_MISMATCH_ERROR_PREFIX)} THEN 'details_mismatch'
         WHEN ${startsWith('otp rejected')} THEN 'otp_rejected'
         WHEN ${startsWith('no portal credentials')} THEN 'no_credentials'
         WHEN ${startsWith('otp not received in time')} THEN 'otp_timeout'
         WHEN ${startsWith('browser session was lost')} OR ${startsWith('worker restarted; browser session lost')} OR ${startsWith('otp submitted after session was lost')} THEN 'session_lost'
         ELSE 'other'
       END`,
    },
    { name: 'createdAt', kind: 'date', meaning: 'When the download was started. The main date of the row.', sql: 's.created_at' },
    { name: 'otpRequestedAt', kind: 'date', meaning: 'When the site asked for a one-time code.', sql: 's.otp_requested_at' },
    { name: 'deliveredAt', kind: 'date', meaning: 'When the document was stored. Empty when none was.', sql: 's.delivered_at' },
    { name: 'updatedAt', kind: 'date', meaning: 'When the status last changed: for a failed download, when it failed.', sql: 's.updated_at' },
  ],
};
