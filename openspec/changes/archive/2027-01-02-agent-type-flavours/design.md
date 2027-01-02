## Context

What the code does today (read before this plan):

- An agent of an accountant is a row of `agent_instances` with `agent_type` and `name`. The name is written once, when the agent is first turned on (`agentInstances.enableInstance`), from `DEFAULT_INSTANCE_NAMES[agentType]`. Turning a turned-off agent on again keeps the row and its name. There is no rename action.
- The accountant sees `agent_instances.name` everywhere: the home screen (`web/src/components/AgentsHome.tsx`), the agent picker (`AgentSwitcher.tsx`, `Workspace.tsx`) and the review email (`orchestration/reviewAlert.ts`). The one other text of a type he sees is the description under the name on the home screen (`t[ui.descriptionKey]`); for the formless type it says that the agent asks with no questionnaire.
- The admin screens name a type with `t[getAgentUI(type).nameKey]` in ten places (`AccountantsTable`, `AccountantPage`, `AddAgentModal`, `AdminAgents`, `AdminAgentType`, `AdminLlmStages`, `AdminUsage`, `AdminTwilio`, `AdminPermissions`, `AgentPage`), some with `instance.name ?? …` first.
- `agent_instances` is unique on `(user_id, agent_type)`. The turn-on route (`adminEnableAgent`, `POST /api/admin/accountants/:userId/agents`) checks the type, the email address and the tax year, then calls `enableInstance`. The dialog (`AddAgentModal`) offers every known type the accountant has no row for; a turned-off agent is turned on again from its admin page (`AgentPage`).
- Turning an agent off sets `enabled = false` and nothing else (`disableInstance`); the accountant's list reads only turned-on agents (`listForUser`).
- Every collector profile already says what the agent collects for: `work: 'capital_declaration' | 'annual_report'` (added by the change `capital-declaration-formless`). That is the group.
- The formless type was released on 2027-01-02. Production has no real clients; the owner's own accounts (local, sandbox) may have both capital declaration types turned on.

## Goals / Non-Goals

**Goals:**
- One name for the accountant per group, whatever the flavour.
- The admin sees the flavour on every screen that shows an agent or an agent type.
- One turned-on flavour per group per accountant, enforced on the server.
- A new flavour later is: a new agent type, its group, its flavour name. No other screen work.

**Non-Goals:**
- No merge of the flavours: ids, instructions, settings rows, templates, admin type screens and stored keys stay per agent type.
- No move of clients between flavours.
- No rename action for an agent's name.
- The agent type id stays in API answers and in admin addresses (`#/agents/<agentType>`); the accountant's own addresses hold the id of the agent, not the type. Hiding the id from the network is not needed and not done.
- No change of a conversation, a prompt, a template or a setting.

## Decisions

### 1. The group is the `work` of the profile; a leaf map gives it to the DB layer

`AgentTypeDefinition` (`src/agents/types.ts`) gains `group: string`. `collectorAgentDefinition(profile)` sets it from `profile.work`, so a collector type cannot name one group in its profile and another in its definition. The DB layer cannot import profiles (it is a leaf), so `src/agents/collectorTypes.ts` gains `AGENT_TYPE_GROUPS: Record<type id, group>` and `groupOfAgentType(type)`, `agentTypesOfGroup(group)`; a test asserts the map equals `profile.work` for every collector type.

Group ids are the two existing `work` values, `capital_declaration` and `annual_report`. They are not stored anywhere.

Alternative: a `flavour` column on `agent_instances`, with one agent type per group. Rejected: the owner decided the flavour is the agent type; every per-type thing (settings keys `…:<agentType>:…`, templates, prompt sections, the agent type screen, the stored audit keys) would have to gain a second key.

### 2. The accountant's name: the group name, written when the agent is first turned on

`DEFAULT_INSTANCE_NAMES` becomes a map by group (`GROUP_INSTANCE_NAMES`: `capital_declaration` → "הצהרת הון", `annual_report` → "דוח שנתי"), and `enableInstance` reads it through `groupOfAgentType`. Nothing else about the name changes: it stays the stored `agent_instances.name`, so every place that shows it to the accountant is already right.

A migration renames the agents that still carry the old default:
`UPDATE agent_instances SET name = 'הצהרת הון' WHERE agent_type = 'capital_declaration_formless' AND name = 'הצהרת הון ללא שאלון'`. A name that is any other text is kept.

Alternative: compute the name from the group on every read and ignore the stored name. Rejected: the stored name is what emails and audit rows join today, and a per-agent name is what a later "rename this agent" would need.

### 3. The description on the home screen is the group's

One web file with no React and no import, `web/src/agents/groups.ts`, holds the two tables: the groups (name key, description key) and the group of every type with its optional flavour name key. `AgentsHome.tsx` shows `groupDescription(ui, t)`. The group name and description of the capital declaration are the existing strings of the first type; the formless type's own description string, which speaks of the questionnaire, stays for the admin screens only.

