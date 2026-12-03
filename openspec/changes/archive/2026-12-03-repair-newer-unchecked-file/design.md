## Context

See proposal.md for the production case. What the code does today:

- `repairTargets` (tiedRowsRepairRules.ts) drops every row whose `verification` is not null. The coarse SQL filter `listOpenWithUncheckedTiedRows` does the same.
- A rejection record holds `passed: false`, `file_id` (the one file the check rejected), `verified_at`, `attempts`, `reasons`. A row handed to the accountant also has `stalled: true` and stays `collected`.
- Since commit 2b6eed4 a planner `tie_file` of a new file to a rejected row checks it at once. So the rows this change repairs are only the ones the old tie left behind; no new ones appear.
- `revertUncheckedToPending` moves a `collected` row back only when `verification IS NULL`.
- `identifyInstitution(text)` returns a company only when the text names exactly one table company. `planCompanySplit` and `companySuffixedName` read `null` as "the item names no company" and append " — <company>". The alias "בינלאומי" of the First International Bank matches the employer "בזק בינלאומי", so the row's name names two companies, before and after the append.

## Goals / Non-Goals

**Goals:**
- One more press of the repair checks every newer file that sits on a rejected row.
- The repair stays safe to press many times: a row is taken at most once per newer file.
- A tie never makes a name longer when the name already names the file's company.

**Non-Goals:**
- A file that arrived before the row's last check and was moved to the row later. Code cannot tell that it was never checked for this row; such a row stays for the planner or the accountant.
- Reading an employer as an employer and not as a company in every place (the tie gate `compareCompanies`, `employerBaseName`). Only the append is fixed here.
- Rewriting names in old trace steps. The cleanup touches the live names only.
- Any change to the planner, its prompt, or the normal document check.

## Decisions

**1. "Newer" means the file's `created_at` is after the record's `verified_at`.**
The alternative was "any attached file that is not the record's `file_id`". The record keeps only the last rejected file. With two rejected files on one row, each press would check the other one again and add a failed attempt until the row is handed to the accountant. The time rule ends by itself: after the repair's check, `verified_at` is now and no file is newer.

**2. The rule lives in `repairTargets`, as a second case.**
A row passes when `verification === null` (today's case), or when `verification.passed === false`, `verification.stalled !== true`, `verification.verified_at` parses, and at least one evidence file is newer. For the second case the evidence list is cut to the newer files before the newest-first sort. `passed === false` keeps accountant-reopened rows out (they carry a passed result). Status `collected` is accepted for both cases, as today, so an interrupted run is finished by the next press. In normal flow a `collected` row with a not-stalled rejection does not exist, so this takes nothing else.

**3. The "put back" step restores the row as the repair found it.**
`repairOneRow` reads the row before `markCollected` and passes the earlier `verified_at` (or null) to the revert. The revert's guard becomes: `status = 'collected'` and the row's check result is still that one (`verification IS NULL`, or the same `verified_at` and not stalled). The row's `verification` column is not written, so the earlier rejection and attempt count stay. If the check wrote a new result (reopened, stalled), the guard does not match and nothing moves. Alternative considered: a second revert function for rejected rows — rejected, because one guarded statement covers both and keeps one named step.

**4. The coarse SQL filter gets the same second case.**
`listOpenWithUncheckedTiedRows` adds: `d.verification->>'passed' = 'false'`, not stalled, and `f.created_at > (d.verification->>'verified_at')::timestamptz`. It stays a coarse filter; `repairTargets` decides.

**5. A new pure helper returns all companies a text names.**
`institutionsNamedIn(text, table)` in institutions.ts returns the distinct keys of the outer hits; `identifyInstitution` becomes "the only one, else null" on top of it, with no behavior change. In `planCompanySplit` stage 1, when the item's company is `null` but the file's company is in `institutionsNamedIn(doc.name)`, the pair stays on the head with no rename and the head's company is set to that key. `companySuffixedName` returns the name unchanged in the same case. Alternative considered: strip the employer part from the name before the lookup — rejected, because a renamed head row does not store its employer, so code cannot find that part reliably.

**6. The cleanup is a SQL migration.**
`migrations/088_dedupe_repeated_name_suffix.sql` updates `client_documents.name` and `document_files.label` with `regexp_replace(col, '( — [^—]+)(\1)+$', '\1')`, only on rows the pattern matches. It is safe to run twice. It runs in the production deploy flow like every migration.

## Risks / Trade-offs

- [A failed check on a rejected row adds an attempt; the third failure hands the row to the accountant and sends the usual problem email] → This is the normal check's rule and the existing spec already allows that one email. The preview shows the row count before the press.
- [A file's `created_at` is the time the file row was stored; a split child is stored a little after the client sent the PDF] → Later is safe: it can only make a file count as newer when it really arrived after the check.
- [A name cut at 150 characters with "…" may hold a half repeat the cleanup pattern misses] → Accepted; such a row keeps its name and the new guard stops further growth.
- [The cleanup leaves one " — הראל" on a name that already had "הראל" inside it] → Accepted; removing it would need a per-row judgement.

## Migration Plan

1. Deploy (the migration runs in the deploy flow).
2. The owner opens `#/settings`, reads the preview, and presses the repair once.
3. Rollback: revert the commit. The migration only shortened names; nothing needs undoing.
