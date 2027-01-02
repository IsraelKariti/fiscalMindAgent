## Why

The formless capital declaration agent has no questionnaire, but four texts its model reads still name one. The texts are shared with the capital declaration agent that has the form, so they were written for a client who filled a form. The owner decided: a text that names the questionnaire is not shared with the formless agent. The formless agent gets its own text there, and shares every other text.

The four texts, found by a search of everything the model of the formless type receives:

1. The description of the vehicle tool (`state_vehicle`): "the car's name in the item name or the questionnaire is not a quote".
2. The input-safety rule of the system instructions (`src/agents/shared/prompt/input_safety.md`, one file for all three agent types): it lists "תשובות השאלון" among the kinds of client content.
3. The CLIENT IDENTITY block of the planner input: the marital status is written "married (questionnaire)" or "not married (questionnaire)". For a formless client the status comes from the CRM card.
4. The instructions of the text security screen (`SCREEN_PROMPT`): "תוכן שהקליד משתמש חיצוני (תשובות טופס או הודעת צ'אט)".

One more place writes the word into stored data: the admin's test client of a formless agent stores the spouse with the source "questionnaire", which the planner then reads as "name from questionnaire".

## What Changes

- The formless type gets its own input-safety text, through the existing way a type gives its own text for a shared block of the system instructions (today used by the annual report for two other blocks).
- The formless type gets its own description of the vehicle tool. Its tool list is the capital declaration's list, with that one description replaced. Names, order, parameters and every other description stay the capital declaration's.
- In the CLIENT IDENTITY block of a formless client the marital status names the CRM card as its source.
- The text security screen of a formless client says "הודעת צ'אט" only. The rest of the screen's instructions stays one text for all types.
- A test client of a type with no form stores the spouse with the source "crm".
- A new test builds every text the model of the formless type receives (system instructions, tools with their parameters, planner input, the instructions of the other model stages, the refusal texts a planner check can return to it) and fails when one holds "שאלון", "questionnaire" or "תשובות טופס".
- The capital declaration with the form and the annual report receive exactly the texts they receive today.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `capital-declaration-formless`: the tool list is no longer the same descriptions word for word; the rule "no word of a questionnaire" grows from the template part of the instructions to every text the model of the type receives.

## Impact

- `src/agents/capitalDeclarationFormless/`: an own input-safety file in `prompt/`, an own tool list file, the profile.
- `src/agents/shared/collectorProfileTypes.ts`, `src/agents/shared/promptSafety.ts`, `src/agents/declarationOfCapital/prompt.ts`: the input-safety block takes the type's own text; CLIENT IDENTITY takes the source of the marital status from the profile.
- `src/agents/shared/injectionScreen.ts`, `src/agents/declarationOfCapital/screenInbound.ts`: the text screen takes what kind of typed content it reads.
- `src/agents/declarationOfCapital/testClient.ts`: the spouse source of a test client of a type with no form.
- Admin screens that show these texts per agent type (sections, tools, stages, variables): `src/agents/shared/agentTypeDescription.ts`, `src/llm/llmStages.ts`, `src/agents/shared/stageVariables.ts`.
- Tests: `tests/capitalDeclarationFormless.test.ts` (the tool list is no longer the same object; the folder holds one more file), a new guard test. The pinned files of `tests/capitalPins.test.ts` do not move.
- Docs: `docs/agents.md`, `CLAUDE.md` ("Section links", "Tool links", "Stage links").
- No migration. No change for the accountant or the client.
