## Context

See proposal.md for the motivation. What the code looks like today:

- A check is a few lines inside a longer function: a condition, and a text that is written when the condition fails. There are four shapes:
  - `if (…) throw new Error(text)` inside the planner rules (`decisionSchema.ts`, about 60 places). A catch turns the message into the refusal (`messageOf` in `decisionJudge.ts`, `attempt` in `annualReport/tools/types.ts`).
  - `if (…) return refused(text)` in `decisionJudge.ts` and `return refuse(text)` in `annualReport/tools/*.ts` (about 90 places together).
  - `check('key', passed, note, …)` in the rules of the other gates (`analyzeFileRules.ts`, `splitFileRules.ts`, `injectionScanRules.ts`, and three planner rule groups in `decisionSchema.ts`). About 30 keys.
  - a reason pushed to a list: `dropped.push(...)` in `formIntakeRules.ts`, the `TieRefusal` codes in `fileTies.ts`, the notes of the file check in `verifyChecks.ts` and `spouseIdentity.ts`.
- About 45 checks have a key. The web has a Hebrew label for most keys (`gateCheckLabels` in `web/src/i18n.tsx`), used by the conversation trace. The rest of the planner's rules are listed in the trace under `business_rules`.
- The annual report agent runs on the same engine. Its tools have their own names and their own checks (`StandaloneTool.check`), and each tool names the shared tool it stands for (`sharedName`). Some of its checks call the shared rules (`judgeSetCompany`, `validateEvidence`).
- The project already has this pattern for the functions that build variable values: one function per file in a `promptValues` folder, a list that names them (`stageVariables.ts`), the functions tab that shows the text of the file, and a build step that copies the files (`scripts/copyPromptAssets.mjs`, `loadValueSource`). This change does the same for checks.

Constraint: the texts of the refusals are read by the models. A changed character can change how a model reacts, and checking that costs paid AI tests. So every text moves as it is.

## Goals / Non-Goals

**Goals:**

- One function per check, in its own file, and one list of all checks, for both agent types.
- A tab that cannot differ from the code: it shows the file the running code calls.
- Zero change of what the system does.

**Non-Goals:**

- No change of any rule, of any failure text, of the order of the checks or of any audit row.
- No rule id in the audit row, and no link from a refused call in the trace to its card. The id is there after this change, so this can be a later change.
- The trace labels stay in `web/src/i18n.tsx`. Reading them from the new list is a later cleanup.
- Checks of client text (`injection_detection_regex`) are not listed and do not move.
- An answer of a JSON stage that does not fit its answer form fails inside the model client and never reaches a gate. It is not a check of this list. (For the planner, the shape check is the gate check `tool_calls`, and it is listed.)

## Decisions

### 1. A check is one function in one file

A check file exports one function and nothing else. The function has the name of the file.

- It takes the values the rule reads as parameters (the call's values, the row, the quote, `ctx` when the rule reads the client's state).
- It returns `null` when the check passes, and the failure text when it fails. A check with two wordings returns one or the other.
- A check that never fails (`set_company_recognised`, `co_owners`, `spouse_adopted`) returns the value it reports.
- It is pure: no database, no model call, no audit write. It may import helpers that normalise or parse.

The code that runs the checks keeps everything else: the order, the normalising of values, what to do with a failure. Example, today in `validateSetCompany`:

```ts
const inQuote = company !== '' && quoteAppearsIn(company, evidence.quote);
const note = inQuote ? null : company === '' ? `${what}: the company is empty — …` : `${what}: the company "${company}" is not written in the quote — …`;
checks.push(check('set_company_in_quote', inQuote, note, { observed: evidence.quote, expected: company }));
if (!inQuote) throw new Error(note!);
```

After: the first two lines are the body of `setCompanyInQuote(what, company, quote)` in its own file, and the caller is:

```ts
const note = setCompanyInQuote(what, company, evidence.quote);
checks.push(check('set_company_in_quote', note === null, note, { observed: evidence.quote, expected: company }));
if (note) throw new Error(note);
```

The parameters keep the names the text literal uses (`what`, `company`), so the literal is cut and pasted with no edit.

Alternative considered earlier: leave each rule in place and only write an id beside its text. Dropped on the owner's decision: each check's code is its own file, as the functions that build variable values are.

### 2. Where the files live

- `src/agents/declarationOfCapital/checks/<stageKey>/<checkIdCamel>.ts`: every check of the engine, which both agent types run (as with `promptValues`). `<stageKey>` is the key of the stage as written (`planner`, `file_classification`, …).
- `src/agents/annualReport/checks/planner/<checkIdCamel>.ts`: the checks of the tools that only the annual report agent has.
- `src/agents/shared/checks/injection_detection_llm/<checkIdCamel>.ts`: the checks of the security screen, whose rules already live in `shared/`.

About 200 small files. A folder per stage keeps the planner's checks (most of them) apart from the rest.

Alternative: one folder per tool under `planner/`. Rejected: a check that several tools share has no single tool folder.

### 3. One list: `src/agents/shared/codeChecks.ts`

As built: the entries are written in one file per stage in `src/agents/shared/codeCheckEntries/` (the planner has five), and `codeChecks.ts` joins them and loads the files. The types are in `codeCheckTypes.ts`, so an entry file and `codeChecks.ts` do not import each other.

`CODE_CHECKS` is an ordered array. An entry: `id`, `stage` (an `LlmCallPurpose`), `home` (`engine` | `annual` | `shared`), `tools` (shared tool names, planner only), `agentTypes` (only when the check is not for both), `nameHe`, `checksHe`, `outcome` (`refuse_call` | `drop` | `reject_file` | `answer_not_used` | `info_only`), `traceKey` (only when the trace lists the check under another key, for example `business_rules`; `null` when the trace lists it under no key, as for a dropped file tie).

