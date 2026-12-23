## Why

Each document type has its own instructions for the model that reads a file of that type (the `file_content_extraction` call). These instructions decide whether a file is accepted. On 2026-12-22 a client sent the Discount detailed annual report for a mortgage item; the instructions of the `mortgage_balance` type made the model refuse it, and the admin could not find that text on the agent's screen.

Today the agent type screen (`#/agents/<agentType>`) shows only the name and the key of each document type. The full text is visible only on the "LLM stages" screen, inside one stage, as one variant among eighteen, with no link from the agent's screen and no address of its own.

## What Changes

- The agent type screen gets a new tab, "מסמכים", third in the row: prompt, variables, documents, models.
- The tab shows one card per document type of the agent type's catalog, in catalog order. A closed card shows the name and the key of the type.
- An open card shows everything the models are told about this type:
  - the name of its list item and its description, as the catalog writes them;
  - the guidance for recognising a file of this type, when the type has one;
  - its papers (for example the papers of a property), each with its own guidance, when the type has papers;
  - the full instructions of the `file_content_extraction` call for this type, with the `{{variables}}` highlighted and not filled, and a copy control;
  - the type's own fields: label, key, kind, whether it is required, and its lowest allowed value when it has one.
- A type that has no instructions of its own (every annual report type today) says that it uses the shared instructions, and links to them. The shared instructions are one card at the end of the tab; they also serve a list item with no catalog type.
- The tab explains, once, the four variables these instructions use (`{{expected_name}}`, `{{expected_description}}`, `{{paper_context}}`, `{{tax_year}}`).
- The tab and every card have their own address: `#/agents/<agentType>/documents` and `#/agents/<agentType>/documents/<typeKey>`. Each card has a copy-link control.
- The tab is read-only. Nothing the models receive changes.

Not in this change:

- The list of code checks a type runs. A type's checks are code, not a list; showing them needs its own change.
- Editing the texts from the screen.
- Any change to the "LLM stages" screen or to the document types list inside the `DOCUMENT TYPE REQUIREMENTS` block of the prompt tab.
- Any change to the rule of the mortgage type itself. That is a separate decision.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`: the requirement "The screen has tabs" changes (a fourth tab, its place in the order, its address); new requirements describe the documents tab, the content of a document type card, the shared instructions card and the address of a card.

## Impact

- Backend: one new read-only admin route, `GET /api/admin/agent-types/:agentType/documents`, and one function that builds its answer from the catalog and the document type modules (`src/agents/shared/`, `src/api/admin.ts`, `src/api/router.ts`).
- Backend: the Hebrew meanings of the four variables, kept beside the document type contract (`src/agents/declarationOfCapital/documentTypes/types.ts`).
- Frontend: a new tab component, the route (`web/src/components/admin/routePaths.ts`), the API client (`web/src/api.ts`), Hebrew strings (`web/src/i18n.tsx`), styles.
- Tests: `tests/adminRoute.test.ts`, a new test for the answer of the route.
- Docs: `docs/agents.md` (the tabs of the screen), `CLAUDE.md` (how to read a pasted document type link).
- No database migration, no LLM call, no change to any prompt, no change to the planner request or its cache.
