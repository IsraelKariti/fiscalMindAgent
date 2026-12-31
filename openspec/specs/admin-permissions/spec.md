# admin-permissions Specification

## Purpose

Defines the list of separate admin permissions, what each one allows, and how the server and the screens apply the permissions a person holds, in the admin panel and inside an accountant's workspace under "view as".

## Requirements

### Requirement: Admin access is a set of separate permissions
Admin access of a person who is not a full admin SHALL be a set of permissions. Each permission SHALL be granted or not granted on its own, so two people can hold different combinations. A person who was made an admin and is not a full admin is a limited admin, whether he holds permissions or none. A person who was not made an admin SHALL hold no permission. A full admin SHALL hold every permission, always.

A limited admin who holds no permission SHALL be able to open the admin panel and nothing in it: no screen, no "view as", and no action.

Each permission SHALL have a fixed key, a Hebrew name and one Hebrew sentence that says what it allows. The keys SHALL NOT change once stored.

The permissions SHALL be exactly the rows of the six groups below: screens, "view as", what a person reads in a workspace under "view as", actions in a workspace under "view as", actions of the admin dashboard, and analysis data.

#### Scenario: Two people with different combinations
- **WHEN** person A holds "see the accountants screen", "view as an accountant", "see the client list" and "see the conversation", and person B holds those four and "pause and resume a conversation"
- **THEN** B can pause a conversation under "view as" and A cannot, and neither can do anything else that changes data

#### Scenario: A full admin
- **WHEN** a full admin opens any screen or does any action
- **THEN** it is allowed, with no row granted to him one by one

#### Scenario: An admin with no permission
- **WHEN** a person who was made an admin and holds no permission asks for the data of any admin screen, or tries to view as an accountant
- **THEN** the server refuses the request, and the admin panel shows him the page that says he has no screen to open

### Requirement: A screen permission opens one admin screen
Each admin screen SHALL have one permission. A person who holds it SHALL see the screen in the navigation and SHALL be able to read everything on it. A person who does not hold it SHALL NOT see it in the navigation, and the server SHALL refuse the data of that screen.

| Key | The screen |
| --- | --- |
| `screen.overview` | Dashboard (platform numbers) |
| `screen.dashboards` | Dashboards: the cards of the dashboards the admins pushed, and the screen of each one |
| `screen.accountants` | Accountants: the list, one accountant's page, one agent's page |
| `screen.agent_types` | Agent types: prompt, variables, tools, documents, stages, code checks, judge, functions, models, forms |
| `screen.usage` | Costs and usage |
| `screen.site_access` | Access to the external sites, and the step evidence of a download |
| `screen.twilio` | Twilio phone numbers |
| `screen.versions` | Cost per version |
| `screen.fallbacks` | Calls handed to the backup model |
| `screen.audit` | Audit trail and alerts |
| `screen.review` | Message review queue |
| `screen.llm_calls` | LLM calls: every request and answer, with the files |
| `screen.model_testing` | Model testing: saved reruns, grades and checks |
| `screen.llm_stages` | LLM stages |
| `screen.permissions` | Permissions: every person and his rows, read only |
| `screen.settings` | Platform settings, read only |

A person who opens the address of a screen he has no permission for SHALL get the first screen he does have, and a person with no screen permission at all SHALL see a page that says he has no screen to open.

#### Scenario: One screen only
- **WHEN** a person holds only `screen.accountants`
- **THEN** his navigation shows the accountants screen only, and a request for the data of the costs screen is refused

#### Scenario: A link to a screen he does not have
- **WHEN** the same person opens the address of the settings screen
- **THEN** the accountants screen opens

#### Scenario: The dashboards screen only
- **WHEN** a person holds only `screen.dashboards`
- **THEN** his navigation shows the dashboards tab only, he can open every dashboard, and a request for the data of any other screen is refused

### Requirement: The "view as" permission
Entering an accountant's workspace SHALL be one permission, `view_as.start`. A person who holds it SHALL be able to enter the workspace of any accountant and SHALL see there the accountant's agents and nothing else. Everything he reads inside the workspace SHALL need a reading permission of its own.

#### Scenario: View as with no other row
- **WHEN** a person who holds `screen.accountants` and `view_as.start` and no other row enters an accountant's workspace
- **THEN** he sees the accountant's agents, and no client, no conversation, no file, no settings value and no control that changes anything

