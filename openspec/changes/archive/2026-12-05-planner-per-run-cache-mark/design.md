## Context

See proposal.md for the reason. The facts of the code today:

- `buildPrompt` (`src/agents/declarationOfCapital/prompt.ts`) builds the input from parts: the questionnaire, the type requirements, one part per earlier message, then one `tail` part. `tail` holds the closing line of the earlier-messages section, all ten per-run sections, and the new messages.
- `joinInputParts` turns the parts into one string plus `cuts` (the offsets where a new block starts). `inputBlocks.cacheBoundary` is the index of the last earlier-message block, or null.
- `cacheMarksOf` (`src/gemini/wireRequest.ts`) returns at most three marks: `system` (admin lifetime), `input` at `cacheBoundary` (admin lifetime), `last_message` (5 minutes). `withCacheMarks` (`src/gemini/anthropic.ts`) applies one `input` mark, found with `marks.find`.
- The provider allows four marks. A stored copy ends at a block border. A mark looks back at most 20 blocks.
- Other providers get the same string and ignore the blocks.

Which sections carry a fact that changes without a change in the client's record:

- RUN CONTEXT: the current time and the time since the last message.
- COLLECTION DEADLINE: the days left ("3 day(s) from now").
- WHATSAPP CHANNEL: the time the 24h window closes.
- UNSENT DRAFTS and VERIFICATION RESULTS: they exist for one turn only.

The other five (CLIENT IDENTITY, INTAKE STATUS, TEAM QUESTIONS, REQUIRED DOCUMENTS, WEBSITE DOWNLOADS) change only when the record changes.

## Goals / Non-Goals

**Goals:**

- A run where no stable section changed does not write those sections to the cache again.
- Nothing that is read from the cache today stops being read.
- The model gets exactly the same section texts.

**Non-Goals:**

- No change to the text of any section, to the system instructions, or to the tools.
- No mark per section. One mark for the stable sections is the last free mark.
- No change for OpenAI or Gemini beyond the new order of the same text.
- No use of the dashboard of `planner-section-change-dashboard`. This change does not wait for it.

## Decisions

**1. Two blocks, not one block per section.**
The `tail` part becomes two parts:

- `stable` = the closing line of the earlier-messages section + the five stable sections.
- `volatile` = the five volatile sections + the new messages section.

The closing line of the earlier messages stays at the start of the block after the last message, as today, so the earlier-messages cache keeps working.

Alternative: one block per section. Rejected: only one mark is free, so more blocks give no extra cache hit, and every extra block uses one of the 20 blocks a mark looks back over.

**2. The order inside each block follows how often a section changes.**
Stable: CLIENT IDENTITY, INTAKE STATUS, TEAM QUESTIONS, REQUIRED DOCUMENTS, WEBSITE DOWNLOADS. Volatile: UNSENT DRAFTS, VERIFICATION RESULTS, COLLECTION DEADLINE, WHATSAPP CHANNEL, RUN CONTEXT.

Inside one block the order does not change the cache result today. It is kept in this order so a later change can cut the block without moving sections again. RUN CONTEXT is last because it changes most. VERIFICATION RESULTS and UNSENT DRAFTS stay near the end, close to the messages they are about.

WEBSITE DOWNLOADS is in the stable block: it is 2,624 characters in the example call and changes only while a download is in progress. During a download the stable block is written again on each step, which is what happens today on every run.

**3. `InputBlocks.cacheBoundary: number | null` becomes `cacheBoundaries: number[]`.**
Ascending block indexes, at most two: the last earlier-message block (only when an earlier message exists) and the `stable` block (always). `cacheMarksOf` emits one `input` mark per boundary and keeps its rule that a boundary must leave at least one block after it. `withCacheMarks` applies every `input` mark instead of the first one.

Alternative: keep `cacheBoundary` and add a second field. Rejected: two fields for the same idea, and two code paths in the adapter.

**4. The new mark uses the admin's lifetime, the same as the earlier-messages mark.**
The marks are then: admin, admin, admin, 5 minutes. This keeps the rule "a longer lifetime never comes after a shorter one".

The stable sections are reused by the *next run* of the client, which is minutes to an hour later. A 5-minute mark would almost never be read by the next run.

Alternative: 5 minutes. It can never cost more than today, but it only helps two runs less than 5 minutes apart. Rejected as the default, kept as the rollback (see Risks).

**5. `buildRunContextSection` and the other builders are not changed.**
Only the list in `buildPrompt` is reordered and cut. The untrusted-data rules in the instructions name the fence token by "the first line of the input", which is still the first section of the input (the questionnaire, the type requirements or the earlier messages), so the instructions do not change and the instructions cache is not lost.

**6. Stored requests need no migration.**
`request.sent.cacheMarks` already is a list. Old rows have three entries, new rows four. No screen reads the block index.

## Risks / Trade-offs

- [With a 1-hour setting, the stable block costs 2 times the input price to write instead of 1.25 times. A hit costs 0.1 times. The change saves money only when more than about 40% of runs read the stable block.] → After the deploy, compare the 5-minute and 1-hour cache-write tokens and the cached tokens of planner calls for one week (task 5.2). If the hit rate is under 40%, switch the new mark to 5 minutes: one line in `cacheMarksOf`, and the scenario "Setting is 1 hour" in the delta spec.
- [The model reads the sections in a new order, so its answers can change.] → No paid evals are run for this change (user decision). The section texts are byte-identical (unit test, task 1.2), and the first production planner calls after the deploy are read by hand (task 3.2).
- [A run for a client with more than about 17 new earlier messages since the last run: the earlier-messages mark already cannot find the old copy today. One more block makes this limit one message smaller.] → Accepted. A gap that large between two runs inside one cache lifetime does not happen in practice.
- [The stable block must be at least the provider's minimum cacheable size together with everything before it.] → It always is: the tools and instructions before it are about 57,000 tokens.

## Migration Plan

Deploy is the migration: the first run of each client after the deploy writes the new blocks once. Rollback is a revert of the commit; the first run after it writes the old layout once.
