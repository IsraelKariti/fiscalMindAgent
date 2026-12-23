## Context

See proposal.md for the motivation. The facts of the code that shape the design:

- The five stages already work as "fixed text + values". Each has one request builder that fills the `{{name}}` variables of a prompt constant: `buildInjectionScreenCall` / `buildFileScreenCall` (`shared/injectionScreen.ts`), `buildFormIntakeCall` (`formIntakeCall.ts`), `buildFileSplitCall` (`splitFile.ts`), `buildAnalysisCall` (`analyzeFile.ts`), `fillExtractionPrompt` (`extractionCall.ts`).
- The values are built in three ways today: by a named function (`catalogLines`, `documentTypesBlock`, `paperContext`, `makeFenceToken`), by an expression inside the builder (the list item lines of `{{documents}}`, the two key lists `{{holdings_types}}` and `{{employer_types}}`, the `'(ללא תיאור)'` fallback of `{{expected_description}}`), or passed as they are (`{{tax_year}}`, `{{page_count}}`, `{{expected_name}}`).
- The stages tab is served by `describeAgentTypeStages` (`shared/agentTypeStages.ts`), built on `STAGES` of `llm/llmStages.ts`. A variable has only a Hebrew meaning (`STAGE_PLACEHOLDER_MEANINGS`). `file_content_extraction` has `shownOn: 'documents'`, so its card has no text.
- The documents tab is served by `describeAgentTypeDocuments` (`shared/agentTypeDocuments.ts`): per type the catalog texts, the prompt and the fields.
- Production runs compiled JavaScript (`node dist/src/web.js`). `scripts/copyPromptAssets.mjs` copies the `.md` prompt files and the fonts from `src/` to `dist/src/`; `loadPrompt` reads them relative to `import.meta.url`.
- The catalog texts have more readers than the five stages: the planner input section `DOCUMENT TYPE REQUIREMENTS` (`buildTypeRequirementsSection`), the first list of a client (`catalogSeedRows`) and a downloaded document (`documentFetch/fetchedRows.ts`).

## Goals / Non-Goals

**Goals:**

- One place in the code that says, per stage and per variable, where the value comes from. The request and the screen both read it.
- The screen shows the real TypeScript of a function, with its comments, on a development server and in production.
- The examples and the readers lines are computed from the real functions and the real catalog, so they cannot go stale.
- No request to a model changes.

**Non-Goals:**

- The planner (its input sections are built by many functions; a later change).
- The variables of the user message (`{{token}}` inside the fences, the file name line).
- `{{year_context}}`: it stays a fixed text of the agent type, filled before the text is shown.
- Keeping the picker choice in the address.
- Removing the fixed copies of the description inside the file check instructions. The screen only reports them.
- The global `#/llm-stages` screen and the variables card at the top of the documents tab.
- A functions tab for the planner's input sections. The tab is built so that a later change only adds entries.

## Decisions

### 1. One function per file, in `promptValues` folders

Every function that builds a variable value lives in its own file:

| Variable | Stage | File | From |
|---|---|---|---|
| `{{token}}` | injection, questionnaire | `src/agents/shared/promptValues/makeFenceToken.ts` | moved from `shared/promptSafety.ts` |
| `{{catalog}}` | questionnaire | `src/agents/declarationOfCapital/promptValues/catalogLines.ts` | moved from `formIntakeCall.ts` |
| `{{documents}}` | classification | `.../promptValues/classificationDocumentLines.ts` | extracted from `buildAnalysisCall` |
| `{{document_types}}` | classification | `.../promptValues/documentTypesBlock.ts` | moved from `analyzeFile.ts` |
| `{{holdings_types}}` | classification | `.../promptValues/institutionBoundTypeKeys.ts` | extracted from `buildAnalysisCall` |
| `{{employer_types}}` | classification | `.../promptValues/employerBoundTypeKeys.ts` | extracted from `buildAnalysisCall` |
| `{{expected_description}}` | file check | `.../promptValues/expectedDescription.ts` | extracted from `fillExtractionPrompt` |
| `{{paper_context}}` | file check | `.../promptValues/paperContext.ts` | moved from `extractionCall.ts` |

