## Context

The planner calls tools. Code checks each call (`validate_tool_calls`, then the checks of `validate_message` on the assembled calls of the turn). A failed check returns a text; the text is the refusal the model receives as the result of its call (`refused: <text>`), and the model then takes another turn.

Most checks were written when the planner filled one JSON form. The engine still assembles the calls of a turn into that form (`resolved_documents`, `added_instances`, …) and the checks read the form, so their texts kept the field names. The model never sees the form.

Facts from the code:

- A decision call (`set_required`, resolution `required`) and the add calls (`add_instance`) of the same turn with the same row are assembled into one entry of `resolved_documents` with its `instances`. An add call whose row has no decision call in the turn becomes an entry of `added_instances`, and `add_instance_anchor_is_resolved_row` refuses it when the row is not one of `intake.typedRows`.
- `intake.resolvable` holds the rows a decision call may still decide (unresolved and not required).
- A check of home `engine` serves both agent types. `offeredName(shared, ctx.tools)` gives the name the client's agent type offers a tool under; `instances_at_least_one` already takes the add tool's name this way.
- Subject words like `required resolution of <id>` and `added_instances for <id>` are built in `decisionSchema.ts` and passed to several checks as `what`.
- A refused file attach has a code (`TieRefusal` in `fileTies.ts`). The step holds `refusal: <code>`, and the model receives `refused: <code>` with no sentence. No prompt section explains the codes.
- Since `tool-step-modal-call-and-refusal`, every failure goes through `failed('<id>', text)`, and `checkOfRefusal` finds the check from the stored text. The tests `tests/checkTexts.*.test.ts` pin the texts of the real flows.

## Goals / Non-Goals

**Goals:**

- After a refusal the model can read, in the text itself, which tool to call and with which parameters.
- No text holds a name the model was never given.
- A test keeps it that way.

**Non-Goals:**

- No change to what is refused, to check ids, to Hebrew texts, or to tool names.
- No document name in the English text.
- No change to the word "instance" (the tool definitions use it).
- No change to prompt sections or tool descriptions.

## Decisions

### 1. The two texts of the production case

`instances_at_least_one` (decision call, no item). It takes the names of both tools.

- Today: `required resolution of <id> needs at least one item — call <add tool> for each concrete item in the same turn, with anchor_document_id = this row`
- New: `<decide tool> (resolution required) for document <id> was NOT applied: a required row needs at least one concrete item. Send this call again, and in the same turn call <add tool> once for each item with anchor_document_id = <id>`

`add_instance_anchor_is_resolved_row` (add call under a row with no decision). The check gains one input: whether the row is in `intake.resolvable`.

- Today: `added_instances: document <id> is not an already-resolved catalog row of this client — unresolved rows go through resolved_documents`
- New, row not marked required yet: `<add tool>: document <id> is not marked required yet, so nothing was added. In the same turn as these calls, also call <decide tool> with document_id = <id> and resolution "required"`
- New, any other id: `<add tool>: document <id> is not a catalog row of the list of this client — anchor_document_id must be the id of a row of the list that has a document type`

Why two texts in one check: the advice "send the decision call" is false for an unknown id. One check with two texts keeps the check id that old steps and the code checks tab already use.

### 2. Tool names come in as parameters

A check that names a tool takes the offered name from its caller (`offeredName(shared, ctx.tools)`), as `instances_at_least_one` does today. No check file writes a tool name of the engine as a literal. This keeps one text right for both agent types.

Alternative considered: write the shared short name and translate the text afterwards (`inCapitalToolNames`). Rejected: the stored text would differ from the text in the check file, and `checkOfRefusal` matches on the text.

### 3. Old field names become tool names

| Checks | Old word | New subject |
| --- | --- | --- |
| `set_required_agent_has_intake`, `set_required_row_once`, `set_required_row_resolvable`, `not_required_row_is_unresolved` | `resolved_documents` | the decide tool |
| `add_instance_agent_has_intake`, `add_instance_anchor_once`, `add_instance_anchor_multi_instance` | `added_instances` | the add tool |
| `state_cost_agent_has_intake`, `state_cost_item_once` | `stated_costs` | the cost tool |
| `state_vehicle_agent_has_intake`, `state_vehicle_item_once` | `stated_vehicles` | the vehicle tool |
| `retire_document_agent_has_intake`, `retire_document_row_once`, `retire_document_row_is_resolved`, `retire_document_not_retired` | `retired_documents` | the remove tool |
| `message_exactly_one_kind`, `free_text_inside_window`, `message_template_usable`, `message_template_variable_count` | `follow_up`, `whatsapp_text`, `whatsapp_template` | the free text tool and the template tool |
| `evidence_given`, `evidence_message_is_inbound` | `{message_id, quote}`, `message_id` | `evidence_message_id`, `evidence_quote` |

