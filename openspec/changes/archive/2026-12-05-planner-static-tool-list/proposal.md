## Why

A provider's prompt cache reads the request in the order tools → instructions → input, so one changed tool makes the whole request miss. Today the planner's tool list depends on the client's state: `document_fetch` is sent only while a website download is offered, and the six checklist tools only when the client has a questionnaire. On 2026-12-05 in production, two planner calls for the same client ran 3.5 minutes apart; a website download became available between them, `document_fetch` joined the list (14 → 15 tools), and the second call read 0 tokens from the cache and wrote 63,385 (about $0.63 instead of about $0.06).

## What Changes

- The planner sends the same 15 tools, in the same order, with the same descriptions and parameters, in every request — for every client, in every state.
- A tool that does not apply to the client right now is still sent. A call to it is refused in the `tool_calls` check and answered with a result that says why:
  - `document_fetch` when no website download is offered to the client;
  - a checklist tool (`set_required`, `add_instance`, `state_cost`, `state_vehicle`, `retire_document`, `set_company`) when the client has no questionnaire.
- The fixed order is the order a client with a website download gets today (the five terminal tools, `ask_team`, `mark_collected`, `tie_file`, the six checklist tools, `document_fetch`), so the cache those clients already have stays valid.
- The rule "only the tools this call can use are offered" is removed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-answer-tools`: the requirement "Only the tools this call can use are offered" becomes "Every planner request offers the full tool set": nothing is dropped per client; a call to a tool that does not apply is refused with a reason.
- `planner-prompt-caching`: new requirement that the tool definitions are byte-identical in every planner request; the OpenAI cache-hit requirement no longer depends on "the same tool set".

## Impact

- `src/agents/declarationOfCapital/decisionTools.ts`: `toolsForContext`, `decisionToolsKey`, `toolJsonSchemas`, `parseTurnCalls`.
- `src/agents/declarationOfCapital/decide.ts`: the per-context tools cache.
- `src/agents/declarationOfCapital/plan.ts` (`executeTurn`), `decisionJudge.ts` (`judgeRun`), `src/gemini/llmStages.ts`, `evals/stages.ts`: callers of the tool list.
- `tests/decisionTools.test.ts`, `tests/intakeDecision.test.ts`: the tests that assert a reduced list.
- `docs/agents.md`, `docs/pipeline.md`: the text that says `document_fetch` is offered only when a provider is offered.
- No database change, no API change, no UI change. The LLM call modal's request pane lists 15 tools on every planner call.
- Cost: a client with no website download sends one more tool definition (about 150 tokens, cached). The first planner call after the deploy misses the cache once, like after any deploy.
