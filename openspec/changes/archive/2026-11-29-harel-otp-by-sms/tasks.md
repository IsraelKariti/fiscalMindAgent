## 1. Worker-side Harel spec

- [x] 1.1 Add `tests/harelSpec.test.ts` (same shape as `tests/meitavSpec.test.ts`): `otpChannel` is `'sms'`, `messages.otpSent` and `messages.otpRejected` mention SMS and contain neither "אימייל" nor "מייל". Verify the test fails before the next task.
- [x] 1.2 In `src/agents/declarationOfCapital/documentFetch/providers.ts` set `harelSpec.otpChannel` to `'sms'`, reword `messages.otpSent` and `messages.otpRejected` to name SMS (follow the Phoenix/Meitav wording), and update the two comments that say "email". Verify `tests/harelSpec.test.ts` passes.

## 2. Runner login

- [x] 2.1 In `src/browserRunner/harel.ts` `startLogin`, select and confirm `#otp-channel-sms` instead of `#otp-channel-email`: keep the same three attempts (check, label click, DOM click) and the abort when the radio is still not checked; the abort message and the debug screenshot name say SMS. Update the header comment (step 1) and the inline comment. Verify with `npm run typecheck` and by reading the diff: no reference to `#otp-channel-email` remains except the comment that names the other radio.

## 3. Docs and checks

- [x] 3.1 In `docs/agents.md` change the Harel line from "email-OTP login" to "SMS-OTP login". Verify with a grep that no Harel text in `docs/` or `src/` says the code comes by email.
- [x] 3.2 Run `npm run typecheck` and `npm test`; both pass.
- [ ] 3.3 Live check (owner): start a Harel fetch for a test client and confirm the code arrives by SMS and the WhatsApp message says SMS. Harel has no mock site, so this is the only end-to-end check.
