## 1. Split a query into sections

- [x] 1.1 Add `web/src/components/querySections.ts` with `querySectionsOf(text)`: reads the code from the first opening border, returns ordered blocks (`section` with name, body, raw text and line count; `text` for what sits outside), drops whitespace-only text blocks
- [x] 1.2 Handle the edge cases: no border → one `text` block; unclosed section → one `text` block; border line with another code → body text; border inside an open section → body text
- [x] 1.3 Add `tests/querySections.test.ts` (inputs built with `fence`/`endFence` from `src/agents/shared/promptSafety.ts`) covering 1.1 and 1.2, and add it to the `test` script in `package.json`

## 2. Show the sections in the call modal

- [x] 2.1 Add a `QueryPane` component in `AdminLlmCalls.tsx`: section list with a collapsible box per section (closed by default), header with name and line count, `CallPane` body, per-section copy button copying the raw section
- [x] 2.2 Add the title-row buttons to `QueryPane`: "open all / close all" and copy of the whole text; show plain `CallPane` when there are no sections
- [x] 2.3 Show `text` blocks in place between the sections in a plain, always-visible box
- [x] 2.4 Use `QueryPane` for the one-turn query, the turn 1 query (`turn.query.kind === 'prompt'`) and each history message
- [x] 2.5 Add the labels to `web/src/i18n.tsx` (open all, close all, line count) and the styles for the section boxes to the stylesheet

## 3. Check

- [x] 3.1 Run `npm run typecheck` and `npm test`
- [x] 3.2 Open a planner call, a call of several turns and a file call in the local app (headless Playwright with a minted cookie) and confirm the scenarios of the spec
