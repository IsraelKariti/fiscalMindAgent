## 1. Default per agent type

- [x] 1.1 Add `DEFAULT_COLLECTION_WINDOW_DAYS` (annual report 120, capital declaration 14, other types 14) to `src/db/queries/agentInstances.ts` and write it in the INSERT of `enableInstance`, leaving the `ON CONFLICT` branch as it is; verify with new checks in `tests/annualReportDb.test.ts`: a new annual report instance has 120, a new capital declaration instance has 14, and a window set to 60 is still 60 after disable and enable.
- [x] 1.2 Add to `tests/collectionWindow.test.ts` a case for 120 days across the daylight-saving change (delivered 2027-01-03 gives 2027-05-03); verify the test passes.

## 2. Existing agents

- [x] 2.1 Add `migrations/101_annual_report_window_120_days.sql` that moves annual report instances from 14 to 120; run `npm run db:migrate` and verify in the local database that the annual report instance has 120 and the capital declaration instances are unchanged.

## 3. Docs and checks

- [x] 3.1 Update the "Collection window" entry in `docs/agents.md` and the comment in `src/agents/declarationOfCapital/collectionWindow.ts` with the default per agent type; verify neither still says the default is 14 for every agent.
- [x] 3.2 Run `npm run typecheck` and the test suite; verify both pass.
