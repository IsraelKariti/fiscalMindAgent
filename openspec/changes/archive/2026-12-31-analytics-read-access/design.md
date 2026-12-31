## Context

See `proposal.md` for the reason. What shapes the approach:

- Production is one Postgres 16 server (`fiscalmind-il-db`, database `fiscalmind`, admin user `fiscalmind`, password login only, small machine B1ms). Its firewall has one rule: Azure services only.
- The app's tables mix numbers and personal data in the same row. `clients` holds the name next to the dates. `llm_calls` holds the cost next to the full request. `audit_events.detail`, `clients.agent_fields`, `client_documents.verification` and `client_files.analysis` are JSON columns that hold names, file names and ID numbers next to useful scalars.
- Migrations run from `scripts/migrate.ts` under `DATABASE_URL`, one transaction per file, at worker start on every deploy. A failed migration stops the worker. No migration so far makes a schema, a view, a role or a grant. The next number is 116.
- Some facts the analyst needs have no column: when a document was collected or approved, when a client was completed, why a download failed. They are in `audit_events` or in free text.
- Existing definitions the views must agree with: collected items in `src/db/queries/dashboard.ts` (`collected`, `approved`, `stated`), cost in `src/db/queries/llmCalls.ts`, download results in `src/db/queries/siteAccess.ts`.

## Goals / Non-Goals

**Goals:**

- One place (`analytics` schema) that is safe to hand out, and one role that can read only that place.
- The privacy rule is checked by a test, not by trust in the author of the next view.
- No new moving part: no copy job, no second database, no new service, no app code.

**Non-Goals:**

- Ready dashboards, or totals computed for the analyst (success rates, medians). The views give rows; Grafana computes.
- Server health numbers (CPU, memory, requests). The owner chose usage and productivity only, so the analyst gets no Azure role.
- Hiding that a client exists. Ids, dates and document types of a client are shown; see Risks.
- A new column for facts that have none today (an exact completion time). The views use what is stored.

## Decisions

### 1. Views in the production database, not a copy

The views live in the same database and are computed when they are read.

Alternatives: a nightly copy of the safe columns into a second database (the analyst can never slow production down, but it needs a job, a second server that costs money, and a day of delay); an HTTP endpoint for Grafana (new app code and a new key to protect). Views cost nothing, are always current, and Postgres itself enforces who reads what. The load risk is handled by the limits of decision 5.

### 2. A view names every column; a JSON column is never passed through

Every view lists its columns one by one (no `SELECT *`), so a column added to a table later does not appear in a view. From a JSON column the view takes named scalars only, for example `agent_fields->>'declined_at'`, `detail->>'refusedBy'`, `resolution_evidence->>'source'`, `analysis->>'document_type'`. Free text becomes a code by a fixed `CASE` on its known prefixes (the error of `document_fetch_sessions`), with `other` as the last branch.

`audit_events.target_id` is free text that also holds user ids. The view shows it only when `target_type` is one of `client_document`, `document_fetch_session`, `document_file`, `llm_call`.

### 3. The views

All in schema `analytics`. The column lists below are the plan; the approved list in the test is the contract.

- `agent_instances`: `id`, `accountant_id` (the `user_id`), `agent_type`, `enabled`, `tax_year`, `collection_window_days`, `first_message_approval`, `created_at`. No `name`, no `settings`.
- `clients`: `id`, `agent_instance_id`, `accountant_id`, `is_test`, `goal_status`, `paused`, `admin_paused`, `wa_enabled`, `tax_year` and `due_date` (from `agent_fields`), `created_at`, `deleted_at`, `questionnaire_approved_at`, `wa_opted_in_at`, `wa_opted_out_at`, `declined_at`, `overdue_stopped_at`, `handoff_notice_sent_at` (from `agent_fields`), `goal_completed_at`.
  - `goal_completed_at` is the time of the latest `goal.completed` step of the client, and only while `goal_status` is `complete`. It is empty when an accountant's change completed the client, because that path writes no step. The docs page says so.
