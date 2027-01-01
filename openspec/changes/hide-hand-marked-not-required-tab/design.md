## Context

See proposal.md for the motivation. The card builds its tabs from one list, `CAPITAL_GROUPS` in `web/src/components/DocumentsCard.tsx`: one entry per status, and a tab shows only when it has a row. The entry `not_required_accountant` is the only one with a `match` filter; it keeps the "not required" rows that carry no stored evidence (`notRequiredSource(doc) === 'accountant'`). Retired rows and the other "not required" rows have no entry, so they are already hidden. The server and the admin screens decide "marked by hand" on their own, in SQL (`src/db/queries/documentCost.ts`), and do not use the web helper.

## Goals / Non-Goals

**Goals:**
- No "not required" row, and no tab for one, on the documents card.
- No change of any stored value, request or count.

**Non-Goals:**
- A new place to undo a mark by hand. The card gets none.
- A change of the "mark as not required" action, of the route `PATCH /clients/:id/documents/:docId`, or of what the route allows (`MANUAL_TRANSITIONS` still allows not required → pending; only the card stops offering it).
- A change of the admin documents tab and the document cost screens: their "marked by hand" numbers stay.
- Showing the files of a hidden row somewhere else on the card.

## Decisions

**Remove the list entry, keep nothing in its place.** Dropping the `not_required_accountant` entry from `CAPITAL_GROUPS` is the whole behavior change: the card then treats a hand-marked row as it treats every other "not required" row. Alternative considered: keep the tab but hide it behind a toggle or show it to admins only. Rejected: the user's decision is that such a row needs no tab at all, and a hidden toggle is one more control on a card that is being made simpler.

**No undo on the card.** Today the tab is where the accountant returns a hand-marked row to "required". With the tab gone, the card has no such control. A row marked by mistake comes back when the agent opens it again in the conversation, or by a direct request of an admin (the route still accepts it). Alternative considered: a short "undo" notice right after the mark. Rejected for now: it is a new control, and the user asked for less on the screen; it can be a later change if mistakes happen.

**Delete the web helper and its test.** After the entry is gone, `web/src/components/notRequiredSource.ts` has no user (the card was the only one), and `tests/notRequiredSource.test.ts` tests only that helper. Both are removed, with the label `groupNotRequiredAccountant` in `web/src/i18n.tsx` and the selector `.doc-group-not_required_accountant` in `web/src/styles.css`. The rule "no evidence = marked by hand" stays where it is used, in SQL.

**Leave the row-action code as it is.** The branch of the actions menu that offers "return to required" covers approved, stated, not required and retired rows in one condition. Not required and retired rows never reach it once they are hidden. The condition stays unchanged, so approved and stated rows keep their menu and the diff stays small.

**The sample client keeps its hand-marked row.** `web/src/sample/fixtures/client.ts` holds one fictional row marked by hand "so the list shows it on its own tab". The row stays (the sample should hold every kind of row), its comment changes, and the row is no longer drawn. The permission `ws.documents.edit` is still shown by the menus of the other rows.

## Risks / Trade-offs

- [A mark by mistake cannot be undone on the screen] → Accepted by the decision above. The audit row `document.status_changed` still records who marked the row and when, and the route still accepts the return to "required".
- [A file linked to a hand-marked row is not visible on the card] → Same as a file of a retired row today. The file stays in the "download all" zip and in the conversation.
- [A client whose rows are all hidden shows an empty card body] → Already possible today (all rows closed by the questionnaire or retired); no new case in kind.
- [`npm run check:permission-sample` or `tests/drawnPermissions.test.ts` may expect the tab in the sample] → Run both in the tasks and fix the sample, not the checks.
