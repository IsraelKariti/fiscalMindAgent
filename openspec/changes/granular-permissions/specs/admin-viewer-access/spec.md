## MODIFIED Requirements

### Requirement: Alerts and admin-only duties stay with full admins
Alert emails for admins SHALL go to full admins only. A limited admin SHALL NOT count as an admin for the rule that the last admin cannot be removed, whatever permissions he holds.

#### Scenario: An alert is raised
- **WHEN** the platform raises an alert for admins and there is one full admin and one limited admin
- **THEN** only the full admin receives the email

#### Scenario: The last full admin
- **WHEN** there is one full admin and two limited admins, and someone tries to lower the full admin
- **THEN** the change is refused because he is the last full admin

## REMOVED Requirements

### Requirement: A read-only admin reads every admin screen
**Reason**: The single read-only level is replaced by separate permissions. Which admin screens a person reads is now one permission per screen (`admin-permissions`, "A screen permission opens one admin screen").
**Migration**: A person who is a read-only admin at deploy gets every screen permission, so he reads the same screens as before.

### Requirement: A read-only admin views any accountant's workspace and changes nothing
**Reason**: Replaced by the "view as" permission, the reading permissions and the workspace permissions of `admin-permissions`.
**Migration**: A person who is a read-only admin at deploy gets the "view as" permission and every reading permission, and no workspace permission, so he sees the same and still changes nothing.

### Requirement: A read-only admin never receives a credential
**Reason**: Replaced by `admin-permissions`, "A credential is shown only with its permission": each credential now follows its own permission.
**Migration**: A person who is a read-only admin at deploy holds none of those permissions, so he still receives no credential.

### Requirement: A read-only admin can hold his own accountant account
**Reason**: Moved to `admin-permissions` as "A limited admin can hold his own accountant account", with the same behaviour.
**Migration**: None. A read-only admin who is an accountant becomes a limited admin who is an accountant.

### Requirement: The screens show a read-only admin that he is in view-only mode
**Reason**: Replaced by `admin-permissions`, "The screens show a person only what his permissions allow": the mark now says that the access is limited, and a refused action shows a "no permission" message.
**Migration**: None.