#### Scenario: Without the view as row
- **WHEN** a person who holds `screen.accountants` and not `view_as.start` opens an accountant's page
- **THEN** there is no control that enters the account, and the request that starts "view as" is refused

### Requirement: A reading permission shows one item of a workspace under "view as"
Each item a person can read inside an accountant's workspace SHALL have one permission. Under "view as", a limited admin SHALL see an item only when he holds its permission: without it the tab, the list or the part of the screen that shows the item SHALL NOT be shown, and the server SHALL NOT send its data.

| Key | What the person sees |
| --- | --- |
| `see.clients` | The client list: each client's name and the state of his conversation, and the header of a client he opens |
| `see.test_clients` | The test clients in the client list |
| `see.deleted_clients` | The deleted clients of the accountant |
| `see.agent_dashboard` | The dashboard of an agent: its numbers and activity over all clients |
| `see.client_details` | The details tab of a client: email, phone, collection deadline, WhatsApp state |
| `see.conversation` | The messages between the agent and a client |
| `see.files` | The files of a client: open one, download one, download all |
| `see.documents` | The documents tab of a client: the documents asked for and the state of each |
| `see.client_dashboard` | The dashboard tab of a client |
| `see.team_questions` | The questions the agent asked the team about a client |
| `see.answers` | The questionnaire answers of a client, and their PDF |
| `see.questionnaire_form` | The form a client filled before the conversation |
| `see.llm_calls` | The LLM calls of a client: each request and each answer |
| `see.code_steps` | The code steps of a client's conversation and the code checks of each step |
| `see.cost` | The cost of a client: the cost tab, the cost graph tab, and the cost next to each client in the list |
| `see.fetch_evidence` | The step evidence of a download from an external site |
| `see.message_analytics` | The draft analysis tab of an agent's settings |
| `see.document_cost` | The document cost tab of an agent's settings |
| `see.settings_connections` | The connections of the account as values: monday, Google, WhatsApp Business, the mailbox, the agent's email address and WhatsApp number |
| `see.settings_client_sources` | The boards and sheets the clients come from, and their column mapping |
| `see.settings_staff` | The team list of the accountant |

A file of a client SHALL open only with `see.files`, from every place that shows it: a message, a document row, a code step or an LLM call. Without it the person SHALL see the name of the file where the item he may read shows it, and SHALL NOT be able to open it.

#### Scenario: The client list only
- **WHEN** a person who holds `view_as.start` and `see.clients` and no other reading row opens a client under "view as"
- **THEN** he sees the client's name and the state of the conversation, and no messages, no documents, no files and no details

#### Scenario: Conversations without files
- **WHEN** a person who holds `see.clients` and `see.conversation` and not `see.files` opens a conversation that holds a message with an attached file
- **THEN** he reads the message and sees the name of the file, the file does not open, and the request that downloads it is refused

#### Scenario: LLM calls without code steps
- **WHEN** a person who holds `see.conversation` and `see.llm_calls` and not `see.code_steps` opens the trace of a conversation
- **THEN** he sees the LLM calls and can open the request and the answer of each, and he sees no code step and no code check

#### Scenario: Test clients
- **WHEN** a person who holds `see.clients` and not `see.test_clients` opens the client list of an accountant who has test clients
- **THEN** the list holds the real clients only

#### Scenario: Data is not sent without the row
- **WHEN** a person who holds `see.clients` and not `see.documents` sends the request of a client's documents
- **THEN** the server refuses it, and the reply that opens the client holds no document

### Requirement: A workspace permission allows one action under "view as"
Each action that changes something inside an accountant's workspace SHALL have one permission. Under "view as", a limited admin SHALL be able to do an action only when he holds its permission.

