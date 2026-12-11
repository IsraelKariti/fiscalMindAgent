## Context

See proposal.md for the motivation.

Today `describeAgentType` (`src/agents/shared/agentTypeDescription.ts`) returns `variables: { name, meaning }[]`. It finds the names by scanning the template of the agent type for `{{name}}` and takes each meaning from `PROMPT_PLACEHOLDER_MEANINGS`. `AdminAgentType.tsx` draws the list as the first group of the prompt tab. The tab is part of the route (`AgentTypeTab = 'prompt' | 'models'` in `routePaths.ts`), and every section of the instructions already has an address built by `sectionHash`.

The RUN CONTEXT block is built by `buildRunContextSection` (`src/agents/declarationOfCapital/prompt.ts`): six lines written in code, between the opening and closing lines of the block, which carry a random token per request. The client name and phone pass through `sanitizeInline`. The block is the last input block before the new messages, because the clock changes on every run.

The fixed texts of the system instructions already live in `.md` files loaded by `loadPrompt` / `loadPromptSections`, and `renderTemplate` (`src/agents/shared/promptFile.ts`) fills `{{name}}` marks.

## Goals / Non-Goals

**Goals:**
- The variables list is its own tab with its own address.
- The wording of RUN CONTEXT is a file the admin can read on the screen, with one variable per value.
- The request the model receives is the same, character for character.
- The lists on the screen cannot drift from what the planner sends: they are read from the same texts.

**Non-Goals:**
- No variables for the other input blocks (the document list, the messages, WHATSAPP CHANNEL and the rest). They are lists or have branches, so a fixed text does not fit them.
- No change to the calendar block.
- No editing of a text, a variable or a value on the screen.
- No variable moves into the system instructions. Every new variable is in the input, so the stored part of the request stays the same for every client.
- The `{{tax_year}}` marks inside the document type catalog (`catalog.ts`) are not part of these texts and are not listed.

## Decisions

**The RUN CONTEXT text is `src/agents/shared/prompt/run_context.md`.** It holds the six lines as they are sent today, with these variables: `accountant_name`, `client_name`, `client_whatsapp`, `start_date`, `now_utc`, `accountant_timezone`, `now_local`, `time_since_last_message`. It is loaded once at start with `loadPrompt`, so a missing file stops the boot, like the other prompt files. It sits in the shared folder because the block is the same for every agent type. It is not added to `SHARED_PROMPT_SECTION_IDS`: that list is the blocks of the system instructions, and RUN CONTEXT is an input block. The test that refuses a prompt file no list names (`tests/promptSections.test.ts`) learns this one file by name.

**The opening and closing lines of the block stay in code.** They carry the per-request token and come from `fence` / `endFence`, the same helpers every block uses. Only the lines between them move to the file.

**`buildRunContextSection` keeps its name and its inputs.** It computes the same values as today (same `sanitizeInline` limits, same date formats, same `N/A (no messages sent yet)` text) and passes them to `renderTemplate`. Its callers and `docs/pipeline.md` do not change. The alternative was a new generic "render an input block from a file" helper; one block does not justify it.

**Values are filled in one pass.** `renderTemplate` replaces the marks of the file text only, and does not scan the values it writes. So a client name that holds `{{now_utc}}` reaches the model as typed. A test pins this, because the client name is client-sourced text.

**Sameness is proven by the existing stored inputs.** `tests/fixtures/plannerInput/*-input.txt` and `tests/runContextSection.test.ts` already pin the block. They must pass with no edit to a fixture. If a fixture needs an edit, the change is wrong.

**The backend describes every variable.** Each variable in the answer of `GET /api/admin/agent-types/:agentType` becomes `{ name, meaning, changes, group, places }`: `group` is `system` or `run_context`; `changes` is a short Hebrew text; `places` is the ids where it is used, in order (section ids for `system`, `['run_context']` for the other group). The names are found by scanning the texts, as today, so a mark added to a file shows up with no second list to edit. The Hebrew meaning and "changes" texts live next to the existing `PROMPT_PLACEHOLDER_MEANINGS`, typed so that a variable with no text does not compile. The alternative was to search the texts in the browser; that puts a second copy of the `{{name}}` pattern in the web code and the backend tests could not check the list.

**System variables are searched in every block, not only in the template.** Today the scan reads the template only. It moves to the section texts of all system blocks, so a variable added later to the scheduling contract is listed too. Today the result is the same.

**The RUN CONTEXT text reaches the screen on its input block.** The input block entry of RUN CONTEXT in the answer gains `text` (the file text, unfilled) and `id: 'run_context'`. Other input blocks have neither. The page draws the text with the same highlighting component the instructions use.

**The address of the block reuses the section address.** `#/agents/<agentType>/prompt/run_context` parses today as a section address. The page's "known section" check, its scroll, and its short mark are widened from "a section of the system blocks" to "a section of the system blocks, or an input block with an id". No new route shape. The ids cannot clash: a test checks that no section of the instructions is named `run_context`.

**The variables tab address is `#/agents/<agentType>/variables`.** It follows the `models` tab: `AgentTypeTab` becomes `'prompt' | 'variables' | 'models'`.

**The tab reuses the data the screen already loads.** The page loads the agent type once and keeps it across tabs.

**Card layout follows the admin screen rules.** One card per variable, full width, no numbers, Hebrew, right to left. The variable name is shown left to right inside the same yellow `llm-placeholder` mark the texts use. The places are shown as a row of small link chips under the meaning.

## Risks / Trade-offs

- [A stray space or line break in the new file changes the request and the stored cache start] → The stored planner inputs and the RUN CONTEXT test compare the block character for character; `loadPrompt` already drops a trailing line break and normalises Windows line ends.
- [The admin reads the tab as "all the values that change" and misses that the lists change too] → The opening note of the tab says it lists the `{{...}}` variables only, and that the prompt tab describes the blocks the code builds.
- [Someone later adds a variable to the system instructions that differs per client, which breaks the shared cache start] → Not new with this change; the comment on `PROMPT_PLACEHOLDERS` already forbids it, and the per-client variables of this change are all in the input.
- [`CLAUDE.md` says a section link names a section of the system instructions] → The task list updates that text for the `run_context` id.

## Migration Plan

One deploy, no database change. Rollback is a revert of the commit: the request text is the same before and after, so no stored data depends on the change.
