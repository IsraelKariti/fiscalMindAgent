## Why

A client scanned a purchase contract with every page turned on its side. The document check could not read it: the `file_content_extraction` call answered `legible: false` and an empty `parties` list, so the check `subject` failed with "the owner's name does not appear in the document", and the agent asked the client for other papers in place of a contract that was in fact fine.

A test on production data proved the cause (2027-01-01, call `10c001e0`, file `106f4e5b`, 5 scanned pages with no text layer). The same request, to the same model, with the same file and only the pages turned upright, answered `legible: true`, all 5 people with their roles and id numbers, and the full address.

## What Changes

- A new model stage, `page_orientation`, with one job: it names the pages of a scanned PDF whose text is not upright, each with the side of the page where the top of the text is (`left`, `right` or `bottom`).
- The stage runs for every PDF that has no text layer, also a one-page file, after the injection screen and before `file_splitting`. Every other file skips it with no model call.
- A new code check, `validate_page_orientation`, checks the answer: every page number is inside the file, and no page appears twice.
- After the check accepts the answer, code turns the named pages upright and stores the upright copy. That copy becomes the file the system uses, so `file_splitting`, `file_classification`, the document check, the file viewers and the downloads all get upright pages. The file as the client sent it is kept in storage.
- The turn is one new step row in the trace of the file (`file.pages_turned`). It says which pages were turned and which way, or why the turn did not happen.
- Nothing changes in `file_splitting`, in `file_classification` or in the document check. Each stage keeps its one job.
- The admin screens show the new stage like every other stage: a card on the stages tab, a group on the code checks tab, and a row on the models tab.
- Files the change does not touch: a PDF with a text layer, an image, a spreadsheet, and a file that was already turned once.

## Capabilities

### New Capabilities
- `upright-scanned-pages`: the page orientation stage (when it runs, what it answers, how code checks the answer), how code turns the pages upright and keeps the received file, and how the trace shows the turn.

### Modified Capabilities
- `admin-agent-type-page`: the stages tab and the code checks tab list the stages by name and by count. Both lists get the new stage `page_orientation`, before `file_splitting`.

## Impact

- Code: two new modules for the stage (`pageOrientation.ts`, `pageOrientationRules.ts`) and two check files under `checks/page_orientation/`, a new pure module that turns pages of a PDF, `analyzeInboundFile.ts` (the new step between the screen and the split), `src/db/queries/clientFiles.ts`, `src/audit/audit.ts`, `src/llm/modelCatalog.ts`, `src/llm/llmStages.ts`.
- Both agent types: the annual report agent runs on the same engine, so it gets the same stage.
- Database: one new column on `client_files` for the storage key of a file as it was received (migration 122).
- Storage: one more stored copy per turned file, under the client's own folder.
- Admin screen: the new stage on the stages tab, the code checks tab and the models tab; its call row, its check row and the turn step in the trace of a file.
- Evals: a new set of cases for the stage, with upright scans and scans turned left, right and upside down. The run is paid and needs the owner's yes.
- Cost: one more model call for every PDF that has no text layer. The stage has its own model setting, so it can run on a cheap model.
- Time: one more model call before a scanned file is split and classified.
- Not in this change: photos (images) that are on their side, files received before the change, the one-letter difference between a printed family name and the name in the client record, and labels of the value sources on a check row.
