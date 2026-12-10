## 1. Server: one source for the planner layout

- [x] 1.1 Add pin tests in `tests/` that store the full `systemInstruction`, `contents` and `inputBlocks` of `buildPrompt` for a fixture that fills every input, for both profiles (declaration of capital, annual report). Verify the tests pass on the unchanged code.
- [x] 1.2 Add `systemPromptBlocks(taxYear, now, profile)` in `src/agents/declarationOfCapital/prompt.ts` (keys `template`, `scheduling_contract`, `input_safety`, `calendar`) and make `buildSystemPrompt` join it. Verify the pin tests of 1.1 still pass unchanged.
- [x] 1.3 Add `PLANNER_INPUT_LAYOUT` in `prompt.ts` (name, group, `appliesTo`, `holds`, `presentWhen` for every section) and make `buildPrompt` take the order of the stable and volatile sections from it. Check the three `appliesTo` rules against `decide.ts`. Verify the pin tests of 1.1 still pass unchanged.
- [x] 1.4 Add a test that reads the section names from the fences of a built prompt and checks they equal the layout names filtered by `appliesTo`, in order, for both profiles. Verify the test passes, and fails when two layout lines are swapped.
- [x] 1.5 In `src/llm/llmStages.ts`, build the planner entry's input description from `PLANNER_INPUT_LAYOUT` instead of the hand-written sentence. Verify the `llmStages` unit test passes and the LLM stages tab still shows the planner input.

## 2. Server: the endpoint

- [x] 2.1 Add `describeAgentType(agentType, now)` in `src/agents/shared/agentTypeDescription.ts` (system blocks with the unrendered template, input sections, tools with the `terminal` mark, intake and questions, document types). Add a unit test: both agent types return four blocks in order; the annual report has `record_answer` and no `state_cost`; an unknown type returns `undefined`. Verify the test passes.
- [x] 2.2 Add the handler `adminGetAgentType` in `src/api/admin.ts` and the route `GET /api/admin/agent-types/:agentType` behind `requireAdmin` in `src/api/router.ts`; 404 for an unknown type. Verify on the dev stack: an admin gets the data, a non-admin is refused, `no_such_type` gets 404.

## 3. Web

- [x] 3.1 Add the `AgentTypeDetails` type and `api.adminGetAgentType(agentType)` in `web/src/api.ts`. Verify with `npm run typecheck`.
- [x] 3.2 Add the route `{ screen: 'agentType'; agentType }` ↔ `#/agents/<agentType>` in `web/src/components/admin/route.ts` (type, `routeHash`, `parseHash`, header comment) and keep the agents tab highlighted for it in `AdminDashboard.tsx`. Verify that `#/agents/annual_report_assistant` survives a refresh with the agents tab highlighted.
- [x] 3.3 Make the rows of `AdminAgents.tsx` clickable (mouse and keyboard) with `onOpen(agentType)`, wired in `AdminDashboard.tsx`. Verify a click on each row opens its address.
- [x] 3.4 Build `web/src/components/admin/AdminAgentType.tsx`: back link, header (icon, name, description, id), loading, error and "agent type does not exist" states. Add the strings to `web/src/i18n.tsx`. Verify `#/agents/no_such_type` shows the not-found note and the way back.
- [x] 3.5 Add the system instructions card: one collapsible block per entry with title, note, full text, placeholder highlight and copy control; the template block open on load. Move the shared pane/copy/highlight helpers out of `AdminLlmStages.tsx` into `admin/shared.tsx` if needed. Verify in the browser that the four blocks show in order for both agent types and that copy gives one block's text.
- [x] 3.6 Add the input sections card (grouped, in order), the tools card (name, description, parameters, ending-tool mark), the intake questions card and the document types card, with their styles. Verify in the browser against the spec scenarios: INTAKE QUESTIONS only on the annual report, `record_answer` only on the annual report, the questionnaire note on the declaration of capital.

## 4. Finish

- [x] 4.1 Update `docs/agents.md` (the admin screens list, the new endpoint) and `docs/pipeline.md` (`systemPromptBlocks`, the layout) so each names the new functions.
- [x] 4.2 Run `npm run typecheck` and the test suite, then commit and push per the repo Git workflow.

## 5. Layout changes after the first review

- [x] 5.1 Server: Hebrew notes in `PLANNER_INPUT_LAYOUT`, `PROMPT_PLACEHOLDER_MEANINGS`, `PLANNER_CACHE_BOUNDARY_GROUPS`; `describeAgentType` returns `variables`, `inputBlocks` and a `cacheMark` per block. Verify `tests/agentTypeDescription.test.ts` passes.
- [x] 5.2 Web: the screen shows the parts in send order (tools, system instructions, input), one card per block with no numbers, the cache marks with an icon, the "משתנים" area, no intake questions area for a type without questions, Hebrew and RTL texts, "blocks" wording. Verify in the browser for both agent types.
- [x] 5.3 Web: the screen uses the whole width up to 1600px (`.admin-main-wide`). Verify 24px side margins at 1440px and 160px at 1920px.
- [x] 5.4 Web: a card opens and closes on a click on its top; no show/hide button. Verify in the browser: click on the note opens, click in the text keeps it open, Enter toggles.
- [x] 5.5 A cache mark says only "saved to the cache" and its lifetime (5 minutes or one hour, from the admin setting). Verify the unit test and the browser.
