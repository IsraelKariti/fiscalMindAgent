## Context

See proposal.md for the reason.

Today `buildSystemPrompt(taxYear)` returns the template, the scheduling contract and the untrusted-data rule. It takes no clock. `buildRunContextSection` writes the calendar (`formatUpcomingDates(now, env.ACCOUNTANT_TIMEZONE)`) and its rule sentence at the end of the RUN CONTEXT section. `buildPrompt` builds both from the same `now`.

The three provider adapters send the system instructions as one string. The Anthropic adapter puts one cache mark at the end of that string, which covers the tools and the instructions together. OpenAI and Gemini cache by matching the start of the request.

## Goals / Non-Goals

**Goals:**
- The calendar is read at the cached price on every call after the first one of a day.
- The model receives the same calendar lines and the same rule sentence as today.

**Non-Goals:**
- No second cache mark for Anthropic. The instructions stay one string in all three adapters.
- No change to the calendar's content, length (42 days) or marks.
- No change to the other planner stages or to any other LLM stage.

## Decisions

**1. The calendar is the last part of the system instructions, after the untrusted-data rule.**
Everything before it stays identical on every day. Providers that cache by matching the start of the request (OpenAI, Gemini) can still match the long fixed part across midnight. Alternative: put it inside `prompt.md` next to the scheduling rules through a placeholder. Rejected, because then the text after it would also change every day.

**2. `buildSystemPrompt` takes the clock: `buildSystemPrompt(taxYear, now)`.**
`buildPrompt` passes the same `now` to it and to `buildRunContextSection`. This keeps "today" in the calendar equal to the local date in RUN CONTEXT. The timezone stays `env.ACCOUNTANT_TIMEZONE`, as today. Alternative: let `buildSystemPrompt` call `new Date()` itself. Rejected, because a run that starts just before midnight could show two different days.

**3. The calendar block is plain text with a Hebrew title, not a fenced section.**
Fences mark untrusted or per-request data in the input. The calendar is written by the platform and sits in the instructions, so it needs no fence. The rule sentence moves with it, unchanged.

**4. One cache mark stays for Anthropic.**
With one mark, a call after midnight writes the tools and the instructions to the cache again. This happens only when calls run within one hour on both sides of midnight; on a quiet night the cache has expired anyway. Alternative: split the instructions into two blocks with two marks. Rejected for now: it changes the request shape in three adapters for a rare case.

**5. `prompt.md` references are updated by hand.**
Two places name the calendar's location (the consideration rule, and the `asap` rule that says "the calendar below"). Both get the new location: "the calendar at the end of the instructions".

## Risks / Trade-offs

- [The model follows the calendar less well when it is far from the clock in RUN CONTEXT] → Run the planner evals before and after; the scheduling cases must not get worse.
- [OpenAI models that cache the instructions only on an exact match miss the whole cache once after midnight] → Accepted. It is one call per day, and only when the previous call was less than an hour earlier.
- [The `#/llm-stages` page shows the template without the calendar] → Update the stage description to say the calendar is appended at call time.
- [A stored system prompt of an old call still shows the old layout] → Expected. Old calls are a record and are not changed.

## Migration Plan

Deploy as usual. No data change. Rollback is a revert of the commit.
