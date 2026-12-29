## Context

See proposal.md for the reason. Today `AdminPerson.tsx` draws the access level card with `AccessLevelSwitch` (a segmented control with a sliding thumb on the pressed choice). `levelOf` (`permissionSwitches.ts`) says which choice describes the person, or null. `chooseLevel` builds the new access and opens the warning dialog; `apply` saves the whole set with `PUT /api/admin/users/:userId/permissions`. The "add person" card of `AdminPermissions.tsx` uses the same `AccessLevelSwitch` for the starting level of a new person.

The server knows two things only: the full admin level (`users.is_admin`) and the list of rows. "No access" and "sees everything, changes nothing" are sets of rows, built on the client from `catalog.preset`.

## Goals / Non-Goals

**Goals:**
- The card shows three plain buttons with no pressed state.
- Each button keeps the behavior of the choice it replaces: dialog, then one save of the whole set.

**Non-Goals:**
- No change of the server, the audit entries or the alerts.
- No change of the "add person" card: its switch stays.
- No change of what the full admin level is. It stays a level of its own, with its rows locked.

## Decisions

**1. Three buttons in `AdminPerson.tsx`, the switch component stays for the add card.**
The card draws three `btn btn-ghost` buttons in a row (`.person-level`, with a gap, wrapping on a narrow screen), in the order of `ACCESS_LEVELS`. `AccessLevelSwitch.tsx` is not changed and not removed: the add card still uses it.
Alternative: give `AccessLevelSwitch` a "no pressed state" mode. Refused: a switch with no state is a row of buttons, and one component with two looks is harder to read than three buttons.

**2. `chooseLevel`, the dialog and `apply` stay as they are.**
A button calls `chooseLevel(key)`. The dialog texts (`personConfirmLevel`, the list of rows that go off, "stops being a full admin") already describe an action, so they stay.

**3. A button that changes nothing is disabled.**
`levelOf(fullAdmin, held, catalog.preset)` still answers which of the three the person holds now. The button of that key is `disabled`, with a tooltip that says the person already holds this access. It is dimmed like any disabled button, not marked as chosen.
Alternative: leave it pressable and save the same set again. Refused: it opens a warning dialog for nothing and writes an audit entry with no change.

**4. The full admin level stays locked rows plus a line of text.**
After "full admin" the rows show all on and are disabled, and the line `personFullRowsHint` says so, as today. The way out of the full level is one of the other two buttons, as today.
Alternative: let a full admin's rows be switched, and treat switching one off as "take the full level away and keep the other rows". Refused for this change: the full level holds rights that are no row (changing permissions, adding a person), so "every row on" is not the full level, and one click on one row would take those rights away.

**5. Texts.**
The names of the three buttons stay (`personLevelOption`). The card title changes from "access level" to a title that names the action: "קביעת כל ההרשאות בבת אחת". The description line stays. `personLevelCustom` ("chosen one by one") is deleted with its line. One new text: the tooltip of the button that changes nothing.

**6. The blocked "full admin" button.**
For a person with an activated accountant account the button is `disabled` with the tooltip `personFullBlockedByAccountant`, and the same line stays under the buttons, as today.

## Risks / Trade-offs

- [With no pressed choice the page no longer says "this person is exactly on the preset"] → The boxes of the groups already say in words whether all, some or none of their rows are on, and the full level has its own line.
- [A disabled button with no visible reason can look broken] → The tooltip gives the reason, and for the accountant case the reason is also a line under the buttons.
