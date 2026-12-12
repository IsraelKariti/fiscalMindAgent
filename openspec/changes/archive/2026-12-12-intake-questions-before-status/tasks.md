## 1. Baseline (owner's decision)

- [x] 1.1 Ask the owner whether to run the planner evals of the annual report agent before the move (about $15). If yes, run them with the `run-evals` skill and keep the scores of the 12 annual report cases; verify the report lists all 12. If no, tick this task with a note that the baseline was skipped.
  - Note (2026-12-12): the owner decided not to run the evals. The baseline was skipped.

## 2. Move the section

- [x] 2.1 In `PLANNER_INPUT_LAYOUT` (`src/agents/declarationOfCapital/prompt.ts`), move the `INTAKE_QUESTIONS_SECTION` entry to directly after the client identity entry and before the intake status entry, and extend its `presentWhen` note (Hebrew) to say that the answers stop changing once every question is answered, so the block stands before the status and the document list. Verify with `npm run typecheck`.
- [x] 2.2 Add an assertion to `tests/plannerInputLayout.test.ts`: the stable sections of the annual report agent are, in order, CLIENT IDENTITY, INTAKE QUESTIONS AND ANSWERS, INTAKE STATUS, TEAM QUESTIONS, REQUIRED DOCUMENTS, WEBSITE DOWNLOADS, and the stable sections of the capital agent are unchanged. Verify the new assertion passes.
- [x] 2.3 Regenerate the pinned fixtures with `UPDATE_PLANNER_INPUT_PINS=1` on `tests/plannerInputLayout.test.ts`. Verify with `git diff --stat tests/fixtures/plannerInput` that only `annualReport-input.txt` and `annualReport-blocks.json` changed, and that the input diff shows only the questions section moving.
- [x] 2.4 Run the full test suite (`npm test`) and verify it passes.

## 3. Docs

- [x] 3.1 In `docs/pipeline.md`, change the row of `buildIntakeQuestionsSection` from "placed after the documents section" to "placed directly after CLIENT IDENTITY, before INTAKE STATUS". Verify no other doc states the old place: `grep -rn "after the documents section" docs`.

## 4. Check the behavior (owner's decision)

- [x] 4.1 If the baseline of 1.1 was run, run the planner evals of the annual report agent again and compare the 12 cases with the baseline; verify no case that passed before now fails, or report each one that does. If the baseline was skipped, tick this task with that note.
  - Note (2026-12-12): skipped, because the baseline of 1.1 was not run (owner's decision).
- [x] 4.2 Commit and push per the Git workflow in `CLAUDE.md`; verify `git status` is clean for the files of this change.
