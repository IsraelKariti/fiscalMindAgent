## Context

See proposal.md for the motivation.

`buildPrompt` (`src/agents/declarationOfCapital/prompt.ts`) joins the input from ordered parts: the questionnaire (`fixedParts`), one part per earlier message (`buildOldConversationParts`), then one `tail` part with every per-run section. The cache mark of the input sits on the last earlier message (`inputBlocks.cacheBoundary`) and covers everything before it.

Before this change `buildDocumentsSection` printed the paragraph on a line when the row is not `not_required`, the row has a catalog type, a tax year is known, and the catalog text differs from the stored description. The paragraph is `catalogType.descriptionHe` with the tax year filled in.

The catalog (`CAPITAL_DOCUMENT_CATALOG`) has 17 types; their paragraphs are 5,337 characters in total.

The system instructions do not mention "דרישות הסוג" anywhere, so nothing in them points at the old place of the text.

The first version of this change (already pushed) kept a per-client, append-only list of shown types in `clients.planner_type_keys` (migration 091). This revision replaces it.

## Goals / Non-Goals

**Goals:**
- The requirements paragraphs sit in the part of the input that the 1-hour cache serves.
- That part never changes between two planner calls of a client.
- The system instructions stay byte-identical to today.
- No per-client state.

**Non-Goals:**
- No change to the order of the other sections (FILES, REQUIRED DOCUMENTS stay in the per-run part).
- No change to the paragraphs themselves or to when a line needs one.
- No new cache mark and no change to `wireRequest.ts` / `anthropic.ts`.

## Decisions

**1. The section holds every catalog type, always.**
`buildTypeRequirementsSection(token, taxYear)` prints one `[type: <key>] <paragraph>` entry per type of `CAPITAL_DOCUMENT_CATALOG`, in catalog order.
Why: the whole catalog is 5,337 characters. Showing all of it costs about 2,000 extra characters per call at the cache-read price, and in return the section never changes. In the first version, a first document of a new type changed the section and forced the earlier messages to be written to the cache again (22 of 166 measured calls).
Alternative considered: the per-client append-only list of the first version. It needs a column, a save step before the model call, and still rewrites the thread on each new type. Dropped.
Alternative considered: put the paragraphs in the system instructions, where all clients would share one cached copy. Rejected by the owner: the system instructions stay exactly as they are.

**2. The stored list is removed.**
`nextShownTypeKeys`, `clients.setPlannerTypeKeys`, the `planner_type_keys` field and the extra `buildPrompt` argument are deleted. Migration `092` drops the column (`DROP COLUMN IF EXISTS`). Migration 091 stays in the repo because the sandbox already ran it; 091 then 092 leaves no column.

**3. The section is one more fixed part, after the questionnaire.**
`fixedParts` is: questionnaire (when stored), then the type requirements (when a tax year is known). The spec keeps "the questionnaire is the first section", which the instructions state. `cacheBoundary` is computed as `fixedParts.length + oldParts.length - 1`, so the existing mark covers the new section with no other change.

**4. The section depends only on the tax year.**
When no tax year is known, a document line cannot need a paragraph (same rule as before), so the section is absent. A declaration-of-capital instance always has a tax year.

**5. The section and the reference explain themselves.**
The instructions cannot change, so the model learns the link from the input:
- the section opens with one fixed line: these are the office's requirements per document type, and a document line names its type key;
- each entry is `[type: <type_key>] <paragraph>`;
- a document line carries `דרישות הסוג: ראו DOCUMENT TYPE REQUIREMENTS, סוג <type_key>` in the place where the paragraph was, under the same condition as before.

**6. Not a trusted platform section.**
The section is not added to `PLATFORM_SECTIONS`, because that list is printed in the system instructions. The paragraphs had the same standing before, inside REQUIRED DOCUMENTS.

## Risks / Trade-offs

- [The model reads requirements of types the client does not have] → each document line names only its own type; `not_required` lines carry no reference. Planner evals should confirm the model does not ask for documents of other types.
- [The model reads the paragraph far from the document line] → same check in the planner evals.
- [A catalog change by a deploy changes the section for every client once] → same as any prompt change today; the earlier messages are written to the cache once more.
- [The saving is small and not re-measured] → accepted; the change is small and has no behavior change for the client.

## Migration Plan

1. Migration `092` drops `clients.planner_type_keys`. Environments that never ran 091 run both in order.
2. Deploy. Rollback is a code revert; no data is involved.

## Open Questions

None.
