## 1. Backend: RUN CONTEXT as a text file

- [x] 1.1 Create `src/agents/shared/prompt/run_context.md` with the six lines of the block as they are sent today and the variables `accountant_name`, `client_name`, `client_whatsapp`, `start_date`, `now_utc`, `accountant_timezone`, `now_local`, `time_since_last_message`. Load it once at module load with `loadPrompt`. Verify the build's copy step (`scripts/copyPromptAssets.mjs`) picks the file up: `npm run build` leaves it under `dist/`.
- [x] 1.2 Change `buildRunContextSection` in `src/agents/declarationOfCapital/prompt.ts` to compute the same values as today and fill the file text with `renderTemplate`; keep `fence` / `endFence`, the function name and its inputs. Verify `tests/runContextSection.test.ts` and the stored inputs under `tests/fixtures/plannerInput/` pass with no edit to a fixture.
- [x] 1.3 In `tests/runContextSection.test.ts`, add a test: a client named `דנה {{now_utc}}` gives a block whose client line holds `דנה {{now_utc}}` as typed. Add a test that every `{{name}}` of the file is filled (no `{{` is left in a block built from plain values). Verify both pass.
- [x] 1.4 In `tests/promptSections.test.ts`, let the "file that no list names" check accept `run_context.md` in the shared folder, and check that no section of either agent type's instructions has the id `run_context`. Verify the test file passes.

## 2. Backend: describe the variables

- [x] 2.1 Next to `PROMPT_PLACEHOLDER_MEANINGS`, add the Hebrew meaning and the Hebrew "when it changes" text for `tax_year` and for each RUN CONTEXT variable, typed so a variable with no text does not compile. Verify with `npm run typecheck`.
- [x] 2.2 In `src/agents/shared/agentTypeDescription.ts`, return each variable as `{ name, meaning, changes, group, places }`: scan the section texts of all system blocks for the `system` group (`places` = the section ids, in order) and the RUN CONTEXT text for the `run_context` group (`places` = `['run_context']`). Add `id` and `text` to the RUN CONTEXT entry of `inputBlocks`. Update the `AgentTypeDescription` type and its comments. Verify with `npm run typecheck`.
- [x] 2.3 In `tests/agentTypeDescription.test.ts`, add tests for both agent types: `tax_year` lists exactly the sections whose file holds `{{tax_year}}`, in template order (declaration of capital includes `goal`, annual report includes `opening`); the `run_context` group holds the eight variables, each with a meaning and a "changes" text; the RUN CONTEXT input block carries the file text with the marks unfilled and no other input block carries a text. Verify the test file passes.

## 3. Web: the tab in the address

- [x] 3.1 In `web/src/components/admin/routePaths.ts`, add `'variables'` to `AgentTypeTab`, write `#/agents/<agentType>/variables` in the hash builder, read it in `parseHash`, and add the address to the list in the file's top comment. Verify with new cases in `tests/adminRoute.test.ts`: the address parses to the variables tab and builds back to the same address, and `#/agents/<agentType>/prompt/run_context` parses to the prompt tab with that section.
- [x] 3.2 In `web/src/components/AdminDashboard.tsx`, make the `onTab` handler navigate to any of the three tabs (today it special-cases `models`). Verify with `npm run typecheck`.

## 4. Web: the variables tab

- [x] 4.1 In `web/src/api.ts`, update the types of the agent type answer: the new variable fields, and `id` / `text` on an input block. Verify with `npm run typecheck`.
- [x] 4.2 In `web/src/i18n.tsx`, add the tab name ("משתנים"), the tab's opening note (it lists the `{{...}}` variables only; the list is not sent to the model; the prompt tab describes the blocks the code builds), the two group titles, the empty-group text, and the labels "מתי משתנה" and "מופיע ב". Remove `agentTypeVariablesDesc` if nothing uses it. (The texts of this screen exist in Hebrew only, so there is no English copy to add.) Verify with `npm run typecheck`.
- [x] 4.3 In `web/src/components/admin/AdminAgentType.tsx`, show the three tabs in the order prompt, variables, models, and draw the variables tab: two groups, one full-width card per variable with the `{{name}}` mark, the meaning, the "changes" text, and one link chip per place (a section title from `systemBlocks[].sections`, "פתיחה" for an empty title, or the name RUN CONTEXT; `href` from `sectionHash`). Add the few styles the card needs next to the screen's existing styles. Verify in the browser: `#/agents/declaration_of_capital/variables` shows the `{{tax_year}}` card with its sections and the eight RUN CONTEXT cards.

## 5. Web: the prompt tab

- [x] 5.1 In `AdminAgentType.tsx`, remove the variables group from the prompt tab so the tools group comes first, and keep the yellow marking of `{{...}}` in the instruction text. Verify in the browser: the prompt tab starts with the tools and an open part still shows `{{tax_year}}` highlighted.
- [x] 5.2 On the RUN CONTEXT input card, show its text under its facts with the variables highlighted, a copy control for the text, and a copy-link control for its address. The text is six lines, so it is always shown: the card does not fold. Verify in the browser: the card shows `{{client_name}}` highlighted and no real name.
- [x] 5.3 Widen the page's "section the address names" handling (known check, open, scroll, short mark, the not-found note) to accept an input block with an id. Verify in the browser: `#/agents/annual_report_assistant/prompt/run_context` opens the RUN CONTEXT card in view, and `#/agents/annual_report_assistant/prompt/no_such_section` still shows the not-found note.

## 6. Docs

- [x] 6.1 In `CLAUDE.md`, "Section links": add `run_context` to the ids that map to `src/agents/shared/prompt/<sectionId>.md`, and say it is the RUN CONTEXT block of the input. Verify the text names all four shared ids.

## 7. Check the whole flow

- [x] 7.1 Run `npm run typecheck` and the test files touched above (`tests/runContextSection.test.ts`, `tests/promptSections.test.ts`, `tests/agentTypeDescription.test.ts`, `tests/adminRoute.test.ts`, `tests/plannerMessageCaching.test.ts`, `tests/cacheBlockMap.test.ts`); all pass, and `git status` shows no changed file under `tests/fixtures/`.
- [x] 7.2 In the browser on the dev stack (the user runs it), for both agent types: open the variables tab, refresh and land on the same tab, click a section chip and land on the prompt tab with that section open and in view, click the RUN CONTEXT chip and land on the RUN CONTEXT card, use the browser's back button and return to the variables tab. Check the header stays in place and the agents tab of the admin navigation stays highlighted.
- [x] 7.3 On the dev stack, let the planner run once for a test client and open the planner call (`npm run call -- "<link>"`): the RUN CONTEXT block holds the real accountant name, client name, phone and times, and no `{{`.
