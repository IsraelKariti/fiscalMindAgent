-- 098: the table of messages is named after what it holds.
--
-- The table `emails` holds every message of a conversation, and today almost
-- all of them are WhatsApp messages. The name dates from the time the app
-- only sent email. This migration renames, and changes no data:
--
--   emails                         -> messages
--   messages.message_id            -> messages.provider_message_id
--     (the provider's own id: the Twilio MessageSid, or the RFC 5322
--      Message-ID of an email. "message id" now always means messages.id.)
--   document_files.email_id        -> document_files.message_id
--     (the message a file came with; same name as client_answers.message_id)
--
-- Indexes and constraints follow the new names. Stored values are not
-- touched: the queue name "send_email" and the job ids
-- "send_email:<clientId>:<messageId>" in scheduled_jobs.bullmq_job_id stay,
-- so sends that already wait in the queue are still found.

ALTER TABLE emails RENAME TO messages;
ALTER TABLE messages RENAME COLUMN message_id TO provider_message_id;

ALTER TABLE messages RENAME CONSTRAINT emails_pkey TO messages_pkey;
ALTER TABLE messages RENAME CONSTRAINT emails_client_id_fkey TO messages_client_id_fkey;
ALTER TABLE messages RENAME CONSTRAINT emails_client_message_id_key TO messages_client_provider_message_id_key;
ALTER TABLE messages RENAME CONSTRAINT emails_channel_check TO messages_channel_check;
ALTER TABLE messages RENAME CONSTRAINT emails_direction_check TO messages_direction_check;
ALTER TABLE messages RENAME CONSTRAINT emails_discard_reason_check TO messages_discard_reason_check;
ALTER TABLE messages RENAME CONSTRAINT emails_plan_trigger_check TO messages_plan_trigger_check;
ALTER TABLE messages RENAME CONSTRAINT emails_review_status_check TO messages_review_status_check;
ALTER TABLE messages RENAME CONSTRAINT emails_status_valid TO messages_status_valid;

ALTER INDEX emails_client_id_idx RENAME TO messages_client_id_idx;
ALTER INDEX emails_discarded_idx RENAME TO messages_discarded_idx;
ALTER INDEX emails_review_pending_idx RENAME TO messages_review_pending_idx;
ALTER INDEX emails_screen_pending_idx RENAME TO messages_screen_pending_idx;

ALTER TABLE document_files RENAME COLUMN email_id TO message_id;
ALTER TABLE document_files RENAME CONSTRAINT document_files_email_id_fkey TO document_files_message_id_fkey;
