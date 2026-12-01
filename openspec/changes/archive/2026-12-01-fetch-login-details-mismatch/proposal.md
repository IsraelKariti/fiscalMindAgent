## Why

On 2026-12-01 a production client agreed to a fetch from Altshuler Shaham. The site refused the login with the dialog "אופס! אין התאמה בנתונים" (the ID number and the phone number do not match its records). The system did not read the dialog: it waited 30 seconds for the code page and stored a generic "page.waitForURL: Timeout" failure. The client got "could not connect right now, we can try again later", the agent did not know the reason, and it started the same login three times with the same details.

A refusal of the details is not a site problem and a retry cannot fix it. The agent must know the reason and talk to the client about it.

## What Changes

- The Altshuler Shaham login reads the site's "details do not match" dialog and reports a distinct failure reason, "details mismatch", instead of a generic login failure. The reason is built so other fetch sites can report it later.
- A session that ended this way is stored as failed with that reason, and the trace's failure step names it.
- The client gets a message that says what happened: the site did not recognise the ID number together with this phone number, so no code was sent. It replaces "we can try again later" for this case only.
- The planner's fetch section gets a new state for this outcome. It tells the agent that the site does not know this ID + phone pair, that a new attempt with the same details ends the same way, and that it should ask the client whether they have an account at that company and whether the company has another phone number for them. When the company has another number, the agent asks the client to send the document themselves.
- In that state the agent cannot start a login directly. A new attempt needs the client's fresh agreement first (the existing "client agreed" action), so the same login cannot be repeated in a loop.
- The admin site-access screen counts this outcome as a site that works (the site was reached and answered), with its own outcome label.

Not in this change: logging in with a phone number other than the client's WhatsApp number. The login always uses the WhatsApp number today, and storing a second number is a separate decision.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-fetch`: new requirements for a login the site refuses because the details do not match: the distinct reason, the client message, the planner state and the no-direct-retry guard.
- `admin-site-access`: the health badge requirement changes: a details-mismatch failure counts as a working site, like the no-documents failure.

## Impact

- Browser runner: `src/browserRunner/altshulerShaham.ts` (login), `providerTypes.ts` (new error), `server.ts` (error code), `protocol.ts` (version bump, the worker and the runner image deploy together).
- Worker: `src/agents/declarationOfCapital/documentFetch/` — `fetchClient.ts`, `types.ts`, `runner.ts`, `flow.ts`, `providers.ts`, `siteAccessReport.ts`.
- Planner: `decisionSchema.ts` (allowed actions per state), `prompt.ts` (state guidance), one planner eval case.
- Web: outcome label on the admin site-access screen (`web/src/api.ts`, `web/src/i18n.tsx`).
- Docs: `docs/agents.md`, `docs/pipeline.md`.
- No database migration: the reason lives in the session's existing error text, like the no-documents reason.
