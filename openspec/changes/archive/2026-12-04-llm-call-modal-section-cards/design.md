## Context

`QueryPane` in `web/src/components/admin/AdminLlmCalls.tsx` shows a query as a list of collapsible sections (openspec `llm-call-modal-query-sections`). `querySectionsOf(text)` in `web/src/components/querySections.ts` returns the sections; each has `name`, `body` (the text between the borders) and `raw` (the section with its border lines). An open section renders `body` in one `CallPane`: a `<pre>` with `dir="auto"`, `max-height: 45vh` and its own scrollbar.

The section bodies are written by the builders in `src/agents/declarationOfCapital/prompt.ts`. Each builder writes its items in a fixed form:

- `buildFormAnswersSection`: `שאלה: …\nתשובה: …`, pairs joined by a blank line. An answer is client text and may hold several lines.
- `renderThreadMessage`: `[#N] <ISO time> | via: <channel> | FROM: …` then the text. Messages are joined by a blank line.
- `buildDocumentsSection`: one line per row, `[id: <uuid>] …`.
- `buildFilesSection`: an opening sentence, a blank line, then per message `Message #N …:`, `Attachments received and stored:` (or the "could NOT store" sentence), and per file `  - [file id: …] …` followed by `    <content analysis>`. Only file lines and analysis lines are indented.
- `buildDocumentFetchSection`: per site a block that starts with `— מקור: …`, blocks joined by a blank line, then a blank line and one closing sentence.
- `buildWhatsAppSection`: status lines, `approved templates:`, one `[template_id: …]` line per template, then optionally `not usable for this client (do not send):` and `[hidden] …` lines.
- `buildUnsentDraftsSection`: `[draft N] …` then the draft text, drafts joined by a blank line.
- `buildTeamQuestionsSection`: three instruction lines, a blank line, then `[question N] asked …` blocks joined by a blank line.
- `buildVerificationResultsSection`: one instruction line, then one `[document id: …]` line per file; or one note line when no file was checked.

The stored call holds the final text only, so the cut must be made from the text.

## Goals / Non-Goals

**Goals:**

- The admin sees where each item of a section starts and ends.
- The text the admin reads is the text the model received.
- No server, database or prompt change; old stored calls get the cards too.

**Non-Goals:**

- No parsing of an item into fields (no title, no status badge, no label/value layout).
- No cards for the four short sections or for the sections of other stages.
- No per-card copy button and no per-card collapse.
- No second level of cards outside `FILES`.
- No change to the collapsed list of sections, the header of a section or the copy buttons.

## Decisions

**Cut in the browser, by a rule per section name.** A pure function `sectionPartsOf(name, body)` returns an ordered list of parts: `{ kind: 'item', text }` or `{ kind: 'text', text }`. A small table maps a section name to its rule. The thread sections and `UNSENT DRAFTS` carry a long suffix in their name, so the table matches by the start of the name. A name with no rule returns one `text` part. Alternative: the server stores item offsets with the call — it needs a migration and gives nothing for old calls.

**A rule has three fields.**

- `itemStart`: a pattern for the first line of an item.
- `afterBlankOnly`: the start counts only on the first line of the body or after a blank line. Used where the item holds free text (questionnaire, thread, drafts, team questions), so a line inside a client message that imitates a start does not cut the card.
- `itemEnd`: what ends an item before the next start. `'blank'` for `WEBSITE DOWNLOADS` (the closing sentence follows a blank line). `'unindented'` for the file cards of `FILES` (the sentence about files that could not be stored ends the file card before it). A pattern for `WHATSAPP CHANNEL` (the `not usable for this client` line). Absent for the others: an item runs to the next start or to the end of the body.

**`FILES` has two levels.** A rule may carry an `inner` rule. The outer rule of `FILES` starts an item at `Message #digits`, after a blank line or at the start of the body (the groups are joined by a blank line). The text of each outer item is then cut again by the inner rule: item start is an indented `- ` line, `itemEnd` is `'unindented'`. An item part therefore has an optional `parts` list: when present, the card renders its parts (plain text and inner cards) instead of its text. Only `FILES` uses it; the function goes one level deep, not recursive without limit. Alternative: flat cards per file with the heading as plain text between them — the admin then cannot see at a glance which files came with which message.

The message header pattern is strict (`[#digits] ISO-time | via: `), not just `[#`.

**Whole lines only, nothing dropped.** The function splits the body on `\n` and groups whole lines. Blank lines at the start and end of a part are trimmed for display; a part that is only blank lines is dropped. A test checks that the non-blank lines of all parts, in order, equal the non-blank lines of the body.

**No item found → one text part.** `QueryPane` then renders the `CallPane` of today. This covers `(none configured)`, `(no messages yet)`, the empty-batch note of `VERIFICATION RESULTS` and any future format change.

**Rendering.** When the parts hold at least one item, the open section renders a container `div.llm-query-items` instead of `CallPane`. The container keeps the `45vh` limit and the single scrollbar of today, so a long thread still scrolls inside its section. Each part is a `<pre>` with `dir="auto"`, the same font, size, line height and `pre-wrap` as `.llm-pane`. An item part gets the card class and an `alt` class on every second item (counted over items only, so plain text between cards does not break the alternation). A text part has no border and no background. An item with `parts` renders a `div` card that holds one `<pre>` per inner part, with the inner card class on inner items.

**Colors.** Both shades come from the indigo of the input pane (`rgba(99, 102, 241, …)`), one lighter and one stronger, with the border of `.llm-pane-input`. No new color family, so the query area still reads as "input". An inner card has its own border and the darker surface of the modal as background, so it stands out on both outer shades.

**File placement.** `sectionPartsOf` and the rule table go in `web/src/components/querySections.ts`, beside `querySectionsOf`: same concern, same test style.

**Tests feed the real builders where they are exported.** `tests/querySectionItems.test.ts` builds bodies with `buildDocumentsSection`, `buildFilesSection`, `buildOldConversationParts`, `buildNewMessagesSection`, `buildFormAnswersSection`, `buildDocumentFetchSection`, `buildWhatsAppSection`, `buildUnsentDraftsSection`, `buildTeamQuestionsSection` and `buildVerificationResultsSection`, runs the text through `querySectionsOf`, then `sectionPartsOf`, and checks the count and the first line of the cards. A change of an item form in `prompt.ts` then fails a test instead of silently showing one box.

## Risks / Trade-offs

- A builder changes the first line of its items → the section falls back to one text box (the view of today); the builder-fed test fails and points at the rule.
- A questionnaire answer or a client message holds a blank line followed by a line that matches the item start → one extra card cut inside that item. The text is still complete and in order; only a border is in the wrong place. Accepted: the view is for reading, and the copy buttons give the exact text.
- The item rules repeat knowledge that lives in `prompt.ts` → kept to one small table, each row with a comment naming its builder.
- Many cards in a long thread → the container scrolls as the pane does today; no virtual list is needed at these sizes (tens of items).
