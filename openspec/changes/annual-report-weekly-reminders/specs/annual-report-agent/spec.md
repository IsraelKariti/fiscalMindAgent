## MODIFIED Requirements

### Requirement: The conversation follows the collector lifecycle
An annual report conversation SHALL follow the same lifecycle rules as a capital declaration conversation: the first contact goes out as the type's intro template, written by code; the first delivered message sets the due date from the instance's collection window; a silent client receives the fixed reminder, once a week unless the agent moved the next one for a specific reason (capability `weekly-reminder`), and never a reminder written by the planner, and the agent stops when the window ends; the client receives the handoff notice on the next business morning; a tap on the decline button or a refusal in words pauses the client, acknowledges it once and emails the accountant; pause, resume, send now, retry and admin review of drafts behave the same; a deleted or test client is treated the same. Every fixed text the client or the office receives (closing message, decline acknowledgement, accountant emails, team question email) SHALL name the annual report for the client's tax year, never the capital declaration.

#### Scenario: Due date from the window
- **WHEN** the intro of an annual report client is delivered and the instance's collection window is 14 days
- **THEN** the client's due date is 14 days after the delivery

#### Scenario: Decline button
- **WHEN** the client taps the decline button of the intro
- **THEN** the client is paused as declined, one acknowledgement naming the tax advisor is sent, and the accountant receives the decline email, with no planner run

#### Scenario: Fixed text names the right work
- **WHEN** an annual report client declines for tax year 2025
- **THEN** the acknowledgement speaks of the documents for the annual report and contains no mention of a capital declaration

### Requirement: Each agent type has its own fixed planner tool list
The planner of the annual report type SHALL be offered the same tools in the same order on every request: `send_whatsapp_text`, `send_whatsapp_template`, `goal_complete`, `client_declined`, `wait`, `ask_team`, `mark_collected`, `tie_file`, `set_required`, `add_instance`, `retire_document`, `set_company`, `document_fetch`, `record_answer`. It SHALL NOT be offered `state_cost` or `state_vehicle`, and a call to one of them SHALL be rejected as an unknown tool. The capital declaration planner's tool list, tool definitions and system prompt SHALL be unchanged by this change, and it SHALL NOT be offered `record_answer`. For the annual report type, `send_whatsapp_text` and `send_whatsapp_template` SHALL have no send time, and `send_whatsapp_text`, `send_whatsapp_template` and `wait` SHALL each carry three more parameters: `next_reminder` (`"YYYY-MM-DD"`, or `"YYYY-MM-DD HH:MM"` when the client named an hour, or empty for the default week), `next_reminder_reason` (one short sentence, empty when `next_reminder` is empty) and `only_office_question_left` (yes or no: an open question to the office is the only thing left in the collection).

#### Scenario: Annual report request
- **WHEN** the planner runs for an annual report client
- **THEN** the request offers exactly the fourteen tools above, in that order

#### Scenario: Capital declaration request unchanged
- **WHEN** the planner runs for a capital declaration client after this change
- **THEN** the offered tools and the system prompt are identical, character for character, to those before the change

#### Scenario: No send time to choose
- **WHEN** the planner of the annual report type ends a run with a message
- **THEN** the call holds the text or the template, the reasoning, the two reminder parameters and `only_office_question_left`, and no send time for the message itself
