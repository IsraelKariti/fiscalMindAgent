## MODIFIED Requirements

### Requirement: Each agent instance has a collection window
Every agent instance SHALL carry a collection window, a whole number of days between 1 and 365. The default of a new instance SHALL depend on its agent type: 120 days for the annual report agent and 14 days for the capital declaration agent. Annual report instances that existed before this default was introduced and still carried 14 days SHALL be moved to 120 days once; instances with any other value SHALL keep it. Activating an agent again after it was disabled SHALL keep its stored window. An admin SHALL be able to read and change the window on the agent's admin page. A change SHALL apply to clients whose first message is delivered after the change; clients that already carry a due date SHALL keep it. The accountant's workspace SHALL NOT offer a control for the window.

#### Scenario: New instance
- **WHEN** an admin activates the capital declaration agent for an accountant without touching the window
- **THEN** the instance's collection window is 14 days

#### Scenario: New annual report instance
- **WHEN** an admin activates the annual report agent for an accountant without touching the window
- **THEN** the instance's collection window is 120 days, and the admin page shows 120

#### Scenario: Due date of an annual report client
- **WHEN** the window of an annual report instance is 120 days and a client's first message is delivered on 2027-01-03 (accountant's local date)
- **THEN** the client's due date becomes 2027-05-03

#### Scenario: Existing annual report instance with the old default
- **WHEN** the change is deployed and an annual report instance carries a window of 14 days
- **THEN** its window becomes 120 days, and its clients that already carry a due date keep that date

#### Scenario: Existing annual report instance with a chosen window
- **WHEN** the change is deployed and an annual report instance carries a window of 30 days
- **THEN** its window stays 30 days

#### Scenario: Agent activated again
- **WHEN** an admin set the window of an annual report instance to 60 days, disabled the agent, and activates it again
- **THEN** the window is still 60 days

#### Scenario: Admin changes the window
- **WHEN** an admin sets the window of an instance to 21 days
- **THEN** the admin page shows 21, and the next client whose first message is delivered gets a due date 21 days after that delivery

#### Scenario: Value out of range
- **WHEN** an admin submits a window of 0 or 400 days
- **THEN** the request is refused as invalid and the stored window is unchanged
