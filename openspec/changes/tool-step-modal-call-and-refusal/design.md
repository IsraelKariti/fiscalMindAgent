## Context

A tool-call step is one `audit_events` row, written by `recordToolStep` (`plan.ts`) for a call that ran and through `recordRefusedStep` → `refusedDetail` (`toolStepDetails.ts`) for a call that was refused. Its detail is flat: `tool`, `turn`, ids and names of documents and files, the evidence under other names (`quote`, `messageId`), `applied`, and for a refusal `refused`, `refusal`, `reason` ("refused: …") and `result` ("refused: …"). `result` is the text the model received back; every tool step has it.

The parameters of the call are not stored as sent. `parseTurnCalls` reads them through the tool's schema, and the step keeps only some of them, renamed.

A refusal is a plain string. A check file of `checks/planner/` returns `string | null` (112 files of the engine, 20 of the annual report, 2 shared) or a short code (11 tie checks). The code that runs the checks chains them (`a(...) ?? b(...)`), throws the first text as an `Error`, and the message (cut to 500 characters) becomes the refusal. Nothing carries the id of the check.

Each check has an entry in `codeCheckEntries/` with a Hebrew name (`nameHe`) and a Hebrew line on what it requires (`checksHe`). For `instances_at_least_one` that line already says, in plain words, that a required type needs at least one concrete item.

The step modal is `web/src/components/StepDetailModal.tsx`. For a tool step it shows the title, the grey `reason` line, the rows of `stepSummaryOf` and the raw JSON.

## Goals / Non-Goals

**Goals:**
- The modal of a tool step shows the call as sent, the answer the model got, and for a refusal a red box that says why in Hebrew.
- The Hebrew comes from the list of code checks. No model is called and no second Hebrew text is written per refusal.
- No text the model receives changes.

**Non-Goals:**
- Steps stored before are not filled in. They show what they hold.
- The refusal of the message judge keeps its own words; its judgments are not shown in this box. (Its refusal is the text of the planner check `message_passes_judge`, so the box names that check.)
- The rows of the trace, the raw JSON and the "copy details" text keep their content (the copied text gains the new keys of the step).
- A link from the step to its `planner` call.

## Decisions

### 1. The step stores the parameters as sent
`parseTurnCalls` keeps the parameters of the model's call on the parsed call, beside the parameters it read through the schema. `recordToolStep` is the one place every tool step passes through (both step runners end there), so it writes them into the detail under one key, `args`. A call that failed the schema of an offered tool has its step written from the fault, which already holds the raw call.

Alternative: read the parameters from the stored `planner` call when the modal opens. Rejected: a second request per modal, and the step and the call must then be matched by turn and position.

### 2. A check marks its failure with its id
A helper `failed(id, text)` returns `text` and notes "this text was written by check `id`". Every planner check file returns its failure through it:

`return instances.length === 0 ? failed('instances_at_least_one', \`…\`) : null;`

`recordToolStep` (the one place every tool step passes through) asks `checkOfRefusal(text)` for the id of the step's `refusal` and stores it as `refusedBy`; this covers a refused call and a refused file tie. The note is a small bounded map in the memory of the process (text → id, the oldest entries dropped). A refusal is recorded a few milliseconds after its check ran, in the same process, so the map only has to hold the refusals of the turns in flight. The lookup accepts a text that was cut to 500 characters: it matches a noted text that starts with the cut text.

The return type of the checks, the chains that run them and the `Error` that carries the text do not change, so no refusal the model receives can change.

`tests/codeChecks.test.ts` already fails when a listed check has no file. It also fails when a planner check file does not call `failed` with the id of its own entry.

Alternatives:
- Change every check to return `{ id, text }` and rewrite every chain and every `throw`. Rejected: it touches all the code that runs the checks, for the same result.
- Find the check by matching the refusal text against patterns. Rejected: every wording change would break it silently.

Trade-off: the note is keyed by text. Two checks that write the same text would resolve to the later one. The `checkTexts.*` tests pin the text of every check; a new test asserts no two planner checks write the same pinned text.

### 3. The Hebrew of the check is added when a step is served
The step stores only the id. The routes that serve steps add `refusedCheck: { id, nameHe, checksHe }` from `CODE_CHECKS` through one helper beside `toAdminStep`. A wording change of a check then shows on old steps too, and the audit row stays small. An id that is no longer in the list is served without the Hebrew, and the box shows the id.

The link to the check is `#/agents/<agentType>/checks/<id>`; the agent type comes from the instance of the step. It shows for an admin only.

### 4. The modal
For a step whose action is a planner tool (`isPlannerToolStep`):
- Title row: the red "refused" pill of the trace row (`toolRefusalOf`), when refused.
- Red box (refused only): check name as a link, the `checksHe` line, the document or file name (`name`, `anchorName`, `fileName` of the detail). The exact refusal text is not repeated here: it is the answer of the tool, two parts below, so it shows once. With no check id the box shows one fixed Hebrew line that points to that answer.
- A file tie the checks refused says so in `outcome`, not in `refused`. `toolRefusalOf` reads both, so such a tie gets the red mark in the modal and on its row of the trace (the spec of the trace already asks for it).
- "What the model sent": the same box the LLM call modal uses for a tool call of an answer (tool name on top, parameters below, copy button), open.
- "What the tool answered": `result` in a copyable LTR block.
- "What the step recorded": `stepSummaryOf` rows; for tool steps the keys `args`, `result`, `refusedBy`, `refusedCheck` are consumed, and `refusal` too when the red box shows it.
- The grey `reason` line is skipped for a refused tool step.

Titles and labels are Hebrew and the modal is RTL; names of tools, parameters and the refusal text are LTR.

## Risks / Trade-offs

- [The map loses a note before the step is written, under heavy load] → The step is written without `refusedBy` and the box falls back to the text only. The map is sized for many turns in flight.
- [145 files change at once] → The edit is one mechanical wrap per file; the `checkTexts.*` tests pin every text and must pass unchanged.
- [`args` repeats values the detail already holds (the quote, the message text)] → Accepted: a few hundred bytes per step, and the row then holds the call exactly.
- [An annual report step is written by another path and misses `args`] → A database test of each step runner asserts the key.

## Migration Plan

No migration. Old steps show the red mark, the refusal text and the answer part; new steps show everything. Rollback is a revert: the extra keys of stored steps are ignored by the old modal (they show as plain rows).

## Open Questions

None.
