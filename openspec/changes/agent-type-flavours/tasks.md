## 1. Groups on the server

- [x] 1.1 Add `group` to `AgentTypeDefinition` (`src/agents/types.ts`) and set it from `profile.work` in `collectorAgentDefinition`. Verify: `npm run typecheck` passes.
- [x] 1.2 Add `AGENT_TYPE_GROUPS`, `groupOfAgentType` and `agentTypesOfGroup` to `src/agents/collectorTypes.ts`. Verify: a new `tests/agentTypeGroups.test.ts` asserts the map equals `profile.work` of every collector type, and that the capital declaration group holds exactly the two capital declaration types.
- [x] 1.3 Replace `DEFAULT_INSTANCE_NAMES` (by type) with the names by group in `src/db/queries/agentInstances.ts` (`GROUP_INSTANCE_NAMES`, `defaultInstanceName`); a new agent is named by its group. Verify: the test asserts both capital declaration types get "הצהרת הון" and the annual report gets "דוח שנתי"; the name assertions of `tests/agentTypeModelsDb.test.ts` are updated and pass with `npm run test:db`.
- [x] 1.4 Migration: rename the agents of `capital_declaration_formless` that still carry the name "הצהרת הון ללא שאלון" to "הצהרת הון". Verify: `npm run db:migrate` runs twice with no error; a row with another name is unchanged.

## 2. One turned-on flavour per group

- [x] 2.1 `tryEnableInstance` (and `enableInstance`, the same call that throws on a refusal, for scripts and tests): one statement that turns the agent on only when no other type of its group is turned on for the user, inside a transaction that first takes an advisory lock on the user and the group; on refusal return the type that is on (design, decision 5). Verify: a DB test (`npm run test:db`) shows a second flavour is refused and changes no row, the same flavour can be turned off and on again, a type of another group is accepted, and two calls at once leave one turned-on flavour.
- [x] 2.2 `adminEnableAgent` (`src/api/admin.ts`): run the check before the email address step and answer `409 { code: 'group_flavour_on', onAgentType }`; add `clientCount` to the agents of `GET /api/admin/accountants/:userId/agents`. Verify: a route test shows the 409, and that no mailbox row and no instance row were written.
- [x] 2.3 Check every other caller of `enableInstance` (`grep`), so that none turns on an agent past the rule. Verify: the only callers outside the admin route are `scripts/seedSandbox.ts` and the database tests, and for them a refusal is a thrown error.

## 3. The accountant's view

- [x] 3.1 `web/src/agents/groups.ts`: the groups (name key, description key) and the group and flavour name key of every type; add the strings to `web/src/i18n.tsx` ("עם שאלון", "ללא שאלון"; the group name and description of the capital declaration are the existing strings of the first type); check the keys at compile time in `web/src/agents/registry.ts`. Verify: the web typecheck passes; the new test asserts the web group of each type equals the server's.
- [x] 3.2 `AgentsHome.tsx`: show the description of the group. Verify: the test asserts the home screen reads the stored name and `groupDescription`, and that the group description of the formless type holds no "שאלון"; a headless browser enters the account of an accountant with the formless flavour and finds no "שאלון" on the screen.
- [x] 3.3 Read every screen outside `web/src/components/admin/` that shows `nameKey` or `descriptionKey` of a type, and the emails to the office (`orchestration/reviewAlert.ts` and the other senders that name the agent), and confirm each shows the stored name only. Verify: a test fails when a file of `web/src/components/` outside `admin/` uses `flavourNameKey` or the admin name helper.

## 4. The admin's view

- [x] 4.1 Add `adminAgentTypeName(ui, t)` (group name, " · ", flavour name when there is one) and `adminAgentName(storedName, ui, t)` to `web/src/agents/groups.ts`. Verify: a unit test for the three types.
- [x] 4.2 Use it in `AddAgentModal`, `AdminAgents`, `AdminAgentType`, `AdminLlmStages`, `AdminUsage`, `AdminTwilio` and `AdminPermissions`. Verify: `grep` finds no `t[ui.nameKey]` or `t[getAgentUI(…).nameKey]` left in `web/src/components/admin/`.
- [x] 4.3 `AccountantPage`, `AgentPage`: show the stored name with the flavour name as a small label, also for a turned-off agent. `AccountantsTable`: show every turned-on agent in the row, by name and flavour, in the place of the number of agents. Verify: headless browser pictures of the three screens for an accountant with the formless flavour (see the memory note on the local UI check).
- [x] 4.4 `AddAgentModal`: offer a type only when the accountant has no turned-on agent of its group; show the 409 message of the server in Hebrew when it still comes. `AgentPage` of a turned-off agent: disable the turn-on control and say which flavour is on. Verify: browser pictures of both states.
- [x] 4.5 The note about clients that stay behind: in `AddAgentModal` and `AgentPage`, when the accountant has a turned-off agent of the same group with clients. Verify: a browser picture with a turned-off agent that holds clients.
- [x] 4.6 Sample app of the permissions: keep the fictional accountants at one flavour per group and add the flavour strings where a drawn screen shows them. Verify: `npm run check:permission-sample` and `tests/drawnPermissions.test.ts` pass.

## 5. Guards for a future flavour

- [x] 5.1 Test: a group that holds more than one type gives every one of them a flavour name, and no two share one; a type alone in its group has none. Verify: the test fails when the flavour name of the formless type is removed.
- [x] 5.2 Update `tests/capitalDeclarationFormless.test.ts` for the new default name. Verify: `npm test` passes.

## 6. Docs

- [x] 6.1 `docs/agents.md`: a short section "Groups and flavours" (the group is `work`, the two names, the one-flavour rule, switching moves no client) and one step in the checklist for a new flavour. Verify: the section names every new function and file.
- [x] 6.2 `CLAUDE.md`, "Multi-agent architecture": one invariant — the accountant sees the group name only; a flavour name is shown on admin screens only; one turned-on flavour per group. Verify: the line is there.

## 7. Release

- [ ] 7.1 Owner step: before the deploy, turn one capital declaration flavour off for every accountant that has both. Verify: the admin list of accountants shows no accountant with two flavours of one group.
- [ ] 7.2 Live check with the owner on the dev stack, step by step: the admin list shows the flavour; the dialog refuses a second flavour; the accountant's home screen and picker show "הצהרת הון" only. Verify: the owner confirms each step.
- [x] 7.3 Run `npm run typecheck` and `npm test`, then commit per the Git workflow. Verify: both pass.
