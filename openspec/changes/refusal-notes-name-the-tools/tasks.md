## 1. The two texts of the production case

- [x] 1.1 `instances_at_least_one`: take the names of the decide tool and the add tool; write the new text for a decision call with no item (not applied, send again with one add call per item in the same turn).
- [x] 1.2 `add_instance_anchor_is_resolved_row`: take the tool names and whether the row is in `intake.resolvable`; write the two texts (row not marked required yet; id that is no document type row).
- [x] 1.3 Tests in `tests/checkTexts.decisionSchema.test.ts` and `tests/capitalToolNames.test.ts`: a decision call with no item, add calls under an unresolved row, add calls under an unknown id, and both calls in one turn accepted.

## 2. Old field names in the other texts

- [x] 2.1 The decide tool checks (`set_required_agent_has_intake`, `set_required_row_once`, `set_required_row_resolvable`, `not_required_row_is_unresolved`).
- [x] 2.2 The add tool checks (`add_instance_agent_has_intake`, `add_instance_anchor_once`, `add_instance_anchor_multi_instance`).
- [x] 2.3 The cost, vehicle and remove tool checks (`state_cost_*`, `state_vehicle_*`, `retire_document_*`: 8 checks).
- [x] 2.4 The message checks (`message_exactly_one_kind`, `free_text_inside_window`, `message_template_usable`, `message_template_variable_count`): name the two sending tools.
- [x] 2.5 The evidence checks (`evidence_given`, `evidence_message_is_inbound`): name `evidence_message_id` and `evidence_quote`.
- [x] 2.6 The subject words built in `decisionSchema.ts` start with the offered tool name.
- [x] 2.7 Update the pinned texts in `tests/checkTexts.*.test.ts` and any other test that holds an old text.

## 3. A sentence per file attach code

- [x] 3.1 `TIE_REFUSAL_ADVICE` in `fileTies.ts`: one sentence per code, written from its check file.
- [x] 3.2 The text the model receives for a refused attach is `refused: <code> — <sentence>`; the step keeps the code as `refusal` and `reason`.
- [x] 3.3 Tests: the result text of a refused attach, and the step still holds the code and its `refusedBy`.

## 4. The test that keeps it

- [x] 4.1 In `tests/codeChecks.test.ts`: every word with an underscore in a planner failure text is a tool name, parameter name or fixed value of the tools of an agent type, except the ten file attach codes; the scan finds a planted old word.

## 5. Docs and checks

- [x] 5.1 `docs/agents.md` and `docs/pipeline.md`: fix any quoted old text; add the rule for a new refusal text (names the model was given, tool names through `offeredName`) to the "Code check links" section of `CLAUDE.md`.
- [x] 5.2 `npm run typecheck`, `npx tsc -p web --noEmit`, `npm test`, `npm run test:db`.
- [ ] 5.3 Ask the owner before the paid `planner` AI tests; run them only after a yes and compare with `evals/results/planner-haiku-5-5-long-names.json`.
