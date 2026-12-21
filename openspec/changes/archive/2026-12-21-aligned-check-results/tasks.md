## 1. Line up the check cards

- [x] 1.1 In `AdminCompare.tsx`: move the "show all" state to `LoadedCall`, compute the shared list of shown checks from both results (design D2), and make the check part of each half render one cell per row: the line of the judge, one card or empty cell per shown check, the line of the other checks with the one control.
- [x] 1.2 In `styles.css`: rows of the halves grid from the `--check-rows` variable, the check part as a nested subgrid, cards stretched to their row; keep the stacked layout of a narrow window (design D1, D3).
- [x] 1.3 Browser check on local test rows: with all checks shown, the tops of the two cards of every check are equal; a failed check on one side has a card on both sides; one answer waiting; a narrow window. Delete the test rows after.
- [x] 1.4 Update the sentence about the halves in `docs/agents.md`; run `npx tsc -p web --noEmit`, `npm run typecheck` and `npm test`; commit per the Git workflow.
