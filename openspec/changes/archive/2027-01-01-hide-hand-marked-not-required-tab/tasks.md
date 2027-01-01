## 1. Documents card

- [x] 1.1 In `web/src/components/DocumentsCard.tsx`, remove the `not_required_accountant` entry from `CAPITAL_GROUPS`, remove the `match` field of the list type if no entry uses it, remove the import of `notRequiredSource`, and update the comment above the list to say that no "not required" row is shown. Verify with `grep -n "not_required_accountant\|notRequiredSource" web/src/components/DocumentsCard.tsx` (no result).
- [x] 1.2 Delete `web/src/components/notRequiredSource.ts` and `tests/notRequiredSource.test.ts`, after a grep of `web/src`, `src` and `tests` confirms that nothing else imports the helper. Verify that `npm run typecheck` passes.
- [x] 1.3 Remove the label `groupNotRequiredAccountant` from every language block of `web/src/i18n.tsx` and the selector `.doc-group-not_required_accountant` from `web/src/styles.css` (keep the other selectors of that rule). Verify with a grep of `web/src` for both names (no result) and `npm run typecheck`.

## 2. Sample of the app

- [x] 2.1 In `web/src/sample/fixtures/client.ts`, keep the hand-marked `loan_taken` row and change its comment: the row is marked by hand and the card does not show it. Verify that `npm run check:permission-sample` and `tests/drawnPermissions.test.ts` pass; if one of them expected the removed tab, fix the sample and not the check.

## 3. Docs

- [x] 3.1 Grep `docs/` for the removed tab ("סומנו ידנית", "marked by hand", "not required" next to "tab") and update each place that says the card shows hand-marked rows; `docs/agents.md` must say that the card shows no "not required" row of any source. Verify by reading the changed lines against the delta spec.

## 4. Checks

- [x] 4.1 Run `npm run typecheck` and the test suite; verify both pass with no reference left to the deleted helper or test.
- [x] 4.2 Check the card in a local browser (headless Playwright with a minted cookie, on a test client): mark one pending row "not required" and verify that the row leaves the "נדרשים" tab, that no "לא נדרשים — סומנו ידנית" tab exists, that the header count drops its total by one, and that a file linked to the row is not listed under "קבצים ללא שיוך" but is inside the "download all" zip.
- [x] 4.3 Run `openspec validate hide-hand-marked-not-required-tab --strict` and verify it reports no error.
