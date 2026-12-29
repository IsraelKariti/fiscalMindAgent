## Context

See `proposal.md` for the reason. What shapes the approach:

- Admin access is a set of rows per person (`user_permissions`, migration 117). The list of rows is code: `src/api/permissions/catalog.ts`. Its groups today are `screen`, `view_as`, `see`, `workspace`, `action`. The person page draws its cards from the catalog (`GET /api/admin/permissions/catalog`), so a new row needs no change of that page.
- Every `/admin` route starts with a guard of `src/api/requireAdmin.ts`. `tests/adminRoutesGuarded.test.ts` reads `router.ts` and fails for a route with no guard, for an unknown key, and for a row of the catalog that guards nothing.
- `tests/permissionCatalog.test.ts` fixes the number of rows (91), the prefix of each group, and that the shortcut "sees everything" equals what migration 117 gave.
- A person with no screen row sees a page that says he has no screen to open. That page exists and is not changed.
- The tables mix numbers and personal data in the same row. `clients` holds the name next to the dates. `llm_calls` holds the cost next to the full request. Several JSON columns (`clients.agent_fields`, `client_documents.verification`, `client_files.analysis`, `audit_events.detail`) hold names and ID numbers next to useful single values.
- Some facts have no column: when a document was collected or approved, when a client was completed. They are steps in `audit_events`.
- The design of the other plan (`openspec/changes/analytics-read-access/design.md`, decision 3) already lists, table by table, which columns are safe. That list is the starting point here. That plan is not changed by this change.
- The reader in this change is a person's own Claude, working in his signed-in Chrome. It runs `fetch` on a page of the site, so the session cookie is the only credential. No key is created. His Claude learns how to read from a skill the owner gives him (decision 9).
- The capabilities `admin-permissions` and the current text of `user-permissions` come from the change `granular-permissions`, which is implemented and archived (2026-12-28; two owner tasks were still open).

## Goals / Non-Goals

**Goals:**

- The privacy rule is enforced in one place and checked by a test, not by trust in the author of the next column.
- One definition per data page serves the reply, the list of pages and the test.
- The person's Claude needs one small file to know what to do, and that file does not go out of date.
- A script can read everything with a simple loop and group it by itself.
- No new moving part: no second database, no job, no key, no new service.

**Non-Goals:**

- Totals, rates or charts computed by the server. The pages give rows.
- A record of who read which data page. Reads of the admin panel are not recorded today, and this change keeps that.
- Hiding that a client exists. Ids, dates and document types of a client are returned; see Risks.
- A new column for a fact that has none (an exact completion time for every path). The pages use what is stored.
- The general code steps of a conversation (refused answers, check failures). Only the document steps are a data page. A fifth subject can be added later as one more row.
- A database user, views in the database, a firewall rule, Grafana.
- A screen or a tab for the data pages. The owner removed it. The web app does not change.
- An MCP server, and a fixed instructions address such as `/llms.txt`. Both were considered and dropped (decision 9).

## Decisions

### 1. Data pages in the app, not views in the database

The owner chose switches in the app. So the gate is the app's own guard (`requirePermission`), and each data page is a query in the app's code that names its columns.

Alternative: build the `analytics` views of the other plan and let the routes read the views. Rejected for now: a view adds a migration for every column change and a second place to keep in step, and nothing reads the views but these routes. If the database user is wanted later, the views can be made from the same column lists.

### 2. A sixth group of permissions, `data`, with four rows that stand alone

New rows in `catalog.ts`:

| Key | Group | Needs | Hebrew name | Hebrew sentence |
| --- | --- | --- | --- | --- |
| `data.usage` | `data` | — | נתוני שימוש ועלות | קורא שורה לכל קריאה למודל: שלב, מודל, טוקנים, עלות ומשך. בלי הבקשה ובלי התשובה. |
| `data.clients` | `data` | — | נתוני לקוחות והודעות | קורא שורה לכל סוכן, לכל לקוח ולכל הודעה: מצב ותאריכים. בלי שם, טלפון או תוכן ההודעה. |
| `data.documents` | `data` | — | נתוני מסמכים וקבצים | קורא שורה לכל מסמך, לכל אירוע של מסמך ולכל קובץ: סוג, מצב ותאריכים. בלי שם הקובץ ובלי התוכן שלו. |
| `data.downloads` | `data` | — | נתוני הורדות מאתרים | קורא שורה לכל הורדה מאתר חיצוני: האתר, התוצאה והתאריכים. |

