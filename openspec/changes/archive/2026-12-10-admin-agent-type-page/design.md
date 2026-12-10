## Context

See proposal.md for the motivation.

Today the planner request of an agent type is put together in `src/agents/declarationOfCapital/prompt.ts`:

- `buildSystemPrompt(taxYear, now, profile)` returns one string: template + `KEEPALIVE_CONTRACT` + `buildUntrustedDataDoctrine(...)` + `buildUpcomingDatesBlock(now)`, joined with blank lines.
- `buildPrompt(...)` builds the input sections inline and orders them in five groups: fixed start, earlier messages, stable sections, volatile sections, new messages.

What differs between agent types is the collector profile (`CollectorProfile`: `promptTemplate`, `tools`, `intake`, `questions`, `catalog`, `features`), found with `profileFor(agentType)`.

The admin already has `GET /api/admin/llm-stages` (`src/llm/llmStages.ts`), which describes each LLM stage from the constants the call sites use. Its planner entry describes the input sections as one hand-written sentence, which can drift from the code.

Constraint: the planner request must stay byte-identical. The provider cache depends on it (openspec `planner-prompt-caching`).

## Goals / Non-Goals

**Goals:**
- One screen per agent type, fed by the same constants the planner uses, so it cannot drift.
- The system instructions shown as the real blocks, the input sections shown in the real order.

**Non-Goals:**
- Editing a prompt, a tool or a catalog from the admin panel.
- Showing one client's real request (the LLM calls screen does this).
- Describing the other LLM stages (classification, extraction, splitting). They are shared by the agent types and stay on the LLM stages tab.
- Removing or changing the LLM stages tab.

## Decisions

### 1. The system prompt becomes a list of named blocks
Add `systemPromptBlocks(taxYear, now, profile)` in `prompt.ts`. It returns an ordered list `{ key, text }` with the keys `template`, `scheduling_contract`, `input_safety`, `calendar`. `buildSystemPrompt` becomes `systemPromptBlocks(...).map(b => b.text).join('\n\n')`.

Why: the screen and the planner read the same list, so the blocks on the screen are the real blocks. The alternative, a second list written for the screen as `llmStages.ts` does today, drifts when someone adds a block.

A unit test pins the joined text to the current output, so the request stays byte-identical.

For the screen, the template block is taken unrendered (`profile.promptTemplate`), so `{{tax_year}}` stays visible. The other three blocks hold no placeholder.

### 2. The input order becomes a declared layout
Add `PLANNER_INPUT_LAYOUT` in `prompt.ts`: an ordered list of entries `{ name, group, appliesTo(profile), holds, presentWhen }`. `group` is one of `fixed`, `earlier`, `stable`, `volatile`, `new`. `holds` and `presentWhen` are short English sentences, as the notes in `llmStages.ts` are.

`buildPrompt` keeps building each section with its own function, but takes the order of the stable and the volatile sections from the layout (a map from section name to the built text, read in layout order). So moving a section means moving one line of the layout, and the screen follows.

Why not only a descriptive list beside `buildPrompt`: it would be a second source of truth. Why not a full rewrite of `buildPrompt` into a table of builders: each builder takes different arguments; a table would hide them behind one wide context object for no gain.

A unit test builds a prompt from a fixture that makes every section present, reads the section names from the fences of the output, and checks they equal the layout names filtered by `appliesTo`, in order. It runs for both profiles. A second test pins the full `contents` and `inputBlocks` of the existing prompt fixtures, so the refactor changes no byte.

`appliesTo` rules: SUBMITTED QUESTIONNAIRE needs `profile.intake === 'form'`; INTAKE QUESTIONS needs `profile.questions.length > 0`; WEBSITE DOWNLOADS needs `profile.features.documentFetch`. The apply step must confirm each rule against where `decide.ts` decides to pass the data, and correct the rule if the code differs.

### 3. One describer function, one endpoint
New module `src/agents/shared/agentTypeDescription.ts` with `describeAgentType(agentType, now)`. It returns:

- `agentType`
- `systemBlocks`: `{ key, text }[]` from decision 1
- `inputSections`: `{ name, group, holds, presentWhen }[]` from decision 2
- `tools`: `toolJsonSchemas(profile.tools)` plus `terminal: boolean` from `TERMINAL_TOOL_NAMES`
- `intake`: `profile.intake`, and `questions`: `{ key, textHe, decides }[]`
- `documentTypes`: `{ key, name }[]` from `profile.catalog`

It returns `undefined` when `profileFor(agentType)` finds no profile.

Handler `adminGetAgentType` in `src/api/admin.ts`, route `GET /api/admin/agent-types/:agentType` behind `requireAdmin` in `src/api/router.ts`. Unknown type → 404.

Name, description and icon are not in the answer: the web registry (`web/src/agents/registry.ts`) already holds them and the agents table reads them from there.

Block titles and notes ("changes at local midnight") are web strings in `i18n.tsx`, keyed by the block `key`. A block key the web does not know falls back to showing the key.

### 4. Web: a new route and a new component
- `route.ts`: `{ screen: 'agents' }` gets a sibling `{ screen: 'agentType'; agentType: string }` ↔ `#/agents/<agentType>`. `parseHash` reads `parts[1]`. The header comment lists the new address. (The comment that calls `#/agents` "all agent instances" is corrected to "agent types".)
- `AdminDashboard.tsx`: the agents tab button is active for both screens; renders `AdminAgentType`.
- `AdminAgents.tsx`: the row gets `onOpen(agentType)`, built the same way as the clickable row of `AccountantsTable.tsx` (including keyboard access).
- `AdminAgentType.tsx`: back link, header, then one card per part in a single column: system instructions (one collapsible block per entry, template open), input sections (grouped by `group` with the group name as a small heading), tools, intake questions, document types. Text panes reuse the pane, the placeholder highlight and the copy control of `AdminLlmStages.tsx`; move those helpers to `admin/shared.tsx` if they are private to that file.
- The prompt text is Hebrew, so the text panes are `dir="rtl"`; section names, tool names and keys are `mono` and `dir="ltr"`.

### 5. The LLM stages tab stays
It keeps its own planner entry. Its hand-written sentence about the input sections is replaced by a text generated from `PLANNER_INPUT_LAYOUT`, so there is one source. This is a wording change on an existing admin screen, with no requirement in the specs.

## Risks / Trade-offs

- [The refactor of `buildSystemPrompt` or `buildPrompt` changes a byte and every client's provider cache misses once] → Pin tests on the full output for both profiles, written and passing before the refactor, unchanged after it.
- [An `appliesTo` rule says a section is sent when the code does not send it] → The layout test runs per profile with a fixture that fills every input; the apply step checks the three rules against `decide.ts`.
- [The template is long (the capital template is large) and the screen gets heavy] → Only the template block is open on load; all other blocks and cards start closed.
- [The calendar block shows today's calendar while the template shows a placeholder, which can look inconsistent] → The note of each block says when its text changes.

## Migration Plan

No database change. Deploy as usual. Rollback is a revert of the commit.
