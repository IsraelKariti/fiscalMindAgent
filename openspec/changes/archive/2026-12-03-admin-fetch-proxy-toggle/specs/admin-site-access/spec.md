## ADDED Requirements

### Requirement: The screen shows and changes the outbound route of each built site
The site-access screen SHALL show a group titled "נתיב יציאה" above the three catalog groups. The group SHALL hold one card per site that has a built fetch provider, one card per site whatever the number of products the site offers, with the site's Hebrew name as the card title. Each card SHALL show a two-way switch with the options "דרך הפרוקסי" and "ישירות מ-Azure", with the route now in force marked (the admin's stored choice, or the default route when no admin chose).

For a site to which a proxy is available (its own, or the shared one), the card SHALL show in small text the host and port of the proxy that site would use, and pressing the other option SHALL save the new choice at once and mark it. For a site to which no proxy is available, the card SHALL show the small note "לא הוגדר פרוקסי" and the option "דרך הפרוקסי" SHALL not be pressable; when such a site's route is "direct" the switch is thereby shown disabled on "ישירות מ-Azure". The card SHALL always mark the route the site's next login will really get: when an admin once chose "proxy" and the proxy was later removed from the environment, the card SHALL still mark "דרך הפרוקסי" (that login fails, it does not go direct) and "ישירות מ-Azure" SHALL stay pressable so the admin can put the site back. The card SHALL never show a proxy user name or password.

While a choice is being saved the switch SHALL be disabled. When saving fails, the screen SHALL show the error in its error banner and the switch SHALL return to the stored choice. The screen SHALL use no browser dialog (no confirm, alert or prompt) for the switch. The group SHALL carry a one-line note that a change applies from the next login.

#### Scenario: Site with its own proxy, routed through it
- **WHEN** an admin opens the screen and Phoenix has its own proxy and the route "proxy"
- **THEN** the Phoenix card marks "דרך הפרוקסי", shows that proxy's host and port, and the switch can be pressed

#### Scenario: Site that would use the shared proxy, never chosen
- **WHEN** a shared proxy is configured, Harel has no proxy of its own, and no admin ever chose a route for Harel
- **THEN** the Harel card marks "ישירות מ-Azure", shows the shared proxy's host and port, and the switch can be pressed

#### Scenario: Admin presses the other option
- **WHEN** the admin presses "דרך הפרוקסי" on the Harel card
- **THEN** the choice is saved, the card marks "דרך הפרוקסי" without a page reload, and no browser dialog appears

#### Scenario: No proxy at all
- **WHEN** an admin opens the screen and neither a shared proxy nor a Migdal proxy is configured
- **THEN** the Migdal card shows the switch disabled on "ישירות מ-Azure" with the note "לא הוגדר פרוקסי"

#### Scenario: Stored proxy choice outlived the proxy
- **WHEN** an admin once set Harel to "proxy" and now neither a shared proxy nor a Harel proxy is configured
- **THEN** the Harel card marks "דרך הפרוקסי" with the note "לא הוגדר פרוקסי", and pressing "ישירות מ-Azure" saves and marks the direct route

#### Scenario: One card for a site with two products
- **WHEN** the Harel provider offers both the pension and the study-fund product
- **THEN** the group shows exactly one Harel card

#### Scenario: Site that is not built
- **WHEN** a catalog site has no built provider
- **THEN** the group shows no card for it

#### Scenario: Saving fails
- **WHEN** the admin presses the other option and the save request fails
- **THEN** the error banner shows the failure and the card marks the stored choice again
