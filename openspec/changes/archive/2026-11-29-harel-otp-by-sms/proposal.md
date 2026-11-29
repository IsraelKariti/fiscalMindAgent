## Why

The Harel fetch asks Harel to send the one-time code by email. The owner wants the code to arrive by SMS on the client's phone, like every other fund site (Phoenix, Migdal, Meitav, Menora). The client already talks to the agent on that phone, so an SMS code is easier to find and forward than an email.

## What Changes

- The Harel login asks for the code by SMS (the נייד choice on Harel's login window) instead of email (the מייל choice).
- The login confirms the SMS choice is selected before it continues. If it cannot confirm it, the login stops and the fetch fails. It never continues with the email choice.
- The texts the client receives for Harel name SMS, not the inbox: the "code sent" message and the "code rejected" message.
- The planner prompt block for Harel says the code arrives by SMS, and tells the agent to point a client who got no code to their text messages.
- Nothing else in the Harel fetch changes: same login fields (national id + the client's WhatsApp number), same two report rounds, same delivery.

## Capabilities

### New Capabilities

- `harel-fetch`: the Harel fetch has no synced spec file today (its earlier changes were archived without a sync). This change adds the capability with the one requirement it touches: the channel of the Harel one-time code.

### Modified Capabilities

<!-- None. `document-fetch` covers the login identity (id + phone), which does not change. -->

## Impact

- `src/browserRunner/harel.ts` — `startLogin` channel selection, its abort message, debug screenshot name, header comment.
- `src/agents/declarationOfCapital/documentFetch/providers.ts` — `harelSpec.otpChannel`, `messages.otpSent`, `messages.otpRejected`, comments.
- `src/agents/declarationOfCapital/prompt.ts` — no code change; it already renders the SMS wording from `otpChannel`.
- `docs/agents.md` — the Harel line says "email-OTP login".
- `tests/` — a new Harel spec test (channel + message wording), same shape as `tests/meitavSpec.test.ts`.
- Deploy: the browser-runner image is built per commit, so the runner and worker change together. No migration, no env var, no runner protocol change.
