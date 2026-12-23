## Context

See proposal.md for the motivation.

The stage list already exists in one place: `src/llm/llmStages.ts` (`STAGES`). Each entry is built from the same constants the call sites use (prompt text, answer form, temperature), and `tests/llmStages.test.ts` fails when a stage of `LLM_CALL_PURPOSES` has no entry. The global "LLM stages" screen reads it through `GET /api/admin/llm-stages`.

Three facts shape this change:

- Which stages an agent type runs is already a function: `llmStagesOfAgentType(agentType)` (the models tab uses it).
- The model of a stage per agent type is already resolved by `getGeminiModel(purpose, agentType)` and `resolveBackupModel(...)`; `describeLlmStages` calls both.
- The stage list is written for the declaration of capital. One text differs per agent type and the list does not show it: the `file_classification` instructions hold the tax year rule of the profile (`profile.yearContextHe`), and `STAGES` fills it with the capital wording.

The agent type screen already has the pieces a new tab needs: `FoldCard` and `CopyLink` (exported for the documents tab), `MarkdownPane` with highlighted variables, `SchemaBlock` (the field table of an answer form), and the pattern "open, mark and scroll to the card the address names" (`AgentTypeDocuments.tsx`).

## Goals / Non-Goals

**Goals:**

- One read-only route that returns the stages of one agent type, with the texts of that agent type.
- Texts that cannot drift from what the code sends: each text comes from the constant or the function the call site itself uses.
- A new stage added later shows on the tab with no edit of the frontend.

**Non-Goals:**

- No change to the global "LLM stages" screen or to the fields `GET /api/admin/llm-stages` returns today.
- No second copy of the planner instructions or of the document type instructions.
- No provider outage chip on the tab (the models tab and the "LLM stages" screen show it).

## Decisions

### 1. One new route, built from the existing stage list

`GET /api/admin/agent-types/:agentType/stages`, behind `requireAdmin`, next to the other agent type routes. The handler is `adminGetAgentTypeStages` in `src/api/admin.ts`; it uses the existing `knownAgentTypeOr404` (an unknown type answers 404 "Agent type not found.").

The answer is built by `describeAgentTypeStages(agentType)` in a new file, `src/agents/shared/agentTypeStages.ts`. It takes `describeLlmStages([{ id: agentType, stages: llmStagesOfAgentType(agentType) }])`, keeps the stages whose `models` list is not empty (the ones this agent type runs), in the order of `STAGES`, and maps each to the shape of decision 2.

Alternative considered: let the frontend call `GET /api/admin/llm-stages` and filter. Rejected: that answer holds the capital wording of the classification text, both planner variants and eighteen extraction texts, and the frontend would have to know which variant belongs to which agent type.

### 2. Shape of the answer

```ts
interface AgentTypeStages {
  agentType: string;
  stages: AgentTypeStage[];
}

interface AgentTypeStage {
  purpose: LlmCallPurpose;
  /** Hebrew name, one line on what the stage does, and when it runs. */
  name: string;
  note: string;
  runsWhen: string;
  gate: string;
  temperature: number;
  model: string;
  provider: string;
  backupModel: string | null;
  backupProvider: string | null;
  /** The tab that already shows the instructions whole. Then `texts` and `variables` are empty and `schema` is absent. */
  shownOn?: 'prompt' | 'documents';
  texts: {
    id: string;                 // 'default', or 'text' / 'file' for the injection stage
    title?: string;             // Hebrew; set only when the stage has more than one text
    systemPrompt: string;
    query: { kind: 'text' | 'binary'; body: string }[];
  }[];
  variables: { name: string; meaning: string }[];
  schema?: Record<string, unknown>;
}
```

`shownOn` is `'prompt'` for `planner` and `'documents'` for `file_content_extraction`. It is a field of the `STAGES` entry, not an `if` on the purpose in the new file, so a future stage that another tab shows needs one line.

### 3. The Hebrew of a stage lives beside the stage, in `llmStages.ts`

Each `STAGES` entry gets `nameHe`, `noteHe` and `runsWhenHe`; a prompt variant of a stage with two texts gets an `id` (`text`, `file`) and a `titleHe`; the matching `query` variant gets the same `id`. A stage with one text has the id `default`. The Hebrew meanings of the variables are one map in the same file, `STAGE_PLACEHOLDER_MEANINGS`: `token`, `tax_year`, `catalog`, `page_count`, `documents`, `document_types`, `holdings_types`, `employer_types`.

Why the backend and not `web/src/i18n.tsx`: `tests/llmStages.test.ts` already fails when a stage has no entry. With the Hebrew in the entry, the same test can fail when a new stage has no name or a new variable has no meaning. In `i18n.tsx` a new stage would show its English key with no warning. The documents tab made the same choice (its Hebrew comes from the catalog and from `EXTRACTION_PLACEHOLDER_MEANINGS`).

