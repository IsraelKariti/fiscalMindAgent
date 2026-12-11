## ADDED Requirements

### Requirement: The planner reads the templates in a section of their own
The planner's input SHALL list the WhatsApp templates in a section named `WHATSAPP TEMPLATES`: the templates usable for the client, each with its template id, name, purpose, body and number of variables, and under a heading of their own the templates that are not usable for the client, each with the reason. The section SHALL be present whenever the WhatsApp channel of the client is usable, also when the 24-hour window is open. The section SHALL NOT show the state of the 24-hour window or any other fact that depends on the time of the run.

The `WHATSAPP CHANNEL` section SHALL show only the state of the channel: that the client agreed to receive WhatsApp messages, whether the 24-hour window is open, and until when. It SHALL NOT list templates. When the window is closed it SHALL say that only the approved templates of the `WHATSAPP TEMPLATES` section may be sent.

The system instructions and the description of the template tool SHALL tell the agent to take the template id from the `WHATSAPP TEMPLATES` section. The input-safety rule SHALL name `WHATSAPP TEMPLATES` among the sections that the platform itself writes.

#### Scenario: Closed window
- **WHEN** the planner runs for a client whose 24-hour window is closed and who has one usable template and one hidden template
- **THEN** the WHATSAPP TEMPLATES section lists the usable template with its id and the hidden one under the heading of templates not usable for this client, and the WHATSAPP CHANNEL section says the window is closed and names the WHATSAPP TEMPLATES section

#### Scenario: Open window
- **WHEN** the planner runs for a client whose 24-hour window is open
- **THEN** the WHATSAPP TEMPLATES section is still in the input with the same text as when the window is closed, and the WHATSAPP CHANNEL section says until when free-form messages are allowed

#### Scenario: No usable channel
- **WHEN** the WhatsApp channel of the client is not usable
- **THEN** the input has no WHATSAPP TEMPLATES section
