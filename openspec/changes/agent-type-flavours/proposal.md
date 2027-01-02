## Why

The platform now has two capital declaration agent types: one for a client who filled a form, one for a client who filled none. The accountant sees them by two names, "הצהרת הון" and "הצהרת הון ללא שאלון". A new accountant wants a capital declaration agent and knows nothing about a questionnaire, so the second name confuses him. Which of the two an office gets is the admin's decision, and more variants will come.

The owner wants two views of the same agent: the accountant sees one normal name, and only the admin sees which variant the accountant has.

## What Changes

- Agent types are put in **groups**. A group is the work the agent does for the office: "capital declaration" holds `declaration_of_capital` and `capital_declaration_formless`; "annual report" holds `annual_report_assistant`. A type of a group with more than one type is a **flavour** of that group. The flavour is the agent type in code, not a text an admin types: each flavour keeps its own id, instructions, settings and admin screens.
- **The accountant sees the group only.** A new agent gets the name of its group ("הצהרת הון" for both capital declaration flavours), and the description on the accountant's home screen is the description of the group. No screen, email or label the accountant or his staff see names a flavour or says whether the client filled a questionnaire.
- **The admin sees the flavour.** Each flavour has a short Hebrew flavour name ("עם שאלון", "ללא שאלון"). The admin screens show the group name with the flavour name: the list of accountants, the page of an accountant, the dialog that turns an agent on, the admin page of an agent, and every admin screen that lists agent types.
- **One flavour per group per accountant.** Turning on a flavour for an accountant who has another flavour of the same group turned on is refused, with a message that names the flavour that is on. The dialog does not offer such a flavour.
- **BREAKING (admin only)**: an accountant can no longer get both capital declaration types. This replaces the rule of the change `capital-declaration-formless` that allowed all three types at once.
- Existing agents of the formless type that still carry the old default name "הצהרת הון ללא שאלון" are renamed to "הצהרת הון" by a migration. A name an admin set by hand is not touched.
- Switching an accountant to another flavour is: turn the one off, turn the other on. The clients are not moved: they stay with the agent that was turned off, exactly as for any agent that is turned off today, and come back when that agent is turned on again. When the admin turns on a flavour for an accountant who has a turned-off flavour of the same group that holds clients, the dialog says how many clients stay with the other flavour and that they are not moved.

Not in this change: moving clients from one flavour to another, a control for the accountant to choose a flavour, hiding the agent type id inside API answers and addresses (no screen shows it), and any change of what a flavour does in the conversation.

## Capabilities

### New Capabilities

- `agent-type-groups`: the groups of agent types — which type belongs to which group, the name the accountant sees, the flavour name the admin sees, and the rule of one turned-on flavour per group per accountant.

### Modified Capabilities

- `capital-declaration-formless`: the requirement "The platform registers a formless capital declaration agent type" changes: its default name is the group name "הצהרת הון", and an accountant cannot have it together with `declaration_of_capital`.

## Impact

- **Backend**: `src/agents/types.ts` (the definition gains its group), `src/agents/collectorTypes.ts` (leaf map type → group, for the DB layer), `declarationOfCapital/collectorAgent.ts` (the group of a collector type is the `work` of its profile), `src/db/queries/agentInstances.ts` (default name by group; turning on refuses a second flavour in one SQL statement), `src/api/admin.ts` (the turn-on route answers 409 with a code and the flavour that is on; the admin answers carry the group and the flavour of each agent).
- **Database**: one migration that renames the formless agents that still carry the old default name. No new table or column.
- **Web**: `web/src/agents/types.ts` and the three agent type files (group name, group description, flavour name), `web/src/i18n.tsx`, the accountant's home screen (group description), and the admin screens `AccountantsTable`, `AccountantPage`, `AddAgentModal`, `AgentPage`, `AdminAgents`, `AdminAgentType`, `AdminLlmStages`, `AdminUsage`, `AdminTwilio`, `AdminPermissions` (one helper gives the admin name of a type).
- **Sample app of the permissions** (`web/src/sample/`): the fictional accountants keep at most one flavour per group; `npm run check:permission-sample` must still pass.
- **Tests**: a new test file for the groups, the DB test of turning agents on, the test of the formless type (its default name).
- **Docs**: `docs/agents.md` (groups and flavours, the checklist for a new flavour), `CLAUDE.md` (one line in "Multi-agent architecture").
- **Owner steps**: before the deploy, make sure no accountant has both capital declaration types turned on (turn one off); a short live check of the two views.
