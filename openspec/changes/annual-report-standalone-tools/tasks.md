## 1. Tools and their checks

- [x] 1.1 Create `src/agents/annualReport/tools/` with the tool type (`name`, `sharedName`, `description`, `params`, `endsRun`, `check`) and the read-only `view` the checks get; verify with `npm run typecheck`.
- [x] 1.2 Write `add_required_document_to_client_list` with its check: open line, not-required line, type that already has documents, one-document types, quote, self-evident file, name length, double name; verify with a unit test for every accepted and refused case of the spec.
- [x] 1.3 Write `mark_document_type_as_not_required` and `remove_document_from_client_list` with their checks; verify with a unit test for every refusal, and that the refusal on a waiting document names the remove tool.
- [x] 1.4 Write `attach_received_file_to_required_document` and `mark_document_as_received_outside_whatsapp` with their checks from their own parameters; verify with unit tests that one attach call is enough to collect a document.
- [x] 1.5 Move the other twelve tools into the folder with their new names, on the existing judges; make every refusal text use the name the model called; verify with a test that no refusal of this type holds a shared name that is not offered.
- [x] 1.6 Replace `ANNUAL_REPORT_TOOLS` with the new list in the profile; verify with a test for the seventeen names, their order, the 64-character limit and the flat parameters, and that `tests/capitalPins.test.ts` passes without new fixtures.

## 2. Running a step

- [x] 2.1 Write the pure function that orders the calls of a step and refuses an ending call that is not alone; verify with unit tests: message beside an accepted call, beside a refused call, beside an unknown tool, two ending calls, one ending call alone.
- [x] 2.2 Add `stepRunner` to the profile and write `runStandaloneStep` in `src/agents/declarationOfCapital/standaloneStep.ts`: each call judged on the state after the call before it, and answered with its own result; verify with a database test that two additions on one open line work in one step and in two steps.
- [x] 2.3 Run the files of a step as one group with one check batch, and answer each call with its own outcome; verify with a database test for three files of three companies on one line.
- [x] 2.4 Verify with a database test that a message beside a rejected file stores no draft and schedules nothing, and that the message of the next step is scheduled.
- [x] 2.5 Write `nextStepHints` for the four cases and add its line to the result text; verify with a unit test for every scenario of "A result names the next step", and that a plain result has no extra line.
- [x] 2.6 Add `maxSteps` to the profile (12 and 50) and `maxTurns` to the call spec and the call record; renew the drafting stamp after every step; verify with a loop test at 50 steps and a test that the limit is at least questions + document types + 5.

## 3. Trace and admin screens

- [x] 3.1 Add the new step names to `src/audit/audit.ts`, the labels, icons and summaries in `web/src/`, and the draft match in `src/api/llmAdmin.ts`, beside the old names; verify with a test that every name of both tool lists has an action type, a label and an icon.
- [x] 3.2 Show the step limit of the type on the call modal and the LLM stages page; verify both types in the local browser.
- [x] 3.3 Check an annual report client in the local browser that has old and new steps: labels, details, discarded draft toggle, names beside ids in the call modal.

## 4. Instructions

- [x] 4.1 Rewrite `action_1_clarify`, `action_1b_update_list` and `action_2_statuses` around the new tools (one call per document, one call per line that is not needed, one call per file); verify with the prompt section tests.
- [x] 4.2 State the "ending call alone" rule in `action_3_end_run`, `reply_contract` and `refused_call`, say that a result may name the next step, and put the new names in the other section files and in `questions.ts`; verify with a test that no text of the annual report's request holds a tool name that is not offered.
- [x] 4.3 Take the tool names in the input texts of `prompt.ts` from the profile's tool list; verify that the capital declaration's input tests pass unchanged.

## 5. AI tests

- [x] 5.1 Write the executor for annual report cases in `evals/stages.ts` on the real checks, with the list changes held in memory and the file check answered by the case; verify with a unit test that a refused call stays refused, that an added document is seen by the next step, and that the results hold the same next-step lines as the live system.
- [x] 5.2 Judge annual report cases on the end state, count corrected refusals, and move the cases `ar_01` to `ar_20` to the new names; verify by judging hand-written call lists, without a model call.
- [x] 5.3 Add cases: two employers in one message; a "no" that settles three lines; a correction from "no" to "yes"; a rejected file; a client who answers ten questions in one message; a reminder for a date that is refused first.
- [x] 5.4 Ask the user before running the paid AI tests of the annual report planner with the configured model; done when the user agreed and the result was reported, or the user decided to skip it. (2026-12-16: the user decided to skip it.)

## 6. Documents and final checks

- [x] 6.1 Update `docs/agents.md`, `docs/pipeline.md` (the new step runner and its named functions) and the tool names in `CLAUDE.md` where they are about this type; verify that both documents name `standaloneStep.ts`.
- [x] 6.2 Run `npm run typecheck`, `npm test` and `npm run test:db`; verify they pass (the known failure about the answers tab in `tests/annualReportDb.test.ts` is older than this change).
- [ ] 6.3 Owner, with an admin test client on the local dev stack: answer "I worked at two employers and did not donate", send one file, and check the list, the trace and the single reply.
- [ ] 6.4 Archive after `annual-report-weekly-reminders` is archived, and sync the rules into `openspec/specs/`.
