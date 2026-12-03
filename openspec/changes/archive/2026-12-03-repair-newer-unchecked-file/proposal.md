## Why

The admin repair skips a row that already carries a rejection, even when a newer file was attached to it afterwards and never checked. Production case (client `ad0a61f4`, row `3a8d5bc9`): on 2026-12-02 a short Harel annual report was rejected ("המסמך אינו כולל את "אישור מס להצהרת הון""); on 2026-12-03 the client sent the real tax certificate, the old `tie_file` attached it three times without a check, and the repair skipped the row because it had a check result. The row still shows yesterday's error over today's file.

The same row shows a second fault: every tie appended the company again, so the row is now named "… — בזק בינלאומי בע"מ — הראל — הראל — הראל". The name holds the employer "בזק בינלאומי", which code reads as the bank "הבינלאומי"; a name with two companies counts as "names no company", so the company is appended on every tie, forever. Any client employed by a bank or an insurer hits this.

## What Changes

- The repair also takes a `pending` row whose last check rejected a file, when at least one usable file attached to the row arrived after that check. Only those newer files are checked; the file already rejected is never checked again.
- A row left `collected` by an interrupted repair with its earlier rejection still on it is taken again on the next press.
- When the check of such a row cannot run, the row goes back to `pending` with its earlier rejection kept (today the "put back" step only handles rows with no result).
- The preview count on the settings page includes these rows. No new UI.
- The company step of the per-company split never appends a company the item's name already names, also when the name names a second company (for example inside the employer). The same guard applies to the label of a matched child file.
- A one-time database migration removes the repeated trailing parts from existing row names and file labels ("… — הראל — הראל — הראל" → "… — הראל").

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tied-rows-repair`: the requirements "Which rows the repair takes" and "The repair runs the normal document check" change — a rejected row with a newer unchecked file becomes a candidate, only the newer files are checked, and a check that could not run keeps the earlier rejection.
- `unlisted-files`: a new requirement — a company is never appended to an item name that already names it, and existing repeated names are cleaned once.

## Impact

- `src/agents/declarationOfCapital/tiedRowsRepairRules.ts` (`repairTargets`), `tiedRowsRepairCore.ts` (`repairOneRow`), `tiedRowsRepair.ts` (the wiring of the "put back" step).
- `src/db/queries/clients.ts` (`listOpenWithUncheckedTiedRows`), `src/db/queries/clientDocuments.ts` (`revertUncheckedToPending`).
- `src/agents/declarationOfCapital/institutions.ts` (a new "all companies a text names" helper), `companySplit.ts` (`planCompanySplit`), `splitChildNames.ts` (`companySuffixedName`).
- New migration `migrations/088_*.sql` (name cleanup; data only, no schema change).
- Tests: `tests/tiedRowsRepairRules.test.ts`, `tests/tiedRowsRepair.test.ts`, `tests/companySplit.test.ts`, `tests/splitChildNames.test.ts`, `tests/institutions.test.ts`.
- `docs/pipeline.md` (the repair's row rule).
- No planner prompt change, no new LLM call, no API change. After the production deploy the owner presses the repair once more.