`{{tax_year}}`, `{{page_count}}` and `{{expected_name}}` have no function: the builder gets the value as an argument. They get a source line only.

The old modules re-export every name that other code imports (`promptSafety.ts` keeps exporting `makeFenceToken`; `formIntakeCall.ts` keeps `catalogLines`; `extractionCall.ts` keeps `paperContext`), so no caller outside the builders changes. A function keeps its exact body; the extracted ones return exactly the string the inline expression produced (including the leading and trailing `\n` the builder adds around `{{document_types}}`, which stays in the builder).

The file name is the function name, so a function link names its file.

*Why a file per function, and not the function text cut out of a larger file:* the screen must show the TypeScript as written. Cutting one function out of a file needs a parser at run time (`typescript` is a dev dependency and is not in the production image) or a build step that writes the cut texts to a file. `Function.prototype.toString()` needs neither, but it shows compiled JavaScript in production and esbuild output with no comments in development, so the two servers show different text. With one function per file the code of a variable is simply the file, read with `readFileSync`. It also gives the code the shape the screen describes: a folder where every file is one building block.

### 2. The source files reach production as assets

`scripts/copyPromptAssets.mjs` copies, beside `.md` and the fonts, every `.ts` file that sits directly in a folder named `promptValues`. In `dist/src` the `.ts` file lies next to its compiled `.js`; node never loads it. A new helper `loadValueSource(url)` in `shared/promptFile.ts` reads the file the same way `loadPrompt` does (LF line ends). It is called at module load by the registry, so a missing file stops the boot, as a missing `.md` does.

A `promptValues` folder holds function files only: the registry is one module outside the folders (see 3).

### 3. A registry of variable sources

New module `src/agents/shared/stageVariables.ts` (it may import from `declarationOfCapital`, as `agentTypeStages.ts` already does). For each of the five stages, one entry per variable of its instructions:

```ts
interface StageVariableSource {
  name: string;                       // 'catalog'
  originHe: string;                   // where the value comes from, one line
  builder?: {
    fn: string;                       // 'catalogLines'
    file: string;                     // repo path, shown beside the name
    noteHe: string;                   // what the function does
    reads: ReadSource[];              // see below
    code: string;                     // loadValueSource(...), read once
  };
  example(ctx: ExampleContext): string | null;   // null = empty for this text
}
type ReadSource = 'catalog.itemName' | 'catalog.description' | 'catalog.hint'
  | 'catalog.paperName' | 'catalog.paperHint' | 'catalog.marks' | 'list.items' | 'agentType.settings' | 'nothing';
interface ExampleContext { profile: CollectorProfile; taxYear: number; typeKey?: string; }
```

`STAGE_PLACEHOLDER_MEANINGS` (stages tab) and `EXTRACTION_PLACEHOLDER_MEANINGS` (documents tab) stay where they are; the registry adds to them and does not copy them. `describeAgentTypeStagesStatic` throws when a variable of a shown text has no registry entry, the same way it throws today for a missing meaning.

*Alternative:* put `builder` beside each prompt in `STAGES` of `llmStages.ts`. Rejected: `llmStages.ts` also serves the global screen and already imports widely; the example functions need the collector profile, which `llmStages.ts` does not have.

### 4. Examples run the real functions

`example(ctx)` calls the registered function with:

- `profile`: the collector profile of the agent type (`profileOrCapital`), so the catalog and the date rule are the agent type's own;
- `taxYear`: `defaultTaxYear(now)`, the last year that ended. The response carries it, and the card names it;
- the first document list of a new client: `catalogSeedRows(taxYear, profile.catalog)`, each with an id like `example-1`. `{{catalog}}` gets every row as an open row; `{{documents}}` gets every row as a list item;
- for the file check: the seed row of `typeKey`. `{{paper_context}}` uses the first paper of the type, or returns null for a type with no papers. The shared instructions (no type) use a made-up item name marked as an example.

