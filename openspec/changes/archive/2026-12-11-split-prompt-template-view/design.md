## Context

See proposal.md for the motivation.

The prompt tab is `web/src/components/admin/AdminAgentType.tsx`. The template is the system block with key `template`. Today its card (`FoldCard`) shows the whole text in one `MarkdownPane`.

Both templates (`src/agents/declarationOfCapital/prompt.md`, `src/agents/annualReport/prompt.md`) have no markdown headings. Each part opens with a line that starts with bold text. There are two shapes:

- the title alone on the line: `**פעולה 1: בירור (הכלי \`set_required\`)**`
- the title and then the text on the same line: `**מטרה:** להסדיר את כל…`

Bold text inside a list item starts with `- `, so it never starts a line with `**`. The declaration of capital template has 19 such lines, the annual report template has 18.

## Goals / Non-Goals

**Goals:**

- Show the template as parts with no edit of any `prompt.md`.
- New agent types get the parts with no setup.
- Prove with a test that the parts hold the full template text.

**Non-Goals:**

- No change to the request the planner sends, to the system blocks or to caching.
- No parts for the other three system blocks or for tool descriptions.
- No search box and no address per part.

## Decisions

**1. The web cuts the text; the API stays as it is.**
The server already sends the template as one `text`. A pure function in the web (`web/src/components/admin/templateParts.ts`, `splitTemplateParts(text)`) returns `{ title, text }[]`. Alternative: the server returns the parts. Rejected: it changes the API for a display need, and the screen's promise "joined block texts equal the sent system instructions" is simpler to keep when the block text stays one field.

**2. The rule for a part start: a line that matches `^\*\*(.+?)\*\*`.**
The title is the bold text, with a closing `:` removed. The line itself stays in the text of the part, so both title shapes work the same way and no character is dropped. The text before the first match is the part "פתיחה"; the function returns it with an empty title and the screen fills in the Hebrew name. Each part keeps its own line breaks, so `parts.map(p => p.text).join('')` equals the input. Alternative: add `##` headings to the `prompt.md` files. Rejected: it changes the text the model reads and breaks the provider cache.

**3. A template with no bold title line gives one part.**
The card then shows that one part open, so the screen looks as it does today.

**4. Each part is a row with its own open state, kept in the template card.**
The card holds a set of open part indexes, so the open-all control can set all of them. A part row reuses the click and keyboard behavior of `FoldCard`'s top (role button, Enter and Space) but is drawn as a row inside the card (`agent-type-row`), not as a nested card. Backticks in a title are shown as inline code, left to right.

**5. The open part shows its text with `MarkdownPane`, as today.**
Same tone and `highlightPlaceholders`, so variables stay highlighted. Each open part has a `CopyButton` with the part text. The card keeps its own `CopyButton` with the full block text, placed in the card top row beside the open-all control.

**6. The test reads the real templates.**
`tests/templateParts.test.ts` runs the function on both `prompt.md` files and on small made-up texts. It checks the join equals the input, the first title, a title with text on the same line, and that a `- **…**` line starts no part.

## Risks / Trade-offs

- [A future template line starts with bold text that is not a title] → It becomes one more part. Nothing is lost, because the text is only cut, never changed. The test on the real files shows the part count when it changes.
- [All parts closed means Ctrl+F in the browser finds nothing] → The open-all control opens every part in one click.
- [A long title wraps on a narrow window] → The row lets the title wrap; the arrow stays at the row end.
