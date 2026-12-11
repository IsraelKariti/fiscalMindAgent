## Why

On the agent type screen, the "משתנים" area sits at the top of the prompt tab, before the tools. The prompt tab says it shows everything the agent sends to the model, block after block, in send order. The variables area is not sent to the model: it is a help list for the admin that explains each `{{...}}` mark. So it is in the wrong place, and it reads like the first block of the request.

The list is also incomplete. It shows `{{tax_year}}` only, but the code fills in more single values on every run: the client name, the accountant name, the clock. Those sit in the RUN CONTEXT block of the input, and the code builds that block line by line, so its wording is hidden inside the code. The admin cannot read it on the screen and cannot see which values go into it.

## What Changes

- The agent type screen gets a third tab, "משתנים", between "פרומפט" and "מודלים". Its address is `#/agents/<agentType>/variables`.
- The RUN CONTEXT block becomes a fixed text with `{{...}}` marks, kept in one file. The code fills the marks at call time. There is one mark per value: the accountant name, the client name, the client's WhatsApp number, the start date, the current time (UTC), the accountant's timezone, the local time, and the time since the last message.
- The text the model receives does not change: the RUN CONTEXT block has the same lines, in the same order, with the same values, in the same place of the input. The cache marks and the cost stay the same.
- The variables tab shows one card per `{{...}}` variable, in two groups: the variables of the system instructions (today `{{tax_year}}`) and the variables of RUN CONTEXT. A card shows the variable as the text writes it, its meaning, when its value changes, and where it is used. Each place is a link that opens it on the prompt tab.
- The prompt tab no longer shows the variables area. It starts with the tools. The variables stay highlighted in the text of the instructions, as today.
- On the prompt tab, the RUN CONTEXT block also shows its text, with the `{{...}}` marks highlighted. It gets its own address, `#/agents/<agentType>/prompt/run_context`.
- The other input blocks (the document list, the messages and the rest) stay built by the code and get no variables: they are lists, or blocks that are sent only sometimes. The calendar block also stays as it is.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`: the variables area moves from the prompt tab to its own tab with its own address and lists more variables; the tabs requirement changes from two tabs to three; the RUN CONTEXT block gets its own text file with variables, shows that text on the prompt tab, and gets its own address.

## Impact

- Backend: a new text file `src/agents/shared/prompt/run_context.md`; `buildRunContextSection` in `src/agents/declarationOfCapital/prompt.ts` fills that text and no longer writes the lines itself; `src/agents/shared/agentTypeDescription.ts` describes the variables of both groups and the RUN CONTEXT text. The answer of `GET /api/admin/agent-types/:agentType` gains fields; nothing is removed.
- Web: `web/src/components/admin/AdminAgentType.tsx` (tabs, the new tab body, the prompt tab without the variables area, the RUN CONTEXT text and its address), `web/src/components/admin/routePaths.ts` (the `variables` tab in the address), `web/src/components/AdminDashboard.tsx` (tab navigation), `web/src/api.ts`, `web/src/i18n.tsx`, the screen's styles.
- Tests: `tests/agentTypeDescription.test.ts`, `tests/adminRoute.test.ts`, `tests/runContextSection.test.ts`, `tests/promptSections.test.ts`. The stored planner inputs under `tests/fixtures/plannerInput/` must pass unchanged.
- Docs: the "Section links" part of `CLAUDE.md` names the new `run_context` id.
- No change to the text of any request, to the database or to the cache marks.
