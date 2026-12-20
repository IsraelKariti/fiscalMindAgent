## Why

The Harel website download files a provident fund (קופת גמל) account under a study fund (קרן השתלמות) item. The check of the file then fails, because the file really is not a study fund document.

Seen in production on 2026-12-15 (step `fd86fa0f-25de-4331-8f5f-4080653c30e9`):

- The client's list held a Harel provident fund item.
- The download brought 3 files, all of account 167211295, a provident fund.
- The platform created a new item "אישור יתרת קרן השתלמות ליום 31.12.2025 — הראל" and attached the 3 files to it.
- `verify_extraction` failed `expected_type` on all 3 files: "אישור מס להצהרת הון עבור קופת גמל … לא קרן השתלמות".
- The provident fund item the client really has stayed without a file.

The cause: the Harel reports page has one group, "גמל והשתלמות", for both products. The download marks every file of that group as a study fund (`SECTOR_OF_KIND` in `src/browserRunner/harel.ts`). The page's table has no column that says which product an account is.

## What Changes

- For every Harel file that comes from the "גמל והשתלמות" group, the platform reads the product from the file itself, before it chooses the item. It uses the existing `file_classification` call for this.
- The product is decided per account: when one file of an account shows the product, every file of that account gets it.
- A provident fund account is then handled as the Harel pension / provident kind (`pension_annual`): its files go to the client's Harel provident fund item, or a new item of the type "קופת גמל / פנסיה" is created when the list has none.
- A study fund account is handled as today.
- When the product of an account cannot be read (the call fails, or the answer is another document type), the files are handled as today. The delivery never fails because of this read.
- The trace gets one new step that shows, per account, which product was read and from which file.
- The Harel download returns the account number of each file as its own field, so the worker can group files by account.

Not in this change:

- The other sites. Phoenix, Menora and Altshuler Shaham also map a shared "גמל" group to the study fund. They need the same treatment, in a later change. The new step is written so a site can turn it on.
- The refusal of the planner's `tie_file` for a downloaded file (`company_unidentified_no_client_quote`). A downloaded file has no stored company, so code cannot compare companies. This is a separate rule of the `unlisted-files` capability, and it is needed less once the file lands under the right item.
- The wording of the client messages. A provident fund keeps the product word of the pension kind ("הפנסיה"), as the pension kind does today.
- A repair of items that past downloads created wrongly.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `harel-fetch`: new requirements. The product of an account in the "גמל והשתלמות" group is read from its files, the files are filed under the item of that product, and the trace shows the read.

## Impact

- `src/browserRunner/harel.ts`, `src/browserRunner/providerTypes.ts`, `src/browserRunner/protocol.ts`: the account number as a field of a downloaded document; the runner protocol version goes up.
- `src/agents/declarationOfCapital/documentFetch/`: `types.ts`, `fetchClient.ts` (the new field), `providers.ts` (Harel turns the read on), `deliver.ts` (the read runs before the items are chosen), one new file for the read itself.
- `src/agents/declarationOfCapital/analyzeFile.ts` is called as is. No prompt or schema change.
- Cost: one `file_classification` call per Harel account of that group, more only when the first file gives no answer.
- The delivery waits for these calls before it sends the WhatsApp confirmation (a few seconds).
- New audit action in the trace; `docs/agents.md` and `docs/pipeline.md` get the new step; one new test file in the `npm test` list.
- No database migration. No new dependency.
