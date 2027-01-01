## Why

The documents card of a capital-declaration client shows a tab "לא נדרשים — סומנו ידנית" as soon as one row is marked "not required" by hand. A document that stopped being required is of no use to the accountant, and the tab clutters the card. Rows the questionnaire or the conversation closed as "not required" already have no tab; rows closed by hand should behave the same way.

## What Changes

- The documents card shows no "not required" row at all, whoever closed it: the questionnaire, the conversation or a person. The tab "לא נדרשים — סומנו ידנית" no longer exists.
- A row that is marked "not required" from its actions menu leaves the card at once.
- **BREAKING** (for the accountant's screen): the card no longer offers a way to return a hand-marked row to "required". That tab was the only place for it. After this change such a row comes back only when the agent opens it again in the conversation, or by a direct request of an admin.
- A file that is linked to a "not required" row is not shown on the card. It stays in the "download all" zip, as a file of a retired row does today.
- Nothing else changes: the "mark as not required" action, the stored status and source of the row, the dropped client quote, the progress count of the card, and the "marked by hand" numbers of the admin documents and cost screens.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `workspace-documents`: the requirement "Not-required rows are split by their source" no longer keeps a tab for hand-marked rows; the requirements "A manual not-required mark carries no client quote" and "The documents tab offers no way to add an item by hand" have scenarios that name the removed tab; the requirement "The collected tab is the first tab" lists the removed tab in the order of the tabs.

## Impact

- `web/src/components/DocumentsCard.tsx`: the tab list of the card (`CAPITAL_GROUPS`).
- `web/src/components/notRequiredSource.ts` and `tests/notRequiredSource.test.ts`: the card was the only user of this helper.
- `web/src/i18n.tsx` (the tab label), `web/src/styles.css` (the tab color rule).
- `web/src/sample/fixtures/client.ts`: the fictional client has one hand-marked row that exists to show this tab.
- No API, database or agent change. No migration. Existing hand-marked rows simply stop being shown.
