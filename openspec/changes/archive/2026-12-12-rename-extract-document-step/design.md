## Context

The name of an LLM step is its `purpose`. It is one string, and it is used in these places:

- In code: the list `LLM_CALL_PURPOSES` (server and web), the step entry in `llmStages.ts`, the request builder `extractionCall.ts`, the constant `EXTRACTION_PURPOSE` that the version cost screen uses to count "document extractions".
- In the database: every row of `llm_calls` holds it in `purpose`. The models of the step are rows of `app_settings` with the keys `llm_model:<agent type>:<purpose>` and `llm_backup_model:<agent type>:<purpose>` (migration 097).
- In stored trace steps: `translate_request`, `restore_answer`, the fallback step, the spend cap step and the provider outage steps write the step name in their `detail.purpose`. The table `audit_events` is append-only: a trigger refuses every UPDATE.
- In the evals: the cases file `evals/cases/<stage>.json`, the adapter key in `evals/stages.ts`, the `--stages` value, the stored result files.

The step name is not sent to the model. It is only stored with the call. So the model sees the same request before and after the rename.

Two earlier migrations renamed step names the same way: 056 (`verify_document` → `extract_document`) and 074 (`generate_message` → `planner`).

## Goals / Non-Goals

**Goals:**

- One name for the step everywhere: `file_content_extraction`.
- No stored call and no chosen model is lost or shown under a second name.

**Non-Goals:**

- Renaming code names (`extractionCall.ts`, `extractDocumentData`, `EXTRACTION_PURPOSE`, `verifyDocument.ts`). They are not shown to the admin and they already say "extraction".
- Renaming the check `verify_extraction`.
- Changing the prompts, the answer form, the models or the checks of the step.
- Rewriting stored trace steps or stored evals results.

## Decisions

**1. The name is `file_content_extraction`.**
It follows the sibling steps `file_classification` and `file_splitting`: the thing first (`file`), then what is done. Alternatives considered: `extract_file_content` (starts with a verb, unlike the siblings) and `document_content_extraction` (in this codebase a "document" is a row of the client's list, and the step reads a file).

**2. One migration renames the stored values.**
Migration 099, in the style of 056 and 074:

- `UPDATE llm_calls SET purpose = 'file_content_extraction' WHERE purpose = 'extract_document'`.
- `UPDATE app_settings` for the keys that end with `:extract_document` and start with `llm_model:` or `llm_backup_model:`: the ending becomes `:file_content_extraction`. This covers every agent type without naming them.

No row is deleted and no row is added. When a key with the new name already exists (it cannot, before this change), the UPDATE would fail on the primary key; this is wanted, because it shows a state nobody planned for.

**3. Stored trace steps keep the old name.**
`audit_events` refuses updates, as in 056 and 074. A step stored before this change shows `extract_document` in its "stage of the call" line. This is correct history. The LLM call row beside it shows the new name, because `llm_calls` is updated.

**4. The label map holds only the new name.**
`llmPurposeLabels` in `web/src/i18n.tsx` gets `file_content_extraction: 'File Content Extraction'` and loses `extract_document`. A stored value with the old name (decision 3, or the risk below) falls back to `humanizePurpose`, which shows "Extract Document". No extra code.

**5. Evals.**
The cases file is renamed with `git mv` to `evals/cases/file_content_extraction.json` and its `stage` value changes. The adapter key, the stage entry and the comments in `evals/stages.ts` change. Stored result files under `evals/results/` are history and are not rewritten; `latest.json` holds no result of this step today, so the comparison with the last run does not break. No paid run: the request sent to the model is the same.

**6. Everything else is a text replace, checked by the compiler.**
`LlmCallPurpose` is a union type built from `LLM_CALL_PURPOSES`. After the list changes, `tsc` fails on every typed use of the old name (`TEMPERATURES`, `stage('extract_document')`, the adapter record). Untyped uses (test data, docs, skills) are found with a search for the old name; after the change the search finds it only in migrations 056 and 059, in this change's files and in the archive.

**7. The pages outside the repository are part of the change, as its last step.**
Two kinds of pages name the step: Notion pages and explainer pages (published artifacts). They describe the system as it runs, so they change after the code is pushed, not before. They are not specs: no requirement is written for them, and the task list checks them by reading each page again after the edit. Notion edits follow `STYLE.md`. The Notion page "4. Document extraction" is renamed "4. File content extraction": its title has the same problem as the step name, and the cards that link to it show the new title on their own. An explainer page gets a new version of the same page (the same link), not a new page. Five explainer pages change: two name the step ("How the planner learns the verification result of a file", "Client File Flow"), and three name the Notion page by its title ("Document Processing Flow", "Extraction Prompt Builder", "Document Approval Flow"). Three older pages also name the step and are left as they are: "Four Names, One Slot", "DoC Agent Evals Plan" and "Declaration Agent Orchestration". They are plans and studies from September and October, they show the system of their date, and they already hold other names that changed since (`generate_message`).

## Risks / Trade-offs

- A call that the old code stores after the migration ran and before the new code started keeps the old name → it shows as "Extract Document", as its own line in the cost by type, and is not counted as a document extraction on the versions screen. The window is a few seconds of one deploy, and the platform has no real clients. Fix when it happens: run the `llm_calls` UPDATE of migration 099 again by hand.
- In the same window the old code finds no model row for its step name and uses the default model of the step → at most a few calls on another model. Accepted.
- An admin bookmark or a saved filter with `purpose=extract_document` on the cost graph finds nothing → accepted; the filter list shows the new name.
- A page outside the repository that names the step is missed → the search of task 6.4 looks for the old name in Notion, and all the explainer pages were read when this plan was written; a page that is found later is fixed by hand.
