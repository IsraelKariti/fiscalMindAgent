## Why

Two things in the planner input make it harder to read, for the model and for the admin.

1. INTAKE STATUS is a two-line summary that the code computes from two lists: the intake questions and the required documents. Today it stands before REQUIRED DOCUMENTS, so the agent reads the conclusion about the document list ("all settled, call `goal_complete`" or "not settled yet") before it reads the list. The instructions of both agent types already say "after the list, the INTAKE STATUS section is shown" (`online_questionnaire.md`, `intake_questions.md`), and that sentence is not true today.
2. The block TEAM QUESTIONS holds the questions the agent asked the office team. The name can also be read as "questions that come from the team", which is the opposite direction.

## What Changes

- The stable sections of the planner input get a new order, for both agent types:
  1. CLIENT IDENTITY
  2. INTAKE QUESTIONS AND ANSWERS (annual report only)
  3. REQUIRED DOCUMENTS
  4. INTAKE STATUS
  5. WEBSITE DOWNLOADS
  6. QUESTIONS TO THE TEAM (today TEAM QUESTIONS)
- Today the order is: CLIENT IDENTITY, INTAKE QUESTIONS AND ANSWERS, INTAKE STATUS, TEAM QUESTIONS, REQUIRED DOCUMENTS, WEBSITE DOWNLOADS.
- So two blocks move. INTAKE STATUS moves to directly after REQUIRED DOCUMENTS. The team questions block moves to the end of the stable sections, so the four connected blocks (questions, documents, status, downloads) stand together and nothing stands between them.
- The block TEAM QUESTIONS is renamed to `QUESTIONS TO THE TEAM`. Every text the model reads uses the new name: the `ask_team` part of the instructions of both agent types, the rental paragraph of the annual report agent, the input-safety block (it lists the platform blocks by name), and the description of the `ask_team` tool.
- The content of every block stays the same, character for character. Only the place of two blocks and the name of one block change.
- The cache mark of the stable sections stays on the last stable section that is present. For a client with a question to the team, that is now QUESTIONS TO THE TEAM (today it is WEBSITE DOWNLOADS). For a client with no question to the team and no website download, it is now INTAKE STATUS (today it is REQUIRED DOCUMENTS).
- The admin's agent type screen shows the new order and the new name with no separate edit, because it reads the same layout list. Its third cache mark now stands after QUESTIONS TO THE TEAM (today after WEBSITE DOWNLOADS).
- The admin's call modal shows the questions of the block as cards under the new name, and keeps doing so for calls that were stored under the old name.

Not in this change: the tool name `ask_team`, the capability name `team-questions`, the database table, the questions tab of the client page, and the stored LLM calls in `evals/data/`, which keep the old name as history.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner-prompt-caching`: the requirement "The planner's input is ordered by how often each part changes" lists the stable sections in the old order. It changes to the new order and says why INTAKE STATUS stands after the two lists.
- `intake-questions`: the requirement "The planner sees every question and its state" says the questions section sits directly after the client identity section and directly before the intake status section. It changes to: directly after the client identity section and directly before the document list, with the intake status after the document list.
- `team-questions`: the requirement "The planner relays the answer and respects an open question" names the section TEAM QUESTIONS. It changes to QUESTIONS TO THE TEAM and states the place of the section: the last stable section.
- `conversation-trace`: the requirements "The call detail modal shows the query section by section" and "An open query section shows its items as cards" name the section TEAM QUESTIONS. They change to the new name, and the cards rule also covers a call stored under the old name.
- `admin-agent-type-page`: the requirement "Input blocks with a static format are fixed texts with variables" says each of these blocks stays in the same place of the input. It changes to: the place of a block is the planner's order. The requirement "The screen marks where the cache marks sit" names WEBSITE DOWNLOADS as the block the third mark follows. It changes to QUESTIONS TO THE TEAM, the last stable block.

## Impact

- `src/agents/declarationOfCapital/prompt.ts`: the value of `PLATFORM_SECTIONS.teamQuestions`, two entries of `PLANNER_INPUT_LAYOUT` move, and the `presentWhen` notes of the moved entries say why they stand there.
- `src/agents/declarationOfCapital/decisionTools.ts`: the description of `ask_team`.
- `src/agents/declarationOfCapital/prompt/action_2b_ask_team.md`, `src/agents/annualReport/prompt/action_2b_ask_team.md`, `src/agents/annualReport/prompt/action_1_clarify.md`: the name of the block.
- `web/src/components/querySections.ts`: one more row in the card rules, for the new name. The row of the old name stays.
- Tests: `tests/plannerInputLayout.test.ts`, `tests/plannerMessageCaching.test.ts`, `tests/agentTypeDescription.test.ts`, `tests/teamQuestionsSection.test.ts`, `tests/querySectionItems.test.ts`, and the pinned requests in `tests/fixtures/plannerInput/`, `tests/fixtures/capitalPins/` and `tests/fixtures/systemPrompt/`.
- Docs: `docs/agents.md`, `docs/pipeline.md`, `evals/README.md` and the notes of two planner eval cases.
- No database change and no API change.
- Cost: the tools and the system instructions of both agent types change by a few words, so every cached start of a planner request stops matching once, on the first run of each client after the deploy.
- Model behavior: both planners read two blocks at a new place and one block under a new name. The planner evals (74 cases, 12 of them annual report, about $15 per run) are the check for this. They are not run in this change, by the owner's decision.
