## MODIFIED Requirements

### Requirement: The planner's fixed instructions are identical across calls
The planner's system instructions SHALL be byte-identical for every planner call of every client whose declaration is for the same tax year, when the calls run on the same calendar day in the accountant's local timezone. They SHALL NOT contain the accountant's name, the client's name or phone number, the engagement start date, the current time, the time since the last message, or the per-request fence token. They SHALL contain the upcoming-dates calendar, which starts at the current local day and marks it as today. The calendar SHALL be the last part of the instructions, so that everything before it is identical on every day.

#### Scenario: Two clients of different accountants
- **WHEN** the planner runs for a client of accountant A and then for a client of accountant B on the same local day, both declaring for the same tax year
- **THEN** the two system instructions are identical

#### Scenario: The same client twice on one day
- **WHEN** the planner runs for one client in the morning and again in the evening of the same local day
- **THEN** the two system instructions are identical, and the current time of each run is given in the input

#### Scenario: The same client on two days
- **WHEN** the planner runs for one client on Monday and again on Tuesday
- **THEN** the two system instructions differ only in the calendar at their end, and the text before the calendar is identical

### Requirement: Per-request facts open the input
The planner's input SHALL begin with a platform-written section, fenced like the other platform sections, that states: the accountant's name, the client's name and WhatsApp number, the engagement start date, the current date and time in UTC and in the accountant's local timezone (naming the timezone), and the time since the last message (or that none was sent yet). The section SHALL NOT contain the upcoming-dates calendar. The instructions SHALL point to this section wherever they refer to those facts (the agent's identity, the goal, the self-introduction, the "later than now" rule for `send_at`). The calendar rule in the instructions SHALL point to the calendar at the end of the instructions. The day the calendar marks as today SHALL be the same day as the local date stated in the opening section.

#### Scenario: Self-introduction uses the accountant's name
- **WHEN** the client asks who is writing
- **THEN** the planner introduces itself as the digital assistant of the accountant's office using the name given in the opening section, never a personal name

#### Scenario: send_at still comes from the calendar
- **WHEN** the planner schedules a follow-up
- **THEN** the date it writes is a line copied from the calendar at the end of the instructions, later than the local time stated in the opening section

#### Scenario: A run just after local midnight
- **WHEN** the planner runs at 00:05 local time
- **THEN** the calendar's first line is the new day, marked as today, and the opening section states the same local date