A new card of the person page: id `data`, title "נתונים לניתוח", placed after the "what a person sees" cards and before the workspace action cards.

Why a group of its own and not `action` rows: the catalog test ties an `action` to "changes something" and to a screen, and the route test refuses a route that changes data behind a `screen.*` or `see.*` key. A `data` row is a read with no screen. A group of its own lets the tests say exactly that: a `data` row needs no row, and every route behind a `data` row is a GET.

Why not `see.*` rows: a `see` row needs `view_as.start`, which needs `screen.accountants`. That would force the analyst to hold the accountants screen, which shows names and emails.

No screen row: the owner removed the screen. A person who holds only data rows opens the admin panel and gets the existing "no screen to open" page. He reads the data pages with his Claude; the skill of decision 9 tells it how.

Key prefix `data.` and not `analytics.`: the app already has "message analytics" and "document cost analytics" tabs with their own `see.*` rows. A different word avoids mixing them up.

### 3. "Sees everything" holds the new rows; a migration keeps the people who have it

`PRESET_SEES_EVERYTHING` becomes every `screen`, `view_as`, `see` and `data` row. The person page decides which level to show by comparing the person's rows with this set, so a person who holds the old set would stop showing as "sees everything" the moment a row is added.

Migration 118 gives the four new rows to every person who holds all 37 rows of the old set. It names the 37 keys and the 4 keys in the SQL, as migration 117 does. The catalog test changes from "equals what 117 gave" to "equals what 117 and 118 gave".

Alternative: leave the data rows out of the shortcut. Rejected: such a person already reads every request and every conversation, so refusing him the same numbers with less in them makes no sense.

### 4. One file per data page: columns and query together

`src/api/analysisData/pages/<name>.ts`, one per data page. Each exports one definition:

- `name`, the permission key, and one English sentence that says what a row is;
- `columns`: for each column its name in the reply (camelCase, as the other admin replies), its kind (`id`, `code`, `code_list`, `yes_no`, `date`, `number`, `money`) and one English line that says what it means;
- the SQL: one `SELECT` that names every column, its `FROM` and joins, the time column, and which filters it can apply.

`src/api/analysisData/index.ts` lists the definitions (it is pure: the query runner with the pool is `run.ts`). The handler, the list of pages and the test all read this list. A reply is built by picking exactly the `columns` of the definition from the query result, so a query that selects one more field still returns only the declared columns.

Rules for a definition, checked by the test of decision 7:

- no `SELECT *`;
- a JSON column is never selected whole: only named single values (`agent_fields->>'declined_at'`);
- a text column is returned only when its values are a fixed list of codes (a `CHECK` list in the database, or an enum in the code). A text column with no such list is mapped by a fixed `CASE` to a code list with `other` last. This applies to the stored error of a website download and to `llm_calls.fallback_reason`, which has no `CHECK`;
- an id that can point at a user or at free text is returned only when its kind is known (the `target_id` of a document step).

The sentence of a page and the line of a column are English. Their reader is the analyst's Claude, and no screen shows them. The Hebrew texts of this change are only the names and sentences of the four permission rows.

### 5. The data pages and their columns

The lists are the plan. The approved list in the test is the contract.

