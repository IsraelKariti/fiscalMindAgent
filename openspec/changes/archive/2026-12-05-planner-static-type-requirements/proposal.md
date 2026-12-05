## Why

Every line of a required document in the planner query repeats the requirements paragraph of its type ("דרישות הסוג"). This text is fixed, but it sits in REQUIRED DOCUMENTS, after the earlier messages, so it is written to the prompt cache again on every planner call. Placed before the earlier messages, the 1-hour cache serves it at the cache-read price.

The whole catalog is small: 17 document types, 5,337 characters of requirements text in total. So the section can hold every type and never change.

A first measurement on 166 warm-cache production planner calls (30 November – 4 December 2026) gave 2.04 cents per call for this text today. That number is too high: it also counted other notes that sit after the paragraph on the same document line. The real saving is smaller and was not measured again.

## What Changes

- The planner query gets a new platform-written section, DOCUMENT TYPE REQUIREMENTS, placed after the submitted questionnaire and before the earlier messages. It holds the requirements paragraph of every document type of the catalog, once per type, in catalog order, for the client's tax year.
- The section is the same in every planner query of a client. It does not depend on which documents the client has, on their status, on the messages or on the time. Only a deploy that changes the catalog changes it.
- A REQUIRED DOCUMENTS line no longer carries the paragraph. It carries a short reference to the type's entry in the new section. Two documents of the same type refer to the same entry.
- The system instructions do not change at all. The new section and the reference line explain themselves inside the query.
- No new cache mark: the existing mark at the end of the earlier messages already covers everything before it.
- Nothing is stored per client. The column `clients.planner_type_keys` (migration 091, from the first version of this change, already pushed) is dropped by a new migration.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`: the input order gains the type-requirements section between the questionnaire and the old conversation; the "byte-identical start" and the Anthropic cache-hit requirements cover it.
- `planner-document-list`: a document line refers to its type's entry in the new section instead of printing the requirements paragraph.

## Impact

- `src/agents/declarationOfCapital/prompt.ts`: the section builder, the changed document line, the order of the input parts.
- `src/agents/declarationOfCapital/plan.ts`, `src/db/queries/clients.ts`, `src/db/types.ts`: the per-client list and its save step are removed.
- New migration `092`: drops `clients.planner_type_keys`.
- `evals/stages.ts` and the planner eval cases: the planner query changes shape, so the planner evals should be re-run on the configured model.
- `docs/pipeline.md` and `docs/agents.md`: the new section.
- Recorded planner calls: the admin call modal shows the new section with one card per type.
- Each planner query grows by about 2,000 characters for the types the client does not have; they are read at the cache price.
- First planner call of each existing client after the deploy: its earlier messages are written to the cache once more (the start of the query changed).
