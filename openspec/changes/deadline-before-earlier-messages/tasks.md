## 1. Move the block

- [x] 1.1 In `PLANNER_INPUT_LAYOUT` move the `COLLECTION DEADLINE` entry to directly after `DOCUMENT TYPE REQUIREMENTS`, with the new group `daily`; add `daily` to `PlannerInputGroup`; verify with `npm run typecheck`
- [x] 1.2 In `buildPrompt` build the `daily` sections with the fixed parts, before the earlier messages; verify the block is a block of its own and the stable cache boundary is the last stable section (`tests/plannerMessageCaching.test.ts`)
- [x] 1.3 Update `tests/plannerInputLayout.test.ts` (group order, place of the deadline) and refresh the stored requests in `tests/fixtures/plannerInput/` with `UPDATE_PLANNER_INPUT_PINS=1`; verify the diff of the stored requests is only the moved block

## 2. Screen

- [x] 2.1 Add the group `daily` to `web/src/api.ts` and its label to `web/src/i18n.tsx`; verify with `npx tsc -p web --noEmit`
- [x] 2.2 Update `tests/agentTypeDescription.test.ts`: the block order, the variables order, cache mark 3 after `WEBSITE DOWNLOADS`; verify it passes
- [x] 2.3 In a headless browser on both agent types: `COLLECTION DEADLINE` is the card after `DOCUMENT TYPE REQUIREMENTS`, says "changes once a day", and cache mark 3 is after `WEBSITE DOWNLOADS`

## 3. Docs and verify

- [x] 3.1 Update the order of the input in `docs/agents.md`
- [x] 3.2 Run `npm run typecheck`, `npx tsc -p web --noEmit` and `npm test`; all pass
