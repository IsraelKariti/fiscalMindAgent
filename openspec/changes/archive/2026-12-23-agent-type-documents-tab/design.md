## Context

See proposal.md for the motivation. What exists today, read from the code:

- The agent type screen is `web/src/components/admin/AdminAgentType.tsx`. Its tabs come from `AGENT_TYPE_TABS` in `web/src/components/admin/routePaths.ts`: `prompt`, `variables`, `models`, `forms`. The prompt and variables tabs render from one answer, `GET /api/admin/agent-types/:agentType` (`describeAgentType`, `src/agents/shared/agentTypeDescription.ts`). The models and forms tabs each load their own route when opened (`AgentTypeModels.tsx`, `AgentTypeForms.tsx`).
- A document type has two homes. Its business texts are in the catalog (`CatalogDocumentType` in `src/agents/declarationOfCapital/catalog.ts`; the annual report catalog is `src/agents/annualReport/catalog.ts`): `shortNameHe`, `nameHe`, `descriptionHe`, `analysisHintHe`, `papers`. What the model reads from a file is in the type's module (`src/agents/declarationOfCapital/documentTypes/<type>.ts`, a `DocumentTypeSpec`): `prompt`, `fields`, `schema`, `verify`.
- `documentTypeSpec(typeKey)` returns the module of a key, or `GENERIC_DOCUMENT_TYPE` for a key with no module. The seventeen capital declaration types have a module each. No annual report type has one, so all of them are checked with the generic one.
- A module's prompt keeps four placeholders: `{{expected_name}}`, `{{expected_description}}`, `{{paper_context}}`, `{{tax_year}}`. `fillExtractionPrompt` (`extractionCall.ts`) fills them per list item.
- The "LLM stages" screen already receives every module prompt as a variant of the `file_content_extraction` stage (`src/llm/llmStages.ts`). It is keyed by stage, not by agent type, and has no catalog texts.

One thing in the code does not match the main spec: the spec's "The screen has tabs" names three tabs, and the code has a fourth, `forms`, shown only for an agent type that has question forms. This change does not move it. The modified requirement now says that such a tab comes after the four fixed ones, which is what the code does.

## Goals / Non-Goals

**Goals:**

- One place, on the agent's own screen, that shows every text the models get about one document type.
- The tab cannot drift from the code: it reads the catalog and the module objects, never a copy.
- A card has an address, so a person or a Claude session can point at one document type.

**Non-Goals:**

- Showing the code checks of a type. `verify` is a function; a list of its checks would be a second copy that can drift. It needs a design of its own (for example, modules that declare their checks as data).
- Showing the answer schema of a type. The "LLM stages" screen already shows it, and the fields list covers what an admin needs.
- Removing the prompt variants from the "LLM stages" screen, or linking the rows of the `DOCUMENT TYPE REQUIREMENTS` list to the new cards.

## Decisions

**1. A route of its own, loaded when the tab opens.**
`GET /api/admin/agent-types/:agentType/documents`, admin only, 404 for an unknown type. The answer holds about eighteen full prompts for the capital declaration, far more text than the rest of the screen needs.
Alternative considered: add the texts to the existing `documentTypes` list of `describeAgentType`. Rejected: the prompt and variables tabs would download all of it on every open, and that answer is pinned by `tests/agentTypeDescription.test.ts`. The models and forms tabs already set the pattern of one route per tab.

**2. One pure function builds the answer.**
`describeAgentTypeDocuments(agentType)` in a new file `src/agents/shared/agentTypeDocuments.ts`, next to `agentTypeDescription.ts`. It takes `profileFor(agentType).catalog` and, for each type, `documentTypeSpec(type.key)`. No database, no clock. Shape:

