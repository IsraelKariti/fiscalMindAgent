## Why

On the inner screen of the model testing tab each half lists the check results of its own answer. The cards of one check do not stand on one line: a longer note or a quote on one side pushes every later card of that side down, so the admin cannot read the same check of the two answers across. The two halves also choose on their own which checks get a card, so a check can be a card on one side and only a name in a line on the other.

## What Changes

- The same check stands on one line in both halves: its card on the left and its card on the right start at the same height, and the next check starts under the taller of the two.
- Both halves show cards for the same checks, in the order of the list. A check gets a card in both halves when it needs one in either half (it failed, was not decided, or carries the admin's mark).
- "Show all checks" becomes one control for both halves, not one per half.
- The line that names the other checks, and the line with the judge and the time, also start on one line in both halves.
- Each half still shows the results of its own answer only. No card holds results of both answers, and there is no verdict about the two answers.
- A narrow window that stacks the halves keeps the same cards, one half under the other.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `model-comparison-checks`: the requirement "The inner screen shows each answer's check results with that answer" gains the line-up rule for single checks and the shared set of cards.

## Impact

- `web/src/components/admin/AdminCompare.tsx` (the check part of the two halves) and `web/src/styles.css` (the grid of the halves).
- `docs/agents.md` (one sentence about the halves).
- No route, no database change, no change to grades or scores.
