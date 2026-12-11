## Why

On the admin agent type screen, the template block (the agent type's `prompt.md`) is one text of about 200 lines. A person cannot see its structure or find one rule without scrolling through all of it. The file is already written as parts that each open with a bold title (for example "פעולה 1: בירור"), so the screen can show these parts one by one.

## What Changes

- The template card on the prompt tab shows the template as a list of parts, one row per part, in the order of the file.
- A part starts at each line of the template that opens with a bold title. The text before the first title is its own part, named "פתיחה".
- Each part row shows its title. A click on the row opens and closes its text. All parts are closed when the screen loads, so the admin first sees the list of titles.
- The card has one control that opens all parts, and closes all parts when they are all open.
- Each part has its own copy control. The copy control of the card still copies the whole template.
- Variables (`{{tax_year}}`) stay highlighted inside a part's text.
- Display only. The text sent to the LLM provider stays one unchanged text: no change to `prompt.md`, to the system blocks, to the cache marks or to caching.
- The other three system blocks (scheduling contract, input-safety rule, calendar) stay as they are.
- Works for every agent type with no per-type setup, because the parts are read from the template text itself.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`: the template block is shown as parts that open and close, instead of one full text. The requirement "The screen shows every block in the order it is sent" changes for the template card only, and a new requirement describes the parts.

## Impact

- Web only: `web/src/components/admin/AdminAgentType.tsx`, a new small pure function that cuts a template text into parts, `web/src/i18n.tsx` (three new Hebrew texts), `web/src/styles.css`.
- One new test file in `tests/`, added to the `test` script in `package.json`.
- No API change, no database change, no change to any prompt, no change to what the planner sends.
