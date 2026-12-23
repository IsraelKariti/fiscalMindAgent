## Why

The planner of each agent type answers with tool calls. The agent type screen shows the tools only as one closed group at the top of the prompt tab: a name, the description and the parameters. The admin has no place that shows the tools as a list of their own, no address for one tool, and no way to go from a tool to the code checks of that tool or to the instructions that name it. The screen has a tab for the prompt, the variables, the documents, the stages, the code checks, the functions and the models, but not for the tools.

## What Changes

- The agent type screen gets a new tab, "כלים", as the third tab (after the variables tab), on both agent types. Address: `#/agents/<agentType>/tools`.
- The tab shows one card per tool the planner of this agent type offers, in the order the request carries the tools: 15 cards on the declaration of capital, 18 on the annual report.
- The top of a card shows the name of the tool as the request writes it, a mark on a tool that ends a run, and one line in Hebrew that says what the tool does.
- The open body of a card shows, each under a Hebrew label:
  - the description as the model receives it, with a copy control;
  - the parameters of the tool;
  - the code checks of the tool, each a link to its card on the code checks tab;
  - the places of the instructions that name the tool, each a link to that place on the prompt tab.
- Every card has its own address, `#/agents/<agentType>/tools/<toolName>`, and a copy-link control.
- Other tabs link to the new cards: a tool on a code check card, and a tool card of the prompt tab.
- Every tool gets one Hebrew line in the backend, beside its definition. The line is shown on the tab only. It is not sent to the model.
- The prompt tab keeps its tools group as it is: it shows the request in send order.
- What the system does stays the same. No tool name, description, parameter or order changes, so no request changes.
- Not included: moving each tool to its own file, and showing the code of a tool on its card. The tools of the declaration of capital stay in one file.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`: the screen has eight tabs; a new tools tab with its cards and addresses; a code check card and a tool card of the prompt tab link to the new cards.

## Impact

- Backend, new: the Hebrew line of every tool (a required field on the tool definition, in `src/agents/declarationOfCapital/decisionTools.ts` and in the files of `src/agents/annualReport/tools/`); the description of the tools of one agent type (`src/agents/shared/agentTypeTools.ts`); `GET /api/admin/agent-types/:agentType/tools` (admin only) in `src/api/admin.ts` and `src/api/router.ts`.
- Web: a new `AgentTypeTools.tsx`; the tab list, the route and `toolHash` in `routePaths.ts`; `AdminAgentType.tsx` (the tab, and the link on a tool card of the prompt tab); `AgentTypeChecks.tsx` (the tool names become links); `api.ts`; `i18n.tsx`.
- Tests: a new `tests/agentTypeTools.test.ts`; new cases in `tests/adminRoute.test.ts`; one case that pins the tools of both agent types as the request carries them.
- Docs: `CLAUDE.md` (a new "Tool links" section), `docs/agents.md`.
- No database change, no migration, no new dependency, no change of a prompt or of a request. No paid AI tests are needed.
