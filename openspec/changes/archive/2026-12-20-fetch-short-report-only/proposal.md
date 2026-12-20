## Why

When the platform downloads a client's fund documents from a fund site, it brings two annual reports per product on most sites: the detailed (full) report and the shortened report. The owner's finding (2026-12-20, seen on Meitav): the detailed report is useless. The balance and the "אישור מס להצהרת הון" section sit in the shortened report. The detailed report only adds a second file per product that is read, checked and shown for nothing.

## What Changes

- The website download never takes the detailed (full) annual report, on any fund site. It takes the shortened annual report (and a stand-alone tax certificate where a site lists one, as today).
- **Meitav**: from each product card only "דוח שנתי מקוצר דצמבר <year>" is taken. "דוח שנתי מפורט דצמבר <year>" is skipped.
- **Migdal**: the two "דוח שנתי" (full report) searches are removed. The fetch runs two searches: "דוח שנתי מקוצר" for פנסיה and for השתלמות.
- **Phoenix**: a row whose report name holds the word "מפורט" or "מלא" is skipped (seen names: "דוח מפורט לשנת <year>", "דוח שנתי מלא <year>"). Every other annual row of the year is still taken.
- **Harel**: a row whose report type is "דוחות תקופתיים" (Harel's name for the full annual report) is skipped. "דוח תקופתי מקוצר" and "אישור מס דוח שנתי מקוצר" rows are still taken. This is an assumption about Harel's naming, to be confirmed by the owner.
- **Altshuler Shaham, Menora Mivtachim**: no change. Both already take the shortened report only. The tax authority (form 106) is not a fund and is untouched.
- A product whose only annual report for the year is the detailed one delivers nothing for that product. When nothing at all is left, the session ends with the existing "no documents on the site" outcome.
- The descriptions the agent reads for the Migdal and Meitav downloads name the shortened annual report only.
- A file the client uploads by hand is not affected: the existing rule (a detailed report without the certificate section is not enough; the agent asks for the shortened one) stays as is.
- No database change. Detailed reports already downloaded for existing clients stay where they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-fetch`: new shared rule — a website download never takes the detailed annual report of a fund.
- `meitav-fetch`: only the short annual report of each product card is taken.
- `migdal-fetch`: two searches (short report × two products) instead of four; texts and descriptions name the short report only.
- `phoenix-fetch`: rows named as a detailed or full report are skipped.
- `harel-fetch`: rows of the report type "דוחות תקופתיים" are skipped.

## Impact

- Browser runner: `src/browserRunner/meitav.ts`, `migdal.ts`, `phoenix.ts`, `harel.ts`, and one new shared pure function for the report-name check.
- Worker side: `src/agents/declarationOfCapital/documentFetch/providers.ts` (Migdal and Meitav document descriptions, comments) and the mock client in `fetchClient.ts` (mock deliveries mirror the new rule).
- Both agent types use the same download code, so the annual-report agent gets the same change.
- Tests: `tests/meitavSelect.test.ts`, `meitavSpec.test.ts`, `migdalSelect.test.ts`, `phoenixSelect.test.ts`, `harelSpec.test.ts`, `fetchedRows.test.ts`, plus a new test for the shared name check. Prompt fixtures change only if a provider description is pinned in them.
- Docs: the fetch providers section of `docs/agents.md`.
- The runner's HTTP contract does not change, so `RUNNER_PROTOCOL_VERSION` stays. The runner image is rebuilt by the normal deploy.
- No migration, no new env var, no LLM prompt or schema change, so no evals run is needed.
