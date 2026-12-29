## 1. The `Gate` component (no visible change)

- [x] 1.1 Add `Gate` (props `permission`, `anyOf`, `kind`) next to `useViewer` in `web/src/agents/`, rendering its children only when the viewer holds the permission; verify with a unit test of its pure decision function (held, not held, `anyOf`, no permissions set = shown)
- [x] 1.2 Move the `can(...) && <element>` uses of the admin screens (`web/src/components/admin/*`, `AdminDashboard.tsx`) to `Gate`, and mark the tab row of `ADMIN_TABS` as places; verify `npm run typecheck` passes and the admin dashboard looks the same for a full admin and for a limited admin with two permissions
- [x] 1.3 Move the uses of the workspace screens (`Workspace.tsx`, `Sidebar.tsx`, `ClientView.tsx`, `ClientHeader.tsx`, `Timeline.tsx`, `DocumentsCard.tsx`, `Settings.tsx` and the settings panels, `TeamQuestionsTab.tsx`, `CostCard.tsx`, `WhatsAppCard.tsx`, the rest) to `Gate`, with the client tabs and the settings tabs as places; verify `npm run typecheck` passes and a workspace under "view as" looks the same for a limited admin as before
- [x] 1.4 Verify nothing else moved: `npm test` passes, including `tests/viewAsPermissions.test.ts`, `tests/adminRoutesGuarded.test.ts` and `tests/permissionSwitches.test.ts`

## 2. Sample mode of the web app

- [x] 2.1 Add the sample transport seam to `web/src/api.ts`: a `GET` answered from a table of path patterns, every other method refused without sending, no `EventSource` and no file link in sample mode; verify with a unit test that a known `GET` returns its fixture, an unknown `GET` rejects with 404, and a `POST` rejects without calling `fetch`
- [x] 2.2 Add the sample entry: `main.tsx` detects `/permission-sample`, sets the sample transport, and `App` renders the admin shell or the workspace shell with a fictional "me" and a viewer that holds every permission as a limited admin; verify by opening `/permission-sample#/accountants` in the dev app with the network panel open: the screen draws and no `/api` request is sent
- [x] 2.3 In sample mode make `Gate` always render its children with `data-permission`, the held or not held class, a keyboard focus stop and a screen reader label, and catch the press of a part (not of a place) before the real handler; verify by pressing "+ הוספה" in `/permission-sample#/accountants`: no dialog opens and a `toggle` message is posted
- [x] 2.4 Add the message channel of the frame: receive `{ held, fullAdmin, editable }`, send `toggle`, `place` (from the route), `hover` and `height`, each checked for origin and source; verify with a unit test of the message checks and of the route to place mapping for every admin route and workspace route
- [x] 2.5 Add the styles of the two marks under the sample root class (solid green outline; grey with a broken outline; grey screen of a place that is not held) and verify in the browser that the normal app has none of them

## 3. The person page

- [x] 3.1 Add `web/src/sample/drawnPermissions.ts` (key and sample route) and make `AdminPerson` split the catalog with it: keys in the list go to the sample, the others to one box "permissions with no picture" that opens and closes like the boxes of today; verify with a unit test that every `data.*` key and an unknown new key land in the box
- [x] 3.2 Replace the group boxes of `AdminPerson.tsx` with the sample block: the place switch, the bar of the open place with its one button ("מתן גישה" / "ביטול גישה"), the sentence line, the note that the data is not real, and the frame that takes the height of its content; verify in the browser that the bar is above the tab row and the frame shows no scroll bar
- [x] 3.3 Wire the messages to the existing logic: `toggle` calls the existing `toggle(key)`, the bar button toggles the open place, every change posts the new set to the frame, and a refused save posts the stored set; verify by giving "see the conversation" to a person with no permission: four permissions are saved in one request and all four are marked
- [x] 3.4 Keep the locked cases: a full admin target shows every part as held and ignores presses; a viewer who may not change access sees the marks, can open places, and no press or bar button changes anything; verify each case in the browser, and that the three access level buttons and "remove admin" update the sample after their dialog
- [x] 3.5 Add the Hebrew texts to `web/src/i18n.tsx` (the bar, the two buttons, the place switch, the box title, the sentence line, the note) and verify no English text shows on the page

## 4. The admin dashboard in the sample

