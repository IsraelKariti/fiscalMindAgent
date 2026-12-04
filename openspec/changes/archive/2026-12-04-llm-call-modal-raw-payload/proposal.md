## Why

The call detail modal shows the request in readable panes (instructions, query sections, schema or tools), but not the request body the provider really received. For Anthropic the body is not the stored text: the query is cut into content blocks (one per earlier message) and carries prompt-cache marks on chosen blocks. The system stores the request only in its own format, so an admin who checks why a call read nothing from the cache cannot see where the blocks and the marks actually were.

## What Changes

- Every planner call stores the request body exactly as it was handed to the provider, one body per model turn (a tool loop sends one request per turn). The API key and the transport headers are never stored. Calls of the other stages store nothing more than today.
- The call detail modal of a planner call gets one more collapsed section, "raw request as sent", under the raw usage section. Opened, it shows the stored body as formatted JSON: the model, the instructions block, the tools or answer schema, and the messages with every content block in order, each cache mark on the block that carries it.
- Above the JSON the section shows a short summary: the provider, the number of content blocks of the query, and each cache mark with its place and its lifetime.
- Blocks that carry a cache mark are visibly marked in the JSON.
- A call with several model turns gets a turn picker inside the section (turn 1 … N, turn 1 first).
- The section has its own "copy" button for the body shown.
- The body is loaded only when the section is opened.
- A planner call recorded before this change has no stored body; its section says "the raw request was not recorded for this call" and shows nothing else.
- Nothing else in the modal changes: the query panes, the schema and tools panes, and "copy details" stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `conversation-trace`: a planner call record also keeps the request body of every turn as sent, and the call detail modal gains the "raw request as sent" section with its summary, marked blocks, turn picker, copy button and the note for old calls.

## Impact

- Database: one new nullable column on `llm_calls` (a migration with the next free number). Only planner calls fill it: each planner turn adds about 135 KB, so planner rows about double in size.
- Server: the three provider adapters report the body they sent (used for the planner stage only) (`src/gemini/anthropic.ts`, `src/gemini/openai.ts`, the Gemini path in `src/gemini/generate.ts`); the call recorder stores it (`src/db/queries/llmCalls.ts`); one new admin route `GET /api/admin/llm-calls/:id/payload`.
- Web: `web/src/components/admin/AdminLlmCalls.tsx` (the modal), `web/src/api.ts`, `web/src/i18n.tsx`.
- No change to what is sent to any provider. `npm run call` output is unchanged.
