## Context

See `proposal.md` for the problem and the measured numbers.

`openAiBodyOf` (`src/llm/openai.ts`) builds the request body in two branches:

- First turn: `model`, `input` (the client data), `instructions`, `tools`.
- Later turn (the transcript holds a response id): `model`, `previous_response_id`, `input` (the new results or the corrective note), `tools`. No `instructions`.

The later branch was written with the belief that the server keeps the whole first request. The comment says "the server keeps the prompt, the tools and the model's reasoning items". The provider keeps the input items and the model's output items. It applies `instructions` only to the request that carries them.

The request object of a later turn still holds the instructions: the loop's sender (`llmCall.ts`) spreads the first request and adds the transcript. So the text is at hand in `openAiBodyOf`, unchanged.

What we know about the provider's cache on `gpt-6-astra`:

- It reads from the cache only where the start of the request equals the start of a recent request.
- The start is ordered tools, then instructions, then input. Evidence: in request 2 today exactly the tools (2,872 tokens) are cached.
- Tools and instructions are cached only on an exact match (finding of 2026-11-11, change `planner-prompt-cache-order`).
- Whether the input after them is read from the cache when the tools and instructions match is not known. In today's runs it never had the chance: request 2 has no instructions, and a new run has a new last message.

## Goals / Non-Goals

**Goals:**

- On OpenAI, the model has the system instructions on every turn of the loop.
- Learn, with one real run, how the provider prices request 2 after the change.

**Non-Goals:**

- No change to the text of the instructions, the tools or the input.
- No change to the Anthropic and Gemini adapters.
- Choosing blocks of the instructions by state (questionnaire open or approved) is a separate change.
- Recording OpenAI's cache-write token count on the call row is not part of this change.

## Decisions

### 1. Add `instructions` to the later request and keep `previous_response_id`

The later branch of `openAiBodyOf` sets `instructions` from the request, the same way the first branch does. Everything else in the body stays.

Alternatives considered:

- **Stop using `previous_response_id` and replay the whole conversation on every turn.** The model's reasoning items would have to be sent back by us. It is a larger change of the adapter and of the stored transcript, for the same result.
- **Put the rules into the input of the first request as a developer message, so the server keeps them.** It changes the shape of the first request for every run, and the exact-match cache of tools and instructions found on 2026-11-11 depends on that shape.

### 2. The text is taken from the same request object, never rebuilt

The instructions hold a calendar with dates. A rebuilt text could differ from the first turn's text after midnight, and one changed character ends the cache match. Reading `request.config.systemInstruction` on every turn gives the same string.

### 3. The spec promises the instructions, not a price

The price depends on the provider's cache rules, which we do not control and do not fully know. The spec has one checkable token scenario: request 2 counts at least as many input tokens as request 1. The cached share is measured in the live run and written down here.

The three possible results for request 2 of the measured run (about 39,500 input tokens after the change):

| Result | What the provider reads from the cache | Cost of request 2 | Against today ($0.16) |
| --- | --- | --- | --- |
| A | Tools, instructions and the client data | about $0.04 | $0.12 cheaper |
| B | Tools and instructions only | about $0.18 | $0.02 dearer |
| C | The tools only | about $0.37 | $0.21 dearer |

Result A or B: the change ships. Result C: stop and ask the owner, because the agent then has its rules but each later turn costs much more; the alternative of decision 1 (developer message) would be weighed again.

## Risks / Trade-offs

- [The provider refuses `instructions` together with `previous_response_id`] → The live run shows it at once (HTTP 400 on turn 2). Then the change goes back to planning with the alternatives of decision 1.
- [Result C: later turns cost more] → Decision 3: stop and ask the owner before the change is deployed.
- [The agent's messages change on OpenAI models] → This is the purpose: the wording rules now reach the step that writes the message. Planner eval scores on an OpenAI model may move. A paid eval run needs the owner's yes and is not a task of this change.
- [Stored request copies grow] → About 56 KB more per later turn on the call row. A run has two turns in most cases. Accepted; the stored copy must stay the body that was sent.

## Migration Plan

No database migration. Deploy with the normal flow. Rollback is reverting the commit; the request then goes back to today's shape.

## Live run result

Run on 2026-12-20, after the code change, with the owner's yes. Result: **A**.

How it was run: a replay script sent the stored first request of today's annual report run (call `269bf03c`, `gpt-6-astra`) through the real adapter (`generateContentOpenAI`), then a second turn with the result text of the model's call. The first body was checked to be byte for byte the body the app sent in the real run. Nothing was sent to a client and nothing was written to the database. This replaced the dev stack run that task 3.1 names; the owner approved the replay.

| | Before the change (real run) | After the change (replay) |
| --- | --- | --- |
| Turn 1 input tokens | 39,092 | 39,092 |
| Turn 1 cached tokens | 23,854 (the cache was warm) | 0 (first run after hours, the cache was cold) |
| Turn 2 input tokens | 18,566 | 39,474 |
| Turn 2 cached tokens | 2,872 | 39,089 |
| Turn 2 tokens at the full price | 15,694 | 385 |
| Turn 2 input cost | $0.160 | $0.043 |

- The provider accepted `instructions` together with `previous_response_id`.
- Turn 2 now counts the instructions: 39,474 input tokens, more than turn 1 (the spec's token scenario holds).
- The provider read from the cache everything turn 1 sent: tools, instructions and the client data. Only the model's first answer and the tool result (385 tokens) were paid at the full price.
- The sent body of turn 2 holds `instructions`, the same string as turn 1, and its `input` holds only the tool result.
- Cost of a run like the measured one with a warm cache on turn 1: about $0.25 instead of $0.37 (turn 1 $0.18, turn 2 $0.04, the model's writing $0.03). The replay itself cost about $0.46, because its turn 1 was cold.

The message of turn 2 (task 3.3, an observation): 4 short lines, 227 characters, no "•" and no Markdown; one line says what was added and three lines ask the open questions. The message of the real run before the change had "•" bullets and was about twice as long. One message is not proof that the missing instructions caused the difference.

Also seen, not part of this change: the provider's usage block reports `cache_write_tokens` with a 30-minute and a 12-hour lifetime. The call row records 0 cache-write tokens for OpenAI, and nothing in the request asks for the 12-hour lifetime.
