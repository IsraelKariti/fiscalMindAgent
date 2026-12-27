## ADDED Requirements

### Requirement: A view-as session needs the view-as permission on every request
A "view as" session SHALL be valid only while the person who started it may view as accountants: he is a full admin, or he holds the "view as" permission. The server SHALL check this on every request made under the session, and not only when the session starts. A person who does not hold the "view as" permission SHALL NOT be able to start a session.

When the person may no longer view as accountants, the server SHALL treat the session as ended: it SHALL reject the request with the "view-as session ended" response, and SHALL NOT serve it, also when the person is an activated accountant in his own right or still holds other admin permissions.

What the person may do under the session SHALL follow the permissions he holds at the moment of each request: a person who loses a permission while a session is open SHALL be refused the actions of that permission from the next request on.

#### Scenario: The admin right is taken away during a session
- **WHEN** a person who is a full admin and views as an accountant loses all his admin access, and then sends a request that changes a client of that accountant
- **THEN** the request is rejected as "view-as session ended" and the client is unchanged

#### Scenario: A former admin who is also an accountant
- **WHEN** a person who is an activated accountant and held the "view as" permission loses it while a "view as" session is open
- **THEN** his next request under the session is rejected as "view-as session ended", and his own workspace still works

#### Scenario: The view as permission is taken, other permissions stay
- **WHEN** a limited admin who holds the "view as" permission and the permission to see the costs screen loses the "view as" permission while a session is open
- **THEN** his next request under the session is rejected as "view-as session ended", and the costs screen still opens for him

#### Scenario: Lowered from full admin during a session
- **WHEN** a full admin viewing as an accountant is made a limited admin who holds the "view as" permission and no workspace permission, and then sends the request that pauses a client
- **THEN** the server refuses the request and the client is not paused

#### Scenario: Starting without the permission
- **WHEN** a limited admin who does not hold the "view as" permission sends the request that starts a session
- **THEN** the server refuses it and no session starts

## REMOVED Requirements

### Requirement: A view-as session needs a current admin permission
**Reason**: It names the read-only admin level, which this change replaces with separate permissions. The requirement "A view-as session needs the view-as permission on every request" replaces it.
**Migration**: A read-only admin of today gets the "view as" permission at deploy, so his sessions keep working.
