## 1. The request in pages

- [x] 1.1 `src/llm/answerChecks.ts`: `pagesOfText(text, max)` (design D2). `src/api/answerChecksAdmin.ts`: the `page` parameter of `GET /api/admin/llm-call-checks/request/:callId/:turn` (design D1, D3). Tests in `tests/answerChecks.test.ts`: the pages joined equal the text, no page is longer than the maximum, the cut is at a line break, a surrogate pair is not split, a short text is one page.
- [x] 1.2 `.claude/skills/judge-comparisons/SKILL.md`: the brief reads the instructions and the input page by page (design D4). `docs/agents.md`: the `page` parameter.
- [x] 1.3 Verify with curl on a local test row with a long input: page 1 and page 2 have the header and join to the whole text, no `page` gives the whole text, page 0 answers 400, a page above the count answers 404, non-admin 403. Delete the test rows and cookie files after.
- [x] 1.4 Run `npm run typecheck` and `npm test`; commit per the Git workflow.

## 2. Production

- [x] 2.1 After the user's deploy: judge the 3 answers of production that still wait, each in a fresh subagent with the new brief, and read the scores back.
