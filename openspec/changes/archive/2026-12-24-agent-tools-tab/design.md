## Context

See proposal.md for the motivation. What the code looks like today:

- The planner of each agent type offers one fixed tool list: `profile.tools`. The declaration of capital offers `DECISION_TOOLS` (15 tools, all defined in `src/agents/declarationOfCapital/decisionTools.ts`). The annual report offers `ANNUAL_REPORT_TOOLS` (18 tools, defined in the files of `src/agents/annualReport/tools/`; `endings.ts` holds six and `reminders.ts` holds three).
- A tool definition (`DecisionTool`) holds `name`, `description`, `params` and, on the annual report, `sharedName`: the name the engine knows the tool under. `toolJsonSchemas` builds what a provider receives, and reads `name`, `description` and `params` only.
- The agent type screen already receives the tools: `describeAgentType` returns `tools` (name, description, parameters, `terminal`), and the prompt tab shows them as its first group, one closed card per tool.
- The code checks list (`CODE_CHECKS`) names the tools of each planner check by shared name. `describeAgentTypeChecks(agentType)` already turns them into the names this agent type offers.
- The prompt texts name a tool between backticks (for example `` `tie_file` ``). The word "wait" also appears as a plain word, so a plain text search would be wrong for the tool `wait`.
- Each other tab loads its own data from its own route (`/documents`, `/stages`, `/functions`, `/checks`) and has its own component and its own `…Hash` function in `routePaths.ts`.

Constraint: the tools are the first part of every planner request, and the provider caches them. One changed character of a name, a description or a parameter changes every request and its cache.

## Goals / Non-Goals

**Goals:**

- One card per tool on its own tab, with an address, on both agent types.
- From a tool, one click to its code checks and to the instructions that name it.
- A tab that cannot differ from the request: it reads the same tool list the planner sends.
- Zero change of any request.

**Non-Goals:**

- No move of a tool to its own file, and no code of a tool on its card. The description and the parameters are the content of a tool, and the card shows both.
- No change of the tools group of the prompt tab, except one link per tool card.
- No link from a tool call in the conversation trace to the tool card. The address is there after this change, so this can be a later change.
- No Hebrew translation of a tool description or of a parameter description.

## Decisions

### 1. The Hebrew line is a required field of the tool definition

`DecisionTool` gets `doesHe: string`: one plain Hebrew line that says what the tool does. Every tool of `decisionTools.ts` and of `annualReport/tools/*.ts` writes it beside its description.

- It is required by the type, so a new tool without it does not compile.
- It is written per tool and per agent type, because the same shared tool can differ: `send_whatsapp_text` takes a send time on the declaration of capital and is sent at once on the annual report.
- `toolJsonSchemas` does not read it, so it is never sent. A test pins this (decision 5).

Alternative: one list of Hebrew lines keyed by shared tool name in `src/agents/shared/`. Rejected: one line would have to fit both agent types, and the line would sit far from the tool it describes.

Alternative: the lines in `web/src/i18n.tsx`. Rejected: a new tool would show an empty line until someone edits the web, and the code checks and the stages already keep their Hebrew names in the backend.

### 2. The description of the tools of one agent type

`describeAgentTypeTools(agentType, now)` in a new `src/agents/shared/agentTypeTools.ts`, with no database. As built, it takes no cache lifetime: the lifetime changes the cache marks only, and the tools do not read them. It returns `{ agentType, tools: [...] }`, one entry per tool of `profile.tools`, in that order:

- `name`, `description`, `parameters`, `terminal`: taken from `describeAgentType(...).tools`, so the tab and the prompt tab cannot differ;
- `does`: the `doesHe` of the tool;
- `checks`: `{ id, name }` of every check of the planner group of `describeAgentTypeChecks(agentType)` whose `tools` hold this tool name, in the order of that group. A check with an empty `tools` list (a check of the whole turn) is on no tool;
- `places`: the ids of the places whose text names the tool, in send order: every section of `describeAgentType(...).systemBlocks`, then every input block that has an `id` and a `text`. A place names a tool when its text holds the name between backticks (`` text.includes('`' + name + '`') ``).

It returns `undefined` for an agent type with no collector profile, as `describeAgentType` does.

Served by `GET /api/admin/agent-types/:agentType/tools`, behind `requireAdmin`, 404 for an unknown agent type, like the checks route.

