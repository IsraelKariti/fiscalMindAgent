## 1. List and tests

- [x] 1.1 Add `src/agents/shared/codeChecks.ts`: the entry type, the outcome kinds, the path of a check file built from `home`, `stage` and the id in camelCase, the loading of the file text, and an empty `CODE_CHECKS` list; verify `npm run typecheck` passes and a unit test shows `set_company_in_quote` gives a path that ends in `checks/planner/setCompanyInQuote.ts`
- [x] 1.2 Add `tests/codeChecks.test.ts` with the rules of design decision 4, and add it and the other new test files to the `test` script of `package.json`; verify `npm test` runs them, and that the "failure text outside a check file" rule lists the places that still wait (the number is printed and goes down to zero in group 3)

## 2. Pin the texts before any rule moves

For every task of this group: the new cases compare the full refusal text with an exact string, pass on the code as it is, and are committed before group 3 starts.

- [x] 2.1 Pin every rule of `injectionScanRules.ts`, `splitFileRules.ts`, `analyzeFileRules.ts` and `formIntakeRules.ts` in their existing test files; verify each rule of these files has a case with an exact text and `npm test` passes
- [x] 2.2 Pin every rule of the file check (`verifyChecks.ts`, `spouseIdentity.ts`, the `documentTypes/` modules) in `tests/verifyChecks.test.ts` and `tests/spouseIdentity.test.ts`; verify the same
- [x] 2.3 Pin every rule of `decisionSchema.ts` and `vehicleDeclaration.ts`, and for each tool one case with two broken rules that pins which rule answers; verify the same
- [x] 2.4 Pin every rule of `decisionJudge.ts`, `fileTies.ts`, `standaloneStep.ts` and the `tool_calls` and `ending` texts of `plan.ts`; verify the same
- [x] 2.5 Pin every rule of `annualReport/tools/*.ts` in `tests/annualReportTools.test.ts`, with one two-rule case per tool; verify the same

## 3. Move every check to its own file (no behavior change)

For every task of this group: each rule becomes one function in its own file under the right `checks` folder, the old place calls it, the entry is added to `CODE_CHECKS` with its Hebrew name, line and outcome, the pinned tests of group 2 pass with no edit, and `tests/codeChecks.test.ts` counts no waiting place in the files of the task.

- [x] 3.1 `injectionScanRules.ts` → `src/agents/shared/checks/injection_detection_llm/`; `splitFileRules.ts` and `analyzeFileRules.ts` → `declarationOfCapital/checks/file_splitting/` and `checks/file_classification/`; verify as stated above
- [x] 3.2 `formIntakeRules.ts` → `checks/questionnaire_schema_mapping/`, one file per drop reason; verify as stated above
- [x] 3.3 The file check (`verifyChecks.ts`, `spouseIdentity.ts`, the checks of the `documentTypes/` modules) → `checks/file_content_extraction/`, one file per check key, with `info_only` for `spouse_adopted` and `co_owners`; the skip notes stay in the code that runs the checks; verify as stated above
- [x] 3.4 `decisionSchema.ts`, first half (message, website download, evidence, proof by file, resolutions, instances) → `checks/planner/`; verify as stated above
- [x] 3.5 `decisionSchema.ts`, second half (company, stated cost, stated vehicle, added instances, retirements, team question) and `vehicleDeclaration.ts` → `checks/planner/`, keeping the existing keys as ids; verify as stated above
- [x] 3.6 `decisionJudge.ts` → `checks/planner/`; verify as stated above
- [x] 3.7 `fileTies.ts` (ids `tie_<code>`), `standaloneStep.ts` and the `tool_calls` and `ending` checks of `plan.ts` → `checks/planner/`; put `// not a check` on the programming-error throws; verify as stated above
- [x] 3.8 `annualReport/tools/*.ts` → `src/agents/annualReport/checks/planner/`; verify as stated above
- [x] 3.9 Go over the engine checks and set `agentTypes` on each check that only one agent type reaches, by reading its callers; verify with the test that every tool an entry names exists for each agent type the entry applies to
- [x] 3.10 Verify the whole group: `npm run typecheck` and `npm test` pass, `tests/codeChecks.test.ts` finds no waiting place, no file without an entry and no file that nobody calls, and the test files of group 2 show no edit since their commit (`git diff` on them is empty)

## 4. Description and API

- [x] 4.1 Add `src/agents/shared/agentTypeChecks.ts` (`describeAgentTypeChecks`) as in design decision 6; verify with `tests/agentTypeChecks.test.ts`: six groups for the capital type and five for the annual report type, tool names of each type, no stated-cost check on the annual report type, the code of `set_company_in_quote` holds both of its texts, `set_company_recognised` has the outcome "never fails"
- [x] 4.2 Add `GET /api/admin/agent-types/:agentType/checks` (`src/api/admin.ts`, `src/api/router.ts`) behind `requireAdmin`; verify that an admin gets the groups, a non-admin is refused and `no_such_type` is answered 404
- [ ] 4.3 Extend `scripts/copyPromptAssets.mjs` to copy the three `checks` folders; verify by running `npm run build` and reading the checks through `dist/` (the code of a check equals the one of the development run)

## 5. The tab

- [ ] 5.1 `web/src/components/admin/routePaths.ts`: add `checks` to `AGENT_TYPE_TABS` after `stages`, add `checkHash`, parse and write `#/agents/<type>/checks[/<id>]`; verify with new cases in `tests/adminRoute.test.ts`
- [ ] 5.2 `web/src/api.ts` and `web/src/i18n.tsx`: the types, the request and the Hebrew texts of the tab (tab name "בדיקות קוד", opening note, labels, the "not found" note); verify `npm run typecheck` and `npm run build:gui` pass
- [ ] 5.3 Add `web/src/components/admin/AgentTypeChecks.tsx`: the groups with their headers, the cards with the code of the file and its path, the tool picker of the planner group, the copy and copy-link controls; wire it in `AdminAgentType.tsx`; verify in a browser on both agent types: groups closed at first, a group opens, a card opens and shows every part, the picker narrows the planner group
- [ ] 5.4 Addresses: a check id opens its group and its card, scrolled into view and marked; a stage key opens its group; an unknown id shows the "not found" note; leaving the tab drops the id; verify each in a browser, with a refresh
- [ ] 5.5 `AgentTypeStages.tsx`: make the code check key a link to the group of the stage on the new tab; verify in a browser that `validate_file_split` opens `#/agents/declaration_of_capital/checks/file_splitting`
- [ ] 5.6 Check the tab in a 1440 pixel window and a 1920 pixel window, in Hebrew, right to left, with the code left to right; verify the tab row with seven tabs (eight on the annual report type) still fits (`tests/tabFit.test.ts` passes)

## 6. Docs and final checks

- [ ] 6.1 `CLAUDE.md`: add "Code check links" (`<site>/#/agents/<agentType>/checks/<checkId>` → the entry in `src/agents/shared/codeChecks.ts` gives the stage and the home; the file is `checks/<stageKey>/<checkId in camelCase>.ts` in that home); verify the section names no path that does not exist
- [ ] 6.2 `docs/agents.md`, `docs/pipeline.md` and the `add-llm-stage` skill: say that a new check is one function in its own file under a `checks` folder, with an entry in `CODE_CHECKS`; verify each file names `codeChecks.ts`
- [ ] 6.3 Final check: `npm run typecheck`, `npm test` and `npm run build:gui` pass, and `openspec validate agent-code-checks-tab --strict` passes
