## Context

See proposal.md for the problem.

The query area of the call modal is drawn by `QueryPane` in `web/src/components/admin/AdminLlmCalls.tsx`:

- `CallPane` draws one text box: a `<pre dir="auto" style="text-align: right">` holding the whole text. It is also used for the schema, the response and the system instruction (some with `ltr`).
- `SectionBody` cuts an open section with `sectionPartsOf` (`web/src/components/querySections.ts`) and draws each part with `SectionPartView`: a `<pre dir="auto">` holding the whole item text. The CSS (`.llm-query-item`, `.llm-query-item-text` in `web/src/styles.css`) forces `text-align: right`.

`dir="auto"` reads the first strong letter of the element and applies that direction to every line in it. A document row starts with `[id: `, so the card is left to right, and the forced right alignment hides that fact. The row itself is written by `buildDocumentsSection` in `src/agents/declarationOfCapital/prompt.ts`: `[id: <uuid>] <name>[ — <description>] | status: <status>[ | <extra>]…`, always one line.

Industry practice for mixed text (W3C "Inline markup and bidirectional text in HTML"; the same rules are behind `<bdi>` and `unicode-bidi: isolate`): set the base direction per paragraph, and isolate each run of the opposite direction. First-strong detection is the common default (WhatsApp, `dir="auto"`); Google's Closure library uses a word-ratio rule instead (`goog.i18n.bidi.estimateDirection`, right to left above 40% RTL words), because first-strong fails on text that opens with a foreign word.

## Goals / Non-Goals

**Goals:**

- Every line of the query reads in the order it was written.
- One rule for the whole query area, so cards, plain lines and one-box sections behave the same.
- Pure functions for all decisions, tested without a browser.

**Non-Goals:**

- No change to the text of a card: no tags, no badges, no field per line, no hidden separators. An earlier draft of this change had them; the user chose to keep the text as the model received it.
- No change to the schema, response and system-instruction panes.
- No change to the prompt, the stored query, the section cut (`sectionPartsOf`) or the copy buttons.
- No per-card copy button.

## Decisions

**Direction per line, not per card.** A card often holds an English header line and a Hebrew body (thread messages, drafts, team questions). One direction per card is wrong for one of them. Each line of a text becomes its own block element with its own `dir`. Alternative: CSS `unicode-bidi: plaintext` on the `<pre>` gives per-line direction with no markup, but only by first-strong, which is the rule that fails here.

**Direction by word ratio, 40% threshold.** `lineDirectionOf(line, previous)` counts words that hold a Hebrew letter (U+0590–U+05FF) against words that hold a Latin letter and no Hebrew letter, after removing bracket pieces that hold no Hebrew (`/\[[^\]֐-׿]*\]/g`). More than 40% Hebrew → `rtl`, else `ltr`. No counted word → the direction of the previous line of the same box, `rtl` for the first. Alternative "any Hebrew letter → rtl" (the first idea in the discussion): it turns English-heavy lines with one Hebrew name (`VERIFICATION RESULTS`, file lines) right to left, and their English parts then show in reversed order. The 40% value is Closure's; it leans to RTL on purpose, because an RTL line with English pieces reads better than the reverse.

**Isolate the runs of the other direction.** `directionRunsOf(line, dir)` returns the line as ordered runs `{ text, isolate?: 'ltr' | 'rtl' }`; joining the run texts gives the line unchanged. The line is split into words by whitespace. In an `rtl` line a run starts at an English word and extends to the last English word reachable without crossing a Hebrew word or a separator word (`|`, `—`); words without letters inside the run (digits, punctuation) stay in it, those at its edges do not. In an `ltr` line the same with Hebrew and English swapped. Each isolated run renders as `<bdi dir="…">`; the rest is plain text. Separators break a run so two English fields in a Hebrew line keep the right-to-left field order. Alternative: wrap only known patterns (uuid, `key: value`) — it misses file names, URLs and future fields.

**One component for a text.** A small `BidiText` component takes a text, splits it on `\n`, and renders one `<div class="llm-line" dir=…>` per line with its runs; a blank line renders as an empty line of the same height. `CallPane` gets a `byLine` flag that `QueryPane` and `SectionBody` pass (for a section shown in one box); `SectionPartView` uses `BidiText` for plain parts and cards. The `<pre>` wrappers stay (font, `pre-wrap`, scroll), their `dir="auto"` and forced `text-align: right` go; `.llm-line` uses `text-align: start`, so alignment follows the line direction. Other panes do not pass `byLine` and are untouched.

**File placement.** `lineDirectionOf` and `directionRunsOf` go in a new `web/src/components/textDirection.ts`: they are not about cutting sections, and `querySections.ts` stays about borders and items. `BidiText` lives in `AdminLlmCalls.tsx` beside `CallPane`.

**Tests.** `tests/textDirection.test.ts` covers the two functions with the lines of the spec scenarios, and checks that the joined runs equal the input for every line, also for rows written by the real `buildDocumentsSection` (a pending row with extras, a `not_required` row).

## Risks / Trade-offs

- [A card mixes left-aligned and right-aligned lines] → This is the intended behavior and the same as WhatsApp does per paragraph; the browser check confirms it reads well on a thread card.
- [A line near the 40% threshold flips direction between two similar rows] → Only lines that mix both languages almost evenly are affected, and isolation keeps both directions readable; the threshold is one constant.
- [A long document row is still one long wrapped line] → Accepted: the user prefers the unchanged text; the row now wraps in the right order, with `status: pending` and the id readable as units.
- [A very long query renders many more DOM nodes (one block per line, plus runs)] → Sections start closed and render only when open; the text boxes outside sections are short. Checked on a real planner call in the browser check.
