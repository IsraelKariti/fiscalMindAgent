## Context

See proposal.md for the incident. The code already has one "failed, but with a known reason" outcome, and this change copies its path end to end:

- the browser runner throws `NoDocumentsOnSiteError` (`src/browserRunner/providerTypes.ts`);
- `server.ts` · `failureBody` adds `code: 'no_documents'` to the 502 body;
- the worker's `fetchClient.ts` · `errorFrom` turns that code into its own `NoDocumentsOnSiteError`, whose message starts with `NO_DOCUMENTS_ERROR_PREFIX` (`documentFetch/types.ts`);
- `runner.ts` stores the message as the session's error and sends a dedicated canned message;
- `flow.ts` · `promptStateFor` reads the prefix and answers the prompt state `failed_no_documents`;
- `prompt.ts` · `documentFetchStateGuidance` holds the state's Hebrew guidance, `decisionSchema.ts` · `allowedDocumentFetchActions` its allowed actions;
- `siteAccessReport.ts` reads the same prefix for health and the last outcome.

The login phone number is always `client.wa_phone` (`providers.ts`, every provider's credentials function). There is no stored second number.

Altshuler's login (`altshulerShaham.ts` · `startLogin`) clicks submit and then only waits for a URL that contains `verify-otp`. The refusal dialog is an Angular Material dialog, `.error-modal-container`, the same container the wrong-code dialog uses on the code page (handled in `submitOtp`).

## Goals / Non-Goals

**Goals:**
- One new reason, carried along the existing no-documents path, with no new table or column.
- A code guard, not only prompt text, against repeating the refused login.

**Non-Goals:**
- A login with a phone number other than the WhatsApp number.
- Detecting the same refusal on the other six sites. Each site's message must be seen live before it is coded; the shared parts (error, code, prefix, state, message) are ready for them.
- Changing how generic login failures are retried.

## Decisions

**1. Race the code page against the dialog.** After the submit click, `startLogin` waits for whichever comes first: the `verify-otp` URL, or `.error-modal-container` becoming visible. When the dialog wins, the code reads its text. Text that contains `אין התאמה בנתונים` throws the new `LoginDetailsMismatchError`; any other text throws a plain error that includes the dialog's text (today that text is lost). Alternative: keep the 30 s wait and inspect the page only after the timeout. Rejected: it keeps the client waiting 30 s for an answer the site gave in one second.

**2. The reason travels as an error code plus a message prefix.** `failureBody` adds `code: 'details_mismatch'`; `errorFrom` builds the worker's `LoginDetailsMismatchError` with `DETAILS_MISMATCH_ERROR_PREFIX` ("the site refused the login details") at the start of its message. The session's `error` column stores it, as it stores the no-documents text. Alternative: a new session status or a reason column. Rejected: a migration for something the existing column already carries, and a second pattern beside the no-documents one.

**3. `RUNNER_PROTOCOL_VERSION` goes from 4 to 5.** The body gains a code the worker acts on. An old runner image would report the refusal as a generic failure without anyone noticing; the handshake makes the mismatch loud. The deploy already builds the runner image per commit.

**4. One shared canned message, built from the site name.** `spec.messages` holds per-provider literal strings (seven copies of each). The new text differs only by the site name, so it is one function over `siteNameHe` in `providers.ts`, used by `runner.ts` when the login error is a `LoginDetailsMismatchError`. Text: "האתר של {site} לא זיהה את מספר תעודת הזהות יחד עם מספר הטלפון הזה, ולכן לא נשלח קוד." The planner run that follows (`replanAfterFetchEnd`, unchanged) asks the questions.

**5. New prompt state `failed_details_mismatch`, allowed action `client_agreed` only.** `promptStateFor` answers it from the prefix. `allowedDocumentFetchActions` returns `['client_agreed']` when available (no `start_login`, no `cancel`: nothing is in flight). A new attempt therefore takes two planner runs with a client message between them: agreement creates a fresh session at `wa_intro_sent`, whose state allows `start_login`. This is the code guard against the loop of 2026-12-01. Alternative: keep `start_login` allowed and rely on the guidance text. Rejected: the three repeated logins happened under guidance that already said "when suitable".

**6. Guidance text (Hebrew, in `documentFetchStateGuidance`).** It says: the site did not recognise the client's ID number with the phone number we have (the WhatsApp number); the client was already told; a new attempt with the same details ends the same way; ask whether the client has an account at the company and whether the company has another phone number for them; when it has another number, ask the client to send the document themselves, because the login works only with the WhatsApp number; choose `client_agreed` only when the client says something changed (for example they updated their number at the company) and asks to try again.

**7. Site health.** `siteAccessReport.ts`: the helper that treats a no-documents failure as a success also accepts the new prefix; `outcomeOf` answers a new `details_mismatch` outcome; the web type and the Hebrew label follow.

## Risks / Trade-offs

- [Altshuler changes the dialog's wording] → the login falls back to a generic failure whose error now includes the dialog text, so the change is visible in the trace and the site-access screen.
- [The dialog also appears for a blocked or throttled login with the same wording] → the client is asked about their details when the cause is on the site's side. Accepted: the wording is the only signal the site gives, and the trace keeps the screenshot.
- [The client's agreement is recorded too easily and the loop returns at half speed] → each new attempt still needs a new client message; the guidance limits `client_agreed` to a stated change.

## Migration Plan

No data migration. Worker and runner image deploy together (protocol 5). Sessions that failed before the deploy keep their generic error text and the generic state.
