## Why

Every line of a required document in the planner query repeats the requirements paragraph of its type ("דרישות הסוג"). This text is fixed, but it sits in REQUIRED DOCUMENTS, after the earlier messages, so it is written to the prompt cache again on every planner call. Measured on 166 warm-cache production planner calls (30 November – 4 December 2026, all model turns counted), this text costs 2.04 cents per call. Placed before the earlier messages, where the 1-hour cache serves it, it costs 1.10 cents per call: about 0.9 cents saved per warm call, about 4% of a planner call.

## What Changes

- The planner query gets a new platform-written section, DOCUMENT TYPE REQUIREMENTS, placed after the submitted questionnaire and before the earlier messages. It holds the requirements paragraph of each document type of the client, once per type.
- The section only grows at its end. A type is added the first time the client has a document line that needs its paragraph. A type is never removed and the order never changes, also when the document later becomes `not_required` or is retired.
- A REQUIRED DOCUMENTS line no longer carries the paragraph. It carries a short reference to the type's entry in the new section. Two documents of the same type refer to the same entry.
- The system instructions do not change at all. The new section and the reference line explain themselves inside the query.
- No new cache mark: the existing mark at the end of the earlier messages already covers everything before it.
- The ordered list of types already shown to a client is stored on the client, so the section is the same on every later call.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`: the input order gains the type-requirements section between the questionnaire and the old conversation; the "byte-identical start" and the Anthropic cache-hit requirements cover it and name the one event that changes it (a first document of a new type).
- `planner-document-list`: a document line refers to its type's entry in the new section instead of printing the requirements paragraph.

## Impact

- `src/agents/declarationOfCapital/prompt.ts`: the new section builder, the changed document line, the order of the input parts.
- `src/agents/declarationOfCapital/plan.ts`: load and save the client's ordered list of shown types before the prompt is built.
- New migration `091`: one column on `clients` for that list.
- `evals/stages.ts` and the planner eval cases: the planner query changes shape, so the planner evals must be re-run on the configured model.
- `docs/pipeline.md` and `docs/agents.md`: the new step and the new section.
- Recorded planner calls: the admin call modal shows the new section like any other section; no UI change.
- First planner call of each existing client after the deploy: its earlier messages are written to the cache once more (the start of the query changed).