Plain values: `{{tax_year}}` is the example year, `{{page_count}}` is a fixed number, `{{expected_name}}` is the seed row name, `{{token}}` is one fresh `makeFenceToken()` (the screen marks it as random).

No database, no model, no client data. The examples are computed per request of the tab; they are small strings.

### 5. Response shape of the stages route

`GET /api/admin/agent-types/:agentType/stages` keeps its address. Changes:

- `stages[].variables[]` gains `origin` and optional `fn` (the name of the function, which is also the key of its card on the functions tab). The note, the reads and the code are not repeated here: the functions route serves them.
- `stages[].texts[]` gains `examples: Record<string, string | null>` (per text, because the file check examples differ per document type) and optional `schema` (the answer form of that text).
- `stages[]` gains `exampleTaxYear` and `textChoice?: 'documentType'`. With `textChoice`, `texts` are alternatives for a picker: one per catalog type (`id` = type key, `title` = Hebrew short name, `usesShared: boolean`) and one last for the shared instructions (`id: 'generic'`). Without it, every text is shown, as today (the injection stage).
- `file_content_extraction` loses `shownOn`. `shownOn` stays for the planner. `llmStages.ts` keeps `shownOn: 'prompt'` only; the `'documents'` value is removed from the type.

The annual report file check returns the shared prompt once per catalog type (about 27 short texts). The size is fine and the GUI stays simple; no second request.

### 5a. The functions tab: route, data and address

New module `src/agents/shared/agentTypeFunctions.ts` with `describeAgentTypeFunctions(agentType)`, served by `GET /api/admin/agent-types/:agentType/functions` (`requireAdmin`, `knownAgentTypeOr404`, as the stages route). It reads the registry and returns, for the stages of `llmStagesOfAgentType(agentType)` without the planner:

```ts
interface AgentTypeFunctions {
  agentType: string;
  exampleTaxYear: number;
  functions: {
    name: string;            // 'catalogLines': the card key and the address key
    file: string;            // repo path of the file
    note: string;            // Hebrew, what it does
    usedBy: { purpose: LlmCallPurpose; stageName: string; variable: string }[];
    reads: { key: ReadSource; label: string }[];
    example: string | null;  // null = no document type of this agent type gives a value
    exampleType?: { key: string; name: string };  // set when the value depends on the document type
    random?: true;           // the example changes on every request
    code: string;
  }[];
}
```

One function is one entry even when several stages use it (`usedBy` holds every stage and variable). The order is the order of `STAGES`, then the order the variables first appear. For a function of the file check (`paperContext`, `expectedDescription`) the example is built for the first catalog type whose value is not empty; `exampleType` names it.

The address: `functions` joins `AGENT_TYPE_TABS` between `stages` and `models`; `functionHash(agentType, name)` gives `#/agents/<agentType>/functions/<name>`; `routeHash` keeps `section` on the `functions` tab and `parseHash` reads the optional key, exactly as for `stages`. The key is the function name in camelCase; the address code already keeps the case of a key (`encodeURIComponent` / `decodeURIComponent`).

*Alternative:* show the code on the stage card, in a block under each variable (the first version of this plan). Rejected by the owner: a function is a building block of its own, like a prompt section, a document type and a stage, and each of those has its own tab and its own address. One card per function also shows the function once when two stages use it.

### 6. Readers lines on the documents tab

`describeAgentTypeDocuments` gains, at the top level, `readers` per catalog text (`itemName`, `description`, `hint`, `papers`), and per type `fixedCopy: { description: boolean; hint: boolean }`.

