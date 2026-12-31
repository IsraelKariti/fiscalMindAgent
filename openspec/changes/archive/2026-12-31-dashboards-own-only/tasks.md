## 1. The permission list

- [x] 1.1 In `src/api/permissions/catalog.ts` remove the rows `dashboards.edit` and `dashboards.delete`, give `dashboards.create` the Hebrew name and line of design decision 2, and fix the comment above the rows; verify `npm run typecheck` passes and `PERMISSION_KEYS` holds no removed key
- [x] 1.2 Add the next free migration after 120 that deletes the rows of `dashboards.edit` and `dashboards.delete` from `user_permissions`; verify `npm run db:migrate` runs it and a seeded row of each key is gone
- [x] 1.3 Update `tests/permissionCatalog.test.ts` (and any other test of the list that names the removed keys) so it expects one dashboard action tied to `screen.dashboards`; verify the test passes

## 2. The rule and the server

- [x] 2.1 Add `mayChangeDashboard(viewer, dashboard)` in `src/dashboards/mayChangeDashboard.ts` (design decision 1) with a unit test for: full admin, creator with `dashboards.create`, creator without it, another limited admin, a dashboard with no creator, a person who is no admin; add the test to `npm test` and verify it passes
- [x] 2.2 In `src/api/dashboardPush.ts` narrow the key of `requirePushTicket` to `dashboards.create`, guard the replace and the fetch with it, add the refusal `not_creator` to `PUSH_REFUSALS`, and make the replace read the card, answer `not_found`, then refuse with `not_creator` when `mayChangeDashboard` says no, with the id and the name of the dashboard in the detail of the audit event; verify with the tests of task 2.5
- [x] 2.3 In `src/api/dashboardsAdmin.ts` make the delete read the card, answer `not_found`, then refuse with `not_creator` when `mayChangeDashboard` says no, and add `canChange` to the card reply for the signed-in person; in `src/api/router.ts` guard the delete and the push ticket with `requirePermission('dashboards.create')`; verify with the tests of task 2.5
- [x] 2.4 Update `tests/dashboardPushGuarded.test.ts` so the three push routes name `dashboards.create`, and its counter-examples still fail; verify the test passes
- [x] 2.5 Update `tests/dashboardsDb.test.ts` for the new rule, one test per scenario of the delta specs: a creator replaces and deletes his own; another limited admin is refused both with `not_creator` and nothing changes; a full admin replaces and deletes the dashboard of another person and the creator stays; a dashboard whose creator's account was removed; a creator whose `dashboards.create` was switched off; fetch of another person's file and push of the copy; a ticket only with `dashboards.create`; `canChange` in the card reply per viewer; the refused replace in the audit trail with the dashboard and without the HTML; verify `npm run test:db` passes
- [x] 2.6 Run `tests/adminRoutesGuarded.test.ts` and `tests/viewAsPermissions.test.ts`; verify both pass with the new guards

## 3. The screens and the sample of the app

- [x] 3.1 Add `canChange` to `DashboardCard` in `web/src/api.ts`; in `web/src/components/admin/AdminDashboardView.tsx` wrap the change control and the delete button in `<Gate permission="dashboards.create">` and render them only when `card.canChange`; verify `npm run typecheck` passes
- [x] 3.2 In `web/src/sample/drawn/dashboards.ts` remove the entries of the two removed keys, and in `web/src/sample/fixtures/dashboards.ts` give each fictional dashboard its `canChange` (design decision 8); verify `tests/drawnPermissions.test.ts` and `tests/sampleTransport.test.ts` pass
- [x] 3.3 Update `tests/checkPermissionSample.ts`: a press on the change control and on the delete button of the fictional dashboard names `dashboards.create`, and the dashboard of the other fictional creator shows neither control; with the local stack running (the user starts it) verify `npm run check:permission-sample` passes
- [x] 3.4 Update `tests/checkDashboardIsolation.ts` so its people hold `dashboards.create` and replace only their own dashboards; with the local stack running verify `npm run check:dashboard-isolation` passes

## 4. The skill and the docs

- [x] 4.1 In `skills/fiscalmind-dashboards/SKILL.md` and its copy in `.claude/skills/fiscalmind-dashboards/SKILL.md`: say that a person changes only a dashboard he created, add the refusal `not_creator` (tell the person only the creator and the owner of the platform can change it, offer to push the changed file as a new dashboard of his own, send it only after he agrees, try no other address), and fix the line of `no_permission` that names a permission to edit; update `tests/dashboardsSkill.test.ts` for the new guards and the new code; verify the test passes and the two skill files are the same
- [x] 4.2 Update `docs/dashboards.md` (the permissions table becomes two rows, the route tables, the refusal codes, the step that names the permissions to switch on) and the dashboards paragraph of `docs/agents.md`; verify no doc names `dashboards.edit` or `dashboards.delete` with a search of `docs/`

## 5. Whole change

- [x] 5.1 Run `npm run typecheck`, `npm test` and `npm run test:db`; verify all pass, and that a search of `src/`, `web/src/`, `tests/`, `skills/` and `.claude/skills/` finds no `dashboards.edit` and no `dashboards.delete` outside the migration and the tests that prove a stored row of them gives nothing
- [x] 5.2 Check on the local stack, in a real browser, with limited admins who hold `dashboards.create` and one full admin: one pushes a dashboard; another opens it and sees no change control and no delete button; his replace and his delete of it are refused with `not_creator`; the creator replaces and deletes his own; the full admin sees both controls on a dashboard of another person and deletes it. These steps are part of `npm run check:dashboard-isolation`; verify it passes