- `llm-calls` (`data.usage`), time column `createdAt`: `id`, `createdAt`, `startedAt` (created minus duration), `accountantId`, `agentInstanceId`, `clientId`, `fileId`, `messageId`, `planRunId`, `planTurn`, `appVersion`, `stage` (the stored purpose), `provider`, `model`, `status`, `attempts`, `durationMs`, the seven token counts, `cacheTtl`, `cost`, `fallbackFromProvider`, `fallbackFromModel`, `fallbackReason` (a code). Not: the request, the response, the sent bodies, the error, the key hint, the raw usage, the cache block map.
- `agents` (`data.clients`), time column `createdAt`: `id`, `accountantId`, `agentType`, `enabled`, `taxYear`, `collectionWindowDays`, `firstMessageApproval`, `createdAt`. Not: the name, the settings. No client filter.
- `clients` (`data.clients`), time column `createdAt`: `id`, `agentInstanceId`, `accountantId`, `isTest`, `goalStatus`, `paused`, `adminPaused`, `waEnabled`, `taxYear`, `dueDate`, `createdAt`, `deletedAt`, `questionnaireApprovedAt`, `waOptedInAt`, `waOptedOutAt`, `declinedAt`, `overdueStoppedAt`, `handoffNoticeSentAt`, `goalCompletedAt`.
  - `goalCompletedAt` is the time of the latest `goal.completed` step of the client, and only while the client is complete. It is empty when an accountant's change completed the client, because that path writes no step. The docs page and the column line say so.
- `messages` (`data.clients`), time column `createdAt`: `id`, `clientId`, `agentInstanceId`, `accountantId`, `direction`, `channel`, `status`, `reviewStatus`, `planTrigger`, `planRunId`, `isTemplate`, `wasBlocked`, `createdAt`, `scheduledFor`, `heldAt`, `sentAt`, `discardedAt`, `discardReason`.
- `documents` (`data.documents`), time column `createdAt`: `id`, `clientId`, `agentInstanceId`, `accountantId`, `typeKey`, `paperKey`, `status`, `replacedBy`, `closedBy`, `checkPassed`, `checkAttempts`, `checkStalled`, `checkedAt`, `createdAt`, `updatedAt`. Not: the name.
- `document-events` (`data.documents`), time column `occurredAt`: `eventId`, `occurredAt`, `action`, `clientId`, `agentInstanceId`, `accountantId`, `documentId`. Built from the `document.*` steps. A step names its documents in its target, or in a list inside its detail; a step with a list gives one row per document.
  - Why events and not `collectedAt` / `approvedAt` columns on `documents`: one document can be collected, fail and be collected again. A column would have to pick one time.
- `files` (`data.documents`), time column `createdAt`: `id`, `clientId`, `agentInstanceId`, `accountantId`, `messageId`, `documentId`, `parentFileId`, `source` (`website_download` or `client_upload`), `isSplitParent`, `contentType`, `sizeBytes`, `pages`, `analysisStatus`, `documentType`, `documentPaper`, `createdAt`, `analyzedAt`. Not: the file name, the label, the storage path.
- `website-downloads` (`data.downloads`), time column `createdAt`: `id`, `clientId`, `agentInstanceId`, `accountantId`, `documentId`, `provider`, `status`, `taxYear`, `otpAttempts`, `documentKeys`, `failureCode`, `createdAt`, `otpRequestedAt`, `deliveredAt`, `updatedAt`.
  - `failureCode`: empty when there is no error; else `no_documents`, `details_mismatch`, `otp_rejected`, `no_credentials`, `otp_timeout`, `session_lost` by the known prefixes of the stored text; else `other`.

Definitions that must agree with the existing screens: what counts as collected, approved and stated (`src/db/queries/dashboard.ts`), the cost of a call (`llm_calls.cost`, as `src/db/queries/llmCalls.ts` sums it), the result of a download (`src/db/queries/siteAccess.ts`).

Test clients and deleted clients are returned, marked by `isTest` and `deletedAt` on the `clients` page. Production today is mostly test clients, and an empty result helps nobody.

### 6. The routes, the filters and the paging

- `GET /api/admin/analysis-data` — the list of data pages the caller may read. Guard: `requireAnyAdmin`. A limited admin gets the definitions whose key he holds, so the list is empty for a person with no data row; a full admin gets all.
- `GET /api/admin/analysis-data/<name>` — one route per data page, each written out in `router.ts` with its own `requirePermission('data.<subject>')`. Not one route with a `:name` parameter: the route test reads the guard of each route as text, and a key checked inside a handler would be invisible to it.

