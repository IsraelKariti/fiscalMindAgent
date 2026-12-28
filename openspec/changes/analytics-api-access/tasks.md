## 1. Before starting

- [x] 1.1 Check that `granular-permissions` is archived: `openspec/specs/admin-permissions/spec.md` exists and `openspec/specs/user-permissions/spec.md` holds the requirement "A full admin changes a person's access on the person's page". If not, stop and tell the owner
- [x] 1.2 Compare the two MODIFIED requirements of this change with their text in the main specs; when a main spec differs from the copy here in anything but the analysis data sentences, update the delta with `/opsx:update`. Verify with `openspec validate analytics-api-access --strict`

## 2. The permissions

- [x] 2.1 In `src/api/permissions/catalog.ts`: add the group `data` to `PermissionGroup`, the card `data` ("נתונים לניתוח") to `PERMISSION_SECTIONS`, the four `data.*` rows with the Hebrew texts of design decision 2 and no needed row, and add the group to `PRESET_SEES_EVERYTHING`; update the header comment. Verify with `npm run typecheck`
- [x] 2.2 Update `tests/permissionCatalog.test.ts`: 95 rows and the count per group, the prefix `data.`, every `data` row needs no row, the shortcut holds every `data` row, and the shortcut equals the keys of migrations 117 and 118. Verify the test file passes after 2.3
- [x] 2.3 Write `migrations/118_analysis_data_permissions.sql`: give the four new rows to every person who holds all 37 rows of the old "sees everything" set (the keys written out, as in migration 117). Verify with `npm run db:migrate` on a local database that holds one such person and one person with fewer rows: the first gets the four rows, the second gets none
- [x] 2.4 Add a case to `tests/permissionSwitches.test.ts`: switching `data.documents` on switches on no other row, and switching it off asks for no dialog. Verify the test passes
- [x] 2.5 Open the page of a person locally: the card "נתונים לניתוח" shows the four rows with their switches, closed when the page opens, with no change to the web code. Verify with the local UI check of the project (headless Playwright with a minted cookie) and one screenshot

## 3. The data pages

- [x] 3.1 Create `src/api/analysisData/types.ts` (the definition of a data page and of a column, design decision 4) and `src/api/analysisData/paging.ts` (read and write of the `after` value, the filter schema with zod, the limits 1,000 and 5,000). Verify with unit tests in `tests/analysisDataPaging.test.ts`: a round trip of `after`, a refused bad date, a refused limit above 5,000, a refused unknown parameter
- [x] 3.2 Before writing each definition, check every text column it returns: it has a `CHECK` list in the migrations or an enum in `src/db/types.ts`; otherwise write its `CASE` to a code list with `other` (the download error and `llm_calls.fallback_reason` at least). Record the result as a comment at the top of the definition file
- [x] 3.3 Write `src/api/analysisData/pages/llmCalls.ts` with the columns of design decision 5. Verify in the database test of group 5
- [x] 3.4 Write `pages/agents.ts`, `pages/clients.ts` (with `goalCompletedAt` from the latest `goal.completed` step) and `pages/messages.ts`. Verify in the database test of group 5
- [x] 3.5 Write `pages/documents.ts`, `pages/documentEvents.ts` (one row per document of a step, from the target or from the list in the detail) and `pages/files.ts` (with `source` from the two download prefixes). Verify in the database test of group 5
- [x] 3.6 Write `pages/websiteDownloads.ts` with `failureCode` by the known prefixes (`src/agents/declarationOfCapital/documentFetch/types.ts`, `runner.ts`). Verify in the database test of group 5
- [x] 3.7 Write `src/api/analysisData/index.ts`: the list of the eight definitions, and (in `run.ts`, so the list stays pure) `runPage(definition, filters)` that runs the query in a read-only transaction with `SET LOCAL statement_timeout = '20s'`, picks exactly the declared columns, and returns `{ page, columns, rows, next }`. A cancelled query throws the `too_slow` error. Verify with `npm run typecheck`
- [x] 3.8 Run `EXPLAIN` for each page with each filter on a local database with seeded rows; add to migration 118 an index on (time column, id) for a table whose plan is a full scan sorted by time. Write the checked plans in one line each in the commit message

## 4. The routes

