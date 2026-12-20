## Why

On the prompt tab of the agent type screen (`#/agents/<agentType>`), the rows of the template block are hard to scan. A row shows the whole bold title of its file, and many titles carry a list of tools in brackets, so one row runs over two or three lines (for example "פעולה 3: סיום הריצה (הכלים `ask_next_questionnaire_question` / `send_free_text_whatsapp_message_to_client` / …)"). The names of the four blocks of the system instructions ("תבנית ההנחיות", "חוזה הסיום והתזמון", "כלל אבטחת הקלט", "לוח התאריכים") are developer words: a person who does not know the code cannot tell what each block does.

## What Changes

- A row of the template block shows a **short title**: the bold title of the part's file, cut before the first " (" and before the first " - ". The row "פעולה 3: סיום הריצה (הכלים …)" becomes "פעולה 3: סיום הריצה"; "רקע מקצועי - הדוח השנתי ליחיד (טופס 1301)" becomes "רקע מקצועי".
- The text of the part does not change. The open part still shows the whole first line, tools included. The prompt the model receives stays the same, character for character.
- The variables tab names a part by the same short title.
- The four blocks of the system instructions get plain Hebrew names:
  - `template`: "הוראות העבודה של הסוכן" (was "תבנית ההנחיות")
  - `scheduling_contract`: "איך כל ריצה מסתיימת" (was "חוזה הסיום והתזמון")
  - `input_safety`: "הגנה מפני הוראות שמגיעות מהלקוח" (was "כלל אבטחת הקלט")
  - `calendar`: "לוח התאריכים לשבועות הקרובים" (was "לוח התאריכים")
- The code name stays beside each block name, as today. A note that names another block uses the new name.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`: the row title of a template part becomes the short title; the four blocks of the system instructions get fixed plain names.

## Impact

- `src/agents/shared/promptFile.ts`: the function that gives the title of a part for the admin screen.
- `src/agents/shared/agentTypeDescription.ts`: the `title` of a template part in the answer of the agent type API.
- `web/src/i18n.tsx`: the names and notes of the four blocks.
- `tests/promptSections.test.ts`, `tests/agentTypeDescription.test.ts`: the expected titles.
- No change to a prompt file, to the planner's request, to the database or to the section links (the ids stay).
