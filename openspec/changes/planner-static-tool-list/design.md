## Context

See proposal.md for the production miss that started this.

Current state, read from the code:

- `decisionTools.ts` · `toolsForContext(ctx)` returns `ALWAYS_TOOLS` + `INTAKE_TOOLS` (only when `ctx.intake`) + `DOCUMENT_FETCH_TOOL` (only when `ctx.documentFetch` is non-empty). It is the one place that decides the list.
- It has two kinds of callers. The request side: `decide.ts` · `decisionToolsForContext` (a cache keyed by `decisionToolsKey`) and `llmStages.ts`. The checking side: `plan.ts` · `executeTurn` and `decisionJudge.ts` · `judgeRun`, which pass the list to `parseTurnCalls`.
- `parseTurnCalls` is the `tool_calls` check. A call to a tool outside the list becomes a fault with the reason `tool "x" is not offered in this request — the tools are: …`, and the model answers again.
- The system instructions already say that the document-fetch rules apply only when a WEBSITE DOWNLOADS section appears in the input (openspec `planner-prompt-caching`). The system instructions are already identical for a client with and without a website download.
- Only one agent type is registered (`declaration_of_capital`) and its clients have a questionnaire, so the "no questionnaire" branch is not reached in production today. The variation that costs money is `document_fetch`.

## Goals / Non-Goals

**Goals:**

- The tools part of a planner request never changes between calls of one deployed version.
- A call to a tool that does not apply is refused at the same place as today (the `tool_calls` check), with a clearer reason.

**Non-Goals:**

- No change to the system instructions or to the input sections.
- No change to what an accepted call does.
- Other causes of a full miss (a deploy that changes the prompt, more than the cache lifetime between calls) stay as they are.

## Decisions

**1. One fixed list; the per-client question moves to the check.**
`decisionTools.ts` exports one constant list, `DECISION_TOOLS`, in today's order for a client with a fetch offer: the five terminal tools, `ask_team`, `mark_collected`, `tie_file`, the six checklist tools, `document_fetch`. The request side sends it as is. `toolsForContext` and `decisionToolsKey` are removed; `toolJsonSchemas()` takes no context and is computed once.
Why this order: clients with a fetch offer already send exactly this list, so their cached prefix survives the deploy.
Alternative considered: keep `toolsForContext` and add a cache breakpoint after the system prompt only. Rejected: on Anthropic the tools come before the system prompt, so a tool change still makes everything after it miss.

**2. A new single-purpose function says whether a tool applies now.**
`toolUnavailableReason(name, ctx): string | null` in `decisionTools.ts`:

- `document_fetch` and `(ctx.documentFetch ?? []).length === 0` → `tool "document_fetch" does not apply now: no website download is offered to this client (the input has no WEBSITE DOWNLOADS section)`.
- a checklist tool and no `ctx.intake` → `tool "<name>" does not apply: the checklist tools need the client's questionnaire, and this client has none`.
- otherwise `null`.

`parseTurnCalls(calls, ctx)` takes the context instead of a tool list. For each call: unknown name → the existing "no such tool" fault (it now lists the 15 names); known name with a reason from `toolUnavailableReason` → a fault with that reason and `tool: <name>`, so the trace records the step under the tool's name; otherwise the schema check as today.
Why here and not in the validators: the `tool_calls` check is where such a call is refused today, so the trace, the retry and the `validate_message` row behave the same. The validators in `decisionSchema.ts` (`validateDocumentFetch`, the `not applicable to this agent` throws) stay as a second guard and are not changed.
Alternative considered: let the call through and rely on `validateDocumentFetch` ("provider … is not offered (offered: none)"). Rejected: the reason is less clear, and a checklist call for a client without a questionnaire would reach the unit judge.

**3. Callers.**
`plan.ts` · `executeTurn` and `decisionJudge.ts` · `judgeRun` pass `ctx` to `parseTurnCalls`; `judgeRun` loses its `tools` parameter (check `evals/stages.ts` and the tests for callers that pass it). `decide.ts` · `decisionToolsForContext` returns the one constant list; the `Map` cache is removed. `llmStages.ts` calls `toolJsonSchemas()`.

**4. `docs/pipeline.md` lists the new junction.**
`toolUnavailableReason` is a new decision point of the `tool_calls` check; add it to the planner row that names `parseTurnCalls`, per the repo rule that every junction is one named function listed there.

## Risks / Trade-offs

- [The model sees `document_fetch` when no website download exists and calls it] → The instructions already limit the fetch rules to inputs with a WEBSITE DOWNLOADS section; a wrong call is refused with the reason and the model answers again (one extra turn, no side effect). The planner evals are run before and after to see whether such calls appear.
- [A client without a questionnaire sees six checklist tools] → Not reachable in production today; refused by the same check if it happens.
- [One-time cache miss after the deploy for clients without a fetch offer] → Expected, same as any deploy that changes the request; clients with a fetch offer keep their prefix.
- [About 150 more cached tokens per call for clients without a fetch offer] → Small next to one avoided full miss (about $0.57).

## Migration Plan

Deploy as usual. Rollback is a revert of the commit; no data changes.
