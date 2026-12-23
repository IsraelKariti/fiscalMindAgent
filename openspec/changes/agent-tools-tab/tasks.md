## 1. Pin the request, then add the Hebrew lines

- [x] 1.1 Add `tests/agentTypeTools.test.ts` with one case that hashes `JSON.stringify(toolJsonSchemas(profile.tools))` of both agent types and compares each with a constant taken from the code as it is; add the file to the `test` script of `package.json`; verify `npm test` runs it and it passes before any tool definition is touched
- [x] 1.2 Add the required field `doesHe` to `DecisionTool` (`src/agents/declarationOfCapital/decisionTools.ts`) and write the Hebrew line of the 15 tools of that file; verify `npm run typecheck` passes for this file and the hash case of 1.1 passes with no edit
- [x] 1.3 Write the Hebrew line of the 18 tools of `src/agents/annualReport/tools/*.ts`; verify `npm run typecheck` passes, the hash case of 1.1 passes with no edit, and a new case shows that no tool JSON holds a key named `doesHe`

## 2. Description and API

- [x] 2.1 Add `src/agents/shared/agentTypeTools.ts` (`describeAgentTypeTools`) as in design decision 2; verify with new cases in `tests/agentTypeTools.test.ts`: fifteen tools for the capital type and eighteen for the annual report type in the order of `describeAgentType(...).tools`, every `does` line holds a Hebrew letter, the ending tools are marked, and an unknown agent type gives `undefined`
- [x] 2.2 Cover the checks and the places of a tool in `tests/agentTypeTools.test.ts`: the checks of `set_company` hold `set_company_row_allows` and `set_company_in_quote` and no check of the whole turn; the checks of `set_managing_company_of_document` equal the checks `describeAgentTypeChecks` gives for that tool; every place id is a section id or an input block id of the agent type; every place of `wait` writes `` `wait` `` between backticks; verify the cases pass
- [x] 2.3 Add `GET /api/admin/agent-types/:agentType/tools` (`src/api/admin.ts`, `src/api/router.ts`) behind `requireAdmin`; verify, beside the cases of the checks route, that an admin gets the tools, a non-admin is refused and `no_such_type` is answered 404

## 3. The tab

- [x] 3.1 `web/src/components/admin/routePaths.ts`: add `tools` to `AGENT_TYPE_TABS` after `variables`, add `toolHash`, parse and write `#/agents/<type>/tools[/<name>]`, and list the two addresses in the header comment; verify with new cases in `tests/adminRoute.test.ts` (parse, write back, another tab drops the tool name)
- [x] 3.2 `web/src/api.ts` and `web/src/i18n.tsx`: the types, the request and the Hebrew texts of the tab (tab name "כלים", opening note, the four labels, the "not found" note, the load error, the text of the link on the prompt tab); verify `npm run typecheck` and `npm run build:gui` pass
- [x] 3.3 Move the label of a place out of `VariablesTab` in `AdminAgentType.tsx` to a shared component; verify in a browser that the places on the variables tab of both agent types read as before
- [x] 3.4 Add `web/src/components/admin/AgentTypeTools.tsx` as in design decision 3 and wire it in `AdminAgentType.tsx`; verify in a browser on both agent types: every card closed at first, the name, the ending mark and the Hebrew line on the top, a card opens and shows the description, the parameters, the checks and the places, and a tool with no check or no place shows no empty part
- [x] 3.5 Addresses: a tool name opens its card, scrolled into view and marked; an unknown name shows the "not found" note; the copy-link control copies the address and does not open the card; leaving the tab drops the name; verify each in a browser, with a refresh
- [x] 3.6 Links out of a tool card: a check row opens that check card on the code checks tab, a place row opens that place on the prompt tab; verify in a browser with `set_company` on the capital screen and `set_managing_company_of_document` on the annual report screen
- [x] 3.7 Links into the tab: in `AgentTypeChecks.tsx` a tool on a check card links to its tool card; in `AdminAgentType.tsx` the open body of a tool card of the prompt tab links to its tool card; verify both in a browser on both agent types, and that the tool picker of the planner group works as before
- [x] 3.8 Check the tab in a 1440 pixel window and a 1920 pixel window, in Hebrew, right to left, with the description and the parameters left to right; verify the tab row is one line with eight tabs on the capital screen and nine on the annual report screen

## 4. Docs and final checks

- [x] 4.1 `CLAUDE.md`: add "Tool links" (`<site>/#/agents/<agentType>/tools/<toolName>` → for `declaration_of_capital` the entry with that name in `src/agents/declarationOfCapital/decisionTools.ts`; for `annual_report_assistant` the tool with that name in the files of `src/agents/annualReport/tools/`, listed in `index.ts` and named in `names.ts`; its checks are the entries of `src/agents/shared/codeCheckEntries/` that name its shared tool); verify the section names no path that does not exist
- [x] 4.2 `docs/agents.md`: say that every tool carries a Hebrew line (`doesHe`) that the tools tab shows and no request carries, and name `agentTypeTools.ts` and the new route; verify the file names both
- [x] 4.3 Final check: `npm run typecheck`, `npm test` and `npm run build:gui` pass, and `openspec validate agent-tools-tab --strict` passes
