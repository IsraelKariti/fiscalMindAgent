## Context

See proposal.md — Why.

RUN CONTEXT already works this way (archived change `agent-type-variables-tab`): `src/agents/shared/prompt/run_context.md` holds the lines, `buildRunContextSection` computes one value per variable and calls `renderTemplate`, `describeAgentType` attaches the text and the id to the input block, and the variables tab lists the variables from `RUN_CONTEXT_VARIABLE_INFO`.

The three blocks of this change are built by `buildClientIdentitySection`, `buildIntakeSection` and `buildDeadlineSection` in `src/agents/declarationOfCapital/prompt.ts`. Each writes a fixed set of lines:

- CLIENT IDENTITY — 3 lines. The third has two shapes (a spouse on file, or `none on file`).
- INTAKE STATUS — 2 lines. The second is one of three whole sentences.
- COLLECTION DEADLINE — 1 line. The distance has three shapes (`N day(s) from now`, `TODAY`, `N day(s) OVERDUE`). The block is not sent when no deadline is set.

The other input blocks build one row per item (messages, documents, questions, sites, drafts, templates), so they have no fixed text to move.

## Goals / Non-Goals

**Goals:**
- One pattern for every input block with a text file: RUN CONTEXT stops being a special case in the code and on the screen.
- The request is unchanged, byte for byte.

**Non-Goals:**
- No text file for a list block, and none for the fixed intro lines of `TEAM QUESTIONS`, `VERIFICATION RESULTS` and `WHATSAPP CHANNEL`.
- No change of wording, order or sanitizing of any block.
- No editing of the texts from the screen.

## Decisions

**1. One registry of input-block texts.** `src/agents/shared/prompt/index.ts` exports `INPUT_BLOCK_TEXTS`: for each id (`run_context`, `client_identity`, `intake_status`, `collection_deadline`) the loaded text. `RUN_CONTEXT_TEXT` and `RUN_CONTEXT_TEXT_ID` stay as names for the first entry. `prompt.ts` maps a section name of `PLANNER_INPUT_LAYOUT` to its text id (a new optional field `textId` on the layout entry), so `describeAgentType` reads the link from the layout and the special `textOf(name === runContext)` goes away.
- Alternative: keep a per-block `if` in `describeAgentType`. Rejected: four copies of the RUN CONTEXT special case.

**2. The files.**
```
client_identity.md
  Client: {{client_name}} (national id on file: {{client_id_on_file}})
  Marital status: {{marital_status}}
  Spouse on file: {{spouse_on_file}}

intake_status.md
  שאלות בירור פתוחות (status: unresolved): {{unresolved_count}}
  {{list_state}}

collection_deadline.md
  All documents should be collected by: {{due_date}} ({{due_distance}})
```
A file holds only the lines between the opening and the closing line of the block; the code still writes those two lines (they carry the per-run token).

**3. A value with several shapes stays one variable.** `spouse_on_file`, `list_state`, `marital_status`, `client_id_on_file` and `due_distance` are computed in code as today. The template language stays `{{name}}` only: no conditions in a file.
- Alternative: conditions in the file (`{{#if}}`). Rejected: a second template language for five values, and a new way for a file edit to break the request.
- Consequence: the sentences of `list_state` stay in the code. To keep them visible, a variable can declare `values`: the fixed texts it can be. The variables tab shows them on the card. `spouse_on_file` and `due_distance` declare their shapes the same way, with the changing piece written in words (for example `<N> day(s) from now`).

**4. One registry of input-text variables.** `RUN_CONTEXT_VARIABLE_INFO` becomes `INPUT_TEXT_VARIABLE_INFO`: name → `{ meaning, changes, values? }`, for the variables of all four texts. A test asserts that every `{{name}}` of the four files has an entry and every entry is used. `client_name` appears in two files and has one entry; each builder still fills its own value (RUN CONTEXT cuts the name at 200 characters, CLIENT IDENTITY at 120 — unchanged).

**5. The variables tab group.** The API value `group: 'run_context'` becomes `group: 'input'`. `places` of a variable are the text ids of the blocks that hold it, in request order. The group title and note in `i18n.tsx` change to "the input blocks".

**6. The screen needs almost nothing new.** An input block with `text` and `id` already shows the text, the copy control, the link and the linked mark. `placeLabel` on the variables tab already resolves an input block id to its name.

**7. Byte-for-byte safety.** Before touching a builder, a test pins its current output for every shape (spouse / no spouse / name only / id only; three list states with and without unanswered questions; deadline in the future, today, overdue, not set). The same tests must pass unchanged after the move. `tests/clientIdentitySection.test.ts` already covers part of the first block.

## Risks / Trade-offs

- [A trailing newline or a changed space in a new file changes the request and empties the prompt cache once] → the pinned-output tests; `loadPrompt` already trims the file end the same way for RUN CONTEXT.
- [A client name that holds `{{marital_status}}` gets filled] → `renderTemplate` fills the marks of the file in one pass, never the values; a test covers it (same as RUN CONTEXT).
- [A new id collides with a template part id] → a test asserts the four ids are not section ids of any agent type.
- [The wording of `list_state` is still in code] → shown on the variables tab through `values`; moving it to files is possible later without changing this design.
