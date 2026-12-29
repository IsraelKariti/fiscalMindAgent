## Why

The page of a person (`#/permissions/<userId>`) shows every admin permission as a row with a name, one sentence and a switch. A full admin who gives access must read the sentence and remember what the screen, the tab or the button looks like. He cannot see what he gives.

The owner wants to see it: a copy of the real app with fictional data, where he opens a tab, sees what is in it, chooses the real thing by pressing it, and gives the permission with one button above the copy. The look was agreed in a mock-up (https://claude.ai/artifact/JvFqJQWrihQhPcVqtfaADK).

## What Changes

- The person page shows a **sample of the app**: the real admin dashboard, with its real tab row and its real screens, filled with fictional data (fictional accountants, clients, messages, costs). It replaces the boxes of switch rows.
- A tab of the sample is the permission of that screen. A press on a tab only opens it, so the owner sees what the screen holds.
- A bar **above** the tab row names the open screen, or the part that was pressed, and has one switch: on when the person holds it. This switch is the only thing that gives or takes a permission the sample draws. The bar is never between the tab row and the screen.
- Every button or part of a screen that a permission controls can be chosen: a press makes the bar speak of its permission, changes no permission, and does not run the action.
- A permission the person holds keeps its real look and gets a frame in the purple of the app. A permission he does not hold is grey with a broken line (in the real app he would not see it). The open tab gets a green frame. The tabs use the same two marks.
- A line shows the sentence of the permission under the pointer, and which permissions go on with it.
- A switch above the sample moves between the admin dashboard and the account of a fictional accountant, so the "view as" permission, the reading permissions and the workspace actions are given the same way.
- A permission with nothing to show (the four analysis data permissions, and any permission the sample does not draw yet) stays a row with a switch. Two tabs next to the two tabs of the sample show these rows as cards in place of the sample: "הרשאות ניתוח" for the analysis data permissions and "הרשאות אחרות" for the rest.
- The rules of the page do not change: a permission switches on the permissions it needs and off the ones that need it, every change is saved at once, the warning dialog and the three access level buttons stay, a full admin is shown as holding everything, and a person who only holds the permissions screen sees the marks and changes nothing.
- The sample is the app's own screens with fictional data, not drawings made by hand, so it keeps looking like the real app when a screen changes.

Nothing changes on the server: the list of permissions, its keys, the stored rows, the guards of the routes, the audit rows and the "view as" map stay as they are.

## Capabilities

### New Capabilities
- `permission-sample-app`: the sample of the app on the person page: what it shows, that its data is fictional and never comes from the server, the marks of a held and a not held permission, the bar above the tab row, the parts that are controls, the account of a fictional accountant, and the rule that every permission is either a part of the sample or a row of the box.

### Modified Capabilities
- `user-permissions`: the requirement "A full admin changes a person's access on the person's page" no longer shows every permission as a row in a group box. It shows the sample app, and one box of rows for the permissions the sample does not draw.

## Impact

- `web/src/components/admin/AdminPerson.tsx`: the group boxes go; the sample frame, the bar, the place switch and the one box of rows come.
- A new sample mode of the web app (`web/src/sample/`): fictional data per screen, and a transport that answers from it and sends nothing.
- `web/src/api.ts`: one seam so that sample mode answers requests without the network and opens no live stream.
- `web/src/agents/ApiContext.tsx` and about 40 screen files (114 `can(...)` / `canAny(...)` uses): an element that a permission shows or hides is wrapped in one shared component, so the sample can mark it and catch its press. In the normal app the behavior is the same as today.
- `web/src/main.tsx` / `web/src/App.tsx`: the entry of sample mode.
- `web/src/i18n.tsx`, `web/src/styles.css`: the new texts and the two marks.
- `tests/`: a test of the list of drawn permissions, and a browser walk over the sample.
- `docs/agents.md` ("Admin permissions") and `CLAUDE.md`: the rule for a new control.
- No migration, no new route, no new dependency.
