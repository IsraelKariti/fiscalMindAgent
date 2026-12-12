## Context

The order of the planner input comes from one list, `PLANNER_INPUT_LAYOUT` in `src/agents/declarationOfCapital/prompt.ts`. `buildPrompt` reads the order of each group from it, and the admin's agent type screen reads the same list. Both agent types share the list; an entry has an `appliesTo` rule that drops it for a type that never sends it.

Inside the stable group the rule is "least often changed first". A provider cache matches from the first byte, so when one stable section changes, every stable section after it is paid again. The cache mark of the stable sections sits on the last stable section that is present; the code finds it by position, not by name.

Today the stable group is: CLIENT IDENTITY, INTAKE QUESTIONS AND ANSWERS, INTAKE STATUS, TEAM QUESTIONS, REQUIRED DOCUMENTS, WEBSITE DOWNLOADS. The change `intake-questions-before-status` (archived 2026-12-12) set the place of the questions section.

The name of a section is one string. The team questions block takes its name from `PLATFORM_SECTIONS.teamQuestions`. The input-safety block of the system instructions lists every platform section by name from that same object. Four instruction texts and one tool description write the name by hand.

See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:**
- INTAKE STATUS stands after the two lists it summarizes.
- The four connected blocks stand together: intake questions, required documents, intake status, website downloads.
- The team questions block has a name that says who asked.
- The move is two entries in the layout list, and the rename is one constant plus the texts that write the name by hand. No other code path learns the order or the name.

**Non-Goals:**
- No change to the text inside any section.
- No change to the number of cache marks or to the number of blocks.
- No rename of the tool `ask_team`, of the capability `team-questions`, of the table, of the questions tab, or of code names such as `buildTeamQuestionsSection` and the key `teamQuestions`.
- No rewrite of stored LLM calls (`evals/data/`, the `llm_calls` table). They keep the old name.
- No planner evals run (the owner's decision).

## Decisions

**INTAKE STATUS goes directly after REQUIRED DOCUMENTS, before WEBSITE DOWNLOADS.**
INTAKE STATUS holds two computed values: the number of document rows with status `unresolved`, and one sentence about finishing. Both come from the two lists. So the reading order is: questions, documents, then the summary.
The cache loses almost nothing. Every change of INTAKE STATUS comes with a change of a block that stands before it in the new order: the count and the "settled" sentence change only when a document row changes, and the number of unanswered questions changes only when the questions section changes. The one new cost is that a document change that leaves the status the same (for example a row that goes from `pending` to `received`) now writes the two status lines again.
Alternative considered: after WEBSITE DOWNLOADS. Rejected: WEBSITE DOWNLOADS changes at every step of a download, and each such change would write the status again for no reason.

**QUESTIONS TO THE TEAM is the last stable section.**
The block is a separate topic: it is not one of the two lists, and INTAKE STATUS does not count it. At the end it does not stand between the connected blocks.
The intake questions stay directly after CLIENT IDENTITY, so the decision of `intake-questions-before-status` holds: the answers stop changing once every question is answered, and no block that changes stands before them.
A team question that is asked or closed now writes no other stable section again.
The cost is the other direction: for a client that has the block, every change of the documents, of the status or of the downloads writes the block again. The block is not sent until the agent asked the team once, and it lists at most five questions.
Alternative considered: directly after CLIENT IDENTITY (the first version of this plan). Rejected by the owner: it put a block that can change before the frozen intake answers.

**The cache mark follows the last stable section that is present.**
No code change is needed for this: `buildPrompt` marks the last stable part by position. Only the test that names the last stable entry of the layout changes, from WEBSITE DOWNLOADS to QUESTIONS TO THE TEAM.

**The rename changes the value of one constant; the key and the function names stay.**
`PLATFORM_SECTIONS.teamQuestions` gets the value `QUESTIONS TO THE TEAM`. The section builder, the layout entry and the input-safety list read the constant, so they follow. The places in the instruction files and the `ask_team` description write the name by hand and are edited. A comment on the constant records the old name and the date, as the verification block does.

**The call modal keeps the card rule of the old name.**
`web/src/components/querySections.ts` finds the card rule of a section by its name. A call stored before the rename still carries `TEAM QUESTIONS`. The rule row of the old name stays and a row for the new name is added, as was done for `VERIFICATION RESULTS`. The cache map of a call names its blocks from the text of the call, so it needs no change.

**No instruction text about the order is edited.**
The instructions name sections by name. The two sentences that state a place stay true or become true: "before the list, the INTAKE QUESTIONS AND ANSWERS section is shown" stays true, and "after the list, the INTAKE STATUS section is shown" becomes true.

**The pinned requests are regenerated, not hand-edited.**
`tests/plannerInputLayout.test.ts` (`UPDATE_PLANNER_INPUT_PINS=1`) and `tests/capitalPins.test.ts` (`UPDATE_CAPITAL_PINS=1`) write their fixtures again. The two files in `tests/fixtures/systemPrompt/` have no update switch, so the name is replaced in them. The diff of the fixtures must show only the new name and the two moved sections.
The case of `tests/cacheBlockMap.test.ts` that uses the old name describes an older stored call and stays as it is.

## Risks / Trade-offs

- [Both planners read two sections at a new place and one under a new name, so their decisions can change] → The planner evals would show it (74 cases, about $15 per run). The owner decided not to run them in this change. The risk is accepted; the unit tests and the pinned requests still check that only the order and the name changed.
- [The tools and the system instructions change, so every cached start of a planner request stops matching once after the deploy] → Accepted. It costs one cache write per client.
- [For a client with the team block, a change of the documents, the status or the downloads writes the block again] → Accepted, see the second decision.
- [The cache mark of the stable sections can now sit on a small block (INTAKE STATUS, or a short team block)] → No effect: a mark covers the whole start of the request up to it, not only its own block.
- [Stored calls and old eval results show the old name] → Accepted. The call modal still shows their cards, and the notes of the eval cases are updated.
