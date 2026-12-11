## 1. Rename

- [x] 1.1 Change `INTAKE_QUESTIONS_SECTION` to `INTAKE QUESTIONS AND ANSWERS` and use the new name in the `record_answer` tool description; verify with `npm run typecheck`
- [x] 1.2 Use the new name in the annual report instruction files that name the block; verify no file under `src/` holds the old name alone
- [x] 1.3 Update the tests and refresh the stored requests in `tests/fixtures/`; verify the diff holds only the name
- [x] 1.4 Update `docs/agents.md` and `docs/pipeline.md`

## 2. Verify

- [x] 2.1 Run `npm run typecheck`, `npx tsc -p web --noEmit` and `npm test`; all pass
- [ ] 2.2 Run the planner evals for the annual report agent (not run: the owner decided to skip them for now)
