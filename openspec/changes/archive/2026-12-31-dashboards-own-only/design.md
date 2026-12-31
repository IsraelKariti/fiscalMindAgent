## Context

See `proposal.md` for the reason. What the code does today:

- The permission list (`src/api/permissions/catalog.ts`) holds four dashboard rows: `screen.dashboards`, `dashboards.create`, `dashboards.edit`, `dashboards.delete`. The comment above them says each action covers every dashboard, whoever created it.
- The table `dashboards` (migration 120) already stores the creator: `created_by` is the user id, and it becomes NULL when the account of the creator is removed. `created_by_label` keeps his name for the card.
- Replace and fetch are push routes behind a ticket (`src/api/dashboardPush.ts`, `requirePushTicket('dashboards.edit')`). Delete is an admin route behind the cookie (`src/api/router.ts`, `requirePermission('dashboards.delete')`). None of them reads `created_by`.
- The card reply (`cardOf` in `src/api/dashboardsAdmin.ts`) holds the name of the creator and not his id, so the screen cannot tell whether the viewer is the creator.
- A stored permission row whose key is not in the list is already ignored when a person's access is loaded (`isPermissionKey` in `src/api/permissions/access.ts`).
- Both guards write the request to the audit trail before the handler runs, so a refusal that the handler gives is already audited.

Constraints: permission keys are stored and are never renamed; the push routes keep `requirePushTicket('<key>')` as their first handler; the isolation of a dashboard is not touched.

## Goals / Non-Goals

**Goals:**

- One rule, in one place, for "may this person change this dashboard", used by the replace, by the delete and by the screen.
- A limited admin can never replace or delete the dashboard of another person, whatever rows he holds.
- The page of a person shows two dashboard permissions in place of four.

**Non-Goals:**

- No way to hand a dashboard over to another person, and no shared ownership. A full admin changes the dashboard of another person when that is needed.
- No private dashboards: every person with `screen.dashboards` still sees every dashboard.
- No change of the frame policies, of the bridge that reads live numbers, or of the push ticket itself.
- The skill still deletes nothing.

## Decisions

### 1. The creator is `dashboards.created_by`, and one function decides

A new single-purpose function, `mayChangeDashboard(viewer, dashboard)` in `src/dashboards/mayChangeDashboard.ts`, returns true when:

- the viewer is a full admin, or
- the viewer is a limited admin who holds `dashboards.create` and `dashboard.created_by` is his user id.