- **Stage readers** are derived from the registry: every variable whose `reads` holds the matching `catalog.*` key, limited to the stages of `llmStagesOfAgentType(agentType)`. So the two tabs read one list.
- **Other readers** are a short list in `stageVariables.ts`: the planner input section `DOCUMENT TYPE REQUIREMENTS` (description; only when that section applies to the profile, taken from the section list `prompt.ts` already filters per profile), the planner section `REQUIRED DOCUMENTS` (paper names), and two code steps (`catalogSeedRows`, the downloaded-document rows) for item name and description.
- **Fixed copy** is computed: `spec.prompt.includes(type.descriptionHe)` and the same for the hint, only for a type with its own instructions.

A unit test keeps the declared reads true (see Risks).

### 7. GUI

- New `AgentTypeFunctions.tsx`, mounted by `AdminAgentType.tsx` for `tab === 'functions'`, built like `AgentTypeStages.tsx`: an opening note, a not-found note, a list of `FoldCard`s (`sectionId` = the function name, name in code font, the Hebrew note under it, `CopyLink`). The body shows the users as link rows (`stageHash`), the reads as a short list, the example in a `Pane` with a copy control and the line on what it was built from, and the code in a `Pane` with `dir="ltr"`, monospace, a copy control and the file path. The example follows the direction of its text (Hebrew lines right to left, as the instructions pane does).
- `AgentTypeStages.tsx`: the variables list becomes one small card per variable (`.agent-type-doc-list` row style, no numbers): name and meaning, the source line, for a built value the function name in code font as a link (`functionHash`), and one closed block "דוגמה לערך" that reuses `Pane` with a copy control.
- The file check card: a `<select>` under a Hebrew label, state kept in the component (`useState`, first type). The chosen text feeds the same `StageBody` parts as any text. A link under the picker opens `documentHash(agentType, typeKey)`.
- `AgentTypeDocuments.tsx`: a small muted line under the item name, the description, the guidance and above the papers: label "מי קורא את הטקסט", then the readers. A stage reader is a link (`stageHash`) with the variable or the section name beside it; a code step and the fixed copy note are plain text.
- New strings in `i18n.tsx` (among them the tab name `agentTypeTabs.functions: 'פונקציות'`); Hebrew labels for the `ReadSource` keys are sent by the server (`reads[].label`), so the GUI holds no second copy.

## Risks / Trade-offs

- [A moved function changes a request by one character] → Before the move, a scratch script builds the request of each of the six builders for fixed input and saves the system instructions, the user message and the answer form. After the move the same script must print no difference. The existing unit tests and `npm run typecheck` run too. No paid eval is needed, because no text changes.
- [A declared `reads` list is wrong and the screen lies] → `tests/stageVariables.test.ts` runs every registered function with list items that have their own made-up names and descriptions, and checks both directions: every declared `catalog.*` text is found in the value for every type that has that text, and no undeclared `catalog.*` text is found. The "other readers" list is checked the same way against `buildTypeRequirementsSection`, `catalogSeedRows` and the downloaded-document rows.
- [The `.ts` files are missing in the image] → the registry reads them at module load, so the web process fails at boot in the sandbox, not on the screen. The sandbox deploys on every push to master, before production.
- [A new variable is added with no registry entry] → `describeAgentTypeStagesStatic` throws and `tests/agentTypeStages.test.ts` fails; the `add-llm-stage` skill gets the step.
- [A sixth tab makes the tab row long on the annual report screen, which also has the forms tab] → the browser check of the tasks opens the annual report screen in a 1280px wide window and checks that all seven tabs are visible and none is cut.
- [The example shows a list a real client never has (every type open, every row a seed row)] → the card says once what the examples are built from. A real request is on the LLM calls screen.
- [`.ts` files inside `dist`] → harmless: nothing imports them; the build does not compile from `dist`.

## Migration Plan

One deploy, no data change. Rollback is a revert of the commit: the moved functions keep their names and exports.