| Key | The action | Reading row it needs |
| --- | --- | --- |
| `ws.client.add` | Add a client | `see.clients` |
| `ws.client.edit` | Change a client's details and collection deadline | `see.client_details` |
| `ws.client.whatsapp` | Switch WhatsApp on or off for a client | `see.client_details` |
| `ws.client.delete` | Delete a client from the list | `see.clients` |
| `ws.conversation.pause` | Pause and resume a conversation (the resume that releases a held first message included) | `see.conversation` |
| `ws.conversation.send` | Send a scheduled message now, and retry a failed send | `see.conversation` |
| `ws.conversation.redraft` | Ask for a new draft | `see.conversation` |
| `ws.team_question.answer` | Answer or close a question the agent asked the team | `see.team_questions` |
| `ws.documents.edit` | Change a document row: required or not, approve, reopen, remove | `see.documents` |
| `ws.test_client.add` | Create a test client | `see.test_clients` |
| `ws.tax_advisor.reread` | Run the re-read of the tax advisor column | `see.clients` |
| `ws.client_sources.edit` | Choose the monday boards and Google sheets clients come from, and their column mapping | `see.settings_client_sources` |
| `ws.client_sources.import` | Run "import now" | `see.settings_client_sources` |
| `ws.integrations.edit` | Connect and disconnect monday and Google | `see.settings_connections` |
| `ws.whatsapp_business.edit` | Connect and disconnect the WhatsApp Business account | `see.settings_connections` |
| `ws.staff.edit` | Add and remove team members | `see.settings_staff` |
| `ws.kickoff_link.see` | See and copy the kickoff link of an agent | `see.settings_client_sources` |

#### Scenario: Pause without the row
- **WHEN** a person who holds `see.conversation` and not `ws.conversation.pause` sends the request that pauses a client under "view as"
- **THEN** the server refuses it and the client is not paused

#### Scenario: Pause with the row
- **WHEN** a person who holds `see.conversation` and `ws.conversation.pause` pauses a client under "view as"
- **THEN** the client is paused, and the request that deletes the client is still refused

#### Scenario: Team members
- **WHEN** a person who holds `see.settings_staff` and not `ws.staff.edit` opens the team tab of the settings under "view as"
- **THEN** he sees the team list and no control that adds or removes a member

### Requirement: An action permission allows one action of the admin dashboard
Each action of the admin dashboard that changes something, costs money or reaches an outside service SHALL have one permission.

| Key | The action | Screen it needs |
| --- | --- | --- |
| `accountants.add` | Add an accountant to the list (activate an accountant account) | accountants |
| `accountants.rename` | Change an accountant's Hebrew name | accountants |
| `accountants.deactivate` | Cancel an accountant's access (the data stays) | accountants |
| `accountants.delete` | Delete an accountant's account | accountants |
| `agents.enable` | Enable an agent type for an accountant | accountants |
| `agents.disable` | Disable an agent of an accountant | accountants |
| `agents.email` | Set the email address of an agent | accountants |
| `agents.tax_year` | Set the tax year of an agent | accountants |
| `agents.collection_window` | Set the collection window of an agent | accountants |
| `agents.first_message_approval` | Switch the approval of the first message on or off | accountants |
| `agents.review_mode` | Switch the review of every message on or off | accountants |
| `agents.pause` | Pause and resume all sending of one agent | accountants |
| `agents.logo` | Set and remove an agent's picture | accountants |
| `anthropic_keys.edit` | Save and remove an accountant's own Anthropic keys, and see the hint of a saved key | accountants |
| `anthropic_keys.check` | Check a saved key against Anthropic | accountants |
| `wa.assign` | Give an existing WhatsApp number to an agent | accountants |
| `wa.buy` | Buy a new WhatsApp number (costs money) | accountants |
| `wa.detach` | Detach a number from an agent | accountants |
| `wa.release` | Give a number back to Twilio | accountants or twilio |
| `wa.templates` | Add and remove WhatsApp templates | accountants |
| `site_access.route` | Set the route of a site: through the proxy or direct | site access |
| `alerts.ack` | Mark an alert as handled | audit |
| `review.approve` | Approve a held message | review |
| `review.regenerate` | Ask for a new draft of a held message | review |
| `review.pause_client` | Pause and resume one client from the review queue | review |
| `model_testing.rerun` | Send a call again to another model (costs money) | model testing |
| `model_testing.remove` | Remove a call from testing | model testing |
| `model_testing.judge` | Save the judge's answers and mark a check right or wrong | model testing |
| `agent_types.models` | Set the model, the backup model and the cache lifetime of a stage | agent types |
| `agent_types.judge_mode` | Set the mode of the message judge | agent types |
| `agent_types.forms` | Set the WhatsApp form of a question | agent types |
| `settings.kill_switch` | Switch the emergency stop of all agents on or off | settings |
| `settings.budget` | Set the spend cap | settings |
| `settings.message_timing` | Set the waits between messages | settings |
| `settings.logo` | Set and remove the app picture | settings |
| `settings.tied_rows_repair` | Start the repair of tied document rows | settings |
| `outage.probe` | Retry a held model provider now | any screen |

