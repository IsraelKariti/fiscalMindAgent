## MODIFIED Requirements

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
