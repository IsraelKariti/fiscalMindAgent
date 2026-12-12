-- 100: the table of files is named after what it holds.
--
-- The table `document_files` holds every file of a client: a file the client
-- sent on WhatsApp, a file the code downloaded from a website, and a part
-- that file splitting cut from a PDF. Many of these files are never tied to
-- an item of the document list (client_documents), so "document files" says
-- too much. This migration renames, and changes no data:
--
--   document_files                             -> client_files
--   llm_calls.document_file_id                 -> llm_calls.client_file_id
--   document_fetch_sessions.document_file_id   -> document_fetch_sessions.client_file_id
--
-- Indexes and constraints follow the new names. Stored values are not
-- touched: a trace step about a file keeps its target type "document_file"
-- in audit_events (that table is append-only).

ALTER TABLE document_files RENAME TO client_files;

ALTER TABLE client_files RENAME CONSTRAINT document_files_pkey TO client_files_pkey;
ALTER TABLE client_files RENAME CONSTRAINT document_files_blob_key_key TO client_files_blob_key_key;
ALTER TABLE client_files RENAME CONSTRAINT document_files_resend_attachment_id_key TO client_files_provider_attachment_id_key;
ALTER TABLE client_files RENAME CONSTRAINT document_files_client_id_fkey TO client_files_client_id_fkey;
ALTER TABLE client_files RENAME CONSTRAINT document_files_client_document_id_fkey TO client_files_client_document_id_fkey;
ALTER TABLE client_files RENAME CONSTRAINT document_files_message_id_fkey TO client_files_message_id_fkey;
ALTER TABLE client_files RENAME CONSTRAINT document_files_parent_file_id_fkey TO client_files_parent_file_id_fkey;

ALTER INDEX document_files_client_id_idx RENAME TO client_files_client_id_idx;
ALTER INDEX document_files_outage_held_idx RENAME TO client_files_outage_held_idx;
ALTER INDEX document_files_parent_file_id_idx RENAME TO client_files_parent_file_id_idx;

ALTER TABLE llm_calls RENAME COLUMN document_file_id TO client_file_id;

ALTER TABLE document_fetch_sessions RENAME COLUMN document_file_id TO client_file_id;
ALTER TABLE document_fetch_sessions RENAME CONSTRAINT document_fetch_sessions_document_file_id_fkey TO document_fetch_sessions_client_file_id_fkey;