```ts
interface AgentTypeDocuments {
  agentType: string;
  /** The placeholders the texts of this answer use (the prompts first, then the catalog texts), with a Hebrew meaning. */
  variables: { name: string; meaning: string }[];
  types: {
    key: string;
    name: string;          // shortNameHe
    itemName: string;      // nameHe, unfilled
    description: string;   // descriptionHe, unfilled
    hint?: string;         // analysisHintHe
    papers: { key: string; name: string; hint?: string }[];
    /** null = the type has no module of its own and uses `shared`. */
    prompt: string | null;
    fields: { key: string; label: string; kind: FieldKind; required: boolean; min?: number }[];
  }[];
  shared: { key: 'generic'; prompt: string };
}
```

"Has no module of its own" is `documentTypeSpec(key) === GENERIC_DOCUMENT_TYPE`. The handler in `src/api/admin.ts` is three lines, the same build as `adminGetAgentType`.

**3. The prompts are sent unfilled.**
The answer carries `spec.prompt` exactly as the module writes it. The screen highlights the placeholders with the renderer the prompt tab already uses (`MarkdownPane` with `highlightPlaceholders`). A test fills a shown prompt with `fillExtractionPrompt`'s inputs and compares it with the `systemInstruction` of `buildExtractionCall`, so the tab provably shows what the call sends.
Alternative considered: fill `{{tax_year}}` with the current year for readability. Rejected: the year is per accountant's agent, and the prompt tab already shows it unfilled.

**4. The meanings of the four placeholders live beside the contract.**
A constant `EXTRACTION_PLACEHOLDER_MEANINGS` (Hebrew) in `documentTypes/types.ts`, next to the comment that already names the four placeholders. A test collects every `{{name}}` of every module prompt and fails when one has no meaning, so a new placeholder cannot reach the tab unexplained.
Alternative considered: put these cards on the variables tab. Rejected: that tab is about the planner's request; these belong to another call and would mix two requests.

**5. The address reuses the `section` field of the route.**
`AdminRoute`'s agent type variant is `{ agentType, tab?, section? }`. `#/agents/<type>/documents/<typeKey>` parses to `tab: 'documents', section: '<typeKey>'`. `routeHash` keeps the section for the `documents` tab as it does for `prompt`, and still drops it for the other tabs. A helper `documentHash(agentType, typeKey)` sits next to `sectionHash`. `AGENT_TYPE_TABS` becomes `['prompt', 'variables', 'documents', 'models', 'forms']`; the tab row already renders from this list in order.
Alternative considered: a new route field `documentType`. Rejected: one optional field that means "the item the address names inside the open tab" is enough, and the shell code that passes `section` down stays as it is.

**6. A new tab component, reusing the cards of the screen.**
`web/src/components/admin/AgentTypeDocuments.tsx`, mounted by `AdminAgentType.tsx` the way `AgentTypeModels` is. It needs `FoldCard`, the copy-link control and the row styles, which are private to `AdminAgentType.tsx` today. They get exported from that file; nothing moves and no existing line is reformatted. `FoldCard` already takes `sectionId`, `linked` and `openNow`, which is all a linked card needs. The copy-link control gets the address as a prop instead of building a section address itself.
Alternative considered: write the tab inside `AdminAgentType.tsx`. Rejected: that file is already long, and the other loaded tabs are files of their own.

**7. A type with no module shows a link, not a copy.**
The annual report has twenty-six types that all use the generic prompt. Twenty-six copies of one text would hide the one fact that matters (they are the same). Each such card says it uses the shared instructions and links to the `generic` card. The `generic` card is shown on both agent types, because both can have a list item with no catalog type.

## Risks / Trade-offs

- [The same prompts are now visible on two screens, "LLM stages" and the new tab] → Both read the same module objects, so they cannot disagree. Removing one is a later decision.
- [A catalog text can hold a value an admin should not see] → No: the catalog and the module prompts are code constants with no client data, and the route is admin only.
- [`documents/<typeKey>` could collide with a future sub-page of the tab] → Type keys are snake_case catalog keys and `generic`; a future sub-page would need another prefix. Accepted.
- [The capital declaration's pinned prompt and tool list (`tests/capitalPins.test.ts`)] → Untouched: this change reads texts and writes none.

## Migration Plan

No database change and no data to move. Deploy is the normal push. Rollback is a revert of the commits; nothing persisted depends on the tab.
