## Why

When the code refuses a tool call of the planner, the model receives a short English text that says why. Many of these texts were written for the old answer form (one JSON form with fields like `resolved_documents` and `added_instances`). The planner now calls tools and never saw those field names, so the text does not tell it what to do next.

A real run on production shows the cost. In turn 1 the model called `set_required` with resolution `required` and no item, and the call was refused. In turn 2 it sent two `add_instance` calls under the same row, without the `set_required` call. Both were refused with: "added_instances: document a1ab17c5… is not an already-resolved catalog row of this client — unresolved rows go through resolved_documents". The model never heard of `added_instances` or `resolved_documents`. The right move was one turn with both calls together, and no text said so.

A scan of all 145 planner check files found 24 texts with words of the old form, and 10 refusals of a file attach that are only a code (`refused: row_not_pending`).

## What Changes

- The two texts of the production case say what to send:
  - a "required" decision with no item: the call was not applied; send it again in one turn with one add call per concrete item;
  - an item added under a row that is not marked required yet: send the decision call for that row in the same turn as the add calls.
- Every text that names a field of the old form names the tool instead, by the name the client's agent type offers it under (16 texts: `resolved_documents`, `added_instances`, `stated_costs`, `stated_vehicles`, `retired_documents`).
- The 6 texts about the outgoing message that say `follow_up`, `whatsapp_text`, `whatsapp_template` name the two sending tools instead.
- The 2 evidence texts name the real parameters (`evidence_message_id`, `evidence_quote`) instead of `{message_id, quote}`.
- No text tells the model to "leave it null" or "merge the entries".
- A refused file attach keeps its code and gains one fixed sentence that says what is wrong and what to do (10 codes).
- A unit test fails when a planner check file writes a name the model was never given.

Not changed: which calls are refused, the check ids, the Hebrew names and lines of the checks, the tool names, the steps already stored.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `code-gates`: a refusal text of the planner stage uses only names the model was given, says which call fixes the refusal when another call does, and a refused file attach says why in a sentence.

## Impact

- Check files in `src/agents/declarationOfCapital/checks/planner/` (about 30 files: text only; three gain a parameter for the tool name or the row state).
- `src/agents/declarationOfCapital/decisionSchema.ts`: the subject words it passes to the checks, and the tool names it passes.
- `src/agents/declarationOfCapital/toolStepDetails.ts` and `fileTies.ts`: the sentence of each file attach code in the text the model receives.
- Tests that pin the texts: `tests/checkTexts.*.test.ts`, `tests/turnCheckRowsDb.test.ts`, `tests/codeChecks.test.ts` (the new scan).
- Both agent types run these checks. The annual report agent has its own tools for its list, so its model rarely meets these texts.
- The model's behavior after a refusal can change. The paid `planner` AI tests run only after the owner says yes.

## Non-goals

- The document name in the English text. The model knows a row by its id; the step modal already shows the name.
- The word "instance" in texts. The tool definitions use it (`instance_name`), so the model has seen it.
- The prompt sections and the tool descriptions.
