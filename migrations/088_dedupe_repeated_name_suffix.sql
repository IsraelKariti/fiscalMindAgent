-- One-time cleanup of names that carry the same ending several times
-- (openspec change `repair-newer-unchecked-file`, capability `unlisted-files`).
--
-- A list item whose name named two companies — the fund's own and an employer
-- that is a bank or an insurer, e.g. "קופת גמל הראל … — בזק בינלאומי בע"מ" —
-- was read as naming no company, so every planner tie appended the file's
-- company again: "… — הראל — הראל — הראל". The code no longer does that; this
-- removes the repeats that are already stored.
--
-- Where the last " — " part of a name repeats the part before it exactly, the
-- repeats are removed and the part stays once. Nothing else changes: a name
-- whose parts differ ("… — מיטב — פרייסמנס בע"מ") does not match. Running the
-- statements again changes nothing.
--
-- Data only, no schema change. Names inside old trace steps are not touched.
UPDATE client_documents
SET name = regexp_replace(name, '( — [^—]+)(\1)+$', '\1'), updated_at = now()
WHERE name ~ '( — [^—]+)(\1)+$';

UPDATE document_files
SET label = regexp_replace(label, '( — [^—]+)(\1)+$', '\1')
WHERE label ~ '( — [^—]+)(\1)+$';
