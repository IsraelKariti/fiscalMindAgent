## Context

See proposal.md for the motivation and the measured numbers.

Today `buildPrompt` (`src/agents/declarationOfCapital/prompt.ts`) joins the input from ordered parts: the questionnaire (`fixedParts`), one part per earlier message (`buildOldConversationParts`), then one `tail` part with every per-run section. The cache mark of the input sits on the last earlier message (`inputBlocks.cacheBoundary`); its comment says it "covers the questionnaire before it".

`buildDocumentsSection` prints the paragraph on a line when the row is not `not_required`, the row has a catalog type, a tax year is known, and the catalog text differs from the stored description (`prompt.ts:398-401`). The paragraph is `catalogType.descriptionHe` with the tax year filled in.

The system instructions do not mention "דרישות הסוג" anywhere, so nothing in them points at the old place of the text.

`buildPrompt` is a pure function with two callers: `buildPlannerPrompt` in `plan.ts` and the planner eval stage in `evals/stages.ts`.

## Goals / Non-Goals

**Goals:**
- The requirements paragraphs sit in the part of the input that the 1-hour cache serves.
- That part changes only when a type is seen for the first time.
- The system instructions stay byte-identical to today.

**Non-Goals:**
- No change to the order of the other sections (FILES, REQUIRED DOCUMENTS stay in the per-run part). The measurements showed that moving them costs more.
- No change to the paragraphs themselves or to when a line needs one.
- No new cache mark and no change to `wireRequest.ts` / `anthropic.ts`.
- No change for other providers beyond the new text order (OpenAI caches by prefix on its own).

## Decisions

**1. The list of shown types is stored on the client.**
New column `clients.planner_type_keys text[] NOT NULL DEFAULT '{}'` (migration `091`). It holds the type keys in the order they were first shown.
Why: the section must keep a type after its document became `not_required` or retired, and must keep the order. Nothing in the document rows gives "the time this type first needed its paragraph", so the order cannot be derived again on each call.
Alternative considered: derive the list on every call from the live rows, sorted by type key. No storage, but an entry disappears when a document is no longer required and a new type lands in the middle. On the measured calls this drops the saving from 0.94 to 0.42 cents per call.

**2. One named function decides the list; `buildPrompt` stays pure.**
`nextShownTypeKeys(stored, documents, taxYear)` returns the stored keys followed by every new key, in document order. A key is new when a live document line would refer to it (the same condition that prints the paragraph today). `buildPlannerPrompt` calls it, saves the result when it grew, and passes the list to `buildPrompt` as a new argument. `buildPrompt` only renders.
The save happens before the model call. If the call fails, the next call shows the same list, so the start of the input still repeats.

**3. The section is one more fixed part, after the questionnaire.**
`fixedParts` becomes: questionnaire (when stored), then `buildTypeRequirementsSection` (when the list is not empty). The spec keeps "the questionnaire is the first section", which the instructions state.
`cacheBoundary` is already computed as `fixedParts.length + oldParts.length - 1`, so the existing mark covers the new section with no other change.

**4. No cache mark of its own.**
Anthropic allows four marks and three are used. A fourth mark at the end of the section would only help on the call where a type is added: it would let that call read the questionnaire and the earlier entries from the cache. That is about 4,400 characters on 13% of the calls, under 0.05 cents per call. Not worth a change in the adapter.

**5. The section and the reference explain themselves.**
The instructions cannot change, so the model learns the link from the input:
- the section opens with one fixed line: these are the office's requirements per document type, and a document line names its type key;
- each entry is `[type: <type_key>] <paragraph>`;
- a document line carries `דרישות הסוג: ראו DOCUMENT TYPE REQUIREMENTS, סוג <type_key>` in the place where the paragraph was.
The label "דרישות הסוג" stays on the line, so the wording the model already works with is unchanged.

**6. Entries are rendered from the catalog at call time.**
The column stores keys only. A key whose type was removed from the catalog is skipped. A deploy that rewords a paragraph changes the section once for every client, the same as any prompt change today.

## Risks / Trade-offs

- [A new type rewrites the earlier messages to the cache] → Measured: 22 of 166 warm calls, already inside the 1.10 cents figure. Types appear mostly early, when the thread is short.
- [A client interviewed in chat starts with many `unresolved` rows, each a type] → the section then holds many entries from the first call and never shrinks. It is still read at the cache price, and those rows print the paragraph today as well. Watch the section size on the first such client.
- [The model reads the paragraph far from the document line] → planner evals re-run on the configured model before release; a drop in the document-request cases blocks the change.
- [First call of every existing client after the deploy rewrites its earlier messages once] → one-time cost, about 5 cents for a long conversation.
- [Saving is small in absolute terms: about 0.9 cents per warm call] → accepted; the change is small and has no behavior change for the client.

## Migration Plan

1. Migration `091` adds the column with an empty default. No backfill: each client's list fills on its next planner call.
2. Deploy. Rollback is a code revert; the column can stay unused.

## Open Questions

None.