Changing a person's permissions, giving or taking the full admin level, and adding a person SHALL NOT be a permission of this list: only a full admin SHALL be able to do them.

#### Scenario: The proxy route
- **WHEN** a person who holds `screen.site_access` and not `site_access.route` opens the site access screen
- **THEN** he sees the route of every site, the switch is disabled, and the request that changes a route is refused

#### Scenario: Adding an accountant
- **WHEN** a person who holds `screen.accountants` and `accountants.add` adds an accountant
- **THEN** the accountant is added, and the request that deletes an accountant's account is still refused

#### Scenario: Changing permissions is not a row
- **WHEN** a limited admin who holds every row of the list sends the request that changes a person's permissions
- **THEN** the server refuses it

### Requirement: A permission needs the permission it depends on
An action permission of the admin dashboard SHALL be granted only together with the permission of the screen it is on. `view_as.start` SHALL be granted only together with `screen.accountants`. A reading permission SHALL be granted only together with `view_as.start`, and:

- every reading permission about one client, `see.test_clients`, `see.deleted_clients` and `see.cost` only together with `see.clients`;
- `see.llm_calls` and `see.code_steps` only together with `see.conversation`;
- `see.fetch_evidence` only together with `see.code_steps`;
- `see.client_dashboard` only together with `see.conversation` and `see.documents`.

A workspace permission SHALL be granted only together with the reading permission its row names.

The person's page SHALL keep this by itself: switching a row on SHALL switch on the row it needs, and switching a row off SHALL switch off the rows that need it. The server SHALL refuse to save a set that breaks the rule.

#### Scenario: Switching an action on
- **WHEN** a full admin switches on `site_access.route` for a person who has no row
- **THEN** `screen.site_access` is switched on with it

#### Scenario: Switching a screen off
- **WHEN** a full admin switches off `screen.accountants` for a person who holds `accountants.add` and `view_as.start`
- **THEN** those two rows, and every reading row and workspace row, are switched off with it

#### Scenario: An action switches on what it needs to be seen
- **WHEN** a full admin switches on `ws.client.delete` for a person who has no row
- **THEN** `see.clients`, `view_as.start` and `screen.accountants` are switched on with it

#### Scenario: A broken set sent to the server
- **WHEN** a request saves `ws.client.delete` for a person without `see.clients`
- **THEN** the server refuses it and nothing is saved

### Requirement: The server checks the permission of every request
The server SHALL decide every request of a limited admin by the permissions he holds at the moment of the request, in the admin panel and under "view as". A change of his permissions SHALL take effect on his next request, with no new sign-in.

A request without its permission SHALL be refused with a response that says the person has no permission for the action, and SHALL change nothing. A request that changes something and belongs to no permission SHALL be refused for every limited admin.

A full admin viewing as an accountant SHALL be able to change the workspace, as today. A limited admin in his own accountant workspace SHALL NOT be limited by this list.

#### Scenario: A row is taken away while the screen is open
- **WHEN** a person has the review screen open, a full admin switches off `review.approve` for him, and he then approves a message
- **THEN** the server refuses and the message is not approved

#### Scenario: A row is given
- **WHEN** a full admin switches on `screen.usage` for a person who is signed in
- **THEN** the person's next request of the costs data is served

### Requirement: The screens show a person only what his permissions allow
For a limited admin, a tab, a list or a part of a screen that shows an item SHALL be shown only when he holds the permission that shows it. A control that only starts an action SHALL be shown only when he holds the permission of that action. A control that also shows a current value SHALL stay visible and SHALL be disabled without the permission. This SHALL hold on every admin screen and in a workspace under "view as".

The header of the admin panel SHALL show a limited admin a mark that says his access is limited, with a button that hides it. The workspace under "view as" SHALL show him a notice that says the same, with a button "understood, don't show again". The mark and the notice SHALL share one choice: after he presses either button, neither SHALL be shown to him again in that browser: not after a reload, not in the workspace of another accountant, and not in a later "view as" session. The choice SHALL be kept per person and per browser: another person in the same browser, and the same person in another browser, SHALL still see both. Hiding them SHALL NOT change what he may see or do. When the server refuses an action, the screen SHALL show a message in Hebrew that says he has no permission for it.

