## 1. The migration

- [ ] 1.1 Write `migrations/116_analytics_views.sql`: `CREATE SCHEMA analytics`, and the views `agent_instances`, `clients`, `messages`, `documents`, `files`, `document_fetches`, `llm_calls` with the columns of design decision 3, every column named one by one; verify with `npm run db:migrate` on the local database and a `SELECT` of one row from each view
- [ ] 1.2 Add the view `document_events` (a step that names its document in `target_id`, and a step that names a list in `detail->'documentIds'`) and the view `events` (`target_id` only for the four allowed target types, `refused_by`, `stage`); verify on the local database that a `document.collected` step with two ids gives two rows
- [ ] 1.3 Add the role part to the same file: `analytics_reader` (`NOLOGIN`) inside a `DO` block that passes over "role exists" and turns `insufficient_privilege` into a `WARNING`; when the role exists, `GRANT USAGE` on the schema, `GRANT SELECT` on all its views, and `ALTER DEFAULT PRIVILEGES` for later views; verify by running the migration on a fresh local database and listing the role's rights
- [ ] 1.4 Verify the guard of 1.3: run the migration once under a local database user without `CREATEROLE` (a scratch database), and check that it ends well, writes the warning and makes the views

## 2. The guard test

- [ ] 2.1 Write `tests/analyticsViewsDb.test.ts` with the approved column list of every view, and the check that the schema has exactly these views and columns and no `json` / `jsonb` column; add the file to the `test:db` list in `package.json`; verify that `npm run test:db` runs it and it passes
- [ ] 2.2 Add the marker check: one client with marker strings in every personal field (name, phone, email, `agent_fields.id_number`, message subject and body, LLM call request, response and error, file name and label, document name, step `detail`, download error); every view read as text holds no marker; verify by adding `c.name` to a view in a scratch copy and seeing the test fail
- [ ] 2.3 Add the rights check under `SET ROLE analytics_reader`: each view is readable; `public.clients`, `public.messages`, `public.llm_calls`, `public.google_oauth_tokens` give error `42501`; `UPDATE` and `DELETE` through `analytics.clients` give `42501`; verify that the test passes
- [ ] 2.4 Add the value checks: `files.source` for both prefixes and for an upload, `document_fetches.failure_code` for each known prefix and for an unknown text, `clients.goal_completed_at` with and without a `goal.completed` step, the cost sum of `analytics.llm_calls` equal to the sum of `llm_calls.cost` for the same client; verify that the test passes
- [ ] 2.5 Run `npm run typecheck` and the whole test suite; both pass

## 3. The owner's SQL and the docs

- [ ] 3.1 Write `scripts/analytics-reader.sql`: makes `analytics_reader` when it is missing, repeats the grants, makes the login user from a psql variable with `CONNECTION LIMIT 5`, sets `statement_timeout`, `default_transaction_read_only` and `idle_in_transaction_session_timeout`, and holds no password (the password is set with `\password`); a second part, as a comment, removes the user; verify by running it twice on the local database (the second run changes nothing and fails nowhere) and logging in as the new user
- [ ] 3.2 Verify the limits on the local database as the new user: `SELECT pg_sleep(40)` is stopped after 30 seconds, a sixth connection is refused, and a read of `public.clients` is refused
- [ ] 3.3 Write `docs/analytics-views.md`: every view, every column, what it holds in plain words, the allowed values of each status and code, and the known gaps (`goal_completed_at` empty after an accountant's change, old step names, `cost` empty for a call without a price, cached tokens are part of input tokens); verify that every column of the approved list of task 2.1 is on the page
- [ ] 3.4 Add the rule to `CLAUDE.md`: a view of `analytics` changes only in a migration, together with the approved list in the test and with `docs/analytics-views.md`, and never shows a name, a text, a JSON column or a secret; verify by reading the section

## 4. Deploy

- [ ] 4.1 Commit and push; verify in the sandbox worker log that migration 116 ran, and note whether the role warning was written
- [ ] 4.2 Run the production deploy (owner's yes needed); verify in the production worker log that migration 116 ran, and note whether the role warning was written

## 5. The owner's guide

- [ ] 5.1 Ask the owner where the friend's Grafana runs (open question of `design.md`) and write the answer there
- [ ] 5.2 Publish the click-by-click HTML guide for the owner: open the database in the Azure portal, open Cloud Shell, paste the SQL of task 3.1, set the password, add the firewall rule for the friend's Grafana, check as the new user that a view answers and that `public.clients` is refused, what three values to send to the friend and how to send them, the Grafana fields the friend fills in (TLS required), and how to take the access away; verify that every step names the place, the exact text to click or paste, and the expected result
- [ ] 5.3 Owner follows the guide on production and confirms the two checks of the guide (a view answers, a table is refused)