Query of a data page: `accountantId`, `agentInstanceId`, `clientId`, `from`, `to`, `limit`, `after`. Validated with zod, as the other admin routes. An unknown parameter, a filter the page cannot apply, a bad value or a `limit` above 5,000 answers `400` with the name of the parameter.

Order: the time column, then the id, both ascending. `after` is the pair (time, id) of the last row of the previous reply, as one opaque text; the next query asks for rows after that pair. This is keyset paging: every page is one index range, and a row is never skipped or repeated when rows are added meanwhile.

Reply: `{ page, columns: [names], rows: [objects], next: text or null }`. `next` is null when the reply holds fewer rows than the limit.

Why rows of objects and not arrays: the reader is a small script; names in every row cost bytes but remove a class of mistakes. At 5,000 rows a reply is a few megabytes, which a browser `fetch` handles.

### 7. The time limit

A data page query runs on its own client of the pool, inside a read-only transaction with `SET LOCAL statement_timeout = '20s'`. A cancelled query answers `503` with a code a script can read (`too_slow`) and a sentence that says to narrow the dates. `SET LOCAL` ends with the transaction, so the limit never reaches another query of the pool.

Before the routes are written, the plan of each query with its filters is checked with `EXPLAIN` on a local database. Migration 118 adds an index on (time column, id) for a table that has none on its time column.

### 8. The guard is a database test

`tests/analysisDataDb.test.ts`, in the `test:db` list (the pattern of `tests/adminViewerDb.test.ts`):

