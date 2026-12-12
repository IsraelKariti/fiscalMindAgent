## 1. Rename the block

- [x] 1.1 In `src/agents/declarationOfCapital/prompt.ts`, set `PLATFORM_SECTIONS.teamQuestions` to `QUESTIONS TO THE TEAM` and add to its comment that the block was named TEAM QUESTIONS before this change (with the date). Keep the key and every function name. Verify with `npm run typecheck`.
- [x] 1.2 Use the new name in the description of `ask_team` in `src/agents/declarationOfCapital/decisionTools.ts` and in the instruction files that write the name by hand: `src/agents/declarationOfCapital/prompt/action_2b_ask_team.md` (two places), `src/agents/annualReport/prompt/action_2b_ask_team.md` (two places), `src/agents/annualReport/prompt/action_1_clarify.md` (one place). Verify that a search for `TEAM QUESTIONS` under `src/` finds only the comment of 1.1.
- [x] 1.3 In `web/src/components/querySections.ts`, add a card rule row for `QUESTIONS TO THE TEAM` (the same rule as the old name) and mark the row of `TEAM QUESTIONS` as the name of calls stored before this change. Verify with `npx tsc -p web --noEmit`.
- [x] 1.4 In `tests/querySectionItems.test.ts`, keep the two cases that feed the real builder (they now run under the new name; rename their titles) and add one case with a section text under the old name `TEAM QUESTIONS` that still gives one card per question. In `tests/teamQuestionsSection.test.ts`, expect the section to start with `--- QUESTIONS TO THE TEAM`. Verify both test files pass.

## 2. Move the two blocks

- [x] 2.1 In `PLANNER_INPUT_LAYOUT` (`src/agents/declarationOfCapital/prompt.ts`), order the stable entries as: client identity, intake questions and answers, required documents, intake status, website downloads, questions to the team. Extend the Hebrew `presentWhen` notes: the intake status note says it is a summary of the two lists and so stands after both; the team questions note says it is a separate topic and so stands last among the stable sections; the intake questions note says it stands before the document list (it no longer names the status). Update the code comments in `buildPrompt` that name the last stable section. Verify with `npm run typecheck`.
- [x] 2.2 In `tests/plannerInputLayout.test.ts`, change the assertion on the stable sections to the new order for both agent types (annual report: CLIENT IDENTITY, INTAKE QUESTIONS AND ANSWERS, REQUIRED DOCUMENTS, INTAKE STATUS, WEBSITE DOWNLOADS, QUESTIONS TO THE TEAM; capital declaration: the same without the intake questions), change the assertion on the last stable entry of the layout from WEBSITE DOWNLOADS to QUESTIONS TO THE TEAM, and update the comment above them to name this change. Verify the assertions pass. Found while building: `tests/plannerMessageCaching.test.ts` and `tests/agentTypeDescription.test.ts` also state the old order and the block that carries the cache mark; both are updated the same way.

## 3. Pinned requests

- [x] 3.1 Regenerate the planner input pins with `UPDATE_PLANNER_INPUT_PINS=1` on `tests/plannerInputLayout.test.ts` and the capital pins with `UPDATE_CAPITAL_PINS=1` on `tests/capitalPins.test.ts`. Replace the name in `tests/fixtures/systemPrompt/annual_report_assistant.txt` and `declaration_of_capital.txt`. Verify with `git diff tests/fixtures` that the only differences are the new name, the two moved sections and the block cuts that follow from the move.
- [x] 3.2 Run the full test suite (`npm test`) and verify it passes. `tests/cacheBlockMap.test.ts` keeps its case with the old name (an older stored call) unchanged.

## 4. Docs

- [x] 4.1 In `docs/agents.md`, use the new name in the team questions paragraph and write the new order in the list of the stable sections (it also misses INTAKE QUESTIONS AND ANSWERS today). In `docs/pipeline.md`, use the new name in the row of `buildTeamQuestionsSection` and change the row of `buildIntakeQuestionsSection` from "placed directly after CLIENT IDENTITY, before INTAKE STATUS" to "placed directly after CLIENT IDENTITY, before REQUIRED DOCUMENTS". Verify that a search for `TEAM QUESTIONS` under `docs/` finds nothing.
- [x] 4.2 Use the new name in `evals/README.md`, in the comment of `team_questions` in `evals/stages.ts`, and in the notes of the two planner cases in `evals/cases/planner.json`. Leave `evals/data/` and `evals/results/` as they are. Do not run the evals (the owner's decision). Verify with `npm run typecheck`.

## 5. Check and commit

- [x] 5.1 Open the prompt tab of both agent types on the local site (headless browser, as the local UI check does) and verify the input cards show, in order, INTAKE QUESTIONS AND ANSWERS (annual report only), REQUIRED DOCUMENTS, INTAKE STATUS, WEBSITE DOWNLOADS, QUESTIONS TO THE TEAM, and that no card is named TEAM QUESTIONS. If the dev stack is not running, ask the owner to start it.
  - Note (2026-12-12): checked with a headless browser on the running dev stack. Both agent types show the new order, no card is named TEAM QUESTIONS, and the third cache mark stands after QUESTIONS TO THE TEAM.
- [x] 5.2 Commit and push per the Git workflow in `CLAUDE.md`; verify `git status` is clean for the files of this change.
