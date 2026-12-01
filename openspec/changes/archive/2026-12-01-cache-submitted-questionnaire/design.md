## Context

See proposal.md for the motivation.

`buildPrompt` (`src/agents/declarationOfCapital/prompt.ts`) builds the planner's input from ordered text parts:

- `buildOldConversationParts` gives one part per earlier message. The first part starts with the opening fence of the earlier conversation.
- One last part (`tail`) holds the closing fence of the earlier conversation, every per-run section and the new messages. `buildFormAnswersSection` is one of those per-run sections today.
- `joinInputParts` joins the parts and returns the offsets where each part starts (`cuts`).
- `inputBlocks.cacheBoundary` is the index of the last earlier-message part, or null when there is no earlier message. `cacheMarksOf` (`src/gemini/wireRequest.ts`) turns it into the Anthropic cache mark.

The questionnaire is stored once at kickoff in `agent_fields.form_answers`. Only a re-fired kickoff can replace it. `buildFormAnswersSection` reads nothing else, so its text is the same on every run.

The instructions tell the model that the fence token is "the code in the square brackets of the first line of the input". The questionnaire section is fenced with the same token, so this rule holds when the section is first.

## Goals / Non-Goals

**Goals:**

- The questionnaire is inside the cached start of the input on every run after the agent's first delivered message.
- A client with no questionnaire gets exactly the same input bytes as today.

**Non-Goals:**

- Moving the questionnaire into the system instructions.
- Changing the text of the section or any rule about how the planner uses it.
- Caching anything on the first-contact run (see decision 3).
- Moving other slow-changing sections (client identity, collection deadline). They can change during the conversation.

## Decisions

1. **The questionnaire is one extra part in front of the earlier-conversation parts.**
   `buildPrompt` calls `buildFormAnswersSection` first. When it returns text, the parts are `[questionnaire + '\n\n', ...oldParts, tail]`; when it returns `''`, the parts are as today. The call is removed from the per-run `sections` list.
   Alternative: put the section inside `buildOldConversationParts`. Rejected, because that function is about messages only and other callers and tests use it.

2. **The cache boundary stays "the last earlier-message part".**
   Its index is `oldParts.length - 1` plus one when the questionnaire part exists. One mark at the end of the earlier conversation already covers everything before it, so no second mark is needed. The number of Anthropic marks stays at most three.

3. **No boundary when there is no earlier message, as today.**
   The first-contact run happens at kickoff, and the next run usually comes hours later, after the cache lifetime. A mark on the questionnaire alone would add a cache-write surcharge that is almost never read back.
   Alternative: mark the questionnaire block on that run. Rejected for the cost reason above.

4. **The section stays in the input (`contents`), not in the system instructions.**
   It is client-typed text. The instructions must be identical for every client (spec `planner-prompt-caching`) and must hold only platform rules (spec `injection-defense`).

5. **The instructions say where the section is.**
   `prompt.md` today says the questionnaire comes after the document list and that the earlier conversation opens the input. The sentence changes to: the questionnaire, when submitted, is the first section of the input; the earlier conversation comes after it. Rules about how to use the questionnaire are not touched.

## Risks / Trade-offs

- [The model reads the questionnaire far from the document list and from the new messages, and may use it less for targeted follow-up questions] → Run the planner eval cases that carry `form_answers` before and after; no case may newly fail.
- [The first run of every existing client with a questionnaire after the deploy misses its cached earlier conversation once] → Accepted; one cache write per client.
- [A re-fired kickoff replaces the questionnaire and breaks the cache for that client once] → Accepted; the spec allows it.
- [The saving is small: one questionnaire is roughly a few hundred to two thousand tokens per run] → Accepted; the change is small too.
