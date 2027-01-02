## Why

The capital declaration agent needs a questionnaire the client fills before the conversation: its first message thanks the client for it, and the board row links to it. An office that has no such form, or a client who did not fill it, cannot use the agent as it is meant to work. The owner wants a third agent type that does the same work with no form at all: the agent asks the client about his assets in the chat and asks for the documents by the answers.

The annual report agent already asks its questions in the chat, but in two closed stages: every question first, then an approved summary, and only then the documents. The owner wants the new agent to talk naturally: after each answer the agent itself decides whether to ask the next question or to ask for a document now.

## What Changes

- A third agent type, "capital declaration formless": id `capital_declaration_formless`, Hebrew default name "הצהרת הון ללא שאלון". An admin enables it per accountant, beside the two existing types. No existing agent or client changes.
- It is a third collector profile on the engine of the capital declaration, not a new engine. It uses the capital declaration's document catalog (17 types), its 15 planner tools, its file checks, its website downloads and its lifecycle (due date, reminders written by the planner, decline, handoff notice, completion).
- No form anywhere: the board mapping offers no form link column, the kickoff reads no form item, nothing is decided before the conversation, the planner's input holds no submitted questionnaire, the questionnaire mapping stage does not run, and the client screen has no questionnaire tab.
- A new way to settle the list, "conversation": every document type starts open, and the planner asks about the subjects one at a time in its own words. After each answer it records the decision with the client's quote (the existing rule) and then chooses freely: ask for the documents of that subject now, go on to the next subject, or both in one short message. There is no question stage, no document stage, no summary and no approval.
- Its own planner instructions: the capital declaration's sections, where the sections that speak of the questionnaire are replaced by the type's own texts, and one new section holds the rules of the interview. The sections that do not differ are the same files the capital declaration uses, so a fix of a document rule reaches both types.
- Its own first message: a new approved WhatsApp template (purpose `intro`) that does not mention a questionnaire, with the same two buttons (start here / hand directly to the office). The later-contact template and the handoff template are the capital declaration's: their texts name only the capital declaration.
- The admin screens treat it as a full agent type: activation, the agent type screen (prompt, tools, documents, stages, code checks, judge, models), model settings that start as a copy of the capital declaration's, and the message judge in "record only".

Not in this change: fixed question texts with buttons or forms, an answers tab or an answers PDF, a change of the capital declaration or the annual report agent, and a move of existing clients to the new type.

## Capabilities

### New Capabilities

- `capital-declaration-formless`: the third agent type — how it is registered and enabled, how its clients are enrolled and started with no form, how the agent settles the document list by asking in the conversation and mixes questions with document requests, which parts of the capital declaration agent it shares, and what the admin and the accountant see for it.

### Modified Capabilities

- `whatsapp-templates`: the requirement "A template belongs to one agent type" changes. The new type is offered, and code sends for it, the capital declaration's `reopen` and `handoff` templates, and never the capital declaration's `intro` template. A new requirement adds the new type's own `intro` template.

## Impact

- **Backend, new**: `src/agents/capitalDeclarationFormless/` (type id, profile, definition, `prompt/` with the type's own section files and its section list).
- **Backend, changed**: `src/agents/registry.ts`, `collectorTypes.ts`, `shared/collectorProfile.ts`, `shared/collectorProfileTypes.ts` (the third intake value, the template sharing, the work a type collects for), `declarationOfCapital/kickoff.ts`, `prompt.ts`, `testClient.ts`, `documentFetch/deliver.ts`, `handoffNoticeSend.ts`, `plan.ts` (template lookup), `shared/codeCheckTypes.ts` and the `CAPITAL_ONLY` lists of `shared/codeCheckEntries/`, `shared/agentTypeChecks.ts`, `shared/agentTypeDescription.ts`, `src/llm/llmStages.ts` (a third planner variant), `src/db/queries/agentInstances.ts` (default name and window), `src/db/queries/waTemplates.ts`, `src/api/workspace.ts`.
- **Database**: one migration for the settings rows of the new type (models, backup models, cache lifetime, judge mode, copied from the capital declaration's current values); one migration that seeds the new intro template after the owner created it in Twilio and Meta approved it. No table or column changes.
- **Web**: `web/src/agents/capitalDeclarationFormless.tsx`, `web/src/agents/registry.ts`, the name and description in `web/src/i18n.tsx` (the file holds one locale, Hebrew; the description line says that the agent asks in the chat with no questionnaire).
- **Tests and AI tests**: `tests/collectorProfile.test.ts`, `tests/promptSections.test.ts`, the tests that list the agent types, a new test file for the type; planner cases of the new type in `evals/cases/planner.json` (a paid run needs the owner's yes). `tests/capitalPins.test.ts` must pass unchanged: the capital declaration's prompt and tool list do not move.
- **Docs**: `docs/agents.md` (profiles table, checklist), `docs/pipeline.md`, the link sections of `CLAUDE.md` (section, tool, document type, stage links of the new type).
- **Owner steps**: create the intro template in the Twilio Content Template Builder and wait for Meta's approval; enable the type for an accountant; map a board without a form link; a live check with an admin test client.
