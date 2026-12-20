## Context

See proposal.md - Why. The title of a template part reaches the screen in one place: `describeAgentType` (`src/agents/shared/agentTypeDescription.ts`) sets `title: promptSectionTitle(section.text)` for each part, and the web shows that `title` on the prompt tab and on the variables tab. The names of the four blocks are four strings in `web/src/i18n.tsx` (`agentTypeBlockTitles`), with their notes in `agentTypeBlockNotes`.

The bold title is part of the prompt the model receives. The planner's request is cached, and two fixtures (`tests/fixtures/systemPrompt/`, `tests/fixtures/plannerInput/`) pin its text.

## Goals / Non-Goals

**Goals:**
- Every row title of the template block is short and fits one line.
- The block names say what the block does.

**Non-Goals:**
- No change to any prompt file. The model receives the same text.
- No change to section ids, section links or the order of the parts.
- No rename of the text on other screens that says "תבנית ההנחיות" (the LLM stages screen): it describes another thing.

## Decisions

**1. Shorten the title on the screen only, not in the prompt file.**
The title in the file also tells the model which tools belong to the action. Removing the tools from the file changes the prompt, so it needs the paid AI tests and it breaks the cache once. The complaint is about the screen, so the screen gets a short title and the file keeps the full one.
Alternative: rewrite the titles in the files. Rejected for the reason above.

**2. The short title is derived by a rule, not written by hand per part.**
Rule: take the bold title and cut it before the first " (" or the first " - ", whichever comes first. A new part gets a short title with no extra work, and the two agent types follow one rule.
Checked on every part of both agent types today: every result is a clear name, and no two parts of one type get the same result. Examples: "פעולה 1ב: עדכון הרשימה לאחר בירור", "השאלון הקבוע", "משק הבית", "שרשור ההודעות", "התזכורת הקבועה", "ניסוח ההודעה", "קביעת `send_at`" (unchanged), "התנהלות ב-WhatsApp" (unchanged: the hyphen has no spaces).
Alternative: a hand-written name per part in a list. Rejected: a second list to keep in step with the files.

**3. The rule lives in the backend, next to `promptSectionTitle`.**
A new function `promptSectionShortTitle` in `src/agents/shared/promptFile.ts` calls `promptSectionTitle` and cuts the result. `describeAgentType` uses it for `title`. The web needs no change for the part titles: it already shows `title`. `promptSectionTitle` stays, for the tests that read the full title.

**4. A test guards the two promises of the rule.**
For both agent types: every part but the opening has a non-empty short title, no short title holds a backtick-quoted tool list in brackets (no " ("), and the short titles of one type are all different.

**5. Block names: four new strings, and the one note that says "התבנית".**
`agentTypeBlockTitles` gets the four names of the spec. The note of `scheduling_contract` says "מתווסף אחרי התבנית, כך ששינוי בתבנית…"; it changes to speak of "הוראות העבודה". The code name pill beside the name stays as is.

## Risks / Trade-offs

- [A future title where " - " or " (" is part of the name itself gets cut too early] → the uniqueness test fails when two parts collide; a bad but unique cut shows on the screen only, and the fix is to reword the title.
- [The short title hides which tools a part covers] → the open part shows the full first line, one click away.
