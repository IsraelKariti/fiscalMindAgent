## Context

See proposal.md for the motivation.

`buildPrompt` (`src/agents/declarationOfCapital/prompt.ts`) builds two lists: `stableSections` and `volatileSections`. The second cache mark of the input sits at the end of the last stable section (`cacheBoundaries`, index `lastStable`). Everything after it is written again on every run.

`buildDeadlineSection` prints one line: the due date and the days left. The days left are `ceil((due date at 00:00 UTC - now) / 24h)`, so the number changes exactly at 00:00 UTC and at no other time.

The cache lifetime is 5 minutes or 1 hour (admin setting). A text that changes once a day therefore almost never causes a cache miss.

## Goals / Non-Goals

**Goals:**
- The collection deadline is read from the cache on every run of the same UTC day.
- A change of the day costs the smallest possible rewrite.

**Non-Goals:**
- No change to the text of the section or to the deadline guidance in the system instructions.
- No change to the cache marks, their number or their lifetimes.
- No fix of the spec's stable list for the intake questions section (the code has it between required documents and website downloads; the spec list does not name it). It keeps its place.

## Decisions

**The deadline is the last stable section.** A cache read matches from the first byte forward. With the deadline last, a change of the day leaves every other stable block unchanged in the text. Alternative considered: put it by change rate among the stable sections (before required documents, which change more often). Rejected: the day change would then also rewrite the large document list, once a day.

**The move is one line in each list.** `buildDeadlineSection(token, client, now)` leaves `volatileSections` and becomes the last entry of `stableSections`. `lastStable` is computed from the length of the stable list, so the cache mark follows by itself. When the client has no due date the function returns an empty string and the existing filter drops it.

**The "never with the clock" rule gets one named exception** instead of a third group of "daily" sections. One section does not justify a new group and a new cache mark (the provider allows four marks and all four are used).

## Risks / Trade-offs

- [The mark of the stable sections misses on the first run after 00:00 UTC] → The mark at the end of the old conversation still hits, and the lifetime of the cache is at most 1 hour, so a run after midnight would miss on most days anyway.
- [The saving is very small, about 30 tokens per run] → Accepted; the change is also small.
- [The model now reads the deadline farther from the clock in RUN CONTEXT] → The line already carries the days left in words ("11 day(s) from now"), so the model does not need the clock to use it. The planner evals are not run for this change (the owner's decision).
- [A future section that shows the time is added to the stable list by mistake, pointing at this exception] → The code comment and `docs/agents.md` state that the deadline is the only exception and why.