Rules for the new sentences:

- The sentence starts with the tool name, then says what is wrong, then what to do.
- "leave it null" / "leave it empty" becomes "this agent does not use this tool".
- "merge the entries" / "targets document X twice" becomes "document X is named by two calls of this turn — send one call per document".
- `free_text_inside_window` says which tool to use instead (the template tool).
- The subject words built in `decisionSchema.ts` start with the tool name too: `added_instances for <id>` → `<add tool> under <id>`, `required resolution of <id>` → `<decide tool> (required) of <id>`.

The exact sentence of each check is written while building, one check at a time, after reading what the check tests. The pinned tests then hold every final text.

### 4. A sentence per file attach code

A table `TIE_REFUSAL_ADVICE: Record<TieRefusal, string>` beside the type in `fileTies.ts`. The record type makes a new code without a sentence a type error.

The text the model receives for a refused attach becomes `refused: <code> — <sentence>`. Only the result text changes. The step keeps `refusal: <code>` and `reason: refused: <code>`, so `checkOfRefusal`, the trace row and the stored steps work as before. The check files keep returning the bare code.

Each sentence is written from its check file: what the check compares, and what the model can do (attach to another row, ask the client, do nothing because the file is already attached).

### 5. The test that keeps it

In `tests/codeChecks.test.ts`, beside the test that every failure goes through `failed`:

- Collect the known names: every tool name, every parameter name and every fixed value in the tool definitions of both agent types.
- For each planner check file, take the text written in each `failed(…)` call, without the `${…}` parts.
- Every word with an underscore in it must be a known name. The ten file attach codes are listed as the exception.

A free check with this rule found exactly the 24 old-form texts and the 10 codes, and nothing else.

### 6. Found while building

- Three message texts ended with the whole message as JSON in the shape of the old form (`{"whatsapp_text":…,"whatsapp_template":…}`). The JSON is dropped: it showed the model the old field names, and the model knows what it sent.
- `not_required_not_on_file` wrote the subject words itself (`not_required resolution of <id>`); it takes the tool name like the others.
- `evidence_quote_in_message` now says `evidence_quote` (it said "evidence quote").
- Six of the ten file attach codes arise only for a file that an add call names (`file_ids`). The result of that call said "1 refused" with no file and no code. It now lists each file that was not attached, with its code and the sentence of the code.
- The "not applicable to this agent" texts and the "twice" texts each have their own wording per check: the test "no two planner checks write the same text" needs it, and so does finding the check from a stored text.
- The known names of the scan test are every word with an underscore in the tool definitions of the three tool lists (shared, declaration of capital, annual report), descriptions included.

### 7. The paid `planner` AI tests (2026-12-24, Claude Haiku 5.5)

80 of 98 cases pass (`evals/results/planner-haiku-5-5-refusal-notes.json`); the run before this change had 85 of 98. Eight cases went from pass to fail (`dec_02`, `dec_09`, `dec_10`, `dec_21`, `dec_29`, `dec_33`, `dec_57`, `dec_64`) and three from fail to pass (`dec_31`, `dec_43`, `dec_53`).

No request of the run holds a text this change rewrote: the 98 logged requests were searched for every new text, and none is there. The model met three refusals, all with texts this change did not touch. So the requests are the same as in the run before, and the difference is the variation of the model between two runs, not an effect of this change. The same search shows the limit of the test set: no case makes the model meet one of the rewritten texts, so the run does not show whether the new texts help.

## Risks / Trade-offs

- [The model reads new texts and may act differently] → that is the goal; the paid `planner` AI tests show regressions, and they run only after the owner says yes.
- [A text that names a tool the agent type does not offer] → `offeredName` falls back to the shared name; the existing test of offered names covers the capital and annual lists.
- [Steps stored before keep the old text] → accepted; a text is stored with its step. `checkOfRefusal` is asked only when a step is written, so old steps are not affected.
- [Longer texts] → a refusal is cut at 500 characters; the new texts stay under 300.

## Migration Plan

No migration and no data change. The sandbox gets it on push; production on the owner's deploy.
