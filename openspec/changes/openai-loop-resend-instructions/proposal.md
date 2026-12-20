## Why

On an OpenAI model the planner works in a loop of requests. The first request carries the system instructions (the agent's rules). Every later request says "continue from the previous response" and carries no instructions. OpenAI keeps the conversation between the two requests, but it does not keep the instructions, so from the second request on the model works without its rules. The model usually writes the client's WhatsApp message in such a later request.

Measured on a real annual report run on `gpt-6-astra` (2026-12-20):

- Request 1: 39,092 input tokens. 23,854 of them (tools and instructions) at the cached price.
- Request 2: 18,566 input tokens. That is the tools (2,872), the client data (15,235) and the first answer with its result (459). The 21,000 tokens of instructions are not in the count.
- The message written in request 2 used "•" bullets. The wording rules allow only numbers or dashes.

There is a second effect. OpenAI gives the cached price only while the start of a request equals the start of a recent request. Request 2 starts with the tools and then the client data, request 1 starts with the tools and then the instructions. So in request 2 the client data (15,000 tokens) is paid at the full price a second time: $0.16 of a $0.37 run.

## What Changes

- Every request of the planner's tool loop on an OpenAI model carries the same system instructions as the first request of the run, character for character.
- Nothing changes for Anthropic and Gemini models: they already send the instructions on every request.
- Nothing changes in the text of the instructions, the tools or the input.
- The change applies to both agent types (declaration of capital and annual report), because they share the loop.
- The copy of each request that the call record stores shows the instructions on every turn, because it is the body that was sent.
- The two code comments and the paragraph of `docs/agents.md` that say the server keeps the prompt are corrected.
- One paid live run measures the result: that request 2 now counts the instructions, and how many of its tokens get the cached price. The owner is asked before the run.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-answer-tools`: a new requirement that every turn of the tool loop gives the model the system instructions, on every provider.

## Impact

- Code: `src/llm/openai.ts` (`openAiBodyOf`, the branch of a later turn), the comment of `openAiContinuationInput` in `src/llm/toolTransport.ts`.
- Tests: `tests/sentBodies.test.ts`, `tests/sentPayload.test.ts`.
- Docs: `docs/agents.md` (the paragraph about provider caches).
- Behaviour: on OpenAI models the agent has its rules in every step, so the messages it writes in step 2 and later may change. The planner eval scores on an OpenAI model may change too. No paid eval run is part of this change.
- Cost: each later request grows by about 21,000 tokens. The expected result is a cheaper run (about $0.25 instead of $0.37), because the whole start of request 2 then equals request 1. This is not certain; `design.md` lists the three possible results and what each costs.
- Storage: the stored copy of each later request grows by the size of the instructions (about 56 KB for the annual report).
- No database migration, no new dependency, no new setting.
