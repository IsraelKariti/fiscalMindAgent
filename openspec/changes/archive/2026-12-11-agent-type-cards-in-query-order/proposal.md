## Why

The prompt tab of the agent type screen promises the request in the order the model receives it, but it is hard to read for two reasons.

First, two cards are out of order. The intake questions and the document types are drawn below the input, after `MESSAGE THREAD - NEW MESSAGES`, which is the last block of the real request. The admin thinks the model gets them after the client's newest message. In the real request the document types sit in `DOCUMENT TYPE REQUIREMENTS` (near the start of the input) and the questions sit in `INTAKE QUESTIONS` (middle of the input). The owner decided: the order of the request matters more than keeping the input that both agent types share apart from the lists that differ per agent type.

Second, the levels of the request do not look like levels. A block of the system instructions is a card with a title, a note and a fold. A block of the input is a different card: a name and three facts, no note line, no fold. All the tools share one card. The parts of the template look close to blocks. The admin cannot tell at a glance what is a part of the request, what is a block, and what is a section inside a block.

## What Changes

Order:
- The intake questions list moves into the card of the `INTAKE QUESTIONS` input block, at the place that block has in the request.
- The document types list moves into the card of the `DOCUMENT TYPE REQUIREMENTS` input block, at the place that block has in the request.
- The two separate areas below the input are removed. `MESSAGE THREAD - NEW MESSAGES` and its cache mark are the last things on the prompt tab.
- The content of each list does not change.

Hierarchy, three levels that look different from each other:
- **Part of the request** (tools, system instructions, input): each has its header band and its own color. The side line of its blocks carries the same color. A click on the header opens and closes the whole part; the three parts are closed when the screen loads.
- **Block**: one card style in all three parts. The top of the card shows an arrow, the name of the block and a one-line note. A click on the top opens and closes the card.
  - Input block: the top shows the block name and what it holds. The open card shows when it is sent, how often it changes, and its text (RUN CONTEXT) or its list. **Changed**: "when it is sent" and "how often it changes" are no longer visible on a closed card.
  - Tools: each tool becomes its own block card (name, mark on a tool that ends a run). The open card shows its description and parameters. **Changed**: today all tools sit in one card.
  - System block: as today.
  - `MESSAGE THREAD - EARLIER MESSAGES` is sent as one block per message. Its card says so with a label on its top, and the open card explains it in one line.
- **Section inside a block**: one smaller, indented row style, clearly one level below a block. The template parts, the questions list and the document types list all use it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-agent-type-page`:
  - "The screen shows every block in the order it is sent" — every block of every part is the same kind of card; an input block shows two of its facts only when open; each tool is its own card.
  - "The screen shows the intake questions and the document types" — both lists are shown inside their input block, in request order.
  - New: nothing follows the last input block.
  - New: the three levels (part, block, section) are visually distinct.

## Impact

- `src/agents/shared/agentTypeDescription.ts` — each input block says which list (if any) belongs to it; served by `GET /api/admin/agent-types/:agentType`.
- `web/src/api.ts` — the type of an input block.
- `web/src/components/admin/AdminAgentType.tsx` — one block card for tools, system blocks and input blocks; one section row for template parts and lists; the two bottom areas go away.
- `web/src/i18n.tsx`, the stylesheet of the screen — part colors, block card, section row.
- `tests/agentTypeDescription.test.ts` — the new field.
- No database change, no change to the request the planner sends.
