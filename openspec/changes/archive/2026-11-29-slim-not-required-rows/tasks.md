## 1. Baseline

- [x] 1.1 Run the planner evals on the current code with the `run-evals` skill and keep the result as the baseline; verify the run file exists and note which cases fail today

## 2. Section text

- [x] 2.1 In `buildDocumentsSection` (`src/agents/declarationOfCapital/prompt.ts`), print a `not_required` row as id, name and status only, with no description and no extras; verify with the new test in 3.1
- [x] 2.2 In `src/agents/declarationOfCapital/prompt.md`, in the paragraph that describes the list, add that a `not_required` row shows the name and the status only; verify that the prompt fixture test passes (update the fixture if it stores this paragraph)

## 3. Tests

- [x] 3.1 Add `tests/documentsSection.test.ts`: a `not_required` row with a stored description and a catalog type prints no description and no "דרישות הסוג"; a `not_required` row with a drifted description prints neither; a `pending` row with a drifted description still prints both; verify `npm test` passes
- [x] 3.2 Run `npm run typecheck` and verify it passes

## 4. Check the effect

- [x] 4.1 Run the planner evals again and compare with the baseline from 1.1; verify no case that passed before now fails, and report any case that changed
- [x] 4.2 Build the query for a local client that has `not_required` rows and verify the rows are one short line each and the section is shorter than before (report both sizes)

## 5. Docs

- [x] 5.1 Update `docs/agents.md` where it describes the REQUIRED DOCUMENTS section, so it says a `not_required` row shows only id, name and status; verify the text matches the code