- `messages`: `id`, `client_id`, `direction`, `channel`, `status`, `review_status`, `plan_trigger`, `plan_run_id`, `is_template` (`wa_content_sid IS NOT NULL`), `was_blocked` (`blocked IS NOT NULL`), `created_at`, `scheduled_for`, `held_at`, `sent_at`, `discarded_at`, `discard_reason`.
- `documents`: `id`, `client_id`, `type_key`, `paper_key`, `status`, `replaced_by`, `closed_by` (`resolution_evidence->>'source'`), `check_passed`, `check_attempts`, `check_stalled`, `checked_at` (from `verification`), `created_at`, `updated_at`. No `name`: the company and the employer are written into it.
- `document_events`: one row per document per step: `event_id`, `occurred_at`, `action`, `client_id`, `document_id`. Built from the `document.*` steps. A step names its documents either in `target_id` (`document.verified`, `.verification_failed`, `.stated`, `.retired`, `.status_changed`) or in the list `detail->'documentIds'` (`document.collected`, `document.claimed`); the view unfolds the list. `document_id` stays text (a stored id is not promised to be a uuid).
  - Why a view of events and not `collected_at` / `approved_at` columns on `documents`: the same document can be collected, fail and be collected again. A column would have to pick one time and would need a lookup in `audit_events` for every document row. The events view is cheap and loses nothing.
- `files`: `id`, `client_id`, `message_id`, `client_document_id`, `parent_file_id`, `source` (`website_download` when `provider_attachment_id` starts with `documentfetch-` or `taxfetch-`, otherwise `client_upload`), `is_split_parent` (`analysis_status = 'split'`), `content_type`, `size_bytes`, `pages` (for a cut file only), `analysis_status`, `document_type`, `document_paper` (from `analysis`), `created_at`, `analyzed_at`.
- `document_fetches`: `id`, `client_id`, `client_document_id`, `provider`, `status`, `tax_year`, `otp_attempts`, `document_keys`, `failure_code`, `created_at`, `otp_requested_at`, `delivered_at`, `updated_at`.
  - `failure_code`: empty when `error` is empty; else `no_documents`, `details_mismatch`, `otp_rejected`, `no_credentials`, `otp_timeout`, `session_lost` by the known prefixes (`src/documentFetch/types.ts`, `runner.ts`); else `other`.
- `llm_calls`: `id`, `created_at`, `started_at` (`created_at` minus `duration_ms`, as `llmAdmin.ts` does), `accountant_id`, `agent_instance_id`, `client_id`, `client_file_id`, `message_id`, `plan_run_id`, `plan_turn`, `app_version`, `purpose`, `provider`, `model`, `status`, `attempts`, `duration_ms`, the seven token counts, `cache_ttl`, `cost`, `fallback_from_provider`, `fallback_from_model`, `fallback_reason`. No `request`, `response`, `sent_bodies`, `error`, `dedicated_key_hint`, `raw_usage`, `cache_block_map`.
- `events`: `id`, `occurred_at`, `actor_type`, `action`, `severity`, `suspected_injection`, `agent_instance_id`, `client_id`, `target_type`, `target_id` (see decision 2), `plan_run_id`, `llm_call_id`, `refused_by`, `stage` (`detail->>'stage'`, the stage a download failed in).

Left out on purpose: `llm_usage_daily` and `llm_model_usage` (they hold no cost and no client; `llm_calls` gives more), `client_answers` and `team_questions` (their useful part is the text), `anomaly_alerts`, `scheduled_jobs` (only the live pending send), every table of secrets.

Test clients and deleted clients are not filtered out. Today the production data is mostly test clients, and an empty dashboard helps nobody. `clients.is_test` and `clients.deleted_at` let the analyst filter.

### 4. The role and its grants, in the migration, guarded

The migration makes `analytics_reader` (`NOLOGIN`), grants it `USAGE` on the schema and `SELECT` on its views, and sets default rights so a later view of the schema is readable too. The views are owned by the user that runs the migration, and a view reads its tables with the owner's rights (the Postgres default). So the role needs no right on any table of the app, and it has none: Postgres gives a new role no right on existing tables.

Making a role needs the `CREATEROLE` right. The server admin `fiscalmind` has it, and locally the user is a superuser. But the secrets of production are not readable from here, so it is not proven that `DATABASE_URL` uses the admin user. A failed migration stops the worker. So the role part sits in a `DO` block that catches `insufficient_privilege`, writes a `WARNING` and goes on; the grants run only when the role exists.

The owner's SQL (in the guide) is written to work in both cases: it makes the role when it is missing, repeats the grants, and then makes the login user. Repeating a grant is harmless.

Alternative: no role in the migration at all, only in the owner's SQL. Rejected because then the test cannot check the grants, the sandbox has no role, and a later view would need a manual grant.

### 5. The login user and its limits are the owner's steps