A dashboard with `created_by` NULL (the creator's account was removed) is changed by a full admin only.

The replace route, the delete route and the card reply all call this function. No screen and no route repeats the rule.

*Alternative considered:* a `WHERE created_by = $n` inside the UPDATE and the DELETE. Rejected: the server could not tell "no such dashboard" from "not yours" without a second query, and the rule would be written twice in SQL and once more for the screen.

### 2. `dashboards.create` keeps its key and gets new Hebrew texts

The key is stored, so it stays. Its row in the list changes only its texts:

- name: `יצירה ושינוי של דשבורדים משלו`
- line: `מעלה דשבורד חדש: קובץ HTML שנבנה עם Claude Code. מחליף ומוחק רק דשבורדים שהוא עצמו יצר, ולא דשבורד של אדם אחר. הדשבורד מוצג לכל מי שרואה את מסך הדשבורדים.`

*Alternative considered:* a new key such as `dashboards.own`. Rejected: it is a rename of a stored key, and people who hold `dashboards.create` would lose it.

### 3. `dashboards.edit` and `dashboards.delete` are removed, not kept as "every dashboard" rows

The owner wants only a full admin to change the dashboard of another person. So the two rows are taken out of the list, and nothing replaces them.

A new migration (the next free number after 120) deletes the stored rows of the two keys from `user_permissions`. The rows are already ignored without it; the migration keeps the table free of keys the code does not know.

*Alternative considered:* keep the two rows with the meaning "also of other people", for a trusted limited admin. Rejected: the owner said such a right belongs to a full admin only, and two more switches on the page of a person are what this change removes.

### 4. The creator must still hold `dashboards.create`

A person whose `dashboards.create` was switched off can no longer replace or delete his own dashboards. His dashboards stay on the tab.

*Alternative considered:* a creator always changes his own dashboards. Rejected: switching the permission off must stop the person, as it does for every other action, and a ticket he got before must stop working for a replace too.

### 5. Fetching a stored file needs `dashboards.create`, for every dashboard

A person with `screen.dashboards` already sees everything the creator wrote in a dashboard (the line of that permission says so). So the stored file is no secret from him, and a person who builds dashboards may fetch the file of every dashboard. This lets him ask Claude Code for "a dashboard like that one, with one more chart", which is pushed as a new dashboard of his own.

*Alternative considered:* fetch only his own. Rejected: it hides nothing, and it blocks the copy.

### 6. The guards and the new refusal

- `PUT /api/dashboard-push/:id` and `GET /api/dashboard-push/:id` start with `requirePushTicket('dashboards.create')`. The type of the key of `requirePushTicket` becomes the one key.
- `DELETE /api/admin/dashboards/:id` and `POST /api/admin/dashboards/push-ticket` are guarded by `requirePermission('dashboards.create')`.
- The handler of the replace and the handler of the delete read the card of the dashboard, answer `not_found` (404) when there is none, then call `mayChangeDashboard`, and answer the new refusal when it says no.
- The new refusal has the code `not_creator`, status 403, and the text "Another person created this dashboard. Only its creator and the owner of the platform can change or delete it." It joins `PUSH_REFUSALS`, and the delete route answers the same code and text.
- In the replace, the file is still taken out of the request before anything answers, so the audit trail never holds it. The audit trail gives every refused request its route as the target (`src/audit/adminAudit.ts`), so the handler writes the id and the name of the dashboard, and the refusal code, in the detail of the event before it refuses. The refused event so shows which dashboard it was, and the shared audit code does not change.

`not_found` comes before `not_creator`: every person who reaches these routes may see every dashboard, so the existence of a dashboard is no secret.

### 7. The screen learns the answer from the server

The card reply gets one yes/no, `canChange`, which is the answer of `mayChangeDashboard` for the signed-in person (the real one, also under "view as"). `DashboardCard` in `web/src/api.ts` gets the same field.

On the screen of a dashboard the control that copies the change request and the delete button are each wrapped in `<Gate permission="dashboards.create">` and are rendered only when `card.canChange` is true. The Gate stays because the sample of the app needs it to mark the two controls as places of `dashboards.create`.

*Alternative considered:* send the id of the creator and let the screen compare it with the viewer. Rejected: the rule would live in the screen too, and the screen would need the full admin case as well.

### 8. The sample of the app

- `web/src/sample/drawn/dashboards.ts` loses the entries of the two removed keys. `dashboards.create` keeps its entry on `#/dashboards`.
- The fictional dashboards get `canChange`: true for the two of the first fictional creator (one of them is the dashboard the sample opens), false for the one of the other creator. So the sample shows both cases: a dashboard with its two controls, and a dashboard of another person without them.
- A press on the change control or on the delete button of the fictional dashboard names `dashboards.create` in the bar above the sample.

## Risks / Trade-offs

- [A person who held only `dashboards.edit` or `dashboards.delete` loses all dashboard actions] → The owner gives him `dashboards.create` on his page. The platform has no real customer and few admins, so no automatic move of rows is written.
- [A dashboard of a person whose account was removed can be changed by a full admin only] → Intended. The full admin replaces it or deletes it.
- [A limited admin cannot fix a small mistake in a dashboard of a full admin] → Intended. He pushes a copy as a new dashboard of his own, or asks the full admin.
- [Two requests at the same moment: the check reads the card, then the replace writes] → The creator of a dashboard never changes, so the answer of the check cannot go stale between the two steps.
- [The skill that people already installed names the old permission] → `tests/dashboardsSkill.test.ts` fails until the skill names the new refusal; the owner sends the new zip (`npm run pack:skill`) to each person who has the old one. With the old skill a refused replace still ends safely: the skill tells Claude Code never to try another address.

## Migration Plan

1. The migration deletes the rows of `dashboards.edit` and `dashboards.delete`. It runs in the deploy flow of each environment; locally with `npm run db:migrate`.
2. The code and the migration ship together. Before the migration runs, the new code already ignores the two keys.
3. Rollback: put the old code back. The deleted rows do not come back; the owner switches them on again on the pages of the people who held them.