Alternative: add the three new fields to `describeAgentType().tools` and load nothing new. Rejected: `describeAgentType` would import the code checks list, and every other tab has its own route and its own describer.

### 3. The web tab

- `routePaths.ts`: `tools` joins `AGENT_TYPE_TABS` after `variables`; `toolHash(agentType, toolName)`; `routeHash` and `parseHash` handle `#/agents/<type>/tools[/<name>]` like the functions tab. The header comment of the file lists the two new addresses.
- `AgentTypeTools.tsx`, built like `AgentTypeFunctions.tsx`: it loads the route, shows an opening note, then one `FoldCard` per tool. The top is the tool name badge, the ending mark the prompt tab already uses (`agentTypeToolTerminal`), the `CopyLink`, and the Hebrew line as the note. The body is: the description in a pane with a copy control, `SchemaBlock` for the parameters (as on the prompt tab), the checks as rows that link with `checkHash`, the places as rows that link with `sectionHash`.
- The label of a place is the label the variables tab shows for the same id. The function that builds it (`placeLabel` inside `VariablesTab`) moves out to a small shared component (`PlaceLabel`, exported from `AdminAgentType.tsx`), and both tabs use it. The tools tab reads the details of the agent type that `AdminAgentType` already loaded, passed as a prop.
- The `section` of the route is the tool name: its card opens, scrolls into view and is marked. An unknown name shows the "not found" note with the name, as the functions tab does.
- `AdminAgentType.tsx`: the new tab in the tab row; in the tools group of the prompt tab, the open body of a tool card gets one link to `toolHash(agentType, tool.name)`.
- `AgentTypeChecks.tsx`: the `Code` badge of a tool on a check card becomes a link to `toolHash(agentType, tool)`. The tool picker of the planner group does not change.
- Hebrew texts in `i18n.tsx`: the tab name "כלים", the opening note, the labels of the four parts, the "not found" note, the load error, the text of the link on the prompt tab.

### 4. The tab row

The annual report screen gets nine tabs. The row must stay one line in a 1440 pixel window. The tab name is short ("כלים"), so it is expected to fit with no style change. If it does not, the gap between the tabs of this row is made smaller; the tab text size does not change.

### 5. Tests

- `tests/agentTypeTools.test.ts`: fifteen tools for the declaration of capital and eighteen for the annual report, in the order of `describeAgentType(...).tools`; every tool has a `does` line that holds a Hebrew letter; the ending tools are marked; the checks of `set_company` hold `set_company_row_allows` and `set_company_in_quote` and no check of the whole turn; the checks of a tool on the annual report equal the checks the code checks describer gives for that tool; every place id of a tool is a section id or an input block id of the agent type; the places of `wait` hold only places that write `` `wait` `` between backticks.
- One case that pins the request: the JSON of `toolJsonSchemas(profile.tools)` of both agent types is compared with a hash written in the test before `doesHe` is added, and holds no key named `doesHe`.
- `tests/adminRoute.test.ts`: `#/agents/<type>/tools` and `#/agents/<type>/tools/<name>` parse and write back; another tab drops the tool name.
- The route: an admin gets the tools, a non-admin is refused, `no_such_type` is answered 404 (the same test file that covers the checks route).

## Risks / Trade-offs

- [A tool definition changes by mistake while `doesHe` is added, and every planner request changes] → The JSON of the tools of both agent types is pinned by a hash before the first edit, and the hash test passes with no edit after it.
- [The tab repeats the tools group of the prompt tab] → Accepted: the prompt tab shows the request in send order, and the new tab adds the Hebrew line, the checks, the places and an address. Each tool card of the prompt tab links to the new card.
- [A place that names a tool without backticks is not listed] → The prompt texts write tool names between backticks today. A plain text search would list the word "wait" in sentences that do not mean the tool. A missing row shows a row too few, and changes nothing in the system.
- [33 Hebrew lines are written in one go and some read badly] → They are shown only on this admin tab. The owner reads the tab at the end; a line is one field beside the tool.
- [Nine tabs do not fit in one row on the annual report screen] → Checked in a browser at 1440 pixels; the fallback is a smaller gap (decision 4).

## Migration Plan

No database change. Deploy as usual. Rollback is a revert of the commits.
