## Why

A judging session reads what the model was asked through the browser's reading tool, and that tool returns a limited amount of text per read. On production, 3 of 744 answers could not be judged: the input of their turn is about 70,000 characters, the tool cut it after the document list, and the judge never saw the newest client messages. The judge refused to judge on half the input, so the three answers still wait.

## What Changes

- The route that gives what the model was asked on a turn also gives it in pages. With `page=N` it returns page N of the text, and the first line says which page it is and how many there are.
- A page holds at most 40,000 characters, under the default limit of the reading tool. The pages put together are exactly the whole text.
- Without `page` the route answers as today: the whole text.
- The judging instructions (`judge-comparisons` skill) tell a judge to read the instructions and the input page by page, every page, and never to judge when a page is missing.
- After the deploy, the 3 waiting answers of production are judged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `model-comparison-checks`: a judging session can read a long request in pages.

## Impact

- `src/llm/answerChecks.ts` (cut a text into pages), `src/api/answerChecksAdmin.ts` (the `page` parameter), `tests/answerChecks.test.ts`.
- `.claude/skills/judge-comparisons/SKILL.md`, `docs/agents.md`.
- No database change, no screen change.
