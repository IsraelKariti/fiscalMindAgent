## Why

In the call detail modal, the cards of an open query section alternate between two purple shades, and only the inner cards of `FILES` have the dark background. The admin finds the dark background much easier to read than the purple shades, so the dark background should be the one most cards have.

## What Changes

- Every card of an open query section gets the dark background (the one the inner cards of `FILES` have today), with the stronger border. Neighbor cards no longer differ in shade; the border and the gap between cards tell them apart.
- The inner cards of `FILES` (a file inside its message card) get the two alternating purple shades that the top-level cards have today. The shades start again in each message card.
- No text, card boundary, card count or copy behavior changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `conversation-trace`: the requirement "An open query section shows its items as cards" changes which background a card has: top-level cards share one dark background, and inner cards alternate two shades.

## Impact

- `web/src/styles.css`: the `.llm-query-item`, `.llm-query-item-alt` and `.llm-query-item-inner` rules.
- `web/src/components/admin/AdminLlmCalls.tsx`: `SectionBody` stops alternating the top-level cards; the outer card of `SectionPartView` alternates its inner cards.
- No API, database, prompt or stored-data change.