`AgentTypeUI` is not changed: `nameKey` and `descriptionKey` stay the admin's texts of the type. The keys of `groups.ts` are checked against the strings of the screens at compile time in `web/src/agents/registry.ts`.

Changed while building: the plan put three new fields on `AgentTypeUI`. One table by type id is the same information, and a test can read it (the agent type files hold JSX, which the tests cannot import).

### 4. One helper gives the admin name of a type

`web/src/agents/groups.ts` · `adminAgentTypeName(ui, t)`: the group name, plus " · " and the flavour name when the type has one. `adminAgentName(storedName, ui, t)` is the same for an agent of an accountant: the stored name with the flavour name. The ten admin places call one of them in the place of `t[ui.nameKey]`. The page of an accountant and the admin page of an agent show the flavour as a small label beside the stored name, also for a turned-off agent. The list of accountants showed only the number of agents, with the names in a tooltip; it now shows every turned-on agent in the row, by name and flavour.

The helpers are used on admin screens only. The workspace under "view as" is the accountant's own screen and calls nothing new, so it shows the stored name with no flavour.

A test reads every file of `web/src/` outside `components/admin/` and fails when one of them uses a flavour helper or string, or reads the own `nameKey` / `descriptionKey` of a type.

### 5. One turned-on flavour per group: checked in the statement that turns the agent on

`tryEnableInstance(userId, agentType)` gets the other types of the group (`otherFlavoursOf`) and runs one statement: the existing `INSERT … ON CONFLICT (user_id, agent_type) DO UPDATE SET enabled = true`, written as `INSERT … SELECT … WHERE NOT EXISTS (a turned-on row of the same user with one of the other types)`. When the statement returns no row, a second read finds the type that is turned on, and the function returns `{ refused: 'group_flavour_on', onAgentType }`.

To close the race of two requests at once, the statement runs in a transaction that first takes `pg_advisory_xact_lock` on a key made of the user id and the group. Two turn-on requests of one accountant and one group then run one after the other.

`adminEnableAgent` asks `turnedOnFlavourOfGroup` first, before the email address and tax year checks, and answers `409 { code: 'group_flavour_on', onAgentType }`; the same answer comes from the statement itself when another request got in between. A refused request creates no mailbox and no row.

`enableInstance` keeps its old form for the callers that have no answer to give for a refusal (the sandbox seed script and the database tests): it returns the row, and throws on a refusal.

Alternative: a unique partial index. Rejected: the group is not a column, and adding the column only for the index would store a second copy of what the code says.

The rule is not applied backward: no migration turns an agent off. An accountant who has both on stays so until the admin turns one off.

### 6. The dialog and the agent page do not offer what the server refuses

`GET /api/admin/accountants/:userId/agents` returns `availableTypes` and the agents of the accountant with `enabled`. The web computes from them (`groups.ts` · `flavourThatBlocks`, `flavoursLeftBehind`):

- `AddAgentModal`: a type is addable when the accountant has no row of it and no turned-on agent of its group. The options are labelled with `adminAgentTypeName`.
- `AgentPage` of a turned-off agent: when another flavour of the group is on, the turn-on control is disabled and a line says which flavour is on.
- Both places: when the accountant has a turned-off agent of the same group that holds clients, a note says that these clients stay with that flavour and are not moved (`components/admin/FlavourNotes.tsx`).

The group of a type on the web is the table of `groups.ts`. A test asserts it equals the server's `AGENT_TYPE_GROUPS`.

### 7. The admin answers carry nothing new

The flavour name is a web string chosen by the type id, which the admin answers already carry. No accountant route gains a field, so none can leak a flavour name by mistake.

One admin-only field was added while building: `clientCount` on each agent of `GET /api/admin/accountants/:userId/agents`. That answer had no client count (only the list of all accountants had one), and the note about clients that stay behind needs it on the admin page of one agent.

## Risks / Trade-offs

- [An admin renames nothing, so two accountants' agents look the same in logs and emails that name the agent] → The admin screens and the cost and usage screens key on the agent type and show the flavour; emails to the office are meant to show the group name.
- [An accountant that has both flavours on at the deploy sees two agents named "הצהרת הון"] → Owner step before the deploy: turn one off. The admin list shows the flavour of both, so the case is easy to find.
- [A client of a turned-off flavour keeps a scheduled message or a running conversation] → Unchanged behaviour of turning an agent off; the dialog tells the admin how many clients stay behind. Moving clients is a later change if the owner needs it.
- [The formless workspace differs from the other (no questionnaire tab), so an accountant who talks to another office may notice] → Accepted: the screens differ in what they offer and never explain it.
- [A future flavour forgets its flavour name and shows as a second "הצהרת הון" to the admin] → A test fails when a group holds more than one type and one of them has no flavour name, or when two types of a group share one.

## Migration Plan

1. Owner: check that no accountant has both capital declaration types turned on; turn one off where needed.
2. Deploy. The migration renames the formless agents that carry the old default name.
3. Rollback: revert the code. The rename is harmless to keep; nothing else was stored.

## Open Questions

- None that block the work. Assumption recorded in the spec: switching a flavour moves no client.
