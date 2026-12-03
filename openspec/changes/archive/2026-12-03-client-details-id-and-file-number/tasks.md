## 1. Data and formatting

- [x] 1.1 Add `id_number?: string` to `ClientAgentFields` in `web/src/api.ts` with a one-line comment; verify `npm run typecheck` passes
- [x] 1.2 Add a display helper for the ID number to `web/src/format.ts` (digits only, pad to 9, longer values unchanged, empty string when no digit); verify with a new `tests/idNumberDisplay.test.ts` covering "066201234", "66201234", "06620-1234", a 10-digit value, "" and undefined, and add the test file to the `test` script in `package.json`

## 2. Details tab chips

- [x] 2.1 Add the two labels to `web/src/i18n.tsx` (ID number chip text and label; file number label, reusing `fileNumberChip` for the chip text); verify `npm run typecheck` passes
- [x] 2.2 Add an ID-card icon and a folder icon to the `icons` map in `web/src/components/ClientHeader.tsx`, in the same stroke style as the existing ones; verify they render at the same size as the phone icon
- [x] 2.3 Render the ID chip and the file number chip in the meta chips row of `ClientHeader.tsx`, after the phone chip, each only when its value is non-empty; verify in the browser that a client with both numbers shows two chips with the full values and a client with neither shows none

## 3. Checks

- [x] 3.1 Run `npm run typecheck` and `npm test`; verify both pass
- [x] 3.2 Open the details tab as the accountant and as an admin viewing as the accountant; verify the chips match the client's monday row, an 8-digit stored ID shows with its leading zero, and the edit form has no field for either number
