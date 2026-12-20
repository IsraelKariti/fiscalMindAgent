## 1. The request of a later turn

- [x] 1.1 In `openAiBodyOf` (`src/llm/openai.ts`), set `instructions` on the body of a later turn (the branch with `previous_response_id`) from `request.config.systemInstruction`, when it is a non-empty string; keep every other key of that body; verify with the tests of 1.3
- [x] 1.2 Correct the two comments that say the server keeps the prompt: the later-turn branch of `openAiBodyOf` and the doc comment of `openAiContinuationInput` (`src/llm/toolTransport.ts`); they must say that the server keeps the input and the model's answers, and that the instructions are sent on every turn; verify by reading both comments
- [x] 1.3 In `tests/sentBodies.test.ts`, extend "tool stage, first turn and a later turn": the later body's `instructions` equals the first body's `instructions`, it still names `previous_response_id`, and its `input` holds only the new results; add a case for the corrective note turn and a case for a request with no system instructions (no `instructions` key on the later body); verify `npm test` passes
- [x] 1.4 In `tests/sentPayload.test.ts`, add a case: `payloadSummaryOf('openai', …)` of a later body that carries `instructions` still returns no blocks and no marks; verify `npm test` passes

## 2. Docs

- [x] 2.1 In `docs/agents.md`, in the paragraph that ends "OpenAI and Gemini cache by prefix on their own and need no mark", add that on OpenAI every turn of the loop sends the instructions again, and why (the provider does not keep them with `previous_response_id`; without them the start of turn 2 differs from turn 1); verify the paragraph names `openAiBodyOf`

## 3. Live run (paid, owner's yes needed)

- [x] 3.1 Ask the owner for a yes before any paid call. Then, with the dev stack the owner runs and the admin test client of an annual report instance, send one message that makes the planner take two turns on `gpt-6-astra` (for example an answer to a questionnaire question in free words); read the call with `npm run call`; verify that turn 2 did not fail and that its sent body shows `instructions` — done on 2026-12-20 with the owner's yes as a replay of a stored run through the real adapter instead of the dev stack (the owner approved the replay); see "Live run result" in `design.md`
- [x] 3.2 Write the numbers of that call into the "Live run result" section of `design.md`: input tokens and cached tokens of turn 1 and turn 2, the cost of the run, and which result of decision 3 it is (A, B or C), next to today's baseline (turn 2: 18,566 input, 2,872 cached, run $0.37); on result C stop and ask the owner before anything is deployed
- [x] 3.3 Read the message the agent wrote in turn 2 and note in the same section whether it follows the wording rules (2 to 4 sentences, numbers or dashes for a list, no "•"); this is an observation, not a pass condition

## 4. Whole check

- [x] 4.1 Run `npm run typecheck` and `npm test`; verify both pass
