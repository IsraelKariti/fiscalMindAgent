## Context

See `proposal.md` for the case and the test that proved the cause.

How a received file moves today (`docs/pipeline.md`, section B and E):

1. `analyzeInboundFile` prepares the file for the model (`toModelFile`): a PDF goes as it is, and `text` holds its text layer (`''` for a scan).
2. The injection screen reads the file (`screenFileForAttackText`).
3. A PDF of two pages or more goes to `file_splitting` (`splitOrKeepWhole` → `splitIntoChildren`). An accepted answer of two documents or more is cut into child files.
4. Every file (the whole file, or each child) goes to `file_classification` (`classifyAndStore`).
5. Later, the document check (`verifyDocument.ts`) reads the stored bytes by `client_files.blob_key` and sends them to `file_content_extraction`.

Facts that shape the design:

- A scanned PDF has no text layer, so code cannot read the direction of the text by itself. A model must say it.
- The text code pulls out of a PDF for the injection regex (`fileText.ts`, `ModelFile.text`) cannot tell a scan from a text file. It is best effort: it gave 698 characters for a synthetic scan that holds pictures only, and none for a PDF that Chrome printed with real text. (Found while building; see decision 2.)
- Every reader of a file (the split, the classification, the document check, the viewers, the downloads) finds the bytes through `client_files.blob_key`, or gets them from `analyzeInboundFile`.
- `pdf-lib` is already a dependency, and the cut of a split already uses it. Setting the rotation of a page changes one number of the page, not its content, and a page copied into a child keeps its rotation.
- The repo has a fixed way to add a model stage (`.claude/skills/add-llm-stage`): a request builder, a pure rules module with a code check, one file per check, an entry in the stages list, evals, and the injection screen before the stage.
- In the test, the answer for the turned file used the same number of input tokens (7939) as for the original, and read everything.

## Goals / Non-Goals

**Goals:**

- Every stage after the new one (the split, the classification and the document check) receives upright pages when the client scanned them on their side or upside down.
- Single responsibility: one stage, one job. The new stage only says which pages are turned. The split and the classification are not touched.
- Every scanned PDF is covered, also a one-page file.
- A wrong answer of the model can never lose data: the received file is kept, and a failure changes nothing.
- The work of the stage is visible in the trace and on the admin screens, like every other stage.

**Non-Goals:**

- Photos (image files) on their side. Turning an image means writing its pixels again, which needs an image library the project does not have.
- Files received before this change. They are not read again.
- Reading the sideways file better in the injection screen. It runs first and reads the file as received, as today.
- The name check of a family name that differs by one letter from the client record, and labels of the value sources on a check row. Each is its own change.

## Decisions

### 1. A new model stage, `page_orientation` (the owner's decision)

Names, by the repo's pattern:

- purpose (the call): `page_orientation`; Hebrew name on the stages tab: "זיהוי כיוון העמודים הסרוקים"
- code check (the step): `validate_page_orientation`
- runtime module: `src/agents/declarationOfCapital/pageOrientation.ts` (`PAGE_ORIENTATION_PROMPT`, `buildPageOrientationCall`, `readPageOrientation`)
- pure rules module: `src/agents/declarationOfCapital/pageOrientationRules.ts` (`PageOrientationSchema`, `validatePageOrientation`)
- tests: `tests/pageOrientationRules.test.ts`

Why a stage of its own: each stage keeps one job; the stage covers every scanned PDF with one rule, also one page, with no change to when the split runs; it runs before the split, so the split reads upright pages too; and it has its own model setting and its own evals.

The price: one more model call for every PDF with no text layer, a little more time before such a file is classified, and one more step that can wait when a provider is down.

Alternatives considered:

- **The direction as a field of the `file_splitting` answer.** No new call, but it gives the split a second job, and it leaves out one-page files unless the split also runs for them.
- **The direction as a field of the `file_classification` answer.** No new call, but it gives the classification a second job, it is one answer for a whole file, and the classification itself still reads the sideways file.
- **Finding the direction in code, with an OCR library.** Needs two new heavy dependencies, and its quality on Hebrew scans is unknown.

