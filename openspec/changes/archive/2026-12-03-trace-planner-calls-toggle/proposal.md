## Why

With the **LLM calls** toggle on, a turn in which the client sends several files fills the trace with `Extract Document`, `File Classification` and other per-file call rows. The `Planner` rows, which carry the agent's decisions, get lost between them. An admin who wants to follow only what the planner decided has no way to see the planner calls without the rest.

## What Changes

- The trace toolbar of the workspace conversation tab gets a new toggle, labelled "קריאות מתכנן" (planner calls), beside the **LLM calls** toggle. It is always shown with the other trace toggles; it does not depend on the **LLM calls** toggle.
- The **planner calls** toggle shows the LLM call rows of the `planner` stage on its own. With **LLM calls** off and **planner calls** on, the trace shows only the `Planner` call rows.
- The **LLM calls** toggle keeps its meaning: all call rows, the planner's included. With it on, the trace looks as today whatever the planner toggle says.
- Everything that today follows the **LLM calls** toggle for planner calls also follows the new toggle: discarded drafts show, and the **costs** toggle is offered, while either of the two is on.
- The new toggle starts off and is remembered per browser like the other trace toggles.
- Admin-only, like the rest of the trace. No new server data is needed: every call already carries its stage.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `conversation-trace`: adds the planner calls toggle; the discarded-draft rule and the costs toggle rule now hold while the LLM calls toggle or the planner calls toggle is on.

## Impact

- `web/src/components/Timeline.tsx`: new toggle, its per-browser key and state; the trace and the costs toggle turn on for either call toggle.
- `web/src/components/timelineRows.ts`: `mergeTrace` shows planner calls for either toggle and the other calls only for the LLM calls toggle.
- `web/src/i18n.tsx`: toggle label and hover text.
- `tests/timelineRows.test.ts`: cases for the new rule.
- No API, database, or agent changes. The admin conversation viewer modal is unchanged.
