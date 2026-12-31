## Why

Today a person who holds `dashboards.edit` or `dashboards.delete` can replace or delete every dashboard, also one that another admin built. The owner of the platform wants the opposite rule: every admin sees every dashboard, and an admin changes or deletes only the dashboards he created himself. Only a full admin may change or delete the dashboard of another person.

With that rule the two permissions "replace an existing dashboard" and "delete a dashboard" have no use: the right to change a dashboard comes from having created it.

## What Changes

- `screen.dashboards` stays as it is: the tab, the cards and every dashboard, whoever created it.
- `dashboards.create` now covers the whole work of a person on his own dashboards: push a new dashboard, replace the file of a dashboard he created, and delete a dashboard he created. Its Hebrew name and line on the page of a person say so.
- **BREAKING** The permissions `dashboards.edit` and `dashboards.delete` are removed: from the permission list, from the page of a person, and from the sample of the app. A stored row of one of them is deleted.
- **BREAKING** A limited admin is refused when he replaces or deletes a dashboard that another person created, with a refusal code of its own (`not_creator`). This holds for every limited admin, whatever rows he holds.
- A full admin replaces and deletes every dashboard, as today.
- A dashboard whose creator's account was removed can be replaced and deleted by a full admin only.
- A person who holds `dashboards.create` may fetch the stored file of every dashboard. He sees every dashboard anyway, and this lets him build a new dashboard of his own from a copy of another one.
- On the screen of a dashboard, the control that copies the change request and the delete button are shown only to the creator who holds `dashboards.create`, and to a full admin.
- A push ticket is given to a full admin or to a person who holds `dashboards.create`.
- The skill tells Claude Code what the new refusal means: the dashboard belongs to another person, so it offers to push a copy as a new dashboard and never tries another address.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-permissions`: the requirement of the dashboard permissions goes from three action rows to one row, `dashboards.create`, and the rule "creating does not allow replacing or deleting" is replaced by "a person changes only what he created".
- `admin-dashboards`: who may replace, fetch and delete a dashboard, who gets a push ticket, who sees the two controls on the screen of a dashboard, the new refusal, its audit, and what the skill says about it.

## Impact

- **Permission list**: `src/api/permissions/catalog.ts` loses two rows and changes the texts of one. A new migration deletes the stored rows of the two removed keys.
- **Server**: `src/api/dashboardPush.ts` (guards of replace and fetch, the creator check, the new refusal), `src/api/dashboardsAdmin.ts` (the creator check of the delete, a yes/no in the card reply that says whether the viewer may change the dashboard), `src/api/router.ts` (guards of the delete and of the push ticket), `src/db/queries/dashboards.ts`.
- **Screens**: `web/src/components/admin/AdminDashboardView.tsx`, `web/src/api.ts` (`DashboardCard`), `web/src/sample/drawn/dashboards.ts`, `web/src/sample/fixtures/dashboards.ts`.
- **Skill**: `skills/fiscalmind-dashboards/SKILL.md` and its copy in `.claude/skills/fiscalmind-dashboards/`.
- **Docs**: `docs/dashboards.md`, `docs/agents.md`.
- **Tests**: `tests/dashboardsDb.test.ts`, `tests/dashboardPushGuarded.test.ts`, `tests/dashboardsSkill.test.ts`, `tests/checkPermissionSample.ts`, `tests/checkDashboardIsolation.ts`, and the tests of the permission list and of the drawn permissions.
- **People who hold the removed rows**: a person who held `dashboards.edit` or `dashboards.delete` loses that right. A person who held only those, and not `dashboards.create`, can no longer get a push ticket until the owner gives him `dashboards.create`.
- No change of the isolation of a dashboard, of its frame policies, or of how it reads live numbers.