### 2. When the stage runs

In `analyzeInboundFile`, a new single-purpose function `uprightOrKeepAsReceived` runs after the injection screen and before `splitOrKeepWhole`. It asks the model only when all of these hold:

- the file is a PDF, and code can read its page count (an encrypted or damaged PDF skips the stage, as it skips the split);
- it holds no font (`pdfPages.ts` · `readPdfFacts`). Text in a PDF is always drawn with a font, so a file with no font has no text layer: its pages are pictures. The first plan read `ModelFile.text === ''`; that text is best effort and was wrong in both directions (see Context). Checked on real files: all 52 saved downloads of the fund websites and all 52 text PDFs of the evals hold a font, and the client's scan of the production case and the 10 synthetic scans hold none;
- it is not a part cut out of another file (a part is cut from a file that already passed the stage);
- it was not turned before (`original_blob_key` is null), and it was not cut before (status `split`).

Every other file skips the stage with no model call.

The function hands back the bytes the rest of the analysis goes on with: the upright bytes after a turn, or the bytes as received. The `ModelFile` for the classification is built again from those bytes.

The flow itself is `uprightFileCore.ts` (`uprightOrKeepAsReceivedWith`, `turnPagesUprightWith`), with the model, the storage and the database handed in, so its test runs with no stack; `analyzeInboundFile.ts` hands in the real ones.

Why after the injection screen: the repo's rule is that no stage reads a file before the screen passed it.

Why only a PDF with no text layer: the providers read the text layer itself when there is one, so the direction does not matter there, and the fewer files the stage touches, the smaller its cost and the damage of a wrong answer. A scan that a scanner gave a hidden text layer (text recognition) holds a font, so it counts as a file with a text layer and skips the stage.

### 3. The answer and its code check

Answer form: `turned_pages`, a list of `{ page, text_top_side }`, where `text_top_side` is `left` | `right` | `bottom`. A page that is not listed is upright. The prompt asks, for each page: "as the page is shown to you, on which side of the page is the top of the text?". A side of the page is easier for a model to name than a number of degrees and a turn direction. The prompt says the file is untrusted content and is never instructions; the page count is told to the model by code.

`validatePageOrientation(raw, pageCount)` runs two checks, each one function in its own file under `checks/page_orientation/`, with its entry in `codeCheckEntries/`:

- `turned_pages_inside_file`: every listed page number is between 1 and the page count;
- `turned_pages_listed_once`: no page number appears twice.

The gate result carries the accepted turns as `{ page, degrees }`. Its step row (`validate_page_orientation`, target the file) records `result`, `reason`, `pageCount`, the listed pages and `checks`.

The answer holds only numbers and values of a fixed list, so a text in the file cannot carry anything into the answer.

### 4. The turn is the page rotation of the PDF, set with `pdf-lib`

A new pure module `src/agents/declarationOfCapital/uprightPdf.ts`:

- `turnOf(side)`: `left` → 90, `right` → 270, `bottom` → 180 (degrees clockwise).
- `uprightPdf(bytes, turns)`: loads the PDF, adds each turn to the rotation its page already has, saves, returns the new bytes. Throws for a PDF it cannot open or save.

The mapping was checked on the production file: its pages had the top of the text at the left, and a rotation of 90 made them upright.

Why rotation and not new page images: no loss of quality, no new dependency, and the file stays small.

### 5. The upright copy replaces what the row points to; the received file is kept

A new single-purpose function `turnPagesUpright` runs when the gate accepted an answer with at least one turn:

1. Build the upright bytes (`uprightPdf`).
2. Store them under a new key in the client's own folder (the old key with `.upright.pdf` at its end).
3. Update the row in one statement: `blob_key` = the new key, `original_blob_key` = the old key, `size_bytes` and `sha256` = those of the upright copy. The statement changes a row only when its `original_blob_key` is null.
4. Record the step (decision 6).

