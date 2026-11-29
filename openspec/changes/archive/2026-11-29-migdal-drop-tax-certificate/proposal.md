## Why

The Migdal fetch searches the report type "אישור מס" after the annual reports and delivers what it finds as a file of its own. The owner's rule (2026-11-29): the tax certificate is a paragraph inside the short annual report ("דוח שנתי מקוצר"), not a document or a file of its own, so that search must not exist.

The search also broke a production fetch on 2026-11-29 (session `71652aed`). The site showed the certificate, but the fetch waited for a network call that this report type does not make, gave up after 30 seconds, and the annual reports it had already found were lost with it.

## What Changes

- **BREAKING** The Migdal fetch no longer selects the report type "אישור מס". It ends after the four annual-report rounds (full and short report, each for the pension and for the study fund).
- A Migdal fetch never delivers a file titled "אישור מס …". The short annual report is the file that carries the tax certificate.
- The client wording after a Migdal fetch always says annual reports ("דוח שנתי" / "דוחות שנתיים"). The "documents" wording that existed only for a delivery with a tax certificate is removed.
- The description of the two Migdal document types names the full annual report and the short annual report only.
- The "no documents on the site" outcome depends on the four annual-report rounds only.
- Unchanged: the login, the four rounds, the year rule with the "כל השנים" fallback, the title check, the row creation at delivery.

Not in this change: a fetch that fails in a late round still loses the files of the earlier rounds. With the tax-certificate step gone, the case that showed it no longer happens; a general rule for partial deliveries would be its own change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `migdal-fetch`: the requirement "Migdal tax certificates are taken for the pension and the study fund" is removed; the rounds requirement states that "אישור מס" is never searched; the delivery-wording requirement drops the tax-certificate wording and scenario.

## Impact

- `src/browserRunner/migdal.ts`: the tax-certificate step, its label constant, its product sorting, the header notes about it and the "or tax certificate" part of the no-documents error.
- `src/agents/declarationOfCapital/documentFetch/providers.ts`: the Migdal document descriptions and the certificate branch of the WhatsApp line, the email subject and the email body.
- `tests/migdalSelect.test.ts`: the tax-certificate tests go; the wording tests assert annual reports only.
- No database change, no API change, no web change. The runner's HTTP contract is unchanged, so `RUNNER_PROTOCOL_VERSION` stays as it is.
- Files a past fetch already delivered under an "אישור מס …" title stay where they are.
