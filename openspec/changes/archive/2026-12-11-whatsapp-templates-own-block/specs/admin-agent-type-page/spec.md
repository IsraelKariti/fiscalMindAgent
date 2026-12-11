## MODIFIED Requirements

### Requirement: The screen marks where the cache marks sit
The screen SHALL show, with an icon and one line of text, each place where an Anthropic request carries a cache mark: after the last block of the system instructions, after the earlier messages, after the last stable input block, and after the new messages. The text of a mark SHALL say only that the content is saved to the cache and for how long: 5 minutes or one hour. The mark after the new messages is always 5 minutes; the other marks show the lifetime currently set for this agent type on its models tab. Each mark SHALL show its number among the marks of the request, counted in the order the request is sent, starting at 1.

#### Scenario: Lifetime of one hour
- **WHEN** the cache lifetime of this agent type is one hour
- **THEN** the marks after the calendar, the earlier messages and WEBSITE DOWNLOADS say one hour, and the mark after the new messages says 5 minutes

#### Scenario: Lifetime differs per agent type
- **WHEN** the cache lifetime is one hour for the capital declaration agent and 5 minutes for the annual report agent
- **THEN** the marks on the annual report screen all say 5 minutes

#### Scenario: Four marks
- **WHEN** the prompt tab of an agent type opens
- **THEN** a cache mark is shown after the calendar, after MESSAGE THREAD - EARLIER MESSAGES, after WEBSITE DOWNLOADS and after MESSAGE THREAD - NEW MESSAGES, and after no other block

#### Scenario: Numbered marks
- **WHEN** the prompt tab of an agent type opens
- **THEN** the mark after the calendar shows 1, the mark after MESSAGE THREAD - EARLIER MESSAGES shows 2, the mark after WEBSITE DOWNLOADS shows 3 and the mark after MESSAGE THREAD - NEW MESSAGES shows 4

#### Scenario: The deadline block is before the earlier messages
- **WHEN** the prompt tab of an agent type opens
- **THEN** the WHATSAPP TEMPLATES block is shown directly after DOCUMENT TYPE REQUIREMENTS, the COLLECTION DEADLINE block is shown directly after it and directly before MESSAGE THREAD - EARLIER MESSAGES, its "how often it changes" line says that it changes once a day, and no cache mark follows it