- [x] 4.1 Write `src/api/analysisDataAdmin.ts`: `adminListAnalysisData` (the definitions the caller holds: all for a full admin, by `req.adminPermissions` for a limited admin, an empty list with no data row) and one handler per data page built from its definition. A refused filter answers 400 with the parameter name; `too_slow` answers 503 with its code
- [x] 4.2 Add to `src/api/router.ts` the route `GET /admin/analysis-data` behind `requireAnyAdmin` and one written-out route per data page behind its `data.*` key. Verify with `tests/adminRoutesGuarded.test.ts`
- [x] 4.3 Extend `tests/adminRoutesGuarded.test.ts`: every route behind a `data.*` key is a GET. Verify the test passes, and fails when a `post` route is given a `data.*` key by hand (then undo)

## 5. The guard test

- [x] 5.1 Write `tests/analysisDataDb.test.ts` and add it to the `test:db` list of `package.json`: the approved column list of every page against its definition, and an English line on every column
- [x] 5.2 In the same test, seed one client with a marker text in every personal field of design decision 8, read every data page through its handler, and fail when a marker is in the text of a reply
- [x] 5.3 In the same test, the value checks: `source`, `failureCode` for each known prefix and an unknown text, `document-events` for a step with a target and a step with a list, `goalCompletedAt`
- [x] 5.4 In the same test, the filters and the paging: `limit=2` followed to the end returns every row once and in order, each filter returns only its rows, a page returns its columns when it has no row
- [x] 5.5 In the same test, the permissions: a limited admin with one data row reads its pages and is refused the others with `no_permission`; the list holds only his pages; a limited admin with one screen row and no data row gets an empty list; an accountant with no admin access is refused. Verify with `npm run test:db`

## 6. The skill

- [x] 6.1 Read the current rules of the format on agentskills.io (the `name` and `description` fields, the folder name) and the install steps of Claude Code and claude.ai; when one differs from design decision 9, follow the site and note it in the commit message
- [x] 6.2 Write `skills/fiscalmind-analysis-data/SKILL.md` with the seven parts of design decision 9, in English, with no list of columns and no key. Verify by reading it against the routes of group 4: the list address, the page address form, the filters, `limit`, `after`, `next` and the refusal codes are the real ones
- [x] 6.3 Write `tests/analysisDataSkill.test.ts` (runs in `npm test`): the `name` equals the folder name and fits the format, the `description` has 1 to 1,024 characters, the list address in the file is a route of `router.ts`, every refusal code the file names is one the handlers send, and the file holds nothing that looks like a key or a token. Verify the test passes, and fails when the list address in the file is changed by hand (then undo)
- [x] 6.4 Write `scripts/packSkill.mjs` and the script `pack:skill` in `package.json`: it writes `dist/fiscalmind-analysis-data.zip` with the folder at the top level of the zip. Verify by running it and listing the zip: the one entry is `fiscalmind-analysis-data/SKILL.md`
- [ ] 6.5 Install the skill in a local Claude Code (unzip into `~/.claude/skills/`) and, on a local or sandbox site as a person with `data.usage` only, ask "what did each client cost per day last week". Verify: Claude loads the skill by itself, reads the list first, opens no screen, reads `llm-calls` to its end and answers; then ask about documents and verify it says the data is not open to this person

## 7. Docs

- [x] 7.1 Write `docs/analysis-data.md`: each data page, what a row is, every column in plain words, the known gaps (`goalCompletedAt`, old step names), the filters, the paging, and the warning about giving data rows together with rows that show names
- [x] 7.2 Add to `docs/analysis-data.md` the part "Giving a person the skill": run `npm run pack:skill`, send the zip, and the two install lines (Claude Code: unzip into `~/.claude/skills/`; claude.ai: Customize > Skills > upload, or Plugins > Add > Upload plugin in the newer layout). Say that the skill gives no access by itself
- [x] 7.3 Update the "Admin permissions" part of `docs/agents.md`: the group `data`, the routes, the test
- [x] 7.4 Add to `CLAUDE.md` a short "Analysis data" rule: a data page changes only in its definition file together with the approved list of `tests/analysisDataDb.test.ts` and `docs/analysis-data.md`; a column is never free text and never a whole JSON value; a change of an address, a filter or a refusal code also changes `skills/fiscalmind-analysis-data/SKILL.md`

## 8. Checks and delivery

- [x] 8.1 Run `npm run typecheck`, `npm test` and `npm run test:db`; all pass
- [ ] 8.2 Commit and push per the git workflow; the sandbox deploys. On the sandbox, give a second Google account `data.usage` only: the admin panel shows the "no screen to open" page, the `llm-calls` page returns rows with no request and no answer, the `clients` page is refused
- [ ] 8.3 Run the production deploy (owner's yes needed), then the owner switches on the rows on the person's page, runs `npm run pack:skill` and sends him the zip
