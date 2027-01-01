-- Scanned pages that are on their side are turned upright (openspec
-- `upright-scanned-pages`). The upright copy becomes the file the system uses:
-- `client_files.blob_key` points to it, and `size_bytes` and `sha256` describe
-- it. The file as the client sent it is kept in storage, and this column says
-- where.
--
-- NULL for every file that was not turned, so no old row changes. A file whose
-- column is set is not turned again.
ALTER TABLE client_files ADD COLUMN original_blob_key TEXT;