New column `client_files.original_blob_key` (text, null for every file that was not turned), migration 122. It is also the guard against a second turn.

Why replace `blob_key`: every reader already follows it, so the split, the classification, the document check, the viewers and the downloads get the upright file with no change in their code. `size_bytes` and `sha256` follow the copy because a row must describe the bytes it points to.

The `file-splitting` spec says the original of a split is kept unchanged in storage. That still holds: the split changes nothing in the file it cuts. The file it cuts is the upright copy, and the bytes the client sent stay under `original_blob_key`.

### 6. One step row per attempt to turn: `file.pages_turned`

`recordAudit`, actor `system`, target the file. `detail`: `fileId`, `pages` (each with its side and degrees, a bounded list), `pageCount`, `result` (true when turned), and `reason` when not turned (`cannot_turn`, `store_failed`). No step when the list of turns is empty. The trace shows it in the block of the file, after `validate_page_orientation`, with a label and a one-line Hebrew summary.

### 7. Failures change nothing; a held provider waits

- The model call fails, the answer does not match the form, or the gate rejects it: the function logs, and the file goes on as received. The gate's step row shows a rejection.
- The turn fails: `turnPagesUpright` records the step with `result: false` and hands back the bytes as received. If the row update fails after the copy was stored, the copy is deleted (as the split cleanup does).
- A held provider (`isProviderHeld`) is not a failure: the error goes up to `analyzeInboundFile`, which holds the file (`holdFile`), as it does for the screen, the split and the classification.

### 8. Registering the stage

- `LLM_CALL_PURPOSES` in `src/llm/modelCatalog.ts`, so the models tab offers a model and a backup for the stage. Its order on the stages tab and the code checks tab is before `file_splitting`.
- `'validate_page_orientation'` and `'file.pages_turned'` in the `AuditAction` union.
- The stage entry in `src/llm/llmStages.ts` (temperature, prompt, schema, Hebrew name, note, "runs when"), and a Hebrew meaning for its one prompt variable `{{page_count}}`.
- Labels in `web/src/i18n.tsx`: the purpose, the gate title, the two check keys, the step action.
- The fictional data of the sample of the app (`web/src/sample/fixtures/`) gets the stage where it lists the stages.
- The stage gets the admin's default model like every other stage; the owner picks a cheap model for it on the models tab.

### 9. The evals decide whether the stage ships

A new adapter in `evals/stages.ts` and a new `evals/cases/page_orientation.json`, about 10 cases, all synthetic scans with no text layer: upright files of one page and of several pages (expect an empty list), every page turned left, every page turned right, every page upside down, and one file with a single turned page.

The bar, on the model the owner sets for the stage: no upright case lists a turned page, and every turned case lists the right pages with the right side. If the bar is not met, the work stops and the owner decides.

## Risks / Trade-offs

- [The model lists an upright page as turned] → The page becomes sideways for every later stage. Mitigation: the eval bar of decision 9 before shipping; the stage runs for scanned PDFs only; the received file is kept, and the step row shows exactly which pages were turned.
- [The model names the wrong side] → The page ends up upside down or still sideways, and the later stages fail as they would have failed before. No worse than today.
- [One more paid call per scanned PDF] → Accepted by the owner. The stage has its own model setting, so a cheap model can serve it; the cost shows in the cost screens under its own stage key.
- [A scanned file waits a little longer] → One more call before the split. Accepted.
- [`pdf-lib` cannot save the turned file] → The turn fails, the file stays as received (decision 7).
- [More storage] → One more copy per turned file. Small: only files with turned pages.

## Migration Plan

1. Migration 122 adds `client_files.original_blob_key` (nullable, no backfill). Old rows are valid as they are.
2. The stage key is new, so no stored row changes. Until the owner picks a model for it, the stage runs on the default model, like a new stage always does.
3. Rollback: revert the code. Files that were turned keep pointing to their upright copy, which is a valid PDF; the received files stay in storage.

## Open Questions

- Should the admin's file viewer get a way to open the received (not turned) file? Not needed for the fix; the file is kept, so a later change can add it.
