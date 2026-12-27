## ADDED Requirements

### Requirement: A view-as session needs a current admin permission
A "view as" session SHALL be valid only while the person who started it holds an admin permission: full admin or read-only admin. The server SHALL check this on every request made under the session, and not only when the session starts.

When the person no longer holds an admin permission, the server SHALL treat the session as ended: it SHALL reject the request with the "view-as session ended" response, and SHALL NOT serve it, also when the person is an activated accountant in his own right.

What the person may do under the session SHALL follow his permission at the moment of each request: a person who was lowered from full admin to read-only admin while a session is open SHALL be refused every change from the next request on.

#### Scenario: The admin right is taken away during a session
- **WHEN** a person who is a full admin and views as an accountant loses his admin permission, and then sends a request that changes a client of that accountant
- **THEN** the request is rejected as "view-as session ended" and the client is unchanged

#### Scenario: A former admin who is also an accountant
- **WHEN** a person who is an activated accountant and was a read-only admin loses the read-only admin permission while a "view as" session is open
- **THEN** his next request under the session is rejected as "view-as session ended", and his own workspace still works

#### Scenario: Lowered to read-only during a session
- **WHEN** a full admin viewing as an accountant is lowered to read-only admin, and then sends the request that pauses a client
- **THEN** the server refuses with the "view only" response and the client is not paused
