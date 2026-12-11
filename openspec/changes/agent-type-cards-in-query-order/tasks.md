## 1. Backend: a block names its list

- [x] 1.1 In `src/agents/shared/agentTypeDescription.ts` add the optional field `list: 'questions' | 'documentTypes'` to an `inputBlocks` entry and set it by section name (`INTAKE_QUESTIONS_SECTION` → `questions`, `TYPE_REQUIREMENTS_SECTION` → `documentTypes`); verify with `npm run typecheck`
- [x] 1.2 In `tests/agentTypeDescription.test.ts` assert: both agent types have exactly one block with `list: 'documentTypes'` and it is DOCUMENT TYPE REQUIREMENTS; the annual report has exactly one block with `list: 'questions'` and it is INTAKE QUESTIONS; the capital declaration has none; both listed blocks come before MESSAGE THREAD - NEW MESSAGES; verify the test file passes

## 2. Block level: one card in all three parts

- [x] 2.1 Add `list` to the input block type in `web/src/api.ts`; verify with `npm run typecheck`
- [x] 2.2 In `web/src/components/admin/AdminAgentType.tsx` render each input block through `FoldCard`: head = block name (+ copy-link for RUN CONTEXT), note = what it holds, body = "when sent" and "how often it changes", then the RUN CONTEXT text; keep `data-input-block`, `data-section-id`, the linked mark and open-on-address; verify `#/agents/<type>/prompt/run_context` still opens and scrolls to the block
- [x] 2.3 Render each tool as its own `FoldCard` (head = name + terminal badge, body = description + parameters) and remove the outer tools card; verify the ending tools show their mark while closed

## 3. Section level and the lists

- [x] 3.1 Extract the row style of the template parts into one shared section row class and use it for the template parts; verify the template parts open, close, copy and link as before
- [x] 3.2 Draw the questions rows and the document type rows inside the open body of the block that names the list, with the shared section row class and a small title with the count; verify the rows show the same content as before
- [x] 3.3 Remove the two areas below the input (`data-part="questions"`, `data-part="documents"`) and update the component's doc comment; remove `agentTypeQuestionsDesc` and `agentTypeDocsDesc` from `web/src/i18n.tsx` if unused; verify with a search that no reference is left

## 4. Part level: colors

- [x] 4.1 In the screen's stylesheet set one color per part (`data-part` tools / system / input) through a CSS variable read by the part header accent and the side rail of its blocks; do not use the cache-mark yellow or the linked cyan; verify the three computed colors differ
- [x] 4.2 Style the three levels so they read as levels: block cards indented under the part header, section rows indented inside the card with a lighter frame and a smaller title; verify by eye in 5.1

## 5. Verify

- [x] 5.1 Open `#/agents/annual_report_assistant` in a headless browser with a minted admin cookie and take screenshots: three part colors; a closed tool, system block and input block have the same frame and head layout; INTAKE QUESTIONS opens to a list titled 17 and DOCUMENT TYPE REQUIREMENTS to a list titled 26; the last card is MESSAGE THREAD - NEW MESSAGES with its cache mark
- [x] 5.2 Open `#/agents/declaration_of_capital`: no questions list anywhere, the document types list sits inside DOCUMENT TYPE REQUIREMENTS, the four cache marks keep their numbers, nothing follows the last input block
- [x] 5.3 Run `npm run typecheck` and the test suite; both pass

## 6. Parts close and open

- [x] 6.1 In `AdminAgentType.tsx` add a part component whose title bar closes and opens its blocks (open at first, opened by an address inside it) and use it for the tools, the system instructions and the input; verify in a headless browser that a click hides the blocks of that part only and a second click shows them

## 7. Earlier messages: one block per message

- [x] 7.1 Declare in `PLANNER_INPUT_LAYOUT` that the earlier messages are sent as one block per message, serve it on the input block (`oneBlockPer`), and assert in `tests/agentTypeDescription.test.ts` that only that block carries it; verify the test passes
- [x] 7.2 On the screen show the label and the pile look on the closed card and the explanation with example blocks in the open card; verify in a headless browser on both agent types
