## MODIFIED Requirements

### Requirement: The agent paces reminders toward the due date
While the client's due date has not passed, the planner SHALL see the due date and the days left as the collection deadline and SHALL pace reminders toward it, as it does today for a hand-set date. The deadline SHALL NOT make the planner send more often than the proactive-message rules allow. For an annual report client the planner SHALL still see the deadline when it writes an answer, but the deadline SHALL NOT change the default of one week between reminders (capability `weekly-reminder`).

#### Scenario: Deadline in the prompt
- **WHEN** the planner runs for a client whose due date is 12 days away
- **THEN** the planning input states the due date and that 12 days are left

#### Scenario: Annual report client near the deadline
- **WHEN** an annual report client's due date is 6 days away and the client is silent
- **THEN** the weekly reminder keeps its 7 days and is not moved closer