The labels of the card itself (the titles "when it runs", "code check", "instructions", "user message", "answer", the "none" of a backup, the two link sentences, the "not found" note) are screen texts and go to `web/src/i18n.tsx`.

The new fields are added to the stage entries; `GET /api/admin/llm-stages` returns them too and its screen ignores them.

### 4. The classification text of an agent type comes from one function the call site also uses

Today `buildAnalysisCall` in `analyzeFile.ts` starts with `ANALYSIS_PROMPT.replace('{{year_context}}', profile.yearContextHe)`. This becomes one exported function, `analysisPromptFor(profile)`, that `buildAnalysisCall` calls and `describeAgentTypeStages` calls with `profileFor(agentType)`. The request of the `file_classification` call stays byte for byte the same; a test fills the text of the tab the way `buildAnalysisCall` does and compares it with the `systemInstruction` of the call, for both agent types.

Alternative considered: repeat the `replace` in the new file. Rejected: two places that must stay equal.

The other texts are the same for every agent type and are taken from the stage entry as they are: `SCREEN_PROMPT`, `FILE_SCREEN_PROMPT`, `FORM_INTAKE_PROMPT`, `FILE_SPLIT_PROMPT`.

### 5. `variables` of a stage

The `{{name}}` variables of the texts the card shows, in the order of their first use, each with its meaning from `STAGE_PLACEHOLDER_MEANINGS`. The builder throws when a variable has no meaning, and a test builds the answer for every agent type, so a new variable without a meaning fails `npm test` and not the screen.

### 6. Frontend

- `routePaths.ts`: `stages` goes into `AGENT_TYPE_TABS` after `documents`. `parseHash` reads `#/agents/<type>/stages` and `#/agents/<type>/stages/<stageKey>` (the key goes to `section`, as for the documents tab). `routeHash` keeps the section on the `stages` tab. A new `stageHash(agentType, stageKey)` sits next to `documentHash` and is exported from `route.ts`. The tab click in `AdminDashboard.tsx` already builds a route with no section, so leaving the tab drops the key.
- `web/src/api.ts`: the types of decision 2 and `adminGetAgentTypeStages(agentType)`.
- New component `web/src/components/admin/AgentTypeStages.tsx`, mounted in `AdminAgentType.tsx` like the documents tab (`tab === 'stages'`, with `section` as the stage key). It follows `AgentTypeDocuments.tsx`: loading and failed states, the opening note, the "not found" banner, one `FoldCard` per stage with `CopyLink`, and the open / mark / scroll effect for the card the address names.
- The body of a card reuses what exists: `dl.agent-type-facts` for the facts, `MarkdownPane` with `highlightPlaceholders` and `CopyButton` for a text, `SchemaBlock` for the answer. The pane of the user message is the `Pane` of `AdminLlmStages.tsx`; it becomes an export. A `binary` part is shown with a Hebrew label from `i18n.tsx`, not with its English `body`.
- The model line shows `MODEL_LABELS[model] ?? model` and the provider, as the "LLM stages" screen does.
- Styles: the list and row classes of the documents tab fit; the rule that keeps a variable left-to-right inside a Hebrew line (`.agent-type-doc-list .llm-placeholder`) is extended to the list of this tab.

### 7. Docs

- `docs/agents.md`: one paragraph for the stages tab beside the documents tab paragraph; the sentence that lists the tabs.
- `CLAUDE.md`: a "Stage links" section after "Document type links". It maps a pasted `#/agents/<agentType>/stages/<stageKey>` link to the file of the text: `injection_detection_llm` → `src/agents/shared/injectionScreen.ts`; `questionnaire_schema_mapping` → `src/agents/declarationOfCapital/formIntakeCall.ts`; `file_splitting` → `src/agents/declarationOfCapital/splitFile.ts`; `file_classification` → `src/agents/declarationOfCapital/analyzeFile.ts`, with the tax year rule in the profile of the agent type; `planner` → the section files ("Section links"); `file_content_extraction` → the document type files ("Document type links").
- `.claude/skills/add-llm-stage/SKILL.md`, step 5: the stage entry also needs its Hebrew name, note, "when it runs" text and the meaning of every new variable.

## Risks / Trade-offs

- [The "when it runs" sentence of a stage is written by hand and can go out of date] → It sits in the stage entry, in the same file as the `file` line that names the call site, so a person who moves the call site sees it.
- [The stage list is described for the declaration of capital; another text may differ per agent type in the future and the tab would show the capital wording] → Decision 4 is the pattern: the call site and the tab call one function. The test "the text is the text the code sends" runs for both agent types for `file_classification`; a new per-type text needs the same test.
- [The two screens show stages in two styles] → Accepted for now. The global screen stays the place that shows all agent types side by side.
- [The answer of `GET /api/admin/llm-stages` grows by a few Hebrew fields] → No reader breaks: the screen reads named fields only.
