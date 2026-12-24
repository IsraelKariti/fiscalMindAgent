## Why

The planner is moving to a smaller model (Claude Haiku 5.5). In the model testing tab, Haiku fails three checks more often than Sonnet, and all three are about the meaning of the message the client receives: the message states a fact that is not in the input (`grounded`), asks for a document that is not open any more (`asks_open_only`), or does not report a new file result (`reports_file_results`). Code cannot check the meaning of a text, so today nothing stops such a message before it is sent.

## What Changes

- A new LLM stage, `message_judge`: a second model reads a message the planner wrote, before the message is scheduled, and answers a fixed list of yes/no questions about it. Each question is one **judgment**. The first version has three judgments, with the same keys and the same questions as the model testing tab: `grounded`, `asks_open_only`, `reports_file_results`.
- The judge runs only on a turn that writes a message: the ending calls `send_whatsapp_text` and `send_whatsapp_template`, on both agent types. It runs after all the code checks of that call passed. It is one call per message, and its answer holds all the judgments.
- When a judgment fails, the message call is refused, exactly as a code check refuses a call: nothing is sent, the planner reads the reason as the result of its call, and it writes the message again in the next turn.
- The answer of the judge has its own code gate, `validate_message_judge`. A failed judgment counts only when it carries a reason and a quote that is found, word for word, in the message or in the input. A judgment without such a quote is "not decided" and refuses nothing.
- The judge can never stop the conversation by its own fault. When the judge call fails, or its answer does not pass its gate, the message is sent as today and the trace shows a warning. The judge refuses at most two messages in one run; the third message of the run is judged and recorded, and then sent.
- Each agent type has a judge mode, chosen by the admin: **off**, **record only** (the judge runs and its result is saved, but it refuses nothing) or **blocking**. After the deploy both agent types are on "record only".
- The agent type screen gets a new tab, "בדיקות שופט על הודעות", after the code checks tab, on both agent types. It shows the mode picker and one card per judgment: its name, its id, the question the judge is asked, and what happens when it fails. Address: `#/agents/<agentType>/judge`, and `#/agents/<agentType>/judge/<judgmentId>` for one card.
- The model of the judge is chosen like the model of every other stage: per agent type, on the models tab, with an optional backup model.
- In the conversation trace, the judge call and its `validate_message_judge` step sit inside the block of their planner run, under the line of their turn, next to the `validate_message` row and the tool steps. The `validate_message` row of that turn lists one more check, `message_judge`.
- The stages tab shows the new stage, and the code checks tab shows the checks of `validate_message_judge`, as they show every other stage.
- Not in this change: a judge of the tool calls that change the document list (`actions_supported`); a judge of the reply the model writes in `ask_next_questionnaire_question`; a judge of the messages that code writes (the questionnaire questions, the weekly reminder, the closing texts); any change to the model testing tab; numbers on how often each judgment fails.

## Capabilities

### New Capabilities
- `message-judge`: when the judge runs, what it reads, the list of judgments, the gate of its answer, what a failed judgment does, the three modes, and what happens when the judge itself fails.

### Modified Capabilities
- `admin-agent-type-page`: the screen has a ninth tab, the judge tab, with the mode picker and one card per judgment.
- `code-gates`: the new gate `validate_message_judge` and its checks; the `validate_message` row of a turn lists the check `message_judge`.
- `conversation-step-blocks`: the judge call and its gate step belong to the planner run that asked for them.
- `llm-model-settings`: the message judge is one more stage with its own primary and backup model per agent type.

## Impact

- **Database**: one migration (114) for the judge mode of each agent type. No old row is rewritten.
- **Server**: a new stage module and its rules module in `src/agents/shared/`, one check file per check of the new gate, entries in `src/agents/shared/codeCheckEntries/`, the list of judgments in one file, `src/agents/declarationOfCapital/plan.ts` (the call to the judge before a message is scheduled), `src/llm/modelCatalog.ts` and `src/llm/llmStages.ts` (the new stage), `src/audit/audit.ts` (the new step), one new admin route for the judge tab and its mode.
- **Web**: a new tab component on the agent type screen, the route paths, the labels in `web/src/i18n.tsx`. The trace needs no new component: the judge rows are ordinary call and step rows.
- **Cost**: one more model call for every message the planner writes, and one more for every message the judge refuses. The call reads the same input as the planner, so on Haiku it costs about as much as one planner turn that reads the input without the cache. The call records its planner run, so the cost per draft includes it.
- **Speed**: a message is scheduled a few seconds later, because the judge answers first.
- **Tests and evals**: unit tests for the rules module and the checks; an eval adapter and about ten cases for the new stage. A paid eval run needs the owner's yes.
- **Docs**: `docs/agents.md`, `docs/pipeline.md` (the new junction before a message is scheduled), `CLAUDE.md` (a "judge links" section for the new address).
