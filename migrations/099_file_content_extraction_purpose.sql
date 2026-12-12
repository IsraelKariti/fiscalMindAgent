-- LLM stage purpose renamed: extract_document -> file_content_extraction
-- (openspec `rename-extract-document-step`). The old name was misleading: the
-- stage does not extract a document, it reads one file and returns the content
-- of that file as fields. The new name follows its sibling stages
-- file_classification and file_splitting.
-- As in 056 and 074, the name is stored in two places: every llm_calls.purpose
-- row, and the model setting keys of each agent type
-- (app_settings 'llm_model:<agent type>:<purpose>' and
-- 'llm_backup_model:<agent type>:<purpose>', migration 097).
-- audit_events is append-only (its trigger refuses UPDATE): a trace step
-- stored before this migration keeps the old name in its detail.

UPDATE llm_calls SET purpose = 'file_content_extraction' WHERE purpose = 'extract_document';

UPDATE app_settings
SET key = left(key, length(key) - length('extract_document')) || 'file_content_extraction'
WHERE (key LIKE 'llm\_model:%' OR key LIKE 'llm\_backup\_model:%')
  AND key LIKE '%:extract\_document';
