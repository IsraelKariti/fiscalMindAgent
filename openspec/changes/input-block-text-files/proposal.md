## Why

The admin's agent type screen shows the wording of one input block only: RUN CONTEXT, whose text is a file with `{{variables}}`. Three more input blocks have the same kind of text — a fixed set of lines with a few values filled in — but their wording is written inside the code, so the screen can only describe them in one sentence. The admin cannot see what the model actually reads in `CLIENT IDENTITY`, `INTAKE STATUS` and `COLLECTION DEADLINE`.

## What Changes

- The wording of three input blocks moves from the code to one text file each, with one `{{variable}}` per value, the same way as RUN CONTEXT:
  - `CLIENT IDENTITY` → `client_identity` (client name, id on file, marital status, spouse on file)
  - `INTAKE STATUS` → `intake_status` (number of open clarification questions, the state of the list)
  - `COLLECTION DEADLINE` → `collection_deadline` (the date, the distance from today)
- The code only computes the values and fills them in. The block each client's planner receives stays the same, character for character.
- On the prompt tab each of these blocks shows its text with the variables highlighted, a copy control, its own address (`#/agents/<agentType>/prompt/<id>`) and a copy-link control — as RUN CONTEXT does today.
- On the variables tab the second group becomes "the variables of the input blocks": the variables of all four texts (RUN CONTEXT and the three new ones), each with links to the blocks that hold it. **Changed**: today the group is named after RUN CONTEXT only.
- A variable whose value is one of a few fixed texts (for example the state of the list: three possible sentences) shows those texts on its card, so the admin still reads the full wording.
- The service refuses to start when one of the text files is missing.

Not in this change: the blocks whose text is a list with a changing number of rows (`SUBMITTED QUESTIONNAIRE`, `DOCUMENT TYPE REQUIREMENTS`, the two `MESSAGE THREAD` blocks, `TEAM QUESTIONS`, `REQUIRED DOCUMENTS`, `INTAKE QUESTIONS`, `WEBSITE DOWNLOADS`, `UNSENT DRAFTS`, `VERIFICATION RESULTS`, `WHATSAPP CHANNEL`). Their format is not static: the code builds one row per item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`:
  - New requirement: the three blocks are fixed texts with variables (file, same output, shown on the prompt tab, own address).
  - "The screen has a variables tab" — the second group covers all input blocks that have a text; a variable with a closed set of texts shows them.
  - "The RUN CONTEXT block is a fixed text with variables" — its last paragraph ("the other input blocks stay as they are") no longer holds for the three blocks.

## Impact

- `src/agents/shared/prompt/` — three new `.md` files; `index.ts` loads them.
- `src/agents/declarationOfCapital/prompt.ts` — `buildClientIdentitySection`, `buildIntakeSection`, `buildDeadlineSection` fill a text instead of writing lines; one registry of the input-text variables.
- `src/agents/shared/agentTypeDescription.ts`, `web/src/api.ts`, `web/src/components/admin/AdminAgentType.tsx`, `web/src/i18n.tsx` — texts on the blocks, the variables group, the possible texts of a variable.
- Tests: `tests/clientIdentitySection.test.ts`, `tests/agentTypeDescription.test.ts`, `tests/promptSections.test.ts`, new tests for the two other blocks.
- `CLAUDE.md` ("Section links") and `docs/agents.md` — the three new ids.
- No database change. No change to what the model receives, so no evals run is needed beyond the byte-for-byte tests.
- Builds on the open change `agent-type-cards-in-query-order` (the block card of the prompt tab); implement after it is archived or on top of it.
