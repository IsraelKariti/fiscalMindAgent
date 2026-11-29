## 1. Runner: remove the tax-certificate search

- [x] 1.1 In `src/browserRunner/migdal.ts` delete `runTaxCertificate`, `TAX_CERTIFICATE_LABEL`, `classifyTaxCertificateProduct` and the call after the four rounds in `downloadDocuments`; verify `grep -n -i "certificate\|אישור מס" src/browserRunner/migdal.ts` prints nothing
- [x] 1.2 In the same file, word the no-documents error as "no annual report" only and drop the "Tax certificate (seen live 2026-11-28)" lines of the header note; keep `searchAndCapture` and `watchListRoundTrip` as the annual rounds use them; verify `npm run typecheck` passes with no unused-symbol error

## 2. Provider wording

- [x] 2.1 In `src/agents/declarationOfCapital/documentFetch/providers.ts` delete `migdalHasTaxCertificate` and its three uses, so the WhatsApp line, the email subject and the email body always say annual reports; verify by reading the three functions: no `withCertificate` remains
- [x] 2.2 Change both Migdal `documentDescriptionHe` values to name the full and the short annual report only, and update the comment above `migdalSpec`; verify `grep -n "אישור מס" src/agents/declarationOfCapital/documentFetch/providers.ts` shows no Migdal line

## 3. Tests and docs

- [x] 3.1 In `tests/migdalSelect.test.ts` remove the `migdal tax certificate` tests and the `classifyTaxCertificateProduct` import; add one test that both Migdal descriptions do not hold "אישור מס" and one that a two-file delivery says "2 דוחות שנתיים"; verify `npm test` passes
- [x] 3.2 Check `docs/agents.md` (the `migdal` paragraph) and `docs/pipeline.md` still describe four rounds and no tax-certificate step; fix any line that says otherwise; verify by grep for "אישור מס" near "migdal"
- [x] 3.3 Run `npm run typecheck` and `npm test`; verify both pass

## 4. Live check (owner)

- [ ] 4.1 After the sandbox deploy, run a Migdal fetch for one client (or `scripts/migdalFetchSmoke.ts <id> 2025`); verify the session ends as delivered with annual reports only and the evidence gallery has no step named `migdal-08-tax-*`
