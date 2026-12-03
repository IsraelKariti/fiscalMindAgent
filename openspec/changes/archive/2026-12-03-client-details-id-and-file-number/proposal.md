## Why

The client's details tab shows the phone, the tax advisor and the dates, but not the two numbers the office uses to identify the client: the ID number (ת"ז) and the office file number (מס' תיק). The file number shows only as a cut-off chip in the client list ("06620…"), and the ID number shows nowhere in the workspace, so the accountant has to open the monday board to read them.

## What Changes

- The details tab shows the client's ID number as a read-only chip among the client's meta chips, when one is stored.
- The details tab shows the office file number as a read-only chip in the same row, when one is stored.
- The ID number is shown in full and padded to 9 digits (a monday cell often drops the leading zero).
- Both chips are shown alike to the accountant, to a staff viewer and to an admin viewing as the accountant. Neither is editable in the workspace.
- No server change: both values are already part of the client the workspace loads.

## Capabilities

### New Capabilities
- `client-details-identifiers`: which identifying numbers of a client (ID number, office file number) the details tab shows, in what form, and to whom.

### Modified Capabilities

None. `client-search` (file number in the client list row) and `client-tax-advisor` (advisor chip) keep their requirements.

## Impact

- `web/src/components/ClientHeader.tsx`: two more chips in the meta chips row.
- `web/src/api.ts`: `id_number` added to the `ClientAgentFields` type.
- `web/src/format.ts`: a small helper that pads the stored ID to 9 digits for display, with a unit test under `tests/`.
- `web/src/i18n.tsx`: two labels (ID number, file number).
- No API, database or prompt change.