#### Scenario: The delete control
- **WHEN** a person who holds `see.clients` and not `ws.client.delete` looks at the client list under "view as"
- **THEN** no client row has a delete control

#### Scenario: A value he may see and not change
- **WHEN** a person who holds `screen.settings` and not `settings.budget` opens the settings screen
- **THEN** he sees the spend cap in a disabled field and no save control

#### Scenario: A control that was not hidden
- **WHEN** a limited admin reaches an action he has no permission for
- **THEN** the server refuses it and the screen shows the "no permission" message

#### Scenario: The notice is hidden for good
- **WHEN** a limited admin presses "understood, don't show again" on the notice of a workspace under "view as", then reloads the page, and later views as another accountant
- **THEN** the notice is not shown after the press, after the reload, or in the other workspace

#### Scenario: Another person on the same browser
- **WHEN** one limited admin hid the notice, and another limited admin signs in on the same browser and views as an accountant
- **THEN** the second person sees the notice with its button

#### Scenario: A refused action after the notice was hidden
- **WHEN** a limited admin who hid the notice reaches an action he has no permission for
- **THEN** the server refuses it and the screen shows the "no permission" message, as before

#### Scenario: The mark of the admin panel is hidden for good
- **WHEN** a limited admin presses the button of the mark in the header of the admin panel, then reloads the page
- **THEN** the mark is not shown after the press or after the reload

#### Scenario: One press hides both
- **WHEN** a limited admin hid the mark in the admin panel and then views as an accountant
- **THEN** the workspace shows no notice; and a person who hid the notice in a workspace sees no mark in the admin panel

### Requirement: A credential is shown only with its permission
The server SHALL give a limited admin a value that gives access only when he holds the permission that needs it:

- the hint of a saved Anthropic key: only with `anthropic_keys.edit`;
- the kickoff link of an agent: only with `ws.kickoff_link.see`;
- the monday and Google connect links: only with `ws.integrations.edit`;
- the token of the Google file picker and the reads of a board list or a spreadsheet that the choice of client sources uses: only with `ws.client_sources.edit`.

Without the permission the reply SHALL leave the value out or mask it, and the rest of the screen SHALL still show.

#### Scenario: The hint of a key
- **WHEN** a person who holds `screen.accountants` and not `anthropic_keys.edit` opens an accountant's keys
- **THEN** he sees that a key is saved, its state and the date of its last check, and not the hint

#### Scenario: The kickoff link
- **WHEN** a person who holds `see.settings_client_sources` and not `ws.kickoff_link.see` opens the client sources settings under "view as"
- **THEN** he sees the chosen boards and sheets, and no kickoff link

### Requirement: A limited admin can hold his own accountant account
A person who is a limited admin SHALL be able to be an activated accountant at the same time. In his own workspace he SHALL be a normal accountant: he SHALL be able to do everything an accountant can do, and his admin permissions SHALL NOT limit him there, on any sign-in surface, including the FiscalMind object inside monday.

The app SHALL let such a person move between the admin panel and his own workspace with one control on each side, and a reload of the page SHALL keep the side he was on. A limited admin who is not an activated accountant SHALL see the admin panel only.

As an accountant he SHALL appear in the admin accountants list, and a person who may view as accountants SHALL be able to view as him.

#### Scenario: Adding a client in his own workspace
- **WHEN** a limited admin who holds no workspace permission and is an activated accountant adds a client in his own workspace
- **THEN** the client is added, as for any accountant

#### Scenario: Moving between the two sides
- **WHEN** the same person is in the admin panel and uses the control that opens his workspace
- **THEN** his own workspace opens, and a control there brings him back to the admin panel

#### Scenario: A limited admin with no accountant account
- **WHEN** a limited admin who is not an activated accountant signs in
- **THEN** he sees the admin panel and no control that opens a workspace of his own

### Requirement: No admin action is outside the list
Every request of the admin panel, and every request of a workspace or an account that changes something, SHALL belong to one permission of this list or SHALL be for full admins only. A new action SHALL NOT be reachable by a limited admin until it has a permission.

#### Scenario: A new action
- **WHEN** a new admin action is added to the platform without a permission
- **THEN** the automated checks of the project fail, and until it has a permission only a full admin can use it

