## 1. The three buttons

- [x] 1.1 In `web/src/components/admin/AdminPerson.tsx` replace `AccessLevelSwitch` in the access level card with three `btn btn-ghost` buttons in the order of `ACCESS_LEVELS`, each calling `chooseLevel(key)`; none gets a pressed or active class. Verify: `npm run typecheck` passes and the file no longer imports `AccessLevelSwitch`.
- [x] 1.2 Disable a button when the page is not editable, when its key equals `levelOf(...)` (tooltip: the person already holds this access), and the "full admin" button when `person.accountant` (tooltip `personFullBlockedByAccountant`). Verify in the browser check of 3.1.
- [x] 1.3 Remove the "chosen one by one" line from the card; keep the full admin line, the accountant line and the "each switch is saved at once" line. Update the comments of `AdminPerson.tsx` and of `permissionSwitches.ts` that say "access level switch" for this page. Verify: `grep -n personLevelCustom web/src` finds nothing.

## 2. Texts and style

- [x] 2.1 In `web/src/i18n.tsx` change `personLevelTitle` to "קביעת כל ההרשאות בבת אחת", delete `personLevelCustom`, and add the tooltip text of a button that changes nothing. Verify: `npm run typecheck` passes.
- [x] 2.2 In `web/src/styles.css` give `.person-level` a gap between the buttons (it already wraps). Do not touch `.permission-level`: the add card still uses it. Verify in the browser check of 3.1 that the buttons sit in one row, right to left, with space between them.

## 3. Check and docs

- [x] 3.1 Check the page in a headless browser against the running dev stack, on a test person: no button looks pressed for a person with no rows, with the preset rows, and with hand-picked rows; the button that changes nothing is disabled; "sees everything, changes nothing" opens the dialog and, after the yes, the rows of the page show the preset; cancel saves nothing; for a person with an accountant account "full admin" is disabled with its line. Put the person back as he was.
- [x] 3.2 Verify the add card of `#/permissions` still shows its switch with a pressed choice, unchanged.
- [x] 3.3 Update the paragraph on the page of the person in `docs/agents.md` ("one access level switch of three choices" becomes three access level buttons, and `AccessLevelSwitch.tsx` is named for the add card only). Verify: `grep -n "access level switch" docs/agents.md` finds nothing for the person page.
- [x] 3.4 Run `npm run typecheck` and `node --import tsx --test tests/permissionSwitches.test.ts`; both pass. Commit per the Git workflow.
