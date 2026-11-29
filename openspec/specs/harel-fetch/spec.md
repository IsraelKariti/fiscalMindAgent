# harel-fetch Specification

## Purpose

Governs how the platform fetches a client's annual study-fund and pension reports from the Harel personal area on the client's behalf. This file currently covers the channel of the Harel one-time login code.

## Requirements

### Requirement: Harel sends the one-time code by SMS
When the platform logs in to the Harel personal area for a client, it SHALL ask Harel to send the one-time code by SMS (the נייד choice on Harel's login window), to the client's phone. The platform SHALL confirm that the SMS choice is the selected one before it submits the login form. If it cannot confirm this, it SHALL stop the login and fail the fetch, and it MUST NOT submit the form with the email choice selected.

#### Scenario: Login asks for an SMS code
- **WHEN** the worker starts a Harel login for a client
- **THEN** the login form is submitted with the SMS choice selected, and Harel sends the code by SMS

#### Scenario: Email choice is found selected
- **WHEN** the Harel login window opens with the email choice selected
- **THEN** the platform switches the choice to SMS before it submits the form

#### Scenario: SMS choice cannot be confirmed
- **WHEN** the platform cannot confirm that the SMS choice is selected
- **THEN** the login form is not submitted, the fetch fails with a login failure, and no code is sent by email

### Requirement: Client-facing Harel texts name SMS as the code channel
Every text the client receives about the Harel one-time code SHALL say the code arrives by SMS on their phone. No Harel text SHALL tell the client to look in their email for the code. The planner's Harel block SHALL state that Harel sends the code by SMS, so a client who reports no code is pointed to their text messages.

#### Scenario: Code-sent message
- **WHEN** the Harel login reaches the code step and the platform tells the client the code was sent
- **THEN** the message says the code was sent by SMS to their phone and asks them to send it in the WhatsApp chat

#### Scenario: Code-rejected message
- **WHEN** Harel rejects the code the client sent
- **THEN** the message asks the client to check the code they received by SMS from Harel and send it again

#### Scenario: Client says no code arrived
- **WHEN** a Harel fetch is waiting for the code and the client writes that no code arrived
- **THEN** the planner's Harel block names SMS as the channel, and the agent tells the client to check their text messages, not their email