### Requirement: An analysis data permission opens one subject of data for analysis
Each subject of the data pages for analysis SHALL have one permission. A person who holds it SHALL be able to read the data pages of that subject, in bulk, with no personal data in them. A person who does not hold it SHALL be refused those data pages.

| Key | What the person reads |
| --- | --- |
| `data.usage` | A row for every call to a model: stage, model, tokens, cost and duration. Not the request and not the answer |
| `data.clients` | A row for every agent, every client and every message: state and dates. Not a name, a phone or the text of a message |
| `data.documents` | A row for every document, every document event and every file: type, state and dates. Not the name of a file or its content |
| `data.downloads` | A row for every download from an external website: the site, the result and the dates |

An analysis data permission SHALL need no other permission: it SHALL be granted on its own, without a screen permission, without "view as" and without a reading permission of a workspace. It SHALL NOT open any screen of the admin panel and SHALL NOT open any item that shows personal data.

A person who holds analysis data permissions and no screen permission SHALL see, when he opens the admin panel, the page that says he has no screen to open.

The person's page SHALL show the four rows in a group of their own, named for analysis data.

#### Scenario: Numbers without personal data
- **WHEN** a person holds `data.usage` and no other row
- **THEN** he can read the row of every LLM call, and the requests of the LLM calls screen, of an accountant's page and of "view as" are refused

#### Scenario: Switching a data row on
- **WHEN** a full admin switches on `data.documents` for a person who has no row
- **THEN** that row is saved, and no other row is switched on with it

#### Scenario: Only data rows, in the admin panel
- **WHEN** a person who holds `data.usage` and `data.downloads` and no screen row opens the admin panel
- **THEN** he sees the page that says he has no screen to open

### Requirement: The dashboard permission lets a person create dashboards and change his own
The actions that change the stored dashboards SHALL have one permission.

| Key | What the person does | Screen it needs |
| --- | --- | --- |
| `dashboards.create` | Pushes a new dashboard. Replaces the file of a dashboard he created, and deletes a dashboard he created. Reads the stored file of every dashboard | dashboards |

`dashboards.create` SHALL be granted only together with `screen.dashboards`, by the same rule as every action permission of the admin dashboard: switching it on SHALL switch on `screen.dashboards`, and switching `screen.dashboards` off SHALL switch it off.

No permission SHALL let a limited admin replace or delete a dashboard that another person created. Only a full admin SHALL be able to do that. The permission list SHALL hold no `dashboards.edit` and no `dashboards.delete`; a row of one of them that was stored before SHALL give its person nothing.

A push ticket of the dashboards API SHALL be given only to a person who holds `dashboards.create`, or to a full admin.

The person's page SHALL show the row in a group of its own, named for the dashboards. The sample of the app SHALL show the place of each of the two dashboard permissions, `screen.dashboards` and `dashboards.create`, so a full admin gives each one by a press on its place. In the sample, the control that copies the request for a new dashboard, and the change control and the delete control of a fictional dashboard, SHALL each name `dashboards.create`.

#### Scenario: Switching an action on
- **WHEN** a full admin switches on `dashboards.create` for a person who has no row
- **THEN** `screen.dashboards` is switched on with it, and no other row is switched on

#### Scenario: Switching the screen off
- **WHEN** a full admin switches off `screen.dashboards` for a person who holds `dashboards.create`
- **THEN** `dashboards.create` is switched off with it

#### Scenario: A person who may only create
- **WHEN** a person who holds `screen.dashboards` and `dashboards.create` sends a delete request for a dashboard he created himself
- **THEN** the dashboard is removed

#### Scenario: A person and the dashboard of another person
- **WHEN** the same person sends a delete request, or a new file, for a dashboard that another person created
- **THEN** the server refuses it, and the dashboard stays as it was

#### Scenario: A row that was stored before
- **WHEN** a person held `dashboards.edit` and `dashboards.delete` before this change, and holds no `dashboards.create`
- **THEN** his page shows no such row, he is given no push ticket, and a delete request he sends is refused

#### Scenario: The place of a permission in the sample
- **WHEN** a full admin opens the page of a person and presses the delete control of the fictional dashboard in the sample of the app
- **THEN** the bar above the sample names `dashboards.create`, and its switch gives or takes that permission