The password must never be in git, so the login user cannot be made by a migration. The owner runs a short SQL text in the Azure Cloud Shell (it connects from an Azure address, which the firewall already allows) as the admin user:

- `CREATE ROLE <name> LOGIN CONNECTION LIMIT 5 IN ROLE analytics_reader`, then `\password <name>` (psql sends the password already hashed, so it is not in a server log).
- `ALTER ROLE <name> SET statement_timeout = '30s'`, `SET default_transaction_read_only = on`, `SET idle_in_transaction_session_timeout = '60s'`.

`default_transaction_read_only` is a default the user could switch off, so it is a seat belt and not the lock. The lock is that the role has `SELECT` only.

To take the access away: `DROP ROLE <name>` and delete the firewall rule. The SQL text is kept in the repository as `scripts/analytics-reader.sql`, with the user name as a psql variable and no password.

### 6. The guard is a database test

`tests/analyticsViewsDb.test.ts`, in the `test:db` list (the pattern of `tests/weeklyReminderDb.test.ts`):

1. Reads `information_schema.columns` for schema `analytics` and compares it with the approved list in the test file: same views, same columns, no `json` or `jsonb` type.
2. Makes one client with marker strings in every personal field it can reach (name, phone, email, `agent_fields.id_number`, a message subject and body, an LLM call request, response and error, a file name and label, a document name, a step whose `detail` holds a marker, a download error). Then reads every view as `row_to_json(v)::text` and fails when a marker is found.
3. `SET ROLE analytics_reader`: a read of each view works; a read of `public.clients`, `public.messages`, `public.llm_calls`, `public.google_oauth_tokens` fails with `42501`; an `UPDATE` and a `DELETE` through `analytics.clients` fail with `42501`.
4. Value checks on the same client: `files.source`, `document_fetches.failure_code` for each known prefix and for an unknown text, `document_events` for a step with `target_id` and for a step with a list, `clients.goal_completed_at`.

### 7. One migration file; a view changes with `CREATE OR REPLACE` or drop-and-create

A later migration that drops or retypes a column a view reads fails until the same migration changes the view. That is the wanted behavior: the sandbox deploy shows it. `CLAUDE.md` gets a short rule: a view of `analytics` changes only in a migration, together with the approved list in the test and with `docs/analytics-views.md`.

## Risks / Trade-offs

- [The data is not anonymous. A client id with its dates, its document types (for example a disability document) and its sites describes one person, although no name is shown.] → The analyst has no way to turn an id into a person: no app login, no names anywhere. Document types stay because "which document is hard to collect" is the heart of the productivity question. The owner can ask to drop `type_key` later; it is one view.
- [A dashboard that refreshes often loads the small production machine.] → 30 seconds per query, 5 connections. The guide tells the friend to refresh a dashboard every few minutes at most. If it still hurts, the next step is a read copy, not a wider limit.
- [The firewall gets a rule for an address outside Azure.] → One address or a small range, named after the friend, deleted when the work ends. The database still needs a user and a password, and this user sees the views only.
- [The friend can see the names of the app's tables and columns in the database catalog, though not their rows.] → Accepted. Postgres shows the catalog to every user; hiding it would mean removing rights from every user and risks the app.
- [`goal_completed_at` is empty for a client an accountant's change completed, and old step rows may carry old step names.] → Written in the docs page. Not fixed here: it needs a new column, which is a different change.
- [Old download rows from before the rename use the prefix `taxfetch-` and the step name `tax_fetch.*`.] → `files.source` matches both prefixes. `events.action` is shown as stored; the docs page lists the old names.
- [A view is computed on every read, and `document_events` unfolds a JSON list.] → Both read indexed tables by time. The query limit bounds the worst case.

## Migration Plan

1. Merge and push: the sandbox deploys and runs migration 116. Check the worker log for the warning of decision 4.
2. Run the production deploy. Check the same.
3. The owner follows the guide: the SQL in Cloud Shell, the firewall rule, the check as the new user, then sends the three values to the friend.

Rollback: `DROP ROLE` of the login user ends the access at once. The schema can be removed with `DROP SCHEMA analytics CASCADE` and `DROP ROLE analytics_reader` in a later migration; nothing in the app reads it.

## Open Questions

- Where the friend's Grafana runs (his own computer, Grafana Cloud, or Grafana inside the owner's Azure). It decides only the firewall step of the guide: one home address, a list of Grafana Cloud addresses, or no new rule. It does not change the views, the role or the tasks before the guide.
