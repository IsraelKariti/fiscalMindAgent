## Why

A call's card on the main screen of the model testing tab is several lines tall: the name and date, the first words, and one line per answer. With hundreds of calls stacked, the admin cannot run an eye down the list and compare calls, because the same kind of value sits at a different place in each card.

## What Changes

- Each call is one row of one line. In the Hebrew (right-to-left) screen: the client's name on the right, the first words of the original answer in the middle, the time of the call on the left.
- The three values stand in columns: every name starts at the same place, every text starts at the same place, every time starts at the same place, in all rows.
- The lines per answer leave the list. In their place the row carries one small colored dot per answer of the call (green = passed, red = failed, amber = waits), next to the time. Resting the pointer on a dot names the model, the kind of answer and the checks it failed.
- A click anywhere on the row opens the call on its newest run. A single answer is reached from the inner screen (turn picker and saved-run buttons), as today.
- The score cards, the inner screen, the checks screen and every route stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-model-comparison`: the list of calls on the main screen is one line per call, in aligned columns, with a dot per answer in place of a line per answer.

## Impact

- `web/src/components/admin/AdminCompare.tsx` (`CallList`), `web/src/styles.css`, `web/src/i18n.tsx` (the hover text of a dot).
- `docs/agents.md`.
- No server change, no database change. The route `GET /api/admin/llm-call-checks/calls` already returns everything the row needs.
