## Why

On the page of one person the access level is drawn as one switch of three choices, and the switch shows a pressed choice. That reads as "the person is in one of three states", which is not true: the rows of the page can be switched to any combination, and for most combinations the switch shows nothing pressed. The owner asked for three buttons instead: each one is an action that sets all the rows of the page at once.

## What Changes

- The page of one person (`#/permissions/<userId>`) shows three separate buttons in place of the switch: "no access", "sees everything, changes nothing" and "full admin".
- A button is an action, not a state: no button is drawn as pressed or chosen, whatever the person holds.
- Pressing a button does what choosing on the switch does today: it asks first in the warning dialog, then sets every row of the page at once and saves.
- A button that would change nothing is not pressable (for example "no access" for a person with every row off).
- The line "the permissions of the person were chosen one by one" goes away: with no pressed choice there is nothing to explain.
- Kept as today: the full admin level is a level of its own (its rows are shown all on and locked, and the page says so in words), the "full admin" button is not pressable for a person with an active accountant account (with the line that says why), and only a full admin changes anything.
- The "add person" card of the permissions list keeps its switch: there the admin picks one starting level for a new person, which is a real choice of one.
- No server change, no new route, no migration.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `user-permissions`: the requirement "A full admin changes a person's access on the person's page" names three access level buttons that set all the rows, in place of one access level switch that shows a pressed choice.

## Impact

- `web/src/components/admin/AdminPerson.tsx`: the access level card.
- `web/src/i18n.tsx`: the texts of that card.
- `web/src/styles.css`: the row of three buttons.
- `docs/agents.md`: the paragraph on the page of the person.
- `openspec/specs/user-permissions/spec.md` (at archive).
- Not touched: `AccessLevelSwitch.tsx` and the "add person" card (`AdminPermissions.tsx`), `permissionSwitches.ts`, the server (`adminAccess.ts`, `accessRules.ts`), the audit entries and the alerts.
