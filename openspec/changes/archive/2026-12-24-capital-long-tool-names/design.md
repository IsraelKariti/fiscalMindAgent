## Context

A planner tool has a `name` and may have a `sharedName` (`DecisionTool` in `decisionTools.ts`). The engine decides by the shared name (`sharedNameOf`); the model and the trace see `name`. `parseTurnCalls` maps a called name back and keeps it as `calledAs`; `calledName(call)` is the name a step is stored under; `offeredName(shared, tools)` gives the name a type offers a shared tool under. The annual report agent uses all of this through its own tool list (`ANNUAL_REPORT_TOOLS`, names in `annualReport/tools/names.ts`). The declaration of capital profile offers `DECISION_TOOLS`, whose names are the shared names.

The short names are written in many texts the model reads: ten section files of the agent type's prompt (43 mentions), one line of the shared `scheduling_contract.md`, the tool descriptions (they point at each other: "then add_instance"), and refusal and result texts in nine check files and in `decisionSchema.ts`, `decisionJudge.ts`, `plan.ts` and `toolStepDetails.ts`.

## Goals / Non-Goals

**Goals:**
- One name per meaning in both agent types, long enough to read in the trace without a glossary.
- No text the model reads names a tool it is not offered.

**Non-Goals:**
- No change to a tool's behaviour, parameters or checks, and no change to the annual report agent.
- No rename of stored rows. Old steps keep their names.
- No rename of the shared names: code, code checks, specs and docs keep them as the names of the mechanisms.

## Decisions

### 1. A name list and a tool list of the agent type
`src/agents/declarationOfCapital/toolNames.ts` holds the list (long name → shared name), like `annualReport/tools/names.ts`. `CAPITAL_TOOLS` is built from `DECISION_TOOLS`: each tool with `name` = the long name and `sharedName` = its shared name, in the same order. The profile offers `CAPITAL_TOOLS`. `DECISION_TOOLS` stays the list of the shared tools and the default of the engine. Alternative considered: rename `DECISION_TOOLS` in place. Rejected: the shared names are keys in the code checks, the specs and the stored rows.

### 2. The same names as the annual report agent
Twelve of the fifteen tools exist in both agent types and take the annual report agent's name. The trace labels, icons and details of those names are already built. A name is then no longer the mark of one agent type; the tools tab and the tool links take the agent type from the address, as they do today.

### 3. Texts in code name a tool through `offeredName`
A refusal or result text that names another tool takes the name from `offeredName(shared, ctx.tools)`, not from a string in the code. The annual report agent then also gets the right name where a text of the shared engine reaches it. Texts in the prompt section files of the agent type are rewritten by hand, since those files belong to one agent type. The tool descriptions in `decisionTools.ts` are built with the offered names too.

A test reads the whole planner request of a declaration of capital client and fails when any shared name that is not also an offered name appears in the system instructions or in a tool description. A second test does the same for the refusal texts it can produce with fixed inputs.

### 4. `calledAs` no longer means "annual report"
Eight places test `call.calledAs` to pick the wording or the parameter names of the annual report agent (for example `decisionJudge.ts`, the fetch call: `action` / `provider` / `document_keys`; `endingWaitHasReason`). After this change a declaration of capital call has `calledAs` too. Each of these tests is replaced by the fact it really depends on (the step runner of the profile, or the shape of the tool), before the names are switched on.

As built: no text needed a fact of the agent type. The two wordings of each text were merged into one that fits both agent types: the annual report's wording stays word for word, and the declaration of capital now reads the same words ("a website download step", "why no message is needed", "you may end without a message in a later run"). The refusals of the download tool name its parameters as the tool has them (`action`, `provider`, `document_keys`) for both agent types; the `website_downloads` section file names them the same way. The refusal of a run with no ending names no tool.

### 5. The trace and the tools tab
New steps are stored under the long names through `calledName`. `detail.tool` holds the same called name: it did before this change too (the annual report agent's steps), so the plan's "shared name in `detail.tool`" was wrong and nothing was changed there. `stepGlyph.ts` and `stepSummary.ts` learn the three new names. The tools tab shows the shared name beside the offered name and resolves an address by either name.

### 6. The model testing tab and stored calls
Calls stored before the change keep their short names in the stored request and answer. A rerun sends the stored request as it is, so it is not affected. The code checks of answers (`answerChecks.ts`) read the ending tools by name; they accept both names.

The AI tests (`evals/stages.ts`) answer and judge a call by its shared tool. An output stored before this change names its calls by the short names: the judge reads it as the same calls under the names the agent type offers today, so `npm run evals:rejudge` gives the same result for every stored answer. No case file needed a change: a case names a tool only in `tool_results` and in the `ending` it expects, both by the shared name.

## Risks / Trade-offs

- [The model behaves differently with new names and rewritten instructions] → The paid planner AI tests run after the change, with the owner's yes, and are compared with the last run.
- [A short name is missed in a text and the model calls a tool that is not offered] → The request test of decision 3, and the refusal of such a call names the offered tools.
- [Longer names add tokens to every request] → About fifteen names and their mentions; small next to the system instructions.
- [The trace of one client shows short names on old runs and long names on new ones] → Accepted; both are readable and the tooltip and details are the same.

## Migration Plan

Deploy as usual. The first planner call of each client after the deploy writes the prompt cache again. Rollback is a revert of the commit; steps stored under long names stay readable because the web lists keep both names.
