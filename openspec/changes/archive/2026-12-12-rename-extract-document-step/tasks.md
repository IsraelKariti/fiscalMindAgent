## 1. Database

- [x] 1.1 Add `migrations/099_file_content_extraction_purpose.sql`: rename `llm_calls.purpose` from `extract_document` to `file_content_extraction`, and rename the `app_settings` keys that start with `llm_model:` or `llm_backup_model:` and end with `:extract_document`; a header comment like 056 and 074 (why, and that `audit_events` is not touched). Verify: `npm run db:migrate` runs it on the local database, then a count of `llm_calls` rows and of `app_settings` keys with the old name gives 0, and the count of rows with the new name equals the count with the old name before

## 2. The step name in code

- [x] 2.1 Replace the name in `LLM_CALL_PURPOSES` (`src/llm/modelCatalog.ts`, `web/src/api.ts`), in the step entry and `TEMPERATURES` of `src/llm/llmStages.ts`, in `src/agents/declarationOfCapital/extractionCall.ts` and in `EXTRACTION_PURPOSE` of `src/analytics/versionCost.ts`; update the comments that name the step (`src/llm/generate.ts`, `src/llm/llmStages.ts`, `src/analytics/versionCost.ts`, `extractionCall.ts`). Verify: `npm run typecheck` and `npx tsc -p web --noEmit` pass
- [x] 2.2 `web/src/i18n.tsx`: in `llmPurposeLabels`, replace the `extract_document` entry by `file_content_extraction: 'File Content Extraction'`. Verify: `tests/timelineRows.test.ts` and the cost tests pass after 3.1

## 3. Tests and evals

- [x] 3.1 Replace the name in the test data of `tests/costGraph.test.ts`, `tests/costSummary.test.ts`, `tests/llmFallbacks.test.ts`, `tests/timelineRows.test.ts`, `tests/versionCost.test.ts`, `tests/wireRequest.test.ts`. Verify: `npm test` passes
- [x] 3.2 Evals: `git mv evals/cases/extract_document.json evals/cases/file_content_extraction.json` and change its `stage` value; change the stage entry, the adapter key and the comments in `evals/stages.ts`. Do not touch the files under `evals/results/`. Verify: `npx tsc -p evals/tsconfig.json` passes, and a one-line `tsx` call of the `load()` of the stage `file_content_extraction` in `evals/stages.ts` returns its cases (no model call is sent)

## 4. Docs

- [x] 4.1 Replace the name in `docs/agents.md`, `docs/pipeline.md`, `evals/README.md`, `.claude/skills/add-eval-case/SKILL.md` and `.claude/skills/run-evals/SKILL.md`. Verify: a search for `extract_document` in the repository finds it only in `migrations/056_llm_purpose_names.sql`, `migrations/059_llm_calls_document_file.sql`, `migrations/099_file_content_extraction_purpose.sql`, `evals/results/` and `openspec/`

## 5. Check on the screens

- [x] 5.1 With the local dev stack (the owner runs it) and a headless browser: open a client that has calls of the step; the conversation trace shows the chip "File Content Extraction"; the cost tab shows one line for the step; `#/agents/declaration_of_capital`, models tab, shows the step `file_content_extraction` with the models it had before
- [x] 5.2 `npm run typecheck`, `npx tsc -p web --noEmit`, `npm test`, `npm run test:db` (the known failure "17 !== 7" of `annualReportDb` is not part of this change)

## 6. Pages outside the repository

- [x] 6.1 Notion (read `STYLE.md` first): on the page "LLM calls", card 4, the code name becomes `file_content_extraction`; the page "4. Document extraction" is renamed "4. File content extraction", and on its tab "For developers" the name of the call becomes `file_content_extraction`; check the pages "File handling" and `verify_extraction` and replace the name where it appears. Verify: fetch each of the four pages again and find no `extract_document`, and the card on "LLM calls" shows the new title
- [x] 6.2 Explainer pages that name the step: publish a new version of "How the planner learns the verification result of a file" (5 places) and of "Client File Flow" (1 place) with `file_content_extraction` in place of the old name. Verify: read each page again and find no `extract_document`
- [x] 6.3 Explainer pages that name the Notion page by its title: in "Document Processing Flow", "Extraction Prompt Builder" and "Document Approval Flow", replace "4. Document extraction" by "4. File content extraction" and publish a new version of each. Verify: read each page again and find the new title only
- [x] 6.4 Search Notion for `extract_document` and for "Extract Document", and fix any other page that names the step. Verify: the search returns no page that names the step by its old name
