## Context

See proposal.md — Why.

The prompt tab (`AdminAgentType.tsx`) draws three groups, then two more areas:
- Tools: one `FoldCard` that holds every tool as an inner item.
- System instructions: one `FoldCard` per block (Hebrew title, code name badge, note, folded text). The template block holds `TemplateParts` rows.
- Input: one plain `<section className="card">` per block: name badge, a `<dl>` of three facts, no note line, no fold. RUN CONTEXT adds its text.
- Below: the questions area and the document types area, from `details.questions` and `details.documentTypes`.

The order of the input blocks comes from `PLANNER_INPUT_LAYOUT` through `describeAgentType` (`agentTypeDescription.ts`). The two lists have no link to a block today.

All three groups share one group head and one side-rail style, so the parts differ only by their title.

## Goals / Non-Goals

**Goals:**
- Every card of the prompt tab is at the place its content has in the request.
- One component per level: part, block, section. A block looks the same in every part because it is the same component.
- The link between a list and its block is declared once, on the backend.

**Non-Goals:**
- No change to the request, to `PLANNER_INPUT_LAYOUT`, or to the content of the lists.
- No change to the variables tab, the models tab or the LLM stages page.
- No address (link) for the two lists or for a tool.
- No Hebrew titles for input blocks or tools: their name as the request writes it stays the title.

## Decisions

**1. The backend names the list of a block.** Each entry of `inputBlocks` gets an optional field `list: 'questions' | 'documentTypes'`. `describeAgentType` sets it by section name: `INTAKE_QUESTIONS_SECTION` → `questions`, `TYPE_REQUIREMENTS_SECTION` → `documentTypes`. The lists themselves stay in `details.questions` and `details.documentTypes`.
- Alternative: match the block name in the web code. Rejected: the screen would hold a copy of two section names and break silently on a rename.

**2. `FoldCard` is the one block card.** Tools, system blocks and input blocks all render through it. It already has what a block needs: chevron, head, note, body, `sectionId`, `linked`, `openNow`.
- Input block: head = `BlockName` + the copy-link control (RUN CONTEXT only); note = `block.holds`; body = the two remaining facts ("when sent", "how often it changes"), then the RUN CONTEXT text or the list. `data-input-block` moves onto the card (a pass-through prop), since the tests and the cache-mark code look for it.
- Tool: head = `BlockName` + the terminal badge; no note; body = description + `SchemaBlock`. The outer "tools" `FoldCard` and the `agent-type-item` rows are removed. The count on the part header already says how many tools there are.
- System block: unchanged.
- Alternative: keep the three facts of an input block always visible. Rejected by the owner: the closed card shows name + what it holds.

**3. One section row component.** The row markup inside `TemplateParts` (top with chevron and title, optional body) is the section level. The questions list and the document types list use the same row class, with no fold: a question row shows text, key and decided types; a type row shows name and key. A list has a small title with its count above its rows ("שאלות הפתיחה 17"). The class `agent-type-list`/`agent-type-row` is replaced by the shared section row class so the two cannot drift.
- The list is not folded a second time: its block is already closed at first, and a fold inside a fold hides the content two clicks deep.

**4. A part has a color.** Each `agent-type-group` sets one CSS variable (`--part-color`) from its `data-part`: tools, system, input. The group head's side accent and the rail of the group body read the variable. Colors come from the existing palette of the stylesheet (the current purple stays for the system instructions; tools and input take two other existing accent colors). The cache mark keeps its yellow and the linked highlight keeps its cyan, so neither is used as a part color.

**5. The two bottom areas are deleted**, with `agentTypeQuestionsDesc` and `agentTypeDocsDesc` in `i18n.tsx` if nothing else uses them. The titles are kept for the list titles.

## Risks / Trade-offs

- ["When sent" and "how often it changes" are one click away] → accepted by the owner; the note line keeps the most useful fact visible.
- [11 tool cards make the tools part longer than one closed card] → each closed card is one line (name + mark), and the mark on ending tools is now visible without opening anything.
- [An agent type with questions whose layout does not send INTAKE QUESTIONS would lose the list] → both use the same condition today; a test asserts the link (tasks 1.2).
- [A selector used by a UI check breaks when markup moves] → keep `data-part`, `data-input-block`, `data-section-id`, `data-template-part`, `data-cache-mark` on the new markup.
