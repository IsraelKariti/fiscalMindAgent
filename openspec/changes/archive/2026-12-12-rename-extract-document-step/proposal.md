## Why

The LLM step `extract_document` has a misleading name. The step does not extract a document: it reads one file and returns the content of that file as fields. Its sibling steps are named after what they do to a file (`file_classification`, `file_splitting`), and this one should be too.

## What Changes

- The LLM step `extract_document` is renamed `file_content_extraction`. The step does the same work with the same prompts, the same answer form and the same models.
- Every stored LLM call of the step shows under the new name: on the conversation trace, on the cost tab, on the cost graph tab, on the usage and versions screens and in the fallbacks dashboard.
- The model and the backup model that the admin chose for the step, for each agent type, stay as they are. They are stored under the new name.
- The label of the step on the screens changes from "Extract Document" to "File Content Extraction".
- The evals stage is named `file_content_extraction` (the `--stages` value, the cases file, the report).
- The pages outside the repository that name the step are updated to the new name: the Notion pages of the LLM calls and the explainer pages (published artifacts).
- Not changed: the request that is sent to the model (the step name is not part of it), the check `verify_extraction` that runs on the step's answer, the trace steps stored before this change (they are append-only and keep the old name in their detail), and the stored evals result files of earlier runs.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `llm-model-settings`: a new requirement names the step and says that its stored calls and its chosen models move to the new name.
- `conversation-trace`: the requirement about the planner calls toggle lists the step by its new name.
- `admin-cost-tab`: one scenario names the step by its new name.
- `admin-cost-graph-tab`: one scenario names the step by its new name.
- `spreadsheet-files`: one scenario names the evals stage by its new name.

## Impact

- The step name in code: `src/llm/modelCatalog.ts` and `web/src/api.ts` (`LLM_CALL_PURPOSES`), `src/llm/llmStages.ts` (the step entry and its temperature), `src/agents/declarationOfCapital/extractionCall.ts` (the request's `purpose`), `src/analytics/versionCost.ts` (`EXTRACTION_PURPOSE`), the label map in `web/src/i18n.tsx`, comments in `src/llm/generate.ts`.
- Database: one migration (099) renames the value in `llm_calls.purpose` and the keys `llm_model:<agent type>:extract_document` and `llm_backup_model:<agent type>:extract_document` in `app_settings`. No table or column changes.
- Evals: `evals/cases/extract_document.json` → `evals/cases/file_content_extraction.json`, the adapter key and the stage entry in `evals/stages.ts`, `evals/README.md`. No paid run is needed.
- Tests: `tests/costGraph.test.ts`, `tests/costSummary.test.ts`, `tests/llmFallbacks.test.ts`, `tests/timelineRows.test.ts`, `tests/versionCost.test.ts`, `tests/wireRequest.test.ts`.
- Docs and skills: `docs/agents.md`, `docs/pipeline.md`, `.claude/skills/add-eval-case/SKILL.md`, `.claude/skills/run-evals/SKILL.md`.
- Outside the repository: the Notion pages "LLM calls" and "4. Document extraction" (the second one is renamed "4. File content extraction"), and five explainer pages (listed in `tasks.md`). Three older plan pages that name the step are left as a record of their date. They are edited by hand in the last task group; no code reads them.
- Code names stay: `extractionCall.ts`, `extractDocumentData`, `verifyDocument.ts`, `EXTRACTION_PURPOSE`, the check name `verify_extraction`.
