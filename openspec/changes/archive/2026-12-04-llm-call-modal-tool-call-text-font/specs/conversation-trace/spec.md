## ADDED Requirements

### Requirement: The answer of a call is shown in the text font
When the LLM call modal shows the answer of the model as JSON — the arguments of a tool call, or the JSON answer of a call with no tool calls — the pane SHALL use the same font and the same text size as the query panes of the modal, not a monospaced code font. The JSON text SHALL stay exactly as it is shown today: the same content, indentation and line breaks, laid out left-to-right, with the same copy button copying the same text.

The boxes that show the schema of the tools offered to the model SHALL keep the monospaced code font. The badge with the tool name SHALL keep its monospaced look.

#### Scenario: Tool call with Hebrew values
- **WHEN** an admin opens a planner call whose answer holds `send_whatsapp_text` with a Hebrew `reasoning` and a Hebrew `text`
- **THEN** the arguments pane shows the JSON in the same font and size as the query panes above it, and the Hebrew words are drawn with the app's Hebrew letters

#### Scenario: JSON answer with no tool calls
- **WHEN** an admin opens a call whose answer is a JSON object and holds no tool calls
- **THEN** the answer pane shows the JSON in the same font and size as the query panes

#### Scenario: Layout of the JSON is unchanged
- **WHEN** the arguments pane shows a JSON object with nested fields
- **THEN** each field is on its own line with its indentation, the pane is left-to-right, and the copy button copies the same JSON text as before

#### Scenario: Tool schema keeps the code font
- **WHEN** the admin opens the part of the modal that lists the tools offered to the model
- **THEN** each tool's schema box is shown in the monospaced code font, as before