- [x] 4.1 Fixtures and list entries for the accountants tab, the accountant page and the agent page (`screen.accountants`, `view_as.start`, `accountants.*`, `agents.*`, `anthropic_keys.*`, `wa.*`), with one fictional accountant per status; verify each key's part is shown on its listed route
- [x] 4.2 Fixtures and list entries for the overview, costs, versions and fallbacks tabs (`screen.overview`, `screen.usage`, `screen.versions`, `screen.fallbacks`); verify each tab shows its real charts and tables with fictional numbers
- [x] 4.3 Fixtures and list entries for the agent types tab and the page of an agent type (`screen.agent_types`, `agent_types.*`); verify the models, judge and forms controls are parts
- [x] 4.4 Fixtures and list entries for the site access, Twilio and audit tabs (`screen.site_access`, `site_access.route`, `screen.twilio`, `screen.audit`, `alerts.ack`); verify each key's part is shown
- [x] 4.5 Fixtures and list entries for the message review, LLM calls, model testing and LLM stages tabs (`screen.review`, `review.*`, `screen.llm_calls`, `screen.model_testing`, `model_testing.*`, `screen.llm_stages`); verify each key's part is shown
- [x] 4.6 Fixtures and list entries for the permissions and settings tabs and the outage bar (`screen.permissions`, `screen.settings`, `settings.*`, `outage.probe`); verify the permissions tab of the sample shows fictional people with no control that changes access

## 5. The account of an accountant in the sample

- [x] 5.1 Fixtures for a fictional accountant's workspace: agents, a client list with a regular, a test and a deleted client, and the agent dashboard (`see.clients`, `see.test_clients`, `see.deleted_clients`, `see.agent_dashboard`, `ws.client.add`, `ws.client.delete`, `ws.test_client.add`); verify the place switch opens it and each key's part is shown Built: `ws.client.add` stays a row of the box, since no agent type shows an add button (design decision 8).
- [x] 5.2 Fixtures for the page of a fictional client and its tabs (`see.client_details`, `see.conversation`, `see.files`, `see.documents`, `see.client_dashboard`, `see.team_questions`, `see.answers`, `see.questionnaire_form`, `see.cost`, `ws.client.edit`, `ws.client.whatsapp`, `ws.documents.edit`, `ws.team_question.answer`); verify the bar follows the open client tab
- [x] 5.3 Fixtures for the conversation with a scheduled message, a failed message, LLM calls, code steps and a download with evidence (`see.llm_calls`, `see.code_steps`, `see.fetch_evidence`, `ws.conversation.pause`, `ws.conversation.send`, `ws.conversation.redraft`); verify a press on pause switches the permission and pauses nothing Built: `see.fetch_evidence` stays a row of the box, since it only opens a part of the step dialog (design decision 8).
- [x] 5.4 Fixtures for the account settings tabs (`see.settings_connections`, `see.settings_client_sources`, `see.settings_staff`, `see.message_analytics`, `see.document_cost`, `ws.client_sources.*`, `ws.kickoff_link.see`, `ws.integrations.edit`, `ws.whatsapp_business.edit`, `ws.staff.edit`, `ws.tax_advisor.reread`); verify each key's part is shown, and that the kickoff link of the sample is fictional Built: `ws.client_sources.import` stays a row of the box, since both agent types turn the "import now" button off (design decision 8).

## 6. Checks and documents

- [x] 6.1 Add `tests/drawnPermissions.test.ts` to `npm test`: each listed key is a catalog key, none is a `data.*` key, each is the `permission` of a `Gate` or of a tab table in the web sources, and each has a route; verify it fails when a listed key is misspelled
- [x] 6.2 Add the Playwright walk `npm run check:permission-sample`: build the web app, open each listed route in sample mode, fail with the key when no element carries its `data-permission`, and fail when any `/api` request is sent; verify it passes, and fails when one fixture is removed
- [x] 6.3 Update `docs/agents.md` ("Admin permissions") and `CLAUDE.md`: a new screen control is wrapped in `Gate`, gets a fixture and an entry in `drawnPermissions.ts`, or it shows as a row of the box
- [ ] 6.4 Run `npm run typecheck`, `npm test` and `npm run check:permission-sample`, then check by hand with the owner on the dev app: the tab row in one row, the bar above it, giving and taking a screen, a part, a workspace part, the warning dialog, and the box of rows
