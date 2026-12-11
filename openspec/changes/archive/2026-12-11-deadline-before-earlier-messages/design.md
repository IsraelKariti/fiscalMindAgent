## Context

`PLANNER_INPUT_LAYOUT` in `src/agents/declarationOfCapital/prompt.ts` is the one ordered list of the planner's input. `buildPrompt` takes the order from it, and the admin's agent type screen shows it. Each entry has a group that says how often it changes: `fixed`, `earlier`, `stable`, `volatile`, `new`. `COLLECTION DEADLINE` is the last `stable` entry (openspec `move-deadline-to-stable-sections`) because its days-left number changes once per UTC day.

## Goals / Non-Goals

**Goals:**
- Send `COLLECTION DEADLINE` directly after `DOCUMENT TYPE REQUIREMENTS`, before the earlier messages.
- Keep the layout list as the only place that holds the order.

**Non-Goals:**
- No change in the text of any block or in the system instructions.
- No new cache mark, no change of the cache lifetime.

## Decisions

**A new group `daily` between `fixed` and `earlier`.** The block does not fit `fixed` (it changes every day), and the screen shows the group as the "how often it changes" line, so a wrong group would be a wrong statement to the admin. The group order becomes `fixed → daily → earlier → stable → volatile → new`. Alternative: put it in `fixed` and explain in the note — rejected, the label would say "fixed after kickoff".

**The block is built with the fixed parts.** `buildPrompt` joins the `fixed` and `daily` sections into the parts that come before the earlier messages. Each is a block of its own, cut the same way as the document type requirements. The first cache mark stays on the last earlier message and now also covers the deadline; the second mark stays on the last stable section, which is now `WEBSITE DOWNLOADS` (or the last one present).

**After the type requirements, not before.** The type requirements change only on a deploy and are the same for every client of the agent type and tax year. Standing first, they stay a shared start of the input.

## Risks / Trade-offs

- A new UTC day ends the cached earlier messages of a client with a due date once → accepted: it happens at 02:00 or 03:00 Israel time, and the calendar of the instructions ends the whole cached request at local midnight anyway.
- A change of the due date by the accountant now also rewrites the earlier messages once → rare, accepted.
- The model reads the deadline far from the document list → the section name is unchanged and the `send_at` instructions name it (`COLLECTION DEADLINE`); the planner evals check behavior.
- OpenSpec does not let a change drop or rename a scenario of a modified requirement, so the scenario "The deadline is the last stable section" keeps its name and now says that it no longer holds.
- The scenario in `planner-cache-block-map` that lists example block names keeps its order: it describes how a stored call is named, and calls stored before this change have that order.
