## Context

See proposal.md for the motivation.

Observed in the code:

- The details tab's header card is `ClientHeader.tsx`. Its meta chips row (`.client-meta`) already renders one `MetaChip` per stored fact (phone, tax advisor, start date, due date).
- The kickoff and the admin test form store both numbers on the client row: `agent_fields.id_number` and `agent_fields.file_number`.
- The workspace API returns the client row whole, so both values already reach the browser. The client list already reads `agent_fields.file_number` for its row chip. `id_number` is only missing from the `ClientAgentFields` type.
- The stored ID is the raw monday cell, which often lacks the leading zero. The server pads it at use time (`normalizeIdNumber` in `verifyChecks.ts`).

## Goals / Non-Goals

**Goals:**
- Two read-only chips on the details tab, built from data the page already has.

**Non-Goals:**
- Editing either number in the workspace. They come from the monday board.
- Showing an ID that exists only in the encrypted website-login table (`client_portal_credentials`). That would need a server change and would send a decrypted secret to the browser.
- Showing the spouse's ID.
- Changing the file number chip in the client list.

## Decisions

**Read the ID from `agent_fields.id_number` only.**
Every declaration client gets its ID from the CRM card at kickoff, so this covers the real cases with no server work. Alternative considered: a server endpoint that resolves the ID in the same order as `clientIdNumber` (login table first). Rejected: more code and a decrypted value on the wire, for a case that does not occur for this agent type.

**Pad the ID to 9 digits in the web code.**
A small pure helper in `web/src/format.ts` (digits only, strip leading zeros, pad to 9, leave longer values as they are, empty when no digit) mirrors the server's `normalizeIdNumber`. Alternative considered: importing the server function. Rejected: `verifyChecks.ts` pulls server-only modules into the web bundle. The helper is covered by a unit test in `tests/`, the same way `tests/clientDot.test.ts` covers other `format.ts` helpers.

**Show the ID in full, not masked.**
The accountant needs the whole number to file the declaration and already holds it on the board. Masking (as the audit trail does) would defeat the purpose. The viewers who see it are the same ones who already see the client's documents.

**Chip order: phone, ID number, file number, then the existing chips.**
The identifying facts sit together at the start of the row. Each chip uses the existing `MetaChip`, with an ID-card icon and a folder icon added to the local `icons` map, and a tooltip of "label: value".

**Chip text carries a short label.**
The value alone is a bare number and two bare numbers side by side are ambiguous, so the chip text is `ת"ז 066201234` and `תיק 2024-4471`. The file number reuses the existing `fileNumberChip` wording from the client list.

## Risks / Trade-offs

- [The stored ID could be a wrong value typed on the board] → The chip shows what is stored; the document checks already flag a mismatch. No extra validation here.
- [The web helper and the server's `normalizeIdNumber` could drift] → Same rule, both unit-tested; the helper's test uses the same cases.
