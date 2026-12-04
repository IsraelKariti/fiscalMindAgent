## Why

The cards of a query section in the call modal are hard to read when a line holds Hebrew and English together. A document row starts with `[id: …]`, so the browser lays the whole card out left to right, and the Hebrew parts land in the wrong order: the row `[id: 0cb0b2ae-…] אישור יתרת משכנתא ליום 31.12.2025 — בנק הפועלים | status: pending | …` shows its last line as `.כלולה באישור יתרות העו"ש הרגיל — נדרש לה אישור נפרד`, with the period before the first word.

The cause is the rule the browser uses (`dir="auto"`): the first letter of the text sets the direction of the whole block. Messaging apps use the same rule and look fine only because a Hebrew message starts with a Hebrew letter. Our lines start with a machine value.

## What Changes

- The query text of the call modal is laid out line by line. Each line gets its own direction, set by the words of the line and not by its first letter: a line whose words are mostly Hebrew is right to left, a line whose words are mostly English is left to right.
- A piece in the other direction inside a line (an id, `status: pending`, a file name, a Hebrew name inside an English line) is isolated: it reads as one unit and it does not move the words around it.
- The text itself does not change. Every character the model received is shown, in the same line, with no tag, label or line break added and none removed. Only the direction of the display changes.
- Unchanged: the copy button of a section, the copy button of the whole query, the query that is sent to the model and stored, and the way a section is cut into cards.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `conversation-trace`: the requirement "An open query section shows its items as cards" changes in one sentence (the text of a card is unchanged, only the direction of each line is set), and one requirement is added: the direction of each line of the query text.

## Impact

- `web/src/components/admin/AdminLlmCalls.tsx`: `CallPane` (query panes only), `SectionPartView`.
- New pure module `web/src/components/textDirection.ts` (line direction, isolated runs) and its test `tests/textDirection.test.ts`, added to the `test` script in `package.json`.
- `web/src/styles.css`: the `.llm-query-item*` rules, a new rule for lines.
- No server, database, prompt or API change. Old stored calls get the new view too.
