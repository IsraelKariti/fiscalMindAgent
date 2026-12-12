## Context

The order of the planner input comes from one list, `PLANNER_INPUT_LAYOUT` in `src/agents/declarationOfCapital/prompt.ts`. `buildPrompt` reads the order of each group from it, and the admin's agent type screen reads the same list. Inside the stable group the rule is "least often changed first", because a provider cache matches from the first byte: when one stable section changes, every stable section after it is paid again.

Today the stable group is: CLIENT IDENTITY, INTAKE STATUS, TEAM QUESTIONS, REQUIRED DOCUMENTS, INTAKE QUESTIONS AND ANSWERS, WEBSITE DOWNLOADS. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:**
- The questions section stands directly after CLIENT IDENTITY and directly before INTAKE STATUS.
- The move is one entry in the layout list. No other code path learns the order.

**Non-Goals:**
- No change to the text of any section.
- No change to the cache marks or to the number of blocks.
- No move of INTAKE STATUS, TEAM QUESTIONS or REQUIRED DOCUMENTS relative to each other.
- No change to the system instructions of the annual report agent. They name the sections by name, never by position.

## Decisions

**The section goes before INTAKE STATUS, not only before REQUIRED DOCUMENTS.**
INTAKE STATUS names the questions section in its text ("שאלות קבועות שטרם נענו (מקטע INTAKE QUESTIONS AND ANSWERS)"), so the agent reads the questions first and then the count that refers to them. It also fits the cache rule: after the intake phase the answers never change (only a correction rewrites one), while INTAKE STATUS changes each time the count of open clarification questions changes and REQUIRED DOCUMENTS changes on most turns.
Alternative considered: directly before REQUIRED DOCUMENTS (after TEAM QUESTIONS). Rejected: TEAM QUESTIONS changes during the collection, so the frozen answers would still stand after a block that changes.

**During the intake phase nothing is gained or lost.**
While questions are still open, one answer changes the questions section, the count in INTAKE STATUS and the rows of REQUIRED DOCUMENTS in the same turn. All three are written again in either order. The gain starts once every question is answered.

**The pinned fixtures are regenerated, not hand-edited.**
`tests/plannerInputLayout.test.ts` pins the full input of both agent types. Running it with `UPDATE_PLANNER_INPUT_PINS=1` writes the fixtures again. The diff must show only the questions section moving in `annualReport-input.txt` (and the block cuts in `annualReport-blocks.json`), and no change in the capital fixtures.

**One new assertion pins the order.**
The existing test checks that the built input follows the layout list, so it passes for any order. A new assertion in the same file states the six stable sections of the annual report agent in order, so a later accidental move fails a test.

## Risks / Trade-offs

- [The annual report planner reads its sections in a new order, so its decisions can change] → The planner evals hold 12 annual report cases. Run them before and after the move and compare. A run costs about $15, so the owner decides whether to run them (tasks.md marks this task as the owner's decision).
- [The cache saving is small: the section is about 17 lines] → Accepted. The main reason is the reading order.
- [A cached start of the input of a live annual report client stops matching once, on the first run after the deploy] → Accepted. It costs one cache write per client.