1. The approved list: for every data page, the test file holds the column names. It fails when a definition has a column the list does not, or the other way round, and when a column has no English line.
2. The markers: it makes one client with a marker text in every personal field it can reach (the client's name, phone, email, the ID number in the agent fields, a message subject and body, an LLM call request, response and error, a file name and label, a document name, a step whose detail holds a marker, a download error, the agent's name, the accountant's name and email). It reads every data page through the handler and fails when a marker is in the text of a reply.
3. The values: `files.source` for an upload and for a download, `failureCode` for each known prefix and for an unknown text, `document-events` for a step with a target and for a step with a list, `goalCompletedAt`.
4. The filters and the paging: a read with `limit=2` followed to the end returns every row once, in order; each filter returns only its rows; a bad value is refused.

`tests/permissionCatalog.test.ts` gains: 95 rows, the counts per group, the prefix `data.`, every `data` row needs no row, the shortcut holds the group, and the shortcut equals the keys of migrations 117 and 118.

`tests/adminRoutesGuarded.test.ts` gains: every route behind a `data.*` key is a GET, and every `data.*` key guards at least one route (the second already follows from its "a row guards nothing" check).

### 9. A skill tells the person's Claude how to read

With no screen, the person's Claude needs another place to learn how to read. It is a skill in the open Agent Skills format (agentskills.io, now under the Linux Foundation, supported by Claude Code, claude.ai and many other tools): a folder with one `SKILL.md` file. The file starts with a `name` (the same as the folder: lowercase letters, digits and hyphens) and a `description` (what the skill does and when to use it, at most 1,024 characters), and then holds the instructions in Markdown.

The folder is `skills/fiscalmind-analysis-data/` at the root of the repository. Not `.claude/skills/`: that folder holds the skills of this repository's own sessions, and they load for whoever works on the code. This skill is for a person outside the repository. It has one file and no script.

The instructions, in English and short:

1. What is needed: browser tools (Claude in Chrome) and the person signed in to `https://agent.fiscalmind.app`. Another address is used only when the person names it. With no browser tools, say what is missing and stop.
2. Open a new tab on `<site>/api/admin/analysis-data` and read the list. Never open a screen of the site.
3. Use only the pages and the columns the list returns. When the question needs a page that is not in the list, tell the person it is not open to him and that the owner can open it.
4. To read a page, run one script in the tab: `fetch` the page address with `credentials: 'include'` and `limit=5000`, then again with `after=<next>` until `next` is null. Count and add up inside the script, and return only the small result, because a tool answer is short.
5. The filters: `accountantId`, `agentInstanceId`, `clientId`, `from`, `to`.
6. The refusals: `no_permission` means the page is not open to him; a sign-in error means he must sign in; `too_slow` means narrower dates; a `400` names the bad parameter.
7. The rules: read only; people are ids only, so do not try to find a name; leave test clients (`isTest`) and deleted clients (`deletedAt`) out unless asked, and say so in the answer.

The skill holds no list of columns. The list request returns them, and only for the pages this person holds, so the skill does not go out of date when a column is added. It holds no key: the browser's session is the only credential.

Packing: `scripts/packSkill.mjs` (`npm run pack:skill`) writes `dist/fiscalmind-analysis-data.zip` with `archiver`, which the project already uses. The zip holds the folder at its top level, because claude.ai looks for `<name>/SKILL.md` inside an uploaded zip. The owner sends the zip. In Claude Code the person unzips it into `~/.claude/skills/`; in claude.ai he uploads it under Customize > Skills. `docs/analysis-data.md` holds these two lines.

`tests/analysisDataSkill.test.ts` (in `npm test`) keeps the skill in step: the `name` equals the folder name and fits the format, the `description` has 1 to 1,024 characters, the list address in the instructions is a route of `router.ts`, the refusal codes it names are the codes the handlers send, and the file holds nothing that looks like a key or a token.

Alternatives that were checked:

- An MCP server. A program outside the browser cannot use the browser's session, so it needs a personal key or a sign-in of its own: a new credential to make, store and cancel. Dropped by the owner as too much.
- A fixed address on the site, `/llms.txt`. It is a convention many sites follow, but no Claude app reads it by itself (a 2026 study of 137,000 sites found almost no requests for these files), and it is public, so it would tell everyone that the admin addresses exist.
- Other fixed addresses (`/.well-known/ai`, `/.well-known/mcp-server`) are unfinished drafts, and WebMCP (a page that tells the browser's AI what it can do) is still a trial in Chrome.

## Risks / Trade-offs

- [The data is not anonymous. A client id with its dates, its document types and its sites describes one person, although no name is returned.] → A person with only data rows has no way to turn an id into a person: the rows that show names are separate switches. The owner should not give the data rows together with `screen.accountants` to a person who must not know who the clients are. The docs page says so.
- [A script that reads every page in a loop loads the small production database.] → 5,000 rows and 20 seconds per request, one index range per request. No limit on the number of requests: the reader is one trusted person. If it hurts, the next step is a pause between pages in the copied instructions, then a rate limit.
- [The two modified requirements are copied from a change that is not archived. If `granular-permissions` changes those requirements again, the copies here are stale.] → This change is applied after `granular-permissions` is archived. The first task compares the copies with the main specs and updates the delta when they differ.
- [A text column that looks like a code list today can gain free text later.] → The marker test catches a personal value, not every free text. The rule "a `CHECK` list or an enum, else a `CASE`" is in `CLAUDE.md`, and the approved list makes every new column a visible edit.
- [`goalCompletedAt` is empty for a client an accountant's change completed, and old steps may carry old names (`tax_fetch.*`).] → Written in the column line and the docs page. Not fixed here.
- [Reads are not recorded, so the owner cannot see later what a person pulled.] → Accepted for now (Non-Goals). The access itself is recorded: every change of a person's rows is in the audit trail.
- [A person's Claude runs code in a signed-in browser. It can call every route the person's rows open, not only the data pages.] → That is true for every row a person holds. A person with only the data rows can reach only the data pages and the list.

## Migration Plan

1. `granular-permissions` is archived first, so the main specs `admin-permissions` and `user-permissions` exist.
2. Merge and push: the sandbox deploys and runs migration 118. On the sandbox, check as a second account with one data row.
3. The production deploy, with the owner's yes. Then the owner switches on the rows on the person's page.

Rollback: switching the rows off ends the access on the person's next request. Removing the feature is a normal revert; migration 118 only added permission rows and maybe an index, and rows of a key the code does not know are ignored when read.

## Open Questions

- Which Claude app the person uses. The skill needs browser tools, and it is checked in Claude Code with the Chrome extension. In an app with no browser tools the skill says what is missing; it does not change what is built here.
- Whether `analytics-read-access` is kept as a second way or dropped. It does not change this change.
- The exact time limit and page size after the first real use. Both are constants.
