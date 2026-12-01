## 1. Browser runner: report the refusal

- [x] 1.1 `src/browserRunner/providerTypes.ts`: add `LoginDetailsMismatchError` beside `NoDocumentsOnSiteError`; verify `npm run typecheck` passes
- [x] 1.2 `src/browserRunner/altshulerShaham.ts` · `startLogin`: after the submit click, race the `verify-otp` URL against `.error-modal-container`; dialog text with `אין התאמה בנתונים` throws `LoginDetailsMismatchError`, any other dialog throws an error that includes the dialog text (one small named function that reads and classifies the dialog; no named function inside a Playwright `evaluate` callback); verify with a unit test of the classifying function over the three texts (mismatch, other, empty)
- [x] 1.3 `src/browserRunner/server.ts` · `failureBody`: add `code: 'details_mismatch'` for the new error; `protocol.ts`: document the code and bump `RUNNER_PROTOCOL_VERSION` to 5; verify `tests/runnerEvidence.test.ts` still passes and a new assertion covers the code

## 2. Worker: carry and store the reason

- [x] 2.1 `documentFetch/types.ts`: add `DETAILS_MISMATCH_ERROR_PREFIX` and the worker's `LoginDetailsMismatchError` (extends `RunnerStepError`); `fetchClient.ts` · `errorFrom`: build it for `code === 'details_mismatch'`; verify with a unit test of `errorFrom`'s mapping (or the nearest existing fetch-client test)
- [x] 2.2 `documentFetch/providers.ts`: add the shared client message built from `siteNameHe` (design decision 4); `runner.ts` · `runStartLogin` catch: for the new error send that message instead of `spec.messages.loginFailed` (status, audit step, close and re-plan stay as they are); verify the stored error starts with the prefix and the `document_fetch.failed` step's `error` carries it (unit test of the message function + reading the code path)

## 3. Planner: state, guidance, guard

- [x] 3.1 `documentFetch/flow.ts`: add `failed_details_mismatch` to `DocumentFetchPromptState`; `promptStateFor` answers it from the prefix; verify with a unit test (failed + mismatch prefix, failed + no-documents prefix, failed + other text)
- [x] 3.2 `decisionSchema.ts` · `allowedDocumentFetchActions`: `failed_details_mismatch` → `['client_agreed']` when available, else `[]`; verify with a unit test that `start_login` is absent with and without a live WhatsApp window, and that the gate refuses a `start_login` sent in that state
- [x] 3.3 `prompt.ts` · `documentFetchStateGuidance`: add the Hebrew guidance of design decision 6; check `prompt.md`'s fixed fetch rules do not contradict it (adjust the `start_login` sentence only if they do); verify the prompt fixture tests pass and the fetch section of a built prompt shows the new guidance
- [x] 3.4 Add one planner eval case with the `add-eval-case` skill: Altshuler in `failed_details_mismatch`, the client asks "what happened?" → the run sends a message, `document_fetch_action` is null, the message asks about the account or the phone number; verify with `npm run evals` for the planner stage (`--models` as the harness requires)

## 4. Admin site-access screen

- [x] 4.1 `documentFetch/siteAccessReport.ts`: the mismatch prefix counts as a success for health; `outcomeOf` answers `details_mismatch`; verify with new cases in `tests/siteAccessReport.test.ts` (healthy badge, outcome value)
- [x] 4.2 `web/src/api.ts` (`SiteAccessOutcome`) and `web/src/i18n.tsx` (Hebrew label, for example "האתר לא זיהה את פרטי הלקוח"); verify the web type check passes and the card shows the label for a session with the mismatch error

## 5. Docs and whole-flow check

- [x] 5.1 `docs/pipeline.md` and `docs/agents.md`: add the new junction (login refused for mismatched details → reason → client message → planner state) with its named functions; verify the rows name functions that exist
- [x] 5.2 Run `npm run typecheck` and `npm test`; verify both pass
- [ ] 5.3 Live check (owner): start an Altshuler Shaham fetch for a client whose ID and phone the site does not know; verify the client gets the new message within seconds, the trace's failure step names the reason, the next planner message asks about the account or the phone number, and no second login starts
