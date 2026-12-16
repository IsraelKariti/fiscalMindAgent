## Context

See proposal.md for the reasons. The facts that shape the design:

- Both collector agents run on one engine in `src/agents/declarationOfCapital/`, with one `CollectorProfile` per type. `executeTurn` in `plan.ts` runs the calls of one step for both types.
- The checks of the list tools and of file ties go through the old one-answer form: `checklistUnits` groups calls, `assembleCalls` rebuilds the form, `normalizeChanges` judges it. The checks of `set_company`, `ask_team`, `document_fetch`, the reminder tools, `record_answer` and the ending tools already read their own parameters (`decisionJudge.ts`).
- `resolveRequired` in `src/db/queries/clientDocuments.ts` turns an open or not-required line into the first document; `addInstances` adds a line beside a settled one. Both check the line's status in the database.
- The capital declaration's instructions and tools are pinned by `tests/capitalPins.test.ts`.
- The tool name is also the stored name of the trace step (`audit_events.action`).
- The change `annual-report-weekly-reminders` is built but not archived. Its tool list is the starting point here.

## Goals / Non-Goals

**Goals:**
- One file per annual report tool, holding its name, description, parameters and its own check.
- The old one-answer form is not used for this type.
- The database writes, the file check and the message scheduling are the same code for both types.

**Non-Goals:**
- No change to the capital declaration agent: not its tools, instructions, step runner or AI tests.
- No new database table or column, and no rewrite of stored steps.
- No change to the rules themselves (evidence, window, templates, completion), except the four named in the proposal: each call alone, ending call alone, no double document, 50 steps.
- No setting on the provider that forbids several calls in one step.

## Decisions

1. **A tool is one object: definition and check together.** `src/agents/annualReport/tools/<tool>.ts` exports `{ name, sharedName, description, params, endsRun, check(args, view) }`. `view` is the read-only state the check needs: the client's lines, files, message texts, questions, window, and what the run did so far. `check` is pure and returns the accepted value or the refusal text. `tools/index.ts` lists the seventeen in order.
   The run that applies an accepted value stays in the engine, because it writes to the database and is shared.
   Alternative: the tool also writes to the database itself. Rejected: the AI tests and the unit tests have no database, and both must use the real check.

2. **The checks reuse the existing rule functions, not the form.** `validateEvidence`, `validateProvenByFile`, `validateSetCompany`, `validateTeamQuestion`, `validateDocumentFetch` and the judges for reminders, messages, completion, decline and `wait` are called with the call's own parameters. New small functions are written for: add, mark not required, remove, attach a file. `checklistUnits`, `assembleCalls` and `normalizeChanges` stay for the capital declaration only.
   Every refusal text uses the new names, so the judges that name a tool in their text take the name from the call.

3. **The engine keeps the shared name inside.** Each annual tool carries `sharedName`, for example `add_required_document_to_client_list` → `add_instance`. The engine decides what to run by the shared name, and writes the step and answers the model with the real name. `mark_document_type_as_not_required` has the shared name `set_required`, with the resolution fixed to `not_required`.
   Alternative: use the new names everywhere in the engine. Rejected: it would touch every switch that also serves the capital declaration.

4. **Adding picks the write by the line's status.** Open or not required → `resolveRequired` with one document. Anything else → `addInstances` with one document. The list is read again after every accepted list call, so two additions on one open line in one step work: the first takes the line, the second adds a line. If the status changed between the check and the write, the write returns nothing and the call is answered with a refusal, as today.
   The old limit of 10 documents per call has no meaning when a call adds one; the step limit bounds a run.
   `paper_key` is dropped, because no annual report type has papers. `proven_by_file_id` is dropped from the remove tool, because it was only for purchase contracts.

5. **A separate step runner for this type.** The profile gets `stepRunner: 'grouped' | 'standalone'`. `executeTurn` hands a step of a `standalone` type to `runStandaloneStep` in a new file, `standaloneStep.ts`:
   - check shape and name of every call;
   - if an ending call is not the only call of the step, mark it refused;
   - run the other calls one by one in the fixed order (`specs/annual-report-planner-tools`, "Every call is judged alone"), reading the state again after each change;
   - run all file calls of the step as one group, then check the files as one batch;
   - if the only call is an ending call, judge it and run it;
   - write one `validate_message` row and one step per call, as today.
   Files stay a group because each check is its own model call, and because the split of a line per company needs to see all the files of the step.