- The path of the file is built from `home`, `stage` and the id in camelCase. It is not written by hand, so it cannot point at another file.
- The text of the file is loaded when the module loads, the way `loadValueSource` loads a function file. A missing file stops the server at start.
- The order of the array is the order of the cards: stage order, and inside a stage the order the code runs the checks. For the planner: the checks of the whole turn first (`tool_calls`, `ending`), then tool by tool in the order of `decisionTools.ts`.
- Ids: an existing check key stays (`set_company_in_quote`). As built, a new id says what must hold, not the fault: `evidence_quote_in_message`, `ending_call_is_alone`, and the `TieRefusal` codes became `tie_file_known`, `tie_row_pending`, and so on. A key that two checks report stays the id of one of them; the other gets its own id and names the key in `traceKey` (`extraction_legible` → `legible`).
- A check with `home: 'annual'` applies to the annual report agent only. An engine check that only the capital path reaches gets `agentTypes: ['declaration_of_capital']`. The implementer decides this per rule by reading who calls it.
- The gate of a stage is not repeated in the entry: it comes from `llmStages.ts` (`gate`).

### 4. Tests keep the list, the files and the running code the same

`tests/codeChecks.test.ts` fails when:

- a `.ts` file under one of the three `checks` folders is not the file of exactly one entry;
- a check file does not export exactly one function, named as the file;
- a check file is imported by no source file outside the `checks` folders and outside `tests/`;
- a check file imports a database, model or audit module;
- a file that runs checks writes a failure text itself: a `throw new Error(`, `refused(`, `refuse(` or `dropped.push(` whose argument starts with a quote or a backtick, or a `check(` call whose note is a text literal. The files are a named list (the ones in proposal.md, "Backend, refactored"). A line that is a programming error and not a check (for example "the offered tool … has no check of its own") carries the comment `// not a check` and is skipped;
- two entries share an id, or an id is a stage key;
- an entry names a tool that no agent type it applies to offers.

### 5. The texts are pinned before the code moves

The rule files have unit tests, but most match a refusal with a short regex. Before a rule file is touched:

- every rule of the file gets a unit test case that triggers it and compares the full refusal text with an exact string (added to the existing test file of that rule file);
- for a tool whose call can break two rules, one case pins which rule answers first;
- these tests pass on the code as it is, and are committed.

Then the rules move, and the pinned tests must pass with no edit. This is the proof that no text and no order changed.

### 6. The description of one agent type

`describeAgentTypeChecks(agentType)` in `src/agents/shared/agentTypeChecks.ts`, with no database:

- takes the stages the agent type runs (`llmStagesOfAgentType`) in the order of `describeLlmStagesStatic()`;
- keeps the entries of each stage that apply to this agent type;
- for a planner entry, turns each shared tool name into the name this agent type uses (the capital tools as they are; the annual report tools through `sharedName`), and drops a tool the type does not offer. An entry left with no tool is dropped;
- adds the file path, the text of the file, and the Hebrew texts of the outcome and of who reads the failure text;
- returns `{ agentType, groups: [{ stage, stageName, gate, tools, checks }] }`.

Served by `GET /api/admin/agent-types/:agentType/checks`, behind `requireAdmin`, 404 for an unknown agent type, like the functions route.

Production runs `dist/`. `scripts/copyPromptAssets.mjs` already copies the `promptValues/*.ts` files; it also copies the three `checks` folders.

### 7. The web tab

- `routePaths.ts`: `checks` joins `AGENT_TYPE_TABS` after `stages`; `checkHash(agentType, id)`; `parseHash` reads `#/agents/<type>/checks[/<id>]` like the stages and functions tabs.
- `AgentTypeChecks.tsx`, built like `AgentTypeFunctions.tsx`. It reuses the block card of the prompt tab for a check, the collapsible part header of the prompt tab for a group, and the code block of the functions tab for the file. The tool picker is a plain select, like the document type picker on the file check card.
- The `section` of the route is a check id or a stage key. A stage key opens its group; a check id opens its group and its card.
- `AgentTypeStages.tsx`: the gate key becomes a link to `checkHash(agentType, stage.purpose)`.
- Hebrew texts in `i18n.tsx`. The name and the line of each check come from the backend list, because the list is the one place that holds them.

### 8. The Hebrew names

For a key that the trace already labels (`gateCheckLabels`), the list uses the same wording. For a new id the name is written from the code comment of the rule and from its failure text: a short name of what must hold, and one line in plain Hebrew. The comment of the rule moves into the check file with the rule.

## Risks / Trade-offs

- [About 200 rules are moved out of long functions; a move can change the order or which rule answers first] → The texts and the first failure are pinned by unit tests before the move (decision 5). The move is done file by file, each as its own commit, and the pinned tests pass with no edit.
- [A text changes by mistake] → Each literal is cut and pasted; the parameters keep the names the literal uses. The exact-string tests catch one changed character. No prompt and no tool description changes, so no paid AI test is run.
- [About 200 more files] → They are small and sit in three folders, by stage. The long rule files get shorter and read as the order of the checks.
- [About 200 Hebrew names are written in one go and some read badly] → They are shown only on this admin tab. The owner reads the tab at the end; a name is one line in one file.
- [An entry says the wrong agent type or the wrong tool] → The test checks that every named tool exists for the agent type. Whether an engine check is reachable from a type is decided by reading its callers; a wrong entry shows a card too many or too few, and changes nothing in the system.
- [The planner group is long] → Groups start closed, and the tool picker narrows the planner group to one tool.
- [Check files are copied into the production image] → They are already in the repository and are served to admins only, as the function files are.

## Migration Plan

No database change. Deploy as usual. Rollback is a revert of the commits; the pinned tests stay valid on the old code.