6. **The ending call is refused, not held.** Code does not keep the message and send it after the results: the text was written before the results were known. The model writes it again.
   The rule covers all five ending tools. One rule is easier for the model than one per tool, and "finish" or "end without a message" beside a failed call is the same mistake.
   The website download step still takes effect together with the message, so it is called in an earlier step of the same run; nothing else changes there.

7. **The step limit belongs to the type.** The profile gets `maxSteps`: 12 and 50. 17 questions + 26 document types = 43, and 7 steps stay for files, corrections and the message. `LlmCallSpec` gets an optional `maxTurns`; the call record stores the real value. A unit test compares the limit with the questions and the catalog.
   Alternative: one call that records several answers. Rejected: it needs a list of objects, which the shape rule forbids, and one bad quote would refuse all the answers.
   The drafting stamp is renewed after every step, so a long run is not shown as stuck.

8. **Both names in every place that reads steps.** `src/audit/audit.ts` gets the fourteen new action names. The labels, icons and summaries in `web/src/` and the message match in `src/api/llmAdmin.ts` accept both. A unit test takes both tool lists and fails when a name has no label, icon or action type.

9. **Instructions.** The annual report's section files use the new names. `action_1_clarify` and `action_1b_update_list` are rewritten around two actions: "the client has it" → one call per document; "the client does not have it" → one call per line. `action_2_statuses` asks for one call per file. `action_3_end_run`, `reply_contract` and `refused_call` state the rule of decision 6. Section ids do not change.
   The input texts that name tools (`prompt.ts`: list status, window line, website downloads, unknown company) take the names from the profile's tool list, so the capital declaration's input stays the same.

10. **The AI tests run the real checks.** For annual report cases, `evals/stages.ts` uses an executor that builds the same `view` from the case, calls the same `check`, and applies the accepted value to the case's lines in memory. A file check is answered with the case's fixed text. The final judge reads the state this executor holds, instead of judging all calls again at the end. The capital declaration's cases keep the old executor.
    The order of calls and the ending rule are one pure function, used by `runStandaloneStep` and by the test executor, so the two cannot differ.

11. **The next step is added after the step, by one function.** `nextStepHints(stepOutcome, view)` is pure. It runs after all the calls of a step, on the state read again, and returns at most one line per call, which is added to the end of that call's result text. It covers only the four cases of the spec. The lines a question decides come from `decides` in `questions.ts`; "nothing is open" asks the same check that judges the finishing tool, so the two cannot disagree.
    `runStandaloneStep` and the AI test executor both call it, so the model reads the same text in both.
    Alternative: write these steps only in the instructions. They stay there too, but the result stands right where the model decides, and it names the real lines.
    Alternative: a next step after every call. Rejected: the model would read text that says nothing new, and would follow it less.

## Risks / Trade-offs

- [The next step pushes the model to settle a line the client did not speak about] → the text says to settle only what the answer covers and to ask about the rest, and every list call still needs a quote of the client.

- [The model keeps mixing the message with other calls and wastes steps] → the rule is in the instructions, in the five descriptions and in the refusal text. The recorded runs of the configured model make one call per step already. The AI report counts these refusals.
- [Long names and longer descriptions cost more input] → a few hundred tokens, in the cached part of the request.
- [A run of 40 steps is slow and costs more than a short one] → it happens only when a client answers many questions at once; the instructions ask for a few questions per message. The client's other messages wait until the run ends, as today.
- [Two different documents with the same name are refused] → the answer names the existing document, and the model can give a more exact name.
- [A step name is missed somewhere and a step shows without a label] → the unit test of decision 8.
- [The AI tests get stricter and cases that passed now fail] → wanted. The first run after the change is the new baseline.
- [A run is in progress during the deploy] → a run lives inside one process; it fails and is retried as today. A scheduled draft does not hold a tool name.

## Migration Plan

1. Archive `annual-report-weekly-reminders` first, or at least keep the order when archiving.
2. Deploy. There is no migration and no setting to change.
3. Rollback: deploy the earlier version. Steps stored under the new names would then show with their raw name and no label; no data is lost.
